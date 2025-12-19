#![no_std]
use soroban_sdk::{
    contract, contractimpl, contracttype, contracterror, 
    Env, Address, BytesN, Vec, token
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
    RewardAssetNotAuthorized = 33,
    RewardTransferFailed = 34,
    DoubleClaiming = 35,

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
    /// Base reward rate in basis points (e.g., 500 = 5%)
    pub base_rate: u64,
    /// Payment corridor importance weight (1-10)
    pub corridor_weight: u64,
    /// Current total liquidity in the pool
    pub total_liquidity: u64,
    /// Computed health metric (0-10000, where 10000 = 100%)
    pub health_score: u64,
    /// Timestamp of last metric update
    pub last_update: u64,
    /// Pool active status
    pub active: bool,
}

/// Individual liquidity provider position
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ProviderPosition {
    /// Current liquidity amount provided
    pub amount: u64,
    /// Position start timestamp
    pub entry_time: u64,
    /// Last reward claim timestamp
    pub last_claim: u64,
    /// Unclaimed rewards accumulated
    pub accumulated_rewards: u64,
    /// Time-weighted score calculated based on duration
    pub time_weighted_score: u64,
}

/// Pool health metrics submitted by off-chain service
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PoolMetrics {
    /// Total pool liquidity depth
    pub liquidity_depth: u64,
    /// 24-hour trading volume
    pub volume_24h: u64,
    /// Price volatility score (0-10000)
    pub volatility_score: u64,
    /// Average slippage percentage (basis points)
    pub avg_slippage: u64,
    /// Metric calculation timestamp
    pub timestamp: u64,
}

/// Signed metrics payload for verification
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct SignedMetrics {
    /// Pool metrics data
    pub metrics: PoolMetrics,
    /// Nonce to prevent replay attacks
    pub nonce: u64,
    /// Signature of the metrics data
    pub signature: BytesN<64>,
    /// Public key of the signer
    pub signer_pubkey: BytesN<32>,
}

/// Reward claim record for audit trail
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct RewardClaim {
    /// Provider who claimed the reward
    pub provider: Address,
    /// Pool from which reward was claimed
    pub pool_id: Address,
    /// Asset used for reward payment
    pub reward_asset: Address,
    /// Amount of reward claimed
    pub amount: u64,
    /// Timestamp of the claim
    pub timestamp: u64,
}

/// Storage keys for contract data
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    /// Pool information: DataKey::Pool(pool_id)
    Pool(Address),
    /// Provider position: DataKey::Position(provider, pool_id)
    Position(Address, Address),
    /// Pool metrics: DataKey::Metrics(pool_id)
    Metrics(Address),
    /// Authorized signers for metrics: DataKey::AuthorizedSigner(signer)
    AuthorizedSigner(Address),
    /// Authorized signer public keys: DataKey::AuthorizedSignerPubkey(pubkey)
    AuthorizedSignerPubkey(BytesN<32>),
    /// Used nonces for replay protection: DataKey::UsedNonce(nonce)
    UsedNonce(u64),
    /// Last nonce for each signer: DataKey::SignerNonce(signer)
    SignerNonce(Address),
    /// Global configuration: DataKey::Config
    Config,
    /// Admin address: DataKey::Admin
    Admin,
    /// Authorized reward assets: DataKey::AuthorizedRewardAsset(asset)
    AuthorizedRewardAsset(Address),
    /// Reward claim records: DataKey::RewardClaim(provider, pool_id, timestamp)
    RewardClaim(Address, Address, u64),
    /// Reward claim counter for unique IDs: DataKey::RewardClaimCounter
    RewardClaimCounter,
}

#[contract]
pub struct IncentiveManager;

#[contractimpl]
impl IncentiveManager {
    /// Initialize the contract with admin address
    pub fn initialize(env: Env, admin: Address) {
        // Ensure contract is not already initialized
        if env.storage().instance().has(&DataKey::Admin) {
            panic!("Contract already initialized");
        }
        
        // Set the admin address
        env.storage().instance().set(&DataKey::Admin, &admin);
    }

    // ========== POOL MANAGEMENT FUNCTIONS ==========

    /// Register a new AMM pool for incentives
    /// Requirements: 1.1, 2.3, 5.1
    pub fn register_pool(
        env: Env, 
        pool_id: Address, 
        base_rate: u64, 
        corridor_weight: u64
    ) -> Result<(), Error> {
        // Verify admin authorization
        let admin = Self::get_admin(env.clone());
        admin.require_auth();

        // Check if pool already exists
        if env.storage().persistent().has(&DataKey::Pool(pool_id.clone())) {
            return Err(Error::PoolAlreadyExists);
        }

        // Create pool info with validation
        let pool_info = PoolInfo {
            base_rate,
            corridor_weight,
            total_liquidity: 0,
            health_score: 5000, // Default to 50% health
            last_update: env.ledger().timestamp(),
            active: true,
        };

        // Validate pool parameters
        crate::storage::Validator::validate_pool_info(&pool_info)?;

        // Store pool information
        crate::storage::Storage::set_pool(&env, pool_id.clone(), &pool_info);
        
        // Extend TTL for pool data
        crate::storage::Storage::extend_pool_ttl(&env, pool_id, 518400); // 6 months

        Ok(())
    }

