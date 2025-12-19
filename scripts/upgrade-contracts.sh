#!/bin/bash

# Contract Upgrade Management Script
# Handles safe contract upgrades with testing and rollback capabilities

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Upgrade configuration
UPGRADE_LOG="$PROJECT_ROOT/upgrade.log"
UPGRADE_STATE="$PROJECT_ROOT/.upgrade-state.json"
BACKUP_DIR="$PROJECT_ROOT/contract-backups"
CONTRACTS_DIR="$PROJECT_ROOT/target/wasm32-unknown-unknown/release"

# Contract upgrade mapping
declare -A CONTRACTS=(
    ["incentive-manager"]="incentive_manager.wasm"
    ["governance-config"]="governance_config.wasm"
)

# Function to print colored output
print_status() {
    local color=$1
    local message=$2
    echo -e "${color}${message}${NC}"
}

# Function to log upgrade steps
log_upgrade() {
    local message=$1
    local timestamp=$(date '+%Y-%m-%d %H:%M:%S')
    echo "[$timestamp] $message" | tee -a "$UPGRADE_LOG"
}

# Function to create backup directory
create_backup_dir() {
    if [[ ! -d "$BACKUP_DIR" ]]; then
        mkdir -p "$BACKUP_DIR"
        log_upgrade "Created backup directory: $BACKUP_DIR"
    fi
}

# Function to save upgrade state
save_upgrade_state() {
    local state_file=$1
    local environment=$2
    local upgrade_type=$3
    local contracts_json=$4
    local previous_contracts_json=$5
    
    cat > "$state_file" << EOF
{
  "upgrade": {
    "timestamp": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
    "environment": "$environment",
    "type": "$upgrade_type",
    "deployer": "$(stellar keys show deployer-$environment 2>/dev/null | head -1 || echo 'unknown')",
    "network": "$(stellar network ls | grep -E '^\*' | awk '{print $2}' || echo 'unknown')",
    "new_contracts": $contracts_json,
    "previous_contracts": $previous_contracts_json,
    "status": "completed",
    "backup_location": "$BACKUP_DIR/upgrade-$(date +%Y%m%d_%H%M%S)"
  }
}
EOF
}

# Function to load deployment state
load_deployment_state() {
    local deployment_state="$PROJECT_ROOT/.deployment-state.json"
    if [[ -f "$deployment_state" ]]; then
        cat "$deployment_state"
    else
        echo "{}"
    fi
}

# Function to backup current contracts
backup_contracts() {
    local environment=$1
    local backup_timestamp=$(date +%Y%m%d_%H%M%S)
    local backup_path="$BACKUP_DIR/upgrade-$backup_timestamp"
    
    create_backup_dir
    mkdir -p "$backup_path"
    
    log_upgrade "Creating contract backup at: $backup_path"
    
    # Load current deployment state
    local deployment_state=$(load_deployment_state)
    
    if [[ "$deployment_state" == "{}" ]]; then
        print_status $RED "❌ No deployment state found for backup"
        return 1
    fi
    
    # Save deployment state backup
    echo "$deployment_state" > "$backup_path/deployment-state.json"
    
    # Save current contract WASMs if they exist
    for contract_name in "${!CONTRACTS[@]}"; do
        local wasm_file="${CONTRACTS[$contract_name]}"
        local wasm_path="$CONTRACTS_DIR/$wasm_file"
        
        if [[ -f "$wasm_path" ]]; then
            cp "$wasm_path" "$backup_path/${contract_name}-previous.wasm"
            log_upgrade "Backed up WASM: $contract_name"
        fi
    done
    
    # Save configuration files
    local config_file="$PROJECT_ROOT/backend/.env.$environment"
    if [[ -f "$config_file" ]]; then
        cp "$config_file" "$backup_path/config-$environment.env"
        log_upgrade "Backed up configuration: $config_file"
    fi
    
    print_status $GREEN "✅ Backup completed: $backup_path"
    echo "$backup_path"
}

