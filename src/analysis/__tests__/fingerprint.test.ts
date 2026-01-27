/**
 * Tests for fingerprinting functionality
 */

import { Fingerprinter, ScanResult } from '../fingerprint';

describe('Fingerprinter', () => {
  let fingerprinter: Fingerprinter;

  beforeEach(() => {
    fingerprinter = new Fingerprinter();
  });

  const mockScanResult: ScanResult = {
    target: {
      host: '178.62.226.116',
      port: 18789,
    },
    timestamp: '2026-01-26T23:48:00.321Z',
    connection: {
      success: true,
      error: null,
    },
    handshake: {
      success: true,
      response: { success: true },
      error: null,
    },
    methods: {
      health: {
        success: false,
        duration_ms: 152,
        error: 'Invalid frame type (code: 400)',
      },
      status: {
        success: false,
        duration_ms: 151,
        error: 'Invalid frame type (code: 400)',
      },
      'models.list': {
        success: false,
        duration_ms: 152,
        error: 'Invalid frame type (code: 400)',
      },
    },
    events: [
      {
        type: 'event',
        event: 'connect.challenge',
        payload: {
          nonce: '0da9a0c0ff85cd342405a926931aae12e89aa9576e45ef392b42d4b2b7221745',
          ts: 1769471280557,
        },
        seq: 314,
      },
    ],
  };

  describe('generateFingerprint', () => {
    it('should generate a complete fingerprint from scan results', async () => {
      const fingerprint = await fingerprinter.generateFingerprint(mockScanResult);

      expect(fingerprint.host).toBe('178.62.226.116');
      expect(fingerprint.timestamp).toBeInstanceOf(Date);
      expect(fingerprint.protocol.version).toBe(3);
      expect(fingerprint.protocol.frameTypes).toEqual(['req', 'res', 'event']);
    });

    it('should extract method lists correctly', async () => {
      const fingerprint = await fingerprinter.generateFingerprint(mockScanResult);

      expect(fingerprint.features.methods).toEqual([]);
      expect(fingerprint.features.methodsFailed).toEqual(['health', 'status', 'models.list']);
    });

    it('should extract event types', async () => {
      const fingerprint = await fingerprinter.generateFingerprint(mockScanResult);

      expect(fingerprint.features.events).toContain('connect.challenge');
      expect(fingerprint.features.events.length).toBe(1);
    });

    it('should handle successful methods', async () => {
      const scanWithSuccess: ScanResult = {
        ...mockScanResult,
        methods: {
          health: {
            success: true,
            duration_ms: 50,
            response: { status: 'ok' },
          },
        },
      };

      const fingerprint = await fingerprinter.generateFingerprint(scanWithSuccess);

      expect(fingerprint.features.methods).toContain('health');
      expect(fingerprint.features.methodsFailed).toEqual([]);
    });
  });

  describe('extractMethodList', () => {
    it('should separate successful and failed methods', () => {
      const methods = {
        health: { success: true, duration_ms: 50 },
        status: { success: false, duration_ms: 151, error: 'Error' },
        'models.list': { success: true, duration_ms: 60 },
      };

      const result = fingerprinter.extractMethodList(methods);

      expect(result.success).toEqual(['health', 'models.list']);
      expect(result.failed).toEqual(['status']);
    });

    it('should handle all successful methods', () => {
      const methods = {
        health: { success: true, duration_ms: 50 },
        status: { success: true, duration_ms: 60 },
      };

      const result = fingerprinter.extractMethodList(methods);

      expect(result.success).toEqual(['health', 'status']);
      expect(result.failed).toEqual([]);
    });

    it('should handle all failed methods', () => {
      const methods = {
        health: { success: false, duration_ms: 50, error: 'Error' },
        status: { success: false, duration_ms: 60, error: 'Error' },
      };

      const result = fingerprinter.extractMethodList(methods);

      expect(result.success).toEqual([]);
      expect(result.failed).toEqual(['health', 'status']);
    });
  });

  describe('extractTiming', () => {
    it('should calculate timing statistics correctly', () => {
      const methods = {
        method1: { success: false, duration_ms: 150 },
        method2: { success: false, duration_ms: 152 },
        method3: { success: false, duration_ms: 151 },
      };

      const timing = fingerprinter.extractTiming(methods);

      expect(timing.avgResponseTime).toBeCloseTo(151, 0);
      expect(timing.minResponseTime).toBe(150);
      expect(timing.maxResponseTime).toBe(152);
      expect(timing.stdDeviation).toBeGreaterThan(0);
    });

    it('should handle single method', () => {
      const methods = {
        method1: { success: false, duration_ms: 100 },
      };

      const timing = fingerprinter.extractTiming(methods);

      expect(timing.avgResponseTime).toBe(100);
      expect(timing.minResponseTime).toBe(100);
      expect(timing.maxResponseTime).toBe(100);
      expect(timing.stdDeviation).toBe(0);
    });

    it('should handle empty methods', () => {
      const methods = {};

      const timing = fingerprinter.extractTiming(methods);

      expect(timing.avgResponseTime).toBe(0);
      expect(timing.minResponseTime).toBe(0);
      expect(timing.maxResponseTime).toBe(0);
    });
  });

  describe('extractErrorBehavior', () => {
    it('should extract error messages by code', () => {
      const methods = {
        method1: {
          success: false,
          duration_ms: 150,
          error: 'Invalid frame type (code: 400)',
        },
        method2: {
          success: false,
          duration_ms: 150,
          error: 'Not authorized (code: 401)',
        },
        method3: {
          success: false,
          duration_ms: 150,
          error: 'Not found (code: 404)',
        },
      };

      const errors = fingerprinter.extractErrorBehavior(methods);

      expect(errors.code400).toBe('Invalid frame type');
      expect(errors.code401).toBe('Not authorized');
      expect(errors.code404).toBe('Not found');
    });

    it('should handle missing error codes', () => {
      const methods = {
        method1: {
          success: false,
          duration_ms: 150,
          error: 'Invalid frame type (code: 400)',
        },
      };

      const errors = fingerprinter.extractErrorBehavior(methods);

      expect(errors.code400).toBe('Invalid frame type');
      expect(errors.code401).toBe('Unknown');
      expect(errors.code404).toBe('Unknown');
      expect(errors.code503).toBe('Unknown');
    });

    it('should use first occurrence of each error code', () => {
      const methods = {
        method1: {
          success: false,
          duration_ms: 150,
          error: 'First error (code: 400)',
        },
        method2: {
          success: false,
          duration_ms: 150,
          error: 'Second error (code: 400)',
        },
      };

      const errors = fingerprinter.extractErrorBehavior(methods);

      expect(errors.code400).toBe('First error');
    });
  });

  describe('extractDataPatterns', () => {
    it('should extract model IDs from models.list response', () => {
      const scanResult: ScanResult = {
        ...mockScanResult,
        methods: {
          'models.list': {
            success: true,
            duration_ms: 50,
            response: {
              models: [{ id: 'claude-3-5-sonnet' }, { id: 'gpt-4' }],
            },
          },
        },
      };

      const patterns = fingerprinter.extractDataPatterns(scanResult);

      expect(patterns.modelIds).toEqual(['claude-3-5-sonnet', 'gpt-4']);
    });

    it('should extract session count from sessions.list', () => {
      const scanResult: ScanResult = {
        ...mockScanResult,
        methods: {
          'sessions.list': {
            success: true,
            duration_ms: 50,
            response: {
              sessions: [{ id: 'sess1' }, { id: 'sess2' }, { id: 'sess3' }],
            },
          },
        },
      };

      const patterns = fingerprinter.extractDataPatterns(scanResult);

      expect(patterns.sessionCount).toBe(3);
      expect(patterns.uniqueTokens).toContain('sess1');
      expect(patterns.uniqueTokens).toContain('sess2');
      expect(patterns.uniqueTokens).toContain('sess3');
    });

    it('should extract unique tokens from events', () => {
      const patterns = fingerprinter.extractDataPatterns(mockScanResult);

      expect(patterns.uniqueTokens).toContain(
        '0da9a0c0ff85cd342405a926931aae12e89aa9576e45ef392b42d4b2b7221745'
      );
    });

    it('should deduplicate extracted data', () => {
      const scanResult: ScanResult = {
        ...mockScanResult,
        methods: {
          'models.list': {
            success: true,
            duration_ms: 50,
            response: {
              models: [{ id: 'claude-3' }, { id: 'claude-3' }, { id: 'gpt-4' }],
            },
          },
        },
      };

      const patterns = fingerprinter.extractDataPatterns(scanResult);

      expect(patterns.modelIds).toEqual(['claude-3', 'gpt-4']);
    });
  });

  describe('detectStateVersioning', () => {
    it('should detect state versioning in events', () => {
      const events = [
        {
          type: 'event',
          event: 'presence',
          payload: { stateVersion: 5 },
          seq: 1,
        },
      ];

      const versioning = fingerprinter.detectStateVersioning(events);

      expect(versioning.present).toBe(true);
      expect(versioning.presenceVersion).toBe(5);
    });

    it('should detect different version fields', () => {
      const events = [
        {
          type: 'event',
          event: 'health',
          payload: { state_version: 3 },
          seq: 1,
        },
      ];

      const versioning = fingerprinter.detectStateVersioning(events);

      expect(versioning.present).toBe(true);
      expect(versioning.healthVersion).toBe(3);
    });

    it('should return false when no versioning present', () => {
      const events = [
        {
          type: 'event',
          event: 'tick',
          payload: { timestamp: 123456 },
          seq: 1,
        },
      ];

      const versioning = fingerprinter.detectStateVersioning(events);

      expect(versioning.present).toBe(false);
      expect(versioning.presenceVersion).toBeNull();
      expect(versioning.healthVersion).toBeNull();
    });
  });
});
