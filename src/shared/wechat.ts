import { connection } from './queue';

export async function getWechatAccessToken() {
  const appId = process.env.WECHAT_APP_ID;
  const secret = process.env.WECHAT_APP_SECRET;
  if (!appId || !secret) return null;

  const cacheKey = 'wechat:access_token';
  const cached = await connection.get(cacheKey);
  if (cached) return cached;

  const url = new URL('https://api.weixin.qq.com/cgi-bin/token');
  url.searchParams.set('grant_type', 'client_credential');
  url.searchParams.set('appid', appId);
  url.searchParams.set('secret', secret);

  const res = await fetch(url);
  const body = (await res.json()) as { access_token?: string; expires_in?: number; errcode?: number; errmsg?: string };
  if (!res.ok || !body.access_token) {
    throw new Error(body.errmsg ?? 'Failed to fetch WeChat access token');
  }

  const ttl = Math.max(60, Number(body.expires_in ?? 7200) - 120);
  await connection.set(cacheKey, body.access_token, 'EX', ttl);
  return body.access_token;
}

export async function sendWechatSubscribeMessage(input: {
  openId: string;
  templateId: string;
  page?: string;
  data: Record<string, { value: string }>;
}) {
  const token = await getWechatAccessToken();
  if (!token) return { sent: false as const };

  const url = new URL('https://api.weixin.qq.com/cgi-bin/message/subscribe/send');
  url.searchParams.set('access_token', token);

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      touser: input.openId,
      template_id: input.templateId,
      page: input.page ?? '/pages/my-ai/index',
      data: input.data,
    }),
  });
  const body = (await res.json()) as { errcode?: number; errmsg?: string };
  if (!res.ok || (body.errcode && body.errcode !== 0)) {
    throw new Error(body.errmsg ?? 'Failed to send WeChat subscribe message');
  }

  return { sent: true as const };
}
