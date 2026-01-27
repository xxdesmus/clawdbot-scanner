import { Target } from './types';

const HONEYPOT_IPS = ['178.62.226.116'];

export class TargetList {
  private targets: Map<string, Target>;

  constructor() {
    this.targets = new Map();
  }

  addTarget(target: Target): void {
    // Filter honeypot IPs
    if (HONEYPOT_IPS.includes(target.ip)) {
      return;
    }

    // Deduplicate by IP
    if (!this.targets.has(target.ip)) {
      this.targets.set(target.ip, target);
    }
  }

  getTargets(): Target[] {
    return Array.from(this.targets.values());
  }

  getCount(): number {
    return this.targets.size;
  }

  exportToJSON(): string {
    return JSON.stringify(this.getTargets(), null, 2);
  }
}
