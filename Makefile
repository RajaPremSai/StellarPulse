# Stellar Adaptive Liquidity Engine - Development Makefile

.PHONY: help setup build test clean deploy docker-up docker-down

# Default target
help:
	@echo "Stellar Adaptive Liquidity Engine - Development Commands"
	@echo ""
	@echo "Setup:"
	@echo "  setup          Setup development environment"
	@echo "  docker-up      Start all services with Docker"
	@echo "  docker-down    Stop all Docker services"
	@echo ""
	@echo "Build:"
	@echo "  build          Build all components"
	@echo "  build-contracts Build Soroban contracts"
	@echo "  build-backend  Build backend service"
	@echo "  build-frontend Build frontend application"
	@echo ""
	@echo "Test:"
	@echo "  test           Run all tests"
	@echo "  test-contracts Test Soroban contracts"
	@echo "  test-backend   Test backend service"
	@echo "  test-frontend  Test frontend application"
	@echo ""
	@echo "Deploy:"
	@echo "  deploy-testnet        Deploy contracts to Stellar testnet"
	@echo "  deploy-testnet-verify Verify testnet deployment"
	@echo "  deploy-testnet-smoke  Deploy to testnet with smoke tests"
	@echo "  deploy-mainnet        Deploy contracts to Stellar mainnet"
	@echo "  deploy-mainnet-smoke  Deploy to mainnet with smoke tests"
	@echo ""
	@echo "Configuration:"
	@echo "  config-generate-testnet Generate testnet configuration"
	@echo "  config-generate-mainnet Generate mainnet configuration"
	@echo "  config-validate         Validate configuration file"
	@echo ""
	@echo "Upgrades:"
	@echo "  upgrade-testnet         Upgrade testnet contracts"
	@echo "  upgrade-testnet-test    Test upgrade without executing"
	@echo "  upgrade-rollback-testnet Rollback testnet upgrade"
	@echo "  upgrade-mainnet         Upgrade mainnet contracts"
	@echo ""
	@echo "Testing:"
	@echo "  smoke-test-testnet      Run testnet smoke tests"
	@echo "  smoke-test-mainnet      Run mainnet smoke tests"
	@echo ""
	@echo "Maintenance:"
	@echo "  clean          Clean build artifacts"
	@echo "  logs           Show Docker logs"

# Setup
setup:
	@chmod +x scripts/*.sh
	@./scripts/setup-dev.sh

# Docker
docker-up:
	@docker-compose up -d
	@echo "Services started. Frontend: http://localhost:3000, Backend: http://localhost:3001"

docker-down:
	@docker-compose down

logs:
	@docker-compose logs -f

# Build
build: build-contracts build-backend build-frontend

build-contracts:
	@echo "Building Soroban contracts..."
	@cargo build --target wasm32-unknown-unknown --release

build-backend:
	@echo "Building backend..."
	@cd backend && npm run build

build-frontend:
	@echo "Building frontend..."
	@cd frontend && npm run build

# Test
test: test-contracts test-backend test-frontend

test-contracts:
	@./scripts/test-contracts.sh

test-backend:
	@./scripts/test-backend.sh

test-frontend:
	@./scripts/test-frontend.sh

# Deploy
deploy-testnet:
	@./scripts/deploy-enhanced.sh testnet

deploy-testnet-verify:
	@./scripts/deploy-enhanced.sh --verify-only testnet

deploy-testnet-smoke:
	@./scripts/deploy-enhanced.sh --smoke-tests testnet

deploy-mainnet:
	@./scripts/deploy-enhanced.sh mainnet

deploy-mainnet-smoke:
	@./scripts/deploy-enhanced.sh --smoke-tests mainnet

# Configuration Management
config-generate-testnet:
	@./scripts/deploy-config.sh generate testnet

config-generate-mainnet:
	@./scripts/deploy-config.sh generate mainnet

config-validate:
	@./scripts/deploy-config.sh validate backend/.env

# Contract Upgrades
upgrade-testnet:
	@./scripts/upgrade-contracts.sh testnet

upgrade-testnet-test:
	@./scripts/upgrade-contracts.sh --test-only testnet

upgrade-rollback-testnet:
	@./scripts/upgrade-contracts.sh --rollback testnet

upgrade-mainnet:
	@./scripts/upgrade-contracts.sh mainnet

# Smoke Tests
smoke-test-testnet:
	@./scripts/smoke-tests.sh testnet

smoke-test-mainnet:
	@./scripts/smoke-tests.sh mainnet

# Maintenance
clean:
	@echo "Cleaning build artifacts..."
	@cargo clean
	@rm -rf backend/dist
	@rm -rf frontend/dist
	@rm -rf backend/node_modules
	@rm -rf frontend/node_modules
	@docker-compose down -v
	@docker system prune -f