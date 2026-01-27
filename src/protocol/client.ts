// Main WebSocket client class

import WebSocket from 'ws';
import { EventEmitter } from 'events';
import {
  ConnectChallengeEvent,
  ConnectResponse,
  MethodRequest,
  MethodResponse,
  MethodResult,
  ServerEvent
} from './types';
import { HandshakeManager, HandshakeOptions } from './handshake';
import { ALL_METHODS, getMethodParams } from './methods';

export interface ClientOptions {
  connectionTimeout?: number;
  requestTimeout?: number;
  authToken?: string;
  clientId?: string;
  debug?: boolean;
}

export class ClawdbotProtocolClient extends EventEmitter {
  private ws?: WebSocket;
  private host: string = '';
  private port: number = 0;
  private options: ClientOptions;
  private requestId: number = 0;
  private pendingRequests: Map<string, {
    resolve: (value: any) => void;
    reject: (error: Error) => void;
    timeout: NodeJS.Timeout;
  }> = new Map();
  private connected: boolean = false;
  private handshakeComplete: boolean = false;
  private eventLog: ServerEvent[] = [];

  constructor(options: ClientOptions = {}) {
    super();
    this.options = {
      connectionTimeout: options.connectionTimeout || 10000,
      requestTimeout: options.requestTimeout || 5000,
      debug: options.debug || false,
      ...options
    };
  }

  /**
   * Connect to WebSocket server
   */
  async connect(host: string, port: number): Promise<void> {
    this.host = host;
    this.port = port;

    return new Promise((resolve, reject) => {
      const url = `ws://${host}:${port}`;
      this.log(`Connecting to ${url}...`);

      this.ws = new WebSocket(url);
      
      const timeout = setTimeout(() => {
        if (!this.connected) {
          this.ws?.terminate();
          reject(new Error(`Connection timeout after ${this.options.connectionTimeout}ms`));
        }
      }, this.options.connectionTimeout);

      this.ws.on('open', () => {
        clearTimeout(timeout);
        this.connected = true;
        this.log('WebSocket connection established');
        this.emit('connected');
        resolve();
      });

      this.ws.on('message', (data: WebSocket.Data) => {
        this.handleMessage(data);
      });

      this.ws.on('error', (error: Error) => {
        this.log(`WebSocket error: ${error.message}`);
        this.emit('error', error);
      });

      this.ws.on('close', (code: number, reason: Buffer) => {
        this.log(`WebSocket closed: ${code} - ${reason.toString()}`);
        this.connected = false;
        this.handshakeComplete = false;
        this.emit('disconnected', code, reason.toString());
      });
    });
  }

