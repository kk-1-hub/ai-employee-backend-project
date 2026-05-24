import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import type { CallInput, CallResult, ChatInput, ChatChunk, ProviderClient } from './core';

type WorkbuddyMode = 'local' | 'remote';

const WORKBUDDY_MODE = normalizeMode(process.env.WORKBUDDY_MODE, process.env.WORKBUDDY_REMOTE_URL);
const WORKBUDDY_CLI = process.env.WORKBUDDY_CLI ?? 'codebuddy';
const WORKBUDDY_CLI_RUNNER = process.env.WORKBUDDY_CLI_RUNNER;
const WORKBUDDY_CWD = process.env.WORKBUDDY_CWD;
const WORKBUDDY_CONFIG_DIR = process.env.WORKBUDDY_CONFIG_DIR;
const WORKBUDDY_TOOLS = process.env.WORKBUDDY_TOOLS ?? 'Skill';
const WORKBUDDY_MAX_TURNS = process.env.WORKBUDDY_MAX_TURNS ?? '8';
const WORKBUDDY_PERMISSION_MODE = process.env.WORKBUDDY_PERMISSION_MODE ?? '';
const WORKBUDDY_EXECUTION_TOOL = process.env.WORKBUDDY_EXECUTION_TOOL ?? (process.platform === 'win32' ? 'PowerShell' : 'Bash');
const WORKBUDDY_REMOTE_URL = process.env.WORKBUDDY_REMOTE_URL;
const WORKBUDDY_REMOTE_API_KEY = process.env.WORKBUDDY_REMOTE_API_KEY;
const WORKBUDDY_REMOTE_HEALTH_URL = process.env.WORKBUDDY_REMOTE_HEALTH_URL;
const WORKBUDDY_REMOTE_TIMEOUT_MS = Number(process.env.WORKBUDDY_REMOTE_TIMEOUT_MS ?? 180_000);
const WORKBUDDY_LOCAL_GATEWAY_URL = process.env.WORKBUDDY_LOCAL_GATEWAY_URL ?? 'http://127.0.0.1:18789/v1/responses';
const WORKBUDDY_LOCAL_GATEWAY_TOKEN = process.env.WORKBUDDY_LOCAL_GATEWAY_TOKEN;
const WORKBUDDY_LOCAL_AGENT_ID = process.env.WORKBUDDY_LOCAL_AGENT_ID ?? 'main';

function normalizeMode(value: string | undefined, remoteUrl: string | undefined): WorkbuddyMode {
  if (value === 'remote' || value === 'local') return value;
  return remoteUrl ? 'remote' : 'local';
}

function roleLabel(role: 'user' | 'ai' | 'system'): string {
  return role === 'ai' ? 'assistant' : role;
}

function formatHistory(input: ChatInput | CallInput): string {
  const history = input.history ?? [];
  const messages = history.length > 0 ? history : [{ role: 'user' as const, content: input.content }];

  return [
    '<conversation_history>',
    ...messages.map((message) => `[${roleLabel(message.role)}] ${message.content}`),
    '</conversation_history>',
  ].join('\n');
}

function buildPrompt(input: ChatInput | CallInput): string {
  const executionHint =
    WORKBUDDY_EXECUTION_TOOL === 'PowerShell'
      ? '当前后端运行在 Windows/PowerShell 环境；执行本地脚本时优先使用 PowerShell，不要使用 Bash。'
      : '当前后端运行在 Linux/Bash 环境；执行本地脚本时优先使用 Bash。';

  return [
    '你现在就是 WorkBuddy 里的“小龙虾”，正在给抖音小店做客服回复。',
    '默认把用户输入当作抖音小店客服场景处理，不要分析项目文件，不要做代码审查。',
    '请直接像客服/运营同事一样用中文回复。',
    '如果用户是在要客服话术，就直接给成品回复。',
    '如果用户明确要求使用本地 skill、查询 skill 能力，或提到 qianchuan-execution / 千川投放 / 巨量千川 / OceanEngine，请允许并优先调用 Skill 工具。',
    `如果 qianchuan-execution 明确要求运行本地命令，并且用户的最后一条消息是在要求创建、启动、投放、跑量、管理千川广告，请允许使用 ${WORKBUDDY_EXECUTION_TOOL} 执行该 skill 指定的命令。`,
    executionHint,
    '如果用户只是闲聊、咨询客服话术、查询能力或询问说明，不要运行命令行工具。',
    '除非用户明确要求 skill 或投放执行，否则不要主动提工具、不要主动提代码库。',
    '下面是同一个会话的最近对话历史，按时间从旧到新排列。请严格基于历史连续回复，不要把最后一句当成全新对话。',
    '请只回复最后一条 user 消息。如果用户说“继续”“上面那个”“第二点”“刚才提到的”等指代性内容，必须结合前面的对话理解。',
    '如果出现“100字”“300字”“不少于300字”等表达，那是长度要求，不是金额或订单问题。',
    '',
    formatHistory(input),
  ].join('\n');
}

