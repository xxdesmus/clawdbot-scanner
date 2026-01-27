import { ShodanClient } from '../../discovery/shodan';
import { ShodanHost } from '../../discovery/types';

describe('ShodanClient', () => {
  describe('constructor', () => {
    test('creates client with API key', () => {
      const client = new ShodanClient('test-api-key');
      expect(client).toBeInstanceOf(ShodanClient);
    });

    test('throws error when API key is empty', () => {
      expect(() => new ShodanClient('')).toThrow('API key is required');
    });
  });

  describe('parseBanner', () => {
    test('parses Clawdbot Gateway banner', () => {
      const client = new ShodanClient('test-key');
      const banner = 'Clawdbot Gateway v1.2.3\nHostname: example-gw\nService: websocket';
      
      const info = client.parseBanner(banner);
      
      expect(info.version).toBe('1.2.3');
      expect(info.hostname).toBe('example-gw');
      expect(info.service).toBe('websocket');
    });

    test('handles banner without version', () => {
      const client = new ShodanClient('test-key');
      const banner = 'Clawdbot Gateway\nService: websocket';
      
      const info = client.parseBanner(banner);
      
      expect(info.version).toBeUndefined();
      expect(info.service).toBe('websocket');
    });

    test('returns empty object for invalid banner', () => {
      const client = new ShodanClient('test-key');
      const banner = 'Some other service';
      
      const info = client.parseBanner(banner);
      
      expect(Object.keys(info)).toHaveLength(0);
    });
  });

  describe('buildSearchQuery', () => {
    test('builds primary search query', () => {
      const client = new ShodanClient('test-key');
      const query = client.buildSearchQuery();
      
      expect(query).toBe('port:18789 "_clawdbot-gw._tcp"');
    });

    test('builds query with custom port', () => {
      const client = new ShodanClient('test-key');
      const query = client.buildSearchQuery(9999);
      
      expect(query).toBe('port:9999 "_clawdbot-gw._tcp"');
    });
  });

  describe('filterHoneypot', () => {
    test('filters out honeypot IP', () => {
      const client = new ShodanClient('test-key');
      const hosts: ShodanHost[] = [
        { ip_str: '192.168.1.100', port: 18789 },
        { ip_str: '178.62.226.116', port: 18789 },
        { ip_str: '10.0.0.50', port: 18789 }
      ];

      const filtered = client.filterHoneypot(hosts);

      expect(filtered).toHaveLength(2);
      expect(filtered.find(h => h.ip_str === '178.62.226.116')).toBeUndefined();
    });
  });
});
