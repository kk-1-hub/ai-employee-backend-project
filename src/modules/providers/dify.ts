import { HttpProviderClient } from './http';

export function createDifyProvider(config: Record<string, unknown>) {
  return new HttpProviderClient('dify', config);
}
