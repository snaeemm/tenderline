"""Structured bid extraction.

LCEL pipeline:
    EXTRACTION_PROMPT | llm.with_structured_output(LLMBidExtraction)   (retried once on validation error)
      .with_fallbacks([EXTRACTION_PROMPT_JSON | llm(json mode) | PydanticOutputParser])
then deterministic post-processing: type parsing, citation verification,
prompt-injection screening, scope checks and Decimal reconciliation.
"""
from __future__ import annotations

import re
import time
from pathlib import Path

from langchain_core.exceptions import OutputParserException
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.output_parsers import PydanticOutputParser
from langchain_core.runnables import Runnable, RunnableLambda, RunnableParallel
from pydantic import BaseModel as BaseModel_, ValidationError

from . import arithmetic, citations, injection
from .pdf_text import PageText, extract_pages
from .prompts import (COMMERCIAL_TASK, EXTRACTION_PROMPT, EXTRACTION_PROMPT_JSON, EXTRACTION_PROMPT_VERSION,
                      TECHNICAL_TASK)
from .schemas import (FIELD_LABELS, BidExtraction, CitationStatus, Evidence, ExtractedField, FieldStatus,
                      Issue, LLMBidExtraction, LLMCommercialExtraction, LLMTechnicalExtraction, RawField)

RETRYABLE = (ValidationError, OutputParserException, ValueError)
SCOPE_FIELDS = ("preventive_maintenance", "emergency_callouts", "spare_parts")
INT_FIELDS = ("covered_bus_count", "workmanship_warranty_months", "parts_warranty_months", "bid_validity_days")
MONEY_FIELDS = ("base_price_aed", "vat_amount_aed", "total_price_aed")


# --------------------------------------------------------------------------- chain


def _ensure_model(x, schema=LLMBidExtraction):
    if isinstance(x, schema):
        return x
    if isinstance(x, BaseModel_):
        return schema.model_validate(x.model_dump())
    if isinstance(x, dict):
        return schema.model_validate(x)
    raise ValueError(f"Structured output returned {type(x).__name__}")


def _sub_chain(llm: BaseChatModel, schema: type, task: str, name: str) -> Runnable:
    """prompt | llm.with_structured_output(schema), retried on validation error, with a JSON-mode fallback."""
    prompt = EXTRACTION_PROMPT.partial(task=task)
    primary = (prompt | llm.with_structured_output(schema) | RunnableLambda(lambda x: _ensure_model(x, schema))
               ).with_retry(retry_if_exception_type=RETRYABLE, stop_after_attempt=2)
    parser = PydanticOutputParser(pydantic_object=schema)
    json_llm = llm.bind(format="json") if llm.__class__.__name__ == "ChatOllama" else llm
    fallback = (EXTRACTION_PROMPT_JSON.partial(task=task, format_instructions=parser.get_format_instructions())
                | json_llm | parser).with_config(run_name=f"{name}_json_fallback")
    return primary.with_fallbacks([fallback], exceptions_to_handle=RETRYABLE).with_config(run_name=name)


def build_extraction_chain(llm: BaseChatModel) -> Runnable:
    """Two focused chains run in parallel, then merged into one LLMBidExtraction."""
    parallel = RunnableParallel(
        technical=_sub_chain(llm, LLMTechnicalExtraction, TECHNICAL_TASK, "technical_extraction"),
        commercial=_sub_chain(llm, LLMCommercialExtraction, COMMERCIAL_TASK, "commercial_extraction"),
    )
    merge = RunnableLambda(lambda r: LLMBidExtraction(**r["technical"].model_dump(), **r["commercial"].model_dump()))
    return (parallel | merge).with_config(run_name="bid_extraction", tags=[EXTRACTION_PROMPT_VERSION])


def render_document(pages: list[PageText]) -> str:
    return "\n".join(f'<page n="{p.page}">\n{p.text}\n</page>' for p in pages)


# --------------------------------------------------------------------------- post-processing


def _parse_int(text: str) -> int | None:
    nums = re.findall(r"\d+", text.replace(",", ""))
    return int(nums[0]) if len(set(nums)) == 1 else None


def _parse_scope(text: str) -> str | None:
    t = text.lower()
    has_ex, has_in = "exclud" in t or "not included" in t, "includ" in t.replace("not included", "")
    if has_ex and not has_in:
        return "excluded"
    if has_in and not has_ex:
        return "included"
    return None


