import { MDNSService } from './types';
import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export class MDNSDiscovery {
  private serviceName: string;

  constructor(serviceName: string = '_clawdbot-gw._tcp.local') {
    this.serviceName = serviceName;
  }

  parseDnsSdOutput(output: string): string[] {
    const services: string[] = [];
    const lines = output.split('\n');

    for (const line of lines) {
      // Parse lines like: "14:23:45.234  Add        2   4 local.               _clawdbot-gw._tcp.   Test Gateway"
      const match = line.match(/Add\s+\d+\s+\d+\s+\S+\s+\S+\s+(.+)$/);
      if (match) {
        services.push(match[1].trim());
      }
    }

    return services;
  }

  parseServiceDetails(output: string): Partial<MDNSService> {
    const details: Partial<MDNSService> = {
      txtRecords: {}
    };

    // Parse hostname and port from lines like:
    // "Test\ Gateway._clawdbot-gw._tcp.local. can be reached at gateway.local.:18789"
    const hostMatch = output.match(/can be reached at ([^:]+):(\d+)/);
    if (hostMatch) {
      details.hostname = hostMatch[1];
      details.port = parseInt(hostMatch[2], 10);
    }

    // Parse TXT records - they appear as key=value pairs
    const txtMatch = output.match(/can be reached at[^\n]+\n\s*(.+)/);
    if (txtMatch) {
      const txtLine = txtMatch[1].trim();
      const pairs = txtLine.split(/\s+/);
      
      for (const pair of pairs) {
        const [key, value] = pair.split('=');
        if (key && value) {
          details.txtRecords![key] = value;
        }
      }
    }

    return details;
  }

  async browse(timeout: number = 5): Promise<string[]> {
    try {
      // Run dns-sd browse command with timeout
      const { stdout } = await execAsync(
        `timeout ${timeout} dns-sd -B ${this.serviceName}`,
        { timeout: (timeout + 1) * 1000 }
      );
      
      return this.parseDnsSdOutput(stdout);
    } catch (error: any) {
      // Timeout is expected - parse what we got
      if (error.stdout) {
        return this.parseDnsSdOutput(error.stdout);
      }
      return [];
    }
  }

  async resolve(serviceName: string, timeout: number = 5): Promise<Partial<MDNSService>> {
    try {
      const { stdout } = await execAsync(
        `timeout ${timeout} dns-sd -L "${serviceName}" ${this.serviceName}`,
        { timeout: (timeout + 1) * 1000 }
      );
      
      return this.parseServiceDetails(stdout);
    } catch (error: any) {
      if (error.stdout) {
        return this.parseServiceDetails(error.stdout);
      }
      return { txtRecords: {} };
    }
  }
}
