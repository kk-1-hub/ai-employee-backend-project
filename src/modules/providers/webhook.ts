import { HttpProviderClient } from './http';

export function createWebhookProvider(config: Record<string, unknown>) {
  return new HttpProviderClient('webhook', config);
}
