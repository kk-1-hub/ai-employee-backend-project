import { afterEach, describe, expect, it } from 'vitest';
import { storageClient } from './index';

const keys = [
  'STORAGE_DRIVER',
  'OSS_ACCESS_KEY',
  'OSS_SECRET',
  'OSS_BUCKET',
  'OSS_ENDPOINT',
  'OSS_REGION',
  'OSS_CDN_DOMAIN',
];

afterEach(() => {
  for (const key of keys) delete process.env[key];
});

describe('S3-compatible storage client', () => {
  it('creates a presigned PUT URL and public CDN URL', async () => {
    process.env.STORAGE_DRIVER = 's3';
    process.env.OSS_ACCESS_KEY = 'test-access-key';
    process.env.OSS_SECRET = 'test-secret';
    process.env.OSS_BUCKET = 'qianlipin-assets';
    process.env.OSS_ENDPOINT = 'https://assets.example.com';
    process.env.OSS_REGION = 'auto';
    process.env.OSS_CDN_DOMAIN = 'https://cdn.example.com';

    const presign = await storageClient().createPresignedUpload({
      accountId: 'acct_1',
      scope: 'avatars',
      fileName: 'avatar.png',
      contentType: 'image/png',
    });

    expect(presign.method).toBe('PUT');
    expect(presign.uploadUrl).toContain('https://assets.example.com/avatars/acct_1/');
    expect(presign.uploadUrl).toContain('X-Amz-Signature=');
    expect(presign.publicUrl).toContain('https://cdn.example.com/avatars/acct_1/');
  });
});
