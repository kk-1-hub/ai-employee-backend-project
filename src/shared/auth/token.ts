import jwt, { type JwtPayload } from 'jsonwebtoken';
import { nanoid } from 'nanoid';
import { AppError } from '../errors';
import { connection } from '../queue';

const accessSecret = process.env.JWT_SECRET ?? 'dev-jwt-secret-change-me';
const refreshTtlSeconds = Number(process.env.JWT_REFRESH_TTL ?? 2_592_000);
const accessTtlSeconds = Number(process.env.JWT_ACCESS_TTL ?? 900);
const refreshKey = (token: string) => `auth:refresh:${token}`;

export interface AccessTokenPayload extends JwtPayload {
  sub: string;
}

export function signAccessToken(accountId: string): string {
  return jwt.sign({ sub: accountId }, accessSecret, { expiresIn: accessTtlSeconds });
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const payload = jwt.verify(token, accessSecret);
    if (!payload || typeof payload === 'string' || typeof payload.sub !== 'string') {
      throw new AppError('AUTH_TOKEN_INVALID', 401, 'Invalid access token');
    }
    return payload as AccessTokenPayload;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError('AUTH_TOKEN_INVALID', 401, 'Invalid access token');
  }
}

export async function issueRefreshToken(accountId: string): Promise<string> {
  const token = nanoid(48);
  await connection.set(refreshKey(token), accountId, 'EX', refreshTtlSeconds);
  return token;
}

export async function consumeRefreshToken(refreshToken: string): Promise<string> {
  const accountId = await connection.get(refreshKey(refreshToken));
  if (!accountId) {
    throw new AppError('AUTH_REFRESH_INVALID', 401, 'Invalid refresh token');
  }
  return accountId;
}

export async function revokeRefreshToken(refreshToken: string): Promise<void> {
  await connection.del(refreshKey(refreshToken));
}
