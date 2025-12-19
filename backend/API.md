# Stellar Adaptive Liquidity Engine API Documentation

## Overview

The Stellar Adaptive Liquidity Engine API provides REST endpoints for accessing pool rankings, user positions, and reward data. The API is designed to support the frontend dashboard and external integrations.

## Base URL

```
http://localhost:3001/api/v1
```

## Authentication

The API supports optional JWT-based authentication for user-specific endpoints. Include the token in the Authorization header:

```
Authorization: Bearer <jwt_token>
```

## Rate Limiting

- Public endpoints: 100 requests per minute per IP
- Authenticated endpoints: 200 requests per minute per IP
- Admin endpoints: 20 requests per minute per IP

## Caching

Responses are cached with appropriate TTL values:

- Pool data: 60 seconds
- Position data: 30 seconds
- Reward data: 15-120 seconds depending on endpoint

## Endpoints

### Health & Info

#### GET /health

Returns system health status.

**Response:**

```json
{
  "status": "OK",
  "timestamp": "2025-12-19T12:00:00.000Z",
  "version": "1.0.0",
  "uptime": 3600
}
```

#### GET /api/v1

Returns API information and available endpoints.

#### GET /api/v1/docs

Returns OpenAPI specification.

#### GET /api/v1/stats

Returns system statistics including pool counts, liquidity, and performance metrics.

### Pools

#### GET /api/v1/pools

Get pool rankings with filtering and sorting.

**Query Parameters:**

- `page` (integer, default: 1): Page number
- `limit` (integer, default: 20, max: 100): Items per page
- `sortBy` (string, default: "apy"): Sort field (apy, liquidity, volume, health)
- `sortOrder` (string, default: "desc"): Sort order (asc, desc)
- `minLiquidity` (number): Minimum liquidity filter
- `corridor` (string): Filter by asset corridor

**Response:**

```json
{
  "pools": [
    {
      "id": "USDC-XLM-001",
      "assetA": {
        "code": "USDC",
        "issuer": "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN"
      },
      "assetB": {
        "code": "XLM",
        "issuer": "native"
      },
      "currentAPY": 12.5,
      "liquidityDepth": 1500000,
      "volume24h": 250000,
      "healthScore": 8500,
      "corridorImportance": 9,
      "activeProviders": 45,
      "lastUpdate": "2025-12-19T12:00:00.000Z"
    }
  ],
  "pagination": {
    "page": "1",
    "limit": "20",
    "total": 2,
    "totalPages": 1
  },
  "metadata": {
    "sortBy": "apy",
    "sortOrder": "desc",
    "filters": {},
    "timestamp": "2025-12-19T12:00:00.000Z"
  }
}
```

#### GET /api/v1/pools/:poolId

Get detailed information for a specific pool.

**Response:**

```json
{
  "id": "USDC-XLM-001",
  "assetA": { "code": "USDC", "issuer": "..." },
  "assetB": { "code": "XLM", "issuer": "native" },
  "currentAPY": 12.5,
  "liquidityDepth": 1500000,
  "volume24h": 250000,
  "healthScore": 8500,
  "metrics": {
    "healthScore": 8500,
    "liquidityDepth": 1500000,
    "volume24h": 250000,
    "volatility": 150,
    "avgSlippage": 25
  },
  "incentiveBreakdown": {
    "baseRate": 500,
    "corridorMultiplier": 1.8,
    "healthMultiplier": 1.7,
    "currentAPY": 12.5
  },
  "recentActivity": [
    {
      "type": "liquidity_added",
      "amount": 50000,
      "timestamp": "2025-12-19T11:00:00.000Z"
    }
  ]
}
```

#### GET /api/v1/pools/:poolId/metrics

Get historical metrics for a pool.

**Query Parameters:**

- `timeframe` (string, default: "24h"): Time period (1h, 24h, 7d, 30d)

### Positions

#### GET /api/v1/positions/:userAddress

Get user's liquidity positions.

**Query Parameters:**

- `page`, `limit`: Pagination
- `status` (string, default: "active"): Position status (active, withdrawn, all)
- `poolId` (string): Filter by specific pool

**Response:**

```json
{
  "positions": [
    {
      "id": "pos-001",
      "poolId": "USDC-XLM-001",
      "userAddress": "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU",
      "amount": 100000,
      "entryTime": "2025-12-12T12:00:00.000Z",
      "lastClaim": "2025-12-18T12:00:00.000Z",
      "accumulatedRewards": 1250,
      "timeWeightedScore": 8500,
      "currentAPY": 12.5,
      "projectedDailyRewards": 34.25,
      "status": "active"
    }
  ],
  "summary": {
    "totalPositions": 2,
    "totalLiquidity": 150000,
    "totalRewards": 1535,
    "projectedDailyRewards": 55.07,
    "averageAPY": 13.85
  },
  "pagination": { "page": "1", "limit": "20", "total": 2, "totalPages": 1 }
}
```

