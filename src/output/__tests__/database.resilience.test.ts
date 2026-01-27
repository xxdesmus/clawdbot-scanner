import { jest } from '@jest/globals';

const mockRun = jest.fn();
const mockPrepare = jest.fn(() => ({ run: mockRun }));
const mockClose = jest.fn();
const mockPragma = jest.fn();
const mockExec = jest.fn();

jest.mock('better-sqlite3', () => {
  return function MockDatabase() {
    return {
      pragma: mockPragma,
      exec: mockExec,
      prepare: mockPrepare,
      close: mockClose
    } as any;
  };
});

describe('ScanDatabase resilience', () => {
  beforeEach(() => {
    jest.resetModules();
    mockRun.mockReset();
    mockPrepare.mockClear();
    mockClose.mockClear();
  });

  test('retries saveScan when first write fails', () => {
    mockRun
      .mockImplementationOnce(() => {
        throw new Error('locked');
      })
      .mockReturnValue({ lastInsertRowid: 2 });

    // Dynamic import after mocks
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { ScanDatabase } = require('../database');
    const db = new ScanDatabase('test.db');

    const id = db.saveScan({
      host: 'h',
      port: 1,
      fingerprint: {},
      comparison: {},
      isHoneypot: false,
      confidence: 1,
      scanDurationMs: 1
    });

    expect(id).toBe(2);
    expect(mockRun).toHaveBeenCalledTimes(2);
  });

  test('closes database on shutdown hook', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { ScanDatabase } = require('../database');
    const db = new ScanDatabase('test.db');

    db.registerShutdownHook();
    process.emit('SIGINT', 'SIGINT');

    expect(mockClose).toHaveBeenCalled();
  });
});
