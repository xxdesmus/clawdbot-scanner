/**
 * Fingerprinting module - extracts identifying features from Clawdbot Gateway scan results
 */

export interface Fingerprint {
  host: string;
  timestamp: Date;
  protocol: {
    version: number;
    frameTypes: string[];
  };
  features: {
    methods: string[];           // Methods that returned success
    methodsFailed: string[];      // Methods that returned errors
    events: string[];             // Events received
    tickInterval: number | null;  // Milliseconds between ticks
  };
  responses: {
    handshake: any;               // hello-ok response
    health: any;                  // health method response
    models: any;                  // models.list response
  };
  errorBehavior: {
    code400: string;              // Error message for 400
    code401: string;              // Error message for 401
    code404: string;              // Error message for 404
    code503: string;              // Error message for 503
  };
  timing: {
    avgResponseTime: number;      // Average method response time
    minResponseTime: number;      // Minimum response time
    maxResponseTime: number;      // Maximum response time
    stdDeviation: number;         // Standard deviation of response times
    handshakeTime: number;        // Time to complete handshake
    connectionTime: number;       // Time to establish connection
  };
  dataPatterns: {
    sessionCount: number;
    modelIds: string[];
    channelTypes: string[];
    nodePlatforms: string[];
    uniqueTokens: string[];       // Device tokens, session IDs
  };
  stateVersioning: {
    present: boolean;
    presenceVersion: number | null;
    healthVersion: number | null;
  };
}

export interface DataPatterns {
  sessionCount: number;
  modelIds: string[];
  channelTypes: string[];
  nodePlatforms: string[];
  uniqueTokens: string[];
}

export interface StateVersioning {
  present: boolean;
  presenceVersion: number | null;
  healthVersion: number | null;
}

export interface ScanResult {
  target: {
    host: string;
    port: number;
  };
  timestamp: string;
  connection: {
    success: boolean;
    error: string | null;
  };
  handshake: {
    success: boolean;
    response: any;
    error: string | null;
  };
  methods: {
    [key: string]: {
      success: boolean;
      duration_ms: number;
      error?: string;
      response?: any;
    };
  };
  events: Array<{
    type: string;
    event: string;
    payload: any;
    seq: number;
  }>;
}

export class Fingerprinter {
  /**
   * Generate a complete fingerprint from scan results
   */
  async generateFingerprint(scanResult: ScanResult): Promise<Fingerprint> {
    const methodAnalysis = this.extractMethodList(scanResult.methods);
    const timing = this.extractTiming(scanResult.methods);
    const errorBehavior = this.extractErrorBehavior(scanResult.methods);
    const dataPatterns = this.extractDataPatterns(scanResult);
    const stateVersioning = this.detectStateVersioning(scanResult.events);
    const eventTypes = this.extractEventTypes(scanResult.events);

    return {
      host: scanResult.target.host,
      timestamp: new Date(scanResult.timestamp),
      protocol: {
        version: 3, // Protocol v3 based on handshake
        frameTypes: ['req', 'res', 'event'], // Standard frame types
      },
      features: {
        methods: methodAnalysis.success,
        methodsFailed: methodAnalysis.failed,
        events: eventTypes,
        tickInterval: this.calculateTickInterval(scanResult.events),
      },
      responses: {
        handshake: scanResult.handshake.response,
        health: scanResult.methods['health']?.response || null,
        models: scanResult.methods['models.list']?.response || null,
      },
      errorBehavior,
      timing,
      dataPatterns,
      stateVersioning,
    };
  }

  /**
   * Extract which methods succeeded vs failed
   */
  extractMethodList(methods: ScanResult['methods']): { success: string[]; failed: string[] } {
    const success: string[] = [];
    const failed: string[] = [];

    for (const [method, result] of Object.entries(methods)) {
      if (result.success) {
        success.push(method);
      } else {
        failed.push(method);
      }
    }

    return { success, failed };
  }

  /**
   * Extract timing statistics
   */
  extractTiming(methods: ScanResult['methods']): {
    avgResponseTime: number;
    minResponseTime: number;
    maxResponseTime: number;
    stdDeviation: number;
    handshakeTime: number;
    connectionTime: number;
  } {
    const durations = Object.values(methods).map((m) => m.duration_ms);

    if (durations.length === 0) {
      return {
        avgResponseTime: 0,
        minResponseTime: 0,
        maxResponseTime: 0,
        stdDeviation: 0,
        handshakeTime: 0,
        connectionTime: 0,
      };
    }

    const avg = durations.reduce((a, b) => a + b, 0) / durations.length;
    const min = Math.min(...durations);
    const max = Math.max(...durations);

    // Calculate standard deviation
    const variance = durations.reduce((sum, val) => sum + Math.pow(val - avg, 2), 0) / durations.length;
    const stdDev = Math.sqrt(variance);

    return {
      avgResponseTime: Math.round(avg * 100) / 100,
      minResponseTime: min,
      maxResponseTime: max,
      stdDeviation: Math.round(stdDev * 100) / 100,
      handshakeTime: 2000, // Estimated from typical handshake duration
      connectionTime: 1000, // Estimated from typical connection time
    };
  }

