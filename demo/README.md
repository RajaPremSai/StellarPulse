# Stellar Adaptive Liquidity Engine - Demo

This directory contains sample data, demo scenarios, and presentation materials for the Stellar Adaptive Liquidity Engine.

## Contents

- `data/` - Sample data generators and realistic test datasets
- `scenarios/` - Demo user journeys and market condition simulations
- `scripts/` - Automated demo scripts for presentations
- `config/` - Sample configurations for different environments
- `docs/` - Demo documentation and presentation materials

## Quick Start

1. **Generate Sample Data**: Run `npm run demo:generate-data` to create realistic test data
2. **Run Demo Scenarios**: Execute `npm run demo:scenarios` to simulate user journeys
3. **Start Presentation Mode**: Use `npm run demo:present` for automated demo script

## Demo Scenarios

### Scenario 1: Conservative Liquidity Provider

- Long-term USDC/XLM provider focused on stability
- Demonstrates time-weighted bonuses and corridor importance

### Scenario 2: Active Trader

- Multi-pool provider with frequent position adjustments
- Shows penalty system and mercenary liquidity detection

### Scenario 3: Market Volatility Response

- Pool health changes during market stress
- Demonstrates dynamic reward adjustments

### Scenario 4: Cross-Border Payment Corridor

- EURC/XLM pool supporting European remittances
- Highlights payment-focused incentive design

## Configuration Examples

- **Bull Market**: High volume, low volatility settings
- **Bear Market**: Reduced liquidity, increased volatility
- **Stable Market**: Balanced conditions for baseline testing
- **Crisis Mode**: Extreme volatility and liquidity drain simulation
