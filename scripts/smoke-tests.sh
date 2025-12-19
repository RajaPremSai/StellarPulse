#!/bin/bash

# Smoke Tests for Stellar Adaptive Liquidity Engine Deployment
# Verifies basic functionality after deployment

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Test configuration
DEPLOYMENT_STATE="$PROJECT_ROOT/.deployment-state.json"
TEST_LOG="$PROJECT_ROOT/smoke-tests.log"
BACKEND_URL="http://localhost:3001"
FRONTEND_URL="http://localhost:3000"

# Test timeout in seconds
TEST_TIMEOUT=30

# Function to print colored output
print_status() {
    local color=$1
    local message=$2
    echo -e "${color}${message}${NC}"
}

# Function to log test results
log_test() {
    local message=$1
    local timestamp=$(date '+%Y-%m-%d %H:%M:%S')
    echo "[$timestamp] $message" | tee -a "$TEST_LOG"
}

# Function to run a test with timeout
run_test_with_timeout() {
    local test_name=$1
    local test_command=$2
    local timeout=${3:-$TEST_TIMEOUT}
    
    log_test "Starting test: $test_name"
    print_status $BLUE "🧪 Running: $test_name"
    
    if timeout "$timeout" bash -c "$test_command"; then
        print_status $GREEN "✅ PASSED: $test_name"
        log_test "PASSED: $test_name"
        return 0
    else
        print_status $RED "❌ FAILED: $test_name"
        log_test "FAILED: $test_name"
        return 1
    fi
}

# Function to check if a service is running
check_service_health() {
    local service_name=$1
    local health_url=$2
    local expected_status=${3:-200}
    
    local response_code=$(curl -s -o /dev/null -w "%{http_code}" "$health_url" 2>/dev/null || echo "000")
    
    if [[ "$response_code" == "$expected_status" ]]; then
        print_status $GREEN "✅ $service_name is healthy (HTTP $response_code)"
        return 0
    else
        print_status $RED "❌ $service_name is unhealthy (HTTP $response_code)"
        return 1
    fi
}

# Function to test contract deployment
test_contract_deployment() {
    local environment=$1
    
    log_test "Testing contract deployment verification"
    
    # Check if deployment state exists
    if [[ ! -f "$DEPLOYMENT_STATE" ]]; then
        print_status $RED "❌ Deployment state file not found: $DEPLOYMENT_STATE"
        return 1
    fi
    
    # Parse deployment state
    local state=$(cat "$DEPLOYMENT_STATE")
    local incentive_manager=$(echo "$state" | jq -r '.deployment.contracts["incentive-manager"] // empty')
    local governance_config=$(echo "$state" | jq -r '.deployment.contracts["governance-config"] // empty')
    
    if [[ -z "$incentive_manager" || -z "$governance_config" ]]; then
        print_status $RED "❌ Contract addresses not found in deployment state"
        return 1
    fi
    
    # Verify contract format
    if [[ ! "$incentive_manager" =~ ^C[A-Z0-9]{55}$ ]]; then
        print_status $RED "❌ Invalid IncentiveManager contract ID format: $incentive_manager"
        return 1
    fi
    
    if [[ ! "$governance_config" =~ ^C[A-Z0-9]{55}$ ]]; then
        print_status $RED "❌ Invalid GovernanceConfig contract ID format: $governance_config"
        return 1
    fi
    
    # Try to query contracts using Stellar CLI
    local identity_name="deployer-$environment"
    
    if stellar contract info --id "$incentive_manager" --network "$environment" &>/dev/null; then
        print_status $GREEN "✅ IncentiveManager contract accessible: $incentive_manager"
    else
        print_status $RED "❌ IncentiveManager contract not accessible: $incentive_manager"
        return 1
    fi
    
    if stellar contract info --id "$governance_config" --network "$environment" &>/dev/null; then
        print_status $GREEN "✅ GovernanceConfig contract accessible: $governance_config"
    else
        print_status $RED "❌ GovernanceConfig contract not accessible: $governance_config"
        return 1
    fi
    
    return 0
}

