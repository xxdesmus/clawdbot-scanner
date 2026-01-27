#!/usr/bin/env node

/**
 * CLI tool for analyzing scan results and detecting honeypots
 */

import * as fs from 'fs';
import * as path from 'path';
import { Fingerprinter, HoneypotComparator, KNOWN_HONEYPOT_FINGERPRINT } from './analysis';

interface AnalysisOptions {
  scanResultPath: string;
  outputPath?: string;
  verbose?: boolean;
}

async function analyzeScanResults(options: AnalysisOptions): Promise<void> {
  const { scanResultPath, outputPath, verbose = false } = options;

  // Load scan results
  console.log(`📂 Loading scan results from: ${scanResultPath}`);
  const scanResultData = fs.readFileSync(scanResultPath, 'utf-8');
  const scanResult = JSON.parse(scanResultData);

  // Generate fingerprint
  console.log(`🔍 Generating fingerprint for ${scanResult.target.host}...`);
  const fingerprinter = new Fingerprinter();
  const targetFingerprint = await fingerprinter.generateFingerprint(scanResult);

  if (verbose) {
    console.log('\n📊 Target Fingerprint:');
    console.log(JSON.stringify(targetFingerprint, null, 2));
  }

  // Compare against known honeypot
  console.log(`\n🔬 Comparing against known honeypot fingerprint...`);
  const comparator = new HoneypotComparator(KNOWN_HONEYPOT_FINGERPRINT);
  const comparisonResult = comparator.compare(targetFingerprint);

  // Display results
  console.log('\n' + '='.repeat(80));
  console.log('HONEYPOT DETECTION ANALYSIS');
  console.log('='.repeat(80));
  console.log(`\nTarget Host: ${comparisonResult.targetHost}`);
  console.log(`Analysis Time: ${new Date().toISOString()}`);
  console.log('\n' + '-'.repeat(80));
  console.log('VERDICT');
  console.log('-'.repeat(80));

  if (comparisonResult.isLikelyHoneypot) {
    console.log(`\n⚠️  LIKELY HONEYPOT (Confidence: ${comparisonResult.confidence.toFixed(1)}%)`);
    console.log(`Match Score: ${comparisonResult.matchScore.toFixed(1)}%`);
  } else {
    console.log(`\n✅ LIKELY LEGITIMATE (Confidence: ${(100 - comparisonResult.confidence).toFixed(1)}%)`);
    console.log(`Match Score: ${comparisonResult.matchScore.toFixed(1)}%`);
  }

  // Evidence
  console.log('\n' + '-'.repeat(80));
  console.log('EVIDENCE');
  console.log('-'.repeat(80));
  console.log(`\nMethod Coverage: ${comparisonResult.evidence.methodCoverage.toFixed(1)}%`);
  console.log(`Data Realism: ${comparisonResult.evidence.dataRealism.toFixed(1)}/100`);
  console.log(`Timing Anomaly: ${comparisonResult.evidence.timingAnomaly ? 'YES' : 'NO'}`);

  if (comparisonResult.evidence.errorPatterns.length > 0) {
    console.log(`\nError Patterns Matching Honeypot:`);
    comparisonResult.evidence.errorPatterns.forEach((pattern) => {
      console.log(`  - ${pattern}`);
    });
  }

  if (comparisonResult.evidence.suspiciousFeatures.length > 0) {
    console.log(`\nSuspicious Features Detected:`);
    comparisonResult.evidence.suspiciousFeatures.forEach((feature) => {
      console.log(`  - ${feature}`);
    });
  }

  // Similarities
  if (comparisonResult.similarities.length > 0) {
    console.log('\n' + '-'.repeat(80));
    console.log('SIMILARITIES WITH KNOWN HONEYPOT');
    console.log('-'.repeat(80));
    comparisonResult.similarities.forEach((sim) => {
      console.log(`  ✓ ${sim}`);
    });
  }

  // Differences
  if (comparisonResult.differences.length > 0) {
    console.log('\n' + '-'.repeat(80));
    console.log('DIFFERENCES FROM KNOWN HONEYPOT');
    console.log('-'.repeat(80));
    comparisonResult.differences.forEach((diff) => {
      console.log(`  ⚡ ${diff}`);
    });
  }

  // Recommendations
  console.log('\n' + '-'.repeat(80));
  console.log('RECOMMENDATIONS');
  console.log('-'.repeat(80));
  comparisonResult.recommendations.forEach((rec) => {
    console.log(`\n${rec}`);
  });

  // Fingerprint details
  if (verbose) {
    console.log('\n' + '-'.repeat(80));
    console.log('DETAILED FINGERPRINT');
    console.log('-'.repeat(80));
    console.log(`\nProtocol: v${targetFingerprint.protocol.version}`);
    console.log(`Frame Types: ${targetFingerprint.protocol.frameTypes.join(', ')}`);
    console.log(`\nEvents Observed: ${targetFingerprint.features.events.join(', ')}`);
    console.log(`Tick Interval: ${targetFingerprint.features.tickInterval || 'N/A'}ms`);
    console.log(
      `\nMethods Working: ${targetFingerprint.features.methods.length}/${targetFingerprint.features.methods.length + targetFingerprint.features.methodsFailed.length}`
    );
    console.log(
      `\nTiming: avg=${targetFingerprint.timing.avgResponseTime}ms, min=${targetFingerprint.timing.minResponseTime}ms, max=${targetFingerprint.timing.maxResponseTime}ms, stddev=${targetFingerprint.timing.stdDeviation}ms`
    );

    if (targetFingerprint.dataPatterns.modelIds.length > 0) {
      console.log(`\nModel IDs: ${targetFingerprint.dataPatterns.modelIds.join(', ')}`);
    }
    if (targetFingerprint.dataPatterns.sessionCount > 0) {
      console.log(`Sessions: ${targetFingerprint.dataPatterns.sessionCount}`);
    }
  }

  console.log('\n' + '='.repeat(80));

  // Save output if requested
  if (outputPath) {
    const output = {
      scanResult,
      fingerprint: targetFingerprint,
      comparison: comparisonResult,
      analyzedAt: new Date().toISOString(),
    };

    fs.writeFileSync(outputPath, JSON.stringify(output, null, 2));
    console.log(`\n💾 Full analysis saved to: ${outputPath}`);
  }
}

