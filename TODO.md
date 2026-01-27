# Discovery System TODO

## Setup
- [ ] Install dependencies (shodan-client, dotenv, @types packages)
- [ ] Install testing framework (jest)
- [ ] Create .env file structure
- [ ] Set up discovery directory structure

## Shodan Client (TDD)
- [ ] Write test for ShodanClient constructor
- [ ] Implement ShodanClient constructor
- [ ] Write test for searchClawdbotInstances - primary query
- [ ] Implement searchClawdbotInstances
- [ ] Write test for getHostDetails
- [ ] Implement getHostDetails
- [ ] Write test for parseBanner
- [ ] Implement parseBanner
- [ ] Write test for filtering honeypot IP
- [ ] Implement honeypot filtering

## mDNS Discovery (TDD)
- [ ] Write test for mDNS service parsing
- [ ] Implement mDNS service parser
- [ ] Write test for dns-sd command wrapper
- [ ] Implement dns-sd command wrapper
- [ ] Write test for TXT record parsing
- [ ] Implement TXT record parsing

## Target Management (TDD)
- [ ] Write test for Target interface validation
- [ ] Implement Target validation
- [ ] Write test for target deduplication
- [ ] Implement target deduplication
- [ ] Write test for target list export to JSON
- [ ] Implement target list export
- [ ] Write test for target filtering
- [ ] Implement target filtering

## CLI Tool
- [ ] Write test for CLI argument parsing
- [ ] Implement CLI argument parsing
- [ ] Write test for Shodan source integration
- [ ] Implement Shodan source integration
- [ ] Write test for mDNS source integration
- [ ] Implement mDNS source integration
- [ ] Write test for JSON output
- [ ] Implement JSON output

## Integration Testing
- [ ] Test Shodan API connection (with real/mock key)
- [ ] Test mDNS discovery on local network
- [ ] Test target list export format
- [ ] Verify honeypot filtering works
- [ ] Test CLI with all options

## Documentation
- [ ] Create .env.example file
- [ ] Document CLI usage
- [ ] Create sample targets.json
