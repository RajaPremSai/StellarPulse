#![no_std]
use soroban_sdk::{
    contract, contractimpl, contracttype, contracterror, 
    Env, Address
};

/// Contract error types for the IncentiveManager
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    // Authorization errors
    Unauthorized = 1,
    InvalidSigner = 2,

    // Pool management errors
    PoolNotFound = 10,
    PoolAlreadyExists = 11,
    PoolInactive = 12,

    // Position errors
    PositionNotFound = 20,
    InsufficientLiquidity = 21,
    InvalidAmount = 22,

    // Reward errors
    NoRewardsToClaim = 30,
    RewardCalculationFailed = 31,
    InsufficientRewardFunds = 32,

    // Metric errors
    InvalidMetrics = 40,
    MetricsTooOld = 41,
    InvalidSignature = 42,

    // Configuration errors
    InvalidConfiguration = 50,
    ParameterOutOfRange = 51,
}

/// Pool information stored in contract state
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PoolInfo {
    pub base_rate: u64,
    pub corridor_weight: u64,
    pub total_liquidity: u64,
    pub health_score: u64,
    pub last_update: u64,
    pub active: bool,
}

/// Individual liquidity provider position
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ProviderPosition {
    pub amount: u64,
    pub entry_time: u64,
    pub last_claim: u64,
    pub accumulated_rewards: u64,
    pub time_weighted_score: u64,
}

/// Pool health metrics submitted by off-chain service
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PoolMetrics {
    pub liquidity_depth: u64,
    pub volume_24h: u64,
    pub volatility_score: u64,
    pub avg_slippage: u64,
    pub timestamp: u64,
}

/// Storage keys for contract data
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    Pool(Address),
    Position(Address, Address),
    Metrics(Address),
    Admin,
}

#[contract]
pub struct IncentiveManager;

#[contractimpl]
impl IncentiveManager {
    /// Initialize the contract with admin address
    pub fn initialize(env: Env, admin: Address) {
        if env.storage().instance().has(&DataKey::Admin) {
            panic!("Contract already initialized");
        }
        env.storage().instance().set(&DataKey::Admin, &admin);
    }

    /// Register a new AMM pool for incentives
    pub fn register_pool(
        env: Env, 
        pool_id: Address, 
        base_rate: u64, 
        corridor_weight: u64
    ) -> Result<(), Error> {
        let admin: Address = env.storage().instance().get(&DataKey::Admin).expect("Not initialized");
        admin.require_auth();

        if env.storage().persistent().has(&DataKey::Pool(pool_id.clone())) {
            return Err(Error::PoolAlreadyExists);
        }

        let pool_info = PoolInfo {
            base_rate,
            corridor_weight,
            total_liquidity: 0,
            health_score: 5000,
            last_update: env.ledger().timestamp(),
            active: true,
        };

        env.storage().persistent().set(&DataKey::Pool(pool_id), &pool_info);
        Ok(())
    }

    /// Record a new liquidity provider position
    pub fn record_position(
        env: Env,
        provider: Address,
        pool_id: Address,
        amount: u64
    ) -> Result<(), Error> {
        provider.require_auth();

        let pool_info: PoolInfo = env.storage()
            .persistent()
            .get(&DataKey::Pool(pool_id.clone()))
            .ok_or(Error::PoolNotFound)?;

        if !pool_info.active {
            return Err(Error::PoolInactive);
        }

        if amount == 0 {
            return Err(Error::InvalidAmount);
        }

        let current_time = env.ledger().timestamp();
        let position = ProviderPosition {
            amount,
            entry_time: current_time,
            last_claim: current_time,
            accumulated_rewards: 0,
            time_weighted_score: 0,
        };

        env.storage().persistent().set(&DataKey::Position(provider, pool_id), &position);
        Ok(())
    }

    /// Calculate rewards for a position
    pub fn calculate_rewards(
        env: Env,
        provider: Address,
        pool_id: Address
    ) -> Result<u64, Error> {
        let pool_info: PoolInfo = env.storage()
            .persistent()
            .get(&DataKey::Pool(pool_id.clone()))
            .ok_or(Error::PoolNotFound)?;

        let position: ProviderPosition = env.storage()
            .persistent()
            .get(&DataKey::Position(provider, pool_id))
            .ok_or(Error::PositionNotFound)?;

        if !pool_info.active {
            return Ok(0);
        }

        let current_time = env.ledger().timestamp();
        let time_since_last_claim = current_time.saturating_sub(position.last_claim);
        
        // Simple reward calculation: base_rate * amount * time
        const SECONDS_PER_YEAR: u64 = 365 * 24 * 3600;
        const BASIS_POINTS: u64 = 10000;
        
        let base_reward = position.amount
            .saturating_mul(pool_info.base_rate)
            .saturating_mul(time_since_last_claim)
            .saturating_div(SECONDS_PER_YEAR)
            .saturating_div(BASIS_POINTS);

        Ok(base_reward)
    }

    /// Get pool information
    pub fn get_pool(env: Env, pool_id: Address) -> Result<PoolInfo, Error> {
        env.storage()
            .persistent()
            .get(&DataKey::Pool(pool_id))
            .ok_or(Error::PoolNotFound)
    }

    /// Get provider position
    pub fn get_position(env: Env, provider: Address, pool_id: Address) -> Result<ProviderPosition, Error> {
        env.storage()
            .persistent()
            .get(&DataKey::Position(provider, pool_id))
            .ok_or(Error::PositionNotFound)
    }

    /// Get admin address
    pub fn get_admin(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&DataKey::Admin)
            .expect("Contract not initialized")
    }
}

// Tests disabled for now
// #[cfg(test)]
// mod test_working;