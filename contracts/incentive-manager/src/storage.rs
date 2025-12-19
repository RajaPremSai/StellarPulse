use soroban_sdk::{Env, Address, BytesN, contracttype};
use crate::{DataKey, PoolInfo, ProviderPosition, PoolMetrics, SignedMetrics, Error};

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

/// Storage utilities for the IncentiveManager contract
pub struct Storage;

impl Storage {
    /// Store pool information
    pub fn set_pool(env: &Env, pool_id: Address, pool_info: &PoolInfo) {
        env.storage()
            .persistent()
            .set(&DataKey::Pool(pool_id), pool_info);
    }

    /// Store provider position
    pub fn set_position(env: &Env, provider: Address, pool_id: Address, position: &ProviderPosition) {
        env.storage()
            .persistent()
            .set(&DataKey::Position(provider, pool_id), position);
    }

    /// Store pool metrics
    pub fn set_metrics(env: &Env, pool_id: Address, metrics: &PoolMetrics) {
        env.storage()
            .persistent()
            .set(&DataKey::Metrics(pool_id), metrics);
    }

    /// Add authorized signer
    pub fn add_authorized_signer(env: &Env, signer: Address) {
        env.storage()
            .persistent()
            .set(&DataKey::AuthorizedSigner(signer), &true);
    }

    /// Remove authorized signer
    pub fn remove_authorized_signer(env: &Env, signer: Address) {
        env.storage()
            .persistent()
            .remove(&DataKey::AuthorizedSigner(signer));
    }

    /// Update pool liquidity
    pub fn update_pool_liquidity(env: &Env, pool_id: Address, new_liquidity: u64) -> Result<(), Error> {
        let mut pool_info: PoolInfo = env.storage()
            .persistent()
            .get(&DataKey::Pool(pool_id.clone()))
            .ok_or(Error::PoolNotFound)?;
        
        pool_info.total_liquidity = new_liquidity;
        Self::set_pool(env, pool_id, &pool_info);
        Ok(())
    }

    /// Update pool health score
    pub fn update_pool_health(env: &Env, pool_id: Address, health_score: u64, timestamp: u64) -> Result<(), Error> {
        let mut pool_info: PoolInfo = env.storage()
            .persistent()
            .get(&DataKey::Pool(pool_id.clone()))
            .ok_or(Error::PoolNotFound)?;
        
        pool_info.health_score = health_score;
        pool_info.last_update = timestamp;
        Self::set_pool(env, pool_id, &pool_info);
        Ok(())
    }

