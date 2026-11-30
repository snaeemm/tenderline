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
- Docker Compose (Ollama on the host), Playwright e2e, GitHub Actions workflow.

## Deployed on AWS (live, eu-north-1, 25 Nov 2026)
- Live URL: https://6m8civ987f.execute-api.eu-north-1.amazonaws.com (demo, comparison, evidence pages, corrections, template brief and exports verified in a browser).
- AWS CDK (TypeScript) stack: Lambda container image (arm64, built and pushed to ECR), API Gateway HTTP API, private S3 bucket for persisted SQLite state and uploads, IAM least-privilege role, CloudWatch Logs with 1-week retention.
- FastAPI wrapped with Mangum; long extractions run as asynchronous self-invocations of the Lambda.
- $5 AWS Budget with $1/$3/$5 actual and $5 forecast email alerts; one-command deploy and teardown scripts.
- The account only allows eu-north-1, so the Lambda calls Bedrock in us-east-1 (`BEDROCK_REGION`).

## Measured (numbers from docs/EVALUATION.md)
- Extraction, 135 field judgements (3 bids × 3 seeds): 97.8 % field accuracy, 100 % citation validity, 18/18 seeded issues detected, 0 false-alarm runs, median 45.5 s per bid.
- Prompt injection: 0/9 extraction runs influenced; one retrieval vulnerability found and fixed.
- Retrieval Q&A: 12/12 answers correct, 10/12 with a verified correct-page citation.
- Tests: 49 pytest and 1 Playwright journey passing.

## Proposal only (not built or not run)
- CloudFront in front of S3 (OAC) is written in the CDK stack but not deployed: AWS requires account verification before CloudFront resources can be created. Until then the Lambda serves the static site itself (`USE_CDN=false`).
- Amazon Bedrock: `ChatBedrockConverse` (Nova Lite) answered one direct test call, but live calls from the app are refused while AWS verifies the new account. The app returns a clear 503 and the template brief works. No Bedrock evaluation numbers exist.
- CI has not run on GitHub (repo not pushed).
- Not evaluated on real or scanned bids; no OCR; single-reviewer (no auth or roles).

## Resume bullets
- Built a full-stack bid-review prototype (Next.js/TypeScript, FastAPI, SQLite, Docker Compose) that extracts supplier bid facts with a local LLM (Ollama, qwen2.5 7B) via LangChain structured output, reaching 97.8 % field accuracy and 100 % citation validity over 135 labelled field judgements.
- Designed a "model reads, Python decides" pipeline: every value carries a page and excerpt verified against PDF text, and money is reconciled with Decimal. It detected 18/18 seeded issues (scope gaps, missing warranty, VAT errors) with zero false alarms across 9 runs.
- Hardened the pipeline against prompt injection embedded in bid PDFs (scanner, evidence rejection, redaction before retrieval), and found and fixed an injection that succeeded through the RAG path.
- Deployed it serverless on AWS with AWS CDK (TypeScript): a Lambda container image (ECR, arm64) behind API Gateway, with SQLite state persisted to S3, least-privilege IAM, CloudWatch Logs, a $5 AWS Budgets alarm and one-command teardown, plus a config switch from Ollama to Amazon Bedrock via LangChain.
- Deployed the same container image to Amazon EC2 (t4g.small, Amazon Linux 2023, Docker, IAM instance role pulling from ECR, SSM access with no SSH keys) as a second CDK stack, and compared serverless vs. server hosting on cost and operations.
- Delivered evidence review with page highlighting, an audit-logged correction workflow and a brief limited to approved facts with hallucination guards. Covered by 49 pytest tests, a Playwright end-to-end test and a GitHub Actions workflow.

**Skills:** Python, TypeScript, Next.js, React, FastAPI, Pydantic, LangChain (LCEL, structured output, retrievers), Ollama, Chroma, RAG, LLM evaluation, prompt-injection defence, SQLite, pdfplumber, Docker Compose, Playwright, pytest, GitHub Actions, Tailwind CSS, AWS (Lambda, EC2, API Gateway, S3, ECR, IAM, CloudWatch, Systems Manager, Budgets), AWS CDK, Infrastructure as Code, Serverless, Mangum

Leave CloudFront and Amazon Bedrock off the resume until the AWS account is verified and both run live.
