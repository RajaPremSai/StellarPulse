use soroban_sdk::{Env, Address, String};
use crate::{ConfigKey, GlobalConfig, PenaltyRates, CorridorWeights, Error};

/// Storage utilities for the GovernanceConfig contract
pub struct ConfigStorage;

impl ConfigStorage {
    /// Store global configuration
    pub fn set_global_config(env: &Env, config: &GlobalConfig) -> Result<(), Error> {
        Self::validate_global_config(config)?;
        env.storage()
            .persistent()
            .set(&ConfigKey::GlobalConfig, config);
        Ok(())
    }

    /// Store penalty rates
    pub fn set_penalty_rates(env: &Env, rates: &PenaltyRates) -> Result<(), Error> {
        Self::validate_penalty_rates(rates)?;
        env.storage()
            .persistent()
            .set(&ConfigKey::PenaltyRates, rates);
        Ok(())
    }

    /// Store corridor weight configuration
    pub fn set_corridor_weight(env: &Env, asset_pair: String, weights: &CorridorWeights) -> Result<(), Error> {
        Self::validate_corridor_weights(weights)?;
        env.storage()
            .persistent()
            .set(&ConfigKey::CorridorWeight(asset_pair), weights);
        Ok(())
    }

    /// Add governance signer
    pub fn add_governance_signer(env: &Env, signer: Address) {
        env.storage()
            .persistent()
            .set(&ConfigKey::GovernanceSigner(signer), &true);
    }

    /// Remove governance signer
    pub fn remove_governance_signer(env: &Env, signer: Address) {
        env.storage()
            .persistent()
            .remove(&ConfigKey::GovernanceSigner(signer));
    }

    /// Set multi-signature threshold
    pub fn set_multisig_threshold(env: &Env, threshold: u32) -> Result<(), Error> {
        if threshold == 0 {
            return Err(Error::ParameterOutOfRange);
        }
        env.storage()
            .instance()
            .set(&ConfigKey::MultiSigThreshold, &threshold);
        Ok(())
    }

    /// Extend configuration TTL to prevent expiration
    pub fn extend_config_ttl(env: &Env, extend_to: u32) {
        env.storage()
            .persistent()
            .extend_ttl(&ConfigKey::GlobalConfig, extend_to, extend_to);
        env.storage()
            .persistent()
            .extend_ttl(&ConfigKey::PenaltyRates, extend_to, extend_to);
    }

    /// Extend corridor weight TTL
    pub fn extend_corridor_ttl(env: &Env, asset_pair: String, extend_to: u32) {
        env.storage()
            .persistent()
            .extend_ttl(&ConfigKey::CorridorWeight(asset_pair), extend_to, extend_to);
    }
}

/// Configuration validation utilities
impl ConfigStorage {
    /// Validate global configuration parameters
    fn validate_global_config(config: &GlobalConfig) -> Result<(), Error> {
        // Time bonus parameters validation
        if config.time_bonus_daily_increase > 1000 {  // Max 10% per day
            return Err(Error::ParameterOutOfRange);
        }
        if config.time_bonus_max > 5000 {  // Max 50% total bonus
            return Err(Error::ParameterOutOfRange);
        }
        if config.stability_threshold_days == 0 || config.stability_threshold_days > 365 {
            return Err(Error::ParameterOutOfRange);
        }
        if config.stability_bonus > 5000 {  // Max 50% stability bonus
            return Err(Error::ParameterOutOfRange);
        }

        // Penalty parameters validation
        if config.early_withdrawal_penalty > 10000 {  // Max 100% penalty
            return Err(Error::ParameterOutOfRange);
        }
        if config.mercenary_threshold_days == 0 || config.mercenary_threshold_days > 365 {
            return Err(Error::ParameterOutOfRange);
        }
        if config.mercenary_penalty > 10000 {  // Max 100% penalty
            return Err(Error::ParameterOutOfRange);
        }

        // Health score weights validation (should sum to 10000)
        let total_weight = config.health_weight_liquidity
            + config.health_weight_volume
            + config.health_weight_stability
            + config.health_weight_efficiency;
        if total_weight != 10000 {
            return Err(Error::ParameterOutOfRange);
        }

        // System limits validation
        if config.max_pools == 0 || config.max_pools > 100000 {
            return Err(Error::ParameterOutOfRange);
        }
        if config.max_providers_per_pool == 0 || config.max_providers_per_pool > 1000000 {
            return Err(Error::ParameterOutOfRange);
        }
        if config.metric_freshness_threshold == 0 || config.metric_freshness_threshold > 86400 {  // Max 24 hours
            return Err(Error::ParameterOutOfRange);
        }

        Ok(())
    }

