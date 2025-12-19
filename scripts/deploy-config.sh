#!/bin/bash

# Deployment Configuration Management Script
# Manages environment-specific configurations for different deployment targets

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration environments
ENVIRONMENTS=("development" "testnet" "mainnet")

# Default configuration values
DEFAULT_CONFIG=(
    "NODE_ENV=development"
    "LOG_LEVEL=info"
    "PORT=3001"
    "API_RATE_LIMIT=100"
    "METRICS_UPDATE_INTERVAL=60000"
    "DATABASE_URL=postgresql://stellar_user:stellar_password@localhost:5432/stellar_liquidity"
    "STELLAR_NETWORK=testnet"
    "HORIZON_URL=https://horizon-testnet.stellar.org"
    "SOROBAN_RPC_URL=https://soroban-testnet.stellar.org"
)

# Environment-specific overrides
declare -A TESTNET_CONFIG=(
    ["NODE_ENV"]="production"
    ["LOG_LEVEL"]="warn"
    ["STELLAR_NETWORK"]="testnet"
    ["HORIZON_URL"]="https://horizon-testnet.stellar.org"
    ["SOROBAN_RPC_URL"]="https://soroban-testnet.stellar.org"
    ["METRICS_UPDATE_INTERVAL"]="30000"
    ["API_RATE_LIMIT"]="200"
)

declare -A MAINNET_CONFIG=(
    ["NODE_ENV"]="production"
    ["LOG_LEVEL"]="error"
    ["STELLAR_NETWORK"]="mainnet"
    ["HORIZON_URL"]="https://horizon.stellar.org"
    ["SOROBAN_RPC_URL"]="https://soroban-mainnet.stellar.org"
    ["METRICS_UPDATE_INTERVAL"]="15000"
    ["API_RATE_LIMIT"]="500"
)

# Function to print colored output
print_status() {
    local color=$1
    local message=$2
    echo -e "${color}${message}${NC}"
}

# Function to validate environment name
validate_environment() {
    local env=$1
    for valid_env in "${ENVIRONMENTS[@]}"; do
        if [[ "$env" == "$valid_env" ]]; then
            return 0
        fi
    done
    return 1
}

# Function to generate configuration for environment
generate_config() {
    local environment=$1
    local output_file=$2
    
    print_status $BLUE "Generating configuration for environment: $environment"
    
    # Start with default configuration
    local config=()
    for item in "${DEFAULT_CONFIG[@]}"; do
        config+=("$item")
    done
    
    # Apply environment-specific overrides
    case $environment in
        "testnet")
            for key in "${!TESTNET_CONFIG[@]}"; do
                # Replace or add the configuration
                local found=false
                for i in "${!config[@]}"; do
                    if [[ "${config[$i]}" =~ ^${key}= ]]; then
                        config[$i]="${key}=${TESTNET_CONFIG[$key]}"
                        found=true
                        break
                    fi
                done
                if [[ "$found" == false ]]; then
                    config+=("${key}=${TESTNET_CONFIG[$key]}")
                fi
            done
            ;;
        "mainnet")
            for key in "${!MAINNET_CONFIG[@]}"; do
                # Replace or add the configuration
                local found=false
                for i in "${!config[@]}"; do
                    if [[ "${config[$i]}" =~ ^${key}= ]]; then
                        config[$i]="${key}=${MAINNET_CONFIG[$key]}"
                        found=true
                        break
                    fi
                done
                if [[ "$found" == false ]]; then
                    config+=("${key}=${MAINNET_CONFIG[$key]}")
                fi
            done
            ;;
    esac
    
    # Write configuration to file
    {
        echo "# Environment configuration for: $environment"
        echo "# Generated on: $(date)"
        echo "# DO NOT EDIT MANUALLY - Use deploy-config.sh to regenerate"
        echo ""
        
        for item in "${config[@]}"; do
            echo "$item"
        done
        
        echo ""
        echo "# Contract addresses (will be populated during deployment)"
        echo "INCENTIVE_MANAGER_CONTRACT="
        echo "GOVERNANCE_CONFIG_CONTRACT="
        echo ""
        echo "# Security configuration (set these manually)"
        echo "JWT_SECRET="
        echo "SIGNATURE_PRIVATE_KEY="
        
    } > "$output_file"
    
    print_status $GREEN "Configuration written to: $output_file"
}

# Function to backup existing configuration
backup_config() {
    local config_file=$1
    if [[ -f "$config_file" ]]; then
        local backup_file="${config_file}.backup.$(date +%Y%m%d_%H%M%S)"
        cp "$config_file" "$backup_file"
        print_status $YELLOW "Backed up existing configuration to: $backup_file"
    fi
}

