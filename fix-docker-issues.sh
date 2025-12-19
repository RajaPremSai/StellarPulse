#!/bin/bash

echo "🔧 Fixing Docker and Database Issues..."

# Stop all containers
echo "Stopping containers..."
docker-compose down

# Remove the problematic migration from database
echo "Resetting failed migration..."
docker-compose up -d postgres
sleep 10

# Wait for postgres to be ready
echo "Waiting for PostgreSQL to be ready..."
until docker exec stellar-liquidity-db pg_isready -U stellar_user -d stellar_liquidity; do
  echo "Waiting for PostgreSQL..."
  sleep 2
done

# Reset the failed migration
echo "Removing failed migration record..."
docker exec -i stellar-liquidity-db psql -U stellar_user -d stellar_liquidity << EOF
DELETE FROM migrations WHERE id = '002_performance_optimizations';
SELECT id, name, applied_at FROM migrations ORDER BY applied_at;
EOF

# Stop postgres
docker-compose down

# Rebuild and start all services
echo "Rebuilding and starting all services..."
docker-compose build --no-cache backend
docker-compose up -d

# Wait for services to start
echo "Waiting for services to start..."
sleep 15

# Test connectivity
echo "Testing connectivity..."
echo "Backend health check:"
curl -f http://localhost:3001/health || echo "❌ Backend not accessible"

echo "Frontend check:"
curl -f http://localhost:3000 || echo "❌ Frontend not accessible"

echo "✅ Setup complete!"
echo ""
echo "Services should now be accessible at:"
echo "  - Frontend: http://localhost:3000"
echo "  - Backend API: http://localhost:3001"
echo "  - Backend Health: http://localhost:3001/health"
echo "  - API Docs: http://localhost:3001/api/v1/docs"