function splitLines(buffer: string): { lines: string[]; rest: string } {
  const parts = buffer.split(/\r?\n/);
  const rest = parts.pop() ?? '';
  return { lines: parts, rest };
}

type WorkbuddyPayload = {
  type?: string;
  result?: string;
  output?: string;
  content?: string;
  text?: string;
  delta?: string;
  done?: boolean;
  error?: string;
  errors?: string[];
  event?: {
    type?: string;
    delta?: {
      type?: string;
      text?: string;
      partial_json?: string;
      thinking?: string;
    };
  };
  message?: {
    content?: Array<{
      type?: string;
      text?: string;
    }>;
  };
};

function extractFinalText(payload: WorkbuddyPayload): string {
  if (payload.type === 'result' && typeof payload.result === 'string') return payload.result;
  if (typeof payload.output === 'string') return payload.output;
  if (typeof payload.content === 'string') return payload.content;
  if (typeof payload.text === 'string') return payload.text;

  if (payload.type === 'assistant' && Array.isArray(payload.message?.content)) {
    return payload.message.content
      .filter((item) => item.type === 'text' && typeof item.text === 'string')
      .map((item) => item.text)
      .join('\n');
  }

  return '';
}

function extractDelta(payload: WorkbuddyPayload): string {
  if (typeof payload.delta === 'string') return payload.delta;
  if (
    payload.type === 'stream_event' &&
    payload.event?.type === 'content_block_delta' &&
    payload.event.delta?.type === 'text_delta' &&
    typeof payload.event.delta.text === 'string'
  ) {
    return payload.event.delta.text;
  }

  return '';
}

function isPathLike(value: string): boolean {
  return value.includes('\\') || value.includes('/') || /^[a-zA-Z]:/.test(value);
}

function localCliAvailable(): boolean {
  return isPathLike(WORKBUDDY_CLI) ? existsSync(WORKBUDDY_CLI) : true;
}

function buildWorkbuddyCliArgs(prompt: string): string[] {
  const args = [
    '--print',
    '--output-format',
    'stream-json',
    '--include-partial-messages',
    '--tools',
    WORKBUDDY_TOOLS,
    '--max-turns',
    WORKBUDDY_MAX_TURNS,
  ];

  if (WORKBUDDY_PERMISSION_MODE) {
    args.push('--permission-mode', WORKBUDDY_PERMISSION_MODE);
  }

  args.push(prompt);
  return args;
}

function resolveLocalInvocation(prompt: string): { command: string; args: string[]; shell: boolean } {
  const cliArgs = buildWorkbuddyCliArgs(prompt);
  if (WORKBUDDY_CLI_RUNNER) {
    return { command: WORKBUDDY_CLI_RUNNER, args: [WORKBUDDY_CLI, ...cliArgs], shell: false };
  }

  if (isPathLike(WORKBUDDY_CLI) && existsSync(WORKBUDDY_CLI)) {
    return { command: process.execPath, args: [WORKBUDDY_CLI, ...cliArgs], shell: false };
  }

  return { command: WORKBUDDY_CLI, args: cliArgs, shell: process.platform === 'win32' };
}

