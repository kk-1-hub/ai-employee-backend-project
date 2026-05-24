import { createSign, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Order } from '../orders/repository';

export interface JsapiPayParams {
  timeStamp: string;
  nonceStr: string;
  package: string;
  signType: 'RSA';
  paySign: string;
}

function requireEnv(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function nonce() {
  return randomBytes(16).toString('hex');
}

function privateKey() {
  if (process.env.WECHAT_PAY_PRIVATE_KEY) return process.env.WECHAT_PAY_PRIVATE_KEY;
  const keyPath = requireEnv('WECHAT_PAY_PRIVATE_KEY_PATH');
  return readFileSync(keyPath, 'utf8');
}

function signMessage(message: string) {
  const signer = createSign('RSA-SHA256');
  signer.update(message);
  signer.end();
  return signer.sign(privateKey(), 'base64');
}

export function hasWechatPayConfig() {
  return Boolean(
    process.env.WECHAT_APP_ID &&
      process.env.WECHAT_PAY_MCH_ID &&
      process.env.WECHAT_PAY_CERT_SERIAL &&
      process.env.WECHAT_PAY_NOTIFY_URL &&
      (process.env.WECHAT_PAY_PRIVATE_KEY || process.env.WECHAT_PAY_PRIVATE_KEY_PATH),
  );
}

function authorizationHeader(method: string, urlPath: string, body: string) {
  const mchId = requireEnv('WECHAT_PAY_MCH_ID');
  const serial = requireEnv('WECHAT_PAY_CERT_SERIAL');
  const timestamp = String(Math.floor(Date.now() / 1000));
  const nonceStr = nonce();
  const message = `${method}\n${urlPath}\n${timestamp}\n${nonceStr}\n${body}\n`;
  const signature = signMessage(message);
  return `WECHATPAY2-SHA256-RSA2048 mchid="${mchId}",nonce_str="${nonceStr}",signature="${signature}",timestamp="${timestamp}",serial_no="${serial}"`;
}

export async function createWechatJsapiPayment(input: { order: Order; openId: string }): Promise<JsapiPayParams> {
  const urlPath = '/v3/pay/transactions/jsapi';
  const body = JSON.stringify({
    appid: requireEnv('WECHAT_APP_ID'),
    mchid: requireEnv('WECHAT_PAY_MCH_ID'),
    description: `千里聘 AI 员工录用 ${input.order.id}`,
    out_trade_no: input.order.id,
    notify_url: requireEnv('WECHAT_PAY_NOTIFY_URL'),
    amount: {
      total: Math.max(1, Math.round(Number(input.order.amount) * 100)),
      currency: 'CNY',
    },
    payer: {
      openid: input.openId,
    },
  });

  const res = await fetch(`https://api.mch.weixin.qq.com${urlPath}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json',
      authorization: authorizationHeader('POST', urlPath, body),
    },
    body,
  });
  const payload = (await res.json()) as { prepay_id?: string; message?: string; code?: string };
  if (!res.ok || !payload.prepay_id) {
    throw new Error(payload.message ?? payload.code ?? 'WeChat Pay JSAPI prepay failed');
  }

  const timeStamp = String(Math.floor(Date.now() / 1000));
  const nonceStr = nonce();
  const pkg = `prepay_id=${payload.prepay_id}`;
  const paySign = signMessage(`${requireEnv('WECHAT_APP_ID')}\n${timeStamp}\n${nonceStr}\n${pkg}\n`);

  return {
    timeStamp,
    nonceStr,
    package: pkg,
    signType: 'RSA',
    paySign,
  };
}
