import { Reporter } from '../reporter';
import { ScanRecord, ScanStats } from '../database';
import * as fs from 'fs';
import * as path from 'path';

describe('Reporter', () => {
  let reporter: Reporter;
  const outputDir = path.join(__dirname, 'test-output');
  
  beforeEach(() => {
    reporter = new Reporter();
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }
  });

  afterEach(() => {
    // Clean up test output files
    if (fs.existsSync(outputDir)) {
      fs.readdirSync(outputDir).forEach(file => {
        fs.unlinkSync(path.join(outputDir, file));
      });
      fs.rmdirSync(outputDir);
    }
  });

  const createMockScan = (overrides?: Partial<ScanRecord>): ScanRecord => ({
    id: 1,
    host: '192.168.1.1',
    port: 18789,
    timestamp: new Date('2026-01-26T12:00:00Z'),
    fingerprintJson: JSON.stringify({
      methodResults: {
        'health': { success: true, duration_ms: 50 },
        'status': { success: false, duration_ms: 100, error: 'Timeout' }
      }
    }),
    comparisonJson: JSON.stringify({
      score: 85,
      analysis: 'Likely honeypot'
    }),
    isHoneypot: false,
    confidence: 25.5,
    scanDurationMs: 1500,
    ...overrides
  });

  const createMockStats = (): ScanStats => ({
    totalScans: 10,
    honeypotCount: 3,
    uniqueHosts: 5,
    avgConfidence: 45.5,
    latestScanDate: '2026-01-26T12:00:00Z',
    totalScanDurationMs: 15000
  });

  describe('generateJSON', () => {
    it('should generate valid JSON report', () => {
      const scans = [createMockScan()];
      const stats = createMockStats();

      const json = reporter.generateJSON(scans, stats);
      const parsed = JSON.parse(json);

      expect(parsed).toHaveProperty('generated');
      expect(parsed).toHaveProperty('stats');
      expect(parsed).toHaveProperty('scans');
      expect(parsed.scans).toHaveLength(1);
    });

    it('should parse fingerprint and comparison JSON', () => {
      const scans = [createMockScan()];
      const stats = createMockStats();

      const json = reporter.generateJSON(scans, stats);
      const parsed = JSON.parse(json);

      expect(parsed.scans[0]).toHaveProperty('fingerprint');
      expect(parsed.scans[0]).toHaveProperty('comparison');
      expect(parsed.scans[0].fingerprint).toHaveProperty('methodResults');
    });

    it('should include stats in report', () => {
      const scans = [createMockScan()];
      const stats = createMockStats();

      const json = reporter.generateJSON(scans, stats);
      const parsed = JSON.parse(json);

      expect(parsed.stats.totalScans).toBe(10);
      expect(parsed.stats.honeypotCount).toBe(3);
      expect(parsed.stats.uniqueHosts).toBe(5);
    });
  });

  describe('generateMarkdown', () => {
    it('should generate valid Markdown report', () => {
      const scans = [createMockScan()];
      const stats = createMockStats();

      const markdown = reporter.generateMarkdown(scans, stats);

      expect(markdown).toContain('# Clawdbot Scanner Report');
      expect(markdown).toContain('## Summary Statistics');
      expect(markdown).toContain('## Scan Results');
      expect(markdown).toContain('## Detailed Results');
    });

    it('should include statistics in markdown', () => {
      const scans = [createMockScan()];
      const stats = createMockStats();

      const markdown = reporter.generateMarkdown(scans, stats);

      expect(markdown).toContain('**Total Scans:** 10');
      expect(markdown).toContain('**Honeypots Detected:** 3');
      expect(markdown).toContain('**Unique Hosts:** 5');
    });

    it('should create table with scan data', () => {
      const scans = [
        createMockScan({ id: 1, host: '192.168.1.1', isHoneypot: false }),
        createMockScan({ id: 2, host: '192.168.1.2', isHoneypot: true })
      ];
      const stats = createMockStats();

      const markdown = reporter.generateMarkdown(scans, stats);

      expect(markdown).toContain('| ID | Host | Port | Date | Honeypot | Confidence | Duration |');
      expect(markdown).toContain('192.168.1.1');
      expect(markdown).toContain('192.168.1.2');
    });

    it('should show checkmark for honeypots', () => {
      const scans = [createMockScan({ isHoneypot: true })];
      const stats = createMockStats();

      const markdown = reporter.generateMarkdown(scans, stats);
      expect(markdown).toContain('✓');
    });
  });

  describe('generateHTML', () => {
    it('should generate valid HTML report', () => {
      const scans = [createMockScan()];
      const stats = createMockStats();

      const html = reporter.generateHTML(scans, stats, {
        theme: 'light',
        includeCharts: true
      });

      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('<html');
      expect(html).toContain('</html>');
      expect(html).toContain('Clawdbot Scanner Report');
    });

    it('should include statistics cards', () => {
      const scans = [createMockScan()];
      const stats = createMockStats();

      const html = reporter.generateHTML(scans, stats, {
        theme: 'light',
        includeCharts: false
      });

      expect(html).toContain('stats-grid');
      expect(html).toContain('10'); // Total scans
      expect(html).toContain('3');  // Honeypots
      expect(html).toContain('5');  // Unique hosts
    });

    it('should include Chart.js when charts enabled', () => {
      const scans = [createMockScan()];
      const stats = createMockStats();

      const html = reporter.generateHTML(scans, stats, {
        theme: 'light',
        includeCharts: true
      });

      expect(html).toContain('chart.js');
      expect(html).toContain('methodChart');
      expect(html).toContain('confidenceChart');
      expect(html).toContain('timingChart');
    });

    it('should not include charts when disabled', () => {
      const scans = [createMockScan()];
      const stats = createMockStats();

      const html = reporter.generateHTML(scans, stats, {
        theme: 'light',
        includeCharts: false
      });

      expect(html).not.toContain('chart.js');
      expect(html).not.toContain('new Chart(');
    });

    it('should apply dark theme CSS', () => {
      const scans = [createMockScan()];
      const stats = createMockStats();

      const html = reporter.generateHTML(scans, stats, {
        theme: 'dark',
        includeCharts: false
      });

      expect(html).toContain('#1a1a1a'); // Dark background color
    });

    it('should include scan results table', () => {
      const scans = [createMockScan()];
      const stats = createMockStats();

      const html = reporter.generateHTML(scans, stats, {
        theme: 'light',
        includeCharts: false
      });

      expect(html).toContain('<table');
      expect(html).toContain('192.168.1.1');
      expect(html).toContain('18789');
    });
  });

  describe('generateReport', () => {
    it('should write HTML report to file', () => {
      const scans = [createMockScan()];
      const stats = createMockStats();
      const outputPath = path.join(outputDir, 'report.html');

      reporter.generateReport(scans, stats, {
        format: 'html',
        outputPath,
        includeCharts: true,
        theme: 'light'
      });

      expect(fs.existsSync(outputPath)).toBe(true);
      const content = fs.readFileSync(outputPath, 'utf-8');
      expect(content).toContain('<!DOCTYPE html>');
    });

    it('should write JSON report to file', () => {
      const scans = [createMockScan()];
      const stats = createMockStats();
      const outputPath = path.join(outputDir, 'report.json');

      reporter.generateReport(scans, stats, {
        format: 'json',
        outputPath,
        includeCharts: false,
        theme: 'light'
      });

      expect(fs.existsSync(outputPath)).toBe(true);
      const content = fs.readFileSync(outputPath, 'utf-8');
      const parsed = JSON.parse(content);
      expect(parsed).toHaveProperty('scans');
    });

    it('should write Markdown report to file', () => {
      const scans = [createMockScan()];
      const stats = createMockStats();
      const outputPath = path.join(outputDir, 'report.md');

      reporter.generateReport(scans, stats, {
        format: 'markdown',
        outputPath,
        includeCharts: false,
        theme: 'light'
      });

      expect(fs.existsSync(outputPath)).toBe(true);
      const content = fs.readFileSync(outputPath, 'utf-8');
      expect(content).toContain('# Clawdbot Scanner Report');
    });

    it('should throw error for unsupported format', () => {
      const scans = [createMockScan()];
      const stats = createMockStats();
      const outputPath = path.join(outputDir, 'report.txt');

      expect(() => {
        reporter.generateReport(scans, stats, {
          format: 'invalid' as any,
          outputPath,
          includeCharts: false,
          theme: 'light'
        });
      }).toThrow('Unsupported format');
    });
  });
});
