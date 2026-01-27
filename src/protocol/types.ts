// Core protocol types

export interface ConnectChallengeEvent {
  event: 'connect.challenge';
  gateway_id: string;
  version?: string;
  timestamp?: number;
}

export interface ConnectResponse {
  success: boolean;
  gateway_id?: string;
  client_id?: string;
  error?: string;
}

export interface MethodRequest {
  type: 'req';  // Required by Clawdbot protocol
  id: string;
  method: string;
  params?: any;
}

export interface MethodResponse {
  type: 'res';  // Required by Clawdbot protocol
  id: string;
  ok: boolean;
  payload?: any;
  error?: {
    code: number;
    message: string;
    retryable?: boolean;
  };
  // Legacy fields for backwards compatibility
  result?: any;
}

export interface MethodResult {
  method: string;
  success: boolean;
  response?: any;
  error?: string;
  duration_ms: number;
}

export interface TickEvent {
  event: 'tick';
  timestamp: number;
  uptime?: number;
}

export interface PresenceEvent {
  event: 'presence';
  client_id: string;
  action: 'connected' | 'disconnected';
  timestamp: number;
}

export interface HealthEvent {
  event: 'health';
  status: string;
  timestamp: number;
}

export type ServerEvent = ConnectChallengeEvent | TickEvent | PresenceEvent | HealthEvent;
