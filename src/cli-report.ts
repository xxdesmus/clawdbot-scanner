#!/usr/bin/env node

import { ScanDatabase } from './output/database';
import { Reporter } from './output/reporter';
import { Exporter } from './output/exporter';
import * as path from 'path';

interface CLIArgs {
  command: 'list' | 'view' | 'stats' | 'generate' | 'export' | 'help';
  latest?: number;
  scanId?: number;
  format?: 'html' | 'json' | 'markdown';
  output?: string;
  theme?: 'light' | 'dark';
  dbPath?: string;
  host?: string;
  honeypots?: boolean;
  exportFormat?: 'json' | 'csv' | 'summary';
}

function parseArgs(): CLIArgs {
  const args: CLIArgs = {
    command: 'help',
    latest: 10,
    format: 'html',
    theme: 'light',
    dbPath: './scans.db',
    exportFormat: 'json'
  };

  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];

    switch (arg) {
      case '--latest':
      case '-l':
        args.command = 'list';
        args.latest = parseInt(process.argv[++i], 10);
        break;

      case '--scan-id':
      case '-s':
        args.command = 'view';
        args.scanId = parseInt(process.argv[++i], 10);
        break;

      case '--stats':
        args.command = 'stats';
        break;

      case '--generate':
      case '-g':
        args.command = 'generate';
        break;

      case '--export':
      case '-e':
        args.command = 'export';
        break;

      case '--format':
      case '-f':
        args.format = process.argv[++i] as 'html' | 'json' | 'markdown';
        break;

      case '--export-format':
        args.exportFormat = process.argv[++i] as 'json' | 'csv' | 'summary';
        break;

      case '--output':
      case '-o':
        args.output = process.argv[++i];
        break;

      case '--theme':
      case '-t':
        args.theme = process.argv[++i] as 'light' | 'dark';
        break;

      case '--db':
        args.dbPath = process.argv[++i];
        break;

      case '--host':
      case '-h':
        args.host = process.argv[++i];
        break;

      case '--honeypots':
        args.honeypots = true;
        break;

      case '--help':
        args.command = 'help';
        break;
    }
  }

  return args;
}

function printHelp(): void {
  console.log(`
Clawdbot Scanner - Report CLI

Usage: node dist/cli-report.js [command] [options]

Commands:
  --latest, -l <n>         List latest N scans (default: 10)
  --scan-id, -s <id>       View specific scan by ID
  --stats                  Show database statistics
  --generate, -g           Generate report
  --export, -e             Export data
  --help                   Show this help

Options:
  --format, -f <format>    Report format: html, json, markdown (default: html)
  --export-format <fmt>    Export format: json, csv, summary (default: json)
  --output, -o <file>      Output file path
  --theme, -t <theme>      Report theme: light, dark (default: light)
  --db <path>              Database path (default: ./scans.db)
  --host, -h <host>        Filter by host
  --honeypots              Show only honeypot scans

Examples:
  # List latest 10 scans
  node dist/cli-report.js --latest 10

  # View specific scan
  node dist/cli-report.js --scan-id 5

  # Show statistics
  node dist/cli-report.js --stats

  # Generate HTML report
  node dist/cli-report.js --generate --format html --output report.html

  # Generate dark theme report
  node dist/cli-report.js --generate --format html --theme dark --output report-dark.html

  # Export to CSV
  node dist/cli-report.js --export --export-format csv --output scans.csv

  # List honeypot scans
  node dist/cli-report.js --latest 50 --honeypots
`);
}

function formatTimestamp(date: Date): string {
  return date.toLocaleString();
}

function formatConfidence(confidence: number): string {
  const color = confidence >= 80 ? '\x1b[31m' : confidence >= 60 ? '\x1b[33m' : '\x1b[32m';
  const reset = '\x1b[0m';
  return `${color}${confidence.toFixed(1)}%${reset}`;
}

