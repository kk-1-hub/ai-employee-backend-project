import type { CallInput, CallResult, ChatInput, ProviderClient } from './core';

export class DevProviderClient implements ProviderClient {
  async *chat(input: ChatInput) {
    const text = `我是当前 AI 员工的面试助手，已收到：${input.content}。我可以先处理标准流程，再把复杂问题转交人工。`;
    for (const delta of text.match(/.{1,18}/gu) ?? [text]) {
      yield { delta };
    }
  }

  async call(input: CallInput): Promise<CallResult> {
    return {
      output: `已收到指令：${input.instruction ?? '默认处理'}；内容：${input.content}`,
    };
  }

  async health() {
    return 'healthy' as const;
  }
}
