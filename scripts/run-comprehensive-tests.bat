@echo off
setlocal enabledelayedexpansion

REM Comprehensive Test Runner for Stellar Adaptive Liquidity Engine (Windows)
REM This script runs all test categories and generates comprehensive reports

echo 🚀 Starting Comprehensive Test Suite for Stellar Adaptive Liquidity Engine
echo ==================================================================

REM Test results tracking
set BACKEND_TESTS_PASSED=0
set FRONTEND_TESTS_PASSED=0
set CONTRACT_TESTS_PASSED=0
set TOTAL_FAILURES=0

REM Create test results directory
if not exist test-results mkdir test-results
for /f "tokens=2 delims==" %%a in ('wmic OS Get localdatetime /value') do set "dt=%%a"
set "TIMESTAMP=%dt:~0,4%%dt:~4,2%%dt:~6,2%_%dt:~8,2%%dt:~10,2%%dt:~12,2%"
set "RESULTS_DIR=test-results\comprehensive_%TIMESTAMP%"
mkdir "%RESULTS_DIR%"

echo.
echo 📋 Backend Tests
echo ----------------------------------------

REM Backend Unit and Integration Tests
echo Running backend unit and integration tests...
cd backend
npm test -- --coverage --json --outputFile="..\%RESULTS_DIR%\backend-results.json" > "..\%RESULTS_DIR%\backend-output.log" 2>&1
if !errorlevel! equ 0 (
    set /a BACKEND_TESTS_PASSED+=1
    echo ✅ Backend Unit/Integration Tests PASSED
) else (
    set /a TOTAL_FAILURES+=1
    echo ❌ Backend Unit/Integration Tests FAILED
)

REM Backend E2E Tests
echo Running backend E2E tests...
npm run test:e2e > "..\%RESULTS_DIR%\backend-e2e-output.log" 2>&1
if !errorlevel! equ 0 (
    set /a BACKEND_TESTS_PASSED+=1
    echo ✅ Backend E2E Tests PASSED
) else (
    set /a TOTAL_FAILURES+=1
    echo ❌ Backend E2E Tests FAILED
)

REM Backend Security Tests
echo Running backend security tests...
npm run test:security > "..\%RESULTS_DIR%\backend-security-output.log" 2>&1
if !errorlevel! equ 0 (
    set /a BACKEND_TESTS_PASSED+=1
    echo ✅ Backend Security Tests PASSED
) else (
    set /a TOTAL_FAILURES+=1
    echo ❌ Backend Security Tests FAILED
)

REM Backend Load Tests
echo Running backend load tests...
npm run test:load > "..\%RESULTS_DIR%\backend-load-output.log" 2>&1
if !errorlevel! equ 0 (
    set /a BACKEND_TESTS_PASSED+=1
    echo ✅ Backend Load Tests PASSED
) else (
    set /a TOTAL_FAILURES+=1
    echo ❌ Backend Load Tests FAILED
)

REM Backend Performance Tests
echo Running backend performance tests...
npm run test:performance > "..\%RESULTS_DIR%\backend-performance-output.log" 2>&1
if !errorlevel! equ 0 (
    set /a BACKEND_TESTS_PASSED+=1
    echo ✅ Backend Performance Tests PASSED
) else (
    set /a TOTAL_FAILURES+=1
    echo ❌ Backend Performance Tests FAILED
)

cd ..

echo.
echo 📋 Frontend Tests
echo ----------------------------------------

REM Frontend Tests
echo Running frontend tests with coverage...
cd frontend
npm run test:coverage > "..\%RESULTS_DIR%\frontend-output.log" 2>&1
if !errorlevel! equ 0 (
    set /a FRONTEND_TESTS_PASSED+=1
    echo ✅ Frontend Unit Tests PASSED
) else (
    set /a TOTAL_FAILURES+=1
    echo ❌ Frontend Unit Tests FAILED
)

REM Frontend E2E Tests
echo Running frontend E2E tests...
npm run test:e2e > "..\%RESULTS_DIR%\frontend-e2e-output.log" 2>&1
if !errorlevel! equ 0 (
    set /a FRONTEND_TESTS_PASSED+=1
    echo ✅ Frontend E2E Tests PASSED
) else (
    set /a TOTAL_FAILURES+=1
    echo ❌ Frontend E2E Tests FAILED
)

cd ..

echo.
echo 📋 Contract Tests
echo ----------------------------------------

