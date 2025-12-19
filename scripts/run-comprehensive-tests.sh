#!/bin/bash

# Comprehensive Test Runner for Stellar Adaptive Liquidity Engine
# This script runs all test categories and generates comprehensive reports

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Test results tracking
BACKEND_TESTS_PASSED=0
FRONTEND_TESTS_PASSED=0
CONTRACT_TESTS_PASSED=0
TOTAL_FAILURES=0

echo -e "${BLUE}🚀 Starting Comprehensive Test Suite for Stellar Adaptive Liquidity Engine${NC}"
echo "=================================================================="

# Function to print section headers
print_section() {
    echo -e "\n${BLUE}📋 $1${NC}"
    echo "----------------------------------------"
}

# Function to handle test results
handle_test_result() {
    local test_name=$1
    local exit_code=$2
    
    if [ $exit_code -eq 0 ]; then
        echo -e "${GREEN}✅ $test_name PASSED${NC}"
        return 0
    else
        echo -e "${RED}❌ $test_name FAILED${NC}"
        TOTAL_FAILURES=$((TOTAL_FAILURES + 1))
        return 1
    fi
}

# Create test results directory
mkdir -p test-results
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
RESULTS_DIR="test-results/comprehensive_${TIMESTAMP}"
mkdir -p "$RESULTS_DIR"

print_section "Backend Tests"

# Backend Unit and Integration Tests
echo "Running backend unit and integration tests..."
cd backend
if npm test -- --coverage --json --outputFile="../$RESULTS_DIR/backend-results.json" > "../$RESULTS_DIR/backend-output.log" 2>&1; then
    BACKEND_TESTS_PASSED=$((BACKEND_TESTS_PASSED + 1))
    handle_test_result "Backend Unit/Integration Tests" 0
else
    handle_test_result "Backend Unit/Integration Tests" 1
fi

# Backend E2E Tests
echo "Running backend E2E tests..."
if npm run test:e2e > "../$RESULTS_DIR/backend-e2e-output.log" 2>&1; then
    BACKEND_TESTS_PASSED=$((BACKEND_TESTS_PASSED + 1))
    handle_test_result "Backend E2E Tests" 0
else
    handle_test_result "Backend E2E Tests" 1
fi

# Backend Security Tests
echo "Running backend security tests..."
if npm run test:security > "../$RESULTS_DIR/backend-security-output.log" 2>&1; then
    BACKEND_TESTS_PASSED=$((BACKEND_TESTS_PASSED + 1))
    handle_test_result "Backend Security Tests" 0
else
    handle_test_result "Backend Security Tests" 1
fi

# Backend Load Tests
echo "Running backend load tests..."
if npm run test:load > "../$RESULTS_DIR/backend-load-output.log" 2>&1; then
    BACKEND_TESTS_PASSED=$((BACKEND_TESTS_PASSED + 1))
    handle_test_result "Backend Load Tests" 0
else
    handle_test_result "Backend Load Tests" 1
fi

# Backend Performance Tests
echo "Running backend performance tests..."
if npm run test:performance > "../$RESULTS_DIR/backend-performance-output.log" 2>&1; then
    BACKEND_TESTS_PASSED=$((BACKEND_TESTS_PASSED + 1))
    handle_test_result "Backend Performance Tests" 0
else
    handle_test_result "Backend Performance Tests" 1
fi

cd ..

print_section "Frontend Tests"

# Frontend Tests
echo "Running frontend tests with coverage..."
cd frontend
if npm run test:coverage > "../$RESULTS_DIR/frontend-output.log" 2>&1; then
    FRONTEND_TESTS_PASSED=$((FRONTEND_TESTS_PASSED + 1))
    handle_test_result "Frontend Unit Tests" 0
else
    handle_test_result "Frontend Unit Tests" 1
fi

# Frontend E2E Tests
echo "Running frontend E2E tests..."
if npm run test:e2e > "../$RESULTS_DIR/frontend-e2e-output.log" 2>&1; then
    FRONTEND_TESTS_PASSED=$((FRONTEND_TESTS_PASSED + 1))
    handle_test_result "Frontend E2E Tests" 0
else
    handle_test_result "Frontend E2E Tests" 1
