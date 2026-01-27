#!/usr/bin/env node

/**
 * Import scan results and generate comprehensive reports
 * This script demonstrates the complete reporting pipeline
 */

import { ScanDatabase } from './output/database';
import { Reporter } from './output/reporter';
import { Exporter } from './output/exporter';
import * as fs from 'fs';
import * as path from 'path';

interface AnalysisReport {
  scanResult: any;
  fingerprint: any;
  comparison: any;
  analyzedAt: string;
}

async function main() {
  console.log('═══════════════════════════════════════════════════════');
  console.log('  Clawdbot Scanner - Import & Report Generator');
  console.log('═══════════════════════════════════════════════════════\n');

  // Initialize database
  const dbPath = './production-scans.db';
  const db = new ScanDatabase(dbPath);
  console.log(`✓ Database initialized: ${dbPath}\n`);

  // Load analysis report
  const analysisPath = './analysis-report.json';
  if (!fs.existsSync(analysisPath)) {
    console.error('❌ analysis-report.json not found');
    process.exit(1);
  }

  const analysisReport: AnalysisReport = JSON.parse(fs.readFileSync(analysisPath, 'utf-8'));
  console.log('✓ Loaded analysis report\n');

  // Import into database
  console.log('📥 Importing scan data...');
  
  const scanId = db.saveScan({
    host: analysisReport.scanResult.target.host,
    port: analysisReport.scanResult.target.port,
    fingerprint: analysisReport.fingerprint,
    comparison: analysisReport.comparison,
    isHoneypot: analysisReport.comparison.isLikelyHoneypot || false,
    confidence: analysisReport.comparison.confidence || 0,
    scanDurationMs: calculateScanDuration(analysisReport.scanResult)
  });

  console.log(`✓ Imported scan #${scanId}: ${analysisReport.scanResult.target.host}:${analysisReport.scanResult.target.port}\n`);

  // Show statistics
  const stats = db.getStats();
  console.log('📊 Database Statistics:');
  console.log(`   Total Scans: ${stats.totalScans}`);
  console.log(`   Honeypots: ${stats.honeypotCount}`);
  console.log(`   Unique Hosts: ${stats.uniqueHosts}`);
  console.log(`   Avg Confidence: ${stats.avgConfidence.toFixed(1)}%\n`);

  // Get all scans for reporting
  const scans = db.getScans(999999);

  // Create output directory
  const outputDir = './final-reports';
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // Generate reports
  const reporter = new Reporter();
  const exporter = new Exporter();

  console.log('📝 Generating reports...\n');

  // 1. HTML Report (Light Theme)
  const htmlPath = path.join(outputDir, 'dashboard.html');
  reporter.generateReport(scans, stats, {
    format: 'html',
    outputPath: htmlPath,
    includeCharts: true,
    theme: 'light',
    title: 'Clawdbot Scanner - Production Report'
  });
  console.log(`✓ HTML Report: ${path.resolve(htmlPath)}`);

  // 2. HTML Report (Dark Theme)
  const htmlDarkPath = path.join(outputDir, 'dashboard-dark.html');
  reporter.generateReport(scans, stats, {
    format: 'html',
    outputPath: htmlDarkPath,
    includeCharts: true,
    theme: 'dark',
    title: 'Clawdbot Scanner - Production Report'
  });
  console.log(`✓ HTML Report (Dark): ${path.resolve(htmlDarkPath)}`);

  // 3. JSON Report
  const jsonPath = path.join(outputDir, 'full-report.json');
  reporter.generateReport(scans, stats, {
    format: 'json',
    outputPath: jsonPath,
    includeCharts: false,
    theme: 'light'
  });
  console.log(`✓ JSON Report: ${path.resolve(jsonPath)}`);

  // 4. Markdown Report
  const mdPath = path.join(outputDir, 'report.md');
  reporter.generateReport(scans, stats, {
    format: 'markdown',
    outputPath: mdPath,
    includeCharts: false,
    theme: 'light'
  });
  console.log(`✓ Markdown Report: ${path.resolve(mdPath)}`);

  // 5. CSV Export (Summary)
  const csvPath = path.join(outputDir, 'scans-summary.csv');
  exporter.exportToCSV(scans, csvPath);
  console.log(`✓ CSV Export (Summary): ${path.resolve(csvPath)}`);

  // 6. CSV Export (Detailed)
  const csvDetailedPath = path.join(outputDir, 'scans-detailed.csv');
  exporter.exportDetailedToCSV(scans, csvDetailedPath);
  console.log(`✓ CSV Export (Detailed): ${path.resolve(csvDetailedPath)}`);

  // 7. Summary JSON
  const summaryPath = path.join(outputDir, 'summary.json');
  exporter.exportSummary(scans, summaryPath);
  console.log(`✓ Summary JSON: ${path.resolve(summaryPath)}`);

  console.log('\n═══════════════════════════════════════════════════════');
  console.log('✓ All reports generated successfully!');
  console.log('═══════════════════════════════════════════════════════\n');

  // Close database
  db.close();

  // Print summary
  console.log('📁 Output Files:');
  console.log(`   ${outputDir}/`);
  console.log(`   ├── dashboard.html          (Interactive HTML dashboard)`);
  console.log(`   ├── dashboard-dark.html     (Dark theme dashboard)`);
  console.log(`   ├── full-report.json        (Complete JSON export)`);
  console.log(`   ├── report.md               (Markdown summary)`);
  console.log(`   ├── scans-summary.csv       (CSV summary)`);
  console.log(`   ├── scans-detailed.csv      (CSV with method details)`);
  console.log(`   └── summary.json            (Statistics summary)\n`);
}

function calculateScanDuration(scanResult: any): number {
  // Calculate total duration from all method calls
  const methods = Object.values(scanResult.methods || {}) as any[];
  const totalMs = methods.reduce((sum, m) => sum + (m.duration_ms || 0), 0);
  return totalMs || 3000; // Default to 3 seconds if not available
}

main().catch(error => {
  console.error('\n❌ Error:', error.message);
  process.exit(1);
});
