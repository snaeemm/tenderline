#!/usr/bin/env node
import { App } from "aws-cdk-lib";
import { TenderlineStack } from "../lib/stack";

const app = new App();
new TenderlineStack(app, "Tenderline", {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: process.env.CDK_DEFAULT_REGION ?? "us-east-1" },
  budgetEmail: app.node.tryGetContext("budgetEmail") ?? process.env.BUDGET_EMAIL,
  // CloudFront needs a verified account; without it the Lambda serves the site via API Gateway.
  useCdn: (app.node.tryGetContext("useCdn") ?? process.env.USE_CDN ?? "true") !== "false",
  useBedrock: (app.node.tryGetContext("useBedrock") ?? process.env.USE_BEDROCK ?? "true") !== "false",
  bedrockModelId: app.node.tryGetContext("bedrockModelId") ?? "amazon.nova-lite-v1:0",
  description: "Tenderline portfolio prototype (fictional data; not affiliated with Dubai RTA). Free-tier oriented.",
});