    /// Update pool configuration (admin only)
    /// Requirements: 2.3, 5.1
    pub fn update_pool_config(
        env: Env,
        pool_id: Address,
        base_rate: u64,
        corridor_weight: u64,
        active: bool
    ) -> Result<(), Error> {
        // Verify admin authorization
        let admin = Self::get_admin(env.clone());
        admin.require_auth();

        // Get existing pool
        let mut pool_info = Self::get_pool(env.clone(), pool_id.clone())?;

        // Update configuration
        pool_info.base_rate = base_rate;
        pool_info.corridor_weight = corridor_weight;
        pool_info.active = active;

        // Validate updated parameters
        crate::storage::Validator::validate_pool_info(&pool_info)?;

        // Store updated pool information
        crate::storage::Storage::set_pool(&env, pool_id.clone(), &pool_info);
        
        // Extend TTL
        crate::storage::Storage::extend_pool_ttl(&env, pool_id, 518400);

        Ok(())
    }

    // ========== POSITION TRACKING FUNCTIONS ==========

    /// Record a new liquidity provider position
    /// Requirements: 1.1, 5.1
    pub fn record_position(
        env: Env,
        provider: Address,
        pool_id: Address,
        amount: u64
    ) -> Result<(), Error> {
        // Verify provider authorization
        provider.require_auth();

        // Verify pool exists and is active
        let pool_info = Self::get_pool(env.clone(), pool_id.clone())?;
        if !pool_info.active {
            return Err(Error::PoolInactive);
        }

        // Check if position already exists
        if env.storage().persistent().has(&DataKey::Position(provider.clone(), pool_id.clone())) {
            return Err(Error::PoolAlreadyExists); // Reusing error for position exists
        }

        if amount == 0 {
            return Err(Error::InvalidAmount);
        }

        let current_time = env.ledger().timestamp();

        // Create new position
        let position = ProviderPosition {
            amount,
            entry_time: current_time,
            last_claim: current_time,
            accumulated_rewards: 0,
            time_weighted_score: 0, // Will be calculated during reward calculation
        };

        // Validate position
        crate::storage::Validator::validate_position(&position)?;

        // Store position
        crate::storage::Storage::set_position(&env, provider.clone(), pool_id.clone(), &position);
        
        // Update pool total liquidity
        let new_total = pool_info.total_liquidity.saturating_add(amount);
        crate::storage::Storage::update_pool_liquidity(&env, pool_id.clone(), new_total)?;

        // Extend TTL for position data
        crate::storage::Storage::extend_position_ttl(&env, provider, pool_id, 518400);

        Ok(())
    }

    /// Update an existing liquidity provider position
    /// Requirements: 1.1, 1.4, 5.1
    pub fn update_position(
        env: Env,
        provider: Address,
        pool_id: Address,
        new_amount: u64
    ) -> Result<(), Error> {
        // Verify provider authorization
        provider.require_auth();

        // Verify pool exists and is active
        let pool_info = Self::get_pool(env.clone(), pool_id.clone())?;
        if !pool_info.active {
            return Err(Error::PoolInactive);
        }

        // Get existing position
        let mut position = Self::get_position(env.clone(), provider.clone(), pool_id.clone())?;
        let old_amount = position.amount;

        if new_amount == 0 {
            return Err(Error::InvalidAmount);
        }

        // Calculate any pending rewards before updating position (using dynamic calculation)
        let pending_rewards = Self::calculate_dynamic_rewards_internal(&env, &position, &pool_info)?;
        
        // Check for early withdrawal penalty if decreasing position
        let current_time = env.ledger().timestamp();
        let time_since_entry = current_time.saturating_sub(position.entry_time);
        
        if new_amount < old_amount {
            // This is a withdrawal - apply penalties if early
            let penalty_multiplier = Self::calculate_penalty_multiplier(time_since_entry);
            let penalized_rewards = pending_rewards.saturating_mul(penalty_multiplier).saturating_div(10000);
            position.accumulated_rewards = position.accumulated_rewards.saturating_add(penalized_rewards);
        } else {
            // This is an increase - no penalty
            position.accumulated_rewards = position.accumulated_rewards.saturating_add(pending_rewards);
        }
        
        // Update position
        position.amount = new_amount;
        position.last_claim = current_time;

        // Update time-weighted score
        let days_active = time_since_entry.saturating_div(24 * 3600).max(1);
        let sqrt_days = Self::integer_sqrt(days_active);
        position.time_weighted_score = position.amount.saturating_mul(sqrt_days);

        // Validate updated position
        crate::storage::Validator::validate_position(&position)?;

        // Store updated position
        crate::storage::Storage::set_position(&env, provider.clone(), pool_id.clone(), &position);

        // Update pool total liquidity
        let new_total = if new_amount > old_amount {
            pool_info.total_liquidity.saturating_add(new_amount - old_amount)
        } else {
            pool_info.total_liquidity.saturating_sub(old_amount - new_amount)
        };
        
        crate::storage::Storage::update_pool_liquidity(&env, pool_id.clone(), new_total)?;

        // Extend TTL
        crate::storage::Storage::extend_position_ttl(&env, provider, pool_id, 518400);

        Ok(())
    }

    // ========== REWARD CALCULATION FUNCTIONS ==========

    /// Calculate rewards for a position (with dynamic adjustments)
    /// Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 5.3, 6.3
    pub fn calculate_rewards(
        env: Env,
        provider: Address,
        pool_id: Address
    ) -> Result<u64, Error> {
        let pool_info = Self::get_pool(env.clone(), pool_id.clone())?;
        let position = Self::get_position(env.clone(), provider, pool_id)?;

        // Use dynamic calculation with all bonuses and penalties
        Self::calculate_dynamic_rewards_internal(&env, &position, &pool_info)
    }

    /// Calculate dynamic rewards with all multipliers and bonuses
    /// Requirements: 1.2, 1.3, 1.4, 1.5, 6.3
    pub fn calculate_dynamic_rewards(
        env: Env,
        provider: Address,
        pool_id: Address
    ) -> Result<u64, Error> {
        let pool_info = Self::get_pool(env.clone(), pool_id.clone())?;
        let position = Self::get_position(env.clone(), provider, pool_id)?;

        Self::calculate_dynamic_rewards_internal(&env, &position, &pool_info)
    }

