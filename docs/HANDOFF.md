# Portfolio handoff: Fleet Bid Review

Independent portfolio prototype. Fictional suppliers and data. Not commissioned, endorsed or used by Dubai RTA.

## Implemented (in this repo, working locally)
- Four synthetic PDFs: a tender brief and three bids seeding excluded call-outs, missing warranty and inconsistent VAT, plus an embedded prompt injection.
- LangChain extraction: two parallel LCEL chains, `ChatOllama.with_structured_output` on Pydantic schemas, retry and JSON-mode fallback, versioned prompts.
- Deterministic layer: verbatim and fuzzy citation verification with page correction, Decimal reconciliation (declared, calculated and reviewer-corrected kept separate), row-label guard, injection scanner.
- FastAPI and SQLite workspace: one-click demo, PDF upload with processing status, restart-safe, precomputed/live/manual-review modes.
- Next.js 16 UI: comparison matrix with comparability rules, evidence drawer (rendered page and highlighted excerpt), corrections and approvals with an audit log, review queue, keyboard navigation.
- Brief from approved facts only (LLM or template), two hallucination guards, Markdown and CSV export.
- Retrieval Q&A: custom `BaseLoader`, `RecursiveCharacterTextSplitter`, Chroma and `OllamaEmbeddings`, per-bid retrievers, quote verification.
- Docker Compose (Ollama on the host), Playwright e2e, GitHub Actions workflow, provider switch to `ChatBedrock` (code path only).

## Measured (numbers from docs/EVALUATION.md)
- Extraction, 135 field judgements (3 bids × 3 seeds): 97.8 % field accuracy, 100 % citation validity, 18/18 seeded issues detected, 0 false-alarm runs, median 45.5 s per bid.
- Prompt injection: 0/9 extraction runs influenced; one retrieval vulnerability found and fixed.
- Retrieval Q&A: 12/12 answers correct, 10/12 with a verified correct-page citation.
- Tests: 48 pytest and 1 Playwright journey passing.

## Proposal only (not built or not run)
- AWS deployment (docs/AWS_ARCHITECTURE.md): Lambda/Mangum, S3, CloudFront, Bedrock, $5 budget, teardown. **Nothing created.** Bedrock availability on the Free plan is unverified.
- `ChatBedrock` path has never been executed.
- CI has not run on GitHub (repo not pushed).
- Not evaluated on real or scanned bids; no OCR; single-reviewer (no auth or roles).

## Resume bullets
- Built a full-stack bid-review prototype (Next.js/TypeScript, FastAPI, SQLite, Docker Compose) that extracts supplier bid facts with a local LLM (Ollama, qwen2.5 7B) via LangChain structured output, reaching 97.8 % field accuracy and 100 % citation validity over 135 labelled field judgements.
- Designed a "model reads, Python decides" pipeline: every value carries a page and excerpt verified against PDF text, and money is reconciled with Decimal. It detected 18/18 seeded issues (scope gaps, missing warranty, VAT errors) with zero false alarms across 9 runs.
- Hardened the pipeline against prompt injection embedded in bid PDFs (scanner, evidence rejection, redaction before retrieval), and found and fixed an injection that succeeded through the RAG path.
- Delivered evidence review with page highlighting, an audit-logged correction workflow and a brief limited to approved facts with hallucination guards. Covered by 48 pytest tests, a Playwright end-to-end test and a GitHub Actions workflow.

**Skills:** Python, TypeScript, Next.js, React, FastAPI, Pydantic, LangChain (LCEL, structured output, retrievers), Ollama, Chroma, RAG, LLM evaluation, prompt-injection defence, SQLite, pdfplumber, Docker Compose, Playwright, pytest, GitHub Actions, Tailwind CSS
