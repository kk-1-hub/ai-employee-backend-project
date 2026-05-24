import { createHash, createHmac } from 'node:crypto';
import path from 'node:path';
import { nanoid } from 'nanoid';
import type { PresignedUpload, StorageClient } from './core';

const defaultExpiresIn = 600;

function requireEnv(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required for S3 storage`);
  return value;
}

function sanitizePart(value: string) {
  return value.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/-+/g, '-').slice(0, 80) || 'file';
}

function buildObjectKey(input: { accountId: string; scope: string; fileName: string }) {
  const ext = sanitizePart(path.extname(input.fileName).toLowerCase());
  const base = sanitizePart(path.basename(input.fileName, path.extname(input.fileName)));
  return `${sanitizePart(input.scope)}/${sanitizePart(input.accountId)}/${Date.now()}-${base}-${nanoid(8)}${ext}`;
}

function isoParts(now = new Date()) {
  const compact = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: compact,
    dateStamp: compact.slice(0, 8),
  };
}

function hmac(key: Buffer | string, value: string) {
  return createHmac('sha256', key).update(value).digest();
}

function signingKey(secret: string, dateStamp: string, region: string) {
  const dateKey = hmac(`AWS4${secret}`, dateStamp);
  const regionKey = hmac(dateKey, region);
  const serviceKey = hmac(regionKey, 's3');
  return hmac(serviceKey, 'aws4_request');
}

function sha256Hex(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

function encodePathname(value: string) {
  return value
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function sortedQuery(params: URLSearchParams) {
  return [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');
}

export class S3StorageClient implements StorageClient {
  async createPresignedUpload(input: {
    accountId: string;
    scope: string;
    fileName: string;
    contentType: string;
  }): Promise<PresignedUpload> {
    const objectKey = buildObjectKey(input);
    const region = process.env.OSS_REGION ?? 'auto';
    const accessKey = requireEnv('OSS_ACCESS_KEY');
    const secret = requireEnv('OSS_SECRET');
    const bucket = requireEnv('OSS_BUCKET');
    const endpoint = new URL(process.env.OSS_ENDPOINT ?? `https://${bucket}.s3.${region}.amazonaws.com`);
    const publicBase = (process.env.OSS_CDN_DOMAIN ?? `${endpoint.origin}`).replace(/\/$/, '');
    const { amzDate, dateStamp } = isoParts();
    const credential = `${accessKey}/${dateStamp}/${region}/s3/aws4_request`;
    const pathname = `${endpoint.pathname.replace(/\/$/, '')}/${objectKey}`.replace(/\/+/g, '/');
    const params = new URLSearchParams({
      'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
      'X-Amz-Credential': credential,
      'X-Amz-Date': amzDate,
      'X-Amz-Expires': String(defaultExpiresIn),
      'X-Amz-SignedHeaders': 'host',
      'X-Amz-Content-Sha256': 'UNSIGNED-PAYLOAD',
    });

    const canonicalQuery = sortedQuery(params);
    const canonicalRequest = [
      'PUT',
      encodePathname(pathname),
      canonicalQuery,
      `host:${endpoint.host}`,
      '',
      'host',
      'UNSIGNED-PAYLOAD',
    ].join('\n');
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      `${dateStamp}/${region}/s3/aws4_request`,
      sha256Hex(canonicalRequest),
    ].join('\n');
    const signature = createHmac('sha256', signingKey(secret, dateStamp, region)).update(stringToSign).digest('hex');
    params.set('X-Amz-Signature', signature);

    return {
      objectKey,
      uploadUrl: `${endpoint.origin}${pathname}?${sortedQuery(params)}`,
      publicUrl: `${publicBase}/${objectKey}`,
      method: 'PUT',
      headers: { 'content-type': input.contentType },
      expiresIn: defaultExpiresIn,
    };
  }

  async putObject(): Promise<{ publicUrl: string }> {
    throw new Error('S3StorageClient does not support server-side putObject; use presigned uploadUrl');
  }
}