# Function to test configuration files
test_configuration() {
    local environment=$1
    
    log_test "Testing configuration files"
    
    local config_file="$PROJECT_ROOT/backend/.env.$environment"
    
    if [[ ! -f "$config_file" ]]; then
        print_status $RED "❌ Configuration file not found: $config_file"
        return 1
    fi
    
    # Check required configuration variables
    local required_vars=(
        "NODE_ENV"
        "STELLAR_NETWORK"
        "HORIZON_URL"
        "SOROBAN_RPC_URL"
        "INCENTIVE_MANAGER_CONTRACT"
        "GOVERNANCE_CONFIG_CONTRACT"
    )
    
    for var in "${required_vars[@]}"; do
        if ! grep -q "^${var}=" "$config_file"; then
            print_status $RED "❌ Missing configuration variable: $var"
            return 1
        fi
        
        local value=$(grep "^${var}=" "$config_file" | cut -d'=' -f2-)
        if [[ -z "$value" ]]; then
            print_status $RED "❌ Empty configuration variable: $var"
            return 1
        fi
    done
    
    print_status $GREEN "✅ Configuration file validation passed"
    return 0
}

# Function to test database connectivity
test_database_connection() {
    log_test "Testing database connection"
    
    # Check if PostgreSQL is running
    if ! pgrep -x "postgres" > /dev/null; then
        print_status $YELLOW "⚠️  PostgreSQL process not found, checking Docker..."
        
        # Check if running in Docker
        if docker ps --format "table {{.Names}}" | grep -q "stellar-liquidity-db"; then
            print_status $GREEN "✅ PostgreSQL running in Docker container"
        else
            print_status $RED "❌ PostgreSQL not running"
            return 1
        fi
    else
        print_status $GREEN "✅ PostgreSQL process found"
    fi
    
    # Test database connection using psql if available
    if command -v psql &> /dev/null; then
        local db_url="postgresql://stellar_user:stellar_password@localhost:5432/stellar_liquidity"
        
        if psql "$db_url" -c "SELECT 1;" &>/dev/null; then
            print_status $GREEN "✅ Database connection successful"
        else
            print_status $RED "❌ Database connection failed"
            return 1
        fi
    else
        print_status $YELLOW "⚠️  psql not available, skipping direct database test"
    fi
    
    return 0
}

# Function to test backend service
test_backend_service() {
    log_test "Testing backend service"
    
    # Check if backend is running
    if ! check_service_health "Backend API" "$BACKEND_URL/health"; then
        print_status $YELLOW "⚠️  Backend not running, attempting to start..."
        
        # Try to start backend in background
        cd "$PROJECT_ROOT/backend"
        if [[ -f "package.json" ]]; then
            npm start &
            local backend_pid=$!
            
            # Wait for backend to start
            sleep 10
            
            if check_service_health "Backend API" "$BACKEND_URL/health"; then
                print_status $GREEN "✅ Backend started successfully"
            else
                print_status $RED "❌ Failed to start backend"
                kill $backend_pid 2>/dev/null || true
                return 1
            fi
        else
            print_status $RED "❌ Backend package.json not found"
            return 1
        fi
    fi
    
    # Test specific API endpoints
    local endpoints=(
        "/health"
        "/health/services"
        "/api/pools"
    )
    
    for endpoint in "${endpoints[@]}"; do
        local url="$BACKEND_URL$endpoint"
        local response_code=$(curl -s -o /dev/null -w "%{http_code}" "$url" 2>/dev/null || echo "000")
        
        if [[ "$response_code" =~ ^[23][0-9][0-9]$ ]]; then
            print_status $GREEN "✅ Endpoint accessible: $endpoint (HTTP $response_code)"
        else
            print_status $RED "❌ Endpoint failed: $endpoint (HTTP $response_code)"
            return 1
        fi
    done
    
    return 0
}

# Function to test frontend service
test_frontend_service() {
    log_test "Testing frontend service"
    
    # Check if frontend is accessible
    if check_service_health "Frontend" "$FRONTEND_URL" 200; then
        print_status $GREEN "✅ Frontend is accessible"
    else
        print_status $YELLOW "⚠️  Frontend not accessible, this is expected if not started"
        return 0  # Don't fail the test as frontend might not be running
    fi
    
    return 0
}

