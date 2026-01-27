# Clawdbot Gateway Analysis Module

## Overview

The Analysis module provides fingerprinting and honeypot detection capabilities for Clawdbot Gateway instances. It extracts identifying features from scan results and compares them against known honeypot patterns to assess the likelihood that a target is a decoy/monitoring system.

## Features

### 1. **Fingerprinting**
Extracts comprehensive identifying features from scan results:

- **Protocol Information**: Version, frame types
- **Method Coverage**: Which methods succeed vs fail
- **Event Patterns**: Types of events received, tick intervals
- **Error Signatures**: Error messages by error code
- **Timing Analysis**: Response time statistics (avg, min, max, std deviation)
- **Data Patterns**: Model IDs, session counts, channel types, unique tokens
- **State Versioning**: Detection of state version fields

### 2. **Honeypot Detection**
Compares target fingerprints against known honeypot patterns:

- **Method Coverage Analysis**: Low coverage indicates limited functionality
- **Error Message Matching**: Identical error patterns are suspicious
- **Timing Anomalies**: Suspiciously consistent response times
- **Data Realism Assessment**: Evaluates how realistic the data appears
- **Confidence Scoring**: 0-100 score indicating honeypot likelihood
- **Match Scoring**: How closely target matches known honeypot

### 3. **Evidence Collection**
Tracks specific suspicious indicators:

- Very low method coverage (<10%)
- Error messages matching known honeypot patterns
- Response times with low variance (robotic behavior)
- No tick/heartbeat events
- Data inconsistencies (e.g., tokens but no sessions)
- Identical data patterns across multiple scans

## Architecture

```
src/analysis/
├── fingerprint.ts        # Fingerprint extraction logic
├── comparator.ts         # Honeypot comparison engine
├── known-fingerprints.ts # Database of known honeypot signatures
├── index.ts              # Module exports
└── __tests__/
    ├── fingerprint.test.ts
    └── comparator.test.ts
```

## Usage

### Command Line Interface

Analyze scan results from the command line:

```bash
# Basic analysis
npm run analyze -- results.json

# Verbose mode (shows detailed fingerprint)
npm run analyze -- -v results.json

# Save detailed analysis to JSON
npm run analyze -- -o analysis-report.json results.json

# Both verbose and save
npm run analyze -- -v -o analysis-report.json results.json
```

### Programmatic Usage

```typescript
import { Fingerprinter, HoneypotComparator, KNOWN_HONEYPOT_FINGERPRINT } from './analysis';

// Generate fingerprint
const fingerprinter = new Fingerprinter();
const fingerprint = await fingerprinter.generateFingerprint(scanResult);

// Compare against known honeypot
const comparator = new HoneypotComparator(KNOWN_HONEYPOT_FINGERPRINT);
const result = comparator.compare(fingerprint);

// Check verdict
if (result.isLikelyHoneypot) {
  console.log(`⚠️ Honeypot detected (${result.confidence}% confidence)`);
  console.log(`Recommendations: ${result.recommendations}`);
}
```

## Detection Criteria

A target is flagged as a likely honeypot if:

### High Confidence Indicators (Strong Evidence)
- **0% method coverage** - No methods work (+25 confidence)
- **>80% error message match** - Errors identical to honeypot (+25 confidence)
- **Timing anomaly** - Suspiciously consistent response times (+20 confidence)
- **Data realism <30** - Unrealistic or fake data (+20 confidence)
- **Multiple suspicious features** - +3 confidence per feature (max +20)

### Moderate Confidence Indicators
- **<30% method coverage** - Most methods fail (+15 confidence)
- **60-80% error match** - Many errors match honeypot (+15 confidence)
- **Data realism 30-60** - Somewhat unrealistic data (+10 confidence)

### Suspicious Features
- Very low method coverage (<10%)
- Error messages match honeypot pattern (>75%)
- Response time std deviation <2ms
- Only receives connect.challenge event
- No tick events observed
- Data inconsistencies (tokens but no sessions)

### Confidence Threshold
- **≥60% confidence** = Likely honeypot
- **40-59% confidence** = Moderate risk
- **<40% confidence** = Likely legitimate

