#!/usr/bin/env bash
# One-command deploy of Tenderline to AWS (free-tier oriented). Usage:
#   AWS_PROFILE=tenderline BUDGET_EMAIL=you@example.com ./scripts/deploy-aws.sh                    # with Bedrock
#   AWS_PROFILE=tenderline BUDGET_EMAIL=you@example.com USE_BEDROCK=false ./scripts/deploy-aws.sh  # no model, $0 model cost
set -euo pipefail
cd "$(dirname "$0")/.."
: "${AWS_PROFILE:?set AWS_PROFILE (e.g. tenderline)}"
: "${BUDGET_EMAIL:?set BUDGET_EMAIL for the \$5 budget alerts}"
export AWS_REGION="${AWS_REGION:-us-east-1}" CDK_DEFAULT_REGION="${AWS_REGION:-us-east-1}"
export CDK_DEFAULT_ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
docker info >/dev/null 2>&1 || { echo "Docker must be running (it builds the Lambda image)."; exit 1; }

echo "==> Building static frontend (same-origin API)"
(cd frontend && STATIC_EXPORT=1 NEXT_PUBLIC_API_URL="" npm run build)

echo "==> Deploying with CDK to account ${CDK_DEFAULT_ACCOUNT:0:4}**** in $AWS_REGION"
cd infra
npx cdk bootstrap "aws://$CDK_DEFAULT_ACCOUNT/$AWS_REGION" --profile "$AWS_PROFILE"
npx cdk deploy Tenderline --profile "$AWS_PROFILE" --require-approval never \
  -c budgetEmail="$BUDGET_EMAIL" -c useBedrock="${USE_BEDROCK:-true}"
