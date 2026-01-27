// Protocol method definitions and utilities

export const CORE_METHODS = [
  'health',
  'status',
  'channels.status',
  'sessions.list',
  'models.list',
  'config.get',
  'system-presence',
  'agents.list',
  'skills.status',
  'usage.status',
  'usage.cost',
  'logs.tail',
  'node.list'
] as const;

export const STUB_METHODS = [
  'sessions.preview',
  'sessions.delete',
  'sessions.patch',
  'sessions.reset',
  'agent',
  'send',
  'chat.history',
  'chat.abort',
  'node.describe',
  'node.invoke',
  'node.pair.list',
  'node.rename',
  'device.pair.list',
  'cron.list',
  'cron.status',
  'skills.bins',
  'config.schema',
  'last-heartbeat',
  'wake'
] as const;

export const ALL_METHODS = [...CORE_METHODS, ...STUB_METHODS] as const;

export type CoreMethod = typeof CORE_METHODS[number];
export type StubMethod = typeof STUB_METHODS[number];
export type AllMethod = typeof ALL_METHODS[number];

// Default parameters for methods that typically require them
export const METHOD_PARAMS: Record<string, any> = {
  'config.get': { key: '*' },
  'logs.tail': { lines: 10 },
  'sessions.preview': { session_id: 'test' },
  'sessions.delete': { session_id: 'test' },
  'sessions.patch': { session_id: 'test', updates: {} },
  'sessions.reset': { session_id: 'test' },
  'agent': { message: 'test' },
  'send': { message: 'test' },
  'chat.history': { session_id: 'test' },
  'chat.abort': { session_id: 'test' },
  'node.describe': { node_id: 'test' },
  'node.invoke': { node_id: 'test', params: {} },
  'node.rename': { node_id: 'test', name: 'test' }
};

export function getMethodParams(method: string): any {
  return METHOD_PARAMS[method] || {};
}
