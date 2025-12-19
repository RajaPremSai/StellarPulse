# Troubleshooting Guide

This comprehensive troubleshooting guide covers common issues, diagnostic procedures, and solutions for the Stellar Adaptive Liquidity Engine.

## Table of Contents

1. [Quick Diagnostics](#quick-diagnostics)
2. [Common Issues](#common-issues)
3. [Component-Specific Troubleshooting](#component-specific-troubleshooting)
4. [Performance Issues](#performance-issues)
5. [Security Issues](#security-issues)
6. [Deployment Issues](#deployment-issues)
7. [FAQ](#frequently-asked-questions)
8. [Getting Help](#getting-help)

## Quick Diagnostics

### System Health Check

Run these commands to quickly assess system health:

```bash
# Check all services
curl http://localhost:3001/health

# Check API endpoints
curl http://localhost:3001/api/v1/stats

# Check database connectivity
npm run db:check

# Check contract deployment
npm run contracts:verify

# Run smoke tests
./scripts/smoke-tests.sh testnet
```

### Log Analysis

```bash
# View recent application logs
tail -f backend/logs/app.log

# Check deployment logs
tail -f deployment.log

# View contract interaction logs
tail -f backend/logs/contracts.log

# Check error logs only
grep "ERROR" backend/logs/app.log | tail -20
```

### Environment Validation

```bash
# Validate configuration
./scripts/deploy-config.sh validate backend/.env.development

# Check environment variables
npm run env:check

# Verify dependencies
npm run deps:check
```

## Common Issues

### 1. Application Won't Start

**Symptoms:**

- Server fails to start
- Port already in use errors
- Module not found errors

**Diagnostic Steps:**

```bash
# Check if port is in use
netstat -tulpn | grep :3001

# Verify Node.js version
node --version  # Should be 18+

# Check dependencies
npm list --depth=0

# Verify environment file
ls -la backend/.env*
```

**Solutions:**

```bash
# Kill process using port
sudo kill -9 $(lsof -t -i:3001)

# Reinstall dependencies
rm -rf node_modules package-lock.json
npm install

# Copy environment template
cp backend/.env.example backend/.env.development

# Update Node.js
nvm install 18
nvm use 18
```

### 2. Database Connection Issues

**Symptoms:**

- "Connection refused" errors
- Timeout errors
- Authentication failures

**Diagnostic Steps:**

```bash
# Test database connection
psql $DATABASE_URL -c "SELECT 1;"

# Check Docker containers
docker ps | grep postgres

# Verify database exists
psql $DATABASE_URL -c "\l"

# Check connection string format
echo $DATABASE_URL
```

**Solutions:**

```bash
# Start database container
docker-compose up -d database

# Create database
createdb stellar_liquidity

# Reset database
npm run db:reset

# Update connection string
export DATABASE_URL="postgresql://user:pass@localhost:5432/stellar_liquidity"
```

### 3. Contract Deployment Failures

**Symptoms:**

- Contract compilation errors
- Deployment transaction failures
- Network connectivity issues

**Diagnostic Steps:**

```bash
# Check Stellar CLI configuration
stellar network ls

# Verify account funding
stellar keys show deployer-testnet

# Test network connectivity
curl -s https://soroban-testnet.stellar.org

# Check contract compilation
cd contracts/incentive-manager && cargo check
```

**Solutions:**

```bash
# Fund deployer account
stellar keys fund deployer-testnet

# Rebuild contracts
cd contracts && make clean && make build

# Redeploy contracts
./scripts/deploy-testnet.sh

# Switch to different network
stellar network use testnet
```

### 4. Frontend Build Issues

**Symptoms:**

- Build failures
- TypeScript errors
- Missing dependencies

**Diagnostic Steps:**

```bash
# Check Node.js and npm versions
node --version && npm --version

# Verify dependencies
cd frontend && npm list

# Check TypeScript configuration
npx tsc --noEmit

# Test build process
npm run build
```

**Solutions:**

```bash
# Clear cache and reinstall
rm -rf node_modules .next package-lock.json
npm install

# Fix TypeScript errors
npm run type-check

# Update dependencies
npm update

# Use specific Node version
nvm use 18
```

### 5. API Response Issues

**Symptoms:**

- 500 Internal Server Error
- Timeout errors
- Incorrect data responses

**Diagnostic Steps:**

```bash
# Check API health
curl -v http://localhost:3001/health

# Test specific endpoints
curl http://localhost:3001/api/v1/pools

# Check rate limiting
curl -H "X-Forwarded-For: 1.2.3.4" http://localhost:3001/api/v1/pools

# Verify authentication
curl -H "Authorization: Bearer invalid-token" http://localhost:3001/api/v1/positions/GTEST...
```

**Solutions:**

```bash
# Restart API server
npm run dev

# Clear cache
npm run cache:clear

# Check database queries
npm run db:query "SELECT COUNT(*) FROM pools;"

# Update mock data
npm run data:refresh
```

## Component-Specific Troubleshooting

### Soroban Contracts

#### Contract Compilation Issues

```bash
# Install Rust and targets
rustup update
rustup target add wasm32-unknown-unknown

# Clean and rebuild
cd contracts/incentive-manager
cargo clean
cargo build --target wasm32-unknown-unknown --release

# Check for common issues
cargo clippy
```

#### Contract Deployment Issues

```bash
# Verify network configuration
stellar network ls
stellar network use testnet

# Check account balance
stellar keys show deployer-testnet

# Deploy with verbose output
stellar contract deploy \
  --wasm target/wasm32-unknown-unknown/release/incentive_manager.wasm \
  --source deployer-testnet \
  --network testnet \
  --verbose
```

#### Contract Interaction Issues

```bash
# Test contract calls
stellar contract invoke \
  --id $CONTRACT_ID \
  --source deployer-testnet \
  --network testnet \
  -- get_pool_info \
  --pool_id "test-pool"

# Check contract events
stellar events --start-ledger 1000000 --contract $CONTRACT_ID
```

### Backend Services

#### Metrics Engine Issues

```bash
# Check Stellar network connectivity
curl -s https://horizon-testnet.stellar.org/

# Verify metrics calculation
npm run metrics:test

# Check signing keys
npm run keys:verify

# Test metric submission
npm run metrics:submit --pool-id test-pool
```

#### Database Issues

```bash
# Check database schema
npm run db:schema

# Verify migrations
npm run db:migrate:status

# Test queries
npm run db:query "SELECT * FROM pools LIMIT 5;"

# Check indexes
npm run db:indexes
```

#### Caching Issues

```bash
# Clear all caches
npm run cache:clear

# Check cache statistics
npm run cache:stats

# Test cache operations
npm run cache:test

# Monitor cache hit rates
npm run cache:monitor
```

### Frontend Issues

#### Build and Development Issues

```bash
# Clear Next.js cache
rm -rf .next

# Check for TypeScript errors
npm run type-check

# Test component rendering
npm run test:components

# Check bundle size
npm run analyze
```

#### Wallet Integration Issues

```bash
# Check Freighter installation
window.freighter && console.log("Freighter available")

# Test wallet connection
npm run wallet:test

# Verify network configuration
console.log(await window.freighter.getNetwork())

# Check transaction signing
npm run transaction:test
```

## Performance Issues

### Slow API Responses

**Diagnostic Steps:**

```bash
# Check response times
curl -w "@curl-format.txt" -o /dev/null -s http://localhost:3001/api/v1/pools

# Monitor database queries
npm run db:slow-queries

# Check cache hit rates
npm run cache:stats

# Profile API endpoints
npm run profile:api
```

**Solutions:**

```bash
# Optimize database queries
npm run db:optimize

# Increase cache TTL
# Edit cache configuration in backend/src/middleware/cache.ts

# Add database indexes
npm run db:add-indexes

# Enable query caching
# Update database configuration
```

### High Memory Usage

**Diagnostic Steps:**

```bash
# Monitor memory usage
ps aux | grep node

# Check for memory leaks
npm run memory:profile

# Analyze heap dumps
npm run heap:analyze

# Monitor garbage collection
node --expose-gc --trace-gc app.js
```

**Solutions:**

```bash
# Increase Node.js memory limit
export NODE_OPTIONS="--max-old-space-size=4096"

# Optimize data structures
# Review large object allocations

# Implement streaming for large datasets
# Update API endpoints to use streaming responses

# Add memory monitoring
npm install clinic
clinic doctor -- node app.js
```

### Database Performance Issues

**Diagnostic Steps:**

```bash
# Check slow queries
SELECT query, mean_time, calls FROM pg_stat_statements ORDER BY mean_time DESC LIMIT 10;

# Analyze query plans
EXPLAIN ANALYZE SELECT * FROM pools WHERE health_score > 8000;

# Check index usage
SELECT schemaname, tablename, attname, n_distinct, correlation FROM pg_stats;

# Monitor connection pool
npm run db:pool-stats
```

**Solutions:**

```bash
# Add missing indexes
CREATE INDEX CONCURRENTLY idx_pools_health_score ON pools(health_score);

# Optimize queries
# Rewrite N+1 queries to use JOINs

# Increase connection pool size
# Update database configuration

# Implement read replicas
# Configure read/write splitting
```

## Security Issues

### Authentication Problems

**Symptoms:**

- JWT token validation failures
- Unauthorized access errors
- Session timeout issues

**Diagnostic Steps:**

```bash
# Verify JWT secret
echo $JWT_SECRET | wc -c  # Should be 32+ characters

# Test token generation
npm run auth:test-token

# Check token expiration
npm run auth:decode-token $TOKEN

# Verify middleware configuration
npm run auth:test-middleware
```

**Solutions:**

```bash
# Generate new JWT secret
export JWT_SECRET=$(openssl rand -base64 32)

# Update token expiration
# Edit JWT_EXPIRES_IN in environment

# Clear invalid tokens
npm run auth:clear-tokens

# Restart authentication service
npm run auth:restart
```

### Contract Security Issues

**Symptoms:**

- Unauthorized contract calls
- Signature verification failures
- Access control violations

**Diagnostic Steps:**

```bash
# Verify contract permissions
stellar contract invoke --id $CONTRACT_ID -- get_admin

# Check signature verification
npm run contracts:verify-signature

# Test access controls
npm run contracts:test-permissions

# Audit contract calls
stellar events --contract $CONTRACT_ID
```

**Solutions:**

```bash
# Update contract permissions
stellar contract invoke --id $CONTRACT_ID -- set_admin --new_admin $NEW_ADMIN

# Rotate signing keys
npm run keys:rotate

# Update access control lists
npm run contracts:update-acl

# Deploy security patches
./scripts/upgrade-contracts.sh testnet
```

## Deployment Issues

### Environment Configuration

**Common Problems:**

- Missing environment variables
- Incorrect network configuration
- Invalid contract addresses

**Solutions:**

```bash
# Validate all environments
./scripts/deploy-config.sh validate-all

# Generate missing configuration
./scripts/deploy-config.sh generate testnet

# Update contract addresses
./scripts/deploy-config.sh update-contracts

# Sync environment files
./scripts/deploy-config.sh sync
```

### Network Connectivity

**Diagnostic Steps:**

```bash
# Test Horizon API
curl -s https://horizon-testnet.stellar.org/

# Test Soroban RPC
curl -s -X POST https://soroban-testnet.stellar.org \
  -H "Content-Type: application/json" \
  -d '{"jsonrpc":"2.0","id":1,"method":"getHealth"}'

# Check DNS resolution
nslookup horizon-testnet.stellar.org

# Test network latency
ping horizon-testnet.stellar.org
```

**Solutions:**

```bash
# Use alternative endpoints
export HORIZON_URL="https://horizon-testnet.stellar.org"

# Configure proxy if needed
export HTTP_PROXY="http://proxy.example.com:8080"

# Update DNS settings
# Configure /etc/resolv.conf

# Use VPN if geo-blocked
# Configure VPN connection
```

### Docker Issues

**Common Problems:**

- Container startup failures
- Port conflicts
- Volume mounting issues

**Solutions:**

```bash
# Check container status
docker ps -a

# View container logs
docker logs stellar-liquidity-backend

# Restart containers
docker-compose down && docker-compose up -d

# Rebuild images
docker-compose build --no-cache

# Clean up Docker resources
docker system prune -a
```

## Frequently Asked Questions

### General Questions

**Q: What are the system requirements?**
A: Node.js 18+, Rust 1.70+, PostgreSQL 13+, Docker (optional). See [README.md](../../README.md) for detailed requirements.

**Q: How do I reset the entire system?**
A: Run `make clean && make setup` to reset all components to initial state.

**Q: Can I run this on Windows?**
A: Yes, but use WSL2 for best compatibility. Native Windows support is limited.

**Q: How do I backup my data?**
A: Use `npm run backup:create` for database and configuration backups.

### Development Questions

**Q: How do I add a new API endpoint?**
A: Add route in `backend/src/routes/`, implement handler, add tests, update OpenAPI spec.

**Q: How do I modify the reward calculation?**
A: Update `backend/src/services/reward-calculator.ts` and corresponding contract functions.

**Q: How do I add a new pool?**
A: Use the admin API or contract function `register_pool` with appropriate parameters.

**Q: How do I test contract changes?**
A: Deploy to testnet first, run integration tests, then deploy to mainnet.

### Deployment Questions

**Q: How do I deploy to production?**
A: Follow the deployment guide in [DEPLOYMENT.md](../../DEPLOYMENT.md) with mainnet configuration.

**Q: How do I upgrade contracts?**
A: Use `./scripts/upgrade-contracts.sh` with proper testing and backup procedures.

**Q: How do I monitor the system?**
A: Use health endpoints, log monitoring, and performance metrics dashboards.

**Q: How do I handle emergencies?**
A: Use circuit breaker endpoints to gracefully degrade functionality.

### Technical Questions

**Q: Why are rewards calculated off-chain?**
A: For gas efficiency and complex calculations while maintaining security through cryptographic verification.

**Q: How is data integrity ensured?**
A: Through cryptographic signatures, checksums, and comprehensive validation.

**Q: What happens if the metrics service fails?**
A: System uses last known good values and activates circuit breakers for graceful degradation.

**Q: How scalable is the system?**
A: Supports thousands of pools and providers with horizontal scaling capabilities.

### Security Questions

**Q: How are private keys managed?**
A: Use hardware security modules or secure key management services in production.

**Q: What audit procedures are recommended?**
A: Regular security audits, penetration testing, and code reviews before deployment.

**Q: How do I report security issues?**
A: Contact the security team privately before public disclosure.

**Q: What monitoring is recommended?**
A: Real-time alerting for anomalous behavior, failed transactions, and security events.

## Getting Help

### Documentation Resources

- [System Architecture](../architecture/system-overview.md)
- [API Documentation](../api/openapi.yaml)
- [Deployment Guide](../../DEPLOYMENT.md)
- [Demo Documentation](../../demo/docs/)

### Community Support

- **GitHub Issues**: Report bugs and feature requests
- **GitHub Discussions**: Community questions and discussions
- **Discord**: Real-time community support
- **Stack Overflow**: Technical questions with `stellar-liquidity` tag

### Professional Support

For production deployments and enterprise support:

- **Consulting Services**: Architecture review and optimization
- **Training Programs**: Developer training and best practices
- **SLA Support**: 24/7 monitoring and incident response
- **Custom Development**: Feature development and integration

### Diagnostic Tools

```bash
# Generate comprehensive diagnostic report
npm run diagnostics:full

# Export system configuration
npm run config:export

# Create support bundle
npm run support:bundle

# Run health check suite
npm run health:comprehensive
```

### Emergency Procedures

#### System Down

1. Check health endpoints
2. Review recent logs
3. Verify database connectivity
4. Check contract status
5. Activate circuit breakers if needed
6. Contact support team

#### Security Incident

1. Isolate affected components
2. Preserve logs and evidence
3. Activate incident response plan
4. Contact security team immediately
5. Document all actions taken
6. Conduct post-incident review

#### Data Corruption

1. Stop all write operations
2. Assess corruption extent
3. Restore from latest backup
4. Verify data integrity
5. Resume operations gradually
6. Update backup procedures

Remember: When in doubt, check the logs first, then consult this guide, and don't hesitate to ask for help!
