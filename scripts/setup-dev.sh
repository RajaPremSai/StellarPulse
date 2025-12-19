#!/bin/bash

# Stellar Adaptive Liquidity Engine - Development Setup Script

set -e

echo "🚀 Setting up Stellar Adaptive Liquidity Engine development environment..."

# Check if Rust is installed
if ! command -v rustc &> /dev/null; then
    echo "❌ Rust is not installed. Please install Rust first:"
    echo "   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh"
    exit 1
fi

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 18+ first."
    exit 1
fi

# Install Stellar CLI if not present
if ! command -v stellar &> /dev/null; then
    echo "📦 Installing Stellar CLI..."
    cargo install --locked stellar-cli --features opt
else
    echo "✅ Stellar CLI already installed"
fi

# Add Soroban target
echo "🎯 Adding Soroban target..."
rustup target add wasm32-unknown-unknown

# Install backend dependencies
echo "📦 Installing backend dependencies..."
cd backend
npm install
cd ..

# Install frontend dependencies
echo "📦 Installing frontend dependencies..."
cd frontend
npm install
cd ..

# Create logs directory for backend
mkdir -p backend/logs

# Copy environment files
if [ ! -f backend/.env ]; then
    cp backend/.env.example backend/.env
    echo "📝 Created backend/.env from example. Please update with your configuration."
fi

# Build contracts
echo "🔨 Building Soroban contracts..."
cargo build --target wasm32-unknown-unknown --release

echo "✅ Development environment setup complete!"
echo ""
echo "Next steps:"
echo "1. Update backend/.env with your configuration"
echo "2. Run 'npm run dev' in the backend directory"
echo "3. Run 'npm run dev' in the frontend directory"
echo "4. Deploy contracts to testnet using scripts/deploy-testnet.sh"