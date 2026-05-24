import type { CallInput, CallResult, ChatInput, ChatChunk, ProviderClient } from './core';

function normalizeEndpoint(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function fallbackText(provider: string, input: ChatInput): string {
  return `[${provider}] 已收到：${input.content}`;
}

export class HttpProviderClient implements ProviderClient {
  private readonly provider: string;
  private readonly config: Record<string, unknown>;

  constructor(
    provider: string,
    config: Record<string, unknown>,
  ) {
    this.provider = provider;
    this.config = config;
  }

  private endpoint(): string | undefined {
    return normalizeEndpoint(this.config.endpoint) ?? normalizeEndpoint(this.config.url) ?? normalizeEndpoint(this.config.baseUrl);
  }

  async *chat(input: ChatInput): AsyncIterable<ChatChunk> {
    const endpoint = this.endpoint();
    if (!endpoint) {
      const text = fallbackText(this.provider, input);
      for (const delta of text.match(/.{1,18}/gu) ?? [text]) yield { delta };
      return;
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type: 'chat', provider: this.provider, input }),
      });
      const text = await res.text();
      const payload = text ? JSON.parse(text) as Record<string, unknown> : {};
      const output = String(payload.output ?? payload.content ?? payload.text ?? (text || fallbackText(this.provider, input)));
      for (const delta of output.match(/.{1,18}/gu) ?? [output]) yield { delta };
    } catch {
      const text = fallbackText(this.provider, input);
      for (const delta of text.match(/.{1,18}/gu) ?? [text]) yield { delta };
    }
  }

  async call(input: CallInput): Promise<CallResult> {
    const endpoint = this.endpoint();
    if (!endpoint) {
      return {
        output: `${this.provider} call: ${input.instruction ?? 'default'} -> ${input.content}`,
      };
    }

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type: 'call', provider: this.provider, input }),
      });
      const text = await res.text();
      const payload = text ? JSON.parse(text) as Record<string, unknown> : {};
      return {
        output: String(payload.output ?? payload.content ?? payload.text ?? (text || '')),
      };
    } catch {
      return {
        output: `${this.provider} call fallback: ${input.content}`,
      };
    }
  }

  async health() {
    return this.endpoint() ? 'healthy' : 'degraded';
  }
}