# Function to validate upgrade prerequisites
validate_upgrade_prerequisites() {
    local environment=$1
    
    log_upgrade "Validating upgrade prerequisites for environment: $environment"
    
    # Check if deployment state exists
    local deployment_state=$(load_deployment_state)
    if [[ "$deployment_state" == "{}" ]]; then
        print_status $RED "❌ No existing deployment found. Cannot upgrade."
        return 1
    fi
    
    # Check if contracts are built
    for contract_name in "${!CONTRACTS[@]}"; do
        local wasm_file="${CONTRACTS[$contract_name]}"
        local wasm_path="$CONTRACTS_DIR/$wasm_file"
        
        if [[ ! -f "$wasm_path" ]]; then
            print_status $RED "❌ Contract WASM not found: $wasm_path"
            print_status $YELLOW "Run 'cargo build --target wasm32-unknown-unknown --release' first"
            return 1
        fi
    done
    
    # Check if deployer identity exists
    local identity_name="deployer-$environment"
    if ! stellar keys show "$identity_name" &> /dev/null; then
        print_status $RED "❌ Deployer identity not found: $identity_name"
        return 1
    fi
    
    # Check network connectivity
    case $environment in
        "testnet")
            if ! curl -s "https://soroban-testnet.stellar.org" > /dev/null; then
                print_status $RED "❌ Cannot connect to Stellar testnet"
                return 1
            fi
            ;;
        "mainnet")
            if ! curl -s "https://soroban-mainnet.stellar.org" > /dev/null; then
                print_status $RED "❌ Cannot connect to Stellar mainnet"
                return 1
            fi
            ;;
    esac
    
    print_status $GREEN "✅ Upgrade prerequisites validated"
    return 0
}

# Function to run pre-upgrade tests
run_pre_upgrade_tests() {
    local environment=$1
    
    log_upgrade "Running pre-upgrade tests"
    print_status $BLUE "🧪 Running pre-upgrade tests..."
    
    # Run contract unit tests
    cd "$PROJECT_ROOT"
    if ! cargo test; then
        print_status $RED "❌ Contract unit tests failed"
        return 1
    fi
    
    # Run smoke tests on current deployment
    if [[ -f "$SCRIPT_DIR/smoke-tests.sh" ]]; then
        if ! "$SCRIPT_DIR/smoke-tests.sh" "$environment"; then
            print_status $RED "❌ Current deployment smoke tests failed"
            return 1
        fi
    fi
    
    print_status $GREEN "✅ Pre-upgrade tests passed"
    return 0
}

# Function to upgrade a single contract
upgrade_contract() {
    local contract_name=$1
    local wasm_file=$2
    local environment=$3
    local upgrade_type=$4
    
    log_upgrade "Upgrading contract: $contract_name (type: $upgrade_type)"
    
    local identity_name="deployer-$environment"
    local full_wasm_path="$CONTRACTS_DIR/$wasm_file"
    
    # Get current contract ID from deployment state
    local deployment_state=$(load_deployment_state)
    local current_contract_id=$(echo "$deployment_state" | jq -r ".deployment.contracts[\"$contract_name\"] // empty")
    
    if [[ -z "$current_contract_id" ]]; then
        print_status $RED "❌ Current contract ID not found for: $contract_name"
        return 1
    fi
    
    print_status $BLUE "📦 Upgrading $contract_name..."
    print_status $BLUE "   Current: $current_contract_id"
    
    local new_contract_id=""
    
    case $upgrade_type in
        "deploy-new")
            # Deploy new contract instance
            log_upgrade "Deploying new contract instance for: $contract_name"
            
            local max_retries=3
            local retry_count=0
            
            while [[ $retry_count -lt $max_retries ]]; do
                if new_contract_id=$(stellar contract deploy \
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
            
            if [[ -z "$new_contract_id" ]]; then
                print_status $RED "❌ Failed to deploy new contract: $contract_name"
                return 1
            fi
            ;;
            
        "in-place")
            # In-place upgrade (if supported by the contract)
            print_status $YELLOW "⚠️  In-place upgrades not yet implemented"
            print_status $YELLOW "    Falling back to deploy-new strategy"
            
            # Fall back to deploy-new
            return $(upgrade_contract "$contract_name" "$wasm_file" "$environment" "deploy-new")
            ;;
            
        *)
            print_status $RED "❌ Unknown upgrade type: $upgrade_type"
            return 1
            ;;
    esac
    
    # Validate new contract ID
    if [[ ! "$new_contract_id" =~ ^C[A-Z0-9]{55}$ ]]; then
        print_status $RED "❌ Invalid new contract ID format: $new_contract_id"
        return 1
    fi
    
    # Verify new contract is accessible
    if ! stellar contract info --id "$new_contract_id" --network "$environment" &>/dev/null; then
        print_status $RED "❌ New contract not accessible: $new_contract_id"
        return 1
    fi
    
    log_upgrade "Contract upgraded successfully: $contract_name = $new_contract_id"
    print_status $GREEN "✅ $contract_name upgraded: $new_contract_id"
    
    echo "$new_contract_id"
}

