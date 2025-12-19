#![no_std]
use soroban_sdk::{
    contract, contractimpl, contracttype, contracterror,
    Env, Address, String, symbol_short
};

/// Contract error types for GovernanceConfig
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    // Authorization errors
    Unauthorized = 1,
    InvalidSigner = 2,
    
    // Configuration errors
    InvalidConfiguration = 10,
    ParameterOutOfRange = 11,
    ConfigNotFound = 12,
}

/// Global configuration parameters for the incentive system
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GlobalConfig {
    /// Time-based bonus parameters
    pub time_bonus_daily_increase: u64,  // Basis points per day (e.g., 100 = 1%)
    pub time_bonus_max: u64,             // Maximum time bonus in basis points
    pub stability_threshold_days: u64,   // Days required for stability bonus
    pub stability_bonus: u64,            // Stability bonus in basis points
    
    /// Penalty parameters
    pub early_withdrawal_penalty: u64,   // Penalty for withdrawal within 24h (basis points)
    pub mercenary_threshold_days: u64,   // Minimum days to avoid mercenary penalty
    pub mercenary_penalty: u64,          // Penalty for mercenary behavior (basis points)
    
    /// Health score calculation weights (should sum to 10000)
    pub health_weight_liquidity: u64,    // Weight for liquidity depth (basis points)
    pub health_weight_volume: u64,       // Weight for trading volume (basis points)
    pub health_weight_stability: u64,    // Weight for price stability (basis points)
    pub health_weight_efficiency: u64,   // Weight for slippage efficiency (basis points)
    
    /// System limits
    pub max_pools: u64,                  // Maximum number of pools supported
    pub max_providers_per_pool: u64,     // Maximum providers per pool
    pub metric_freshness_threshold: u64, // Maximum age of metrics in seconds
}

/// Penalty rate configuration
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PenaltyRates {
    /// Early withdrawal penalty (within 24 hours)
    pub early_withdrawal: u64,
    /// Mercenary liquidity penalty (short-term positions)
    pub mercenary_liquidity: u64,
    /// Minimum position duration to avoid penalties (in seconds)
    pub minimum_duration: u64,
}

/// Corridor weight configuration for different asset pairs
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct CorridorWeights {
    /// Asset pair identifier (e.g., "USDC-XLM")
    pub asset_pair: String,
    /// Importance weight (1-10)
    pub weight: u64,
    /// Base reward rate for this corridor (basis points)
    pub base_rate: u64,
}

/// Storage keys for governance configuration
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum ConfigKey {
    /// Global configuration parameters
    GlobalConfig,
    /// Penalty rates configuration
    PenaltyRates,
    /// Corridor weight for specific asset pair
    CorridorWeight(String),
    /// Admin address
    Admin,
    /// Multi-signature threshold
    MultiSigThreshold,
    /// Authorized governance signer
    GovernanceSigner(Address),
}

#[contract]
pub struct GovernanceConfig;

#[contractimpl]
impl GovernanceConfig {
    /// Initialize the governance contract with admin
    pub fn initialize(env: Env, admin: Address) {
        // Ensure contract is not already initialized
        if env.storage().instance().has(&ConfigKey::Admin) {
            panic!("Contract already initialized");
        }
        
        // Set the admin address
        env.storage().instance().set(&ConfigKey::Admin, &admin);
        
        // Set default global configuration
        let default_config = GlobalConfig {
            time_bonus_daily_increase: 100,    // 1% per day
            time_bonus_max: 2500,              // 25% maximum
            stability_threshold_days: 7,       // 7 days for stability bonus
            stability_bonus: 1000,             // 10% stability bonus
            
            early_withdrawal_penalty: 5000,    // 50% penalty
            mercenary_threshold_days: 7,       // 7 days minimum
            mercenary_penalty: 2500,           // 25% penalty
            
            health_weight_liquidity: 4000,     // 40%
            health_weight_volume: 3000,        // 30%
            health_weight_stability: 2000,     // 20%
            health_weight_efficiency: 1000,    // 10%
            
            max_pools: 1000,                   // Support up to 1000 pools
            max_providers_per_pool: 10000,     // 10k providers per pool
            metric_freshness_threshold: 3600,  // 1 hour freshness
        };
        
        env.storage().persistent().set(&ConfigKey::GlobalConfig, &default_config);
        
        // Set default penalty rates
        let default_penalties = PenaltyRates {
            early_withdrawal: 5000,    // 50%
            mercenary_liquidity: 2500, // 25%
            minimum_duration: 86400,   // 24 hours
        };
        
        env.storage().persistent().set(&ConfigKey::PenaltyRates, &default_penalties);
        
        // Set default multi-sig threshold
        env.storage().instance().set(&ConfigKey::MultiSigThreshold, &1u32);
    }

    /// Get global configuration
    pub fn get_global_config(env: Env) -> Result<GlobalConfig, Error> {
        env.storage()
            .persistent()
            .get(&ConfigKey::GlobalConfig)
            .ok_or(Error::ConfigNotFound)
    }

    /// Get penalty rates
    pub fn get_penalty_rates(env: Env) -> Result<PenaltyRates, Error> {
        env.storage()
            .persistent()
            .get(&ConfigKey::PenaltyRates)
            .ok_or(Error::ConfigNotFound)
    }

