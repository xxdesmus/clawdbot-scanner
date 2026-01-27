/**
 * Known honeypot fingerprints for comparison
 */

import { Fingerprint } from './fingerprint';

/**
 * Fingerprint of the known Clawdbot Gateway honeypot at 178.62.226.116
 * Generated from scan results on 2026-01-26
 */
export const KNOWN_HONEYPOT_FINGERPRINT: Fingerprint = {
  host: '178.62.226.116',
  timestamp: new Date('2026-01-26T23:48:00.321Z'),
  protocol: {
    version: 3,
    frameTypes: ['req', 'res', 'event'],
  },
  features: {
    methods: [],
    methodsFailed: [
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
      'node.list',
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
      'wake',
    ],
    events: ['connect.challenge'],
    tickInterval: null, // No tick events observed
  },
  responses: {
    handshake: {
      success: true,
    },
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
    avgResponseTime: 152.35,
    minResponseTime: 151,
    maxResponseTime: 163,
    stdDeviation: 2.38,
    handshakeTime: 2000,
    connectionTime: 1000,
  },
  dataPatterns: {
    sessionCount: 0,
    modelIds: [],
    channelTypes: [],
    nodePlatforms: [],
    uniqueTokens: ['0da9a0c0ff85cd342405a926931aae12e89aa9576e45ef392b42d4b2b7221745'], // Nonce from connect.challenge
  },
  stateVersioning: {
    present: false,
    presenceVersion: null,
    healthVersion: null,
  },
};

/**
 * Expected fingerprint of a legitimate Clawdbot Gateway instance
 * (Based on protocol specification and expected behavior)
 */
export const EXPECTED_LEGITIMATE_FINGERPRINT: Partial<Fingerprint> = {
  protocol: {
    version: 3,
    frameTypes: ['req', 'res', 'event'],
  },
  features: {
    methods: [
      'health',
      'status',
      'sessions.list',
      'models.list',
      'config.get',
      'node.list',
      // ... and many more working methods
    ],
    methodsFailed: [],
    events: ['connect.challenge', 'tick', 'presence', 'health'],
    tickInterval: 15000, // Expected 15 second interval
  },
  errorBehavior: {
    code400: 'Bad Request',
    code401: 'Unauthorized',
    code404: 'Not Found',
    code503: 'Service Unavailable',
  },
  timing: {
    avgResponseTime: 50, // Real instances should be faster with more variation
    minResponseTime: 10,
    maxResponseTime: 200,
    stdDeviation: 30, // Natural variation in response times
    handshakeTime: 1000,
    connectionTime: 500,
  },
  dataPatterns: {
    sessionCount: 5,
    modelIds: [
      'claude-3-5-sonnet-20241022',
      'claude-3-opus-20240229',
      'claude-3-haiku-20240307',
      'gpt-4-turbo-2024-04-09',
    ],
    channelTypes: ['whatsapp', 'telegram', 'discord'],
    nodePlatforms: ['macos', 'ios', 'linux'],
    uniqueTokens: [], // Should be unique per session
  },
  stateVersioning: {
    present: true,
    presenceVersion: 1,
    healthVersion: 1,
  },
};
