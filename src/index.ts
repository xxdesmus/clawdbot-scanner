#!/usr/bin/env node

// CLI entry point for testing

import { ClawdbotProtocolClient } from './protocol/client';
import { MethodResult } from './protocol/types';
import * as fs from 'fs';
import * as path from 'path';
import { validateCliArgs } from './validation/schemas';

interface CLIArgs {
  host: string;
  port: number;
  probeAll: boolean;
  listenDuration: number;
  authToken?: string;
  outputFile?: string;
  debug: boolean;
}

function parseArgs(): CLIArgs {
  const args: Partial<CLIArgs> = {
    host: '127.0.0.1',
    port: 18789,
    probeAll: false,
    listenDuration: 30,
    debug: false
  };

  for (let i = 2; i < process.argv.length; i++) {
    const arg = process.argv[i];
    
    switch (arg) {
      case '--host':
      case '-h':
        args.host = process.argv[++i];
        break;
      
      case '--port':
      case '-p':
        args.port = parseInt(process.argv[++i], 10);
        break;
      
      case '--probe-all':
        args.probeAll = true;
        break;
      
      case '--listen':
      case '-l':
        args.listenDuration = parseInt(process.argv[++i], 10);
        break;
      
      case '--auth':
      case '-a':
        args.authToken = process.argv[++i];
        break;
      
      case '--output':
      case '-o':
        args.outputFile = process.argv[++i];
        break;
      
      case '--debug':
      case '-d':
        args.debug = true;
        break;
      
      case '--help':
        printHelp();
        process.exit(0);
    }
  }

  return validateCliArgs(args);
}

function printHelp(): void {
  console.log(`
Clawdbot Scanner - WebSocket Protocol Client

Usage: node dist/index.js [options]

Options:
  --host, -h <host>        Target host (default: 127.0.0.1)
  --port, -p <port>        Target port (default: 18789)
  --probe-all              Probe all 28 protocol methods
  --listen, -l <seconds>   Listen for events duration (default: 30)
  --auth, -a <token>       Authentication token
  --output, -o <file>      Output results to JSON file
  --debug, -d              Enable debug logging
  --help                   Show this help

Examples:
  node dist/index.js --host 178.62.226.116 --port 18789 --probe-all
  node dist/index.js -h 178.62.226.116 -p 18789 --listen 60 --debug
  node dist/index.js --probe-all --output results.json
`);
}

