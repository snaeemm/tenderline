#!/usr/bin/env bash
# One-command deploy of Tenderline to AWS (free-tier oriented). Usage:
#   AWS_PROFILE=tenderline AWS_REGION=eu-north-1 USE_CDN=false BUDGET_EMAIL=you@example.com ./scripts/deploy-aws.sh  # unverified new account
#   AWS_PROFILE=tenderline BUDGET_EMAIL=you@example.com ./scripts/deploy-aws.sh                    # with Bedrock + CloudFront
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
find backend/static -mindepth 1 ! -name .gitkeep -delete 2>/dev/null; mkdir -p backend/static
if [ "${USE_CDN:-true}" = "false" ]; then cp -R frontend/out/. backend/static/; fi

cd infra
npx cdk bootstrap "aws://$CDK_DEFAULT_ACCOUNT/$AWS_REGION" --profile "$AWS_PROFILE"
npx cdk deploy Tenderline --profile "$AWS_PROFILE" --require-approval never \
  -c budgetEmail="$BUDGET_EMAIL" -c useBedrock="${USE_BEDROCK:-true}" -c useCdn="${USE_CDN:-true}"

if [ "$AWS_REGION" != "us-east-1" ]; then
  echo "==> Ensuring the \$5 budget (CloudFormation has no Budgets type in $AWS_REGION)"
  ACCT="$CDK_DEFAULT_ACCOUNT"; n(){ echo "{\"Notification\":{\"NotificationType\":\"$1\",\"ComparisonOperator\":\"GREATER_THAN\",\"Threshold\":$2,\"ThresholdType\":\"ABSOLUTE_VALUE\"},\"Subscribers\":[{\"SubscriptionType\":\"EMAIL\",\"Address\":\"$BUDGET_EMAIL\"}]}"; }
  aws budgets describe-budget --region us-east-1 --account-id "$ACCT" --budget-name tenderline-5usd >/dev/null 2>&1 || \
  aws budgets create-budget --region us-east-1 --account-id "$ACCT" \
    --budget '{"BudgetName":"tenderline-5usd","BudgetType":"COST","TimeUnit":"MONTHLY","BudgetLimit":{"Amount":"5","Unit":"USD"}}' \
    --notifications-with-subscribers "[$(n ACTUAL 1),$(n ACTUAL 3),$(n ACTUAL 5),$(n FORECASTED 5)]"
fi
