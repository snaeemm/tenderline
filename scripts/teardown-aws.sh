#!/usr/bin/env bash
# Remove everything Tenderline created in AWS. Usage: AWS_PROFILE=tenderline ./scripts/teardown-aws.sh [--all]
#   EC2 only: (cd infra && npx cdk destroy TenderlineEc2 --force)
#   --all also removes the CDK bootstrap stack (its S3 bucket + ECR repo) so nothing is left behind.
set -euo pipefail
cd "$(dirname "$0")/../infra"
: "${AWS_PROFILE:?set AWS_PROFILE}"
export AWS_REGION="${AWS_REGION:-us-east-1}" CDK_DEFAULT_REGION="${AWS_REGION:-us-east-1}"
export CDK_DEFAULT_ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
npx cdk destroy TenderlineEc2 --force --profile "$AWS_PROFILE" || true   # optional EC2 server, if deployed
npx cdk destroy Tenderline --force --profile "$AWS_PROFILE"   # bucket objects auto-deleted

if [[ "${1:-}" == "--all" ]]; then
  echo "==> Removing CDK bootstrap resources"
  for r in $(aws ecr describe-repositories --query "repositories[?starts_with(repositoryName,'cdk-')].repositoryName" --output text || true); do
    aws ecr delete-repository --repository-name "$r" --force >/dev/null && echo "deleted ECR $r"; done
  bkt=$(aws cloudformation describe-stack-resources --stack-name CDKToolkit --query "StackResources[?ResourceType=='AWS::S3::Bucket'].PhysicalResourceId" --output text || true)
  for b in $bkt; do aws s3 rm "s3://$b" --recursive >/dev/null || true; done
  aws cloudformation delete-stack --stack-name CDKToolkit && aws cloudformation wait stack-delete-complete --stack-name CDKToolkit || true
  for b in $bkt; do aws s3 rb "s3://$b" --force >/dev/null 2>&1 || true; done
fi
echo "Teardown complete. Billing > Bills should show ~\$0 next month."