# Function to upgrade all contracts
upgrade_all_contracts() {
    local environment=$1
    local upgrade_type=$2
    
    log_upgrade "Starting contract upgrade for environment: $environment (type: $upgrade_type)"
    
    # Create backup first
    local backup_path=$(backup_contracts "$environment")
    
    # Load current deployment state
    local deployment_state=$(load_deployment_state)
    local previous_contracts=$(echo "$deployment_state" | jq -r '.deployment.contracts // {}')
    
    local upgraded_contracts=()
    local contracts_json="{"
    local first=true
    
    for contract_name in "${!CONTRACTS[@]}"; do
        local wasm_file="${CONTRACTS[$contract_name]}"
        local new_contract_id=$(upgrade_contract "$contract_name" "$wasm_file" "$environment" "$upgrade_type")
        
        if [[ $? -ne 0 ]]; then
            print_status $RED "❌ Failed to upgrade contract: $contract_name"
            return 1
        fi
        
        upgraded_contracts+=("$contract_name:$new_contract_id")
        
        if [[ "$first" == true ]]; then
            first=false
        else
            contracts_json+=","
        fi
        contracts_json+="\"$contract_name\":\"$new_contract_id\""
    done
    contracts_json+="}"
    
    # Save upgrade state
    save_upgrade_state "$UPGRADE_STATE" "$environment" "$upgrade_type" "$contracts_json" "$previous_contracts"
    
    # Update deployment state with new contract addresses
    local updated_deployment_state=$(echo "$deployment_state" | jq ".deployment.contracts = $contracts_json")
    echo "$updated_deployment_state" > "$PROJECT_ROOT/.deployment-state.json"
    
    log_upgrade "All contracts upgraded successfully"
    return 0
}

# Function to update configuration after upgrade
update_configuration_after_upgrade() {
    local environment=$1
    
    log_upgrade "Updating configuration after upgrade"
    
    # Load upgrade state
    local upgrade_state=$(cat "$UPGRADE_STATE")
    local incentive_manager=$(echo "$upgrade_state" | jq -r '.upgrade.new_contracts["incentive-manager"] // empty')
    local governance_config=$(echo "$upgrade_state" | jq -r '.upgrade.new_contracts["governance-config"] // empty')
    
    if [[ -z "$incentive_manager" || -z "$governance_config" ]]; then
        print_status $RED "❌ New contract addresses not found in upgrade state"
        return 1
    fi
    
    # Update configuration files
    local config_file="$PROJECT_ROOT/backend/.env.$environment"
    if [[ -f "$config_file" ]]; then
        "$SCRIPT_DIR/deploy-config.sh" set-contracts "$config_file" "$incentive_manager" "$governance_config"
    fi
    
    # Also update main .env file if it exists
    local main_env="$PROJECT_ROOT/backend/.env"
    if [[ -f "$main_env" ]]; then
        "$SCRIPT_DIR/deploy-config.sh" set-contracts "$main_env" "$incentive_manager" "$governance_config"
    fi
    
    print_status $GREEN "✅ Configuration updated with new contract addresses"
}