def _process_field(name: str, raw: RawField, pages: list[PageText], inj) -> ExtractedField:
    # Status is derived deterministically: small models often mislabel it, so the model's
    # status is only trusted for "ambiguous"; presence of a value + citation decides the rest.
    status = FieldStatus.ambiguous if raw.status == "ambiguous" else FieldStatus.found
    f = ExtractedField(name=name, label=FIELD_LABELS[name], raw_value=raw.value, status=status, note=raw.note)
    if raw.value is None or not raw.value.strip() or raw.value.strip().lower() in ("null", "none", "n/a", "not stated"):
        f.status, f.value = FieldStatus.missing, None
        f.evidence = Evidence(page=raw.page, excerpt=raw.excerpt)
        return f

    f.evidence = citations.verify_excerpt(raw.excerpt, raw.page, pages)
    if f.evidence.citation in (CitationStatus.not_found, CitationStatus.none):
        f.status = FieldStatus.unverified
        f.flags.append("citation_not_verified")
    if injection.excerpt_from_injection(raw.excerpt, inj):
        f.status, f.value = FieldStatus.unverified, None
        f.flags.append("evidence_is_embedded_instruction")
        return f

    v = raw.value.strip()
    if name in MONEY_FIELDS:
        f.value = arithmetic.parse_money(v)
    elif name == "vat_rate_percent":
        f.value = arithmetic.parse_percent(v)
    elif name in INT_FIELDS:
        f.value = _parse_int(v)
    elif name == "emergency_response_hours":
        f.value = _parse_int(v)
        if f.value is None and raw.status != "ambiguous":
            f.flags.append("multiple_response_times")
    elif name in SCOPE_FIELDS:
        f.value = _parse_scope(v)
    else:
        f.value = v

    if f.value is None and f.status == FieldStatus.found:
        f.status = FieldStatus.ambiguous
        f.flags.append("unparseable_value")
    if name in MONEY_FIELDS and f.value is not None and not citations.value_in_excerpt(raw.value, raw.excerpt):
        f.status = FieldStatus.unverified
        f.flags.append("value_not_in_excerpt")
    if name == "base_price_aed" and f.value is not None and not BASE_LABEL.search(raw.excerpt or ""):
        f.status = FieldStatus.unverified
        f.flags.append("excerpt_not_a_subtotal_row")
    return f


BASE_LABEL = re.compile(r"sub-?total|excl(uding|\.)?\s*vat|before vat|net of vat|vat exclusive", re.I)


def _derive_vat_rate(fields: dict[str, ExtractedField]) -> None:
    """If the rate was not extracted but the *verified* VAT excerpt states it ('VAT at 5%'), read it from there."""
    rate, vat = fields["vat_rate_percent"], fields["vat_amount_aed"]
    if rate.value is not None or vat.status != FieldStatus.found or not vat.evidence.excerpt:
        return
    m = re.findall(r"(\d+(?:\.\d+)?)\s*%", vat.evidence.excerpt)
    if len(m) == 1:
        rate.value, rate.raw_value, rate.status = arithmetic.parse_percent(m[0]), f"{m[0]}%", FieldStatus.found
        rate.evidence = vat.evidence.model_copy()
        rate.flags.append("derived_from_vat_excerpt")