fi

cd ..

print_section "Contract Tests"

# Contract Unit Tests
echo "Running contract unit tests..."
cd contracts/incentive-manager
if cargo test --lib > "../../$RESULTS_DIR/contract-unit-output.log" 2>&1; then
    CONTRACT_TESTS_PASSED=$((CONTRACT_TESTS_PASSED + 1))
    handle_test_result "Contract Unit Tests" 0
else
    handle_test_result "Contract Unit Tests" 1
fi

# Contract Integration Tests
echo "Running contract integration tests..."
if cargo test --test integration_test > "../../$RESULTS_DIR/contract-integration-output.log" 2>&1; then
    CONTRACT_TESTS_PASSED=$((CONTRACT_TESTS_PASSED + 1))
    handle_test_result "Contract Integration Tests" 0
else
    handle_test_result "Contract Integration Tests" 1
fi

# Contract Gas Optimization Tests
echo "Running contract gas optimization tests..."
if cargo test --release --test gas-optimization > "../../$RESULTS_DIR/contract-gas-output.log" 2>&1; then
    CONTRACT_TESTS_PASSED=$((CONTRACT_TESTS_PASSED + 1))
    handle_test_result "Contract Gas Optimization Tests" 0
else
    handle_test_result "Contract Gas Optimization Tests" 1
fi

# Contract Security Tests
echo "Running contract security tests..."
if cargo test --test security-tests > "../../$RESULTS_DIR/contract-security-output.log" 2>&1; then
    CONTRACT_TESTS_PASSED=$((CONTRACT_TESTS_PASSED + 1))
    handle_test_result "Contract Security Tests" 0
else
    handle_test_result "Contract Security Tests" 1
fi

cd ../..

# Governance Config Contract Tests
echo "Running governance config contract tests..."
cd contracts/governance-config
if cargo test > "../../$RESULTS_DIR/governance-contract-output.log" 2>&1; then
    CONTRACT_TESTS_PASSED=$((CONTRACT_TESTS_PASSED + 1))
    handle_test_result "Governance Contract Tests" 0
else
    handle_test_result "Governance Contract Tests" 1
fi

cd ../..

print_section "Coverage Report Generation"

# Generate combined coverage report
echo "Generating comprehensive coverage report..."

# Copy coverage files to results directory
if [ -d "backend/coverage" ]; then
    cp -r backend/coverage "$RESULTS_DIR/backend-coverage"
    echo "✅ Backend coverage report copied"
fi

if [ -d "frontend/coverage" ]; then
    cp -r frontend/coverage "$RESULTS_DIR/frontend-coverage"
    echo "✅ Frontend coverage report copied"
fi

# Generate summary report
cat > "$RESULTS_DIR/test-summary.md" << EOF
# Comprehensive Test Results Summary

**Test Run:** $(date)
**Duration:** $(date -d @$(($(date +%s) - START_TIME)) -u +%H:%M:%S) (if START_TIME was set)

## Test Results Overview

### Backend Tests
- Unit/Integration Tests: $([ $BACKEND_TESTS_PASSED -ge 1 ] && echo "✅ PASSED" || echo "❌ FAILED")
- E2E Tests: $([ $BACKEND_TESTS_PASSED -ge 2 ] && echo "✅ PASSED" || echo "❌ FAILED")
- Security Tests: $([ $BACKEND_TESTS_PASSED -ge 3 ] && echo "✅ PASSED" || echo "❌ FAILED")
- Load Tests: $([ $BACKEND_TESTS_PASSED -ge 4 ] && echo "✅ PASSED" || echo "❌ FAILED")
- Performance Tests: $([ $BACKEND_TESTS_PASSED -ge 5 ] && echo "✅ PASSED" || echo "❌ FAILED")

### Frontend Tests
- Unit Tests: $([ $FRONTEND_TESTS_PASSED -ge 1 ] && echo "✅ PASSED" || echo "❌ FAILED")
- E2E Tests: $([ $FRONTEND_TESTS_PASSED -ge 2 ] && echo "✅ PASSED" || echo "❌ FAILED")

