import { ShodanClient } from '../../discovery/shodan';
import { ShodanHost } from '../../discovery/types';
import { jest } from '@jest/globals';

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

  describe('rate limiting and retries', () => {
    beforeEach(() => {
      jest.resetModules();
    });

    test('retries Shodan search with backoff on failure', async () => {
      jest.useFakeTimers();
      const searchMock = jest.fn() as unknown as jest.MockedFunction<(query?: string, opts?: any) => Promise<any>>;
      searchMock.mockRejectedValueOnce(new Error('network'));
      searchMock.mockResolvedValue({ matches: [] });

      jest.doMock('shodan-client', () => {
        return function MockShodanClient() {
          return { search: searchMock } as any;
        };
      });

      const { ShodanClient: MockedShodanClient } = await import('../../discovery/shodan');
      const client = new MockedShodanClient('test-key');

      const promise = client.searchClawdbotInstances(5);

      await jest.runAllTimersAsync();
      const result = await promise;

      expect(result).toEqual([]);
      expect(searchMock).toHaveBeenCalledTimes(2);

      jest.useRealTimers();
    });

    test('limits concurrent Shodan searches to one at a time', async () => {
      jest.useFakeTimers();
      let active = 0;
      let maxActive = 0;

      const searchMock = jest.fn(() => {
        active++;
        maxActive = Math.max(maxActive, active);
        return new Promise(resolve => {
          setTimeout(() => {
            active--;
            resolve({ matches: [] });
          }, 10);
        });
      }) as unknown as jest.MockedFunction<(query?: string, opts?: any) => Promise<any>>;

      jest.doMock('shodan-client', () => {
        return function MockShodanClient() {
          return { search: searchMock } as any;
        };
      });

      const { ShodanClient: MockedShodanClient } = await import('../../discovery/shodan');
      const client = new MockedShodanClient('test-key');

      const p1 = client.searchClawdbotInstances(2);
      const p2 = client.searchClawdbotInstances(2);

      await jest.runAllTimersAsync();
      await Promise.all([p1, p2]);

      expect(maxActive).toBe(1);
      expect(searchMock).toHaveBeenCalledTimes(2);

      jest.useRealTimers();
    });
  });
});
