import { HttpProviderClient } from './http';

export function createOpenAIProvider(config: Record<string, unknown>) {
  return new HttpProviderClient('openai', config);
}
