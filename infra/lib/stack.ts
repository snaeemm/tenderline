import * as path from "node:path";
import { CfnOutput, Duration, RemovalPolicy, Stack, StackProps } from "aws-cdk-lib";
import { Construct } from "constructs";
import * as apigw from "aws-cdk-lib/aws-apigatewayv2";
import * as integrations from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as budgets from "aws-cdk-lib/aws-budgets";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import * as iam from "aws-cdk-lib/aws-iam";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as logs from "aws-cdk-lib/aws-logs";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as s3deploy from "aws-cdk-lib/aws-s3-deployment";
import { Platform } from "aws-cdk-lib/aws-ecr-assets";

interface Props extends StackProps { budgetEmail?: string; useBedrock: boolean; bedrockModelId: string; useCdn: boolean }

/**
 * Cheapest viable deployment. Nothing here bills per hour:
 *   CloudFront -> S3 (static Next.js export)
 *   CloudFront /api/* -> API Gateway HTTP API -> Lambda (container, arm64)
 *   Lambda state (SQLite + PDFs) in the same private S3 bucket; Bedrock on demand (optional)
 */
export class TenderlineStack extends Stack {
  constructor(scope: Construct, id: string, props: Props) {
    super(scope, id, props);
    const root = path.join(__dirname, "..", "..");

    // One private bucket: site/ (frontend), state/ (DB + uploads). Deleted with the stack.
    const bucket = new s3.Bucket(this, "Bucket", {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL, enforceSSL: true, encryption: s3.BucketEncryption.S3_MANAGED,
      removalPolicy: RemovalPolicy.DESTROY, autoDeleteObjects: true,
    });

    const fn = new lambda.DockerImageFunction(this, "Api", {
      code: lambda.DockerImageCode.fromImageAsset(root, { file: "backend/Dockerfile.lambda", platform: Platform.LINUX_ARM64, exclude: ["frontend", "infra", "**/.venv", "backend/var", "**/node_modules", ".git", "media"] }),
      architecture: lambda.Architecture.ARM_64,
      memorySize: 1536, timeout: Duration.seconds(180),
      // New accounts have a 10-concurrency limit, so reserved concurrency is not allowed; low-traffic demo.
      logRetention: logs.RetentionDays.ONE_WEEK,
      environment: {
        STATE_BUCKET: bucket.bucketName, DATA_DIR: "/tmp/data", APP_ROOT: "/var/task",
        LLM_PROVIDER: props.useBedrock ? "bedrock" : "none", BEDROCK_MODEL_ID: props.bedrockModelId, BEDROCK_REGION: "us-east-1",
        CORS_ORIGINS: "*", LANGSMITH_TRACING: "false",
      },
    });
    bucket.grantReadWrite(fn, "state/*");
    bucket.grantRead(fn);
    fn.addToRolePolicy(new iam.PolicyStatement({ actions: ["lambda:InvokeFunction"], resources: [`arn:aws:lambda:${this.region}:${this.account}:function:*`] }));
    if (props.useBedrock) {
      fn.addToRolePolicy(new iam.PolicyStatement({
        actions: ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream", "bedrock:Converse", "bedrock:ConverseStream"],
        resources: ["*"],
      }));
    }

    const api = new apigw.HttpApi(this, "HttpApi", {
      defaultIntegration: new integrations.HttpLambdaIntegration("ApiIntegration", fn),
    });

    let siteUrl = api.apiEndpoint;
    if (props.useCdn) {
    // CloudFront: static site from S3 (OAC) + /api/* to the HTTP API, same origin (no CORS needed).
    const rewrite = new cloudfront.Function(this, "IndexRewrite", {
      code: cloudfront.FunctionCode.fromInline(
        "function handler(e){var r=e.request;if(r.uri.endsWith('/')){r.uri+='index.html';}else if(!r.uri.includes('.')){r.uri+='/index.html';}return r;}"),
    });
    const dist = new cloudfront.Distribution(this, "Cdn", {
      priceClass: cloudfront.PriceClass.PRICE_CLASS_100,
      defaultRootObject: "index.html",
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(bucket, { originPath: "/site" }),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        functionAssociations: [{ function: rewrite, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST }],
      },
      additionalBehaviors: {
        "/api/*": {
          origin: new origins.HttpOrigin(`${api.apiId}.execute-api.${this.region}.amazonaws.com`),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        },
      },
    });

    new s3deploy.BucketDeployment(this, "Site", {
      sources: [s3deploy.Source.asset(path.join(root, "frontend", "out"))],
      destinationBucket: bucket, destinationKeyPrefix: "site", distribution: dist, distributionPaths: ["/*"],
      memoryLimit: 256,
    });
      siteUrl = `https://${dist.distributionDomainName}`;
    }

    // $5 monthly cost budget with early warnings ($1, $3) and a forecast alert at $5.
    // AWS::Budgets::Budget only exists in some regions (not eu-north-1); deploy-aws.sh creates it via the CLI there.
    if (props.budgetEmail && this.region === "us-east-1") {
      const subscribers = [{ subscriptionType: "EMAIL", address: props.budgetEmail }];
      const n = (threshold: number, type: string) => ({ notification: { comparisonOperator: "GREATER_THAN", notificationType: type, threshold, thresholdType: "ABSOLUTE_VALUE" }, subscribers });
      new budgets.CfnBudget(this, "Budget", {
        budget: { budgetName: "tenderline-5usd", budgetType: "COST", timeUnit: "MONTHLY", budgetLimit: { amount: 5, unit: "USD" } },
        notificationsWithSubscribers: [n(1, "ACTUAL"), n(3, "ACTUAL"), n(5, "ACTUAL"), n(5, "FORECASTED")],
      });
    }

    new CfnOutput(this, "Url", { value: siteUrl });
    new CfnOutput(this, "ApiUrl", { value: api.apiEndpoint });
    new CfnOutput(this, "BucketName", { value: bucket.bucketName });
    new CfnOutput(this, "FunctionName", { value: fn.functionName });
  }
}
