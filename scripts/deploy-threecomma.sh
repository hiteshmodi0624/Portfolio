#!/usr/bin/env bash
# scripts/deploy-threecomma.sh — deploys threecomma.in: npm run deploy:threecomma
#
# Separate from deploy-prod.sh (the portfolio) on purpose: different AWS
# account (the `default` profile), and threecomma.in's DNS lives at Hostinger,
# not Route53, so nothing here writes DNS. Idempotent:
#   1. finds or requests the us-east-1 ACM cert (apex + www) and prints the
#      validation CNAMEs to add at Hostinger;
#   2. deploys ThreecommaSite — with the domain aliases only once the cert is
#      ISSUED, otherwise on its CloudFront domain;
#   3. syncs threecomma/site to S3, invalidates, health-checks.
# ponytail: the cert is requested by CLI, not CDK, because a CDK cert with
# off-AWS DNS blocks the stack until a human adds records. Upgrade path: move
# the zone to Route53 and validate in-stack like PortfolioSite.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

DOMAIN="threecomma.in"
REGION="us-east-1"
EXPECTED_ACCOUNT="${THREECOMMA_ACCOUNT:-466200807927}"
export AWS_PROFILE="${AWS_PROFILE:-default}"

banner() { echo ""; echo "==> $1"; }

ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
if [ "$ACCOUNT" != "$EXPECTED_ACCOUNT" ]; then
  echo "REFUSING: profile $AWS_PROFILE resolves to $ACCOUNT, expected $EXPECTED_ACCOUNT" >&2
  echo "(override with THREECOMMA_ACCOUNT=<id> if that is genuinely intended)" >&2
  exit 1
fi
export CDK_DEFAULT_ACCOUNT="$ACCOUNT" CDK_DEFAULT_REGION="$REGION"
echo "account=$ACCOUNT profile=$AWS_PROFILE region=$REGION"

banner "Site content tests"
node --test threecomma/test/*.test.mjs

banner "CDK bootstrap (no-op when already bootstrapped)"
if ! aws cloudformation describe-stacks --region "$REGION" --stack-name CDKToolkit >/dev/null 2>&1; then
  (cd infra && npx cdk bootstrap "aws://$ACCOUNT/$REGION")
fi

banner "ACM certificate for $DOMAIN + www.$DOMAIN"
CERT_ARN="$(aws acm list-certificates --region "$REGION" \
  --certificate-statuses ISSUED PENDING_VALIDATION \
  --query "CertificateSummaryList[?DomainName=='$DOMAIN'].CertificateArn | [0]" --output text)"
if [ -z "$CERT_ARN" ] || [ "$CERT_ARN" = "None" ]; then
  CERT_ARN="$(aws acm request-certificate --region "$REGION" --domain-name "$DOMAIN" \
    --subject-alternative-names "www.$DOMAIN" --validation-method DNS \
    --idempotency-token threecommain --query CertificateArn --output text)"
  sleep 10 # ACM fills in the validation records a few seconds after the request
fi
CERT_STATUS="$(aws acm describe-certificate --region "$REGION" --certificate-arn "$CERT_ARN" \
  --query Certificate.Status --output text)"
echo "cert: $CERT_ARN ($CERT_STATUS)"
aws acm describe-certificate --region "$REGION" --certificate-arn "$CERT_ARN" \
  --query 'Certificate.DomainValidationOptions[].[DomainName,ValidationStatus,ResourceRecord.Type,ResourceRecord.Name,ResourceRecord.Value]' \
  --output table

banner "Deploy ThreecommaSite"
CDK_APP="npx tsx bin/threecomma-site.ts"
if [ "$CERT_STATUS" = "ISSUED" ]; then
  (cd infra && npx cdk deploy ThreecommaSite --app "$CDK_APP" --require-approval never \
    -c domainName="$DOMAIN" -c certificateArn="$CERT_ARN")
else
  echo "cert not ISSUED yet: deploying on the CloudFront domain only."
  echo "Add the validation CNAMEs above at Hostinger, then re-run this script."
  (cd infra && npx cdk deploy ThreecommaSite --app "$CDK_APP" --require-approval never)
fi

out() {
  aws cloudformation describe-stacks --region "$REGION" --stack-name ThreecommaSite \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text
}
BUCKET="$(out BucketName)"
DIST_ID="$(out DistributionId)"
CF_DOMAIN="$(out DistributionDomainName)"

banner "Sync threecomma/site -> s3://$BUCKET"
aws s3 sync threecomma/site "s3://$BUCKET" --delete --cache-control "public,max-age=300"
aws cloudfront create-invalidation --distribution-id "$DIST_ID" --paths "/*" \
  --query Invalidation.Id --output text

banner "Health check"
for url in "https://$CF_DOMAIN/" "https://$CF_DOMAIN/privacy" "https://$CF_DOMAIN/terms"; do
  echo "$url -> $(curl -s -o /dev/null -w '%{http_code}' "$url")"
done
echo ""
echo "CloudFront domain: $CF_DOMAIN"
echo "Hostinger records for the site: @ ALIAS $CF_DOMAIN ; www CNAME $CF_DOMAIN"