async function main() {
  const args = parseArgs();

  console.log('═══════════════════════════════════════════════════════');
  console.log('  Clawdbot Scanner - Protocol Client');
  console.log('═══════════════════════════════════════════════════════');
  console.log(`Target: ${args.host}:${args.port}`);
  console.log(`Mode: ${args.probeAll ? 'Probe All Methods' : 'Basic Connection'}`);
  console.log(`Listen Duration: ${args.listenDuration}s`);
  console.log('═══════════════════════════════════════════════════════\n');

  const client = new ClawdbotProtocolClient({
    debug: args.debug,
    authToken: args.authToken
  });

  const results: any = {
    target: {
      host: args.host,
      port: args.port
    },
    timestamp: new Date().toISOString(),
    connection: {
      success: false,
      error: null
    },
    handshake: {
      success: false,
      response: null,
      error: null
    },
    methods: {} as Record<string, any>,
    events: [] as any[]
  };

  try {
    // Step 1: Connect
    console.log('🔌 Connecting to WebSocket server...');
    await client.connect(args.host, args.port);
    results.connection.success = true;
    console.log('✓ Connected successfully\n');

    // Step 2: Handshake
    console.log('🤝 Performing handshake...');
    try {
      const handshakeResponse = await client.connectHandshake(args.authToken);
      results.handshake.success = handshakeResponse.success;
      results.handshake.response = handshakeResponse;
      
      if (handshakeResponse.success) {
        console.log('✓ Handshake successful');
        if (handshakeResponse.gateway_id) {
          console.log(`  Gateway ID: ${handshakeResponse.gateway_id}`);
        }
        if (handshakeResponse.client_id) {
          console.log(`  Client ID: ${handshakeResponse.client_id}`);
        }
      } else {
        console.log(`✗ Handshake failed: ${handshakeResponse.error}`);
        results.handshake.error = handshakeResponse.error;
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.log(`⚠ Handshake error: ${errorMsg}`);
      results.handshake.error = errorMsg;
      results.handshake.success = false;
    }
    console.log();

    // Step 3: Probe methods (if requested)
    if (args.probeAll) {
      console.log('🔍 Probing all protocol methods...');
      console.log('─────────────────────────────────────────────────────\n');
      
      const methodResults = await client.probeAllMethods();
      
      console.log('\n─────────────────────────────────────────────────────');
      console.log('Method Probe Summary:');
      console.log('─────────────────────────────────────────────────────');
      
      let successCount = 0;
      let failCount = 0;
      
      for (const [method, result] of methodResults) {
        results.methods[method] = {
          success: result.success,
          duration_ms: result.duration_ms,
          response: result.response,
          error: result.error
        };
        
        if (result.success) {
          successCount++;
          console.log(`✓ ${method.padEnd(25)} ${result.duration_ms}ms`);
        } else {
          failCount++;
          console.log(`✗ ${method.padEnd(25)} ${result.error}`);
        }
      }
      
      console.log('─────────────────────────────────────────────────────');
      console.log(`Total: ${methodResults.size} | Success: ${successCount} | Failed: ${failCount}`);
      console.log('─────────────────────────────────────────────────────\n');
    }

    // Step 4: Listen for events
    console.log(`📡 Listening for events (${args.listenDuration}s)...`);
    console.log('─────────────────────────────────────────────────────\n');

    let tickCount = 0;
    let presenceCount = 0;
    let healthCount = 0;
    let otherEventCount = 0;

    client.on('tick', (event) => {
      tickCount++;
      console.log(`[TICK] #${tickCount} - Timestamp: ${event.timestamp}${event.uptime ? ` | Uptime: ${event.uptime}s` : ''}`);
    });

    client.on('presence', (event) => {
      presenceCount++;
      console.log(`[PRESENCE] Client ${event.client_id} ${event.action}`);
    });

    client.on('health', (event) => {
      healthCount++;
      console.log(`[HEALTH] Status: ${event.status}`);
    });

    client.on('event', (event) => {
      if (!['tick', 'presence', 'health', 'connect.challenge'].includes(event.event)) {
        otherEventCount++;
        console.log(`[${event.event.toUpperCase()}] ${JSON.stringify(event)}`);
      }
    });

    // Wait for the specified duration
    await new Promise(resolve => setTimeout(resolve, args.listenDuration * 1000));

    // Collect all events
    results.events = client.getEventLog();

    console.log('\n─────────────────────────────────────────────────────');
    console.log('Event Summary:');
    console.log('─────────────────────────────────────────────────────');
    console.log(`Tick events: ${tickCount}`);
    console.log(`Presence events: ${presenceCount}`);
    console.log(`Health events: ${healthCount}`);
    console.log(`Other events: ${otherEventCount}`);
    console.log(`Total events captured: ${results.events.length}`);
    console.log('─────────────────────────────────────────────────────\n');

    // Disconnect
    console.log('👋 Disconnecting...');
    client.disconnect();
    console.log('✓ Disconnected\n');

  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error(`\n❌ Error: ${errorMsg}\n`);
    results.connection.error = errorMsg;
    
    if (client.isConnected()) {
      client.disconnect();
    }
  }

  // Save results if output file specified
  if (args.outputFile) {
    const outputPath = path.resolve(args.outputFile);
    console.log(`💾 Saving results to ${outputPath}...`);
    fs.writeFileSync(outputPath, JSON.stringify(results, null, 2));
    console.log('✓ Results saved\n');
  }

  // Print final summary
  console.log('═══════════════════════════════════════════════════════');
  console.log('  Scan Complete');
  console.log('═══════════════════════════════════════════════════════');
  console.log(`Connection: ${results.connection.success ? '✓' : '✗'}`);
  console.log(`Handshake: ${results.handshake.success ? '✓' : '✗'}`);
  
  if (args.probeAll) {
    const methodCount = Object.keys(results.methods).length;
    const successCount = Object.values(results.methods).filter((m: any) => m.success).length;
    console.log(`Methods Probed: ${successCount}/${methodCount} successful`);
  }
  
  console.log(`Events Captured: ${results.events.length}`);
  console.log('═══════════════════════════════════════════════════════\n');
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