### Contract Tests
- Unit Tests: $([ $CONTRACT_TESTS_PASSED -ge 1 ] && echo "✅ PASSED" || echo "❌ FAILED")
- Integration Tests: $([ $CONTRACT_TESTS_PASSED -ge 2 ] && echo "✅ PASSED" || echo "❌ FAILED")
- Gas Optimization Tests: $([ $CONTRACT_TESTS_PASSED -ge 3 ] && echo "✅ PASSED" || echo "❌ FAILED")
- Security Tests: $([ $CONTRACT_TESTS_PASSED -ge 4 ] && echo "✅ PASSED" || echo "❌ FAILED")
- Governance Tests: $([ $CONTRACT_TESTS_PASSED -ge 5 ] && echo "✅ PASSED" || echo "❌ FAILED")

## Summary Statistics
- **Total Test Categories:** 12
- **Passed:** $((BACKEND_TESTS_PASSED + FRONTEND_TESTS_PASSED + CONTRACT_TESTS_PASSED))
- **Failed:** $TOTAL_FAILURES
- **Success Rate:** $(( (BACKEND_TESTS_PASSED + FRONTEND_TESTS_PASSED + CONTRACT_TESTS_PASSED) * 100 / 12 ))%

## Coverage Reports
- Backend Coverage: [View Report](backend-coverage/index.html)
- Frontend Coverage: [View Report](frontend-coverage/index.html)

## Detailed Logs
- Backend Unit/Integration: [backend-output.log](backend-output.log)
- Backend E2E: [backend-e2e-output.log](backend-e2e-output.log)
- Backend Security: [backend-security-output.log](backend-security-output.log)
- Backend Load: [backend-load-output.log](backend-load-output.log)
- Backend Performance: [backend-performance-output.log](backend-performance-output.log)
- Frontend Unit: [frontend-output.log](frontend-output.log)
- Frontend E2E: [frontend-e2e-output.log](frontend-e2e-output.log)
- Contract Unit: [contract-unit-output.log](contract-unit-output.log)
- Contract Integration: [contract-integration-output.log](contract-integration-output.log)
- Contract Gas: [contract-gas-output.log](contract-gas-output.log)
- Contract Security: [contract-security-output.log](contract-security-output.log)
- Governance Contract: [governance-contract-output.log](governance-contract-output.log)
EOF

print_section "Test Results Summary"

echo -e "\n📊 ${BLUE}Test Execution Summary${NC}"
echo "=================================="
echo -e "Backend Tests Passed: ${GREEN}$BACKEND_TESTS_PASSED/5${NC}"
echo -e "Frontend Tests Passed: ${GREEN}$FRONTEND_TESTS_PASSED/2${NC}"
echo -e "Contract Tests Passed: ${GREEN}$CONTRACT_TESTS_PASSED/5${NC}"
echo -e "Total Failures: ${RED}$TOTAL_FAILURES${NC}"

TOTAL_PASSED=$((BACKEND_TESTS_PASSED + FRONTEND_TESTS_PASSED + CONTRACT_TESTS_PASSED))
SUCCESS_RATE=$(( TOTAL_PASSED * 100 / 12 ))

echo -e "\n🎯 ${BLUE}Overall Success Rate: ${GREEN}$SUCCESS_RATE%${NC} ($TOTAL_PASSED/12)"

echo -e "\n📁 ${BLUE}Results saved to: ${YELLOW}$RESULTS_DIR${NC}"
echo -e "📋 ${BLUE}Summary report: ${YELLOW}$RESULTS_DIR/test-summary.md${NC}"

if [ -d "backend/coverage" ]; then
    echo -e "📊 ${BLUE}Backend coverage: ${YELLOW}$RESULTS_DIR/backend-coverage/index.html${NC}"
fi

if [ -d "frontend/coverage" ]; then
    echo -e "📊 ${BLUE}Frontend coverage: ${YELLOW}$RESULTS_DIR/frontend-coverage/index.html${NC}"
fi

# Exit with appropriate code
if [ $TOTAL_FAILURES -eq 0 ]; then
    echo -e "\n🎉 ${GREEN}All tests passed successfully!${NC}"
    exit 0
else
    echo -e "\n⚠️  ${YELLOW}Some tests failed. Check the logs for details.${NC}"
    exit 1
fi