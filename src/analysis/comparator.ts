/**
 * Honeypot Comparator - compares target fingerprints against known honeypot patterns
 */

import { Fingerprint } from './fingerprint';

export interface ComparisonResult {
  targetHost: string;
  isLikelyHoneypot: boolean;
  confidence: number; // 0-100
  matchScore: number; // How closely it matches our honeypot (0-100)
  differences: string[];
  similarities: string[];
  recommendations: string[];
  evidence: {
    methodCoverage: number; // % of methods implemented
    errorPatterns: string[]; // Error message patterns
    timingAnomaly: boolean; // Response times suspicious?
    dataRealism: number; // 0-100 how realistic the data is
    suspiciousFeatures: string[]; // List of suspicious characteristics
  };
}

export class HoneypotComparator {
  private knownHoneypotFingerprint: Fingerprint;

  constructor(honeypotFingerprint: Fingerprint) {
    this.knownHoneypotFingerprint = honeypotFingerprint;
  }

  /**
   * Compare target fingerprint against known honeypot
   */
  compare(targetFingerprint: Fingerprint): ComparisonResult {
    const methodCoverage = this.compareMethodCoverage(targetFingerprint);
    const errorComparison = this.compareErrorMessages(targetFingerprint);
    const timingAnomaly = this.compareTiming(targetFingerprint);
    const dataRealism = this.compareDataPatterns(targetFingerprint);
    const protocolMatch = this.compareProtocol(targetFingerprint);
    const featureMatch = this.compareFeatures(targetFingerprint);

    const suspiciousFeatures = this.identifySuspiciousFeatures(
      targetFingerprint,
      methodCoverage,
      errorComparison,
      timingAnomaly,
      dataRealism
    );

    const similarities: string[] = [];
    const differences: string[] = [];

    // Analyze similarities
    if (errorComparison.matches.length > 0) {
      similarities.push(`Identical error messages: ${errorComparison.matches.join(', ')}`);
    }
    if (protocolMatch > 90) {
      similarities.push('Protocol version and frame types match exactly');
    }
    if (Math.abs(featureMatch.tickInterval) < 1000) {
      similarities.push(
        `Tick interval matches: ${targetFingerprint.features.tickInterval}ms vs ${this.knownHoneypotFingerprint.features.tickInterval}ms`
      );
    }

    // Analyze differences
    if (errorComparison.differs.length > 0) {
      differences.push(`Different error messages: ${errorComparison.differs.join(', ')}`);
    }
    if (methodCoverage > 50) {
      differences.push(`Higher method coverage: ${methodCoverage.toFixed(1)}% vs honeypot's ${this.getHoneypotMethodCoverage().toFixed(1)}%`);
    }
    if (!timingAnomaly && this.knownHoneypotFingerprint.timing.stdDeviation < 2) {
      differences.push('Response times show natural variation (honeypot is suspiciously consistent)');
    }

    // Calculate match score (how closely it matches the honeypot)
    const matchScore = this.calculateMatchScore(
      protocolMatch,
      errorComparison.matchPercentage,
      featureMatch.similarity,
      timingAnomaly ? 100 : 0
    );

    // Calculate confidence (how confident we are it's a honeypot)
    const confidence = this.calculateConfidence({
      methodCoverage,
      errorMatchScore: errorComparison.matchPercentage,
      timingAnomaly,
      dataRealism,
      suspiciousFeatures,
      matchScore,
    });

    const isLikelyHoneypot = confidence >= 60;

    const recommendations = this.generateRecommendations(
      isLikelyHoneypot,
      confidence,
      suspiciousFeatures,
      targetFingerprint
    );

    return {
      targetHost: targetFingerprint.host,
      isLikelyHoneypot,
      confidence: Math.round(confidence * 100) / 100,
      matchScore: Math.round(matchScore * 100) / 100,
      differences,
      similarities,
      recommendations,
      evidence: {
        methodCoverage: Math.round(methodCoverage * 100) / 100,
        errorPatterns: errorComparison.matches,
        timingAnomaly,
        dataRealism: Math.round(dataRealism * 100) / 100,
        suspiciousFeatures,
      },
    };
  }

  /**
   * Calculate method coverage percentage
   */
  private compareMethodCoverage(target: Fingerprint): number {
    const totalMethodsTested = target.features.methods.length + target.features.methodsFailed.length;
    if (totalMethodsTested === 0) return 0;

    const successfulMethods = target.features.methods.length;
    return (successfulMethods / totalMethodsTested) * 100;
  }

  /**
   * Get honeypot's method coverage for comparison
   */
  private getHoneypotMethodCoverage(): number {
    const total =
      this.knownHoneypotFingerprint.features.methods.length +
      this.knownHoneypotFingerprint.features.methodsFailed.length;
    if (total === 0) return 0;
    return (this.knownHoneypotFingerprint.features.methods.length / total) * 100;
  }