  /**
   * Perform connect handshake
   */
  async connectHandshake(authToken?: string): Promise<ConnectResponse> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error('Handshake timeout - no connect.challenge received'));
      }, this.options.connectionTimeout || 10000);

      // Wait for connect.challenge event
      this.once('connect.challenge', (challenge: ConnectChallengeEvent) => {
        clearTimeout(timeout);
        this.log(`Received connect.challenge from gateway: ${challenge.gateway_id}`);

        // Build and send handshake
        const handshakeOptions: HandshakeOptions = {
          authToken: authToken || this.options.authToken,
          clientId: this.options.clientId
        };

        const handshake = HandshakeManager.buildHandshake(challenge, handshakeOptions);
        this.log(`Sending handshake: ${JSON.stringify(handshake)}`);

        // Send handshake and wait for response
        this.ws?.send(JSON.stringify(handshake));

        // Wait for handshake response (may come as a message with id)
        const responseTimeout = setTimeout(() => {
          this.handshakeComplete = true; // Assume success if no error
          resolve({ success: true, gateway_id: challenge.gateway_id });
        }, 2000);

        const checkResponse = (data: any) => {
          if (data.id === undefined && (data.result || data.error)) {
            clearTimeout(responseTimeout);
            const response = HandshakeManager.parseResponse(data);
            this.handshakeComplete = response.success;
            resolve(response);
          }
        };

        this.on('message', checkResponse);
        setTimeout(() => this.off('message', checkResponse), 3000);
      });
    });
  }

  /**
   * Send a method request and wait for response
   */
  async request(method: string, params?: any): Promise<any> {
    if (!this.connected || !this.ws) {
      throw new Error('Not connected to server');
    }

    return new Promise((resolve, reject) => {
      const id = `req_${++this.requestId}`;
      const request: MethodRequest = {
        type: 'req',  // Required by Clawdbot protocol
        id,
        method,
        params: params || getMethodParams(method)
      };

      this.log(`Sending request ${id}: ${method}`);

      const timeout = setTimeout(() => {
        this.pendingRequests.delete(id);
        reject(new Error(`Request timeout after ${this.options.requestTimeout}ms`));
      }, this.options.requestTimeout);

      this.pendingRequests.set(id, { resolve, reject, timeout });

      try {
        this.ws?.send(JSON.stringify(request));
      } catch (error) {
        clearTimeout(timeout);
        this.pendingRequests.delete(id);
        reject(error);
      }
    });
  }

  /**
   * Probe all known methods
   */
  async probeAllMethods(): Promise<Map<string, MethodResult>> {
    const results = new Map<string, MethodResult>();

    this.log(`Probing ${ALL_METHODS.length} methods...`);

    for (const method of ALL_METHODS) {
      const startTime = Date.now();
      
      try {
        const response = await this.request(method);
        const duration = Date.now() - startTime;

        results.set(method, {
          method,
          success: true,
          response,
          duration_ms: duration
        });

        this.log(`✓ ${method} (${duration}ms)`);
      } catch (error) {
        const duration = Date.now() - startTime;
        const errorMsg = error instanceof Error ? error.message : String(error);

        results.set(method, {
          method,
          success: false,
          error: errorMsg,
          duration_ms: duration
        });

        this.log(`✗ ${method} - ${errorMsg} (${duration}ms)`);
      }

      // Small delay between requests to avoid overwhelming the server
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    return results;
  }

  /**
   * Wait for a specific event with timeout
   */
  async waitForEvent(event: string, timeout: number): Promise<any> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Timeout waiting for event: ${event}`));
      }, timeout);

      this.once(event, (data: any) => {
        clearTimeout(timer);
        resolve(data);
      });
    });
  }

  /**
   * Get all logged events
   */
  getEventLog(): ServerEvent[] {
    return [...this.eventLog];
  }

  /**
   * Disconnect from server
   */
  disconnect(): void {
    if (this.ws) {
      this.log('Disconnecting...');
      this.ws.close();
      this.ws = undefined;
    }
    this.connected = false;
    this.handshakeComplete = false;
    
    // Reject all pending requests
    for (const [id, pending] of this.pendingRequests) {
      clearTimeout(pending.timeout);
      pending.reject(new Error('Client disconnected'));
    }
    this.pendingRequests.clear();
  }

  /**
   * Handle incoming WebSocket messages
   */
  private handleMessage(data: WebSocket.Data): void {
    try {
      const message = JSON.parse(data.toString());
      this.emit('message', message);

      // Handle events
      if (message.event) {
        this.handleEvent(message);
        return;
      }

      // Handle method responses
      if (message.id) {
        this.handleResponse(message);
        return;
      }

      this.log(`Unhandled message: ${JSON.stringify(message)}`);
    } catch (error) {
      this.log(`Failed to parse message: ${error}`);
      this.emit('parse-error', error, data.toString());
    }
  }

  /**
   * Handle server events
   */
  private handleEvent(event: ServerEvent): void {
    this.eventLog.push(event);
    this.emit('event', event);

    switch (event.event) {
      case 'connect.challenge':
        this.emit('connect.challenge', event);
        break;
      
      case 'tick':
        this.emit('tick', event);
        break;
      
      case 'presence':
        this.emit('presence', event);
        break;
      
      case 'health':
        this.emit('health', event);
        break;
      
      default:
        this.emit('unknown-event', event);
    }
  }

  /**
   * Handle method responses
   */
  private handleResponse(response: MethodResponse): void {
    let pending = this.pendingRequests.get(response.id);
    
    // If response has id "unknown" and we have exactly one pending request, match them
    if (!pending && response.id === 'unknown' && this.pendingRequests.size === 1) {
      const [firstKey, firstValue] = Array.from(this.pendingRequests.entries())[0];
      this.log(`Matching "unknown" response to pending request: ${firstKey}`);
      pending = firstValue;
      this.pendingRequests.delete(firstKey);
    }
    
    if (!pending) {
      this.log(`Received response for unknown request: ${response.id}`);
      return;
    }

    clearTimeout(pending.timeout);
    this.pendingRequests.delete(response.id);

    // Handle new protocol format (ok/payload) and legacy format (result/error)
    if (response.ok === false || response.error) {
      const errorMsg = response.error?.message || 'Unknown error';
      const errorCode = response.error?.code || 500;
      pending.reject(new Error(`${errorMsg} (code: ${errorCode})`));
    } else {
      // Return payload (new format) or result (legacy format)
      pending.resolve(response.payload || response.result);
    }
  }

  /**
   * Log helper
   */
  private log(message: string): void {
    if (this.options.debug) {
      console.log(`[ClawdbotClient] ${message}`);
    }
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this.connected;
  }

  /**
   * Check if handshake completed
   */
  isHandshakeComplete(): boolean {
    return this.handshakeComplete;
  }
}