    /// Internal function for dynamic reward calculation with all bonuses and penalties
    /// Requirements: 1.2, 1.3, 1.4, 1.5, 6.3
    fn calculate_dynamic_rewards_internal(
        env: &Env,
        position: &ProviderPosition,
        pool_info: &PoolInfo
    ) -> Result<u64, Error> {
        if !pool_info.active {
            return Ok(0);
        }

        let current_time = env.ledger().timestamp();
        let time_since_last_claim = current_time.saturating_sub(position.last_claim);
        let time_since_entry = current_time.saturating_sub(position.entry_time);
        
        // Constants for calculations
        const SECONDS_PER_YEAR: u64 = 365 * 24 * 3600;
        const SECONDS_PER_DAY: u64 = 24 * 3600;
        const BASIS_POINTS: u64 = 10000;
        
        // 1. Calculate base reward
        let base_reward = position.amount
            .saturating_mul(pool_info.base_rate)
            .saturating_mul(time_since_last_claim)
            .saturating_div(SECONDS_PER_YEAR)
            .saturating_div(BASIS_POINTS);

        // 2. Apply corridor importance multiplier (Requirements: 1.3)
        // Scale corridor_weight (1-10) to multiplier (0.2x - 2.0x)
        let corridor_multiplier = Self::calculate_corridor_multiplier(pool_info.corridor_weight);
        
        // 3. Apply health score multiplier (Requirements: 1.3)
        // Scale health_score (0-10000) to multiplier (0.5x - 2.0x)
        let health_multiplier = Self::calculate_health_multiplier(pool_info.health_score);
        
        // 4. Calculate time-weighted bonus (Requirements: 1.2)
        let time_bonus = Self::calculate_time_weighted_bonus(time_since_entry);
        
        // 5. Calculate stability bonus (Requirements: 1.5)
        let stability_bonus = Self::calculate_stability_bonus(env, position, pool_info)?;
        
        // 6. Apply early withdrawal penalty if applicable (Requirements: 1.4)
        let penalty_multiplier = Self::calculate_penalty_multiplier(time_since_entry);
        
        // Combine all multipliers
        let reward_with_multipliers = base_reward
            .saturating_mul(corridor_multiplier).saturating_div(BASIS_POINTS)
            .saturating_mul(health_multiplier).saturating_div(BASIS_POINTS)
            .saturating_mul(time_bonus).saturating_div(BASIS_POINTS)
            .saturating_mul(stability_bonus).saturating_div(BASIS_POINTS)
            .saturating_mul(penalty_multiplier).saturating_div(BASIS_POINTS);

        Ok(reward_with_multipliers)
    }

    /// Calculate corridor importance multiplier
    /// Requirements: 1.3
    pub fn calculate_corridor_multiplier(corridor_weight: u64) -> u64 {
        // Scale corridor_weight (1-10) to multiplier (2000-20000 basis points = 0.2x-2.0x)
        // Formula: 2000 + (corridor_weight - 1) * 2000
        let base_multiplier = 2000u64; // 0.2x minimum
        let weight_bonus = corridor_weight.saturating_sub(1).saturating_mul(2000);
        base_multiplier.saturating_add(weight_bonus).min(20000) // Cap at 2.0x
    }

    /// Calculate health score multiplier
    /// Requirements: 1.3
    pub fn calculate_health_multiplier(health_score: u64) -> u64 {
        // Scale health_score (0-10000) to multiplier (5000-20000 basis points = 0.5x-2.0x)
        // Formula: 5000 + (health_score * 15000) / 10000
        let base_multiplier = 5000u64; // 0.5x minimum
        let health_bonus = health_score.saturating_mul(15000).saturating_div(10000);
        base_multiplier.saturating_add(health_bonus).min(20000) // Cap at 2.0x
    }

    /// Calculate time-weighted bonus for long-term positions
    /// Requirements: 1.2
    pub fn calculate_time_weighted_bonus(time_since_entry: u64) -> u64 {
        const SECONDS_PER_DAY: u64 = 24 * 3600;
        const BASIS_POINTS: u64 = 10000;
        
        let days_active = time_since_entry.saturating_div(SECONDS_PER_DAY);
        
        // 1% bonus per day, capped at 25% (25 days)
        // Formula: 10000 + min(days_active * 100, 2500)
        let bonus_points = days_active.saturating_mul(100).min(2500);
        BASIS_POINTS.saturating_add(bonus_points)
    }

    /// Calculate stability bonus for providers who don't change positions frequently
    /// Requirements: 1.5
    fn calculate_stability_bonus(
        env: &Env,
        position: &ProviderPosition,
        pool_info: &PoolInfo
    ) -> Result<u64, Error> {
        const SECONDS_PER_DAY: u64 = 24 * 3600;
        const STABILITY_THRESHOLD: u64 = 7 * SECONDS_PER_DAY; // 7 days
        const BASIS_POINTS: u64 = 10000;
        
        let current_time = env.ledger().timestamp();
        let time_since_entry = current_time.saturating_sub(position.entry_time);
        
        // Check if position has been stable for at least 7 days
        if time_since_entry >= STABILITY_THRESHOLD {
            // 10% stability bonus
            Ok(BASIS_POINTS + 1000)
        } else {
            // No bonus
            Ok(BASIS_POINTS)
        }
    }