  /**
   * Compare error messages between target and honeypot
   */
  private compareErrorMessages(target: Fingerprint): {
    matches: string[];
    differs: string[];
    matchPercentage: number;
  } {
    const matches: string[] = [];
    const differs: string[] = [];

    const errorCodes = [400, 401, 404, 503] as const;

    for (const code of errorCodes) {
      const codeKey = `code${code}` as keyof typeof target.errorBehavior;
      const targetError = target.errorBehavior[codeKey];
      const honeypotError = this.knownHoneypotFingerprint.errorBehavior[codeKey];

      if (targetError === 'Unknown' || honeypotError === 'Unknown') {
        continue; // Skip if either doesn't have this error
      }

      if (targetError === honeypotError) {
        matches.push(`${code}: "${targetError}"`);
      } else {
        differs.push(`${code}: target="${targetError}" vs honeypot="${honeypotError}"`);
      }
    }

    const totalCompared = matches.length + differs.length;
    const matchPercentage = totalCompared > 0 ? (matches.length / totalCompared) * 100 : 0;

    return { matches, differs, matchPercentage };
  }

  /**
   * Check if timing patterns are suspicious
   */
  private compareTiming(target: Fingerprint): boolean {
    // Suspiciously low standard deviation suggests automated/fake responses
    const lowStdDev = target.timing.stdDeviation < 2;

    // All response times exactly the same or in narrow range
    const range = target.timing.maxResponseTime - target.timing.minResponseTime;
    const veryNarrowRange = range < 10;

    // Response times suspiciously fast
    const tooFast = target.timing.avgResponseTime < 10;

    // Compare to honeypot patterns
    const matchesHoneypotPattern =
      Math.abs(target.timing.avgResponseTime - this.knownHoneypotFingerprint.timing.avgResponseTime) < 5 &&
      Math.abs(target.timing.stdDeviation - this.knownHoneypotFingerprint.timing.stdDeviation) < 1;

    return lowStdDev || veryNarrowRange || tooFast || matchesHoneypotPattern;
  }

  /**
   * Assess how realistic the data patterns are (0-100, higher = more realistic)
   */
  private compareDataPatterns(target: Fingerprint): number {
    let realismScore = 100;

    // Deduct points for suspicious patterns
    if (target.dataPatterns.sessionCount === 0) {
      realismScore -= 10; // No sessions is slightly suspicious
    }

    if (target.dataPatterns.modelIds.length === 0) {
      realismScore -= 20; // No models is more suspicious
    }

    if (target.dataPatterns.uniqueTokens.length === 0) {
      realismScore -= 15; // No unique tokens is suspicious
    }

    // Check for repetitive/fake data
    const hasGenericNames = target.dataPatterns.modelIds.some(
      (id) => id.includes('test') || id.includes('fake') || id.includes('dummy')
    );
    if (hasGenericNames) {
      realismScore -= 25;
    }

    // Check if data patterns are TOO perfect (identical to honeypot)
    const identicalModels =
      JSON.stringify(target.dataPatterns.modelIds.sort()) ===
      JSON.stringify(this.knownHoneypotFingerprint.dataPatterns.modelIds.sort());
    if (identicalModels && target.dataPatterns.modelIds.length > 0) {
      realismScore -= 30; // Identical model lists are suspicious
    }

    return Math.max(0, realismScore);
  }

  /**
   * Compare protocol version and frame types
   */
  private compareProtocol(target: Fingerprint): number {
    let score = 0;

    if (target.protocol.version === this.knownHoneypotFingerprint.protocol.version) {
      score += 50;
    }

    const targetFrames = new Set(target.protocol.frameTypes);
    const honeypotFrames = new Set(this.knownHoneypotFingerprint.protocol.frameTypes);
    const targetFramesArray = Array.from(targetFrames);
    const intersection = new Set(targetFramesArray.filter((x) => honeypotFrames.has(x)));

    const frameMatchPercentage = (intersection.size / honeypotFrames.size) * 50;
    score += frameMatchPercentage;

    return score;
  }

  /**
   * Compare feature sets (events, tick intervals, etc.)
   */
  private compareFeatures(target: Fingerprint): {
    similarity: number;
    tickInterval: number;
  } {
    let similarity = 0;

    // Compare event types
    const targetEvents = new Set(target.features.events);
    const honeypotEvents = new Set(this.knownHoneypotFingerprint.features.events);
    const targetEventsArray = Array.from(targetEvents);
    const eventIntersection = new Set(targetEventsArray.filter((x) => honeypotEvents.has(x)));
    const eventSimilarity = honeypotEvents.size > 0 ? (eventIntersection.size / honeypotEvents.size) * 100 : 0;
    similarity += eventSimilarity * 0.5;

    // Compare tick intervals
    const targetTick = target.features.tickInterval || 0;
    const honeypotTick = this.knownHoneypotFingerprint.features.tickInterval || 0;
    const tickDiff = Math.abs(targetTick - honeypotTick);
    const tickSimilarity = honeypotTick > 0 ? Math.max(0, 100 - (tickDiff / honeypotTick) * 100) : 0;
    similarity += tickSimilarity * 0.5;

    return {
      similarity,
      tickInterval: tickDiff,
    };
  }