async function main() {
  const args = parseArgs();

  if (args.command === 'help') {
    printHelp();
    return;
  }

  // Initialize database
  const db = new ScanDatabase(args.dbPath!);

  console.log('═══════════════════════════════════════════════════════');
  console.log('  Clawdbot Scanner - Report Viewer');
  console.log('═══════════════════════════════════════════════════════');
  console.log(`Database: ${db.getPath()}`);
  console.log('═══════════════════════════════════════════════════════\n');

  try {
    switch (args.command) {
      case 'list':
        await handleList(db, args);
        break;

      case 'view':
        await handleView(db, args);
        break;

      case 'stats':
        await handleStats(db, args);
        break;

      case 'generate':
        await handleGenerate(db, args);
        break;

      case 'export':
        await handleExport(db, args);
        break;
    }
  } catch (error) {
    console.error(`\n❌ Error: ${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  } finally {
    db.close();
  }
}

async function handleList(db: ScanDatabase, args: CLIArgs): Promise<void> {
  let scans;

  if (args.honeypots) {
    console.log('🍯 Honeypot Scans:\n');
    scans = db.getHoneypotScans();
  } else if (args.host) {
    console.log(`📍 Scans for ${args.host}:\n`);
    scans = db.getScansByHost(args.host);
  } else {
    console.log(`📋 Latest ${args.latest} Scans:\n`);
    scans = db.getScans(args.latest!);
  }

  if (scans.length === 0) {
    console.log('  No scans found.\n');
    return;
  }

  console.log('─────────────────────────────────────────────────────────────────────────────');
  console.log('ID    Host                Port    Date                 Honeypot  Confidence');
  console.log('─────────────────────────────────────────────────────────────────────────────');

  scans.forEach(scan => {
    const id = String(scan.id).padEnd(5);
    const host = scan.host.padEnd(19);
    const port = String(scan.port).padEnd(7);
    const date = formatTimestamp(scan.timestamp).padEnd(20);
    const honeypot = scan.isHoneypot ? '✓' : '✗';
    const confidence = formatConfidence(scan.confidence);

    console.log(`${id} ${host} ${port} ${date} ${honeypot}        ${confidence}`);
  });

  console.log('─────────────────────────────────────────────────────────────────────────────');
  console.log(`Total: ${scans.length} scan(s)\n`);
}

async function handleView(db: ScanDatabase, args: CLIArgs): Promise<void> {
  if (!args.scanId) {
    throw new Error('Scan ID is required. Use --scan-id <id>');
  }

  const scan = db.getScan(args.scanId);
  if (!scan) {
    throw new Error(`Scan with ID ${args.scanId} not found`);
  }

  const fingerprint = JSON.parse(scan.fingerprintJson);
  const comparison = JSON.parse(scan.comparisonJson);

  console.log(`📄 Scan Details - ID: ${scan.id}\n`);
  console.log('─────────────────────────────────────────────────────');
  console.log(`Host:         ${scan.host}`);
  console.log(`Port:         ${scan.port}`);
  console.log(`Timestamp:    ${formatTimestamp(scan.timestamp)}`);
  console.log(`Honeypot:     ${scan.isHoneypot ? 'Yes ✓' : 'No ✗'}`);
  console.log(`Confidence:   ${formatConfidence(scan.confidence)}`);
  console.log(`Duration:     ${scan.scanDurationMs}ms`);
  console.log('─────────────────────────────────────────────────────\n');

  // Method results
  const methodResults = fingerprint.methodResults || {};
  const implemented = Object.values(methodResults).filter((r: any) => r.success).length;
  const total = Object.keys(methodResults).length;

  console.log(`🔍 Method Results (${implemented}/${total} implemented):\n`);

  Object.entries(methodResults).forEach(([method, result]: [string, any]) => {
    const status = result.success ? '✓' : '✗';
    const statusColor = result.success ? '\x1b[32m' : '\x1b[31m';
    const reset = '\x1b[0m';
    const error = result.error ? ` - ${result.error}` : '';
    
    console.log(`  ${statusColor}${status}${reset} ${method.padEnd(25)} ${result.duration_ms || 0}ms${error}`);
  });

  console.log('');
}

async function handleStats(db: ScanDatabase, args: CLIArgs): Promise<void> {
  const stats = db.getStats();

  console.log('📊 Database Statistics\n');
  console.log('─────────────────────────────────────────────────────');
  console.log(`Total Scans:        ${stats.totalScans}`);
  console.log(`Honeypots Detected: ${stats.honeypotCount} (${((stats.honeypotCount / stats.totalScans) * 100).toFixed(1)}%)`);
  console.log(`Unique Hosts:       ${stats.uniqueHosts}`);
  console.log(`Avg Confidence:     ${stats.avgConfidence.toFixed(1)}%`);
  console.log(`Latest Scan:        ${stats.latestScanDate || 'N/A'}`);
  console.log(`Total Scan Time:    ${stats.totalScanDurationMs}ms (${(stats.totalScanDurationMs / 1000).toFixed(1)}s)`);
  console.log('─────────────────────────────────────────────────────\n');

  // Confidence distribution
  const ranges = [
    { min: 0, max: 20, label: '0-20% (Normal)' },
    { min: 21, max: 40, label: '21-40%' },
    { min: 41, max: 60, label: '41-60%' },
    { min: 61, max: 80, label: '61-80%' },
    { min: 81, max: 100, label: '81-100% (Honeypot)' }
  ];

  console.log('📈 Confidence Distribution\n');
  ranges.forEach(range => {
    const scans = db.getScansByConfidence(range.min, range.max);
    const bar = '█'.repeat(Math.floor((scans.length / stats.totalScans) * 30));
    console.log(`  ${range.label.padEnd(20)} ${scans.length.toString().padStart(4)} ${bar}`);
  });
  console.log('');
}

async function handleGenerate(db: ScanDatabase, args: CLIArgs): Promise<void> {
  if (!args.output) {
    throw new Error('Output file is required. Use --output <file>');
  }

  const scans = args.host ? db.getScansByHost(args.host) : db.getScans(999999);
  const stats = db.getStats();

  console.log(`📝 Generating ${args.format} report...\n`);

  const reporter = new Reporter();
  reporter.generateReport(scans, stats, {
    format: args.format!,
    outputPath: args.output,
    includeCharts: true,
    theme: args.theme!,
    title: 'Clawdbot Scanner Report'
  });

  const absolutePath = path.resolve(args.output);
  console.log(`✓ Report generated: ${absolutePath}`);
  console.log(`  Format: ${args.format}`);
  console.log(`  Theme: ${args.theme}`);
  console.log(`  Scans included: ${scans.length}\n`);
}

async function handleExport(db: ScanDatabase, args: CLIArgs): Promise<void> {
  if (!args.output) {
    throw new Error('Output file is required. Use --output <file>');
  }

  const scans = args.host ? db.getScansByHost(args.host) : db.getScans(999999);
  const exporter = new Exporter();

  console.log(`📦 Exporting data to ${args.exportFormat}...\n`);

  switch (args.exportFormat) {
    case 'json':
      exporter.exportToJSON(scans, args.output);
      break;

    case 'csv':
      exporter.exportToCSV(scans, args.output);
      break;

    case 'summary':
      exporter.exportSummary(scans, args.output);
      break;

    default:
      throw new Error(`Unsupported export format: ${args.exportFormat}`);
  }

  const absolutePath = path.resolve(args.output);
  console.log(`✓ Data exported: ${absolutePath}`);
  console.log(`  Format: ${args.exportFormat}`);
  console.log(`  Records: ${scans.length}\n`);
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