function spawnLocalWorkbuddy(prompt: string) {
  const invocation = resolveLocalInvocation(prompt);
  const env = {
    ...process.env,
    FORCE_COLOR: '0',
    ...(WORKBUDDY_CONFIG_DIR ? { CODEBUDDY_CONFIG_DIR: WORKBUDDY_CONFIG_DIR } : {}),
  };

  return spawn(invocation.command, invocation.args, {
    cwd: WORKBUDDY_CWD && existsSync(WORKBUDDY_CWD) ? WORKBUDDY_CWD : undefined,
    windowsHide: true,
    shell: invocation.shell,
    stdio: ['ignore', 'pipe', 'pipe'],
    env,
  });
}

async function collectLocalWorkbuddy(prompt: string): Promise<string> {
  if (!localCliAvailable()) {
    throw new Error(`WorkBuddy CLI not found: ${WORKBUDDY_CLI}`);
  }

  return await new Promise<string>((resolve, reject) => {
    const child = spawnLocalWorkbuddy(prompt);
    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (chunk: Buffer | string) => {
      stdout += chunk.toString();
    });
    child.stderr.on('data', (chunk: Buffer | string) => {
      stderr += chunk.toString();
    });
    child.on('error', (error) => reject(error));
    child.on('close', (code) => {
      const lines = stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      let finalText = '';
      for (const line of lines) {
        try {
          const payload = JSON.parse(line) as WorkbuddyPayload;
          const text = extractFinalText(payload).trim();
          if (text) finalText = text;
        } catch {
          // Ignore invalid JSON lines.
        }
      }

      if (finalText) resolve(finalText);
      else reject(new Error(stderr.trim() || stdout.trim() || `WorkBuddy exited with code ${code ?? 'unknown'}`));
    });
  });
}

export class LocalWorkbuddyProviderClient implements ProviderClient {
  identity() {
    return {
      integration: 'workbuddy-adapter',
      engine: 'openclaw',
      channel: 'openclaw-local-gateway',
      codename: 'xiaolongxia-local-v1',
    };
  }

