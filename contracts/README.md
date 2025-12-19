# Stellar Adaptive Liquidity Engine - Smart Contracts

This directory contains the Soroban smart contracts for the Adaptive Liquidity Incentive Engine.

## Contracts

### IncentiveManager Contract

The main contract that handles liquidity provider positions, reward calculations, and pool management.

#### Data Structures

- **PoolInfo**: Stores pool configuration and state

  - `base_rate`: Base reward rate in basis points
  - `corridor_weight`: Payment corridor importance (1-10)
  - `total_liquidity`: Current total liquidity
  - `health_score`: Computed health metric (0-10000)
  - `last_update`: Timestamp of last metric update
  - `active`: Pool active status

- **ProviderPosition**: Individual liquidity provider position

  - `amount`: Current liquidity amount
  - `entry_time`: Position start timestamp
  - `last_claim`: Last reward claim timestamp
  - `accumulated_rewards`: Unclaimed rewards
  - `time_weighted_score`: Time-weighted score

- **PoolMetrics**: Health metrics submitted by off-chain service
  - `liquidity_depth`: Total pool liquidity
  - `volume_24h`: 24-hour trading volume
  - `volatility_score`: Price volatility (0-10000)
  - `avg_slippage`: Average slippage percentage
  - `timestamp`: Metric calculation timestamp

#### Storage Patterns

- Uses Soroban's persistent storage for long-term data
- Implements TTL extension for data persistence
- Structured storage keys with enum-based organization
- Validation utilities for data integrity

#### Error Handling

Comprehensive error types covering:

- Authorization errors
- Pool management errors
- Position errors
- Reward errors
- Metric errors
- Configuration errors

### GovernanceConfig Contract

Manages system-wide configuration parameters and governance operations.

#### Data Structures

- **GlobalConfig**: System-wide configuration parameters

  - Time-based bonus parameters
  - Penalty parameters
  - Health score calculation weights
  - System limits

- **PenaltyRates**: Penalty configuration

  - Early withdrawal penalties
  - Mercenary liquidity penalties
  - Minimum position durations

- **CorridorWeights**: Asset pair importance configuration
  - Asset pair identifiers
  - Importance weights
  - Base reward rates

#### Configuration Management

- Multi-signature support for governance operations
- Parameter validation and range checking
- Default configuration initialization
- Authorized signer management

#### Utility Functions

- Effective reward rate calculations
- Time bonus calculations
- Stability bonus qualification checks
- Early withdrawal penalty calculations

## Storage Architecture

Both contracts use Soroban's storage API with:

- **Instance Storage**: For contract initialization and admin data
- **Persistent Storage**: For long-term data like pools, positions, and configuration
- **TTL Management**: Automatic extension of storage lifetimes

## Validation and Security

- Comprehensive input validation for all data structures
- Parameter range checking
- Time-based validation for metrics freshness
- Access control for administrative functions

## Testing

Comprehensive unit tests covering:

- Contract initialization
- Data structure storage and retrieval
- Validation logic
- Error conditions
- Edge cases
- Storage operations
- Configuration management
- Utility function calculations

## Usage

To build the contracts:

```bash
cargo build --workspace
```

To run tests:

```bash
cargo test --workspace
```

To deploy to Stellar testnet:

```bash
soroban contract deploy --wasm target/wasm32-unknown-unknown/release/incentive_manager.wasm --network testnet
soroban contract deploy --wasm target/wasm32-unknown-unknown/release/governance_config.wasm --network testnet
```

## Requirements Satisfied

This implementation satisfies the following requirements:

- **5.1**: Transparent and deterministic incentive logic with documented formulas
- **5.2**: Deterministic algorithms with comprehensive unit tests
- **8.1**: Well-documented contract functions with detailed parameter descriptions

The data structures and storage patterns provide a solid foundation for the remaining contract functionality to be implemented in subsequent tasks.
