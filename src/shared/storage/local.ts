import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { nanoid } from 'nanoid';
import { connection } from '../queue';
import type { PresignedUpload, StorageClient } from './core';

const uploadPrefix = 'upload-token:';
const defaultExpiresIn = 600;

function storageDir() {
  return process.env.STORAGE_LOCAL_DIR ?? '.uploads';
}

function publicBaseUrl() {
  return (process.env.STORAGE_PUBLIC_BASE_URL ?? process.env.OSS_CDN_DOMAIN ?? '/uploads').replace(/\/$/, '');
}

function sanitizePart(value: string) {
  return value.replace(/[^a-zA-Z0-9._-]/g, '-').replace(/-+/g, '-').slice(0, 80) || 'file';
}

function buildObjectKey(input: { accountId: string; scope: string; fileName: string }) {
  const ext = sanitizePart(path.extname(input.fileName).toLowerCase());
  const base = sanitizePart(path.basename(input.fileName, path.extname(input.fileName)));
  return `${sanitizePart(input.scope)}/${sanitizePart(input.accountId)}/${Date.now()}-${base}-${nanoid(8)}${ext}`;
}

export class LocalStorageClient implements StorageClient {
  async createPresignedUpload(input: {
    accountId: string;
    scope: string;
    fileName: string;
    contentType: string;
  }): Promise<PresignedUpload> {
    const objectKey = buildObjectKey(input);
    const token = nanoid(32);
    await connection.set(
      `${uploadPrefix}${token}`,
      JSON.stringify({ objectKey, contentType: input.contentType }),
      'EX',
      defaultExpiresIn,
    );

    return {
      objectKey,
      uploadUrl: `/api/v1/uploads/local/${token}`,
      publicUrl: `${publicBaseUrl()}/${objectKey}`,
      method: 'PUT',
      headers: { 'content-type': input.contentType },
      expiresIn: defaultExpiresIn,
    };
  }

  async putObject(input: { objectKey: string; contentType: string; body: Buffer }) {
    const filePath = path.join(storageDir(), input.objectKey);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, input.body);
    return { publicUrl: `${publicBaseUrl()}/${input.objectKey}` };
  }
}

export async function consumeUploadToken(token: string) {
  const key = `${uploadPrefix}${token}`;
  const raw = await connection.get(key);
  if (!raw) return null;
  await connection.del(key);
  return JSON.parse(raw) as { objectKey: string; contentType: string };
}
