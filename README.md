# Stellar Adaptive Liquidity Incentive Engine

A production-grade protocol-level system that dynamically incentivizes liquidity providers on Stellar AMMs and the Stellar DEX based on real-time pool health metrics. Unlike traditional yield farming protocols, this system prioritizes payment reliability and cross-border settlement efficiency over speculative returns.

**Quick doc** - https://whimsical.com/stellarpulse-Lw8BpVK7Gk99f8HBk7kEZi@6HYTAunKLgTWHHYE5tP7RFLLXdHmJgCvrrr2V9AFGaopFqi

## 🌟 Key Features

### Dynamic Incentive System

- **Real-time Reward Calculation**: Pool health metrics updated every 60 seconds
- **Time-Weighted Bonuses**: Up to 25% additional rewards for long-term providers
- **Corridor Importance**: 1.5x-3x multipliers for critical payment corridors
- **Crisis Mode**: Automatic 80% reward increases during market stress

### Anti-Mercenary Protection

- **Pattern Recognition**: Detects short-term extractive behavior
- **Escalating Penalties**: 25-50% reward reductions for frequent withdrawals
- **Stability Bonuses**: 10% additional rewards for consistent liquidity
- **Transparent Calculations**: All penalty logic is auditable and explainable

### Stellar-Native Design

- **Soroban Smart Contracts**: Secure, efficient on-chain logic
- **Asset Integration**: Uses established Stellar assets (USDC, XLM, EURC)
- **Payment Focus**: Prioritizes corridors critical for cross-border payments
- **Network Integration**: Built on Stellar's payment-focused infrastructure

### Production-Ready Architecture

- **Hybrid Design**: Minimal on-chain logic with off-chain verification
- **Cryptographic Security**: All metrics cryptographically signed
- **Comprehensive Testing**: Unit, integration, and chaos engineering tests
- **Monitoring & Alerting**: Real-time system health and performance tracking

## 🏗️ Architecture

```
┌─────────────────┐    ┌──────────────────┐    ┌───────────────────┐
│  React Frontend │    │ Node.js Backend  │    │ Soroban Contracts │
│                 │    │                  │    │                   │
│ • Dashboard     │◄──►│ • REST API       │◄──►│ • IncentiveManager│
│ • Wallet UI     │    │ • Metrics Engine │    │ • GovernanceConfig│
│ • Pool Rankings │    │ • Stellar Indexer│    │                   │
└─────────────────┘    └──────────────────┘    └───────────────────┘
```

## 🚀 Quick Start

### Prerequisites

**Required Software:**

- **Rust 1.70+** with `wasm32-unknown-unknown` target
- **Node.js 18+** with npm
- **PostgreSQL 13+** (or Docker for containerized setup)
- **Stellar CLI** (latest version)
- **Git** for version control

**Optional:**

- **Docker & Docker Compose** for containerized development
- **Make** for simplified build commands

### Installation

1. **Install Stellar CLI:**

   ```bash
   # Via Cargo (recommended)
   cargo install --locked stellar-cli

   # Or download from GitHub releases
   # https://github.com/stellar/stellar-cli/releases
   ```

2. **Install Rust with WASM target:**

   ```bash
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
   rustup target add wasm32-unknown-unknown
   ```

3. **Verify installations:**
   ```bash
   stellar --version    # Should show latest version
   node --version       # Should be 18.x or higher
   cargo --version      # Should be 1.70 or higher
   ```

### Development Setup

#### Option 1: Automated Setup (Recommended)

```bash
# Clone the repository
git clone https://github.com/RajaPremSai/StellarPulse
cd StellarPulse

# Run automated setup
make setup
# OR
chmod +x scripts/*.sh && ./scripts/setup-dev.sh
```

#### Option 2: Manual Setup

```bash
# 1. Install dependencies
cd backend && npm install
cd ../frontend && npm install
cd ../demo && npm install

# 2. Setup environment files
cp backend/.env.example backend/.env.development
cp backend/.env.metrics.example backend/.env.metrics

# 3. Setup database
createdb stellar_liquidity
psql stellar_liquidity < database/init.sql

# 4. Build contracts
cd contracts
make build

# 5. Deploy to testnet
./scripts/deploy-testnet.sh
```

### Running the Application

#### Development Mode

```bash
# Start all services with Docker (easiest)
docker-compose up -d

# Or start services individually:

# 1. Start database (if not using Docker)
pg_ctl start

# 2. Start backend API server
cd backend && npm run dev

# 3. Start frontend development server
cd frontend && npm run dev

# 4. Start metrics engine (optional for development)
cd backend && npm run metrics:dev
```

#### Production Mode

```bash
# Build all components
make build

# Start production services
make start

# Or manually:
cd backend && npm run build && npm start
cd frontend && npm run build && npm run preview
```

### Accessing the Application

- **Frontend Dashboard**: http://localhost:3000
- **Backend API**: http://localhost:3001
- **API Documentation**: http://localhost:3001/api/v1/docs
- **Health Check**: http://localhost:3001/health
- **Database**: localhost:5432 (if running locally)

### Verification

