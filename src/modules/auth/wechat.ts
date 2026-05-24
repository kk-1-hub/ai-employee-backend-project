import { AppError } from '../../shared/errors';

export interface WechatSession {
  openId: string;
  unionId?: string;
  sessionKey?: string;
}

interface WechatSessionResponse {
  openid?: string;
  unionid?: string;
  session_key?: string;
  errcode?: number;
  errmsg?: string;
}

export async function code2Session(code: string): Promise<WechatSession> {
  const appId = process.env.WECHAT_APP_ID;
  const secret = process.env.WECHAT_APP_SECRET;
  const useDevMock = process.env.WECHAT_DEV_MOCK === 'true' || !appId || !secret;

  if (useDevMock) {
    return { openId: `dev_${code}`, sessionKey: `dev_session_${code}` };
  }

  const url = new URL('https://api.weixin.qq.com/sns/jscode2session');
  url.searchParams.set('appid', appId);
  url.searchParams.set('secret', secret);
  url.searchParams.set('js_code', code);
  url.searchParams.set('grant_type', 'authorization_code');

  const response = await fetch(url);
  if (!response.ok) {
    throw new AppError('WECHAT_LOGIN_FAILED', 502, 'WeChat jscode2session request failed');
  }

  const body = (await response.json()) as WechatSessionResponse;
  if (!body.openid) {
    throw new AppError('WECHAT_LOGIN_FAILED', 502, body.errmsg ?? 'WeChat did not return openid', body);
  }

  return {
    openId: body.openid,
    unionId: body.unionid,
    sessionKey: body.session_key,
  };
}
