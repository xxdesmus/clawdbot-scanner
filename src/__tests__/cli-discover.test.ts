import { parseArgs, DiscoveryOptions } from '../cli-discover';

describe('CLI Discover', () => {
  describe('parseArgs', () => {
    test('parses shodan source', () => {
      const args = ['node', 'script.js', '--source', 'shodan', '--limit', '20'];
      const options = parseArgs(args);

      expect(options.source).toBe('shodan');
      expect(options.limit).toBe(20);
    });

    test('parses mdns source with timeout', () => {
      const args = ['node', 'script.js', '--source', 'mdns', '--timeout', '30'];
      const options = parseArgs(args);

      expect(options.source).toBe('mdns');
      expect(options.timeout).toBe(30);
    });

    test('parses output file', () => {
      const args = ['node', 'script.js', '--source', 'shodan', '--output', 'targets.json'];
      const options = parseArgs(args);

      expect(options.output).toBe('targets.json');
    });

    test('defaults to shodan source', () => {
      const args = ['node', 'script.js'];
      const options = parseArgs(args);

      expect(options.source).toBe('shodan');
    });

    test('defaults limit to 100', () => {
      const args = ['node', 'script.js'];
      const options = parseArgs(args);

      expect(options.limit).toBe(100);
    });
  });
});