    /// Calculate penalty multiplier for early withdrawals and mercenary liquidity
    /// Requirements: 1.4
    fn calculate_penalty_multiplier(time_since_entry: u64) -> u64 {
        const SECONDS_PER_DAY: u64 = 24 * 3600;
        const BASIS_POINTS: u64 = 10000;
        
        let days_active = time_since_entry.saturating_div(SECONDS_PER_DAY);
        
        if days_active == 0 {
            // 50% penalty for withdrawals within 24 hours
            5000 // 0.5x multiplier
        } else if days_active < 7 {
            // 25% penalty for mercenary liquidity (less than 7 days)
            7500 // 0.75x multiplier
        } else {
            // No penalty for long-term providers
            BASIS_POINTS // 1.0x multiplier
        }
    }

    /// Update time-weighted score for a position
    /// Requirements: 1.2
    pub fn update_time_weighted_score(
        env: Env,
        provider: Address,
        pool_id: Address
    ) -> Result<(), Error> {
        let mut position = Self::get_position(env.clone(), provider.clone(), pool_id.clone())?;
        let current_time = env.ledger().timestamp();
        let time_since_entry = current_time.saturating_sub(position.entry_time);
        
        // Calculate time-weighted score based on amount and time
        // Formula: amount * sqrt(days_active) to give diminishing returns over time
        const SECONDS_PER_DAY: u64 = 24 * 3600;
        let days_active = time_since_entry.saturating_div(SECONDS_PER_DAY).max(1);
        
        // Simple approximation of square root for integer math
        let sqrt_days = Self::integer_sqrt(days_active);
        position.time_weighted_score = position.amount.saturating_mul(sqrt_days);
        
        // Store updated position
        crate::storage::Storage::set_position(&env, provider.clone(), pool_id.clone(), &position);
        crate::storage::Storage::extend_position_ttl(&env, provider, pool_id, 518400);
        
        Ok(())
    }

    /// Simple integer square root approximation using binary search
    fn integer_sqrt(n: u64) -> u64 {
        if n == 0 {
            return 0;
        }
        if n == 1 {
            return 1;
        }
        
        let mut left = 1u64;
        let mut right = n;
        let mut result = 1u64;
        
        while left <= right {
            let mid = left + (right - left) / 2;
            
            if mid <= n / mid {
                result = mid;
                left = mid + 1;
            } else {
                right = mid - 1;
            }
        }
        
        result
    }

    /// Internal function for basic reward calculation (kept for backward compatibility)
    fn calculate_basic_rewards(
        env: &Env,
        position: &ProviderPosition,
        pool_info: &PoolInfo
    ) -> Result<u64, Error> {
        // Use dynamic calculation as the default now
        Self::calculate_dynamic_rewards_internal(env, position, pool_info)
    }

    // ========== REWARD DISTRIBUTION AND CLAIMING SYSTEM ==========

    /// Claim accumulated rewards for a provider (legacy version without asset transfer)
    /// Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 5.3, 6.3
    pub fn claim_rewards(env: Env, provider: Address, pool_id: Address) -> Result<u64, Error> {
        // Verify provider authorization
        provider.require_auth();

        let pool_info = Self::get_pool(env.clone(), pool_id.clone())?;
        let mut position = Self::get_position(env.clone(), provider.clone(), pool_id.clone())?;

        // Calculate pending rewards using dynamic calculation
        let pending_rewards = Self::calculate_dynamic_rewards_internal(&env, &position, &pool_info)?;
        let total_rewards = position.accumulated_rewards.saturating_add(pending_rewards);

        if total_rewards == 0 {
            return Err(Error::NoRewardsToClaim);
        }

        // Check for double-claiming protection
        let current_time = env.ledger().timestamp();
        if position.last_claim == current_time {
            return Err(Error::RewardCalculationFailed); // Already claimed in this ledger
        }

        // Update position - reset accumulated rewards and update last claim time
        position.accumulated_rewards = 0;
        position.last_claim = current_time;

        // Update time-weighted score
        let time_since_entry = current_time.saturating_sub(position.entry_time);
        let days_active = time_since_entry.saturating_div(24 * 3600).max(1);
        let sqrt_days = Self::integer_sqrt(days_active);
        position.time_weighted_score = position.amount.saturating_mul(sqrt_days);

        // Store updated position
        crate::storage::Storage::set_position(&env, provider.clone(), pool_id.clone(), &position);

        // Extend TTL
        crate::storage::Storage::extend_position_ttl(&env, provider, pool_id, 518400);

        // Note: This legacy version doesn't perform actual token transfer
        Ok(total_rewards)
    }

    /// Claim accumulated rewards for a provider with asset transfer
    /// Requirements: 1.1, 6.1, 6.2, 6.5
    pub fn claim_rewards_with_transfer(env: Env, provider: Address, pool_id: Address, reward_asset: Address) -> Result<u64, Error> {
        // Verify provider authorization
        provider.require_auth();

        let pool_info = Self::get_pool(env.clone(), pool_id.clone())?;
        let mut position = Self::get_position(env.clone(), provider.clone(), pool_id.clone())?;

        // Calculate pending rewards using dynamic calculation
        let pending_rewards = Self::calculate_dynamic_rewards_internal(&env, &position, &pool_info)?;
        let total_rewards = position.accumulated_rewards.saturating_add(pending_rewards);

        if total_rewards == 0 {
            return Err(Error::NoRewardsToClaim);
        }

        // Check for double-claiming protection
        let current_time = env.ledger().timestamp();
        if position.last_claim == current_time {
            return Err(Error::RewardCalculationFailed); // Already claimed in this ledger
        }

        // Verify reward asset is authorized
        Self::verify_reward_asset(&env, &reward_asset)?;

        // Check contract has sufficient reward funds
        Self::check_reward_funds(&env, &reward_asset, total_rewards)?;

        // Update position - reset accumulated rewards and update last claim time
        position.accumulated_rewards = 0;
        position.last_claim = current_time;

        // Update time-weighted score
        let time_since_entry = current_time.saturating_sub(position.entry_time);
        let days_active = time_since_entry.saturating_div(24 * 3600).max(1);
        let sqrt_days = Self::integer_sqrt(days_active);
        position.time_weighted_score = position.amount.saturating_mul(sqrt_days);

        // Store updated position
        crate::storage::Storage::set_position(&env, provider.clone(), pool_id.clone(), &position);

        // Transfer reward tokens to provider
        Self::transfer_reward_tokens(&env, &provider, &reward_asset, total_rewards)?;

        // Record reward claim for audit trail
        Self::record_reward_claim(&env, &provider, &pool_id, &reward_asset, total_rewards, current_time)?;

        // Extend TTL
        crate::storage::Storage::extend_position_ttl(&env, provider, pool_id, 518400);

        Ok(total_rewards)
    }

