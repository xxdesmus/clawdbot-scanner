import { ScanDatabase, ScanInput } from '../database';
import * as fs from 'fs';
import * as path from 'path';

describe('ScanDatabase', () => {
  let db: ScanDatabase;
  const testDbPath = path.join(__dirname, 'test-scans.db');

  beforeEach(() => {
    // Remove test database if it exists
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    db = new ScanDatabase(testDbPath);
  });

  afterEach(() => {
    db.close();
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  describe('initialization', () => {
    it('should create database file', () => {
      expect(fs.existsSync(testDbPath)).toBe(true);
    });

    it('should create scans table', () => {
      const result = db.query("SELECT name FROM sqlite_master WHERE type='table' AND name='scans'");
      expect(result).toHaveLength(1);
    });

    it('should create indexes', () => {
      const result = db.query("SELECT name FROM sqlite_master WHERE type='index'");
      expect(result.length).toBeGreaterThan(0);
    });
  });

  describe('saveScan', () => {
    it('should save a scan and return ID', () => {
      const input: ScanInput = {
        host: '192.168.1.1',
        port: 18789,
        fingerprint: { test: 'data' },
        comparison: { result: 'test' },
        isHoneypot: false,
        confidence: 25.5,
        scanDurationMs: 1500
      };

      const id = db.saveScan(input);
      expect(id).toBeGreaterThan(0);
    });

    it('should save multiple scans with unique IDs', () => {
      const input: ScanInput = {
        host: '192.168.1.1',
        port: 18789,
        fingerprint: {},
        comparison: {},
        isHoneypot: false,
        confidence: 25,
        scanDurationMs: 1000
      };

      const id1 = db.saveScan(input);
      const id2 = db.saveScan(input);
      
      expect(id2).toBeGreaterThan(id1);
    });
  });

  describe('getScan', () => {
    it('should retrieve a scan by ID', () => {
      const input: ScanInput = {
        host: '192.168.1.1',
        port: 18789,
        fingerprint: { test: 'data' },
        comparison: { result: 'test' },
        isHoneypot: true,
        confidence: 85.5,
        scanDurationMs: 1500
      };

      const id = db.saveScan(input);
      const scan = db.getScan(id);

      expect(scan).not.toBeNull();
      expect(scan!.id).toBe(id);
      expect(scan!.host).toBe('192.168.1.1');
      expect(scan!.port).toBe(18789);
      expect(scan!.isHoneypot).toBe(true);
      expect(scan!.confidence).toBe(85.5);
    });

    it('should return null for non-existent ID', () => {
      const scan = db.getScan(999);
      expect(scan).toBeNull();
    });

    it('should parse JSON fields correctly', () => {
      const input: ScanInput = {
        host: '192.168.1.1',
        port: 18789,
        fingerprint: { methods: ['test1', 'test2'] },
        comparison: { score: 95 },
        isHoneypot: false,
        confidence: 25,
        scanDurationMs: 1000
      };

      const id = db.saveScan(input);
      const scan = db.getScan(id);

      const fingerprint = JSON.parse(scan!.fingerprintJson);
      const comparison = JSON.parse(scan!.comparisonJson);

      expect(fingerprint.methods).toEqual(['test1', 'test2']);
      expect(comparison.score).toBe(95);
    });
  });

  describe('getScans', () => {
    it('should return empty array when no scans exist', () => {
      const scans = db.getScans();
      expect(scans).toEqual([]);
    });

    it('should return all scans ordered by timestamp DESC', () => {
      const input: ScanInput = {
        host: '192.168.1.1',
        port: 18789,
        fingerprint: {},
        comparison: {},
        isHoneypot: false,
        confidence: 25,
        scanDurationMs: 1000
      };

      const id1 = db.saveScan(input);
      const id2 = db.saveScan(input);
      const id3 = db.saveScan(input);

      const scans = db.getScans();
      expect(scans).toHaveLength(3);
      expect(scans[0].id).toBe(id3); // Most recent first
      expect(scans[1].id).toBe(id2);
      expect(scans[2].id).toBe(id1);
    });

    it('should limit results', () => {
      const input: ScanInput = {
        host: '192.168.1.1',
        port: 18789,
        fingerprint: {},
        comparison: {},
        isHoneypot: false,
        confidence: 25,
        scanDurationMs: 1000
      };

      for (let i = 0; i < 5; i++) {
        db.saveScan(input);
      }

      const scans = db.getScans(3);
      expect(scans).toHaveLength(3);
    });
  });

  describe('getScansByHost', () => {
    it('should return scans for specific host', () => {
      const input1: ScanInput = {
        host: '192.168.1.1',
        port: 18789,
        fingerprint: {},
        comparison: {},
        isHoneypot: false,
        confidence: 25,
        scanDurationMs: 1000
      };

      const input2: ScanInput = {
        ...input1,
        host: '192.168.1.2'
      };

      db.saveScan(input1);
      db.saveScan(input2);
      db.saveScan(input1);

      const scans = db.getScansByHost('192.168.1.1');
      expect(scans).toHaveLength(2);
      expect(scans.every(s => s.host === '192.168.1.1')).toBe(true);
    });

    it('should return empty array for unknown host', () => {
      const scans = db.getScansByHost('unknown.host');
      expect(scans).toEqual([]);
    });
  });

  describe('getHoneypotScans', () => {
    it('should return only honeypot scans', () => {
      const normalInput: ScanInput = {
        host: '192.168.1.1',
        port: 18789,
        fingerprint: {},
        comparison: {},
        isHoneypot: false,
        confidence: 25,
        scanDurationMs: 1000
      };

      const honeypotInput: ScanInput = {
        ...normalInput,
        isHoneypot: true,
        confidence: 85
      };

      db.saveScan(normalInput);
      db.saveScan(honeypotInput);
      db.saveScan(honeypotInput);
      db.saveScan(normalInput);

      const honeypots = db.getHoneypotScans();
      expect(honeypots).toHaveLength(2);
      expect(honeypots.every(s => s.isHoneypot)).toBe(true);
    });

    it('should order by confidence DESC', () => {
      const input1: ScanInput = {
        host: '192.168.1.1',
        port: 18789,
        fingerprint: {},
        comparison: {},
        isHoneypot: true,
        confidence: 70,
        scanDurationMs: 1000
      };

      const input2: ScanInput = { ...input1, confidence: 90 };
      const input3: ScanInput = { ...input1, confidence: 80 };

      db.saveScan(input1);
      db.saveScan(input2);
      db.saveScan(input3);

      const honeypots = db.getHoneypotScans();
      expect(honeypots[0].confidence).toBe(90);
      expect(honeypots[1].confidence).toBe(80);
      expect(honeypots[2].confidence).toBe(70);
    });
  });

  describe('getScansByConfidence', () => {
    beforeEach(() => {
      const inputs: ScanInput[] = [
        { host: '192.168.1.1', port: 18789, fingerprint: {}, comparison: {}, isHoneypot: false, confidence: 15, scanDurationMs: 1000 },
        { host: '192.168.1.2', port: 18789, fingerprint: {}, comparison: {}, isHoneypot: false, confidence: 35, scanDurationMs: 1000 },
        { host: '192.168.1.3', port: 18789, fingerprint: {}, comparison: {}, isHoneypot: true, confidence: 85, scanDurationMs: 1000 },
        { host: '192.168.1.4', port: 18789, fingerprint: {}, comparison: {}, isHoneypot: true, confidence: 95, scanDurationMs: 1000 },
      ];

      inputs.forEach(input => db.saveScan(input));
    });

    it('should return scans within confidence range', () => {
      const scans = db.getScansByConfidence(80, 100);
      expect(scans).toHaveLength(2);
      expect(scans.every(s => s.confidence >= 80)).toBe(true);
    });

    it('should return scans with minimum confidence', () => {
      const scans = db.getScansByConfidence(30);
      expect(scans).toHaveLength(3);
    });
  });

  describe('getStats', () => {
    it('should return zero stats for empty database', () => {
      const stats = db.getStats();
      expect(stats.totalScans).toBe(0);
      expect(stats.honeypotCount).toBe(0);
      expect(stats.uniqueHosts).toBe(0);
      expect(stats.avgConfidence).toBe(0);
    });

    it('should calculate correct statistics', () => {
      const inputs: ScanInput[] = [
        { host: '192.168.1.1', port: 18789, fingerprint: {}, comparison: {}, isHoneypot: false, confidence: 20, scanDurationMs: 1000 },
        { host: '192.168.1.1', port: 18789, fingerprint: {}, comparison: {}, isHoneypot: false, confidence: 30, scanDurationMs: 1500 },
        { host: '192.168.1.2', port: 18789, fingerprint: {}, comparison: {}, isHoneypot: true, confidence: 80, scanDurationMs: 2000 },
        { host: '192.168.1.3', port: 18789, fingerprint: {}, comparison: {}, isHoneypot: true, confidence: 90, scanDurationMs: 2500 },
      ];

      inputs.forEach(input => db.saveScan(input));

      const stats = db.getStats();
      expect(stats.totalScans).toBe(4);
      expect(stats.honeypotCount).toBe(2);
      expect(stats.uniqueHosts).toBe(3);
      expect(stats.avgConfidence).toBe(55); // (20+30+80+90)/4
      expect(stats.totalScanDurationMs).toBe(7000);
    });
  });

  describe('deleteScan', () => {
    it('should delete a scan by ID', () => {
      const input: ScanInput = {
        host: '192.168.1.1',
        port: 18789,
        fingerprint: {},
        comparison: {},
        isHoneypot: false,
        confidence: 25,
        scanDurationMs: 1000
      };

      const id = db.saveScan(input);
      const deleted = db.deleteScan(id);
      
      expect(deleted).toBe(true);
      expect(db.getScan(id)).toBeNull();
    });

    it('should return false for non-existent ID', () => {
      const deleted = db.deleteScan(999);
      expect(deleted).toBe(false);
    });
  });

  describe('deleteAllScans', () => {
    it('should delete all scans', () => {
      const input: ScanInput = {
        host: '192.168.1.1',
        port: 18789,
        fingerprint: {},
        comparison: {},
        isHoneypot: false,
        confidence: 25,
        scanDurationMs: 1000
      };

      db.saveScan(input);
      db.saveScan(input);
      db.saveScan(input);

      const deleted = db.deleteAllScans();
      expect(deleted).toBe(3);
      expect(db.getScans()).toEqual([]);
    });
  });
});
