import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  PutBucketCorsCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { Inject, Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'

import type { ApiEnvironment } from '@industria/validation'

@Injectable()
export class DocumentStorageService {
  private readonly bucket: string
  private readonly client: S3Client
  private readonly corsOrigins: string[]

  constructor(@Inject(ConfigService) config: ConfigService<ApiEnvironment>) {
    this.bucket = config.getOrThrow('S3_BUCKET', { infer: true })
    this.corsOrigins = config.getOrThrow('CORS_ORIGINS', { infer: true })
    this.client = new S3Client({
      credentials: {
        accessKeyId: config.getOrThrow('S3_ACCESS_KEY', { infer: true }),
        secretAccessKey: config.getOrThrow('S3_SECRET_KEY', { infer: true }),
      },
      endpoint: config.getOrThrow('S3_ENDPOINT', { infer: true }),
      forcePathStyle: config.getOrThrow('S3_FORCE_PATH_STYLE', { infer: true }),
      region: config.getOrThrow('S3_REGION', { infer: true }),
    })
  }

  async createUploadUrl(input: {
    mediaType: string
    objectKey: string
    sha256: string
    sizeBytes: number
  }) {
    await this.ensureBucket()
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      ContentLength: input.sizeBytes,
      ContentType: input.mediaType,
      Key: input.objectKey,
      Metadata: { sha256: input.sha256.toLocaleLowerCase() },
    })
    return getSignedUrl(this.client, command, { expiresIn: 600 })
  }

  async createDownloadUrl(objectKey: string): Promise<string> {
    return getSignedUrl(
      this.client,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: objectKey,
        ResponseContentDisposition: 'attachment',
      }),
      { expiresIn: 300 },
    )
  }

  async verifyUploadedObject(input: {
    objectKey: string
    sha256: string
    sizeBytes: number
  }): Promise<boolean> {
    const object = await this.client.send(
      new HeadObjectCommand({ Bucket: this.bucket, Key: input.objectKey }),
    )
    return (
      object.ContentLength === input.sizeBytes &&
      object.Metadata?.sha256?.toLocaleLowerCase() === input.sha256.toLocaleLowerCase()
    )
  }

  private async ensureBucket(): Promise<void> {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }))
    } catch {
      await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }))
    }
    await this.client.send(
      new PutBucketCorsCommand({
        Bucket: this.bucket,
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedHeaders: ['*'],
              AllowedMethods: ['GET', 'HEAD', 'PUT'],
              AllowedOrigins: this.corsOrigins,
              ExposeHeaders: ['ETag'],
              MaxAgeSeconds: 600,
            },
          ],
        },
      }),
    )
  }
}
