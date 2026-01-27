# Protocol Fix: From 0% to 62.5% Success Rate

This document chronicles the debugging journey that took the scanner from complete failure (0/32 methods working) to operational success (20/32 methods working).

## Timeline

**Start:** Scanner getting 400 "Invalid frame type" on all methods  
**Middle:** Fixed framing, got 401 "Not authenticated" errors  
**End:** Fixed handshake, achieved 62.5% method success rate

## Problem 1: Invalid Frame Type (400 Errors)

### Symptoms

```
✗ health - Invalid frame type (code: 400)
✗ status - Invalid frame type (code: 400)
✗ channels.status - Invalid frame type (code: 400)
... (all 32 methods failing with same error)
```

### Investigation

**Step 1:** Examined real Clawdbot Gateway traffic
- Real requests had a `type` field
- Our requests were missing this field

**Step 2:** Compared request formats

```typescript
// ❌ WRONG - What we were sending
{
  id: "req_1",
  method: "health",
  params: {}
}

// ✅ CORRECT - What server expects
{
  type: "req",        // ← Missing field!
  id: "req_1",
  method: "health",
  params: {}
}
```

### Root Cause

The Clawdbot protocol requires all frames to have a `type` field:
- Request frames: `type: "req"`
- Response frames: `type: "res"`
- Event frames: `type: "event"`

Our `ClawdbotProtocolClient` was not adding this field to outgoing requests.

### Fix

**File:** `src/protocol/types.ts`

Added `type` field to interfaces:

```typescript
export interface ProtocolRequest {
  type: 'req';           // ← Added
  id: string;
  method: string;
  params: Record<string, any>;
}

export interface ProtocolResponse {
  type: 'res';           // ← Added
  id: string;
  ok: boolean;
  payload?: any;
  error?: string;
  code?: number;
}
```

**File:** `src/protocol/client.ts`

Updated `request()` method:

```typescript
private request(method: string, params: Record<string, any> = {}): Promise<any> {
  const id = this.generateRequestId();
  const message = {
    type: 'req',         // ← Added
    id,
    method,
    params
  };
  
  this.ws?.send(JSON.stringify(message));
  // ... rest of code
}
```

Updated response handling:

```typescript
private handleMessage(data: WebSocket.Data): void {
  const message = JSON.parse(data.toString());
  
  // Handle responses (type: "res")
  if (message.type === 'res' && message.id) {
    const pending = this.pendingRequests.get(message.id);
    if (pending) {
      if (message.ok) {                    // ← Changed from success
        pending.resolve(message.payload);  // ← Changed from response
      } else {
        pending.reject(new Error(message.error || 'Unknown error'));
      }
      this.pendingRequests.delete(message.id);
    }
  }
  
  // Handle events (type: "event")
  if (message.type === 'event' && message.event) {
    this.emit(message.event, message.payload);
  }
}
```

### Result After Fix #1

```
Connection: ✅ Success
Challenge received: ✅ Success

But now:
✗ All methods returning: "Not authenticated (code: 401)"
```

**Progress:** 400 errors fixed, but new 401 errors appeared!

## Problem 2: Not Authenticated (401 Errors)

### Symptoms

```
✗ health - Not authenticated (code: 401)
✗ status - Not authenticated (code: 401)
✗ channels.status - Not authenticated (code: 401)
... (all 32 methods failing with authentication error)
```

### Investigation

**Step 1:** Examined handshake process
- Server sends `connect.challenge` event on connection
- We receive the challenge with `nonce` and `ts`
- But our custom handshake wasn't being accepted

**Step 2:** Compared handshake approaches

```typescript
// ❌ WRONG - Our custom handshake
async connectHandshake(): Promise<any> {
  // Wait for connect.challenge event
  const challenge = await this.waitForChallenge();
  
  // Try to respond with custom format
  return { success: true };  // ← Not actually authenticating!
}

// ✅ CORRECT - Use connect method
async connectHandshake(): Promise<any> {
  const challenge = await this.waitForChallenge();
  
  // Call connect method with challenge response
  return this.request('connect', {
    nonce: challenge.nonce,
    ts: challenge.ts,
    client: 'clawdbot-scanner/1.0.0',
    version: '1.0.0'
  });
}
```

