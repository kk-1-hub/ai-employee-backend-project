import { AppError } from '../../shared/errors';
import { createAccount, findAccountById, findAccountByOpenId, type Account } from './repository';
import { code2Session } from './wechat';
import { consumeRefreshToken, issueRefreshToken, revokeRefreshToken, signAccessToken } from '../../shared/auth/token';
import type { WechatLoginBody } from './dto';

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  account: Account;
  isNewUser: boolean;
}

export async function loginWithWechat(input: WechatLoginBody): Promise<AuthSession> {
  const session = await code2Session(input.code);
  let account = await findAccountByOpenId(session.openId);
  const isNewUser = !account;

  if (!account) {
    account = await createAccount({
      openId: session.openId,
      unionId: session.unionId,
    });
  }

  return {
    accessToken: signAccessToken(account.id),
    refreshToken: await issueRefreshToken(account.id),
    account,
    isNewUser,
  };
}

export async function refreshAccessToken(refreshToken: string): Promise<{ accessToken: string }> {
  const accountId = await consumeRefreshToken(refreshToken);
  const account = await findAccountById(accountId);
  if (!account) {
    throw new AppError('AUTH_REFRESH_INVALID', 401, 'Invalid refresh token');
  }
  return { accessToken: signAccessToken(account.id) };
}

export async function logout(refreshToken?: string): Promise<void> {
  if (refreshToken) await revokeRefreshToken(refreshToken);
}
