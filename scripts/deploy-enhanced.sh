#!/bin/bash

# Enhanced Stellar Testnet Deployment Script
# Provides comprehensive deployment with configuration management, verification, and rollback

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# Source configuration management
source "$SCRIPT_DIR/deploy-config.sh"

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Deployment configuration
DEPLOYMENT_LOG="$PROJECT_ROOT/deployment.log"
DEPLOYMENT_STATE="$PROJECT_ROOT/.deployment-state.json"
CONTRACTS_DIR="$PROJECT_ROOT/target/wasm32-unknown-unknown/release"

# Contract names and their WASM files
declare -A CONTRACTS=(
    ["incentive-manager"]="incentive_manager.wasm"
    ["governance-config"]="governance_config.wasm"
)

# Function to log deployment steps
log_deployment() {
    local message=$1
    local timestamp=$(date '+%Y-%m-%d %H:%M:%S')
    echo "[$timestamp] $message" | tee -a "$DEPLOYMENT_LOG"
}

# Function to save deployment state
save_deployment_state() {
    local state_file=$1
    local environment=$2
    local contracts_json=$3
    
    cat > "$state_file" << EOF
{
  "deployment": {
    "timestamp": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
    "environment": "$environment",
    "deployer": "$(stellar keys show deployer 2>/dev/null | head -1 || echo 'unknown')",
    "network": "$(stellar network ls | grep -E '^\*' | awk '{print $2}' || echo 'unknown')",
    "contracts": $contracts_json,
    "status": "completed"
  }
}
EOF
}

# Function to load previous deployment state
load_deployment_state() {
    local state_file=$1
    if [[ -f "$state_file" ]]; then
        cat "$state_file"
    else
        echo "{}"
    fi
}

# Function to check prerequisites
check_prerequisites() {
    log_deployment "Checking deployment prerequisites..."
    
    # Check Stellar CLI
    if ! command -v stellar &> /dev/null; then
        print_status $RED "❌ Stellar CLI not found. Please install it first."
        exit 1
    fi
    
    # Check Rust and Cargo
    if ! command -v cargo &> /dev/null; then
        print_status $RED "❌ Cargo not found. Please install Rust toolchain."
        exit 1
    fi
    
    # Check wasm32 target
    if ! rustup target list --installed | grep -q "wasm32-unknown-unknown"; then
        print_status $YELLOW "⚠️  Installing wasm32-unknown-unknown target..."
        rustup target add wasm32-unknown-unknown
    fi
    
    # Check soroban-cli version
    local stellar_version=$(stellar version 2>/dev/null || echo "unknown")
    log_deployment "Stellar CLI version: $stellar_version"
    
    print_status $GREEN "✅ Prerequisites check passed"
}

# Function to setup network configuration
setup_network() {
    local environment=$1
    
    log_deployment "Setting up network configuration for: $environment"
    
    case $environment in
        "testnet")
            stellar network add \
                --global testnet \
                --rpc-url https://soroban-testnet.stellar.org:443 \
                --network-passphrase "Test SDF Network ; September 2015" \
                2>/dev/null || true
            ;;
        "mainnet")
            stellar network add \
                --global mainnet \
                --rpc-url https://soroban-mainnet.stellar.org:443 \
                --network-passphrase "Public Global Stellar Network ; September 2015" \
                2>/dev/null || true
            ;;
        *)
            print_status $RED "❌ Unsupported network environment: $environment"
            exit 1
            ;;
    esac
    
    print_status $GREEN "✅ Network configuration completed"
}

# Function to setup deployer identity
setup_deployer() {
    local environment=$1
    local identity_name="deployer-$environment"
    
    log_deployment "Setting up deployer identity: $identity_name"
    
    # Generate deployer identity if it doesn't exist
    if ! stellar keys show "$identity_name" &> /dev/null; then
        print_status $YELLOW "🔑 Generating deployer identity: $identity_name"
        stellar keys generate --global "$identity_name" --network "$environment"
        
        # Fund the account for testnet
        if [[ "$environment" == "testnet" ]]; then
            print_status $BLUE "💰 Funding deployer account..."
            stellar keys fund "$identity_name" --network "$environment"
            
            # Wait for funding to complete
            sleep 5
        fi
    else
        print_status $GREEN "✅ Deployer identity already exists: $identity_name"
    fi
    
    # Verify account exists and has balance
    local account_info=$(stellar keys show "$identity_name" 2>/dev/null || echo "")
    if [[ -z "$account_info" ]]; then
        print_status $RED "❌ Failed to setup deployer identity"
        exit 1
    fi
    
    log_deployment "Deployer identity ready: $identity_name"
}

