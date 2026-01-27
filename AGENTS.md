# Development Guidelines for AI Agents

This guide provides essential development guidelines for AI coding agents working on the Clawdbot Scanner codebase.

## Build, Lint & Test Commands

### Build
```bash
npm run build           # Compile TypeScript to dist/
tsc                     # Direct TypeScript compilation
```

### Run
```bash
npm start               # Run scanner CLI
npm run dev             # Build and run (development)
node dist/index.js      # Direct execution
```

### Testing
```bash
npm test                          # Run all tests
npm run test:watch               # Watch mode for TDD
npm test -- fingerprint.test.ts  # Run single test file
npm test -- -t "test name"       # Run specific test by name
jest src/analysis/__tests__/     # Run tests in directory
npm run ci:check                 # Run full CI check (lint + typecheck + test + audit)
```

**Test File Locations:**
- Co-located: `src/<module>/__tests__/<module>.test.ts`
- Example: `src/analysis/__tests__/fingerprint.test.ts`

### Linting
```bash
npm run lint          # Run ESLint with TypeScript support
npm run lint:fix      # Run ESLint and fix auto-fixable issues
npm run typecheck     # Type check without compilation
```

## Project Structure

```
src/
├── protocol/          # WebSocket client & Clawdbot protocol
│   ├── client.ts      # Main client class
│   ├── handshake.ts   # Authentication flow
│   ├── methods.ts     # 32 protocol methods
│   └── types.ts       # Protocol types
├── discovery/         # Target discovery (Shodan, mDNS)
├── analysis/          # Fingerprinting & honeypot detection
│   └── __tests__/     # Co-located tests
├── output/            # Database & reporting
│   └── __tests__/
├── validation/        # Input validation schemas
├── utils/             # Utility functions (limiter, retry)
├── index.ts           # Scanner CLI
├── cli-analyze.ts     # Analysis CLI
├── cli-discover.ts    # Discovery CLI
└── cli-report.ts      # Reporting CLI
```

## Code Style Guidelines

### Imports
```typescript
// 1. Node built-ins
import { EventEmitter } from 'events';

// 2. External dependencies
import WebSocket from 'ws';

// 3. Internal modules (relative imports)
import { ConnectResponse, MethodRequest } from './types';
import { HandshakeManager } from './handshake';
```

**Rules:**
- Group by: built-ins, external deps, internal modules
- Use named imports for clarity: `import { specific } from 'module'`
- Relative imports for internal code
- No barrel exports (no index.ts re-exports)

### TypeScript Types

**Strict Mode:** Always enabled (`tsconfig.json` has `"strict": true`)

```typescript
// ✅ GOOD - Explicit interfaces
export interface ClientOptions {
  connectionTimeout?: number;
  requestTimeout?: number;
  debug?: boolean;
}

// ✅ GOOD - Explicit return types
async function connect(host: string, port: number): Promise<void> {
  // ...
}

// ✅ GOOD - Strict null checks
private ws?: WebSocket;  // Explicitly optional
if (!this.ws) throw new Error('Not connected');

// ❌ AVOID - `any` type (use sparingly)
function process(data: any) { }  // Only if truly dynamic

// ✅ BETTER - Use proper typing
function process(data: Record<string, unknown>) { }
```

**Type Definitions:**
- Define in `types.ts` within each module
- Export interfaces, not types (for extensibility)
- Use JSDoc for complex types

### Naming Conventions

```typescript
// Classes: PascalCase
class ClawdbotProtocolClient { }
class Fingerprinter { }

// Interfaces: PascalCase (no I-prefix)
interface ClientOptions { }
interface Fingerprint { }

// Functions/Methods: camelCase
function performHandshake() { }
async connect() { }

// Constants: UPPER_SNAKE_CASE
const MAX_RETRIES = 3;
const DEFAULT_TIMEOUT = 5000;

// Private members: camelCase with private keyword
private requestId: number;
private handleMessage() { }

// Files: kebab-case
client.ts
fingerprint.test.ts
cli-analyze.ts
```

### Formatting

```typescript
// 2 spaces for indentation (implicit from codebase)
// Single quotes for strings
const message = 'hello';

// Template literals for interpolation
const url = `ws://${host}:${port}`;

// Semicolons: Required
const value = 10;

// Line length: ~100 chars (not enforced, use judgment)

