import { EventEmitter } from 'events';
import { jest } from '@jest/globals';

// Mock WebSocket implementation
class FakeWebSocket extends EventEmitter {
  public readyState = 0;
  public sent: any[] = [];
  send = jest.fn((data: any) => {
    this.sent.push(data);
  });
  close = jest.fn(() => {
    this.readyState = 3;
    this.emit('close', 1000, Buffer.from('closed'));
  });
  terminate = jest.fn();
}

const sockets: FakeWebSocket[] = [];

jest.mock('ws', () => {
  return function MockWebSocket() {
    const socket = new FakeWebSocket();
    sockets.push(socket);
    return socket;
  };
});

import { ClawdbotProtocolClient } from '../client';

describe('ClawdbotProtocolClient resilience', () => {
  beforeEach(() => {
    sockets.length = 0;
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('probeAllMethods respects concurrency limit', async () => {
    const client = new ClawdbotProtocolClient({ debug: false });
    let active = 0;
    let maxActive = 0;

    // @ts-ignore override request for test
    client.request = jest.fn(async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise(resolve => setTimeout(resolve, 5));
      active--;
      return { ok: true };
    });

    await client.probeAllMethods({ concurrency: 3 });

    expect(maxActive).toBeLessThanOrEqual(3);
  });

  test('cleans up pending requests on error and triggers reconnect', async () => {
    jest.useFakeTimers();
    const client = new ClawdbotProtocolClient({
      connectionTimeout: 50,
      requestTimeout: 50,
      debug: false,
      reconnect: { attempts: 2, delayMs: 10 }
    } as any);

    const connectPromise = client.connect('localhost', 1234);
    const socket = sockets[0];
    socket.emit('open');
    await connectPromise;

    const requestPromise = client.request('health');

    // Trigger error -> should clear pending and schedule reconnect
    socket.emit('error', new Error('boom'));
    socket.emit('close', 1011, Buffer.from('error'));

    await expect(requestPromise).rejects.toThrow(/boom|disconnected/i);

    // Run timers to allow reconnect attempts
    await jest.runAllTimersAsync();

    // Should have attempted reconnect (new WebSocket instance)
    expect(sockets.length).toBeGreaterThan(1);

    jest.useRealTimers();
  });
});
