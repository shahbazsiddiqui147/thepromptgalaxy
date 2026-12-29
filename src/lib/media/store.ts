/**
 * Where image files live: the R2 bucket when it is configured, a local folder
 * otherwise (development and tests). Neither ever writes over an existing name.
 */
import { mkdir, rm, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { DeleteObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { r2Config } from '@/lib/storage'

export type MediaStore = {
  has(name: string): Promise<boolean>
  /** Throws a NameTaken error rather than replace a file. */
  put(name: string, data: Buffer): Promise<void>
  remove(name: string): Promise<void>
}

export class NameTaken extends Error {}

export const localMediaDir = () => path.resolve(process.env.MEDIA_DIR || 'media')

function localStore(): MediaStore {
  const file = (name: string) => path.join(localMediaDir(), path.basename(name))
  return {
    has: (name) => stat(file(name)).then(() => true, () => false),
    async put(name, data) {
      await mkdir(localMediaDir(), { recursive: true })
      await writeFile(file(name), data, { flag: 'wx' }).catch((error) => {
        throw error.code === 'EEXIST' ? new NameTaken(name) : error
      })
    },
    remove: (name) => rm(file(name), { force: true }),
  }
}

const status = (error: unknown) => (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode

export function mediaStore(): MediaStore {
  const config = r2Config()
  if (!config) return localStore()
  const client = new S3Client({
    endpoint: config.endpoint,
    region: 'auto',
    forcePathStyle: true,
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
    // R2 does not implement the newer default checksums of the AWS SDK.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  })
  const Bucket = config.bucket
  return {
    async has(name) {
      try {
        await client.send(new HeadObjectCommand({ Bucket, Key: name }))
        return true
      } catch (error) {
        if (status(error) === 404) return false
        throw error
      }
    },
    async put(name, data) {
      try {
        await client.send(new PutObjectCommand({ Bucket, Key: name, Body: data, ContentType: 'image/webp', IfNoneMatch: '*' }))
      } catch (error) {
        if (status(error) === 412) throw new NameTaken(name)
        throw error
      }
    },
    async remove(name) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: name }))
    },
  }
}
