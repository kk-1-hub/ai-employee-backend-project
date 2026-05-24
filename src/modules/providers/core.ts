export type ChatRole = 'user' | 'ai' | 'system';

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatInput {
  sessionId: string;
  agentId: string;
  userId: string;
  content: string;
  history?: ChatMessage[];
}

export interface ChatChunk {
  delta: string;
}

export interface CallInput extends ChatInput {
  instruction?: string;
}

export interface CallResult {
  output: string;
}

export interface ProviderClient {
  chat(input: ChatInput): AsyncIterable<ChatChunk>;
  call(input: CallInput): Promise<CallResult>;
  health(): Promise<'healthy' | 'degraded' | 'down'>;
  identity?(): {
    integration?: string;
    engine?: string;
    channel?: string;
    codename?: string;
  } | null;
}
