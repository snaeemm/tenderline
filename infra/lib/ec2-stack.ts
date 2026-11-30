import * as path from "node:path";
import { CfnOutput, Stack, StackProps } from "aws-cdk-lib";
import { Construct } from "constructs";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as iam from "aws-cdk-lib/aws-iam";
import { DockerImageAsset, Platform } from "aws-cdk-lib/aws-ecr-assets";

/**
 * Optional second deployment target: the same container image on one EC2 instance.
 *   t4g.small (free-tier eligible, arm64) in the default VPC, public subnet, port 80 only.
 *   No SSH key: shell access is through SSM Session Manager. State is local to the instance.
 * Unlike the Lambda stack this bills per hour once outside the free tier, so tear it down after use:
 *   npx cdk destroy TenderlineEc2
 */
export class TenderlineEc2Stack extends Stack {
  constructor(scope: Construct, id: string, props: StackProps) {
    super(scope, id, props);
    const root = path.join(__dirname, "..", "..");

    const image = new DockerImageAsset(this, "Image", {
      directory: root, file: "backend/Dockerfile.lambda", platform: Platform.LINUX_ARM64,
      exclude: ["frontend", "infra", "**/.venv", "backend/var", "**/node_modules", ".git", "media"],
    });

    const vpc = ec2.Vpc.fromLookup(this, "DefaultVpc", { isDefault: true });
    const sg = new ec2.SecurityGroup(this, "Web", { vpc, description: "HTTP only", allowAllOutbound: true });
    sg.addIngressRule(ec2.Peer.anyIpv4(), ec2.Port.tcp(80), "HTTP");

    const role = new iam.Role(this, "Role", {
      assumedBy: new iam.ServicePrincipal("ec2.amazonaws.com"),
      managedPolicies: [iam.ManagedPolicy.fromAwsManagedPolicyName("AmazonSSMManagedInstanceCore")],
    });
    image.repository.grantPull(role);

    const userData = ec2.UserData.forLinux();
    userData.addCommands(
      "dnf install -y docker && systemctl enable --now docker",
      `aws ecr get-login-password --region ${this.region} | docker login --username AWS --password-stdin ${this.account}.dkr.ecr.${this.region}.amazonaws.com`,
      `docker run -d --restart unless-stopped --name tenderline -p 80:8080 -v /opt/tenderline:/data ` +
        `-e DATA_DIR=/data -e LLM_PROVIDER=none -e LANGSMITH_TRACING=false ` +
        `--entrypoint /var/lang/bin/python3 ${image.imageUri} -m uvicorn app.main:app --host 0.0.0.0 --port 8080`,
    );

    const instance = new ec2.Instance(this, "Server", {
      vpc, vpcSubnets: { subnetType: ec2.SubnetType.PUBLIC, availabilityZones: [`${this.region}b`] }, securityGroup: sg, role, userData,
      instanceType: new ec2.InstanceType("t4g.small"),
      machineImage: ec2.MachineImage.latestAmazonLinux2023({ cpuType: ec2.AmazonLinuxCpuType.ARM_64 }),
      blockDevices: [{ deviceName: "/dev/xvda", volume: ec2.BlockDeviceVolume.ebs(20, { encrypted: true }) }],
      requireImdsv2: true, associatePublicIpAddress: true,
    });

    new CfnOutput(this, "Url", { value: `http://${instance.instancePublicDnsName}` });
    new CfnOutput(this, "InstanceId", { value: instance.instanceId });
  }
}
