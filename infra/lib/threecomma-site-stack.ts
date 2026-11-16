import * as cdk from 'aws-cdk-lib'
import * as acm from 'aws-cdk-lib/aws-certificatemanager'
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront'
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins'
import * as s3 from 'aws-cdk-lib/aws-s3'
import type { Construct } from 'constructs'
import { INDEX_REWRITE_CODE } from './portfolio-site-stack'

export interface ThreecommaSiteStackProps extends cdk.StackProps {
  /** Apex domain, e.g. "threecomma.in". Omit to serve on the CloudFront domain only. */
  domainName?: string
  /**
   * Issued us-east-1 ACM certificate covering domainName + www. Imported, not
   * created: threecomma.in's DNS lives at the registrar (Hostinger), so the
   * cert is validated there and this stack never waits on DNS.
   */
  certificateArn?: string
}

/** threecomma.in — plain static files from threecomma/site behind private S3 + CloudFront. */
export class ThreecommaSiteStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: ThreecommaSiteStackProps = {}) {
    super(scope, id, props)
    const { domainName, certificateArn } = props

    if (domainName && !certificateArn) {
      throw new Error('certificateArn is required when domainName is set')
    }

    const siteBucket = new s3.Bucket(this, 'SiteBucket', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    })

    const indexRewriteFunction = new cloudfront.Function(this, 'IndexRewriteFn', {
      runtime: cloudfront.FunctionRuntime.JS_2_0,
      code: cloudfront.FunctionCode.fromInline(INDEX_REWRITE_CODE),
    })

    const certificate =
      domainName && certificateArn
        ? acm.Certificate.fromCertificateArn(this, 'SiteCertificate', certificateArn)
        : undefined

    const distribution = new cloudfront.Distribution(this, 'SiteDistribution', {
      comment: 'threecomma.in company site (static)',
      defaultRootObject: 'index.html',
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(siteBucket),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        // Files carry their own Cache-Control from the s3 sync (max-age=300).
        cachePolicy: cloudfront.CachePolicy.CACHING_OPTIMIZED,
        responseHeadersPolicy: cloudfront.ResponseHeadersPolicy.SECURITY_HEADERS,
        functionAssociations: [
          { function: indexRewriteFunction, eventType: cloudfront.FunctionEventType.VIEWER_REQUEST },
        ],
      },
      errorResponses: [403, 404].map((httpStatus) => ({
        httpStatus, // S3+OAC answers 403 for missing keys
        responseHttpStatus: 404,
        responsePagePath: '/404.html',
        ttl: cdk.Duration.seconds(300),
      })),
      ...(domainName && certificate
        ? { domainNames: [domainName, `www.${domainName}`], certificate }
        : {}),
    })

    new cdk.CfnOutput(this, 'BucketName', { value: siteBucket.bucketName })
    new cdk.CfnOutput(this, 'DistributionId', { value: distribution.distributionId })
    new cdk.CfnOutput(this, 'DistributionDomainName', {
      value: distribution.distributionDomainName,
    })
  }
}