  async *chat(input: ChatInput): AsyncIterable<ChatChunk> {
    const gatewayHeaders: Record<string, string> = {
      'content-type': 'application/json',
      accept: 'text/event-stream, application/json',
      'x-openclaw-agent-id': WORKBUDDY_LOCAL_AGENT_ID,
      ...(WORKBUDDY_LOCAL_GATEWAY_TOKEN ? { authorization: `Bearer ${WORKBUDDY_LOCAL_GATEWAY_TOKEN}` } : {}),
    };

    try {
      const res = await fetch(WORKBUDDY_LOCAL_GATEWAY_URL, {
        method: 'POST',
        headers: gatewayHeaders,
        body: JSON.stringify({
          model: 'openclaw',
          stream: true,
          input: buildPrompt(input),
        }),
        signal: AbortSignal.timeout(WORKBUDDY_REMOTE_TIMEOUT_MS),
      });

      if (!res.ok) throw new Error(`Local WorkBuddy gateway returned ${res.status}: ${await res.text()}`);
      if (!res.body) throw new Error('Local WorkBuddy gateway returned no stream body');

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let streamedAnyText = false;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const { lines, rest } = splitLines(buffer);
        buffer = rest;

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || trimmed.startsWith('event:')) continue;
          if (!trimmed.startsWith('data:')) continue;

          const payloadText = trimmed.slice(5).trim();
          if (payloadText === '[DONE]') return;

          try {
            const payload = JSON.parse(payloadText) as WorkbuddyPayload & { type?: string; delta?: string };
            if (payload.type === 'response.output_text.delta' && typeof payload.delta === 'string') {
              streamedAnyText = true;
              yield { delta: payload.delta };
            }
            if (payload.type === 'response.completed') return;
          } catch {
            // Ignore malformed SSE payloads.
          }
        }
      }

      if (!streamedAnyText) throw new Error('Local WorkBuddy gateway did not emit streaming text deltas');
      return;
    } catch (gatewayError) {
      if (!localCliAvailable()) {
        throw gatewayError instanceof Error ? gatewayError : new Error(String(gatewayError));
      }
    }

    const child = spawnLocalWorkbuddy(buildPrompt(input));
    const closePromise = new Promise<number>((resolve, reject) => {
      child.once('error', reject);
      child.once('close', (code) => resolve(code ?? 0));
    });

    let stderr = '';
    let stdoutBuffer = '';
    let streamedAnyText = false;

    child.stderr.on('data', (chunk: Buffer | string) => {
      stderr += chunk.toString();
    });

    for await (const chunk of child.stdout) {
      stdoutBuffer += chunk.toString();
      const { lines, rest } = splitLines(stdoutBuffer);
      stdoutBuffer = rest;

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line) continue;

        try {
          const delta = extractDelta(JSON.parse(line) as WorkbuddyPayload);
          if (delta) {
            streamedAnyText = true;
            yield { delta };
          }
        } catch {
          // Ignore invalid JSON lines.
        }
      }
    }

    const exitCode = await closePromise;
    if (stdoutBuffer.trim()) {
      try {
        const delta = extractDelta(JSON.parse(stdoutBuffer.trim()) as WorkbuddyPayload);
        if (delta) {
          streamedAnyText = true;
          yield { delta };
        }
      } catch {
        // Ignore trailing invalid JSON.
      }
    }

    if (exitCode !== 0) throw new Error(stderr.trim() || `WorkBuddy exited with code ${exitCode}`);
    if (!streamedAnyText) throw new Error('WorkBuddy did not emit streaming text deltas');
  }

  async call(input: CallInput): Promise<CallResult> {
    const gatewayHeaders: Record<string, string> = {
      'content-type': 'application/json',
      accept: 'application/json',
      'x-openclaw-agent-id': WORKBUDDY_LOCAL_AGENT_ID,
      ...(WORKBUDDY_LOCAL_GATEWAY_TOKEN ? { authorization: `Bearer ${WORKBUDDY_LOCAL_GATEWAY_TOKEN}` } : {}),
    };

    try {
      const res = await fetch(WORKBUDDY_LOCAL_GATEWAY_URL, {
        method: 'POST',
        headers: gatewayHeaders,
        body: JSON.stringify({
          model: 'openclaw',
          input: buildPrompt(input),
        }),
        signal: AbortSignal.timeout(WORKBUDDY_REMOTE_TIMEOUT_MS),
      });

      if (!res.ok) throw new Error(`Local WorkBuddy gateway returned ${res.status}: ${await res.text()}`);
      const payload = await res.json() as {
        output?: Array<{
          content?: Array<{ type?: string; text?: string }>;
        }>;
      };
      const text = (payload.output ?? [])
        .flatMap((item) => item.content ?? [])
        .filter((item) => item.type === 'output_text' && typeof item.text === 'string')
        .map((item) => item.text as string)
        .join('\n')
        .trim();
      if (!text) throw new Error('Local WorkBuddy gateway returned no text output');
      return { output: text };
    } catch (gatewayError) {
      if (!localCliAvailable()) {
        throw gatewayError instanceof Error ? gatewayError : new Error(String(gatewayError));
      }
    }

    return { output: await collectLocalWorkbuddy(buildPrompt(input)) };
  }

  async health() {
    try {
      const gatewayHeaders: Record<string, string> = {
        accept: 'application/json',
        ...(WORKBUDDY_LOCAL_GATEWAY_TOKEN ? { authorization: `Bearer ${WORKBUDDY_LOCAL_GATEWAY_TOKEN}` } : {}),
      };
      const res = await fetch('http://127.0.0.1:18789/health', {
        headers: gatewayHeaders,
        signal: AbortSignal.timeout(3000),
      });
      if (res.ok) return 'healthy' as const;
    } catch {
      // Fall through to CLI availability check.
    }

    return localCliAvailable() ? ('healthy' as const) : ('degraded' as const);
  }
}

function remoteHeaders(): Record<string, string> {
  return {
    'content-type': 'application/json',
    accept: 'application/x-ndjson, text/event-stream, application/json',
    ...(WORKBUDDY_REMOTE_API_KEY ? { authorization: `Bearer ${WORKBUDDY_REMOTE_API_KEY}` } : {}),
  };
}