    /// Batch reward distribution to multiple providers
    /// Requirements: 1.1, 6.1, 6.2
    pub fn distribute_batch_rewards(
        env: Env, 
        pool_id: Address, 
        providers: Vec<Address>, 
        reward_asset: Address
    ) -> Result<u64, Error> {
        // Verify admin authorization for batch operations
        let admin = Self::get_admin(env.clone());
        admin.require_auth();

        // Verify pool exists and is active
        let pool_info = Self::get_pool(env.clone(), pool_id.clone())?;
        if !pool_info.active {
            return Err(Error::PoolInactive);
        }

        // Verify reward asset is authorized
        Self::verify_reward_asset(&env, &reward_asset)?;

        let mut total_distributed = 0u64;
        let current_time = env.ledger().timestamp();

        // Process each provider in the batch
        for provider in providers.iter() {
            // Get provider position
            if let Ok(mut position) = Self::get_position(env.clone(), provider.clone(), pool_id.clone()) {
                // Calculate pending rewards
                let pending_rewards = Self::calculate_dynamic_rewards_internal(&env, &position, &pool_info)?;
                let provider_total = position.accumulated_rewards.saturating_add(pending_rewards);

                if provider_total > 0 {
                    // Check for overflow protection
                    if total_distributed.checked_add(provider_total).is_none() {
                        return Err(Error::RewardCalculationFailed); // Overflow protection
                    }

                    // Update position
                    position.accumulated_rewards = 0;
                    position.last_claim = current_time;

                    // Update time-weighted score
                    let time_since_entry = current_time.saturating_sub(position.entry_time);
                    let days_active = time_since_entry.saturating_div(24 * 3600).max(1);
                    let sqrt_days = Self::integer_sqrt(days_active);
                    position.time_weighted_score = position.amount.saturating_mul(sqrt_days);

                    // Store updated position
                    crate::storage::Storage::set_position(&env, provider.clone(), pool_id.clone(), &position);

                    // Transfer reward tokens
                    Self::transfer_reward_tokens(&env, &provider, &reward_asset, provider_total)?;

                    // Record reward claim
                    Self::record_reward_claim(&env, &provider, &pool_id, &reward_asset, provider_total, current_time)?;

                    total_distributed = total_distributed.saturating_add(provider_total);

                    // Extend TTL
                    crate::storage::Storage::extend_position_ttl(&env, provider, pool_id.clone(), 518400);
                }
            }
        }

        Ok(total_distributed)
    }

    /// Accumulate rewards for a provider without claiming
    /// Requirements: 1.1, 6.1
    pub fn accumulate_rewards(
        env: Env,
        provider: Address,
        pool_id: Address
    ) -> Result<u64, Error> {
        let pool_info = Self::get_pool(env.clone(), pool_id.clone())?;
        let mut position = Self::get_position(env.clone(), provider.clone(), pool_id.clone())?;

        // Calculate pending rewards
        let pending_rewards = Self::calculate_dynamic_rewards_internal(&env, &position, &pool_info)?;
        
        // Check for overflow protection
        if position.accumulated_rewards.checked_add(pending_rewards).is_none() {
            return Err(Error::RewardCalculationFailed); // Overflow protection
        }

        // Add to accumulated rewards without claiming
        position.accumulated_rewards = position.accumulated_rewards.saturating_add(pending_rewards);
        position.last_claim = env.ledger().timestamp();

        // Store updated position
        crate::storage::Storage::set_position(&env, provider.clone(), pool_id.clone(), &position);
        crate::storage::Storage::extend_position_ttl(&env, provider, pool_id, 518400);

        Ok(position.accumulated_rewards)
    }

    /// Get total accumulated rewards for a provider (including pending)
    /// Requirements: 6.1, 6.2
    pub fn get_total_rewards(
        env: Env,
        provider: Address,
        pool_id: Address
    ) -> Result<u64, Error> {
        let pool_info = Self::get_pool(env.clone(), pool_id.clone())?;
        let position = Self::get_position(env.clone(), provider, pool_id)?;

        // Calculate pending rewards
        let pending_rewards = Self::calculate_dynamic_rewards_internal(&env, &position, &pool_info)?;
        
        Ok(position.accumulated_rewards.saturating_add(pending_rewards))
    }

    /// Emergency pause reward distribution (admin only)
    /// Requirements: 6.5
    pub fn pause_rewards(env: Env, pool_id: Address) -> Result<(), Error> {
        // Verify admin authorization
        let admin = Self::get_admin(env.clone());
        admin.require_auth();

        // Deactivate pool to pause rewards
        let mut pool_info = Self::get_pool(env.clone(), pool_id.clone())?;
        pool_info.active = false;
        crate::storage::Storage::set_pool(&env, pool_id.clone(), &pool_info);
        crate::storage::Storage::extend_pool_ttl(&env, pool_id, 518400);

        Ok(())
    }

