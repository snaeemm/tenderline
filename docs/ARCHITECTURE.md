# Architecture

Fleet Bid Review is a portfolio prototype. All data is fictional; it is not affiliated with Dubai RTA.

```
Browser (Next.js 16, static-exportable SPA)
   │  JSON over HTTP
FastAPI (Python 3.12) ── SQLite (tenders, documents+extraction JSON, audit_log, briefs)
   │                  ── uploads/ (PDFs), chroma/ (vector store)
   ├─ pdfplumber: page text + word boxes      pypdfium2: page PNG rendering
   ├─ LangChain LCEL chains ── ChatOllama (local) | ChatBedrock (AWS)  ← selected by LLM_PROVIDER
   └─ Deterministic Python: citation checks, Decimal arithmetic, injection scan, comparison rules
Ollama on the host (qwen2.5:7b-instruct, nomic-embed-text); not in Docker (no GPU on Docker for Mac)
```

## Design principle: the model reads, Python decides
The LLM only *reads*: it returns strings plus a page number and a verbatim excerpt. Everything that
decides something is deterministic Python:

| Concern | Where | Rule |
|---|---|---|
| Citation validity | `app/citations.py` | Excerpt must occur (normalised) on the cited page; else wrong-page correction, fuzzy ≥90 ("approximate"), or rejection |
| Money | `app/arithmetic.py` | `Decimal` only, ROUND_HALF_UP to fils; tolerance AED 1.00 |
| Declared / calculated / reviewer-corrected | `schemas.Amount` | Stored separately; `effective` = reviewer value if set, else declared |
| Status | `extraction._process_field` | Derived from value + citation; the model's own "status" is trusted only for "ambiguous" |
| Label guard | `extraction.BASE_LABEL` | A base price must be cited from a subtotal / excl.-VAT row |
| Prompt injection | `app/injection.py` | Instruction-like sentences flagged; any value whose evidence is such a sentence is rejected; redacted before retrieval |
| Issues & comparability | `app/review.py`, `app/comparison.py` | Recomputed from *effective* values after every correction; see COMPARISON_RULES.md |

## LangChain components used

| Component | File | Purpose |
|---|---|---|
| `ChatPromptTemplate` (versioned) | `app/prompts/extraction.py`, `app/prompts/brief.py`, `app/retrieval.py` | All prompts in one place with version constants; history in `prompts/CHANGELOG.md` |
| `ChatOllama` / `ChatBedrock` | `app/llm.py` | Provider factory; `LLM_PROVIDER=ollama|bedrock`, no other code changes |
| `OllamaEmbeddings` / `BedrockEmbeddings` | `app/llm.py` | Embeddings for retrieval |
| `.with_structured_output(PydanticModel)` | `extraction._sub_chain`, `tender.py`, `retrieval.py` | Schema-constrained output |
| `.with_retry(retry_if_exception_type=…)` | `extraction._sub_chain` | One retry on `ValidationError` / `OutputParserException` |
| `.with_fallbacks([...])` + `PydanticOutputParser` | `extraction._sub_chain` | Falls back to JSON mode + parser if structured output keeps failing |
| `RunnableParallel` | `extraction.build_extraction_chain`, `retrieval.ask` | Technical + commercial extraction in parallel; per-bid retrievers |
| `RunnableLambda` | extraction / retrieval | Merging and type coercion steps |
| `.batch()` | `brief.generate`, `retrieval.ask` | One clarification draft / one answer per supplier, concurrently |
| `StrOutputParser` | `brief.py` | Brief summary and clarification drafts |
| `BaseLoader` (custom `PdfPageLoader`) | `retrieval.py` | One `Document` per page with 1-based `page` metadata; injections redacted. (`langchain-community` loaders avoided: package is being sunset) |
| `RecursiveCharacterTextSplitter` | `retrieval.py` | 500/80 chunks, `add_start_index`, page metadata preserved |
| `Chroma` (`langchain-chroma`) + `as_retriever(filter=…)` | `retrieval.py` | Persistent store per tender+document set; retrieval filtered per bid |
| `with_config(run_name, tags)` | all chains | Named runs tagged with prompt version for LangSmith |
| LangSmith tracing | env `LANGSMITH_TRACING=true` + `LANGSMITH_API_KEY` | Off by default; no code change needed |

## Extraction pipeline
1. `pdf_text.extract_pages` (pdfplumber) → page texts; footer disclaimer stripped; unreadable pages flagged.
2. `build_extraction_chain`: `RunnableParallel(technical=…, commercial=…)`, each
   `prompt | llm.with_structured_output(schema)` + retry + JSON-mode fallback.
3. `postprocess`: per-field citation verification, type parsing, label guard, VAT-rate derivation from a verified excerpt,
   injection screening → `recompute` (Decimal reconciliation + issue rules).
4. Stored as JSON on the `documents` row; reviewer corrections layer on top (`reviewer_value`, `corrected`, `approved`),
   each logged in `audit_log` (who, when, old, new, reason).

## Brief generation
`brief.collect_facts` passes **only approved fields** (values + page + excerpt) and findings tied to approved fields.
Unapproved fields are passed by *name only*. Two post-generation guards flag (a) AED figures absent from approved facts and
(b) durations attributed to a supplier that are not among *that supplier's* approved facts. Without a model a deterministic
template is used and labelled as such.

## Processing modes and offline behaviour
`process_document(mode)`: `auto` uses precomputed results for the unchanged demo files (labelled "Precomputed demo result"),
the local model for other files, and **manual review mode** (empty fields, critical "manual review required" issue) if the
model is unreachable. Everything except "Draft with local model" and "Ask" works offline.

## Persistence
SQLite (WAL) at `$DATA_DIR/fleet_bid_review.db`, mounted as a Docker volume. Documents interrupted by a restart are marked
`failed: Interrupted by restart` with a Retry button rather than left spinning.
