import { validateCliArgs, validateEnvConfig, validateFrame } from '../../validation/schemas';

describe('validation schemas', () => {
  test('rejects unknown CLI args', () => {
    expect(() => validateCliArgs({ host: '127.0.0.1', port: 18789, probeAll: true, listenDuration: 10, extra: true } as any)).toThrow(/unrecognized|unknown/i);
  });

  test('enforces host and port validity', () => {
    expect(() => validateCliArgs({ host: '', port: 70000 } as any)).toThrow();
  });

  test('rejects oversized frames', () => {
    const largePayload = 'x'.repeat(512 * 1024 + 1);
    expect(() => validateFrame({ type: 'event', event: 'tick', payload: largePayload }, 512 * 1024)).toThrow(/too large|exceeds/i);
  });

  test('valid env config passes and trims', () => {
    const cfg = validateEnvConfig({ SHODAN_API_KEY: '  api-key  ' } as any);
    expect(cfg.shodanApiKey).toBe('api-key');
  });
});