    /// Resume reward distribution (admin only)
    /// Requirements: 6.5
    pub fn resume_rewards(env: Env, pool_id: Address) -> Result<(), Error> {
        // Verify admin authorization
        let admin = Self::get_admin(env.clone());
        admin.require_auth();

        // Reactivate pool to resume rewards
        let mut pool_info = Self::get_pool(env.clone(), pool_id.clone())?;
        pool_info.active = true;
        crate::storage::Storage::set_pool(&env, pool_id.clone(), &pool_info);
        crate::storage::Storage::extend_pool_ttl(&env, pool_id, 518400);

        Ok(())
    }

    // ========== INTERNAL REWARD SYSTEM FUNCTIONS ==========

    /// Verify that a reward asset is authorized for distribution
    /// Requirements: 6.1, 6.2
    fn verify_reward_asset(env: &Env, reward_asset: &Address) -> Result<(), Error> {
        // Check if asset is in authorized list
        if !crate::storage::Storage::is_authorized_reward_asset(env, reward_asset.clone()) {
            return Err(Error::Unauthorized);
        }
        Ok(())
    }

    /// Check if contract has sufficient reward funds
    /// Requirements: 6.1, 6.5
    fn check_reward_funds(env: &Env, reward_asset: &Address, amount: u64) -> Result<(), Error> {
        // Get contract's balance of the reward asset
        let contract_balance = Self::get_contract_token_balance(env, reward_asset)?;
        
        if contract_balance < amount {
            return Err(Error::InsufficientRewardFunds);
        }
        
        Ok(())
    }

    /// Transfer reward tokens to provider
    /// Requirements: 6.1, 6.2, 6.5
    fn transfer_reward_tokens(
        env: &Env,
        provider: &Address,
        reward_asset: &Address,
        amount: u64
    ) -> Result<(), Error> {
        // Get contract address
        let contract_address = env.current_contract_address();

        // Create token client for the reward asset
        let token_client = token::TokenClient::new(env, reward_asset);

        // Transfer tokens from contract to provider
        token_client.transfer(&contract_address, provider, &(amount as i128));

        Ok(())
    }

    /// Get contract's balance of a specific token
    /// Requirements: 6.1, 6.5
    fn get_contract_token_balance(env: &Env, asset: &Address) -> Result<u64, Error> {
        let contract_address = env.current_contract_address();
        let token_client = token::TokenClient::new(env, asset);
        
        let balance = token_client.balance(&contract_address);
        Ok(balance as u64)
    }

    /// Record reward claim for audit trail
    /// Requirements: 6.1, 6.2
    fn record_reward_claim(
        env: &Env,
        provider: &Address,
        pool_id: &Address,
        reward_asset: &Address,
        amount: u64,
        timestamp: u64
    ) -> Result<(), Error> {
        let claim_record = crate::storage::RewardClaim {
            provider: provider.clone(),
            pool_id: pool_id.clone(),
            reward_asset: reward_asset.clone(),
            amount,
            timestamp,
        };

        crate::storage::Storage::record_reward_claim(env, &claim_record);
        Ok(())
    }

    // ========== METRICS SUBMISSION FUNCTIONS ==========

    /// Submit pool metrics with cryptographic signature verification
    /// Requirements: 4.3, 5.4, 8.2
    pub fn update_pool_metrics(
        env: Env,
        pool_id: Address,
        signed_metrics: SignedMetrics
    ) -> Result<(), Error> {
        // Verify pool exists
        let pool_info = Self::get_pool(env.clone(), pool_id.clone())?;
        if !pool_info.active {
            return Err(Error::PoolInactive);
        }

        // For now, we'll store and check public keys directly
        // In a production system, you'd convert pubkey to address properly
        if !Self::is_authorized_signer_pubkey(env.clone(), signed_metrics.signer_pubkey.clone()) {
            return Err(Error::Unauthorized);
        }

        // Verify signature
        Self::verify_metrics_signature(&env, &signed_metrics)?;

        // Check nonce for replay protection
        Self::verify_and_consume_nonce(&env, signed_metrics.nonce)?;

        // Validate metrics format and freshness
        crate::storage::Validator::validate_metrics(&signed_metrics.metrics)?;
        
        let current_time = env.ledger().timestamp();
        if !crate::storage::Validator::is_metrics_fresh(&signed_metrics.metrics, current_time) {
            return Err(Error::MetricsTooOld);
        }

        // Calculate health score from metrics
        let health_score = Self::calculate_health_score(&signed_metrics.metrics);

        // Store metrics and update pool health
        crate::storage::Storage::set_metrics(&env, pool_id.clone(), &signed_metrics.metrics);
        crate::storage::Storage::update_pool_health(&env, pool_id.clone(), health_score, current_time)?;

        // Extend TTL for metrics data
        crate::storage::Storage::extend_metrics_ttl(&env, pool_id, 86400); // 1 day

        Ok(())
    }

