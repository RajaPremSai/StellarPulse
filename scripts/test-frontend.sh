#!/bin/bash

# Run frontend tests

set -e

echo "🧪 Running frontend tests..."

cd frontend
npm run test
cd ..

echo "✅ Frontend tests completed!"