# Function to build contracts
build_contracts() {
    log_deployment "Building Soroban contracts..."
    
    cd "$PROJECT_ROOT"
    
    # Clean previous builds
    cargo clean
    
    # Build contracts
    print_status $BLUE "🔨 Building contracts..."
    cargo build --target wasm32-unknown-unknown --release
    
    # Verify WASM files exist
    for contract_name in "${!CONTRACTS[@]}"; do
        local wasm_file="$CONTRACTS_DIR/${CONTRACTS[$contract_name]}"
        if [[ ! -f "$wasm_file" ]]; then
            print_status $RED "❌ Contract WASM file not found: $wasm_file"
            exit 1
        fi
        
        local file_size=$(stat -f%z "$wasm_file" 2>/dev/null || stat -c%s "$wasm_file" 2>/dev/null || echo "0")
        log_deployment "Contract built: $contract_name ($file_size bytes)"
    done
    
    print_status $GREEN "✅ Contracts built successfully"
}

# Function to deploy a single contract
deploy_contract() {
    local contract_name=$1
    local wasm_file=$2
    local environment=$3
    local identity_name="deployer-$environment"
    
    log_deployment "Deploying contract: $contract_name"
    
    local full_wasm_path="$CONTRACTS_DIR/$wasm_file"
    if [[ ! -f "$full_wasm_path" ]]; then
        print_status $RED "❌ WASM file not found: $full_wasm_path"
        exit 1
    fi
    
    print_status $BLUE "📦 Deploying $contract_name..."
    
    # Deploy contract with retry logic
    local max_retries=3
    local retry_count=0
    local contract_id=""
    
    while [[ $retry_count -lt $max_retries ]]; do
        if contract_id=$(stellar contract deploy \
            --wasm "$full_wasm_path" \
            --source "$identity_name" \
            --network "$environment" 2>&1); then
            break
        else
            retry_count=$((retry_count + 1))
            print_status $YELLOW "⚠️  Deployment attempt $retry_count failed, retrying..."
            sleep $((retry_count * 2))
        fi
    done
    
    if [[ -z "$contract_id" ]]; then
        print_status $RED "❌ Failed to deploy $contract_name after $max_retries attempts"
        exit 1
    fi
    
    # Validate contract ID format
    if [[ ! "$contract_id" =~ ^C[A-Z0-9]{55}$ ]]; then
        print_status $RED "❌ Invalid contract ID format: $contract_id"
        exit 1
    fi
    
    log_deployment "Contract deployed successfully: $contract_name = $contract_id"
    print_status $GREEN "✅ $contract_name deployed: $contract_id"
    
    echo "$contract_id"
}

# Function to deploy all contracts
deploy_contracts() {
    local environment=$1
    
    log_deployment "Starting contract deployment for environment: $environment"
    
    local deployed_contracts=()
    local contracts_json="{"
    local first=true
    
    for contract_name in "${!CONTRACTS[@]}"; do
        local wasm_file="${CONTRACTS[$contract_name]}"
        local contract_id=$(deploy_contract "$contract_name" "$wasm_file" "$environment")
        
        deployed_contracts+=("$contract_name:$contract_id")
        
        if [[ "$first" == true ]]; then
            first=false
        else
            contracts_json+=","
        fi
        contracts_json+="\"$contract_name\":\"$contract_id\""
    done
    contracts_json+="}"
    
    # Save deployment state
    save_deployment_state "$DEPLOYMENT_STATE" "$environment" "$contracts_json"
    
    log_deployment "All contracts deployed successfully"
    return 0
}

