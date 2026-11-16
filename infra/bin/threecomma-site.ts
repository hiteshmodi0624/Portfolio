#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib'
import { ThreecommaSiteStack } from '../lib/threecomma-site-stack'

const app = new cdk.App()

new ThreecommaSiteStack(app, 'ThreecommaSite', {
  // us-east-1: the imported CloudFront certificate must live there.
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'us-east-1' },
  domainName: app.node.tryGetContext('domainName'),
  certificateArn: app.node.tryGetContext('certificateArn'),
})
