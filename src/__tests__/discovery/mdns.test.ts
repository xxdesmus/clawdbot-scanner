import { MDNSDiscovery } from '../../discovery/mdns';

describe('MDNSDiscovery', () => {
  describe('parseDnsSdOutput', () => {
    test('parses dns-sd browse output', () => {
      const discovery = new MDNSDiscovery();
      const output = `Browsing for _clawdbot-gw._tcp.local
DATE: ---Sat 01 Jan 2024---
14:23:45.123  ...STARTING...
Timestamp     A/R    Flags  if Domain               Service Type         Instance Name
14:23:45.234  Add        2   4 local.               _clawdbot-gw._tcp.   Test Gateway
14:23:46.345  Add        2   4 local.               _clawdbot-gw._tcp.   Another Gateway`;

      const services = discovery.parseDnsSdOutput(output);

      expect(services).toHaveLength(2);
      expect(services[0]).toBe('Test Gateway');
      expect(services[1]).toBe('Another Gateway');
    });

    test('handles empty output', () => {
      const discovery = new MDNSDiscovery();
      const output = 'Browsing for _clawdbot-gw._tcp.local\n...STARTING...';

      const services = discovery.parseDnsSdOutput(output);

      expect(services).toHaveLength(0);
    });
  });

  describe('parseServiceDetails', () => {
    test('parses dns-sd resolve output', () => {
      const discovery = new MDNSDiscovery();
      const output = `DATE: ---Sat 01 Jan 2024---
14:23:45.123  ...STARTING...
14:23:45.234  Test\\ Gateway._clawdbot-gw._tcp.local. can be reached at gateway.local.:18789 (interface 4)
 version=1.2.3 service=websocket`;

      const details = discovery.parseServiceDetails(output);

      expect(details.hostname).toBe('gateway.local.');
      expect(details.port).toBe(18789);
      expect(details.txtRecords?.version).toBe('1.2.3');
      expect(details.txtRecords?.service).toBe('websocket');
    });

    test('handles missing TXT records', () => {
      const discovery = new MDNSDiscovery();
      const output = `14:23:45.234  Test\\ Gateway._clawdbot-gw._tcp.local. can be reached at gateway.local.:18789`;

      const details = discovery.parseServiceDetails(output);

      expect(details.hostname).toBe('gateway.local.');
      expect(details.port).toBe(18789);
      expect(Object.keys(details.txtRecords || {})).toHaveLength(0);
    });
  });
});
