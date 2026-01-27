#!/usr/bin/env node
import * as fs from 'fs';
import * as dotenv from 'dotenv';
import { ShodanClient } from './discovery/shodan';
import { MDNSDiscovery } from './discovery/mdns';
import { TargetList } from './discovery/targets';
import { Target, ShodanHost } from './discovery/types';
import { validateEnvConfig } from './validation/schemas';

dotenv.config();

export interface DiscoveryOptions {
  source: 'shodan' | 'mdns';
  limit?: number;
  timeout?: number;
  output?: string;
}

export function parseArgs(argv: string[]): DiscoveryOptions {
  const options: DiscoveryOptions = {
    source: 'shodan',
    limit: 100,
    timeout: 30
  };

  for (let i = 2; i < argv.length; i++) {
    switch (argv[i]) {
      case '--source':
        options.source = argv[++i] as 'shodan' | 'mdns';
        break;
      case '--limit':
        options.limit = parseInt(argv[++i], 10);
        break;
      case '--timeout':
        options.timeout = parseInt(argv[++i], 10);
        break;
      case '--output':
        options.output = argv[++i];
        break;
    }
  }

  return options;
}

async function discoverFromShodan(limit: number): Promise<Target[]> {
  const env = validateEnvConfig(process.env as any);
  const apiKey = env.shodanApiKey;
  
  if (!apiKey) {
    throw new Error('SHODAN_API_KEY environment variable is required');
  }

  console.log(`Searching Shodan for Clawdbot instances (limit: ${limit})...`);
  
  const client = new ShodanClient(apiKey);
  const hosts = await client.searchClawdbotInstances(limit);
  
  console.log(`Found ${hosts.length} hosts from Shodan`);

  return hosts.map((host: ShodanHost) => {
    const banner = client.parseBanner(host.data || '');
    
    return {
      id: `shodan-${host.ip_str}`,
      ip: host.ip_str,
      port: host.port,
      source: 'shodan' as const,
      location: host.location ? {
        country: host.location.country_name || 'Unknown',
        city: host.location.city || 'Unknown'
      } : undefined,
      discovered: new Date(),
      metadata: {
        ...banner,
        org: host.org,
        isp: host.isp,
        asn: host.asn
      }
    };
  });
}

async function discoverFromMDNS(timeout: number): Promise<Target[]> {
  console.log(`Discovering via mDNS (timeout: ${timeout}s)...`);
  
  const discovery = new MDNSDiscovery();
  const services = await discovery.browse(timeout);
  
  console.log(`Found ${services.length} mDNS services`);

  const targets: Target[] = [];

  for (const serviceName of services) {
    try {
      const details = await discovery.resolve(serviceName, 5);
      
      if (details.hostname && details.port) {
        // Try to resolve hostname to IP
        // For now, use hostname as-is
        targets.push({
          id: `mdns-${serviceName}`,
          ip: details.hostname.replace(/\.$/, ''), // Remove trailing dot
          port: details.port,
          source: 'mdns' as const,
          discovered: new Date(),
          metadata: {
            serviceName,
            txtRecords: details.txtRecords || {}
          }
        });
      }
    } catch (error) {
      console.error(`Failed to resolve ${serviceName}:`, error);
    }
  }

  return targets;
}

async function main() {
  const options = parseArgs(process.argv);

  const targetList = new TargetList();

  try {
    let targets: Target[] = [];

    if (options.source === 'shodan') {
      targets = await discoverFromShodan(options.limit || 100);
    } else if (options.source === 'mdns') {
      targets = await discoverFromMDNS(options.timeout || 30);
    }

    // Add targets to list (this handles deduplication and filtering)
    for (const target of targets) {
      targetList.addTarget(target);
    }

    console.log(`\nTotal targets after filtering: ${targetList.getCount()}`);

    // Output results
    const json = targetList.exportToJSON();

    if (options.output) {
      fs.writeFileSync(options.output, json);
      console.log(`Results written to ${options.output}`);
    } else {
      console.log('\n' + json);
    }

  } catch (error: any) {
    console.error('Discovery failed:', error.message);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main().catch(console.error);
}
