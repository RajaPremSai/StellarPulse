# API Documentation

This directory contains comprehensive API documentation for the Stellar Adaptive Liquidity Engine.

## Documentation Files

### [OpenAPI Specification](openapi.yaml)

Complete OpenAPI 3.0 specification including:

- All API endpoints with request/response schemas
- Authentication and authorization details
- Rate limiting and caching information
- Error handling and status codes
- Interactive documentation support

### [Backend API Guide](../../backend/API.md)

Detailed API documentation with:

- Endpoint descriptions and examples
- Query parameter explanations
- Response format details
- Authentication requirements
- Performance characteristics

### [Backend README](../../backend/README.md)

Backend service documentation covering:

- Architecture and design patterns
- Performance metrics and testing results
- Configuration and deployment
- Development and debugging guides

## API Overview

The Stellar Adaptive Liquidity Engine provides a RESTful API for accessing:

- **Pool Rankings**: Dynamic pool rankings with health scores and APY calculations
- **Position Management**: User liquidity positions and reward tracking
- **Reward System**: Reward calculations, history, and claiming functionality
- **System Metrics**: Health monitoring and performance statistics

## Base URLs

- **Development**: `http://localhost:3001/api/v1`
- **Testnet**: `https://api-testnet.stellar-liquidity.com/api/v1`
- **Production**: `https://api.stellar-liquidity.com/api/v1`

## Authentication

The API supports optional JWT-based authentication:

```bash
# Include token in Authorization header
curl -H "Authorization: Bearer <jwt_token>" \
  http://localhost:3001/api/v1/positions/GUSER...
```

## Rate Limiting

- **Public endpoints**: 100 requests/minute per IP
- **Authenticated endpoints**: 200 requests/minute per IP
- **Admin endpoints**: 20 requests/minute per IP

Rate limit headers are included in all responses:

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1640000000
```

## Quick Examples

### Get Pool Rankings

```bash
curl "http://localhost:3001/api/v1/pools?sortBy=apy&limit=5"
```

### Get User Positions

```bash
curl "http://localhost:3001/api/v1/positions/GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU"
```

### Get Claimable Rewards

```bash
curl "http://localhost:3001/api/v1/rewards/GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU/claimable"
```

## Interactive Documentation

When running the API server, interactive documentation is available at:

- **Swagger UI**: `http://localhost:3001/api/v1/docs`
- **OpenAPI JSON**: `http://localhost:3001/api/v1/docs.json`

## Error Handling

All endpoints return consistent error responses:

```json
{
  "error": "Validation failed",
  "details": ["Invalid user address format", "Pool ID is required"]
}
```

Common HTTP status codes:

- `200`: Success
- `400`: Bad Request (validation errors)
- `401`: Unauthorized
- `403`: Forbidden
- `404`: Not Found
- `429`: Too Many Requests (rate limited)
- `500`: Internal Server Error

## Data Models

### Core Entities

- **Pool**: AMM pool with health metrics and incentive rates
- **Position**: User liquidity position with rewards tracking
- **Reward**: Individual reward with calculation details
- **Metrics**: Pool health metrics and historical data

### Asset Format

Assets follow Stellar's standard format:

```json
{
  "code": "USDC",
  "issuer": "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN"
}
```

For native XLM:

```json
{
  "code": "XLM",
  "issuer": "native"
}
```

## Caching

Responses are cached with appropriate TTL values:

- **Pool data**: 60 seconds
- **Position data**: 30 seconds
- **Reward data**: 15-120 seconds (varies by endpoint)
- **System stats**: 60 seconds

Cache headers indicate cache status:

```
X-Cache: HIT
Cache-Control: public, max-age=60
```

## Pagination

List endpoints support pagination:

```bash
curl "http://localhost:3001/api/v1/pools?page=2&limit=10"
```

Response includes pagination metadata:

```json
{
  "data": [...],
  "pagination": {
    "page": "2",
    "limit": "10",
    "total": 25,
    "totalPages": 3
  }
}
```

## Filtering and Sorting

Many endpoints support filtering and sorting:

```bash
# Sort pools by APY (descending)
curl "http://localhost:3001/api/v1/pools?sortBy=apy&sortOrder=desc"

# Filter by minimum liquidity
curl "http://localhost:3001/api/v1/pools?minLiquidity=100000"

# Filter rewards by asset
curl "http://localhost:3001/api/v1/rewards/GUSER.../history?assetCode=USDC"
```

## WebSocket Support (Future)

Real-time updates will be available via WebSocket connections:

```javascript
const ws = new WebSocket("ws://localhost:3001/ws");
ws.on("pool-update", (data) => {
  console.log("Pool health updated:", data);
});
```

## SDK and Client Libraries

Official client libraries are planned for:

- **JavaScript/TypeScript**: Browser and Node.js support
- **Python**: Data analysis and automation
- **Rust**: High-performance integrations
- **Go**: Microservice integrations

## Testing the API

### Using curl

```bash
# Test health endpoint
curl -v http://localhost:3001/health

# Test with authentication
curl -H "Authorization: Bearer $JWT_TOKEN" \
  http://localhost:3001/api/v1/positions/GUSER...

# Test rate limiting
for i in {1..105}; do
  curl -s http://localhost:3001/api/v1/pools > /dev/null
  echo "Request $i"
done
```

### Using Postman

Import the OpenAPI specification into Postman:

1. Open Postman
2. Click "Import"
3. Select "Link" and enter: `http://localhost:3001/api/v1/docs.json`
4. Configure environment variables for base URL and authentication

### Using JavaScript

```javascript
// Fetch pool rankings
const response = await fetch("http://localhost:3001/api/v1/pools");
const data = await response.json();
console.log("Top pools:", data.pools);

// Authenticated request
const authResponse = await fetch(
  "http://localhost:3001/api/v1/positions/GUSER...",
  {
    headers: {
      Authorization: `Bearer ${jwtToken}`,
    },
  }
);
```

## Performance Considerations

- **Caching**: Leverage cache headers for client-side caching
- **Pagination**: Use appropriate page sizes (default: 20, max: 100)
- **Rate Limits**: Implement exponential backoff for rate limit handling
- **Compression**: API supports gzip compression
- **Keep-Alive**: Use HTTP keep-alive for multiple requests

## Security Considerations

- **HTTPS**: Always use HTTPS in production
- **JWT Tokens**: Store tokens securely, implement refresh logic
- **Input Validation**: API validates all inputs, but validate on client side too
- **Rate Limiting**: Respect rate limits to avoid being blocked
- **Error Handling**: Don't expose sensitive information in error messages

## Monitoring and Debugging

### Health Checks

```bash
# Basic health check
curl http://localhost:3001/health

# Detailed service status
curl http://localhost:3001/health/services
```

### Performance Monitoring

```bash
# API statistics
curl http://localhost:3001/api/v1/stats

# Response time testing
curl -w "@curl-format.txt" -o /dev/null -s \
  http://localhost:3001/api/v1/pools
```

### Debug Headers

Include debug information in responses (development only):

```bash
curl -H "X-Debug: true" http://localhost:3001/api/v1/pools
```

## Migration Guide

### From v0.x to v1.0

- **Breaking Changes**: None (initial release)
- **New Features**: All endpoints are new
- **Deprecations**: None

### Future Versions

API versioning strategy:

- **Major versions**: Breaking changes (v1, v2, etc.)
- **Minor versions**: New features, backward compatible
- **Patch versions**: Bug fixes, no API changes

## Support

For API-related questions and issues:

1. **Documentation**: Check this documentation first
2. **OpenAPI Spec**: Use interactive documentation for testing
3. **GitHub Issues**: Report bugs and request features
4. **Community**: Ask questions in GitHub Discussions
5. **Support**: Contact support for production issues

## Contributing

To contribute to API development:

1. **Review**: Check existing endpoints and patterns
2. **Design**: Follow RESTful principles and existing conventions
3. **Implement**: Add routes, validation, tests, and documentation
4. **Test**: Ensure comprehensive test coverage
5. **Document**: Update OpenAPI spec and documentation