```bash
# Run system health check
curl http://localhost:3001/health

# Test API endpoints
curl http://localhost:3001/api/v1/pools

# Run comprehensive tests
make test

# Run smoke tests
./scripts/smoke-tests.sh testnet
```

## 🧪 Testing

```bash
# Test all components
./scripts/test-contracts.sh
./scripts/test-backend.sh
./scripts/test-frontend.sh

# Or test individually
cd contracts/incentive-manager && cargo test
cd backend && npm test
cd frontend && npm run test
```

## 📁 Project Structure

```
stellar-adaptive-liquidity-engine/
├── contracts/                     # Soroban smart contracts
│   ├── incentive-manager/        # Main incentive logic contract
│   └── governance-config/        # Parameter management contract
├── backend/                      # Node.js/TypeScript backend services
│   ├── src/
│   │   ├── routes/              # API route handlers
│   │   ├── services/            # Business logic services
│   │   ├── middleware/          # Express middleware
│   │   └── utils/               # Utility functions
│   ├── logs/                    # Application logs
│   └── __tests__/               # Backend tests
├── frontend/                     # React/TypeScript dashboard
│   ├── src/
│   │   ├── components/          # React components
│   │   ├── pages/               # Page components
│   │   ├── hooks/               # Custom React hooks
│   │   └── utils/               # Frontend utilities
│   └── public/                  # Static assets
├── database/                     # Database schemas and migrations
│   ├── init.sql                 # Initial schema
│   └── migrations/              # Database migrations
├── demo/                        # Demo scenarios and presentation materials
│   ├── data/                    # Sample data generators
│   ├── scenarios/               # User journey simulations
│   ├── scripts/                 # Automated demo scripts
│   └── docs/                    # Demo documentation
├── docs/                        # Comprehensive documentation
│   ├── api/                     # API documentation and OpenAPI specs
│   ├── architecture/            # System architecture documentation
│   └── troubleshooting/         # Troubleshooting guides and FAQ
├── scripts/                     # Development and deployment scripts
│   ├── setup-dev.sh            # Development environment setup
│   ├── deploy-testnet.sh       # Testnet deployment
│   ├── deploy-enhanced.sh      # Production deployment
│   └── smoke-tests.sh          # System verification tests
└── target/                      # Rust build artifacts
```

## 🔧 Configuration

### Environment Variables

Copy `backend/.env.example` to `backend/.env` and configure:

```env
# Stellar Network
STELLAR_NETWORK=testnet
HORIZON_URL=https://horizon-testnet.stellar.org
SOROBAN_RPC_URL=https://soroban-testnet.stellar.org

# Contract Addresses (set after deployment)
INCENTIVE_MANAGER_CONTRACT=
GOVERNANCE_CONFIG_CONTRACT=

# Database
DATABASE_URL=postgresql://username:password@localhost:5432/stellar_liquidity
```

## 📊 Pool Health Metrics

The system calculates pool health using weighted metrics:

- **Liquidity Depth (40%)**: Total available liquidity
- **Trading Volume (30%)**: 24-hour trading activity
- **Price Stability (20%)**: Volatility measurements
- **Efficiency (10%)**: Average slippage rates

## 🎯 Reward Calculation

```
final_rate = base_rate × corridor_multiplier × health_multiplier × time_bonus × stability_bonus
```

Where:

- `corridor_multiplier`: 1.5x-3x for critical payment corridors
- `health_multiplier`: 0.5x-2x based on pool health score
- `time_bonus`: Up to 25% for long-term providers
- `stability_bonus`: 10% for consistent liquidity

## 🛡️ Security

- Reentrancy protection on all contract functions
- Cryptographic signature verification for metrics
- Multi-signature governance for parameter changes
- Comprehensive input validation and error handling

## 📄 License

MIT License - see [LICENSE](LICENSE) file for details.

## 🎬 Demo & Presentation

The project includes comprehensive demo materials for presentations and testing:

### Quick Demo

```bash
# Run complete presentation (15-20 minutes)
npm run demo:full

# Run specific user journey
npm run demo:scenario conservative

# Generate sample data for testing
npm run demo:data
```

### Demo Scenarios

1. **Conservative Provider**: Long-term USDC/XLM provider (18.2% APY)
2. **Active Trader**: Frequent adjustments with penalties (12.1% APY)
3. **Market Crisis**: Institutional provider during volatility (22.8% APY)
4. **Payment Focus**: EUR-USD corridor for remittances (28.5% APY)
5. **Mercenary Capital**: Short-term extraction attempts (-8.4% returns)

### Demo Setup

```bash
# Setup demo environment
cd demo
npm install
./setup-demo.sh  # Linux/Mac
setup-demo.bat   # Windows

# Available demo commands
npm run demo:full              # Complete presentation
npm run demo:scenario <name>   # Specific scenario
npm run demo:interactive       # Step-through mode
npm run generate:data          # Sample data generation
```

See [demo/README.md](demo/README.md) for detailed demo documentation.

## 📚 Documentation

### Core Documentation