# Function to run post-upgrade tests
run_post_upgrade_tests() {
    local environment=$1
    
    log_upgrade "Running post-upgrade tests"
    print_status $BLUE "🧪 Running post-upgrade tests..."
    
    # Run smoke tests on upgraded deployment
    if [[ -f "$SCRIPT_DIR/smoke-tests.sh" ]]; then
        if ! "$SCRIPT_DIR/smoke-tests.sh" "$environment"; then
            print_status $RED "❌ Post-upgrade smoke tests failed"
            return 1
        fi
    fi
    
    # Run additional upgrade-specific tests
    # TODO: Add specific tests for upgrade scenarios
    
    print_status $GREEN "✅ Post-upgrade tests passed"
    return 0
}

# Function to rollback upgrade
rollback_upgrade() {
    local environment=$1
    
    print_status $YELLOW "⚠️  Rolling back contract upgrade..."
    log_upgrade "Starting upgrade rollback for environment: $environment"
    
    # Load upgrade state
    if [[ ! -f "$UPGRADE_STATE" ]]; then
        print_status $RED "❌ No upgrade state found for rollback"
        return 1
    fi
    
    local upgrade_state=$(cat "$UPGRADE_STATE")
    local previous_contracts=$(echo "$upgrade_state" | jq -r '.upgrade.previous_contracts // {}')
    local backup_location=$(echo "$upgrade_state" | jq -r '.upgrade.backup_location // ""')
    
    if [[ "$previous_contracts" == "{}" ]]; then
        print_status $RED "❌ No previous contract addresses found for rollback"
        return 1
    fi
    
    # Restore deployment state
    if [[ -n "$backup_location" && -f "$backup_location/deployment-state.json" ]]; then
        cp "$backup_location/deployment-state.json" "$PROJECT_ROOT/.deployment-state.json"
        log_upgrade "Deployment state restored from backup"
    fi
    
    # Restore configuration files
    local config_file="$PROJECT_ROOT/backend/.env.$environment"
    if [[ -n "$backup_location" && -f "$backup_location/config-$environment.env" ]]; then
        cp "$backup_location/config-$environment.env" "$config_file"
        log_upgrade "Configuration restored from backup: $config_file"
    fi
    
    # Mark upgrade as rolled back
    local rollback_state=$(echo "$upgrade_state" | jq '.upgrade.status = "rolled_back" | .upgrade.rollback_timestamp = "'$(date -u +%Y-%m-%dT%H:%M:%SZ)'"')
    echo "$rollback_state" > "$UPGRADE_STATE"
    
    print_status $GREEN "✅ Rollback completed"
    log_upgrade "Upgrade rollback completed successfully"
}

# Function to show upgrade summary
show_upgrade_summary() {
    local environment=$1
    
    print_status $BLUE "📋 Upgrade Summary"
    echo "=================================="
    
    if [[ -f "$UPGRADE_STATE" ]]; then
        local upgrade_state=$(cat "$UPGRADE_STATE")
        
        echo "Environment: $environment"
        echo "Timestamp: $(echo "$upgrade_state" | jq -r '.upgrade.timestamp // "unknown"')"
        echo "Type: $(echo "$upgrade_state" | jq -r '.upgrade.type // "unknown"')"
        echo "Status: $(echo "$upgrade_state" | jq -r '.upgrade.status // "unknown"')"
        echo "Deployer: $(echo "$upgrade_state" | jq -r '.upgrade.deployer // "unknown"')"
        echo ""
        
        echo "Previous Contracts:"
        echo "$upgrade_state" | jq -r '.upgrade.previous_contracts | to_entries[] | "  \(.key): \(.value)"'
        echo ""
        
        echo "New Contracts:"
        echo "$upgrade_state" | jq -r '.upgrade.new_contracts | to_entries[] | "  \(.key): \(.value)"'
        echo ""
        
        local backup_location=$(echo "$upgrade_state" | jq -r '.upgrade.backup_location // ""')
        if [[ -n "$backup_location" ]]; then
            echo "Backup Location: $backup_location"
        fi
    else
        print_status $YELLOW "⚠️  No upgrade state found"
    fi
    
    echo "=================================="
}