REM Contract Unit Tests
echo Running contract unit tests...
cd contracts\incentive-manager
cargo test --lib > "..\..\%RESULTS_DIR%\contract-unit-output.log" 2>&1
if !errorlevel! equ 0 (
    set /a CONTRACT_TESTS_PASSED+=1
    echo ✅ Contract Unit Tests PASSED
) else (
    set /a TOTAL_FAILURES+=1
    echo ❌ Contract Unit Tests FAILED
)

REM Contract Integration Tests
echo Running contract integration tests...
cargo test --test integration_test > "..\..\%RESULTS_DIR%\contract-integration-output.log" 2>&1
if !errorlevel! equ 0 (
    set /a CONTRACT_TESTS_PASSED+=1
    echo ✅ Contract Integration Tests PASSED
) else (
    set /a TOTAL_FAILURES+=1
    echo ❌ Contract Integration Tests FAILED
)

REM Contract Gas Optimization Tests
echo Running contract gas optimization tests...
cargo test --release --test gas-optimization > "..\..\%RESULTS_DIR%\contract-gas-output.log" 2>&1
if !errorlevel! equ 0 (
    set /a CONTRACT_TESTS_PASSED+=1
    echo ✅ Contract Gas Optimization Tests PASSED
) else (
    set /a TOTAL_FAILURES+=1
    echo ❌ Contract Gas Optimization Tests FAILED
)

REM Contract Security Tests
echo Running contract security tests...
cargo test --test security-tests > "..\..\%RESULTS_DIR%\contract-security-output.log" 2>&1
if !errorlevel! equ 0 (
    set /a CONTRACT_TESTS_PASSED+=1
    echo ✅ Contract Security Tests PASSED
) else (
    set /a TOTAL_FAILURES+=1
    echo ❌ Contract Security Tests FAILED
)

cd ..\..

REM Governance Config Contract Tests
echo Running governance config contract tests...
cd contracts\governance-config
cargo test > "..\..\%RESULTS_DIR%\governance-contract-output.log" 2>&1
if !errorlevel! equ 0 (
    set /a CONTRACT_TESTS_PASSED+=1
    echo ✅ Governance Contract Tests PASSED
) else (
    set /a TOTAL_FAILURES+=1
    echo ❌ Governance Contract Tests FAILED
)

cd ..\..

echo.
echo 📋 Coverage Report Generation
echo ----------------------------------------

echo Generating comprehensive coverage report...

REM Copy coverage files to results directory
if exist "backend\coverage" (
    xcopy /E /I "backend\coverage" "%RESULTS_DIR%\backend-coverage" > nul
    echo ✅ Backend coverage report copied
)

if exist "frontend\coverage" (
    xcopy /E /I "frontend\coverage" "%RESULTS_DIR%\frontend-coverage" > nul
    echo ✅ Frontend coverage report copied
)

REM Generate summary report
set /a TOTAL_PASSED=BACKEND_TESTS_PASSED+FRONTEND_TESTS_PASSED+CONTRACT_TESTS_PASSED
set /a SUCCESS_RATE=TOTAL_PASSED*100/12

echo # Comprehensive Test Results Summary > "%RESULTS_DIR%\test-summary.md"
echo. >> "%RESULTS_DIR%\test-summary.md"
echo **Test Run:** %date% %time% >> "%RESULTS_DIR%\test-summary.md"
echo. >> "%RESULTS_DIR%\test-summary.md"
echo ## Test Results Overview >> "%RESULTS_DIR%\test-summary.md"
echo. >> "%RESULTS_DIR%\test-summary.md"
echo ### Backend Tests >> "%RESULTS_DIR%\test-summary.md"

if !BACKEND_TESTS_PASSED! geq 1 (echo - Unit/Integration Tests: ✅ PASSED >> "%RESULTS_DIR%\test-summary.md") else (echo - Unit/Integration Tests: ❌ FAILED >> "%RESULTS_DIR%\test-summary.md")
if !BACKEND_TESTS_PASSED! geq 2 (echo - E2E Tests: ✅ PASSED >> "%RESULTS_DIR%\test-summary.md") else (echo - E2E Tests: ❌ FAILED >> "%RESULTS_DIR%\test-summary.md")
if !BACKEND_TESTS_PASSED! geq 3 (echo - Security Tests: ✅ PASSED >> "%RESULTS_DIR%\test-summary.md") else (echo - Security Tests: ❌ FAILED >> "%RESULTS_DIR%\test-summary.md")
if !BACKEND_TESTS_PASSED! geq 4 (echo - Load Tests: ✅ PASSED >> "%RESULTS_DIR%\test-summary.md") else (echo - Load Tests: ❌ FAILED >> "%RESULTS_DIR%\test-summary.md")
if !BACKEND_TESTS_PASSED! geq 5 (echo - Performance Tests: ✅ PASSED >> "%RESULTS_DIR%\test-summary.md") else (echo - Performance Tests: ❌ FAILED >> "%RESULTS_DIR%\test-summary.md")