- **[System Architecture](docs/architecture/system-overview.md)**: Comprehensive system design and component overview
- **[API Documentation](docs/api/openapi.yaml)**: Complete OpenAPI specification with examples
- **[Deployment Guide](DEPLOYMENT.md)**: Production deployment and configuration management
- **[Troubleshooting Guide](docs/troubleshooting/README.md)**: Common issues, diagnostics, and solutions

### Component Documentation

- **[Backend API](backend/README.md)**: REST API server documentation and testing
- **[Backend API Reference](backend/API.md)**: Detailed endpoint documentation with examples
- **[Database Schema](backend/DATABASE.md)**: Database design and optimization guide
- **[Contract Documentation](contracts/README.md)**: Soroban smart contract specifications

### Demo and Presentation

- **[Demo Guide](demo/README.md)**: Sample data, scenarios, and automated demos
- **[Demo Documentation](demo/docs/demo-documentation.md)**: Detailed demo scenarios and data structures

### Development Resources

- **[Test Documentation](TEST_DOCUMENTATION.md)**: Comprehensive testing strategy and results
- **[Development Scripts](scripts/README.md)**: Build, test, and deployment automation
- **[Configuration Examples](backend/.env.example)**: Environment configuration templates

## 🔧 Configuration

### Environment Variables

The system uses environment-specific configuration files:

```bash
# Development
backend/.env.development

# Testnet deployment
backend/.env.testnet

# Production deployment
backend/.env.mainnet
```

#### Core Configuration

```env
# Stellar Network Configuration
STELLAR_NETWORK=testnet
HORIZON_URL=https://horizon-testnet.stellar.org
SOROBAN_RPC_URL=https://soroban-testnet.stellar.org

# Contract Addresses (auto-populated after deployment)
INCENTIVE_MANAGER_CONTRACT=
GOVERNANCE_CONFIG_CONTRACT=

# Database Configuration
DATABASE_URL=postgresql://username:password@localhost:5432/stellar_liquidity

# API Configuration
PORT=3001
JWT_SECRET=your-secure-jwt-secret-here
API_RATE_LIMIT=100

# Metrics Configuration
METRICS_UPDATE_INTERVAL=60000
SIGNATURE_PRIVATE_KEY=your-signing-key-here
```

#### Security Configuration

```env
# Authentication
JWT_EXPIRES_IN=24h
BCRYPT_ROUNDS=12

# Rate Limiting
RATE_LIMIT_WINDOW=900000  # 15 minutes
RATE_LIMIT_MAX=100        # requests per window

# CORS Configuration
CORS_ORIGIN=http://localhost:3000
CORS_CREDENTIALS=true
```

### Configuration Management

```bash
# Generate configuration for environment
./scripts/deploy-config.sh generate testnet

# Validate configuration
./scripts/deploy-config.sh validate backend/.env.testnet

# Update contract addresses after deployment
./scripts/deploy-config.sh update-contracts testnet
```

## 🧪 Testing

### Test Suites

```bash
# Run all tests
make test

# Component-specific tests
./scripts/test-contracts.sh    # Soroban contract tests
./scripts/test-backend.sh      # Backend API and service tests
./scripts/test-frontend.sh     # Frontend component tests

# Integration tests
npm run test:integration

# Performance tests
npm run test:performance

# Security tests
npm run test:security
```

### Demo Testing

```bash
# Generate sample data
npm run demo:data

# Run demo scenarios
npm run demo:scenario conservative
npm run demo:scenario mercenary

# Full presentation demo
npm run demo:full

# Interactive demo mode
npm run demo:interactive
```

## 🚀 Deployment

### Quick Deployment

```bash
# Deploy to Stellar testnet
./scripts/deploy-enhanced.sh testnet

# Deploy to mainnet (requires confirmation)
./scripts/deploy-enhanced.sh mainnet

# Deploy with smoke tests
./scripts/deploy-enhanced.sh --smoke-tests testnet
```

### Deployment Verification

```bash
# Verify deployment integrity
./scripts/deploy-enhanced.sh --verify-only testnet

# Run comprehensive smoke tests
./scripts/smoke-tests.sh testnet

# Check system health
curl http://your-domain.com/health
```

## 🛡️ Security

### Security Features

- **Smart Contract Security**: Reentrancy protection, access controls, input validation
- **API Security**: JWT authentication, rate limiting, input sanitization
- **Data Security**: Cryptographic signatures, encrypted storage, audit logging
- **Network Security**: HTTPS/TLS, CORS configuration, security headers

### Security Best Practices

```bash
# Generate secure keys
openssl rand -base64 32  # JWT secret
stellar keys generate --network testnet  # Stellar keypair

# Rotate keys regularly
npm run keys:rotate

# Security audit
npm audit
cargo audit

# Penetration testing
npm run security:test
```

## 🆘 Support

### Documentation Resources

- **[Complete Documentation](docs/)**: Architecture, API, troubleshooting
- **[Demo Materials](demo/docs/)**: Presentation guides and sample scenarios
- **[Deployment Guide](DEPLOYMENT.md)**: Production deployment procedures
- **[Troubleshooting](docs/troubleshooting/README.md)**: Common issues and solutions

---

**Built for the Stellar ecosystem with ❤️**

_Empowering sustainable liquidity provision for global payments_