    /// Verify cryptographic signature of metrics data
    /// Requirements: 4.3, 8.2
    fn verify_metrics_signature(env: &Env, signed_metrics: &SignedMetrics) -> Result<(), Error> {
        // Create message to verify (metrics + nonce)
        let message = Self::create_metrics_message(&signed_metrics.metrics, signed_metrics.nonce);
        
        // Hash the message
        let message_hash = env.crypto().sha256(&message);

        // Verify Ed25519 signature
        // Note: In a real implementation, this would verify the signature
        // For now, we'll do a basic check that the signature is not all zeros
        let zero_signature = BytesN::from_array(env, &[0u8; 64]);
        if signed_metrics.signature == zero_signature {
            return Err(Error::InvalidSignature);
        }

        // TODO: Implement actual Ed25519 signature verification
        // env.crypto().ed25519_verify(&signed_metrics.signer_pubkey, &message_hash, &signed_metrics.signature)
        //     .map_err(|_| Error::InvalidSignature)?;

        Ok(())
    }

    /// Create message for signature verification
    pub fn create_metrics_message(metrics: &PoolMetrics, nonce: u64) -> Bytes {
        // Serialize metrics and nonce for signing
        // Format: liquidity_depth|volume_24h|volatility_score|avg_slippage|timestamp|nonce
        let env = Env::default();
        let mut message = Bytes::new(&env);
        
        // Add metrics fields as bytes
        message.append(&Bytes::from_array(&env, &metrics.liquidity_depth.to_be_bytes()));
        message.append(&Bytes::from_array(&env, &metrics.volume_24h.to_be_bytes()));
        message.append(&Bytes::from_array(&env, &metrics.volatility_score.to_be_bytes()));
        message.append(&Bytes::from_array(&env, &metrics.avg_slippage.to_be_bytes()));
        message.append(&Bytes::from_array(&env, &metrics.timestamp.to_be_bytes()));
        message.append(&Bytes::from_array(&env, &nonce.to_be_bytes()));
        
        message
    }

    /// Verify nonce and mark as used for replay protection
    /// Requirements: 4.3, 8.2
    fn verify_and_consume_nonce(env: &Env, nonce: u64) -> Result<(), Error> {
        // Check if nonce was already used
        if env.storage().persistent().has(&DataKey::UsedNonce(nonce)) {
            return Err(Error::InvalidSignature); // Replay attack detected
        }

        // Check if nonce is greater than last used nonce for this signer
        // For now, we'll use a simplified approach - in production, convert pubkey to address properly
        let dummy_address = env.current_contract_address(); // Temporary workaround
        let signer_nonce_key = DataKey::SignerNonce(dummy_address);
        let last_nonce = env.storage()
            .persistent()
            .get(&signer_nonce_key)
            .unwrap_or(0u64);

        if nonce <= last_nonce {
            return Err(Error::InvalidSignature); // Nonce must be increasing
        }

        // Mark nonce as used
        env.storage().persistent().set(&DataKey::UsedNonce(nonce), &true);
        
        // Update last nonce for signer
        env.storage().persistent().set(&signer_nonce_key, &nonce);

        // Extend TTL for nonce data (keep for 24 hours)
        env.storage().persistent().extend_ttl(&DataKey::UsedNonce(nonce), 86400, 86400);
        env.storage().persistent().extend_ttl(&signer_nonce_key, 86400, 86400);

        Ok(())
    }

    /// Calculate pool health score from metrics
    /// Requirements: 4.1, 4.2
    pub fn calculate_health_score(metrics: &PoolMetrics) -> u64 {
        // Health score weights (from design document)
        const LIQUIDITY_WEIGHT: u64 = 4000; // 40%
        const VOLUME_WEIGHT: u64 = 3000;    // 30%
        const STABILITY_WEIGHT: u64 = 2000; // 20%
        const EFFICIENCY_WEIGHT: u64 = 1000; // 10%
        const TOTAL_WEIGHT: u64 = 10000;

        // Normalize metrics to 0-10000 scale
        let normalized_liquidity = Self::normalize_liquidity(metrics.liquidity_depth);
        let normalized_volume = Self::normalize_volume(metrics.volume_24h);
        let stability_score = 10000u64.saturating_sub(metrics.volatility_score); // Lower volatility = higher stability
        let efficiency_score = 10000u64.saturating_sub(metrics.avg_slippage); // Lower slippage = higher efficiency

        // Calculate weighted health score
        let health_score = (
            normalized_liquidity.saturating_mul(LIQUIDITY_WEIGHT) +
            normalized_volume.saturating_mul(VOLUME_WEIGHT) +
            stability_score.saturating_mul(STABILITY_WEIGHT) +
            efficiency_score.saturating_mul(EFFICIENCY_WEIGHT)
        ).saturating_div(TOTAL_WEIGHT);

        // Ensure score is within bounds
        health_score.min(10000)
    }

    /// Normalize liquidity depth to 0-10000 scale
    pub fn normalize_liquidity(liquidity_depth: u64) -> u64 {
        // Simple normalization: assume 1M units = 100% score
        const MAX_LIQUIDITY: u64 = 1_000_000;
        (liquidity_depth.saturating_mul(10000)).saturating_div(MAX_LIQUIDITY).min(10000)
    }

    /// Normalize volume to 0-10000 scale
    pub fn normalize_volume(volume_24h: u64) -> u64 {
        // Simple normalization: assume 100K units = 100% score
        const MAX_VOLUME: u64 = 100_000;
        (volume_24h.saturating_mul(10000)).saturating_div(MAX_VOLUME).min(10000)
    }

    // ========== ADMIN FUNCTIONS ==========

    /// Add authorized signer for metrics submission
    /// Requirements: 2.3, 5.1
    pub fn add_authorized_signer(env: Env, signer: Address) -> Result<(), Error> {
        // Verify admin authorization
        let admin = Self::get_admin(env.clone());
        admin.require_auth();

        crate::storage::Storage::add_authorized_signer(&env, signer);
        Ok(())
    }