    /// Get corridor weight for asset pair
    pub fn get_corridor_weight(env: Env, asset_pair: String) -> Result<CorridorWeights, Error> {
        env.storage()
            .persistent()
            .get(&ConfigKey::CorridorWeight(asset_pair))
            .ok_or(Error::ConfigNotFound)
    }

    /// Check if address is authorized governance signer
    pub fn is_governance_signer(env: Env, signer: Address) -> bool {
        env.storage()
            .persistent()
            .has(&ConfigKey::GovernanceSigner(signer))
    }

    /// Get admin address
    pub fn get_admin(env: Env) -> Address {
        env.storage()
            .instance()
            .get(&ConfigKey::Admin)
            .expect("Contract not initialized")
    }

    /// Get multi-signature threshold
    pub fn get_multisig_threshold(env: Env) -> u32 {
        env.storage()
            .instance()
            .get(&ConfigKey::MultiSigThreshold)
            .unwrap_or(1)
    }

    /// Set global configuration parameters (admin only for now)
    pub fn set_global_params(env: Env, caller: Address, params: GlobalConfig) -> Result<(), Error> {
        caller.require_auth();
        
        let admin = Self::get_admin(env.clone());
        if caller != admin {
            return Err(Error::Unauthorized);
        }
        
        // Validate parameters
        Self::validate_global_config(&params)?;
        
        // Store configuration
        env.storage().persistent().set(&ConfigKey::GlobalConfig, &params);
        
        // Emit event
        env.events().publish(
            (symbol_short!("gov_upd"), symbol_short!("global")),
            (caller, params)
        );
        
        Ok(())
    }

    /// Set corridor weights for asset pairs (admin only for now)
    pub fn set_corridor_weights(env: Env, caller: Address, asset_pair: String, weights: CorridorWeights) -> Result<(), Error> {
        caller.require_auth();
        
        let admin = Self::get_admin(env.clone());
        if caller != admin {
            return Err(Error::Unauthorized);
        }
        
        // Validate weights
        Self::validate_corridor_weights(&weights)?;
        
        // Store weights
        env.storage().persistent().set(&ConfigKey::CorridorWeight(asset_pair.clone()), &weights);
        
        // Emit event
        env.events().publish(
            (symbol_short!("gov_upd"), symbol_short!("corridor")),
            (caller, asset_pair, weights)
        );
        
        Ok(())
    }

    /// Set penalty rates (admin only for now)
    pub fn set_penalty_rates(env: Env, caller: Address, rates: PenaltyRates) -> Result<(), Error> {
        caller.require_auth();
        
        let admin = Self::get_admin(env.clone());
        if caller != admin {
            return Err(Error::Unauthorized);
        }
        
        // Validate rates
        Self::validate_penalty_rates(&rates)?;
        
        // Store rates
        env.storage().persistent().set(&ConfigKey::PenaltyRates, &rates);
        
        // Emit event
        env.events().publish(
            (symbol_short!("gov_upd"), symbol_short!("penalty")),
            (caller, rates)
        );
        
        Ok(())
    }

    /// Add authorized governance signer (admin only)
    pub fn add_authorized_signer(env: Env, caller: Address, signer: Address) -> Result<(), Error> {
        caller.require_auth();
        
        let admin = Self::get_admin(env.clone());
        if caller != admin {
            return Err(Error::Unauthorized);
        }
        
        env.storage().persistent().set(&ConfigKey::GovernanceSigner(signer.clone()), &true);
        
        env.events().publish(
            (symbol_short!("gov_add"), symbol_short!("signer")),
            (caller, signer)
        );
        
        Ok(())
    }

    /// Remove authorized governance signer (admin only)
    pub fn remove_authorized_signer(env: Env, caller: Address, signer: Address) -> Result<(), Error> {
        caller.require_auth();
        
        let admin = Self::get_admin(env.clone());
        if caller != admin {
            return Err(Error::Unauthorized);
        }
        
        env.storage().persistent().remove(&ConfigKey::GovernanceSigner(signer.clone()));
        
        env.events().publish(
            (symbol_short!("gov_rem"), symbol_short!("signer")),
            (caller, signer)
        );
        
        Ok(())
    }

    /// Update multi-signature threshold (admin only)
    pub fn update_multisig_threshold(env: Env, caller: Address, threshold: u32) -> Result<(), Error> {
        caller.require_auth();
        
        let admin = Self::get_admin(env.clone());
        if caller != admin {
            return Err(Error::Unauthorized);
        }
        
        if threshold == 0 {
            return Err(Error::ParameterOutOfRange);
        }
        
        env.storage().instance().set(&ConfigKey::MultiSigThreshold, &threshold);
        
        env.events().publish(
            (symbol_short!("gov_upd"), symbol_short!("threshold")),
            (caller, threshold)
        );
        
        Ok(())
    }

    // Validation functions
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

    fn validate_corridor_weights(weights: &CorridorWeights) -> Result<(), Error> {
        if weights.weight == 0 || weights.weight > 10 {
            return Err(Error::ParameterOutOfRange);
        }
        if weights.base_rate > 10000 {  // Max 100% base rate
            return Err(Error::ParameterOutOfRange);
        }
        Ok(())
    }
}

pub mod storage;
// mod test;