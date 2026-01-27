import * as fs from 'fs';
import * as path from 'path';
import { ScanRecord } from './database';

export class Exporter {
  /**
   * Export data to JSON format
   */
  exportToJSON(data: any, filePath: string): void {
    const content = JSON.stringify(data, null, 2);
    fs.writeFileSync(filePath, content, 'utf-8');
  }

  /**
   * Export data to CSV format
   */
  exportToCSV(scans: ScanRecord[], filePath: string): void {
    const lines: string[] = [];

    // Header
    lines.push('ID,Host,Port,Timestamp,IsHoneypot,Confidence,ScanDurationMs,MethodsImplemented,MethodsTotal');

    // Data rows
    scans.forEach(scan => {
      const fingerprint = JSON.parse(scan.fingerprintJson);
      const methodResults = fingerprint.methodResults || {};
      const implemented = Object.values(methodResults).filter((r: any) => r.success).length;
      const total = Object.keys(methodResults).length;

      const row = [
        scan.id,
        scan.host,
        scan.port,
        scan.timestamp.toISOString(),
        scan.isHoneypot ? 'true' : 'false',
        scan.confidence.toFixed(2),
        scan.scanDurationMs,
        implemented,
        total
      ];

      lines.push(row.join(','));
    });

    fs.writeFileSync(filePath, lines.join('\n'), 'utf-8');
  }

  /**
   * Export detailed scan data to CSV
   */
  exportDetailedToCSV(scans: ScanRecord[], filePath: string): void {
    const lines: string[] = [];

    // Header
    lines.push('ScanID,Host,Port,Timestamp,IsHoneypot,Confidence,Method,Success,Duration,Error');

    // Data rows
    scans.forEach(scan => {
      const fingerprint = JSON.parse(scan.fingerprintJson);
      const methodResults = fingerprint.methodResults || {};

      Object.entries(methodResults).forEach(([method, result]: [string, any]) => {
        const row = [
          scan.id,
          scan.host,
          scan.port,
          scan.timestamp.toISOString(),
          scan.isHoneypot ? 'true' : 'false',
          scan.confidence.toFixed(2),
          method,
          result.success ? 'true' : 'false',
          result.duration_ms || 0,
          this.escapeCSV(result.error || '')
        ];

        lines.push(row.join(','));
      });
    });

    fs.writeFileSync(filePath, lines.join('\n'), 'utf-8');
  }

  /**
   * Export to PDF using puppeteer (optional)
   * This requires puppeteer to be installed: npm install puppeteer
   */
  async exportToPDF(htmlContent: string, outputPath: string): Promise<void> {
    // Note: This is a placeholder for PDF export functionality
    // To use this feature, install puppeteer: npm install puppeteer
    // Then uncomment the implementation below
    
    throw new Error('PDF export requires puppeteer. Install it with: npm install puppeteer');
    
    /* Uncomment when puppeteer is installed:
    try {
      const puppeteer = require('puppeteer');
      
      const browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      });

      const page = await browser.newPage();
      await page.setContent(htmlContent, { waitUntil: 'networkidle0' });

      await page.pdf({
        path: outputPath,
        format: 'A4',
        printBackground: true,
        margin: {
          top: '20mm',
          right: '15mm',
          bottom: '20mm',
          left: '15mm'
        }
      });

      await browser.close();
    } catch (error) {
      throw new Error(`PDF export failed: ${(error as Error).message}`);
    }
    */
  }

  /**
   * Export scans grouped by host
   */
  exportByHost(scans: ScanRecord[], outputDir: string): void {
    // Ensure output directory exists
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    // Group scans by host
    const byHost = new Map<string, ScanRecord[]>();
    scans.forEach(scan => {
      const key = scan.host;
      if (!byHost.has(key)) {
        byHost.set(key, []);
      }
      byHost.get(key)!.push(scan);
    });

    // Export each host to separate JSON file
    byHost.forEach((hostScans, host) => {
      const sanitizedHost = host.replace(/[^a-zA-Z0-9.-]/g, '_');
      const filename = path.join(outputDir, `${sanitizedHost}.json`);
      this.exportToJSON(hostScans, filename);
    });
  }

  /**
   * Export statistics summary
   */
  exportSummary(scans: ScanRecord[], filePath: string): void {
    const summary = {
      generated: new Date().toISOString(),
      totalScans: scans.length,
      honeypotCount: scans.filter(s => s.isHoneypot).length,
      uniqueHosts: new Set(scans.map(s => s.host)).size,
      avgConfidence: scans.reduce((sum, s) => sum + s.confidence, 0) / scans.length || 0,
      confidenceDistribution: this.getConfidenceDistribution(scans),
      hostSummary: this.getHostSummary(scans)
    };

    this.exportToJSON(summary, filePath);
  }

  /**
   * Get confidence distribution
   */
  private getConfidenceDistribution(scans: ScanRecord[]): any {
    const ranges = {
      '0-20': 0,
      '21-40': 0,
      '41-60': 0,
      '61-80': 0,
      '81-100': 0
    };

    scans.forEach(scan => {
      const conf = scan.confidence;
      if (conf <= 20) ranges['0-20']++;
      else if (conf <= 40) ranges['21-40']++;
      else if (conf <= 60) ranges['41-60']++;
      else if (conf <= 80) ranges['61-80']++;
      else ranges['81-100']++;
    });

    return ranges;
  }

  /**
   * Get summary by host
   */
  private getHostSummary(scans: ScanRecord[]): any[] {
    const byHost = new Map<string, ScanRecord[]>();
    scans.forEach(scan => {
      const key = scan.host;
      if (!byHost.has(key)) {
        byHost.set(key, []);
      }
      byHost.get(key)!.push(scan);
    });

    return Array.from(byHost.entries()).map(([host, hostScans]) => ({
      host,
      scanCount: hostScans.length,
      isHoneypot: hostScans.some(s => s.isHoneypot),
      avgConfidence: hostScans.reduce((sum, s) => sum + s.confidence, 0) / hostScans.length,
      latestScan: new Date(Math.max(...hostScans.map(s => s.timestamp.getTime()))).toISOString()
    }));
  }

  /**
   * Escape CSV special characters
   */
  private escapeCSV(value: string): string {
    if (value.includes(',') || value.includes('"') || value.includes('\n')) {
      return `"${value.replace(/"/g, '""')}"`;
    }
    return value;
  }
}