### Root Cause

The Clawdbot protocol requires clients to:
1. Connect to WebSocket
2. Receive `connect.challenge` event with `{nonce, ts}`
3. Call `connect` method with challenge parameters
4. Only then are subsequent method calls authenticated

We were:
1. ✅ Connecting to WebSocket
2. ✅ Receiving challenge
3. ❌ Not calling `connect` method properly
4. ❌ Methods rejected as unauthenticated

### Fix

**File:** `src/protocol/handshake.ts`

Completely rewrote handshake logic:

```typescript
export async function performHandshake(
  client: ClawdbotProtocolClient
): Promise<any> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Handshake timeout'));
    }, 10000);

    // Wait for connect.challenge event
    client.once('connect.challenge', async (challenge: any) => {
      try {
        // Call connect method with challenge parameters
        const response = await client.request('connect', {
          nonce: challenge.nonce,
          ts: challenge.ts,
          client: 'clawdbot-scanner/1.0.0',
          version: '1.0.0'
        });
        
        clearTimeout(timeout);
        resolve(response);
      } catch (error) {
        clearTimeout(timeout);
        reject(error);
      }
    });
  });
}
```

**Key changes:**
1. Listen for `connect.challenge` event
2. Extract `nonce` and `ts` from challenge
3. Call `connect` method (not custom logic)
4. Pass full parameters including client info
5. Wait for authenticated response

### Result After Fix #2

```
Connection: ✅ Success
Handshake: ✅ Success (connect method authenticated)

Methods:
✅ health - Success (200ms)
✅ status - Success (150ms)
✅ channels.status - Success (145ms)
✅ sessions.list - Success (152ms)
✅ models.list - Success (148ms)
... (20/32 working!)

⚠️ sessions.preview - Service unavailable (503)
⚠️ sessions.delete - Service unavailable (503)
⚠️ agent - Gateway timeout (504)
⚠️ node.describe - Precondition failed (412)
... (12/32 expected stub errors)

Events:
✅ Tick received (every 15 seconds)
✅ State updates received
```

**Success!** 62.5% method coverage achieved!

## Summary of Changes

### Files Modified

1. **src/protocol/types.ts**
   - Added `type: 'req'` to `ProtocolRequest`
   - Added `type: 'res'` to `ProtocolResponse`

2. **src/protocol/client.ts**
   - Added `type: 'req'` to all outgoing requests
   - Updated response handling for `ok` and `payload` fields
   - Updated event handling for `type: 'event'`

3. **src/protocol/handshake.ts**
   - Replaced custom handshake with `connect` method call
   - Added full parameter set (nonce, ts, client, version)
   - Improved error handling and timeout logic

### Before vs After

| Metric | Before | After |
|--------|--------|-------|
| Connection Success | ✅ | ✅ |
| Challenge Received | ✅ | ✅ |
| Handshake Success | ❌ (fake) | ✅ (real) |
| Methods Working | 0/32 (0%) | 20/32 (62.5%) |
| Expected Stubs | 0/32 | 12/32 (37.5%) |
| Events Received | ❌ | ✅ (tick every 15s) |
| Protocol Compliance | ❌ | ✅ |

## Working Methods (20/32)

### Core Methods (13)
- ✅ `health` - Server health status
- ✅ `status` - Gateway status
- ✅ `channels.status` - Channel status
- ✅ `sessions.list` - List active sessions
- ✅ `models.list` - List available models
- ✅ `config.get` - Get configuration
- ✅ `system-presence` - System presence info
- ✅ `agents.list` - List agents
- ✅ `skills.status` - Skills status
- ✅ `usage.status` - Usage statistics
- ✅ `usage.cost` - Usage costs
- ✅ `logs.tail` - Tail server logs
- ✅ `node.list` - List nodes

### Additional Working Methods (7)
- ✅ `device.pair.list` - List paired devices
- ✅ `cron.list` - List cron jobs
- ✅ `cron.status` - Cron status
- ✅ `skills.bins` - Skills binaries
- ✅ `config.schema` - Configuration schema
- ✅ `last-heartbeat` - Last heartbeat time
- ✅ `wake` - Wake command

## Expected Stub Errors (12/32)