echo. >> "%RESULTS_DIR%\test-summary.md"
echo ### Frontend Tests >> "%RESULTS_DIR%\test-summary.md"

if !FRONTEND_TESTS_PASSED! geq 1 (echo - Unit Tests: ✅ PASSED >> "%RESULTS_DIR%\test-summary.md") else (echo - Unit Tests: ❌ FAILED >> "%RESULTS_DIR%\test-summary.md")
if !FRONTEND_TESTS_PASSED! geq 2 (echo - E2E Tests: ✅ PASSED >> "%RESULTS_DIR%\test-summary.md") else (echo - E2E Tests: ❌ FAILED >> "%RESULTS_DIR%\test-summary.md")

echo. >> "%RESULTS_DIR%\test-summary.md"
echo ### Contract Tests >> "%RESULTS_DIR%\test-summary.md"

if !CONTRACT_TESTS_PASSED! geq 1 (echo - Unit Tests: ✅ PASSED >> "%RESULTS_DIR%\test-summary.md") else (echo - Unit Tests: ❌ FAILED >> "%RESULTS_DIR%\test-summary.md")
if !CONTRACT_TESTS_PASSED! geq 2 (echo - Integration Tests: ✅ PASSED >> "%RESULTS_DIR%\test-summary.md") else (echo - Integration Tests: ❌ FAILED >> "%RESULTS_DIR%\test-summary.md")
if !CONTRACT_TESTS_PASSED! geq 3 (echo - Gas Optimization Tests: ✅ PASSED >> "%RESULTS_DIR%\test-summary.md") else (echo - Gas Optimization Tests: ❌ FAILED >> "%RESULTS_DIR%\test-summary.md")
if !CONTRACT_TESTS_PASSED! geq 4 (echo - Security Tests: ✅ PASSED >> "%RESULTS_DIR%\test-summary.md") else (echo - Security Tests: ❌ FAILED >> "%RESULTS_DIR%\test-summary.md")
if !CONTRACT_TESTS_PASSED! geq 5 (echo - Governance Tests: ✅ PASSED >> "%RESULTS_DIR%\test-summary.md") else (echo - Governance Tests: ❌ FAILED >> "%RESULTS_DIR%\test-summary.md")

echo. >> "%RESULTS_DIR%\test-summary.md"
echo ## Summary Statistics >> "%RESULTS_DIR%\test-summary.md"
echo - **Total Test Categories:** 12 >> "%RESULTS_DIR%\test-summary.md"
echo - **Passed:** !TOTAL_PASSED! >> "%RESULTS_DIR%\test-summary.md"
echo - **Failed:** !TOTAL_FAILURES! >> "%RESULTS_DIR%\test-summary.md"
echo - **Success Rate:** !SUCCESS_RATE!%% >> "%RESULTS_DIR%\test-summary.md"

echo.
echo 📋 Test Results Summary
echo ========================================
echo Backend Tests Passed: %BACKEND_TESTS_PASSED%/5
echo Frontend Tests Passed: %FRONTEND_TESTS_PASSED%/2
echo Contract Tests Passed: %CONTRACT_TESTS_PASSED%/5
echo Total Failures: %TOTAL_FAILURES%

echo.
echo 🎯 Overall Success Rate: %SUCCESS_RATE%% (%TOTAL_PASSED%/12)

echo.
echo 📁 Results saved to: %RESULTS_DIR%
echo 📋 Summary report: %RESULTS_DIR%\test-summary.md

if exist "backend\coverage" (
    echo 📊 Backend coverage: %RESULTS_DIR%\backend-coverage\index.html
)

if exist "frontend\coverage" (
    echo 📊 Frontend coverage: %RESULTS_DIR%\frontend-coverage\index.html
)

REM Exit with appropriate code
if %TOTAL_FAILURES% equ 0 (
    echo.
    echo 🎉 All tests passed successfully!
    exit /b 0
) else (
    echo.
    echo ⚠️  Some tests failed. Check the logs for details.
    exit /b 1
)