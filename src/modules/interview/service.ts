import { AppError } from '../../shared/errors';
import { getAgentDetail } from '../agents/repository';
import type { ChatMessage } from '../providers/core';
import { providerForAgent } from '../providers/registry';
import { closeSession, createMessage, createSession, findSession, listMessages, type InterviewMessage } from './repository';
import { recordInterviewWorkLog } from '../workspace/service';

const DEFAULT_CONTEXT_MESSAGE_LIMIT = 16;

function contextMessageLimit(): number {
  const configured = Number(process.env.INTERVIEW_CONTEXT_MESSAGES ?? DEFAULT_CONTEXT_MESSAGE_LIMIT);
  return Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : DEFAULT_CONTEXT_MESSAGE_LIMIT;
}

function toChatHistory(messages: InterviewMessage[]): ChatMessage[] {
  return messages.slice(-contextMessageLimit()).map((message) => ({
    role: message.role,
    content: message.content,
  }));
}

export async function createInterviewSession(userId: string, agentId: string) {
  const agent = await getAgentDetail(agentId);
  if (!agent) throw new AppError('AGENT_NOT_FOUND', 404, 'Agent not found');
  const session = await createSession({ userId, agentId });
  return {
    sessionId: session.id,
    wsUrl: `/api/v1/interview/sessions/${session.id}/ws`,
    expiresIn: 300,
  };
}

export async function getInterviewMessages(userId: string, sessionId: string) {
  const session = await findOwnedSession(userId, sessionId);
  const items = await listMessages(session.id);
  return { items };
}

export async function closeInterviewSession(userId: string, sessionId: string) {
  await findOwnedSession(userId, sessionId);
  await closeSession(sessionId);
  return { status: 'closed' };
}

export async function findOwnedSession(userId: string, sessionId: string) {
  const session = await findSession(sessionId);
  if (!session || session.userId !== userId) {
    throw new AppError('INTERVIEW_SESSION_NOT_FOUND', 404, 'Interview session not found');
  }
  return session;
}

export async function handleUserMessage(input: {
  sessionId: string;
  userId: string;
  content: string;
  onChunk: (delta: string) => void;
}) {
  const session = await findOwnedSession(input.userId, input.sessionId);
  if (session.status !== 'active') {
    throw new AppError('INTERVIEW_SESSION_CLOSED', 409, 'Interview session is not active');
  }

  await createMessage({
    sessionId: session.id,
    role: 'user',
    content: input.content,
  });
  const history = toChatHistory(await listMessages(session.id));

  const provider = await providerForAgent(session.agentId);
  let reply = '';
  for await (const chunk of provider.chat({
    sessionId: session.id,
    userId: input.userId,
    agentId: session.agentId,
    content: input.content,
    history,
  })) {
    reply += chunk.delta;
    input.onChunk(chunk.delta);
  }

  const aiMessage = await createMessage({
    sessionId: session.id,
    role: 'ai',
    content: reply,
    tokenCount: Math.ceil(reply.length / 2),
  });
  await recordInterviewWorkLog({
    userId: input.userId,
    agentId: session.agentId,
    replyTokens: Math.ceil(reply.length / 2),
    metadata: { sessionId: session.id, content: input.content },
  });
  return aiMessage;
}