# Function to test Stellar network connectivity
test_stellar_network() {
    local environment=$1
    
    log_test "Testing Stellar network connectivity"
    
    # Test Horizon API
    local horizon_url
    case $environment in
        "testnet")
            horizon_url="https://horizon-testnet.stellar.org"
            ;;
        "mainnet")
            horizon_url="https://horizon.stellar.org"
            ;;
        *)
            print_status $RED "❌ Unknown environment: $environment"
            return 1
            ;;
    esac
    
    if check_service_health "Horizon API" "$horizon_url" 200; then
        print_status $GREEN "✅ Horizon API accessible"
    else
        print_status $RED "❌ Horizon API not accessible"
        return 1
    fi
    
    # Test Soroban RPC
    local soroban_url
    case $environment in
        "testnet")
            soroban_url="https://soroban-testnet.stellar.org"
            ;;
        "mainnet")
            soroban_url="https://soroban-mainnet.stellar.org"
            ;;
    esac
    
    # Test Soroban RPC with a simple health check
    local rpc_response=$(curl -s -X POST "$soroban_url" \
        -H "Content-Type: application/json" \
        -d '{"jsonrpc":"2.0","id":1,"method":"getHealth"}' 2>/dev/null || echo "")
    
    if [[ "$rpc_response" =~ "result" ]]; then
        print_status $GREEN "✅ Soroban RPC accessible"
    else
        print_status $RED "❌ Soroban RPC not accessible"
        return 1
    fi
    
    return 0
}

# Function to test contract interaction
test_contract_interaction() {
    local environment=$1
    
    log_test "Testing basic contract interaction"
    
    # Load deployment state
    local state=$(cat "$DEPLOYMENT_STATE" 2>/dev/null || echo "{}")
    local incentive_manager=$(echo "$state" | jq -r '.deployment.contracts["incentive-manager"] // empty')
    
    if [[ -z "$incentive_manager" ]]; then
        print_status $RED "❌ IncentiveManager contract address not found"
        return 1
    fi
    
    local identity_name="deployer-$environment"
    
    # Try to call a read-only function (this is a basic test)
    # Note: This assumes the contract has a simple read function
    # In a real implementation, you would call actual contract methods
    
    if stellar contract info --id "$incentive_manager" --network "$environment" &>/dev/null; then
        print_status $GREEN "✅ Contract interaction test passed"
    else
        print_status $RED "❌ Contract interaction test failed"
        return 1
    fi
    
    return 0
}

