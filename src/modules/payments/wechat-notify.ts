import { createDecipheriv, createVerify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { AppError } from '../../shared/errors';

export interface WechatPayNotifyInput {
  body: unknown;
  rawBody: Buffer | undefined;
  headers: {
    'wechatpay-timestamp'?: string;
    'wechatpay-nonce'?: string;
    'wechatpay-signature'?: string;
    'wechatpay-serial'?: string;
  };
}

function platformCert() {
  if (process.env.WECHAT_PAY_PLATFORM_CERT) return process.env.WECHAT_PAY_PLATFORM_CERT;
  const path = process.env.WECHAT_PAY_PLATFORM_CERT_PATH;
  if (!path) return null;
  return readFileSync(path, 'utf8');
}

function apiV3Key() {
  const key = process.env.WECHAT_PAY_API_V3_KEY;
  if (!key || key.length !== 32) {
    throw new AppError('WECHAT_PAY_API_V3_KEY_REQUIRED', 500, 'WECHAT_PAY_API_V3_KEY must be a 32-byte string');
  }
  return Buffer.from(key, 'utf8');
}

function verifySignature(input: WechatPayNotifyInput) {
  const cert = platformCert();
  const rawBody = input.rawBody?.toString('utf8');
  const timestamp = input.headers['wechatpay-timestamp'];
  const nonce = input.headers['wechatpay-nonce'];
  const signature = input.headers['wechatpay-signature'];
  if (!cert || !rawBody || !timestamp || !nonce || !signature) {
    throw new AppError('WECHAT_PAY_NOTIFY_SIGNATURE_MISSING', 400, 'WechatPay signature headers are required');
  }

  const verifier = createVerify('RSA-SHA256');
  verifier.update(`${timestamp}\n${nonce}\n${rawBody}\n`);
  verifier.end();
  if (!verifier.verify(cert, signature, 'base64')) {
    throw new AppError('WECHAT_PAY_NOTIFY_SIGNATURE_INVALID', 401, 'WechatPay notify signature is invalid');
  }
}

function decryptResource(resource: { ciphertext: string; nonce: string; associated_data?: string }) {
  const payload = Buffer.from(resource.ciphertext, 'base64');
  const authTag = payload.subarray(payload.length - 16);
  const ciphertext = payload.subarray(0, payload.length - 16);
  const decipher = createDecipheriv('aes-256-gcm', apiV3Key(), Buffer.from(resource.nonce, 'utf8'));
  if (resource.associated_data) {
    decipher.setAAD(Buffer.from(resource.associated_data, 'utf8'));
  }
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  return JSON.parse(decrypted) as { out_trade_no: string; transaction_id: string; trade_state?: string };
}

export async function parseWechatPayNotify(input: WechatPayNotifyInput) {
  if (input.body && typeof input.body === 'object' && 'resource' in input.body) {
    verifySignature(input);
    const resource = (input.body as { resource: { ciphertext: string; nonce: string; associated_data?: string } }).resource;
    const decrypted = decryptResource(resource);
    if (decrypted.trade_state && decrypted.trade_state !== 'SUCCESS') {
      throw new AppError('WECHAT_PAY_NOTIFY_TRADE_STATE_INVALID', 409, 'WechatPay transaction is not successful');
    }
    return {
      orderId: decrypted.out_trade_no,
      transactionId: decrypted.transaction_id,
    };
  }

  const body = input.body as { orderId?: string; transactionId?: string } | null;
  if (!body?.orderId || !body?.transactionId) {
    throw new AppError('WECHAT_PAY_NOTIFY_INVALID', 400, 'Invalid WeChat Pay notify payload');
  }
  return {
    orderId: body.orderId,
    transactionId: body.transactionId,
  };
}
