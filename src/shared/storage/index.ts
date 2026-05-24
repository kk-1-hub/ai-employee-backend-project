import { LocalStorageClient } from './local';
import { S3StorageClient } from './s3';

export function storageClient() {
  if (process.env.STORAGE_DRIVER === 's3' || (process.env.OSS_ACCESS_KEY && process.env.OSS_SECRET && process.env.OSS_BUCKET)) {
    return new S3StorageClient();
  }
  return new LocalStorageClient();
}
