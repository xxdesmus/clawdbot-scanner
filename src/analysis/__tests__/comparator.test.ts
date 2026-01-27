/**
 * Tests for honeypot comparison functionality
 */

import { HoneypotComparator } from '../comparator';
import { Fingerprint } from '../fingerprint';
import { KNOWN_HONEYPOT_FINGERPRINT } from '../known-fingerprints';

describe('HoneypotComparator', () => {
  let comparator: HoneypotComparator;

  beforeEach(() => {
    comparator = new HoneypotComparator(KNOWN_HONEYPOT_FINGERPRINT);
  });

  const createMockFingerprint = (overrides?: Partial<Fingerprint>): Fingerprint => ({
    host: 'test.example.com',
    timestamp: new Date('2026-01-27T00:00:00Z'),
    protocol: {
      version: 3,
      frameTypes: ['req', 'res', 'event'],
    },
    features: {
      methods: [],
      methodsFailed: ['health', 'status'],
      events: ['connect.challenge'],
      tickInterval: null,
    },
    responses: {
      handshake: { success: true },
      health: null,
      models: null,
    },
    errorBehavior: {
      code400: 'Invalid frame type',
      code401: 'Unknown',
      code404: 'Unknown',
      code503: 'Unknown',
    },
    timing: {
      avgResponseTime: 152,
      minResponseTime: 151,
      maxResponseTime: 153,
      stdDeviation: 0.8,
      handshakeTime: 2000,
      connectionTime: 1000,
    },
    dataPatterns: {
      sessionCount: 0,
      modelIds: [],
      channelTypes: [],
      nodePlatforms: [],
      uniqueTokens: [],
    },
    stateVersioning: {
      present: false,
      presenceVersion: null,
      healthVersion: null,
    },
    ...overrides,
  });

  describe('compare', () => {
    it('should identify honeypot with high confidence when fingerprints match closely', () => {
      const targetFingerprint = createMockFingerprint();
      const result = comparator.compare(targetFingerprint);

      expect(result.isLikelyHoneypot).toBe(true);
      expect(result.confidence).toBeGreaterThan(60);
      expect(result.matchScore).toBeGreaterThan(50);
    });

    it('should identify legitimate instance with low confidence', () => {
      const legitimateFingerprint = createMockFingerprint({
        features: {
          methods: ['health', 'status', 'models.list', 'sessions.list'],
          methodsFailed: [],
          events: ['connect.challenge', 'tick', 'presence', 'health'],
          tickInterval: 15000,
        },
        errorBehavior: {
          code400: 'Bad Request',
          code401: 'Unauthorized',
          code404: 'Not Found',
          code503: 'Service Unavailable',
        },
        timing: {
          avgResponseTime: 45,
          minResponseTime: 20,
          maxResponseTime: 120,
          stdDeviation: 25,
          handshakeTime: 800,
          connectionTime: 400,
        },
        dataPatterns: {
          sessionCount: 5,
          modelIds: ['claude-3-5-sonnet', 'gpt-4'],
          channelTypes: ['whatsapp'],
          nodePlatforms: ['macos'],
          uniqueTokens: ['token1', 'token2'],
        },
      });

      const result = comparator.compare(legitimateFingerprint);

      expect(result.isLikelyHoneypot).toBe(false);
      expect(result.confidence).toBeLessThan(60);
    });

    it('should generate appropriate recommendations for honeypot', () => {
      const targetFingerprint = createMockFingerprint();
      const result = comparator.compare(targetFingerprint);

      expect(result.recommendations.length).toBeGreaterThan(0);
      expect(result.recommendations.some((r) => r.includes('HIGH RISK'))).toBe(true);
    });

    it('should generate appropriate recommendations for legitimate instance', () => {
      const legitimateFingerprint = createMockFingerprint({
        features: {
          methods: ['health', 'status', 'models.list'],
          methodsFailed: [],
          events: ['connect.challenge', 'tick'],
          tickInterval: 15000,
        },
        timing: {
          avgResponseTime: 50,
          minResponseTime: 30,
          maxResponseTime: 80,
          stdDeviation: 15,
          handshakeTime: 1000,
          connectionTime: 500,
        },
      });

      const result = comparator.compare(legitimateFingerprint);

      if (result.isLikelyHoneypot === false) {
        expect(result.recommendations.some((r) => r.includes('appears legitimate'))).toBe(true);
      }
    });
  });

  describe('evidence collection', () => {
    it('should collect method coverage evidence', () => {
      const targetFingerprint = createMockFingerprint({
        features: {
          methods: [],
          methodsFailed: ['health', 'status', 'models.list'],
          events: ['connect.challenge'],
          tickInterval: null,
        },
      });

      const result = comparator.compare(targetFingerprint);

      expect(result.evidence.methodCoverage).toBe(0);
    });

    it('should detect error pattern matches', () => {
      const targetFingerprint = createMockFingerprint({
        errorBehavior: {
          code400: 'Invalid frame type',
          code401: 'Unknown',
          code404: 'Unknown',
          code503: 'Unknown',
        },
      });

      const result = comparator.compare(targetFingerprint);

      expect(result.evidence.errorPatterns.length).toBeGreaterThan(0);
      expect(result.evidence.errorPatterns.some((e) => e.includes('400'))).toBe(true);
    });

    it('should detect timing anomalies', () => {
      const targetFingerprint = createMockFingerprint({
        timing: {
          avgResponseTime: 152,
          minResponseTime: 151,
          maxResponseTime: 153,
          stdDeviation: 0.5, // Very low std deviation
          handshakeTime: 2000,
          connectionTime: 1000,
        },
      });

      const result = comparator.compare(targetFingerprint);

      expect(result.evidence.timingAnomaly).toBe(true);
    });

    it('should assess data realism', () => {
      const targetFingerprint = createMockFingerprint({
        dataPatterns: {
          sessionCount: 0,
          modelIds: [],
          channelTypes: [],
          nodePlatforms: [],
          uniqueTokens: [],
        },
      });

      const result = comparator.compare(targetFingerprint);

      expect(result.evidence.dataRealism).toBeLessThan(100);
    });

    it('should identify suspicious features', () => {
      const targetFingerprint = createMockFingerprint({
        features: {
          methods: [],
          methodsFailed: ['health', 'status', 'models.list'],
          events: ['connect.challenge'],
          tickInterval: null,
        },
        timing: {
          avgResponseTime: 152,
          minResponseTime: 151,
          maxResponseTime: 153,
          stdDeviation: 0.5,
          handshakeTime: 2000,
          connectionTime: 1000,
        },
      });

      const result = comparator.compare(targetFingerprint);

      expect(result.evidence.suspiciousFeatures.length).toBeGreaterThan(0);
    });
  });

  describe('similarity and difference tracking', () => {
    it('should track similarities when fingerprints match', () => {
      const targetFingerprint = createMockFingerprint({
        errorBehavior: {
          code400: 'Invalid frame type',
          code401: 'Unknown',
          code404: 'Unknown',
          code503: 'Unknown',
        },
      });

      const result = comparator.compare(targetFingerprint);

      expect(result.similarities.length).toBeGreaterThan(0);
    });

    it('should track differences when fingerprints differ', () => {
      const targetFingerprint = createMockFingerprint({
        features: {
          methods: ['health', 'status', 'models.list'],
          methodsFailed: [],
          events: ['connect.challenge', 'tick'],
          tickInterval: 15000,
        },
        errorBehavior: {
          code400: 'Bad Request',
          code401: 'Unauthorized',
          code404: 'Not Found',
          code503: 'Service Unavailable',
        },
      });

      const result = comparator.compare(targetFingerprint);

      expect(result.differences.length).toBeGreaterThan(0);
    });
  });

  describe('match score calculation', () => {
    it('should give high match score for near-identical fingerprints', () => {
      const targetFingerprint = createMockFingerprint();
      const result = comparator.compare(targetFingerprint);

      expect(result.matchScore).toBeGreaterThan(60);
    });

    it('should give low match score for very different fingerprints', () => {
      const targetFingerprint = createMockFingerprint({
        protocol: {
          version: 2,
          frameTypes: ['message'],
        },
        features: {
          methods: ['health', 'status', 'models.list', 'sessions.list'],
          methodsFailed: [],
          events: ['tick', 'presence'],
          tickInterval: 30000,
        },
        errorBehavior: {
          code400: 'Bad Request',
          code401: 'Unauthorized',
          code404: 'Not Found',
          code503: 'Service Unavailable',
        },
        timing: {
          avgResponseTime: 50,
          minResponseTime: 20,
          maxResponseTime: 200,
          stdDeviation: 40,
          handshakeTime: 500,
          connectionTime: 300,
        },
      });

      const result = comparator.compare(targetFingerprint);

      expect(result.matchScore).toBeLessThan(40);
    });
  });

  describe('confidence calculation', () => {
    it('should have high confidence for honeypot characteristics', () => {
      const honeypotLike = createMockFingerprint({
        features: {
          methods: [],
          methodsFailed: ['health', 'status', 'models.list'],
          events: ['connect.challenge'],
          tickInterval: null,
        },
        errorBehavior: {
          code400: 'Invalid frame type',
          code401: 'Unknown',
          code404: 'Unknown',
          code503: 'Unknown',
        },
        timing: {
          avgResponseTime: 152,
          minResponseTime: 151,
          maxResponseTime: 153,
          stdDeviation: 0.5,
          handshakeTime: 2000,
          connectionTime: 1000,
        },
      });

      const result = comparator.compare(honeypotLike);

      expect(result.confidence).toBeGreaterThan(60);
    });

    it('should have low confidence for legitimate characteristics', () => {
      const legitimate = createMockFingerprint({
        features: {
          methods: ['health', 'status', 'models.list', 'sessions.list'],
          methodsFailed: [],
          events: ['connect.challenge', 'tick', 'presence'],
          tickInterval: 15000,
        },
        errorBehavior: {
          code400: 'Bad Request',
          code401: 'Unauthorized',
          code404: 'Not Found',
          code503: 'Service Unavailable',
        },
        timing: {
          avgResponseTime: 50,
          minResponseTime: 20,
          maxResponseTime: 150,
          stdDeviation: 30,
          handshakeTime: 800,
          connectionTime: 400,
        },
        dataPatterns: {
          sessionCount: 3,
          modelIds: ['claude-3', 'gpt-4'],
          channelTypes: ['whatsapp'],
          nodePlatforms: ['macos'],
          uniqueTokens: ['token1'],
        },
      });

      const result = comparator.compare(legitimate);

      expect(result.confidence).toBeLessThan(60);
    });
  });
});
