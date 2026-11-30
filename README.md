# Tenderline (Fleet Bid Review)

Evidence-backed review of supplier bids for a (fictional) bus depot maintenance package: extract bid facts with page
citations, compare suppliers on a like-for-like scope, correct values with an audit trail, and export a reviewed brief.

[![Walkthrough video: click to play (4 min, narrated)](docs/walkthrough-thumb.jpg)](https://github.com/snaeemm/tenderline/releases/download/v1.0/tenderline-walkthrough.mp4)

**▶ [Watch the 4-minute walkthrough](https://github.com/snaeemm/tenderline/releases/download/v1.0/tenderline-walkthrough.mp4)** (the app, then AWS Lambda & EC2, LangChain, evaluation and CI) · **[Try it live on AWS](https://6m8civ987f.execute-api.eu-north-1.amazonaws.com)**


> **Independent portfolio project.** Inspired by public descriptions of Dubai RTA's procurement workflow
> ([bid documents](https://www.rta.ae/wps/portal/rta/ae/home/about-rta/contractors-suppliers/obtaining-bid-documents),
> [vendor guide](https://www.rta.ae/links/bids/Vendor_Guide_en.pdf)). All suppliers, bid documents, figures and evaluation
> criteria are **fictional**. Not commissioned, endorsed or used by Dubai RTA. Supplier communications and award decisions
> always stay with the human reviewer.

**Stack:** Next.js 16 + TypeScript + Tailwind · FastAPI + Pydantic · LangChain (LCEL, structured output, Chroma retrieval)
· SQLite · Ollama (`qwen2.5:7b-instruct`, `nomic-embed-text`) · pdfplumber / pypdfium2 · Docker Compose · Playwright · GitHub Actions.

**AWS:** Lambda (container image on ECR, arm64) behind API Gateway, state in S3, IAM, CloudWatch, a $5 AWS Budgets alarm,
all defined in AWS CDK (TypeScript). The same image also runs on EC2 (t4g.small, Docker, SSM, no SSH keys) as a second
CDK stack. LLM provider switch from Ollama to Amazon Bedrock (`ChatBedrockConverse`).

## Deployment on AWS
| Target | What | Status |
|---|---|---|
| **Lambda** (primary) | API Gateway → Lambda container (FastAPI via Mangum, serves the static Next.js export) → S3 state | Live: https://6m8civ987f.execute-api.eu-north-1.amazonaws.com |
| **EC2** (comparison) | Same image on one t4g.small, Docker from user data, image pulled from ECR with an instance role | Deployed for demonstration; destroyed after use to save credits |
| CloudFront + Bedrock | CDN in front of S3/API; managed LLM | Written in CDK; waiting on AWS account verification |

```bash
AWS_PROFILE=... AWS_REGION=eu-north-1 USE_CDN=false BUDGET_EMAIL=you@example.com ./scripts/deploy-aws.sh   # Lambda stack
cd infra && npx cdk deploy TenderlineEc2                                                             # optional EC2 stack
AWS_PROFILE=... AWS_REGION=eu-north-1 ./scripts/teardown-aws.sh                                     # remove everything
```
Why Lambda is primary: about $0 when idle and it scales per request; EC2 is always on but has no cold starts and no
30 s API Gateway limit. Details, costs and trade-offs: [docs/AWS_ARCHITECTURE.md](docs/AWS_ARCHITECTURE.md).

## Quick start (Docker)
Prereqs: Docker Desktop, [Ollama](https://ollama.com) running **natively** (Docker on macOS has no GPU access).

```bash
ollama pull qwen2.5:7b-instruct
ollama pull nomic-embed-text
ollama serve            # if not already running as the desktop app
cp .env.example .env    # optional: change OLLAMA_MODEL etc.
docker compose up --build
```
Open http://localhost:3000 → **Open demo workspace**. API docs: http://localhost:8000/docs.
Data (SQLite, uploads, vector store) lives in the `fbr-data` volume and survives restarts (`docker compose down -v` wipes it).

## Local development (no Docker)
Prereqs: [uv](https://docs.astral.sh/uv/), Node 22+.
```bash
# backend
cd backend
uv sync
uv run python scripts/generate_samples.py          # (re)creates data/samples/*.pdf (committed already)
uv run uvicorn app.main:app --port 8000 --reload
# frontend (new terminal)
cd frontend
npm install
npm run dev                                        # http://localhost:3000
```

## Tests and evaluation
```bash
cd backend && uv run pytest -q                     # unit + API tests, LLM mocked, no Ollama needed
cd frontend && npx playwright install chromium && npx playwright test   # needs API + web running
cd backend && uv run python scripts/eval_extraction.py   # live: extraction accuracy over 3 seeds (~6 min)
cd backend && uv run python scripts/eval_ask.py          # live: retrieval Q&A evaluation
cd backend && uv run python scripts/extract_samples.py   # live: refresh precomputed demo results
```

## Configuration
| Variable | Default | Notes |
|---|---|---|
| `LLM_PROVIDER` | `ollama` | `bedrock` switches to ChatBedrock / BedrockEmbeddings (`uv sync --extra aws`) |
| `OLLAMA_MODEL` | `qwen2.5:7b-instruct` | any local chat model with JSON-schema output |
| `EMBED_MODEL` | `nomic-embed-text` | |
| `OLLAMA_BASE_URL` | `http://localhost:11434` | Compose uses `host.docker.internal` |
| `LANGSMITH_TRACING` / `LANGSMITH_API_KEY` | `false` | optional tracing (free tier) |
| `DATA_DIR` | `backend/var` | SQLite, uploads, Chroma |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | baked into the frontend at build time |

## Docs
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): components, every LangChain piece used, design principles
- [docs/COMPARISON_RULES.md](docs/COMPARISON_RULES.md): issue and comparability rules
- [docs/EVALUATION.md](docs/EVALUATION.md): measured accuracy, citation validity, latency, failure cases
- [docs/DEMO.md](docs/DEMO.md): two-minute walkthrough
- [docs/AWS_ARCHITECTURE.md](docs/AWS_ARCHITECTURE.md): AWS deployment (live at https://6m8civ987f.execute-api.eu-north-1.amazonaws.com), cost and caveats
- [docs/HANDOFF.md](docs/HANDOFF.md): implemented vs measured vs proposed