    /// Extend pool TTL to prevent expiration
    pub fn extend_pool_ttl(env: &Env, pool_id: Address, extend_to: u32) {
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Pool(pool_id), extend_to, extend_to);
    }

    /// Extend position TTL to prevent expiration
    pub fn extend_position_ttl(env: &Env, provider: Address, pool_id: Address, extend_to: u32) {
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Position(provider, pool_id), extend_to, extend_to);
    }

    /// Extend metrics TTL to prevent expiration
    pub fn extend_metrics_ttl(env: &Env, pool_id: Address, extend_to: u32) {
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::Metrics(pool_id), extend_to, extend_to);
    }

    /// Store nonce usage for replay protection
    pub fn mark_nonce_used(env: &Env, nonce: u64) {
        env.storage()
            .persistent()
            .set(&DataKey::UsedNonce(nonce), &true);
    }

    /// Update signer's last nonce
    pub fn update_signer_nonce(env: &Env, signer: Address, nonce: u64) {
        env.storage()
            .persistent()
            .set(&DataKey::SignerNonce(signer), &nonce);
    }

    /// Add authorized signer public key
    pub fn add_authorized_signer_pubkey(env: &Env, signer_pubkey: BytesN<32>) {
        env.storage()
            .persistent()
            .set(&DataKey::AuthorizedSignerPubkey(signer_pubkey), &true);
    }

    /// Remove authorized signer public key
    pub fn remove_authorized_signer_pubkey(env: &Env, signer_pubkey: BytesN<32>) {
        env.storage()
            .persistent()
            .remove(&DataKey::AuthorizedSignerPubkey(signer_pubkey));
    }

    /// Add authorized reward asset
    pub fn add_authorized_reward_asset(env: &Env, asset: Address) {
        env.storage()
            .persistent()
            .set(&DataKey::AuthorizedRewardAsset(asset.clone()), &true);
        
        // Extend TTL for reward asset authorization
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::AuthorizedRewardAsset(asset), 518400, 518400);
    }

    /// Remove authorized reward asset
    pub fn remove_authorized_reward_asset(env: &Env, asset: Address) {
        env.storage()
            .persistent()
            .remove(&DataKey::AuthorizedRewardAsset(asset));
    }

    /// Check if asset is authorized for rewards
    pub fn is_authorized_reward_asset(env: &Env, asset: Address) -> bool {
        env.storage()
            .persistent()
            .has(&DataKey::AuthorizedRewardAsset(asset.clone()))
    }

    /// Record a reward claim for audit trail
    pub fn record_reward_claim(env: &Env, claim: &RewardClaim) {
        // Get and increment claim counter for unique ID
        let counter = env.storage()
            .persistent()
            .get(&DataKey::RewardClaimCounter)
            .unwrap_or(0u64);
        
        let new_counter = counter.saturating_add(1);
        env.storage()
            .persistent()
            .set(&DataKey::RewardClaimCounter, &new_counter);

        // Store claim record with unique key
        let claim_key = DataKey::RewardClaim(
            claim.provider.clone(),
            claim.pool_id.clone(),
            claim.timestamp
        );
        
        env.storage()
            .persistent()
            .set(&claim_key, claim);

        // Extend TTL for claim records (keep for 1 year)
        env.storage()
            .persistent()
            .extend_ttl(&claim_key, 31536000, 31536000);
        
        env.storage()
            .persistent()
            .extend_ttl(&DataKey::RewardClaimCounter, 31536000, 31536000);
    }

    /// Get reward claim record
    pub fn get_reward_claim(env: &Env, provider: Address, pool_id: Address, timestamp: u64) -> Option<RewardClaim> {
        env.storage()
            .persistent()
            .get(&DataKey::RewardClaim(provider, pool_id, timestamp))
    }
}

/// Validation utilities for data structures
pub struct Validator;

impl Validator {
    /// Validate pool information
    pub fn validate_pool_info(pool_info: &PoolInfo) -> Result<(), Error> {
        // Base rate should be reasonable (0-10000 basis points = 0-100%)
        if pool_info.base_rate > 10000 {
            return Err(Error::ParameterOutOfRange);
        }

        // Corridor weight should be 1-10
        if pool_info.corridor_weight == 0 || pool_info.corridor_weight > 10 {
            return Err(Error::ParameterOutOfRange);
        }

        // Health score should be 0-10000
        if pool_info.health_score > 10000 {
            return Err(Error::ParameterOutOfRange);
        }

        Ok(())
    }

    /// Validate provider position
    pub fn validate_position(position: &ProviderPosition) -> Result<(), Error> {
        // Amount should be positive
        if position.amount == 0 {
            return Err(Error::InvalidAmount);
        }

        // Entry time should be before or equal to last claim
        if position.entry_time > position.last_claim && position.last_claim != 0 {
            return Err(Error::InvalidConfiguration);
        }

        Ok(())
    }

    /// Validate pool metrics
    pub fn validate_metrics(metrics: &PoolMetrics) -> Result<(), Error> {
        // Volatility score should be 0-10000
        if metrics.volatility_score > 10000 {
            return Err(Error::ParameterOutOfRange);
        }

        // Average slippage should be reasonable (0-10000 basis points)
        if metrics.avg_slippage > 10000 {
            return Err(Error::ParameterOutOfRange);
        }

        // Timestamp should not be zero
        if metrics.timestamp == 0 {
            return Err(Error::InvalidMetrics);
        }

        Ok(())
    }

    /// Validate signed metrics payload
    pub fn validate_signed_metrics(signed_metrics: &SignedMetrics) -> Result<(), Error> {
        // Validate the underlying metrics
        Self::validate_metrics(&signed_metrics.metrics)?;

        // Nonce should be positive
        if signed_metrics.nonce == 0 {
            return Err(Error::InvalidSignature);
        }

        Ok(())
    }

    /// Check if metrics are fresh (within last hour)
    pub fn is_metrics_fresh(metrics: &PoolMetrics, current_time: u64) -> bool {
        const ONE_HOUR: u64 = 3600; // seconds
        current_time.saturating_sub(metrics.timestamp) <= ONE_HOUR
    }
}