// CLI entry point
async function main() {
  const args = process.argv.slice(2);

  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    console.log(`
Usage: npm run analyze -- [options] <scan-result-file>

Options:
  -o, --output <file>    Save detailed analysis to JSON file
  -v, --verbose          Show detailed fingerprint information
  -h, --help             Show this help message

Examples:
  npm run analyze -- results.json
  npm run analyze -- -v results.json
  npm run analyze -- -o analysis.json results.json
  npm run analyze -- -v -o analysis.json results.json
`);
    process.exit(0);
  }

  let scanResultPath = '';
  let outputPath: string | undefined;
  let verbose = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];

    if (arg === '-o' || arg === '--output') {
      outputPath = args[++i];
    } else if (arg === '-v' || arg === '--verbose') {
      verbose = true;
    } else if (!arg.startsWith('-')) {
      scanResultPath = arg;
    }
  }

  if (!scanResultPath) {
    console.error('❌ Error: No scan result file specified');
    console.error('Run with --help for usage information');
    process.exit(1);
  }

  if (!fs.existsSync(scanResultPath)) {
    console.error(`❌ Error: File not found: ${scanResultPath}`);
    process.exit(1);
  }

  try {
    await analyzeScanResults({ scanResultPath, outputPath, verbose });
  } catch (error) {
    console.error(`\n❌ Analysis failed: ${error instanceof Error ? error.message : String(error)}`);
    if (verbose && error instanceof Error) {
      console.error(error.stack);
    }
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

export { analyzeScanResults };
