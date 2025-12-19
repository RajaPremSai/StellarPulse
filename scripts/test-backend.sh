#!/bin/bash

# Run backend tests

set -e

echo "🧪 Running backend tests..."

cd backend
npm test
cd ..

echo "✅ Backend tests completed!"