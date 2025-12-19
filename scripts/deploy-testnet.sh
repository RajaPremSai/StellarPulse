#!/bin/bash

# Deploy contracts to Stellar testnet

set -e

echo "🚀 Deploying contracts to Stellar testnet..."

# Check if stellar CLI is available
if ! command -v stellar &> /dev/null; then
    echo "❌ Stellar CLI not found. Please run setup-dev.sh first."
    exit 1
fi

# Configure network
stellar network add \
  --global testnet \
  --rpc-url https://soroban-testnet.stellar.org:443 \
  --network-passphrase "Test SDF Network ; September 2015"

# Generate deployer identity if it doesn't exist
if ! stellar keys show deployer &> /dev/null; then
    echo "🔑 Generating deployer identity..."
    stellar keys generate --global deployer --network testnet
fi

# Fund the deployer account
echo "💰 Funding deployer account..."
stellar keys fund deployer --network testnet

# Build contracts
echo "🔨 Building contracts..."
cargo build --target wasm32-unknown-unknown --release

# Deploy IncentiveManager contract
echo "📦 Deploying IncentiveManager contract..."
INCENTIVE_MANAGER_ID=$(stellar contract deploy \
  --wasm target/wasm32-unknown-unknown/release/incentive_manager.wasm \
  --source deployer \
  --network testnet)

echo "✅ IncentiveManager deployed: $INCENTIVE_MANAGER_ID"

# Deploy GovernanceConfig contract
echo "📦 Deploying GovernanceConfig contract..."
GOVERNANCE_CONFIG_ID=$(stellar contract deploy \
  --wasm target/wasm32-unknown-unknown/release/governance_config.wasm \
  --source deployer \
  --network testnet)

echo "✅ GovernanceConfig deployed: $GOVERNANCE_CONFIG_ID"

# Save contract IDs to environment file
echo "📝 Updating environment configuration..."
if [ -f backend/.env ]; then
    # Update existing .env file
    sed -i "s/INCENTIVE_MANAGER_CONTRACT=.*/INCENTIVE_MANAGER_CONTRACT=$INCENTIVE_MANAGER_ID/" backend/.env
    sed -i "s/GOVERNANCE_CONFIG_CONTRACT=.*/GOVERNANCE_CONFIG_CONTRACT=$GOVERNANCE_CONFIG_ID/" backend/.env
else
    # Create new .env file
    cp backend/.env.example backend/.env
    sed -i "s/INCENTIVE_MANAGER_CONTRACT=.*/INCENTIVE_MANAGER_CONTRACT=$INCENTIVE_MANAGER_ID/" backend/.env
    sed -i "s/GOVERNANCE_CONFIG_CONTRACT=.*/GOVERNANCE_CONFIG_CONTRACT=$GOVERNANCE_CONFIG_ID/" backend/.env
fi

echo ""
echo "🎉 Deployment complete!"
echo "IncentiveManager: $INCENTIVE_MANAGER_ID"
echo "GovernanceConfig: $GOVERNANCE_CONFIG_ID"
echo ""
echo "Contract addresses have been saved to backend/.env"