#### GET /api/v1/positions/:userAddress/:poolId

Get detailed information for a specific position.

#### GET /api/v1/positions/:userAddress/summary

Get summary of all user positions.

### Rewards

#### GET /api/v1/rewards/:userAddress

Get user's reward history.

**Query Parameters:**

- `page`, `limit`: Pagination
- `status` (string, default: "all"): Reward status (claimed, unclaimed, all)
- `poolId` (string): Filter by pool
- `assetCode` (string): Filter by asset
- `fromDate`, `toDate` (ISO date): Date range filter

**Response:**

```json
{
  "rewards": [
    {
      "id": "reward-001",
      "userAddress": "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU",
      "poolId": "USDC-XLM-001",
      "amount": 1250,
      "assetCode": "USDC",
      "assetIssuer": "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
      "earnedAt": "2025-12-18T12:00:00.000Z",
      "claimedAt": null,
      "claimed": false,
      "rewardType": "liquidity_provision",
      "calculationDetails": {
        "baseRate": 500,
        "corridorMultiplier": 1.8,
        "healthMultiplier": 1.7,
        "timeBonus": 1.1,
        "stabilityBonus": 1.0
      }
    }
  ],
  "summary": {
    "totalRewards": 2,
    "totalAmount": 1535,
    "unclaimedAmount": 1535,
    "claimedAmount": 0,
    "assetBreakdown": {
      "USDC": { "total": 1250, "unclaimed": 1250, "claimed": 0 },
      "EURC": { "total": 285, "unclaimed": 285, "claimed": 0 }
    }
  }
}
```

#### GET /api/v1/rewards/:userAddress/claimable

Get summary of claimable rewards.

#### GET /api/v1/rewards/:userAddress/history

Get reward history with analytics.

**Query Parameters:**

- `timeframe` (string, default: "30d"): Time period (7d, 30d, 90d, 1y)
- `groupBy` (string, default: "day"): Grouping (day, week, month)

#### POST /api/v1/rewards/:userAddress/claim

Simulate reward claiming (mock endpoint for demo).

**Request Body:**

```json
{
  "rewardIds": ["reward-001", "reward-002"],
  "assetCode": "USDC",
  "claimAll": false
}
```

## Error Responses

All endpoints return consistent error responses:

```json
{
  "error": "Error message",
  "details": ["Validation error details"]
}
```

### HTTP Status Codes

- `200`: Success
- `400`: Bad Request (validation errors)
- `401`: Unauthorized
- `403`: Forbidden
- `404`: Not Found
- `429`: Too Many Requests (rate limited)
- `500`: Internal Server Error

## Data Models

### Pool

- `id`: Unique pool identifier
- `assetA`, `assetB`: Asset pair information
- `currentAPY`: Current annual percentage yield
- `liquidityDepth`: Total liquidity in the pool
- `volume24h`: 24-hour trading volume
- `healthScore`: Pool health metric (0-10000)
- `corridorImportance`: Payment corridor importance weight (1-10)

### Position

- `id`: Unique position identifier
- `poolId`: Associated pool ID
- `userAddress`: Stellar address of the liquidity provider
- `amount`: Liquidity amount provided
- `entryTime`: Position creation timestamp
- `accumulatedRewards`: Unclaimed rewards
- `timeWeightedScore`: Score based on position duration
- `currentAPY`: Current yield for this position

### Reward

- `id`: Unique reward identifier
- `userAddress`: Recipient's Stellar address
- `poolId`: Pool that generated the reward
- `amount`: Reward amount
- `assetCode`, `assetIssuer`: Reward asset information
- `earnedAt`: Reward generation timestamp
- `claimed`: Whether the reward has been claimed
- `calculationDetails`: Breakdown of reward calculation factors

## Rate Limiting Headers

Responses include rate limiting information:

```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 1640000000
```

## Caching Headers

Cached responses include cache information:

```
X-Cache: HIT|MISS
Cache-Control: public, max-age=60
```

## Examples

### Get Top Pools by APY

```bash
curl "http://localhost:3001/api/v1/pools?sortBy=apy&sortOrder=desc&limit=5"
```

### Get User Positions

```bash
curl "http://localhost:3001/api/v1/positions/GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU"
```

### Get Claimable Rewards

```bash
curl "http://localhost:3001/api/v1/rewards/GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU/claimable"
```

### Get Pool Metrics History

```bash
curl "http://localhost:3001/api/v1/pools/USDC-XLM-001/metrics?timeframe=7d"
```
