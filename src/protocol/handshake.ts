// Connect handshake logic

import { ConnectChallengeEvent, ConnectResponse } from './types';

export interface HandshakeOptions {
  authToken?: string;
  clientId?: string;
  metadata?: Record<string, any>;
}

export class HandshakeManager {
  /**
   * Build handshake response for connect.challenge event
   */
  static buildHandshake(
    challenge: ConnectChallengeEvent,
    options: HandshakeOptions = {}
  ): any {
    // Build proper Clawdbot connect request
    const connectRequest: any = {
      type: 'req',
      id: 'connect-1',
      method: 'connect',
      params: {
        client: {
          id: options.clientId || 'scanner-' + Date.now(),
          version: '1.0.0',
          platform: 'scanner',
          mode: 'gateway'
        },
        auth: {
          type: 'token',
          token: options.authToken || 'scanner-test-token'
        },
        role: 'operator'
      }
    };

    return connectRequest;
  }

  /**
   * Validate connect.challenge event structure
   */
  static validateChallenge(data: any): data is ConnectChallengeEvent {
    return (
      data &&
      typeof data === 'object' &&
      data.event === 'connect.challenge' &&
      typeof data.gateway_id === 'string'
    );
  }

  /**
   * Parse handshake response
   */
  static parseResponse(data: any): ConnectResponse {
    if (!data || typeof data !== 'object') {
      return {
        success: false,
        error: 'Invalid handshake response format'
      };
    }

    // Check for error response
    if (data.error) {
      return {
        success: false,
        error: data.error.message || 'Handshake failed'
      };
    }

    // Check for success indicators
    if (data.result) {
      return {
        success: true,
        gateway_id: data.result.gateway_id,
        client_id: data.result.client_id
      };
    }

    // Assume success if no error
    return {
      success: true,
      gateway_id: data.gateway_id,
      client_id: data.client_id
    };
  }
}