### Service Unavailable (503) - 4 methods
- ⚠️ `sessions.preview` - Not implemented
- ⚠️ `sessions.delete` - Not implemented
- ⚠️ `sessions.patch` - Not implemented
- ⚠️ `sessions.reset` - Not implemented

### Gateway Timeout (504) - 4 methods
- ⚠️ `agent` - Requires active agent
- ⚠️ `send` - Requires active session
- ⚠️ `chat.history` - Requires active chat
- ⚠️ `chat.abort` - Requires active chat

### Precondition Failed (412) - 4 methods
- ⚠️ `node.describe` - Requires node parameter
- ⚠️ `node.invoke` - Requires node parameter
- ⚠️ `node.pair.list` - Requires node parameter
- ⚠️ `node.rename` - Requires node parameter

These errors are **expected** and indicate the honeypot is correctly implementing stub methods with appropriate error codes.

## Protocol Specification (Inferred)

Based on the fixes, here's the inferred Clawdbot protocol specification:

### Request Frame Format
```json
{
  "type": "req",
  "id": "unique_request_id",
  "method": "method_name",
  "params": {
    "param1": "value1",
    "param2": "value2"
  }
}
```

### Response Frame Format
```json
{
  "type": "res",
  "id": "matching_request_id",
  "ok": true,
  "payload": {
    "result": "data"
  }
}
```

Or for errors:
```json
{
  "type": "res",
  "id": "matching_request_id",
  "ok": false,
  "error": "Error message",
  "code": 401
}
```

### Event Frame Format
```json
{
  "type": "event",
  "event": "event_name",
  "payload": {
    "data": "value"
  },
  "seq": 123
}
```

### Authentication Flow
```
Client                          Server
  |                               |
  |--- WebSocket Connect -------> |
  |                               |
  | <-- connect.challenge event - |
  |     {nonce, ts}               |
  |                               |
  |--- connect method ----------> |
  |    {nonce, ts, client, ver}   |
  |                               |
  | <-- connect response -------- |
  |     {ok: true, payload: {}}   |
  |                               |
  |--- authenticated methods ---> |
  |                               |
  | <-- tick events (every 15s) - |
```

## Lessons Learned

1. **Read the Protocol Spec First**
   - Could have saved hours by finding protocol documentation
   - Reverse engineering from errors is slow

2. **Compare with Real Traffic**
   - Examining real Clawdbot traffic would have revealed issues immediately
   - Wireshark/tcpdump are your friends

3. **Test Incrementally**
   - Fixed framing first, then handshake
   - Each fix validated before moving to next

4. **Error Messages Are Clues**
   - "Invalid frame type" → Missing field
   - "Not authenticated" → Bad handshake

5. **TypeScript Helps**
   - Type definitions caught some issues
   - But didn't enforce protocol framing

## Future Improvements

1. **Protocol Validation**
   - Add runtime validation of frame structure
   - Ensure all requests have required fields

2. **Better Error Handling**
   - Map error codes to human-readable messages
   - Provide hints for common issues

3. **Protocol Documentation**
   - Document the full protocol specification
   - Create diagrams of message flows

4. **Testing**
   - Add protocol conformance tests
   - Mock server for testing edge cases

## Testing the Fix

To verify the fixes work:

```bash
# Build the project
npm run build

# Run full scan
node dist/index.js --host 178.62.226.116 --port 18789 --probe-all --debug

# Expected output:
# ✅ Connection successful
# ✅ Handshake successful
# ✅ 20/32 methods working
# ⚠️ 12/32 methods returning expected errors (503/504/412)
# ✅ Tick events every 15 seconds
```

## Conclusion

Two critical fixes were required:

1. **Add `type` field** to all protocol frames
2. **Use `connect` method** for proper authentication

Result: **0% → 62.5% success rate** with proper protocol compliance.

The remaining 12 methods return expected error codes, indicating they are correctly implemented as stubs in the honeypot.

---

**Related Files:**
- [README.md](./README.md) - Project overview
- [ARCHITECTURE.md](./ARCHITECTURE.md) - Multi-agent architecture
- `src/protocol/client.ts` - WebSocket client implementation
- `src/protocol/handshake.ts` - Authentication flow
- `src/protocol/types.ts` - Protocol type definitions
