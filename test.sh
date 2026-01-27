#!/bin/bash
# Quick test script for Clawdbot Scanner

set -e

echo "=========================================="
echo "Clawdbot Scanner - Quick Test"
echo "=========================================="
echo ""

# Build if needed
if [ ! -d "dist" ]; then
    echo "Building project..."
    npm run build
    echo ""
fi

# Default values
HOST="${1:-178.62.226.116}"
PORT="${2:-18789}"

echo "Testing against: $HOST:$PORT"
echo ""

# Run scanner
node dist/index.js \
    --host "$HOST" \
    --port "$PORT" \
    --probe-all \
    --listen 10 \
    --output "test-results-$(date +%s).json"

echo ""
echo "=========================================="
echo "Test complete!"
echo "=========================================="