# Function to update configuration with contract addresses
update_configuration() {
    local environment=$1
    local config_file="$PROJECT_ROOT/backend/.env.$environment"
    
    log_deployment "Updating configuration with contract addresses"
    
    # Load deployment state
    local state=$(load_deployment_state "$DEPLOYMENT_STATE")
    local incentive_manager=$(echo "$state" | jq -r '.deployment.contracts["incentive-manager"] // empty')
    local governance_config=$(echo "$state" | jq -r '.deployment.contracts["governance-config"] // empty')
    
    if [[ -z "$incentive_manager" || -z "$governance_config" ]]; then
        print_status $RED "❌ Contract addresses not found in deployment state"
        exit 1
    fi
    
    # Update configuration using deploy-config.sh
    "$SCRIPT_DIR/deploy-config.sh" set-contracts "$config_file" "$incentive_manager" "$governance_config"
    
    # Also update the main .env file if it exists
    local main_env="$PROJECT_ROOT/backend/.env"
    if [[ -f "$main_env" ]]; then
        "$SCRIPT_DIR/deploy-config.sh" set-contracts "$main_env" "$incentive_manager" "$governance_config"
    fi
    
    print_status $GREEN "✅ Configuration updated with contract addresses"
}

# Function to verify deployment
verify_deployment() {
    local environment=$1
    
    log_deployment "Verifying deployment..."
    
    # Load deployment state
    local state=$(load_deployment_state "$DEPLOYMENT_STATE")
    local incentive_manager=$(echo "$state" | jq -r '.deployment.contracts["incentive-manager"] // empty')
    local governance_config=$(echo "$state" | jq -r '.deployment.contracts["governance-config"] // empty')
    
    if [[ -z "$incentive_manager" || -z "$governance_config" ]]; then
        print_status $RED "❌ Contract addresses not found for verification"
        exit 1
    fi
    
    print_status $BLUE "🔍 Verifying contract deployments..."
    
    # Verify contracts exist on network
    local identity_name="deployer-$environment"
    
    for contract_name in "${!CONTRACTS[@]}"; do
        local contract_id=$(echo "$state" | jq -r ".deployment.contracts[\"$contract_name\"] // empty")
        
        if [[ -n "$contract_id" ]]; then
            # Try to get contract info
            if stellar contract info --id "$contract_id" --network "$environment" &>/dev/null; then
                print_status $GREEN "✅ Contract verified: $contract_name ($contract_id)"
            else
                print_status $RED "❌ Contract verification failed: $contract_name ($contract_id)"
                exit 1
            fi
        fi
    done
    
    log_deployment "Deployment verification completed successfully"
    print_status $GREEN "✅ All contracts verified successfully"
}

# Function to run smoke tests
run_smoke_tests() {
    local environment=$1
    
    log_deployment "Running smoke tests..."
    
    print_status $BLUE "🧪 Running deployment smoke tests..."
    
    # Run the smoke test script
    if [[ -f "$SCRIPT_DIR/smoke-tests.sh" ]]; then
        if "$SCRIPT_DIR/smoke-tests.sh" "$environment"; then
            print_status $GREEN "✅ Smoke tests passed"
        else
            print_status $RED "❌ Smoke tests failed"
            exit 1
        fi
    else
        print_status $YELLOW "⚠️  Smoke test script not found, skipping..."
    fi
}

# Function to display deployment summary
show_deployment_summary() {
    local environment=$1
    
    print_status $BLUE "📋 Deployment Summary"
    echo "=================================="
    
    # Load deployment state
    local state=$(load_deployment_state "$DEPLOYMENT_STATE")
    
    if [[ "$state" != "{}" ]]; then
        echo "Environment: $environment"
        echo "Timestamp: $(echo "$state" | jq -r '.deployment.timestamp // "unknown"')"
        echo "Deployer: $(echo "$state" | jq -r '.deployment.deployer // "unknown"')"
        echo "Network: $(echo "$state" | jq -r '.deployment.network // "unknown"')"
        echo ""
        echo "Deployed Contracts:"
        
        for contract_name in "${!CONTRACTS[@]}"; do
            local contract_id=$(echo "$state" | jq -r ".deployment.contracts[\"$contract_name\"] // \"not deployed\"")
            echo "  $contract_name: $contract_id"
        done
        
        echo ""
        echo "Configuration Files Updated:"
        echo "  backend/.env.$environment"
        echo "  backend/.env (if exists)"
        
        echo ""
        echo "Next Steps:"
        echo "  1. Start the backend service: cd backend && npm start"
        echo "  2. Run the frontend: cd frontend && npm run dev"
        echo "  3. Access the dashboard at: http://localhost:3000"
        echo "  4. Monitor health at: http://localhost:3001/health"
    else
        print_status $YELLOW "⚠️  No deployment state found"
    fi
    
    echo "=================================="
}

