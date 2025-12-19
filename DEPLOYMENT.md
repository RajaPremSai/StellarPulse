# Stellar Adaptive Liquidity Engine - Deployment Guide

This guide provides comprehensive instructions for deploying and managing the Stellar Adaptive Liquidity Engine across different environments.

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Environment Setup](#environment-setup)
3. [Configuration Management](#configuration-management)
4. [Deployment Process](#deployment-process)
5. [Contract Upgrades](#contract-upgrades)
6. [Monitoring and Health Checks](#monitoring-and-health-checks)
7. [Troubleshooting](#troubleshooting)
8. [Security Considerations](#security-considerations)

## Prerequisites

### System Requirements

- **Node.js**: Version 18.x or higher
- **Rust**: Latest stable version with `wasm32-unknown-unknown` target
- **Stellar CLI**: Latest version
- **PostgreSQL**: Version 13 or higher
- **Docker**: For containerized deployment (optional)
- **Git**: For version control

### Installation

1. **Install Stellar CLI**:

   ```bash
   # Install via cargo
   cargo install --locked stellar-cli

   # Or download from releases
   # https://github.com/stellar/stellar-cli/releases
   ```

2. **Install Rust and WASM target**:

   ```bash
   curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
   rustup target add wasm32-unknown-unknown
   ```

3. **Install Node.js dependencies**:
   ```bash
   cd backend && npm install
   cd ../frontend && npm install
   ```

## Environment Setup

### Supported Environments

- **Development**: Local development with testnet
- **Testnet**: Stellar testnet deployment
- **Mainnet**: Stellar mainnet production deployment

### Quick Setup

```bash
# Setup development environment
make setup

# Or manually
chmod +x scripts/*.sh
./scripts/setup-dev.sh
```

## Configuration Management

### Environment-Specific Configuration

The system uses environment-specific configuration files:

- `backend/.env.development` - Development settings
- `backend/.env.testnet` - Testnet deployment settings
- `backend/.env.mainnet` - Mainnet production settings

### Generate Configuration

```bash
# Generate configuration for specific environment
./scripts/deploy-config.sh generate testnet
./scripts/deploy-config.sh generate mainnet

# Validate configuration
./scripts/deploy-config.sh validate backend/.env.testnet
```

### Configuration Variables

#### Required Variables

| Variable          | Description           | Example                               |
| ----------------- | --------------------- | ------------------------------------- |
| `NODE_ENV`        | Environment mode      | `production`                          |
| `STELLAR_NETWORK` | Stellar network       | `testnet` or `mainnet`                |
| `HORIZON_URL`     | Horizon API endpoint  | `https://horizon-testnet.stellar.org` |
| `SOROBAN_RPC_URL` | Soroban RPC endpoint  | `https://soroban-testnet.stellar.org` |
| `DATABASE_URL`    | PostgreSQL connection | `postgresql://user:pass@host:5432/db` |

#### Security Variables (Set Manually)

| Variable                | Description         | Required |
| ----------------------- | ------------------- | -------- |
| `JWT_SECRET`            | JWT signing secret  | Yes      |
| `SIGNATURE_PRIVATE_KEY` | Metrics signing key | Yes      |

#### Contract Addresses (Auto-populated)

| Variable                     | Description                  |
| ---------------------------- | ---------------------------- |
| `INCENTIVE_MANAGER_CONTRACT` | IncentiveManager contract ID |
| `GOVERNANCE_CONFIG_CONTRACT` | GovernanceConfig contract ID |

## Deployment Process

### Testnet Deployment

```bash
# Full deployment with verification
./scripts/deploy-enhanced.sh testnet

# Deploy with smoke tests
./scripts/deploy-enhanced.sh --smoke-tests testnet

# Verify existing deployment
./scripts/deploy-enhanced.sh --verify-only testnet
```

### Mainnet Deployment

```bash
# Deploy to mainnet (requires manual confirmation)
./scripts/deploy-enhanced.sh mainnet

# Deploy with comprehensive testing
./scripts/deploy-enhanced.sh --smoke-tests mainnet
```

### Deployment Steps

1. **Prerequisites Check**: Validates tools and dependencies
2. **Network Setup**: Configures Stellar network connection
3. **Identity Setup**: Creates/funds deployer account
4. **Contract Build**: Compiles Soroban contracts
5. **Contract Deploy**: Deploys contracts to network
6. **Configuration Update**: Updates environment files
7. **Verification**: Verifies deployment integrity
8. **Smoke Tests**: Runs basic functionality tests (optional)

### Deployment Artifacts

After successful deployment:

- `.deployment-state.json` - Deployment metadata
- `backend/.env.<environment>` - Updated configuration
- `deployment.log` - Deployment log file

## Contract Upgrades

### Upgrade Strategies

1. **Deploy New**: Deploy new contract instances (default)
2. **In-Place**: Upgrade contracts in place (future feature)

### Upgrade Process

```bash
# Upgrade contracts on testnet
./scripts/upgrade-contracts.sh testnet

# Upgrade with specific strategy
./scripts/upgrade-contracts.sh --type deploy-new testnet

# Test upgrade without executing
./scripts/upgrade-contracts.sh --test-only testnet

# Rollback last upgrade
./scripts/upgrade-contracts.sh --rollback testnet
```

### Upgrade Safety

- **Automatic Backup**: Creates backup before upgrade
- **Pre-upgrade Tests**: Validates current deployment
- **Post-upgrade Tests**: Verifies upgrade success
- **Rollback Support**: Can revert to previous version

### Upgrade Artifacts

- `.upgrade-state.json` - Upgrade metadata
- `contract-backups/` - Contract and configuration backups
- `upgrade.log` - Upgrade log file

## Monitoring and Health Checks

### Health Check Endpoints

| Endpoint                   | Description                 |
| -------------------------- | --------------------------- |
| `/health`                  | Basic system health         |
| `/health/services`         | Detailed service status     |
| `/health/circuit-breakers` | Circuit breaker status      |
| `/health/degradation`      | Graceful degradation status |

### Deployment Monitoring

| Endpoint                            | Description             |
| ----------------------------------- | ----------------------- |
| `/api/v1/deployment/status`         | Deployment status       |
| `/api/v1/deployment/contracts`      | Contract information    |
| `/api/v1/deployment/verify`         | Deployment verification |
| `/api/v1/deployment/network-status` | Network connectivity    |

### Smoke Tests

```bash
# Run all smoke tests
./scripts/smoke-tests.sh testnet

# Run specific test
./scripts/smoke-tests.sh testnet --test contract-deployment

# Set custom timeout
./scripts/smoke-tests.sh testnet --timeout 60
```

### Available Smoke Tests

1. **Contract Deployment**: Verifies contract accessibility
2. **Configuration**: Validates configuration files
3. **Database**: Tests database connectivity
4. **Stellar Network**: Checks network endpoints
5. **Backend Service**: Tests API functionality
6. **Frontend Service**: Verifies frontend accessibility
7. **Contract Interaction**: Tests basic contract calls

## Troubleshooting

### Common Issues

#### 1. Contract Deployment Fails

```bash
# Check Stellar CLI configuration
stellar network ls

# Verify account funding
stellar keys show deployer-testnet

# Check network connectivity
curl -s https://soroban-testnet.stellar.org
```

#### 2. Configuration Issues

```bash
# Validate configuration
./scripts/deploy-config.sh validate backend/.env.testnet

# Regenerate configuration
./scripts/deploy-config.sh generate testnet
```

#### 3. Database Connection Issues

```bash
# Test database connectivity
psql $DATABASE_URL -c "SELECT 1;"

# Check Docker containers
docker ps | grep stellar-liquidity
```

#### 4. Network Connectivity Issues

```bash
# Test Horizon API
curl -s https://horizon-testnet.stellar.org

# Test Soroban RPC
curl -s -X POST https://soroban-testnet.stellar.org \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"getHealth"}'
```

### Deployment Verification

```bash
# Verify deployment integrity
curl -X POST http://localhost:3001/api/v1/deployment/verify

# Check system information
curl http://localhost:3001/api/v1/deployment/system-info
```

### Log Analysis

```bash
# View deployment logs
tail -f deployment.log

# View upgrade logs
tail -f upgrade.log

# View smoke test logs
tail -f smoke-tests.log

# View application logs
tail -f backend/logs/app.log
```

## Security Considerations

### Key Management

1. **Deployer Keys**: Store securely, use hardware wallets for mainnet
2. **Signing Keys**: Rotate regularly, use secure key storage
3. **JWT Secrets**: Use strong, unique secrets per environment

### Network Security

1. **HTTPS Only**: Always use HTTPS in production
2. **Rate Limiting**: Configure appropriate rate limits
3. **CORS**: Configure CORS for frontend domains only

### Contract Security

1. **Audit**: Audit contracts before mainnet deployment
2. **Testing**: Comprehensive testing on testnet
3. **Monitoring**: Monitor contract interactions

### Configuration Security

1. **Environment Variables**: Never commit secrets to version control
2. **Access Control**: Limit access to production configurations
3. **Backup Security**: Encrypt configuration backups

### Deployment Security

1. **Multi-signature**: Use multi-sig for critical operations
2. **Staged Deployment**: Deploy to testnet first
3. **Rollback Plan**: Always have rollback procedures ready

## Advanced Configuration

### Custom Network Configuration

```bash
# Add custom network
stellar network add \
  --global custom \
  --rpc-url https://custom-soroban.example.com \
  --network-passphrase "Custom Network ; 2024"

# Deploy to custom network
STELLAR_NETWORK=custom ./scripts/deploy-enhanced.sh custom
```

### Docker Deployment

```bash
# Start all services
make docker-up

# Deploy contracts in Docker environment
docker exec -it stellar-liquidity-backend \
  bash -c "cd .. && ./scripts/deploy-enhanced.sh testnet"
```

### CI/CD Integration

```yaml
# Example GitHub Actions workflow
name: Deploy to Testnet
on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - name: Setup Node.js
        uses: actions/setup-node@v3
        with:
          node-version: "18"
      - name: Install Stellar CLI
        run: cargo install --locked stellar-cli
      - name: Deploy to Testnet
        run: ./scripts/deploy-enhanced.sh --smoke-tests testnet
        env:
          JWT_SECRET: ${{ secrets.JWT_SECRET }}
          SIGNATURE_PRIVATE_KEY: ${{ secrets.SIGNATURE_PRIVATE_KEY }}
```

## Maintenance

### Regular Tasks

1. **Monitor Health**: Check health endpoints regularly
2. **Update Dependencies**: Keep dependencies updated
3. **Rotate Keys**: Rotate signing keys periodically
4. **Backup Configurations**: Create regular backups
5. **Review Logs**: Monitor application and deployment logs

### Upgrade Planning

1. **Test on Testnet**: Always test upgrades on testnet first
2. **Backup Before Upgrade**: Create backups before any upgrade
3. **Monitor After Upgrade**: Monitor system closely after upgrades
4. **Document Changes**: Document all configuration changes

### Performance Monitoring

1. **Database Performance**: Monitor query performance
2. **API Response Times**: Track API response times
3. **Contract Gas Usage**: Monitor contract execution costs
4. **Network Latency**: Monitor Stellar network connectivity

## Support

For deployment issues:

1. Check the troubleshooting section above
2. Review deployment logs
3. Run deployment verification
4. Check system health endpoints
5. Consult the project documentation

For additional support, please refer to the main project README or create an issue in the project repository.