# Function to display usage
usage() {
    echo "Usage: $0 [options] <environment>"
    echo ""
    echo "Environments:"
    echo "  testnet    Upgrade contracts on Stellar testnet"
    echo "  mainnet    Upgrade contracts on Stellar mainnet"
    echo ""
    echo "Options:"
    echo "  --type <upgrade_type>    Upgrade type (deploy-new, in-place)"
    echo "  --rollback              Rollback the last upgrade"
    echo "  --summary               Show upgrade summary"
    echo "  --test-only             Run tests without upgrading"
    echo "  --skip-tests            Skip pre/post upgrade tests"
    echo "  --help                  Show this help message"
    echo ""
    echo "Upgrade Types:"
    echo "  deploy-new    Deploy new contract instances (default)"
    echo "  in-place      Upgrade contracts in place (if supported)"
    echo ""
    echo "Examples:"
    echo "  $0 testnet                        # Upgrade with deploy-new strategy"
    echo "  $0 --type in-place testnet        # Upgrade in place"
    echo "  $0 --rollback testnet             # Rollback last upgrade"
    echo "  $0 --summary testnet              # Show upgrade summary"
    echo "  $0 --test-only testnet            # Run tests only"
}

# Main upgrade function
main() {
    local upgrade_type="deploy-new"
    local do_rollback=false
    local show_summary=false
    local test_only=false
    local skip_tests=false
    local environment=""
    
    # Parse command line arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --type)
                upgrade_type=$2
                shift 2
                ;;
            --rollback)
                do_rollback=true
                shift
                ;;
            --summary)
                show_summary=true
                shift
                ;;
            --test-only)
                test_only=true
                shift
                ;;
            --skip-tests)
                skip_tests=true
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
    
    # Initialize upgrade log
    log_upgrade "Starting upgrade process for environment: $environment"
    
    # Handle special operations
    if [[ "$show_summary" == true ]]; then
        show_upgrade_summary "$environment"
        exit 0
    fi
    
    if [[ "$do_rollback" == true ]]; then
        rollback_upgrade "$environment"
        exit 0
    fi
    
    # Validate prerequisites
    if ! validate_upgrade_prerequisites "$environment"; then
        exit 1
    fi
    
    # Run pre-upgrade tests
    if [[ "$skip_tests" == false ]]; then
        if ! run_pre_upgrade_tests "$environment"; then
            exit 1
        fi
    fi
    
    # Exit if test-only mode
    if [[ "$test_only" == true ]]; then
        print_status $GREEN "✅ Test-only mode completed successfully"
        exit 0
    fi
    
    # Perform upgrade
    if ! upgrade_all_contracts "$environment" "$upgrade_type"; then
        print_status $RED "❌ Upgrade failed"
        exit 1
    fi
    
    # Update configuration
    update_configuration_after_upgrade "$environment"
    
    # Run post-upgrade tests
    if [[ "$skip_tests" == false ]]; then
        if ! run_post_upgrade_tests "$environment"; then
            print_status $RED "❌ Post-upgrade tests failed. Consider rollback."
            exit 1
        fi
    fi
    
    # Show upgrade summary
    show_upgrade_summary "$environment"
    
    log_upgrade "Upgrade completed successfully for environment: $environment"
    print_status $GREEN "🎉 Contract upgrade completed successfully!"
}

# Run main function with all arguments
main "$@"