  /**
   * Identify specific suspicious features
   */
  private identifySuspiciousFeatures(
    target: Fingerprint,
    methodCoverage: number,
    errorComparison: { matches: string[]; differs: string[]; matchPercentage: number },
    timingAnomaly: boolean,
    dataRealism: number
  ): string[] {
    const features: string[] = [];

    if (methodCoverage < 10) {
      features.push('Very low method coverage (<10%) - most methods return errors');
    }

    if (errorComparison.matchPercentage > 75) {
      features.push(`Error messages match honeypot pattern (${errorComparison.matchPercentage.toFixed(0)}% identical)`);
    }

    if (timingAnomaly) {
      features.push(
        `Suspicious timing: avg=${target.timing.avgResponseTime}ms, stddev=${target.timing.stdDeviation}ms`
      );
    }

    if (target.timing.stdDeviation < 2) {
      features.push('Response times are suspiciously consistent (low variance)');
    }

    if (dataRealism < 50) {
      features.push(`Low data realism score: ${dataRealism.toFixed(0)}/100`);
    }

    if (target.features.events.length === 1 && target.features.events.includes('connect.challenge')) {
      features.push('Only receives connect.challenge event, no operational events');
    }

    if (target.features.tickInterval === null && this.knownHoneypotFingerprint.features.tickInterval !== null) {
      features.push('No tick events observed (unlike real instances)');
    }

    if (target.dataPatterns.uniqueTokens.length > 0 && target.dataPatterns.sessionCount === 0) {
      features.push('Has tokens but no sessions (data inconsistency)');
    }

    return features;
  }

  /**
   * Calculate match score (0-100): how closely target matches honeypot
   */
  private calculateMatchScore(
    protocolMatch: number,
    errorMatchPercentage: number,
    featureSimilarity: number,
    timingMatch: number
  ): number {
    // Weighted average of different matching factors
    const weights = {
      protocol: 0.2,
      errors: 0.3,
      features: 0.2,
      timing: 0.3,
    };

    const score =
      protocolMatch * weights.protocol +
      errorMatchPercentage * weights.errors +
      featureSimilarity * weights.features +
      timingMatch * weights.timing;

    return Math.min(100, Math.max(0, score));
  }

  /**
   * Calculate confidence that target is a honeypot (0-100)
   */
  private calculateConfidence(evidence: {
    methodCoverage: number;
    errorMatchScore: number;
    timingAnomaly: boolean;
    dataRealism: number;
    suspiciousFeatures: string[];
    matchScore: number;
  }): number {
    let confidence = 0;

    // Low method coverage is suspicious
    if (evidence.methodCoverage < 10) {
      confidence += 25;
    } else if (evidence.methodCoverage < 30) {
      confidence += 15;
    }

    // High error match score with honeypot
    if (evidence.errorMatchScore > 80) {
      confidence += 25;
    } else if (evidence.errorMatchScore > 60) {
      confidence += 15;
    }

    // Timing anomalies
    if (evidence.timingAnomaly) {
      confidence += 20;
    }

    // Low data realism
    if (evidence.dataRealism < 30) {
      confidence += 20;
    } else if (evidence.dataRealism < 60) {
      confidence += 10;
    }

    // Number of suspicious features
    const featureScore = Math.min(20, evidence.suspiciousFeatures.length * 3);
    confidence += featureScore;

    // High match score with known honeypot
    if (evidence.matchScore > 70) {
      confidence += 15;
    }

    return Math.min(100, confidence);
  }

  /**
   * Generate actionable recommendations based on analysis
   */
  private generateRecommendations(
    isLikelyHoneypot: boolean,
    confidence: number,
    suspiciousFeatures: string[],
    target: Fingerprint
  ): string[] {
    const recommendations: string[] = [];

    if (isLikelyHoneypot) {
      recommendations.push(`⚠️  HIGH RISK: Target is likely a honeypot (${confidence.toFixed(0)}% confidence)`);
      recommendations.push('DO NOT send sensitive data or credentials to this endpoint');
      recommendations.push('Monitor for any logging/tracking behavior');

      if (suspiciousFeatures.length > 0) {
        recommendations.push(`Key indicators: ${suspiciousFeatures.slice(0, 3).join('; ')}`);
      }
    } else {
      if (confidence > 40) {
        recommendations.push(
          `⚠️  MODERATE RISK: Some honeypot characteristics detected (${confidence.toFixed(0)}% confidence)`
        );
        recommendations.push('Exercise caution when interacting with this endpoint');
      } else {
        recommendations.push(`✓ Target appears legitimate (${(100 - confidence).toFixed(0)}% confidence)`);
      }
    }

    // Specific recommendations based on findings
    if (target.features.methods.length === 0) {
      recommendations.push('No methods are functional - this may be a decoy or misconfigured instance');
    }

    if (target.features.tickInterval === null) {
      recommendations.push('No heartbeat/tick events - verify the instance is actually operational');
    }

    if (target.dataPatterns.sessionCount > 0 && target.dataPatterns.modelIds.length > 0) {
      recommendations.push(
        'Instance appears to have active sessions and models - may be legitimate if data looks realistic'
      );
    }

    return recommendations;
  }
}
