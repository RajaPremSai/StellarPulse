#!/bin/bash

# Stellar Adaptive Liquidity Engine - Demo Setup Script

set -e

echo "🚀 Setting up Stellar Adaptive Liquidity Engine Demo"
echo "=================================================="

# Check prerequisites
echo "📋 Checking prerequisites..."

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is required but not installed"
    exit 1
fi

# Check npm
if ! command -v npm &> /dev/null; then
    echo "❌ npm is required but not installed"
    exit 1
fi

echo "✅ Node.js $(node --version) found"
echo "✅ npm $(npm --version) found"

# Install dependencies
echo "📦 Installing dependencies..."
npm install

# Create output directory
echo "📁 Creating output directory..."
mkdir -p output

# Validate TypeScript setup
echo "🔧 Validating TypeScript setup..."
npx tsc --noEmit

# Generate sample data
echo "📊 Generating sample data..."
npm run generate:data > output/sample-data-stable.json
npm run generate:bull > output/sample-data-bull.json
npm run generate:bear > output/sample-data-bear.json
npm run generate:crisis > output/sample-data-crisis.json

echo "✅ Sample data generated:"
ls -la output/

# Test scenario runner
echo "🧪 Testing scenario runner..."
npm run test:scenarios

# Validate data generator
echo "✅ Validating data generator..."
npm run validate:data

echo ""
echo "🎉 Demo setup complete!"
echo ""
echo "Available commands:"
echo "  npm run demo:full        # Run complete presentation"
echo "  npm run demo:scenario    # Run specific scenario"
echo "  npm run demo:data        # Generate sample data only"
echo "  npm run demo:interactive # Interactive mode"
echo ""
echo "Demo files:"
echo "  📊 Sample data: output/sample-data-*.json"
echo "  📖 Documentation: docs/"
echo "  🎬 Scenarios: scenarios/"
echo "  ⚙️  Configuration: config/"
echo ""
echo "Ready for presentation! 🎯"