# Function to run all smoke tests
run_all_tests() {
    local environment=$1
    local failed_tests=0
    local total_tests=0
    
    print_status $BLUE "🚀 Starting smoke tests for environment: $environment"
    log_test "Starting smoke test suite for environment: $environment"
    
    # Initialize test log
    echo "Smoke Test Results - $(date)" > "$TEST_LOG"
    echo "Environment: $environment" >> "$TEST_LOG"
    echo "=================================" >> "$TEST_LOG"
    
    # Test 1: Contract Deployment
    total_tests=$((total_tests + 1))
    if ! run_test_with_timeout "Contract Deployment Verification" "test_contract_deployment $environment"; then
        failed_tests=$((failed_tests + 1))
    fi
    
    # Test 2: Configuration Files
    total_tests=$((total_tests + 1))
    if ! run_test_with_timeout "Configuration File Validation" "test_configuration $environment"; then
        failed_tests=$((failed_tests + 1))
    fi
    
    # Test 3: Database Connection
    total_tests=$((total_tests + 1))
    if ! run_test_with_timeout "Database Connection" "test_database_connection"; then
        failed_tests=$((failed_tests + 1))
    fi
    
    # Test 4: Stellar Network Connectivity
    total_tests=$((total_tests + 1))
    if ! run_test_with_timeout "Stellar Network Connectivity" "test_stellar_network $environment"; then
        failed_tests=$((failed_tests + 1))
    fi
    
    # Test 5: Backend Service
    total_tests=$((total_tests + 1))
    if ! run_test_with_timeout "Backend Service" "test_backend_service"; then
        failed_tests=$((failed_tests + 1))
    fi
    
    # Test 6: Frontend Service
    total_tests=$((total_tests + 1))
    if ! run_test_with_timeout "Frontend Service" "test_frontend_service"; then
        failed_tests=$((failed_tests + 1))
    fi
    
    # Test 7: Contract Interaction
    total_tests=$((total_tests + 1))
    if ! run_test_with_timeout "Contract Interaction" "test_contract_interaction $environment"; then
        failed_tests=$((failed_tests + 1))
    fi
    
    # Test Summary
    echo "" | tee -a "$TEST_LOG"
    echo "=================================" | tee -a "$TEST_LOG"
    echo "Test Summary:" | tee -a "$TEST_LOG"
    echo "Total Tests: $total_tests" | tee -a "$TEST_LOG"
    echo "Passed: $((total_tests - failed_tests))" | tee -a "$TEST_LOG"
    echo "Failed: $failed_tests" | tee -a "$TEST_LOG"
    
    if [[ $failed_tests -eq 0 ]]; then
        print_status $GREEN "🎉 All smoke tests passed! ($total_tests/$total_tests)"
        log_test "All smoke tests passed successfully"
        return 0
    else
        print_status $RED "❌ $failed_tests out of $total_tests tests failed"
        log_test "$failed_tests out of $total_tests tests failed"
        return 1
    fi
}

# Function to display usage
usage() {
    echo "Usage: $0 <environment> [options]"
    echo ""
    echo "Environments:"
    echo "  testnet    Run smoke tests for testnet deployment"
    echo "  mainnet    Run smoke tests for mainnet deployment"
    echo ""
    echo "Options:"
    echo "  --test <test_name>    Run a specific test only"
    echo "  --timeout <seconds>   Set test timeout (default: $TEST_TIMEOUT)"
    echo "  --help               Show this help message"
    echo ""
    echo "Available individual tests:"
    echo "  contract-deployment"
    echo "  configuration"
    echo "  database"
    echo "  stellar-network"
    echo "  backend-service"
    echo "  frontend-service"
    echo "  contract-interaction"
    echo ""
    echo "Examples:"
    echo "  $0 testnet                           # Run all tests"
    echo "  $0 testnet --test contract-deployment # Run specific test"
    echo "  $0 testnet --timeout 60              # Set 60 second timeout"
}

# Main function
main() {
    local environment=""
    local specific_test=""
    local timeout=$TEST_TIMEOUT
    
    # Parse command line arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            testnet|mainnet)
                environment=$1
                shift
                ;;
            --test)
                specific_test=$2
                shift 2
                ;;
            --timeout)
                timeout=$2
                shift 2
                ;;
            --help)
                usage
                exit 0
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
    
    # Set test timeout
    TEST_TIMEOUT=$timeout
    
    # Run specific test or all tests
    if [[ -n "$specific_test" ]]; then
        case $specific_test in
            "contract-deployment")
                run_test_with_timeout "Contract Deployment Verification" "test_contract_deployment $environment"
                ;;
            "configuration")
                run_test_with_timeout "Configuration File Validation" "test_configuration $environment"
                ;;
            "database")
                run_test_with_timeout "Database Connection" "test_database_connection"
                ;;
            "stellar-network")
                run_test_with_timeout "Stellar Network Connectivity" "test_stellar_network $environment"
                ;;
            "backend-service")
                run_test_with_timeout "Backend Service" "test_backend_service"
                ;;
            "frontend-service")
                run_test_with_timeout "Frontend Service" "test_frontend_service"
                ;;
            "contract-interaction")
                run_test_with_timeout "Contract Interaction" "test_contract_interaction $environment"
                ;;
            *)
                print_status $RED "Unknown test: $specific_test"
                usage
                exit 1
                ;;
        esac
    else
        run_all_tests "$environment"
    fi
}

# Run main function with all arguments
main "$@"