/**
 * Integration helper to save scan results to database
 * This module bridges the gap between scanner output and database storage
 */

import { ScanDatabase, ScanInput } from './database';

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
  methods: Record<string, any>;
  events: any[];
}

export interface FingerprintResult {
  methodResults: Record<string, any>;
  connectionSuccess: boolean;
  handshakeSuccess: boolean;
  eventTypes: string[];
  timestamp: string;
}

export interface ComparisonResult {
  isHoneypot: boolean;
  confidence: number;
  reasons: string[];
  methodCoverage: {
    implemented: number;
    total: number;
    percentage: number;
  };
}

/**
 * Convert scan result to fingerprint format
 */
export function createFingerprint(scanResult: ScanResult): FingerprintResult {
  const eventTypes = Array.from(new Set(scanResult.events.map(e => e.event || e.type)));
  
  return {
    methodResults: scanResult.methods,
    connectionSuccess: scanResult.connection.success,
    handshakeSuccess: scanResult.handshake.success,
    eventTypes,
    timestamp: scanResult.timestamp
  };
}

/**
 * Analyze scan result to determine if it's a honeypot
 */
export function analyzeScan(scanResult: ScanResult): ComparisonResult {
  const fingerprint = createFingerprint(scanResult);
  
  // Count implemented methods
  const methodResults = Object.values(scanResult.methods);
  const implemented = methodResults.filter((r: any) => r.success).length;
  const total = methodResults.length;
  const percentage = total > 0 ? (implemented / total) * 100 : 0;

  // Analysis logic
  const reasons: string[] = [];
  let confidence = 0;

  // Rule 1: Very low method implementation suggests honeypot
  if (percentage < 10) {
    confidence += 40;
    reasons.push(`Very low method coverage (${percentage.toFixed(1)}%)`);
  } else if (percentage < 30) {
    confidence += 20;
    reasons.push(`Low method coverage (${percentage.toFixed(1)}%)`);
  }

  // Rule 2: Connection but handshake failure is suspicious
  if (fingerprint.connectionSuccess && !fingerprint.handshakeSuccess) {
    confidence += 15;
    reasons.push('Connection succeeded but handshake failed');
  }

  // Rule 3: All methods failing with same error suggests fake implementation
  const errors = methodResults.map((r: any) => r.error).filter(e => e);
  const uniqueErrors = new Set(errors);
  if (errors.length > 0 && uniqueErrors.size === 1 && errors.length === total) {
    confidence += 25;
    reasons.push(`All methods fail with same error: ${Array.from(uniqueErrors)[0]}`);
  }

  // Rule 4: Check for suspicious error patterns
  const errorPatterns = [
    'Invalid frame type',
    'Method not found',
    'Not implemented'
  ];
  
  const hasPattern = methodResults.some((r: any) => 
    r.error && errorPatterns.some(pattern => r.error.includes(pattern))
  );

  if (hasPattern && percentage < 20) {
    confidence += 20;
    reasons.push('Suspicious error patterns detected');
  }

  // Rule 5: Unusually fast responses might indicate fake server
  const avgDuration = methodResults.reduce((sum: number, r: any) => sum + (r.duration_ms || 0), 0) / total;
  if (avgDuration < 50 && !fingerprint.handshakeSuccess) {
    confidence += 10;
    reasons.push(`Suspiciously fast responses (avg ${avgDuration.toFixed(0)}ms)`);
  }

  // Determine if honeypot
  const isHoneypot = confidence >= 60;

  return {
    isHoneypot,
    confidence: Math.min(confidence, 100),
    reasons,
    methodCoverage: {
      implemented,
      total,
      percentage
    }
  };
}

/**
 * Save scan result to database with analysis
 */
export function saveScanToDatabase(
  db: ScanDatabase,
  scanResult: ScanResult
): { scanId: number; analysis: ComparisonResult } {
  const fingerprint = createFingerprint(scanResult);
  const analysis = analyzeScan(scanResult);

  // Calculate scan duration
  const startTime = new Date(scanResult.timestamp).getTime();
  const endTime = Date.now();
  const scanDurationMs = endTime - startTime;

  const input: ScanInput = {
    host: scanResult.target.host,
    port: scanResult.target.port,
    fingerprint,
    comparison: analysis,
    isHoneypot: analysis.isHoneypot,
    confidence: analysis.confidence,
    scanDurationMs
  };

  const scanId = db.saveScan(input);

  return { scanId, analysis };
}

/**
 * Process and save multiple scan results
 */
export function processScanBatch(
  db: ScanDatabase,
  scanResults: ScanResult[]
): Array<{ scanId: number; host: string; analysis: ComparisonResult }> {
  return scanResults.map(result => {
    const { scanId, analysis } = saveScanToDatabase(db, result);
    return {
      scanId,
      host: result.target.host,
      analysis
    };
  });
}

/**
 * Create a summary of scan results
 */
export function createScanSummary(analysis: ComparisonResult): string {
  const lines: string[] = [];
  
  if (analysis.isHoneypot) {
    lines.push(`🍯 HONEYPOT DETECTED (${analysis.confidence.toFixed(1)}% confidence)`);
  } else {
    lines.push(`✓ Appears to be legitimate (${analysis.confidence.toFixed(1)}% confidence of being honeypot)`);
  }

  lines.push('');
  lines.push('Analysis:');
  analysis.reasons.forEach(reason => {
    lines.push(`  - ${reason}`);
  });

  lines.push('');
  lines.push(`Method Coverage: ${analysis.methodCoverage.implemented}/${analysis.methodCoverage.total} (${analysis.methodCoverage.percentage.toFixed(1)}%)`);

  return lines.join('\n');
}