async function fetchRemote(body: unknown): Promise<Response> {
  if (!WORKBUDDY_REMOTE_URL) throw new Error('WORKBUDDY_REMOTE_URL is required when WORKBUDDY_MODE=remote');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WORKBUDDY_REMOTE_TIMEOUT_MS);
  try {
    return await fetch(WORKBUDDY_REMOTE_URL, {
      method: 'POST',
      headers: remoteHeaders(),
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

type RemoteStreamEvent = {
  delta?: string;
  error?: string;
  done?: boolean;
};

function parseRemoteLine(line: string): RemoteStreamEvent {
  const trimmed = line.trim();
  if (!trimmed) return {};
  if (trimmed === '[DONE]') return { done: true };
  const payloadText = trimmed.startsWith('data:') ? trimmed.slice(5).trim() : trimmed;
  if (payloadText === '[DONE]') return { done: true };

  try {
    const payload = JSON.parse(payloadText) as WorkbuddyPayload;
    if (payload.done) return { done: true };
    if (payload.error) return { error: payload.error };
    if (payload.errors?.length) return { error: payload.errors.join('\n') };
    return { delta: extractDelta(payload) || extractFinalText(payload) };
  } catch {
    return { delta: payloadText };
  }
}

export class RemoteWorkbuddyProviderClient implements ProviderClient {
  identity() {
    return {
      integration: 'workbuddy-adapter',
      engine: 'openclaw',
      channel: 'remote-workbuddy-gateway',
      codename: 'xiaolongxia-remote-v1',
    };
  }

  async *chat(input: ChatInput): AsyncIterable<ChatChunk> {
    const res = await fetchRemote({ input, stream: true });
    if (!res.ok) throw new Error(`Remote WorkBuddy returned ${res.status}: ${await res.text()}`);

    const contentType = res.headers.get('content-type') ?? '';
    if (!res.body || contentType.includes('application/json')) {
      const payload = await res.json() as WorkbuddyPayload;
      const text = extractFinalText(payload);
      for (const delta of text.match(/.{1,24}/gu) ?? [text]) yield { delta };
      return;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const { lines, rest } = splitLines(buffer);
      buffer = rest;
      for (const line of lines) {
        const event = parseRemoteLine(line);
        if (event.error) throw new Error(event.error);
        if (event.done) return;
        if (event.delta) yield { delta: event.delta };
      }
    }

    const trailing = parseRemoteLine(buffer);
    if (trailing.error) throw new Error(trailing.error);
    if (trailing.delta) yield { delta: trailing.delta };
  }

  async call(input: CallInput): Promise<CallResult> {
    const res = await fetchRemote({ input, stream: false });
    if (!res.ok) throw new Error(`Remote WorkBuddy returned ${res.status}: ${await res.text()}`);
    const text = await res.text();
    try {
      return { output: extractFinalText(JSON.parse(text) as WorkbuddyPayload) || text };
    } catch {
      return { output: text };
    }
  }

  async health() {
    if (!WORKBUDDY_REMOTE_URL) return 'degraded' as const;
    if (!WORKBUDDY_REMOTE_HEALTH_URL) return 'healthy' as const;

    try {
      const res = await fetch(WORKBUDDY_REMOTE_HEALTH_URL, {
        headers: remoteHeaders(),
        signal: AbortSignal.timeout(3000),
      });
      return res.ok ? ('healthy' as const) : ('degraded' as const);
    } catch {
      return 'degraded' as const;
    }
  }
}

export class WorkbuddyProviderClient implements ProviderClient {
  private readonly delegate: ProviderClient;

  constructor(mode: WorkbuddyMode = WORKBUDDY_MODE) {
    this.delegate = mode === 'remote' ? new RemoteWorkbuddyProviderClient() : new LocalWorkbuddyProviderClient();
  }

  chat(input: ChatInput): AsyncIterable<ChatChunk> {
    return this.delegate.chat(input);
  }

  call(input: CallInput): Promise<CallResult> {
    return this.delegate.call(input);
  }

  health() {
    return this.delegate.health();
  }

  identity() {
    return typeof this.delegate.identity === 'function' ? this.delegate.identity() : null;
  }
}
