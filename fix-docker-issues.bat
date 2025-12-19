@echo off
echo 🔧 Fixing Docker and Database Issues...

REM Stop all containers
echo Stopping containers...
docker-compose down

REM Start only postgres to reset migration
echo Starting PostgreSQL...
docker-compose up -d postgres

REM Wait for postgres to be ready
echo Waiting for PostgreSQL to be ready...
timeout /t 10 /nobreak > nul

:wait_for_postgres
docker exec stellar-liquidity-db pg_isready -U stellar_user -d stellar_liquidity > nul 2>&1
if errorlevel 1 (
    echo Waiting for PostgreSQL...
    timeout /t 2 /nobreak > nul
    goto wait_for_postgres
)

REM Reset the failed migration
echo Removing failed migration record...
docker exec -i stellar-liquidity-db psql -U stellar_user -d stellar_liquidity -c "DELETE FROM migrations WHERE id = '002_performance_optimizations';"
docker exec -i stellar-liquidity-db psql -U stellar_user -d stellar_liquidity -c "SELECT id, name, applied_at FROM migrations ORDER BY applied_at;"

REM Stop postgres
docker-compose down

REM Rebuild and start all services
echo Rebuilding and starting all services...
docker-compose build --no-cache backend
docker-compose up -d

REM Wait for services to start
echo Waiting for services to start...
timeout /t 15 /nobreak > nul

REM Test connectivity
echo Testing connectivity...
echo Backend health check:
curl -f http://localhost:3001/health
if errorlevel 1 echo ❌ Backend not accessible

echo Frontend check:
curl -f http://localhost:3000
if errorlevel 1 echo ❌ Frontend not accessible

echo.
echo ✅ Setup complete!
echo.
echo Services should now be accessible at:
echo   - Frontend: http://localhost:3000
echo   - Backend API: http://localhost:3001
echo   - Backend Health: http://localhost:3001/health
echo   - API Docs: http://localhost:3001/api/v1/docs

pause