## Known Honeypot Fingerprint

The current known honeypot (178.62.226.116) has this signature:

```json
{
  "host": "178.62.226.116",
  "features": {
    "methods": [],
    "methodsFailed": 32,
    "events": ["connect.challenge"],
    "tickInterval": null
  },
  "errorBehavior": {
    "code400": "Invalid frame type"
  },
  "timing": {
    "avgResponseTime": 152.35,
    "stdDeviation": 2.38
  },
  "dataPatterns": {
    "sessionCount": 0,
    "modelIds": [],
    "uniqueTokens": ["<nonce>"]
  }
}
```

### Key Characteristics
- **0% method coverage** - All 32 methods tested return errors
- **Single error message** - "Invalid frame type (code: 400)" for everything
- **No operational events** - Only connect.challenge, no tick/presence/health
- **Low timing variance** - Std dev of 2.38ms is suspiciously consistent
- **No data** - No sessions, models, or channels

## Analysis Report Format

The analysis report includes:

```json
{
  "scanResult": { /* Original scan results */ },
  "fingerprint": { /* Extracted fingerprint */ },
  "comparison": {
    "targetHost": "string",
    "isLikelyHoneypot": boolean,
    "confidence": number,
    "matchScore": number,
    "evidence": {
      "methodCoverage": number,
      "errorPatterns": string[],
      "timingAnomaly": boolean,
      "dataRealism": number,
      "suspiciousFeatures": string[]
    },
    "similarities": string[],
    "differences": string[],
    "recommendations": string[]
  },
  "analyzedAt": "ISO-8601 timestamp"
}
```

## Test Coverage

The module includes comprehensive unit tests:

```bash
npm test -- src/analysis/__tests__

Test Suites: 2 passed
Tests:       35 passed
```

### Test Coverage Includes:
- Fingerprint generation from scan results
- Method list extraction
- Timing statistics calculation
- Error behavior parsing
- Data pattern extraction
- State versioning detection
- Honeypot comparison logic
- Confidence score calculation
- Evidence collection
- Recommendation generation

## Real-World Analysis Results

### Honeypot Detection (178.62.226.116)

**Verdict**: ⚠️ LIKELY HONEYPOT (100% confidence)

**Evidence**:
- Method Coverage: 0.0% (0/32 methods working)
- Data Realism: 70/100
- Timing Anomaly: YES
- Error Pattern Match: 100%

**Suspicious Features**:
- Very low method coverage (<10%) - most methods return errors
- Error messages match honeypot pattern (100% identical)
- Suspicious timing: avg=152.47ms, stddev=2.37ms
- Only receives connect.challenge event, no operational events
- Has tokens but no sessions (data inconsistency)

**Recommendations**:
- ⚠️ HIGH RISK: Target is likely a honeypot
- DO NOT send sensitive data or credentials
- Monitor for any logging/tracking behavior
- No methods are functional - this may be a decoy
- No heartbeat/tick events - verify instance is operational

## Future Enhancements

Potential improvements to the analysis system:

1. **Multiple Honeypot Signatures** - Expand database of known honeypots
2. **Machine Learning** - Train model on legitimate vs honeypot patterns
3. **Temporal Analysis** - Track changes in fingerprints over time
4. **Network Behavior** - Analyze connection patterns and data flows
5. **Passive Fingerprinting** - Detect without active probing
6. **False Positive Reduction** - Improve accuracy for edge cases
7. **Threat Intelligence** - Integrate with external threat databases

## Contributing

When adding new detection techniques:

1. Update `Fingerprint` interface if adding new extracted features
2. Add detection logic to `HoneypotComparator.compare()`
3. Update confidence calculation weights
4. Add test cases for new detection methods
5. Document new indicators in this README

## Security Considerations

⚠️ **Important Security Notes**:

- This tool is for **defensive research only**
- Do not use to attack or probe systems without authorization
- Honeypot detection helps avoid surveillance/entrapment
- Always verify findings before making security decisions
- False positives are possible - use multiple data points
- Keep known fingerprints database updated

## License

MIT License - See LICENSE file for details
