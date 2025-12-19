@REM @echo off
@REM REM Stellar Adaptive Liquidity Engine - Demo Setup Script (Windows)

@REM echo 🚀 Setting up Stellar Adaptive Liquidity Engine Demo
@REM echo ==================================================

@REM REM Check prerequisites
@REM echo 📋 Checking prerequisites...

@REM REM Check Node.js
@REM node --version >nul 2>&1
@REM if %errorlevel% neq 0 (
@REM     echo ❌ Node.js is required but not installed
@REM     exit /b 1
@REM )

@REM REM Check npm
@REM npm --version >nul 2>&1
@REM if %errorlevel% neq 0 (
@REM     echo ❌ npm is required but not installed
@REM     exit /b 1
@REM )

@REM for /f "tokens=*" %%i in ('node --version') do set NODE_VERSION=%%i
@REM for /f "tokens=*" %%i in ('npm --version') do set NPM_VERSION=%%i

@REM echo ✅ Node.js %NODE_VERSION% found
@REM echo ✅ npm %NPM_VERSION% found

@REM REM Install dependencies
@REM echo 📦 Installing dependencies...
@REM call npm install
@REM if %errorlevel% neq 0 (
@REM     echo ❌ Failed to install dependencies
@REM     exit /b 1
@REM )

@REM REM Create output directory
@REM echo 📁 Creating output directory...
@REM if not exist "output" mkdir output

@REM REM Validate TypeScript setup
@REM echo 🔧 Validating TypeScript setup...
@REM call npx tsc --noEmit
@REM if %errorlevel% neq 0 (
@REM     echo ❌ TypeScript validation failed
@REM     exit /b 1
@REM )

@REM REM Generate sample data
@REM echo 📊 Generating sample data...
@REM call npm run generate:data > output\sample-data-stable.json
@REM call npm run generate:bull > output\sample-data-bull.json
@REM call npm run generate:bear > output\sample-data-bear.json
@REM call npm run generate:crisis > output\sample-data-crisis.json

@REM echo ✅ Sample data generated:
@REM dir output\

@REM REM Test scenario runner
@REM echo 🧪 Testing scenario runner...
@REM call npm run test:scenarios

@REM REM Validate data generator
@REM echo ✅ Validating data generator...
@REM call npm run validate:data

@REM echo.
@REM echo 🎉 Demo setup complete!
@REM echo.
@REM echo Available commands:
@REM echo   npm run demo:full        # Run complete presentation
@REM echo   npm run demo:scenario    # Run specific scenario
@REM echo   npm run demo:data        # Generate sample data only
@REM echo   npm run demo:interactive # Interactive mode
@REM echo.
@REM echo Demo files:
@REM echo   📊 Sample data: output\sample-data-*.json
@REM echo   📖 Documentation: docs\
@REM echo   🎬 Scenarios: scenarios\
@REM echo   ⚙️  Configuration: config\
@REM echo.
@REM echo Ready for presentation! 🎯

@echo off
setlocal

echo === Setting up Stellar Adaptive Liquidity Engine Demo ===
echo ========================================================

echo Checking prerequisites...

REM Check Node.js
node --version >nul 2>&1 || (
    echo ERROR: Node.js is required but not installed
    pause
    exit /b 1
)

REM Check npm
npm --version >nul 2>&1 || (
    echo ERROR: npm is required but not installed
    pause
    exit /b 1
)

echo Node and npm found

echo Installing dependencies...
call npm install || (
    echo ERROR: npm install failed
    pause
    exit /b 1
)

echo Creating output directory...
if not exist output mkdir output

echo Validating TypeScript setup...
call npx tsc --noEmit || (
    echo ERROR: TypeScript validation failed
    pause
    exit /b 1
)

echo Generating sample data...
call npm run generate:data > output\sample-data-stable.json
call npm run generate:bull > output\sample-data-bull.json
call npm run generate:bear > output\sample-data-bear.json
call npm run generate:crisis > output\sample-data-crisis.json

echo Generated files:
dir output

echo Testing scenario runner...
call npm run test:scenarios

echo Validating data generator...
call npm run validate:data

echo.
echo Demo setup complete.
echo.
echo Try:
echo   npm run demo:scenario conservative
echo   npm run demo:scenario crisis
echo.
pause