# Function to rollback deployment
rollback_deployment() {
    local environment=$1
    
    print_status $YELLOW "⚠️  Rolling back deployment..."
    log_deployment "Starting deployment rollback for environment: $environment"
    
    # Remove deployment state
    if [[ -f "$DEPLOYMENT_STATE" ]]; then
        local backup_state="$DEPLOYMENT_STATE.rollback.$(date +%Y%m%d_%H%M%S)"
        mv "$DEPLOYMENT_STATE" "$backup_state"
        log_deployment "Deployment state backed up to: $backup_state"
    fi
    
    # Reset configuration files
    local config_file="$PROJECT_ROOT/backend/.env.$environment"
    if [[ -f "$config_file" ]]; then
        "$SCRIPT_DIR/deploy-config.sh" set-contracts "$config_file" "" ""
        log_deployment "Configuration file reset: $config_file"
    fi
    
    print_status $GREEN "✅ Rollback completed"
}

# Function to display usage
usage() {
    echo "Usage: $0 [options] <environment>"
    echo ""
    echo "Environments:"
    echo "  testnet    Deploy to Stellar testnet"
    echo "  mainnet    Deploy to Stellar mainnet"
    echo ""
    echo "Options:"
    echo "  --verify-only     Only verify existing deployment"
    echo "  --smoke-tests     Run smoke tests after deployment"
    echo "  --rollback        Rollback the deployment"
    echo "  --summary         Show deployment summary"
    echo "  --help           Show this help message"
    echo ""
    echo "Examples:"
    echo "  $0 testnet                    # Deploy to testnet"
    echo "  $0 --verify-only testnet      # Verify testnet deployment"
    echo "  $0 --smoke-tests testnet      # Deploy and run smoke tests"
    echo "  $0 --rollback testnet         # Rollback testnet deployment"
    echo "  $0 --summary testnet          # Show deployment summary"
}

# Main deployment function
main() {
    local verify_only=false
    local run_smoke=false
    local do_rollback=false
    local show_summary=false
    local environment=""
    
    # Parse command line arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --verify-only)
                verify_only=true
                shift
                ;;
            --smoke-tests)
                run_smoke=true
                shift
                ;;
            --rollback)
                do_rollback=true
                shift
                ;;
            --summary)
                show_summary=true
                shift
                ;;
            --help)
                usage
                exit 0
                ;;
            testnet|mainnet)
                environment=$1
                shift
                ;;
            *)
                print_status $RED "Unknown option: $1"
                usage
                exit 1
                ;;
        esac
    done
    
    # Validate environment
    if [[ -z "$environment" ]]; then
        print_status $RED "Environment required"
        usage
        exit 1
    fi
    
    # Initialize deployment log
    log_deployment "Starting deployment process for environment: $environment"
    
    # Handle special operations
    if [[ "$show_summary" == true ]]; then
        show_deployment_summary "$environment"
        exit 0
    fi
    
    if [[ "$do_rollback" == true ]]; then
        rollback_deployment "$environment"
        exit 0
    fi
    
    # Check prerequisites
    check_prerequisites
    
    # Setup network and deployer
    setup_network "$environment"
    setup_deployer "$environment"
    
    if [[ "$verify_only" == true ]]; then
        verify_deployment "$environment"
        show_deployment_summary "$environment"
        exit 0
    fi
    
    # Generate configuration for environment
    "$SCRIPT_DIR/deploy-config.sh" generate "$environment"
    
    # Build and deploy contracts
    build_contracts
    deploy_contracts "$environment"
    
    # Update configuration with contract addresses
    update_configuration "$environment"
    
    # Verify deployment
    verify_deployment "$environment"
    
    # Run smoke tests if requested
    if [[ "$run_smoke" == true ]]; then
        run_smoke_tests "$environment"
    fi
    
    # Show deployment summary
    show_deployment_summary "$environment"
    
    log_deployment "Deployment completed successfully for environment: $environment"
    print_status $GREEN "🎉 Deployment completed successfully!"
}

# Run main function with all arguments
main "$@"