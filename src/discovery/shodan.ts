import { ShodanHost, BannerInfo } from './types';

const HONEYPOT_IPS = ['178.62.226.116'];

export class ShodanClient {
  private apiKey: string;
  private client: any;

  constructor(apiKey: string) {
    if (!apiKey || apiKey.trim() === '') {
      throw new Error('API key is required');
    }
    this.apiKey = apiKey;
    
    // Lazy load shodan-client only when needed
    try {
      // @ts-ignore - shodan-client has no type definitions
      const ShodanAPI = require('shodan-client');
      this.client = new ShodanAPI(apiKey);
    } catch (error) {
      // Client will be initialized on first use
      this.client = null;
    }
  }

  buildSearchQuery(port: number = 18789): string {
    return `port:${port} "_clawdbot-gw._tcp"`;
  }

  parseBanner(data: string): BannerInfo {
    const info: BannerInfo = {};
    
    if (!data.includes('Clawdbot')) {
      return info;
    }

    // Parse version
    const versionMatch = data.match(/v(\d+\.\d+\.\d+)/);
    if (versionMatch) {
      info.version = versionMatch[1];
    }

    // Parse hostname
    const hostnameMatch = data.match(/Hostname:\s*(\S+)/);
    if (hostnameMatch) {
      info.hostname = hostnameMatch[1];
    }

    // Parse service
    const serviceMatch = data.match(/Service:\s*(\S+)/);
    if (serviceMatch) {
      info.service = serviceMatch[1];
    }

    return info;
  }

  filterHoneypot(hosts: ShodanHost[]): ShodanHost[] {
    return hosts.filter(host => !HONEYPOT_IPS.includes(host.ip_str));
  }

  async searchClawdbotInstances(limit: number = 100): Promise<ShodanHost[]> {
    if (!this.client) {
      // Initialize client if not done in constructor
      // @ts-ignore
      const ShodanAPI = require('shodan-client');
      this.client = new ShodanAPI(this.apiKey);
    }

    const query = this.buildSearchQuery();
    
    try {
      const result = await this.client.search(query, { limit });
      const hosts: ShodanHost[] = result.matches || [];
      return this.filterHoneypot(hosts);
    } catch (error: any) {
      // Try secondary queries if primary fails
      const secondaryQueries = [
        'port:18789 "Clawdbot"',
        'port:18789 websocket'
      ];

      for (const secondaryQuery of secondaryQueries) {
        try {
          const result = await this.client.search(secondaryQuery, { limit });
          const hosts: ShodanHost[] = result.matches || [];
          return this.filterHoneypot(hosts);
        } catch (secondaryError) {
          // Continue to next query
        }
      }

      throw new Error(`Shodan search failed: ${error.message}`);
    }
  }

  async getHostDetails(ip: string): Promise<ShodanHost> {
    if (!this.client) {
      // Initialize client if not done in constructor
      // @ts-ignore
      const ShodanAPI = require('shodan-client');
      this.client = new ShodanAPI(this.apiKey);
    }

    try {
      const result = await this.client.host(ip);
      return result;
    } catch (error: any) {
      throw new Error(`Failed to get host details for ${ip}: ${error.message}`);
    }
  }
}
