import Database from 'better-sqlite3';
import * as path from 'path';
import * as fs from 'fs';

export interface ScanRecord {
  id: number;
  host: string;
  port: number;
  timestamp: Date;
  fingerprintJson: string;      // JSON serialized Fingerprint
  comparisonJson: string;        // JSON serialized ComparisonResult
  isHoneypot: boolean;
  confidence: number;
  scanDurationMs: number;
}

export interface ScanStats {
  totalScans: number;
  honeypotCount: number;
  uniqueHosts: number;
  avgConfidence: number;
  latestScanDate: string | null;
  totalScanDurationMs: number;
}

export interface ScanInput {
  host: string;
  port: number;
  fingerprint: any;
  comparison: any;
  isHoneypot: boolean;
  confidence: number;
  scanDurationMs: number;
}

export class ScanDatabase {
  private db: Database.Database;
  private dbPath: string;

  constructor(dbPath: string = './scans.db') {
    // Resolve absolute path
    this.dbPath = path.resolve(dbPath);
    
    // Ensure directory exists
    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    // Open database
    this.db = new Database(this.dbPath);
    
    // Enable WAL mode for better concurrent access
    this.db.pragma('journal_mode = WAL');
    
    // Initialize schema
    this.init();
  }

  /**
   * Initialize database schema
   */
  init(): void {
    // Create scans table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS scans (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        host TEXT NOT NULL,
        port INTEGER NOT NULL,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        fingerprint_json TEXT NOT NULL,
        comparison_json TEXT NOT NULL,
        is_honeypot BOOLEAN NOT NULL,
        confidence REAL NOT NULL,
        scan_duration_ms INTEGER NOT NULL
      );
    `);

    // Create indexes for better query performance
    this.db.exec(`
      CREATE INDEX IF NOT EXISTS idx_host ON scans(host);
      CREATE INDEX IF NOT EXISTS idx_timestamp ON scans(timestamp);
      CREATE INDEX IF NOT EXISTS idx_is_honeypot ON scans(is_honeypot);
      CREATE INDEX IF NOT EXISTS idx_confidence ON scans(confidence);
    `);
  }

  /**
   * Save a scan result to the database
   */
  saveScan(input: ScanInput): number {
    const stmt = this.db.prepare(`
      INSERT INTO scans (
        host, port, fingerprint_json, comparison_json,
        is_honeypot, confidence, scan_duration_ms
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const result = stmt.run(
          input.host,
          input.port,
          JSON.stringify(input.fingerprint),
          JSON.stringify(input.comparison),
          input.isHoneypot ? 1 : 0,
          input.confidence,
          input.scanDurationMs
        );

        return result.lastInsertRowid as number;
      } catch (error) {
        lastError = error;
        if (attempt === 2) {
          throw error;
        }
      }
    }

    throw lastError instanceof Error ? lastError : new Error('Failed to save scan');
  }

  /**
   * Get recent scans
   */
  getScans(limit: number = 100): ScanRecord[] {
    const stmt = this.db.prepare(`
      SELECT * FROM scans
      ORDER BY timestamp DESC
      LIMIT ?
    `);

    const rows = stmt.all(limit) as any[];
    return rows.map(this.mapRowToRecord);
  }

  /**
   * Get a specific scan by ID
   */
  getScan(id: number): ScanRecord | null {
    const stmt = this.db.prepare(`
      SELECT * FROM scans WHERE id = ?
    `);

    const row = stmt.get(id) as any;
    return row ? this.mapRowToRecord(row) : null;
  }

  /**
   * Get all scans for a specific host
   */
  getScansByHost(host: string): ScanRecord[] {
    const stmt = this.db.prepare(`
      SELECT * FROM scans
      WHERE host = ?
      ORDER BY timestamp DESC
    `);

    const rows = stmt.all(host) as any[];
    return rows.map(this.mapRowToRecord);
  }

  /**
   * Get all scans identified as honeypots
   */
  getHoneypotScans(): ScanRecord[] {
    const stmt = this.db.prepare(`
      SELECT * FROM scans
      WHERE is_honeypot = 1
      ORDER BY confidence DESC, timestamp DESC
    `);

    const rows = stmt.all() as any[];
    return rows.map(this.mapRowToRecord);
  }

  /**
   * Get scans by confidence threshold
   */
  getScansByConfidence(minConfidence: number, maxConfidence: number = 100): ScanRecord[] {
    const stmt = this.db.prepare(`
      SELECT * FROM scans
      WHERE confidence >= ? AND confidence <= ?
      ORDER BY confidence DESC, timestamp DESC
    `);

    const rows = stmt.all(minConfidence, maxConfidence) as any[];
    return rows.map(this.mapRowToRecord);
  }

  /**
   * Get scans within a date range
   */
  getScansByDateRange(startDate: Date, endDate: Date): ScanRecord[] {
    const stmt = this.db.prepare(`
      SELECT * FROM scans
      WHERE timestamp BETWEEN ? AND ?
      ORDER BY timestamp DESC
    `);

    const rows = stmt.all(startDate.toISOString(), endDate.toISOString()) as any[];
    return rows.map(this.mapRowToRecord);
  }

  /**
   * Get statistics about all scans
   */
  getStats(): ScanStats {
    const stmt = this.db.prepare(`
      SELECT 
        COUNT(*) as totalScans,
        SUM(CASE WHEN is_honeypot = 1 THEN 1 ELSE 0 END) as honeypotCount,
        COUNT(DISTINCT host) as uniqueHosts,
        AVG(confidence) as avgConfidence,
        MAX(timestamp) as latestScanDate,
        SUM(scan_duration_ms) as totalScanDurationMs
      FROM scans
    `);

    const row = stmt.get() as any;

    return {
      totalScans: row.totalScans || 0,
      honeypotCount: row.honeypotCount || 0,
      uniqueHosts: row.uniqueHosts || 0,
      avgConfidence: row.avgConfidence || 0,
      latestScanDate: row.latestScanDate || null,
      totalScanDurationMs: row.totalScanDurationMs || 0
    };
  }

  /**
   * Delete a scan by ID
   */
  deleteScan(id: number): boolean {
    const stmt = this.db.prepare(`DELETE FROM scans WHERE id = ?`);
    const result = stmt.run(id);
    return result.changes > 0;
  }

  /**
   * Delete all scans (use with caution!)
   */
  deleteAllScans(): number {
    const stmt = this.db.prepare(`DELETE FROM scans`);
    const result = stmt.run();
    return result.changes;
  }

  /**
   * Close the database connection
   */
  close(): void {
    this.db.close();
  }

  registerShutdownHook(): void {
    const handler = () => {
      try {
        this.close();
      } catch (error) {
        // Best-effort close; swallow errors during shutdown
      }
    };

    process.once('SIGINT', handler);
    process.once('SIGTERM', handler);
    process.once('exit', handler);
  }

  /**
   * Get the database path
   */
  getPath(): string {
    return this.dbPath;
  }

  /**
   * Map database row to ScanRecord
   */
  private mapRowToRecord(row: any): ScanRecord {
    return {
      id: row.id,
      host: row.host,
      port: row.port,
      timestamp: new Date(row.timestamp),
      fingerprintJson: row.fingerprint_json,
      comparisonJson: row.comparison_json,
      isHoneypot: Boolean(row.is_honeypot),
      confidence: row.confidence,
      scanDurationMs: row.scan_duration_ms
    };
  }

  /**
   * Run a custom query (for advanced use)
   */
  query(sql: string, params: any[] = []): any[] {
    const stmt = this.db.prepare(sql);
    return stmt.all(...params);
  }

  /**
   * Export all data as JSON
   */
  exportAll(): ScanRecord[] {
    return this.getScans(999999); // Get all records
  }
}
