# AWS deployment design (Phase 7, proposal, not deployed)

Status: **design only. Nothing has been created in AWS.** Deployment waits for explicit approval.

## Target (cheapest viable)
```
CloudFront ── S3 (private, OAC): Next.js static export (STATIC_EXPORT=1 → out/)
     │
     └─ /api/* ──> API Gateway HTTP API ──> Lambda (container image, FastAPI via Mangum)
                                               ├─ S3: PDFs (uploads + samples), SQLite snapshot, page PNG cache
                                               └─ Bedrock: ChatBedrock (LLM_PROVIDER=bedrock), Titan/Nova embeddings
AWS Budgets: $5 monthly budget, alerts at 50% / 80% / 100% (forecast)
IaC: AWS CDK (TypeScript) in infra/; teardown: `./scripts/teardown.sh` (cdk destroy + S3 empty)
```

## Decisions and trade-offs
| Topic | Choice | Why / caveat |
|---|---|---|
| Compute | Lambda container image (arm64, 1–2 GB memory) | Pay-per-request; dependencies (pdfplumber, pypdfium2, LangChain) exceed the 250 MB zip limit |
| API | HTTP API (not REST API) | Cheaper; 30 s integration timeout ⇒ extraction must run **async** (Lambda self-invoke / event) with the UI polling, as it already does locally |
| Database | SQLite file in S3, Lambda **reserved concurrency = 1**, load on cold start, write back after each mutation | Avoids EFS (needs VPC; NAT gateway bills hourly) and RDS (hourly). Fine for a single-reviewer demo; not for multi-user. Alternative: DynamoDB on-demand (more code) |
| Vector store | Chroma rebuilt in `/tmp` on cold start from S3 PDFs | 3 small PDFs: seconds. No OpenSearch Serverless (minimum ~$170+/month) |
| LLM | Bedrock on-demand, e.g. `amazon.nova-lite-v1:0` (or Claude Haiku if enabled) | No provisioned throughput (hourly). Model access must be enabled per region |
| Frontend | S3 + CloudFront with OAC | Static export already verified locally (`STATIC_EXPORT=1 npm run build`) |
| Secrets | None needed (IAM role for Bedrock/S3) | |

## What could cost money
| Item | Billing | Light-demo estimate / month |
|---|---|---|
| Lambda | per request + GB-s (free tier: 1M req, 400k GB-s) | ~$0 |
| API Gateway HTTP API | $1.00 per million requests | < $0.01 |
| S3 | storage + requests | < $0.05 |
| CloudFront | free tier 1 TB out / 10M req | ~$0 |
| ECR | $0.10/GB-month for the image (~0.6 GB) | ~$0.06 |
| CloudWatch Logs | ingestion $0.50/GB (5 GB free) | ~$0 |
| Bedrock (Nova Lite) | per token; ≈ 7k in / 1.5k out tokens per bid extraction | 100 extractions + briefs ≈ **$0.10–$0.50** |
| AWS Budgets | first 2 budgets free | $0 |
| **Total** | | **≈ $0.50–$2 per month**, credits on the Free plan |

**Hourly-billed things this design avoids** (and that I will ask before creating if ever needed): NAT Gateway, EFS in a VPC,
RDS/Aurora, OpenSearch Serverless, Bedrock provisioned throughput, ALB, EC2, Fargate tasks left running.

## Free plan caveat (to verify before deploying)
On the credit-based AWS Free plan, some services or Bedrock model access may be restricted until the account is upgraded.
I have **not** verified Bedrock availability for this account. First step after approval: `aws bedrock list-foundation-models`
and a one-call `InvokeModel` test. If Bedrock is unavailable, alternatives (in order):
1. Deploy without an LLM: precomputed demo + manual review + template brief (all already work offline), Ask disabled.
2. Keep the LLM on a laptop (Ollama) for live demos; cloud shows the offline mode.
3. A small EC2 GPU/CPU instance running Ollama is **not** proposed: it bills hourly and is outside a $5 budget.

## Deployment steps (after approval)
1. `infra/` CDK app: S3 buckets, CloudFront+OAC, ECR image, Lambda (Mangum handler), HTTP API, IAM, Budget ($5, email alerts).
2. `cdk deploy` with your AWS profile; outputs the CloudFront URL.
3. `scripts/teardown.sh`: empties buckets, `cdk destroy`, deletes ECR images. One command.
