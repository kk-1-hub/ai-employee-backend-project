import { HttpProviderClient } from './http';

export function createCozeProvider(config: Record<string, unknown>) {
  return new HttpProviderClient('coze', config);
}
