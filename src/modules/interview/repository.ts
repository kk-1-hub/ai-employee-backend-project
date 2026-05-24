import { asc, eq } from 'drizzle-orm';
import { db } from '../../shared/db/client';
import { interviewMessages, interviewSessions } from '../../shared/db/schema';

export type InterviewSession = typeof interviewSessions.$inferSelect;
export type InterviewMessage = typeof interviewMessages.$inferSelect;

export async function createSession(input: { userId: string; agentId: string }): Promise<InterviewSession> {
  const [session] = await db
    .insert(interviewSessions)
    .values({
      userId: input.userId,
      agentId: input.agentId,
      status: 'active',
    })
    .returning();
  return session;
}

export async function findSession(sessionId: string): Promise<InterviewSession | undefined> {
  const rows = await db.select().from(interviewSessions).where(eq(interviewSessions.id, sessionId)).limit(1);
  return rows[0];
}

export async function closeSession(sessionId: string): Promise<void> {
  await db
    .update(interviewSessions)
    .set({ status: 'closed', endedAt: new Date() })
    .where(eq(interviewSessions.id, sessionId));
}

export async function createMessage(input: {
  sessionId: string;
  role: 'user' | 'ai' | 'system';
  content: string;
  tokenCount?: number;
}): Promise<InterviewMessage> {
  const [message] = await db
    .insert(interviewMessages)
    .values({
      sessionId: input.sessionId,
      role: input.role,
      content: input.content,
      tokenCount: input.tokenCount ?? 0,
    })
    .returning();
  return message;
}

export async function listMessages(sessionId: string): Promise<InterviewMessage[]> {
  return db
    .select()
    .from(interviewMessages)
    .where(eq(interviewMessages.sessionId, sessionId))
    .orderBy(asc(interviewMessages.id));
}
