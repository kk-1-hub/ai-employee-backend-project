import { eq } from 'drizzle-orm';
import { db } from '../../shared/db/client';
import { accounts, developerProfiles, userProfiles } from '../../shared/db/schema';

export type Account = typeof accounts.$inferSelect;
export type UserProfile = typeof userProfiles.$inferSelect;
export type DeveloperProfile = typeof developerProfiles.$inferSelect;

export async function findAccount(accountId: string): Promise<Account | undefined> {
  const rows = await db.select().from(accounts).where(eq(accounts.id, accountId)).limit(1);
  return rows[0];
}

export async function findUserProfile(accountId: string): Promise<UserProfile | undefined> {
  const rows = await db.select().from(userProfiles).where(eq(userProfiles.accountId, accountId)).limit(1);
  return rows[0];
}

export async function findDeveloperProfile(accountId: string): Promise<DeveloperProfile | undefined> {
  const rows = await db
    .select()
    .from(developerProfiles)
    .where(eq(developerProfiles.accountId, accountId))
    .limit(1);
  return rows[0];
}

export async function upsertUserProfile(
  accountId: string,
  input: { companyName?: string; badge?: string; certified?: boolean },
): Promise<UserProfile> {
  const rows = await db
    .insert(userProfiles)
    .values({
      accountId,
      companyName: input.companyName,
      badge: input.badge,
      certified: input.certified ?? false,
      updatedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: userProfiles.accountId,
      set: {
        companyName: input.companyName,
        badge: input.badge,
        certified: input.certified,
        updatedAt: new Date(),
      },
    })
    .returning();
  return rows[0];
}

export async function upsertDeveloperProfile(accountId: string, studioName: string): Promise<DeveloperProfile> {
  const rows = await db
    .insert(developerProfiles)
    .values({
      accountId,
      studioName,
    })
    .onConflictDoUpdate({
      target: developerProfiles.accountId,
      set: {
        studioName,
      },
    })
    .returning();
  return rows[0];
}
