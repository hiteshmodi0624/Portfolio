import { App } from 'aws-cdk-lib'
import { Match, Template } from 'aws-cdk-lib/assertions'
import { describe, expect, it } from 'vitest'
import { ThreecommaSiteStack } from '../lib/threecomma-site-stack'

const CERT = 'arn:aws:acm:us-east-1:111111111111:certificate/abc'

function synth(props: { domainName?: string; certificateArn?: string } = {}): Template {
  const app = new App()
  const stack = new ThreecommaSiteStack(app, 'TestStack', {
    env: { account: '111111111111', region: 'us-east-1' },
    ...props,
  })
  return Template.fromStack(stack)
}

describe('ThreecommaSiteStack — CloudFront domain only', () => {
  const template = synth()

  it('keeps the bucket private behind CloudFront OAC, https only', () => {
    template.hasResourceProperties('AWS::S3::Bucket', {
      PublicAccessBlockConfiguration: Match.objectLike({ BlockPublicPolicy: true }),
    })
    template.resourceCountIs('AWS::CloudFront::OriginAccessControl', 1)
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        DefaultCacheBehavior: Match.objectLike({ ViewerProtocolPolicy: 'redirect-to-https' }),
      }),
    })
  })

  it('rewrites extensionless paths so /privacy serves privacy/index.html', () => {
    template.hasResourceProperties('AWS::CloudFront::Function', {
      FunctionCode: Match.stringLikeRegexp("/index.html"),
    })
  })

  it('serves the styled 404 page for missing keys', () => {
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        CustomErrorResponses: Match.arrayWith([
          Match.objectLike({ ErrorCode: 403, ResponseCode: 404, ResponsePagePath: '/404.html' }),
        ]),
      }),
    })
  })

  it('has no aliases and creates no DNS records (DNS lives at the registrar)', () => {
    const dists = template.findResources('AWS::CloudFront::Distribution')
    const config = Object.values(dists)[0]?.Properties.DistributionConfig
    expect(config.Aliases).toBeUndefined()
    template.resourceCountIs('AWS::Route53::RecordSet', 0)
  })
})

describe('ThreecommaSiteStack — custom domain', () => {
  it('aliases apex + www with the imported us-east-1 certificate', () => {
    const template = synth({ domainName: 'threecomma.in', certificateArn: CERT })
    template.hasResourceProperties('AWS::CloudFront::Distribution', {
      DistributionConfig: Match.objectLike({
        Aliases: ['threecomma.in', 'www.threecomma.in'],
        ViewerCertificate: Match.objectLike({ AcmCertificateArn: CERT }),
      }),
    })
    template.resourceCountIs('AWS::CertificateManager::Certificate', 0)
  })

  it('refuses a domain without a certificate', () => {
    expect(() => synth({ domainName: 'threecomma.in' })).toThrow(/certificateArn/)
  })
})