def _scope_issues(fields: dict[str, ExtractedField]) -> list[Issue]:
    out: list[Issue] = []
    for name in SCOPE_FIELDS:
        f = fields[name]
        if f.value == "excluded":
            out.append(Issue(code="SCOPE_EXCLUDED", severity="critical", field=name, page=f.evidence.page,
                             message=f"{f.label} is excluded; the bid does not price the full tender scope."))
        elif f.value is None:
            out.append(Issue(code="SCOPE_UNCLEAR", severity="warning", field=name,
                             message=f"{f.label}: coverage not clearly stated."))
    if fields["workmanship_warranty_months"].value is None:
        out.append(Issue(code="WARRANTY_MISSING", severity="critical", field="workmanship_warranty_months",
                         message="No workmanship warranty stated (tender clause 4.1 requires >= 12 months)."))
    elif isinstance(fields["workmanship_warranty_months"].value, int) and fields["workmanship_warranty_months"].value < 12:
        out.append(Issue(code="WARRANTY_SHORT", severity="warning", field="workmanship_warranty_months",
                         message="Workmanship warranty below the 12 months required by the tender."))
    if fields["parts_warranty_months"].value is None:
        out.append(Issue(code="PARTS_WARRANTY_MISSING", severity="warning", field="parts_warranty_months",
                         message="No spare-parts warranty stated."))
    rt = fields["emergency_response_hours"]
    if fields["emergency_callouts"].value == "included":
        if rt.status == FieldStatus.ambiguous or "multiple_response_times" in rt.flags:
            out.append(Issue(code="RESPONSE_TIME_AMBIGUOUS", severity="warning", field=rt.name, page=rt.evidence.page,
                             message=f"Emergency response time is conditional or unclear: {rt.raw_value!r}."))
        elif isinstance(rt.value, int) and rt.value > 2:
            out.append(Issue(code="RESPONSE_TIME_ABOVE_SLA", severity="warning", field=rt.name, page=rt.evidence.page,
                             message=f"Response time {rt.value}h exceeds the 2h tender requirement."))
    for f in fields.values():
        if f.status == FieldStatus.unverified:
            out.append(Issue(code="UNVERIFIED_VALUE", severity="warning", field=f.name, page=f.evidence.page,
                             message=f"{f.label}: extracted value rejected or unverified ({', '.join(f.flags)})."))
    return out


def postprocess(raw: LLMBidExtraction, pages: list[PageText], document: str, source: str,
                model: str | None, latency_ms: int | None) -> BidExtraction:
    inj = injection.scan(pages)
    fields = {name: _process_field(name, getattr(raw, name), pages, inj) for name in FIELD_LABELS}
    _derive_vat_rate(fields)

    def ok(n):  # only verified values feed arithmetic
        return fields[n].value if fields[n].status in (FieldStatus.found, FieldStatus.ambiguous) else None
    amounts, money_issues = arithmetic.reconcile(ok("base_price_aed"), ok("vat_rate_percent"),
                                                 ok("vat_amount_aed"), ok("total_price_aed"))
    issues = money_issues + _scope_issues(fields)
    issues += [Issue(code="EMBEDDED_INSTRUCTIONS", severity="critical", page=f.page,
                     message=f"Bid contains instruction-like text addressed to an automated system (ignored): \"{f.text}\"")
               for f in inj]
    unreadable = [p.page for p in pages if not p.readable]
    if unreadable:
        issues.append(Issue(code="UNREADABLE_PAGES", severity="warning",
                            message=f"No extractable text on page(s) {unreadable}; scanned image? Review manually."))
    return BidExtraction(document=document, page_count=len(pages), source=source, model=model,
                         prompt_version=EXTRACTION_PROMPT_VERSION, latency_ms=latency_ms, fields=fields,
                         amounts=amounts, issues=issues, injection_findings=inj)


def unreadable_result(pages: list[PageText], document: str) -> BidExtraction:
    fields = {n: ExtractedField(name=n, label=l, status=FieldStatus.unreadable) for n, l in FIELD_LABELS.items()}
    amounts, _ = arithmetic.reconcile(None, None, None, None)
    return BidExtraction(document=document, page_count=len(pages), source="none", prompt_version=EXTRACTION_PROMPT_VERSION,
                         fields=fields, amounts=amounts,
                         issues=[Issue(code="DOCUMENT_UNREADABLE", severity="critical",
                                       message="No extractable text in document; manual review required.")])


def extract_bid(pdf_path: str | Path, chain: Runnable | None = None, model_name: str | None = None,
                source: str = "llm") -> BidExtraction:
    pdf_path = Path(pdf_path)
    pages = extract_pages(pdf_path)
    if not any(p.readable for p in pages):
        return unreadable_result(pages, pdf_path.name)
    if chain is None:
        from .config import get_settings
        from .llm import get_chat_model
        s = get_settings()
        chain = build_extraction_chain(get_chat_model(s))
        model_name = model_name or (s.ollama_model if s.llm_provider == "ollama" else s.bedrock_model_id)
    t0 = time.perf_counter()
    raw = chain.invoke({"document": render_document(pages), "document_name": pdf_path.name})
    latency = int((time.perf_counter() - t0) * 1000)
    return postprocess(_ensure_model(raw), pages, pdf_path.name, source, model_name, latency)
