import { createCipheriv, createHash, randomBytes } from 'node:crypto';

const SENSITIVE_KEY_RE = /(api[_-]?key|secret|token|password|authorization)/i;
const MASK = '********';

function getEncryptionKey(): Buffer {
  const raw = process.env.PROVIDER_ENCRYPTION_KEY;
  if (!raw) {
    throw new Error('PROVIDER_ENCRYPTION_KEY is required to store provider secrets');
  }
  return createHash('sha256').update(raw).digest();
}

function encryptString(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function encryptProviderConfig(config: Record<string, unknown>): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(config)) {
    if (SENSITIVE_KEY_RE.test(key) && typeof value === 'string' && value) {
      output[key] = encryptString(value);
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      output[key] = encryptProviderConfig(value as Record<string, unknown>);
    } else {
      output[key] = value;
    }
  }
  return output;
}

export function maskProviderConfig(config: Record<string, unknown>): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(config)) {
    if (SENSITIVE_KEY_RE.test(key)) {
      output[key] = MASK;
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      output[key] = maskProviderConfig(value as Record<string, unknown>);
    } else {
      output[key] = value;
    }
  }
  return output;
}
