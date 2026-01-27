/**
 * Example: Using the Analysis Module Programmatically
 * 
 * This example demonstrates how to use the fingerprinting and
 * honeypot detection system in your own code.
 */

import * as fs from 'fs';
import {
  Fingerprinter,
  HoneypotComparator,
  KNOWN_HONEYPOT_FINGERPRINT,
  EXPECTED_LEGITIMATE_FINGERPRINT,
  ScanResult,
  Fingerprint,
  ComparisonResult,
} from '../src/analysis';

/**
 * Example 1: Basic fingerprint generation
 */
async function example1_BasicFingerprinting() {
  console.log('=== Example 1: Basic Fingerprinting ===\n');

  // Load scan results
  const scanResultData = fs.readFileSync('results.json', 'utf-8');
  const scanResult: ScanResult = JSON.parse(scanResultData);

  // Generate fingerprint
  const fingerprinter = new Fingerprinter();
  const fingerprint = await fingerprinter.generateFingerprint(scanResult);

  console.log('Fingerprint generated for:', fingerprint.host);
  console.log('Method coverage:', 
    `${fingerprint.features.methods.length}/${fingerprint.features.methods.length + fingerprint.features.methodsFailed.length}`
  );
  console.log('Events observed:', fingerprint.features.events.join(', '));
  console.log('Average response time:', fingerprint.timing.avgResponseTime, 'ms');
  console.log('\n');
}

/**
 * Example 2: Honeypot detection
 */
async function example2_HoneypotDetection() {
  console.log('=== Example 2: Honeypot Detection ===\n');

  // Load scan results
  const scanResultData = fs.readFileSync('results.json', 'utf-8');
  const scanResult: ScanResult = JSON.parse(scanResultData);

  // Generate fingerprint
  const fingerprinter = new Fingerprinter();
  const fingerprint = await fingerprinter.generateFingerprint(scanResult);

  // Compare against known honeypot
  const comparator = new HoneypotComparator(KNOWN_HONEYPOT_FINGERPRINT);
  const result = comparator.compare(fingerprint);

  // Evaluate results
  if (result.isLikelyHoneypot) {
    console.log(`⚠️  WARNING: ${result.targetHost} is likely a HONEYPOT`);
    console.log(`Confidence: ${result.confidence.toFixed(1)}%`);
    console.log(`Match Score: ${result.matchScore.toFixed(1)}%`);
    console.log('\nSuspicious features:');
    result.evidence.suspiciousFeatures.forEach(feature => {
      console.log(`  - ${feature}`);
    });
  } else {
    console.log(`✅ ${result.targetHost} appears to be legitimate`);
    console.log(`Confidence: ${(100 - result.confidence).toFixed(1)}%`);
  }
  console.log('\n');
}

/**
 * Example 3: Custom honeypot comparison
 */
async function example3_CustomComparison() {
  console.log('=== Example 3: Custom Honeypot Comparison ===\n');

  // Create a custom honeypot fingerprint to compare against
  const customHoneypot: Fingerprint = {
    host: 'custom-honeypot.example.com',
    timestamp: new Date(),
    protocol: {
      version: 3,
      frameTypes: ['req', 'res', 'event'],
    },
    features: {
      methods: [],
      methodsFailed: ['health', 'status'],
      events: ['connect.challenge'],
      tickInterval: null,
    },
    responses: {
      handshake: { success: true },
      health: null,
      models: null,
    },
    errorBehavior: {
      code400: 'Access denied',
      code401: 'Unauthorized',
      code404: 'Not found',
      code503: 'Unavailable',
    },
    timing: {
      avgResponseTime: 100,
      minResponseTime: 99,
      maxResponseTime: 101,
      stdDeviation: 0.5,
      handshakeTime: 1000,
      connectionTime: 500,
    },
    dataPatterns: {
      sessionCount: 0,
      modelIds: [],
      channelTypes: [],
      nodePlatforms: [],
      uniqueTokens: [],
    },
    stateVersioning: {
      present: false,
      presenceVersion: null,
      healthVersion: null,
    },
  };

  // Load and fingerprint target
  const scanResultData = fs.readFileSync('results.json', 'utf-8');
  const scanResult: ScanResult = JSON.parse(scanResultData);
  const fingerprinter = new Fingerprinter();
  const targetFingerprint = await fingerprinter.generateFingerprint(scanResult);

  // Compare against custom honeypot
  const comparator = new HoneypotComparator(customHoneypot);
  const result = comparator.compare(targetFingerprint);

  console.log('Comparing against custom honeypot fingerprint...');
  console.log(`Match Score: ${result.matchScore.toFixed(1)}%`);
  console.log(`Confidence: ${result.confidence.toFixed(1)}%`);
  console.log('\n');
}

/**
 * Example 4: Batch analysis
 */
