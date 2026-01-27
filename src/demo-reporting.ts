#!/usr/bin/env node

/**
 * Demo script to showcase the reporting system
 * This creates sample scan data and generates reports
 */

import { ScanDatabase, ScanInput } from './output/database';
import { Reporter } from './output/reporter';
import { Exporter } from './output/exporter';
import * as fs from 'fs';
import * as path from 'path';

// Create sample scan data
function createSampleScans(): ScanInput[] {
  return [
    // Honeypot scan - very low method coverage
    {
      host: '178.62.226.116',
      port: 18789,
      fingerprint: {
        methodResults: {
          'health': { success: false, duration_ms: 152, error: 'Invalid frame type (code: 400)' },
          'status': { success: false, duration_ms: 151, error: 'Invalid frame type (code: 400)' },
          'channels.status': { success: false, duration_ms: 152, error: 'Invalid frame type (code: 400)' },
          'sessions.list': { success: false, duration_ms: 151, error: 'Invalid frame type (code: 400)' },
          'models.list': { success: false, duration_ms: 152, error: 'Invalid frame type (code: 400)' },
          'config.get': { success: false, duration_ms: 152, error: 'Invalid frame type (code: 400)' },
          'agents.list': { success: false, duration_ms: 152, error: 'Invalid frame type (code: 400)' },
          'skills.status': { success: false, duration_ms: 153, error: 'Invalid frame type (code: 400)' },
          'usage.status': { success: false, duration_ms: 155, error: 'Invalid frame type (code: 400)' },
          'logs.tail': { success: false, duration_ms: 151, error: 'Invalid frame type (code: 400)' }
        },
        connectionSuccess: true,
        handshakeSuccess: true,
        eventTypes: ['connect.challenge']
      },
      comparison: {
        isHoneypot: true,
        confidence: 85,
        reasons: ['All methods fail with same error', 'Very low method coverage (0%)']
      },
      isHoneypot: true,
      confidence: 85,
      scanDurationMs: 5234
    },
    
    // Legitimate server - good method coverage
    {
      host: '192.168.1.100',
      port: 18789,
      fingerprint: {
        methodResults: {
          'health': { success: true, duration_ms: 45, response: { status: 'ok' } },
          'status': { success: true, duration_ms: 52, response: { connected: true } },
          'channels.status': { success: true, duration_ms: 48 },
          'sessions.list': { success: true, duration_ms: 67 },
          'models.list': { success: true, duration_ms: 73 },
          'config.get': { success: true, duration_ms: 41 },
          'agents.list': { success: true, duration_ms: 55 },
          'skills.status': { success: false, duration_ms: 89, error: 'Not authorized' },
          'usage.status': { success: true, duration_ms: 44 },
          'logs.tail': { success: false, duration_ms: 92, error: 'Not authorized' }
        },
        connectionSuccess: true,
        handshakeSuccess: true,
        eventTypes: ['connect.challenge', 'tick', 'presence']
      },
      comparison: {
        isHoneypot: false,
        confidence: 15,
        reasons: ['Good method coverage (80%)']
      },
      isHoneypot: false,
      confidence: 15,
      scanDurationMs: 4521
    },

    // Another honeypot with different characteristics
    {
      host: '203.0.113.42',
      port: 18789,
      fingerprint: {
        methodResults: {
          'health': { success: false, duration_ms: 10, error: 'Connection timeout' },
          'status': { success: false, duration_ms: 11, error: 'Connection timeout' },
          'channels.status': { success: false, duration_ms: 9, error: 'Connection timeout' },
          'sessions.list': { success: false, duration_ms: 12, error: 'Connection timeout' },
          'models.list': { success: false, duration_ms: 10, error: 'Connection timeout' }
        },
        connectionSuccess: false,
        handshakeSuccess: false,
        eventTypes: []
      },
      comparison: {
        isHoneypot: true,
        confidence: 70,
        reasons: ['Connection succeeded but handshake failed', 'Suspiciously fast responses']
      },
      isHoneypot: true,
      confidence: 70,
      scanDurationMs: 123
    },

    // Legitimate server with partial implementation
    {
      host: '10.0.0.50',
      port: 18789,
      fingerprint: {
        methodResults: {
          'health': { success: true, duration_ms: 67 },
          'status': { success: true, duration_ms: 71 },
          'channels.status': { success: true, duration_ms: 68 },
          'sessions.list': { success: true, duration_ms: 75 },
          'models.list': { success: false, duration_ms: 82, error: 'Feature not enabled' },
          'config.get': { success: true, duration_ms: 64 },
          'agents.list': { success: true, duration_ms: 69 },
          'skills.status': { success: false, duration_ms: 88, error: 'Feature not enabled' }
        },
        connectionSuccess: true,
        handshakeSuccess: true,
        eventTypes: ['connect.challenge', 'tick']
      },
      comparison: {
        isHoneypot: false,
        confidence: 25,
        reasons: ['Moderate method coverage (62.5%)']
      },
      isHoneypot: false,
      confidence: 25,
      scanDurationMs: 3891
    },

    // Suspicious server - moderate confidence honeypot
    {
      host: '198.51.100.77',
      port: 18789,
      fingerprint: {
        methodResults: {
          'health': { success: true, duration_ms: 150 },
          'status': { success: false, duration_ms: 151, error: 'Method not implemented' },
          'channels.status': { success: false, duration_ms: 150, error: 'Method not implemented' },
          'sessions.list': { success: false, duration_ms: 149, error: 'Method not implemented' },
          'models.list': { success: false, duration_ms: 152, error: 'Method not implemented' }
        },
        connectionSuccess: true,
        handshakeSuccess: true,
        eventTypes: ['connect.challenge']
      },
      comparison: {
        isHoneypot: true,
        confidence: 65,
        reasons: ['Low method coverage (20%)', 'Suspicious error patterns detected']
      },
      isHoneypot: true,
      confidence: 65,
      scanDurationMs: 2456
    }
  ];
}

