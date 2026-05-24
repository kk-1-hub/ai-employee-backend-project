import type { Server } from 'http';
import { WebSocketServer, type WebSocket } from 'ws';
import { AppError } from '../../shared/errors';
import { verifyAccessToken } from '../../shared/auth/token';
import { handleUserMessage } from './service';
import { providerForAgent } from '../providers/registry';
import { findSession } from './repository';

function send(ws: WebSocket, payload: unknown) {
  if (ws.readyState === ws.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function parseSessionId(pathname: string): string | undefined {
  const match = pathname.match(/^\/api\/v1\/interview\/sessions\/([^/]+)\/ws$/);
  return match?.[1];
}

export function attachInterviewWebSocket(server: Server): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url ?? '/', 'http://localhost');
    const sessionId = parseSessionId(url.pathname);
    if (!sessionId) return;

    const token = url.searchParams.get('token');
    if (!token) {
      socket.destroy();
      return;
    }

    try {
      const payload = verifyAccessToken(token);
      void (async () => {
        const session = await findSession(sessionId);
        if (!session || session.userId !== payload.sub) {
          socket.destroy();
          return;
        }

        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, { sessionId, userId: payload.sub, agentId: session.agentId });
        });
      })();
    } catch (_err) {
      socket.destroy();
    }
  });

  wss.on('connection', (ws, context: { sessionId: string; userId: string; agentId?: string }) => {
    ws.on('message', (data) => {
      void (async () => {
        try {
          const message = JSON.parse(String(data)) as { type?: string; content?: string };
          if (message.type === 'ping') {
            send(ws, { type: 'pong' });
            return;
          }

          if (message.type !== 'user_message' || !message.content?.trim()) {
            throw new AppError('INTERVIEW_MESSAGE_INVALID', 400, 'Invalid websocket message');
          }

          if (context.agentId) {
            const provider = await providerForAgent(context.agentId);
            const identity = typeof provider.identity === 'function' ? provider.identity() : null;
            if (identity) {
              send(ws, {
                type: 'ai_meta',
                ...identity,
              });
            }
          }

          const saved = await handleUserMessage({
            sessionId: context.sessionId,
            userId: context.userId,
            content: message.content.trim(),
            onChunk: (delta) => send(ws, { type: 'ai_chunk', delta }),
          });
          send(ws, { type: 'ai_done', messageId: String(saved.id), tokens: saved.tokenCount });
        } catch (err) {
          const error = err instanceof AppError ? err : new AppError('INTERVIEW_WS_ERROR', 500, 'Interview websocket error');
          send(ws, { type: 'error', code: error.code, message: error.message });
        }
      })();
    });
  });

  return wss;
}