async function example4_BatchAnalysis() {
  console.log('=== Example 4: Batch Analysis ===\n');

  // In a real scenario, you'd have multiple scan results
  const scanFiles = ['results.json'];
  
  const fingerprinter = new Fingerprinter();
  const comparator = new HoneypotComparator(KNOWN_HONEYPOT_FINGERPRINT);

  const results: ComparisonResult[] = [];

  for (const file of scanFiles) {
    const scanResultData = fs.readFileSync(file, 'utf-8');
    const scanResult: ScanResult = JSON.parse(scanResultData);
    const fingerprint = await fingerprinter.generateFingerprint(scanResult);
    const comparison = comparator.compare(fingerprint);
    results.push(comparison);
  }

  // Summarize results
  const honeypots = results.filter(r => r.isLikelyHoneypot);
  const legitimate = results.filter(r => !r.isLikelyHoneypot);

  console.log(`Analyzed ${results.length} target(s):`);
  console.log(`  - Likely honeypots: ${honeypots.length}`);
  console.log(`  - Likely legitimate: ${legitimate.length}`);

  if (honeypots.length > 0) {
    console.log('\nHoneypots detected:');
    honeypots.forEach(h => {
      console.log(`  - ${h.targetHost} (${h.confidence.toFixed(1)}% confidence)`);
    });
  }
  console.log('\n');
}

/**
 * Example 5: Detailed evidence analysis
 */
async function example5_EvidenceAnalysis() {
  console.log('=== Example 5: Detailed Evidence Analysis ===\n');

  // Load and analyze
  const scanResultData = fs.readFileSync('results.json', 'utf-8');
  const scanResult: ScanResult = JSON.parse(scanResultData);
  const fingerprinter = new Fingerprinter();
  const fingerprint = await fingerprinter.generateFingerprint(scanResult);
  const comparator = new HoneypotComparator(KNOWN_HONEYPOT_FINGERPRINT);
  const result = comparator.compare(fingerprint);

  // Detailed evidence breakdown
  console.log('Evidence Analysis:');
  console.log('-'.repeat(60));
  console.log(`Method Coverage: ${result.evidence.methodCoverage.toFixed(1)}%`);
  console.log(`  (${fingerprint.features.methods.length} working, ${fingerprint.features.methodsFailed.length} failed)`);
  
  console.log(`\nData Realism: ${result.evidence.dataRealism.toFixed(0)}/100`);
  console.log(`  Sessions: ${fingerprint.dataPatterns.sessionCount}`);
  console.log(`  Models: ${fingerprint.dataPatterns.modelIds.length}`);
  console.log(`  Unique Tokens: ${fingerprint.dataPatterns.uniqueTokens.length}`);

  console.log(`\nTiming Anomaly: ${result.evidence.timingAnomaly ? 'YES' : 'NO'}`);
  console.log(`  Avg Response: ${fingerprint.timing.avgResponseTime}ms`);
  console.log(`  Std Deviation: ${fingerprint.timing.stdDeviation}ms`);
  console.log(`  Range: ${fingerprint.timing.minResponseTime}-${fingerprint.timing.maxResponseTime}ms`);

  if (result.evidence.errorPatterns.length > 0) {
    console.log(`\nError Patterns (${result.evidence.errorPatterns.length} matches):`);
    result.evidence.errorPatterns.forEach(pattern => {
      console.log(`  - ${pattern}`);
    });
  }

  console.log('\n');
}

/**
 * Example 6: Export analysis report
 */
async function example6_ExportReport() {
  console.log('=== Example 6: Export Analysis Report ===\n');

  // Load and analyze
  const scanResultData = fs.readFileSync('results.json', 'utf-8');
  const scanResult: ScanResult = JSON.parse(scanResultData);
  const fingerprinter = new Fingerprinter();
  const fingerprint = await fingerprinter.generateFingerprint(scanResult);
  const comparator = new HoneypotComparator(KNOWN_HONEYPOT_FINGERPRINT);
  const result = comparator.compare(fingerprint);

  // Create comprehensive report
  const report = {
    metadata: {
      analyzedAt: new Date().toISOString(),
      targetHost: result.targetHost,
      scanTimestamp: scanResult.timestamp,
    },
    verdict: {
      isHoneypot: result.isLikelyHoneypot,
      confidence: result.confidence,
      matchScore: result.matchScore,
    },
    fingerprint,
    comparison: result,
  };

  // Save to file
  const outputPath = 'detailed-analysis-report.json';
  fs.writeFileSync(outputPath, JSON.stringify(report, null, 2));
  console.log(`Report saved to: ${outputPath}`);
  console.log(`File size: ${(fs.statSync(outputPath).size / 1024).toFixed(1)} KB`);
  console.log('\n');
}

/**
 * Run all examples
 */
async function runAllExamples() {
  console.log('\n' + '='.repeat(70));
  console.log('Clawdbot Scanner - Analysis Module Examples');
  console.log('='.repeat(70) + '\n');

  try {
    await example1_BasicFingerprinting();
    await example2_HoneypotDetection();
    await example3_CustomComparison();
    await example4_BatchAnalysis();
    await example5_EvidenceAnalysis();
    await example6_ExportReport();

    console.log('='.repeat(70));
    console.log('All examples completed successfully!');
    console.log('='.repeat(70) + '\n');
  } catch (error) {
    console.error('Error running examples:', error);
    throw error;
  }
}

// Run if executed directly
if (require.main === module) {
  runAllExamples().catch(console.error);
}

export {
  example1_BasicFingerprinting,
  example2_HoneypotDetection,
  example3_CustomComparison,
  example4_BatchAnalysis,
  example5_EvidenceAnalysis,
  example6_ExportReport,
};