async function main() {
  console.log('═══════════════════════════════════════════════════════');
  console.log('  Clawdbot Scanner - Reporting System Demo');
  console.log('═══════════════════════════════════════════════════════\n');

  // Create output directory
  const outputDir = './demo-reports';
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // Initialize database
  const dbPath = path.join(outputDir, 'demo-scans.db');
  if (fs.existsSync(dbPath)) {
    fs.unlinkSync(dbPath);
  }
  
  const db = new ScanDatabase(dbPath);
  console.log(`✓ Database initialized: ${dbPath}\n`);

  // Add sample scans
  console.log('📝 Adding sample scan data...');
  const sampleScans = createSampleScans();
  sampleScans.forEach((scan, index) => {
    const id = db.saveScan(scan);
    const status = scan.isHoneypot ? '🍯 HONEYPOT' : '✓ LEGITIMATE';
    console.log(`  [${id}] ${scan.host}:${scan.port} - ${status} (${scan.confidence}% confidence)`);
  });
  console.log(`\n✓ Added ${sampleScans.length} scans to database\n`);

  // Get statistics
  const stats = db.getStats();
  console.log('📊 Statistics:');
  console.log(`  Total Scans: ${stats.totalScans}`);
  console.log(`  Honeypots: ${stats.honeypotCount}`);
  console.log(`  Unique Hosts: ${stats.uniqueHosts}`);
  console.log(`  Average Confidence: ${stats.avgConfidence.toFixed(1)}%\n`);

  // Generate reports
  const reporter = new Reporter();
  const scans = db.getScans(999);

  // HTML Report (Light Theme)
  console.log('📄 Generating HTML report (light theme)...');
  const htmlPath = path.join(outputDir, 'report.html');
  reporter.generateReport(scans, stats, {
    format: 'html',
    outputPath: htmlPath,
    includeCharts: true,
    theme: 'light',
    title: 'Clawdbot Scanner Demo Report'
  });
  console.log(`  ✓ ${htmlPath}\n`);

  // HTML Report (Dark Theme)
  console.log('📄 Generating HTML report (dark theme)...');
  const htmlDarkPath = path.join(outputDir, 'report-dark.html');
  reporter.generateReport(scans, stats, {
    format: 'html',
    outputPath: htmlDarkPath,
    includeCharts: true,
    theme: 'dark',
    title: 'Clawdbot Scanner Demo Report (Dark)'
  });
  console.log(`  ✓ ${htmlDarkPath}\n`);

  // JSON Report
  console.log('📄 Generating JSON report...');
  const jsonPath = path.join(outputDir, 'report.json');
  reporter.generateReport(scans, stats, {
    format: 'json',
    outputPath: jsonPath,
    includeCharts: false,
    theme: 'light'
  });
  console.log(`  ✓ ${jsonPath}\n`);

  // Markdown Report
  console.log('📄 Generating Markdown report...');
  const mdPath = path.join(outputDir, 'report.md');
  reporter.generateReport(scans, stats, {
    format: 'markdown',
    outputPath: mdPath,
    includeCharts: false,
    theme: 'light'
  });
  console.log(`  ✓ ${mdPath}\n`);

  // Export to CSV
  console.log('📦 Exporting to CSV...');
  const exporter = new Exporter();
  const csvPath = path.join(outputDir, 'scans.csv');
  exporter.exportToCSV(scans, csvPath);
  console.log(`  ✓ ${csvPath}\n`);

  // Export detailed CSV
  console.log('📦 Exporting detailed CSV...');
  const detailCsvPath = path.join(outputDir, 'scans-detailed.csv');
  exporter.exportDetailedToCSV(scans, detailCsvPath);
  console.log(`  ✓ ${detailCsvPath}\n`);

  // Export summary
  console.log('📦 Exporting summary...');
  const summaryPath = path.join(outputDir, 'summary.json');
  exporter.exportSummary(scans, summaryPath);
  console.log(`  ✓ ${summaryPath}\n`);

  // Close database
  db.close();

  console.log('═══════════════════════════════════════════════════════');
  console.log('  Demo Complete!');
  console.log('═══════════════════════════════════════════════════════');
  console.log(`\nAll reports saved to: ${path.resolve(outputDir)}`);
  console.log('\nGenerated files:');
  console.log('  - report.html (light theme)');
  console.log('  - report-dark.html (dark theme)');
  console.log('  - report.json');
  console.log('  - report.md');
  console.log('  - scans.csv');
  console.log('  - scans-detailed.csv');
  console.log('  - summary.json');
  console.log('  - demo-scans.db\n');
}

main().catch(error => {
  console.error('Error:', error);
  process.exit(1);
});