# Function to validate configuration file
validate_config() {
    local config_file=$1
    
    print_status $BLUE "Validating configuration: $config_file"
    
    if [[ ! -f "$config_file" ]]; then
        print_status $RED "Configuration file not found: $config_file"
        return 1
    fi
    
    # Check for required variables
    local required_vars=("NODE_ENV" "PORT" "STELLAR_NETWORK" "HORIZON_URL" "SOROBAN_RPC_URL")
    local missing_vars=()
    
    for var in "${required_vars[@]}"; do
        if ! grep -q "^${var}=" "$config_file"; then
            missing_vars+=("$var")
        fi
    done
    
    if [[ ${#missing_vars[@]} -gt 0 ]]; then
        print_status $RED "Missing required configuration variables:"
        for var in "${missing_vars[@]}"; do
            echo "  - $var"
        done
        return 1
    fi
    
    # Check for empty critical values
    local critical_vars=("STELLAR_NETWORK" "HORIZON_URL" "SOROBAN_RPC_URL")
    for var in "${critical_vars[@]}"; do
        local value=$(grep "^${var}=" "$config_file" | cut -d'=' -f2-)
        if [[ -z "$value" ]]; then
            print_status $RED "Critical configuration variable is empty: $var"
            return 1
        fi
    done
    
    print_status $GREEN "Configuration validation passed"
    return 0
}

# Function to show configuration diff
show_config_diff() {
    local old_config=$1
    local new_config=$2
    
    if [[ -f "$old_config" && -f "$new_config" ]]; then
        print_status $BLUE "Configuration changes:"
        diff -u "$old_config" "$new_config" || true
    fi
}

# Function to set contract addresses
set_contract_addresses() {
    local config_file=$1
    local incentive_manager=$2
    local governance_config=$3
    
    print_status $BLUE "Updating contract addresses in configuration"
    
    # Use sed to update the contract addresses
    if [[ "$OSTYPE" == "darwin"* ]]; then
        # macOS
        sed -i '' "s/^INCENTIVE_MANAGER_CONTRACT=.*/INCENTIVE_MANAGER_CONTRACT=$incentive_manager/" "$config_file"
        sed -i '' "s/^GOVERNANCE_CONFIG_CONTRACT=.*/GOVERNANCE_CONFIG_CONTRACT=$governance_config/" "$config_file"
    else
        # Linux
        sed -i "s/^INCENTIVE_MANAGER_CONTRACT=.*/INCENTIVE_MANAGER_CONTRACT=$incentive_manager/" "$config_file"
        sed -i "s/^GOVERNANCE_CONFIG_CONTRACT=.*/GOVERNANCE_CONFIG_CONTRACT=$governance_config/" "$config_file"
    fi
    
    print_status $GREEN "Contract addresses updated successfully"
}

# Function to display usage
usage() {
    echo "Usage: $0 <command> [options]"
    echo ""
    echo "Commands:"
    echo "  generate <environment>     Generate configuration for environment"
    echo "  validate <config_file>     Validate configuration file"
    echo "  backup <config_file>       Backup configuration file"
    echo "  set-contracts <config_file> <incentive_manager> <governance_config>"
    echo "                            Update contract addresses in configuration"
    echo "  diff <old_config> <new_config>  Show configuration differences"
    echo ""
    echo "Environments: ${ENVIRONMENTS[*]}"
    echo ""
    echo "Examples:"
    echo "  $0 generate testnet"
    echo "  $0 validate backend/.env"
    echo "  $0 set-contracts backend/.env CDLZ... CBQH..."
}

# Main script logic
main() {
    if [[ $# -lt 1 ]]; then
        usage
        exit 1
    fi
    
    local command=$1
    shift
    
    case $command in
        "generate")
            if [[ $# -lt 1 ]]; then
                print_status $RED "Environment name required"
                usage
                exit 1
            fi
            
            local environment=$1
            if ! validate_environment "$environment"; then
                print_status $RED "Invalid environment: $environment"
                print_status $YELLOW "Valid environments: ${ENVIRONMENTS[*]}"
                exit 1
            fi
            
            local output_file="$PROJECT_ROOT/backend/.env.$environment"
            backup_config "$output_file"
            generate_config "$environment" "$output_file"
            validate_config "$output_file"
            ;;
            
        "validate")
            if [[ $# -lt 1 ]]; then
                print_status $RED "Configuration file path required"
                usage
                exit 1
            fi
            
            validate_config "$1"
            ;;
            
        "backup")
            if [[ $# -lt 1 ]]; then
                print_status $RED "Configuration file path required"
                usage
                exit 1
            fi
            
            backup_config "$1"
            ;;
            
        "set-contracts")
            if [[ $# -lt 3 ]]; then
                print_status $RED "Configuration file and contract addresses required"
                usage
                exit 1
            fi
            
            set_contract_addresses "$1" "$2" "$3"
            ;;
            
        "diff")
            if [[ $# -lt 2 ]]; then
                print_status $RED "Two configuration files required for diff"
                usage
                exit 1
            fi
            
            show_config_diff "$1" "$2"
            ;;
            
        *)
            print_status $RED "Unknown command: $command"
            usage
            exit 1
            ;;
    esac
}

# Run main function with all arguments
main "$@"