    /// Validate penalty rates
    fn validate_penalty_rates(rates: &PenaltyRates) -> Result<(), Error> {
        if rates.early_withdrawal > 10000 {  // Max 100%
            return Err(Error::ParameterOutOfRange);
        }
        if rates.mercenary_liquidity > 10000 {  // Max 100%
            return Err(Error::ParameterOutOfRange);
        }
        if rates.minimum_duration == 0 || rates.minimum_duration > 2592000 {  // Max 30 days
            return Err(Error::ParameterOutOfRange);
        }
        Ok(())
    }

    /// Validate corridor weights
    fn validate_corridor_weights(weights: &CorridorWeights) -> Result<(), Error> {
        if weights.weight == 0 || weights.weight > 10 {
            return Err(Error::ParameterOutOfRange);
        }
        if weights.base_rate > 10000 {  // Max 100% base rate
            return Err(Error::ParameterOutOfRange);
        }
        if weights.asset_pair.len() == 0 {
            return Err(Error::InvalidConfiguration);
        }
        Ok(())
    }
}

/// Configuration utility functions
pub struct ConfigUtils;

impl ConfigUtils {
    /// Calculate effective reward rate based on configuration
    pub fn calculate_effective_rate(
        base_rate: u64,
        corridor_weight: u64,
        health_score: u64,
        time_bonus: u64,
        stability_bonus: u64,
    ) -> u64 {
        // Apply corridor multiplier (weight/5 normalized to 1.0)
        let corridor_multiplier = corridor_weight * 2000 / 10; // Scale to basis points
        let rate_with_corridor = base_rate * corridor_multiplier / 10000;

        // Apply health multiplier (health_score/5000 for 0.5x to 2.0x range)
        let health_multiplier = health_score / 5 + 2500; // 2500-4500 basis points (0.25x-0.45x) + 2500 = 0.5x-2.0x
        let rate_with_health = rate_with_corridor * health_multiplier / 10000;

        // Apply time bonus
        let rate_with_time = rate_with_health * (10000 + time_bonus) / 10000;

        // Apply stability bonus
        let final_rate = rate_with_time * (10000 + stability_bonus) / 10000;

        final_rate
    }

    /// Calculate time-weighted bonus based on position duration
    pub fn calculate_time_bonus(
        entry_time: u64,
        current_time: u64,
        daily_increase: u64,
        max_bonus: u64,
    ) -> u64 {
        if current_time <= entry_time {
            return 0;
        }

        let days_active = (current_time - entry_time) / 86400; // seconds to days
        let bonus = days_active * daily_increase;
        
        if bonus > max_bonus {
            max_bonus
        } else {
            bonus
        }
    }

    /// Check if position qualifies for stability bonus
    pub fn qualifies_for_stability_bonus(
        entry_time: u64,
        current_time: u64,
        threshold_days: u64,
    ) -> bool {
        if current_time <= entry_time {
            return false;
        }

        let days_active = (current_time - entry_time) / 86400;
        days_active >= threshold_days
    }

    /// Calculate penalty for early withdrawal
    pub fn calculate_early_withdrawal_penalty(
        entry_time: u64,
        withdrawal_time: u64,
        penalty_rate: u64,
        minimum_duration: u64,
    ) -> u64 {
        if withdrawal_time <= entry_time {
            return penalty_rate; // Full penalty for invalid times
        }

        let position_duration = withdrawal_time - entry_time;
        if position_duration < minimum_duration {
            penalty_rate
        } else {
            0
        }
    }
}