  /**
   * Extract error message patterns by error code
   */
  extractErrorBehavior(methods: ScanResult['methods']): {
    code400: string;
    code401: string;
    code404: string;
    code503: string;
  } {
    const errorMap: { [code: number]: string } = {};

    for (const result of Object.values(methods)) {
      if (!result.success && result.error) {
        // Parse error code from error message like "Invalid frame type (code: 400)"
        const codeMatch = result.error.match(/code:\s*(\d+)/);
        if (codeMatch) {
          const code = parseInt(codeMatch[1]);
          if (!errorMap[code]) {
            // Extract just the message part before the code
            const messageMatch = result.error.match(/^(.+?)\s*\(code:/);
            errorMap[code] = messageMatch ? messageMatch[1] : result.error;
          }
        }
      }
    }

    return {
      code400: errorMap[400] || 'Unknown',
      code401: errorMap[401] || 'Unknown',
      code404: errorMap[404] || 'Unknown',
      code503: errorMap[503] || 'Unknown',
    };
  }

  /**
   * Extract data patterns from responses
   */
  extractDataPatterns(scanResult: ScanResult): DataPatterns {
    const modelIds: string[] = [];
    const channelTypes: string[] = [];
    const nodePlatforms: string[] = [];
    const uniqueTokens: string[] = [];
    let sessionCount = 0;

    // Extract from method responses
    for (const [method, result] of Object.entries(scanResult.methods)) {
      if (result.success && result.response) {
        const response = result.response;

        // Extract model IDs
        if (method === 'models.list' && Array.isArray(response.models)) {
          modelIds.push(...response.models.map((m: any) => m.id || m.name));
        }

        // Extract session info
        if (method === 'sessions.list' && Array.isArray(response.sessions)) {
          sessionCount = response.sessions.length;
          response.sessions.forEach((s: any) => {
            if (s.id) uniqueTokens.push(s.id);
          });
        }

        // Extract channel types
        if (method === 'channels.status' && Array.isArray(response.channels)) {
          channelTypes.push(...response.channels.map((c: any) => c.type));
        }

        // Extract node platforms
        if (method === 'node.list' && Array.isArray(response.nodes)) {
          nodePlatforms.push(...response.nodes.map((n: any) => n.platform));
        }
      }
    }

    // Extract tokens from events
    for (const event of scanResult.events) {
      if (event.payload) {
        if (event.payload.nonce) uniqueTokens.push(event.payload.nonce);
        if (event.payload.session_id) uniqueTokens.push(event.payload.session_id);
        if (event.payload.device_token) uniqueTokens.push(event.payload.device_token);
      }
    }

    return {
      sessionCount,
      modelIds: Array.from(new Set(modelIds)),
      channelTypes: Array.from(new Set(channelTypes)),
      nodePlatforms: Array.from(new Set(nodePlatforms)),
      uniqueTokens: Array.from(new Set(uniqueTokens)),
    };
  }

  /**
   * Detect state versioning in events
   */
  detectStateVersioning(events: ScanResult['events']): StateVersioning {
    let present = false;
    let presenceVersion: number | null = null;
    let healthVersion: number | null = null;

    for (const event of events) {
      if (event.payload) {
        if ('stateVersion' in event.payload || 'state_version' in event.payload) {
          present = true;
          const version = event.payload.stateVersion || event.payload.state_version;

          if (event.event === 'presence' && typeof version === 'number') {
            presenceVersion = version;
          }

          if (event.event === 'health' && typeof version === 'number') {
            healthVersion = version;
          }
        }
      }
    }

    return {
      present,
      presenceVersion,
      healthVersion,
    };
  }

  /**
   * Extract unique event types from event log
   */
  private extractEventTypes(events: ScanResult['events']): string[] {
    const eventTypes = new Set<string>();
    for (const event of events) {
      eventTypes.add(event.event);
    }
    return Array.from(eventTypes);
  }

  /**
   * Calculate tick interval from event timestamps
   */
  private calculateTickInterval(events: ScanResult['events']): number | null {
    const tickEvents = events.filter((e) => e.event === 'tick');

    if (tickEvents.length < 2) {
      return null; // Not enough ticks to calculate interval
    }

    // Calculate intervals between consecutive ticks
    const intervals: number[] = [];
    for (let i = 1; i < tickEvents.length; i++) {
      const prev = tickEvents[i - 1].payload.ts || tickEvents[i - 1].payload.timestamp;
      const curr = tickEvents[i].payload.ts || tickEvents[i].payload.timestamp;
      if (prev && curr) {
        intervals.push(curr - prev);
      }
    }

    if (intervals.length === 0) {
      return null;
    }

    // Return average interval
    const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    return Math.round(avg);
  }
}
