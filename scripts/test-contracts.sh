#!/bin/bash

# Run contract tests

set -e

echo "🧪 Running Soroban contract tests..."

# Test IncentiveManager contract
echo "Testing IncentiveManager contract..."
cd contracts/incentive-manager
cargo test
cd ../..

# Test GovernanceConfig contract
echo "Testing GovernanceConfig contract..."
cd contracts/governance-config
cargo test
cd ../..

echo "✅ All contract tests passed!"