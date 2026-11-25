# Fleet Bid Review

Portfolio prototype for reviewing supplier bids for a bus depot maintenance package.

> **Independent portfolio project.** Inspired by public descriptions of Dubai RTA's procurement workflow.
> All suppliers, bid documents, figures and evaluation criteria are **fictional**. Not commissioned by,
> endorsed by, or used by Dubai RTA.

## Status
Phase 1 (synthetic data + extraction) complete. Phases 2-7 pending.

## Local setup (Phase 1)
Prereqs: [uv](https://docs.astral.sh/uv/), [Ollama](https://ollama.com) running natively.

```bash
ollama pull qwen2.5:7b-instruct
ollama pull nomic-embed-text
cd backend
uv sync
uv run python scripts/generate_samples.py   # writes data/samples/*.pdf
uv run pytest -q                            # unit tests, LLM mocked, no Ollama needed
uv run python scripts/extract_samples.py    # live extraction -> data/precomputed/*.json
```

Environment variables: `LLM_PROVIDER` (ollama|bedrock), `OLLAMA_MODEL` (default `qwen2.5:7b-instruct`),
`OLLAMA_BASE_URL`, `EMBED_MODEL`, `LANGSMITH_TRACING` (default false).