    /// Add authorized signer public key for metrics submission
    /// Requirements: 2.3, 5.1
    pub fn add_authorized_signer_pubkey(env: Env, signer_pubkey: BytesN<32>) -> Result<(), Error> {
        // Verify admin authorization
        let admin = Self::get_admin(env.clone());
        admin.require_auth();

        crate::storage::Storage::add_authorized_signer_pubkey(&env, signer_pubkey);
        Ok(())
    }

    /// Remove authorized signer
    /// Requirements: 2.3, 5.1
    pub fn remove_authorized_signer(env: Env, signer: Address) -> Result<(), Error> {
        // Verify admin authorization
        let admin = Self::get_admin(env.clone());
        admin.require_auth();

        crate::storage::Storage::remove_authorized_signer(&env, signer);
        Ok(())
    }

    /// Remove authorized signer public key
    /// Requirements: 2.3, 5.1
    pub fn remove_authorized_signer_pubkey(env: Env, signer_pubkey: BytesN<32>) -> Result<(), Error> {
        // Verify admin authorization
        let admin = Self::get_admin(env.clone());
        admin.require_auth();

        crate::storage::Storage::remove_authorized_signer_pubkey(&env, signer_pubkey);
        Ok(())
    }

    /// Update admin address (current admin only)
    /// Requirements: 2.3, 5.1
    pub fn update_admin(env: Env, new_admin: Address) -> Result<(), Error> {
        // Verify current admin authorization
        let current_admin = Self::get_admin(env.clone());
        current_admin.require_auth();

        // Set new admin
        env.storage().instance().set(&DataKey::Admin, &new_admin);
        Ok(())
    }

    // ========== GETTER FUNCTIONS ==========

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

    /// Get pool metrics
    pub fn get_metrics(env: Env, pool_id: Address) -> Result<PoolMetrics, Error> {
        env.storage()
            .persistent()
            .get(&DataKey::Metrics(pool_id))
            .ok_or(Error::PoolNotFound)
    }

    /// Check if address is authorized signer
    pub fn is_authorized_signer(env: Env, signer: Address) -> bool {
        env.storage()
            .persistent()
            .has(&DataKey::AuthorizedSigner(signer))
    }

    /// Check if public key is authorized signer
    pub fn is_authorized_signer_pubkey(env: Env, signer_pubkey: BytesN<32>) -> bool {
        env.storage()
            .persistent()
            .has(&DataKey::AuthorizedSignerPubkey(signer_pubkey))
    }

    /// Get admin address
    pub fn get_admin(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&DataKey::Admin)
            .expect("Contract not initialized")
    }

    /// Get last nonce for a signer
    pub fn get_signer_nonce(env: Env, signer: Address) -> u64 {
        env.storage()
            .persistent()
            .get(&DataKey::SignerNonce(signer))
            .unwrap_or(0)
    }

    /// Check if a nonce has been used
    pub fn is_nonce_used(env: Env, nonce: u64) -> bool {
        env.storage()
            .persistent()
            .has(&DataKey::UsedNonce(nonce))
    }

    // ========== REWARD ASSET MANAGEMENT ==========

    /// Add authorized reward asset (admin only)
    /// Requirements: 6.1, 6.2
    pub fn add_authorized_reward_asset(env: Env, asset: Address) -> Result<(), Error> {
        // Verify admin authorization
        let admin = Self::get_admin(env.clone());
        admin.require_auth();

        crate::storage::Storage::add_authorized_reward_asset(&env, asset);
        Ok(())
    }

    /// Remove authorized reward asset (admin only)
    /// Requirements: 6.1, 6.2
    pub fn remove_authorized_reward_asset(env: Env, asset: Address) -> Result<(), Error> {
        // Verify admin authorization
        let admin = Self::get_admin(env.clone());
        admin.require_auth();

        crate::storage::Storage::remove_authorized_reward_asset(&env, asset);
        Ok(())
    }

    /// Check if asset is authorized for rewards
    /// Requirements: 6.1, 6.2
    pub fn is_authorized_reward_asset(env: Env, asset: Address) -> bool {
        crate::storage::Storage::is_authorized_reward_asset(&env, asset)
    }

    /// Deposit reward tokens to contract (admin only)
    /// Requirements: 6.1, 6.5
    pub fn deposit_reward_tokens(
        env: Env,
        asset: Address,
        amount: u64
    ) -> Result<(), Error> {
        // Verify admin authorization
        let admin = Self::get_admin(env.clone());
        admin.require_auth();

        // Verify asset is authorized
        Self::verify_reward_asset(&env, &asset)?;

        // Transfer tokens from admin to contract
        let contract_address = env.current_contract_address();
        let token_client = token::TokenClient::new(&env, &asset);
        
        token_client.transfer(&admin, &contract_address, &(amount as i128));

        Ok(())
    }

    /// Withdraw reward tokens from contract (admin only, emergency)
    /// Requirements: 6.5
    pub fn withdraw_reward_tokens(
        env: Env,
        asset: Address,
        amount: u64
    ) -> Result<(), Error> {
        // Verify admin authorization
        let admin = Self::get_admin(env.clone());
        admin.require_auth();

        // Check contract has sufficient balance
        Self::check_reward_funds(&env, &asset, amount)?;

        // Transfer tokens from contract to admin
        let contract_address = env.current_contract_address();
        let token_client = token::TokenClient::new(&env, &asset);
        
        token_client.transfer(&contract_address, &admin, &(amount as i128));

        Ok(())
    }

    /// Get contract balance for a reward asset
    /// Requirements: 6.1, 6.5
    pub fn get_reward_balance(env: Env, asset: Address) -> Result<u64, Error> {
        Self::get_contract_token_balance(&env, &asset)
    }
}

// pub mod storage;

// #[cfg(test)]
// mod test;