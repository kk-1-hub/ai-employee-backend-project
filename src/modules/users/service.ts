import { AppError } from '../../shared/errors';
import type { BecomeDeveloperBody, ProfileBody } from './dto';
import {
  findAccount,
  findDeveloperProfile,
  findUserProfile,
  upsertDeveloperProfile,
  upsertUserProfile,
} from './repository';

function resolveRole(userProfile: unknown, developerProfile: unknown): 'user' | 'developer' | 'both' {
  if (userProfile && developerProfile) return 'both';
  if (developerProfile) return 'developer';
  return 'user';
}

export async function getMe(accountId: string) {
  const account = await findAccount(accountId);
  if (!account) throw new AppError('ACCOUNT_NOT_FOUND', 404, 'Account not found');

  const [userProfile, developerProfile] = await Promise.all([
    findUserProfile(accountId),
    findDeveloperProfile(accountId),
  ]);

  return {
    account,
    userProfile: userProfile ?? null,
    developerProfile: developerProfile ?? null,
    role: resolveRole(userProfile, developerProfile),
  };
}

export async function updateProfile(accountId: string, input: ProfileBody) {
  const account = await findAccount(accountId);
  if (!account) throw new AppError('ACCOUNT_NOT_FOUND', 404, 'Account not found');
  const userProfile = await upsertUserProfile(accountId, input);
  return { userProfile };
}

export async function becomeDeveloper(accountId: string, input: BecomeDeveloperBody) {
  const account = await findAccount(accountId);
  if (!account) throw new AppError('ACCOUNT_NOT_FOUND', 404, 'Account not found');
  const developerProfile = await upsertDeveloperProfile(accountId, input.studioName);
  return { developerProfile };
}