// Object/Array formatting
const config = {
  timeout: 5000,
  retries: 3,
  debug: false,
};

const methods = [
  'health',
  'status',
  'channels.status',
];
```

### Error Handling

```typescript
// ✅ GOOD - Typed error handling
try {
  await client.connect(host, port);
} catch (error) {
  if (error instanceof Error) {
    console.error('Connection failed:', error.message);
  }
  throw error;
}

// ✅ GOOD - Custom errors with context
if (!this.connected) {
  throw new Error('Not connected to server');
}

// ✅ GOOD - Promise rejection with Error objects
reject(new Error(`Timeout waiting for response to ${id}`));

// ✅ GOOD - Validation with clear messages
if (port < 1 || port > 65535) {
  throw new Error(`Invalid port: ${port}`);
}
```

### Async/Await

```typescript
// ✅ GOOD - Async/await preferred over promises
async function scan(target: Target): Promise<ScanResult> {
  await client.connect(target.host, target.port);
  const result = await client.probeAllMethods();
  return result;
}

// ✅ GOOD - Promise constructor for event-based code
private waitForEvent(eventName: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(`Timeout waiting for ${eventName}`));
    }, this.timeout);
    
    this.once(eventName, (data) => {
      clearTimeout(timeout);
      resolve(data);
    });
  });
}
```

### Comments & Documentation

```typescript
/**
 * JSDoc for public APIs and complex functions
 */
export class Fingerprinter {
  /**
   * Analyze scan results and extract identifying features
   * @param scanResult - Complete scan result from protocol client
   * @returns Fingerprint object with 8 feature categories
   */
  analyze(scanResult: ScanResult): Fingerprint {
    // ...
  }
}

// Inline comments for complex logic
// Calculate standard deviation of response times
const variance = times.reduce((sum, t) => sum + Math.pow(t - mean, 2), 0) / times.length;
const stdDev = Math.sqrt(variance);

// TODO comments for future work
// TODO: Add support for custom fingerprint weights
```

## Testing Guidelines

```typescript
// Use descriptive test names
describe('Fingerprinter', () => {
  let fingerprinter: Fingerprinter;
  
  beforeEach(() => {
    fingerprinter = new Fingerprinter();
  });
  
  describe('analyze', () => {
    it('should extract working methods from scan results', () => {
      const result = fingerprinter.analyze(mockScanResult);
      expect(result.features.methods).toContain('health');
    });
    
    it('should calculate timing statistics correctly', () => {
      const result = fingerprinter.analyze(mockScanResult);
      expect(result.timing.avgResponseTime).toBeGreaterThan(0);
    });
  });
});
```

**Testing Principles:**
- Use `beforeEach` for test setup
- Mock external dependencies (WebSocket, database)
- Test behavior, not implementation
- Aim for meaningful assertions

## Common Patterns

### Event Emitters
```typescript
// Extend EventEmitter for event-driven classes
export class ClawdbotProtocolClient extends EventEmitter {
  // Emit typed events
  this.emit('tick', event.payload);
  
  // Listen with proper typing
  client.on('tick', (payload: TickEvent) => { });
}
```

### Configuration
```typescript
// Use interfaces with defaults
interface Options {
  timeout?: number;
  debug?: boolean;
}

constructor(options: Options = {}) {
  this.options = {
    timeout: options.timeout || 5000,
    debug: options.debug || false,
    ...options,
  };
}
```

## Protocol-Specific Rules

### WebSocket Frames
```typescript
// All protocol frames MUST have a `type` field
const request = {
  type: 'req',              // Required!
  id: 'req_123',
  method: 'health',
  params: {},
};

const response = {
  type: 'res',              // Required!
  id: 'req_123',
  ok: true,
  payload: { status: 'healthy' },
};
```

### Method Probing
```typescript
// Use request/response correlation with IDs
private generateRequestId(): string {
  return `req_${++this.requestId}`;
}

// Always set timeouts for requests
const timeout = setTimeout(() => {
  reject(new Error('Request timeout'));
}, this.options.requestTimeout);
```

## File References

When referencing code locations in documentation or issues:
```
src/protocol/client.ts:124    # Function at line 124
src/analysis/fingerprint.ts   # General file reference
```

## Related Documentation

- **ARCHITECTURE.md** - Multi-agent development architecture
- **PROTOCOL_FIX.md** - Protocol debugging journey
- **README.md** - User-facing documentation
