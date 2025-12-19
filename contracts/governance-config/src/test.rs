#![cfg(test)]

use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env, String};
use crate::storage::{ConfigStorage, ConfigUtils};

#[test]
fn test_contract_initialization() {
    let env = Env::default();
    let contract_id = env.register_contract(None, GovernanceConfig);
    let client = GovernanceConfigClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    
    // Initialize contract
    client.initialize(&admin);
    
    // Verify admin is set
    let stored_admin = client.get_admin();
    assert_eq!(stored_admin, admin);
    
    // Verify default configuration is set
    let global_config = client.get_global_config().unwrap();
    assert_eq!(global_config.time_bonus_daily_increase, 100);
    assert_eq!(global_config.time_bonus_max, 2500);
    assert_eq!(global_config.stability_threshold_days, 7);
    
    // Verify default penalty rates
    let penalty_rates = client.get_penalty_rates().unwrap();
    assert_eq!(penalty_rates.early_withdrawal, 5000);
    assert_eq!(penalty_rates.mercenary_liquidity, 2500);
    
    // Verify multi-sig threshold
    let threshold = client.get_multisig_threshold();
    assert_eq!(threshold, 1);
}

#[test]
#[should_panic(expected = "Contract already initialized")]
fn test_double_initialization() {
    let env = Env::default();
    let contract_id = env.register_contract(None, GovernanceConfig);
    let client = GovernanceConfigClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    
    // Initialize contract twice
    client.initialize(&admin);
    client.initialize(&admin); // Should panic
}

#[test]
fn test_global_config_storage() {
    let env = Env::default();
    
    let config = GlobalConfig {
        time_bonus_daily_increase: 150,  // 1.5% per day
        time_bonus_max: 3000,            // 30% maximum
        stability_threshold_days: 14,    // 14 days
        stability_bonus: 1500,           // 15% bonus
        
        early_withdrawal_penalty: 4000,  // 40% penalty
        mercenary_threshold_days: 10,    // 10 days minimum
        mercenary_penalty: 2000,         // 20% penalty
        
        health_weight_liquidity: 3500,   // 35%
        health_weight_volume: 3500,      // 35%
        health_weight_stability: 2000,   // 20%
        health_weight_efficiency: 1000,  // 10%
        
        max_pools: 500,
        max_providers_per_pool: 5000,
        metric_freshness_threshold: 1800, // 30 minutes
    };
    
    // Store configuration
    let result = ConfigStorage::set_global_config(&env, &config);
    assert!(result.is_ok());
    
    // Retrieve and verify
    let stored_config: GlobalConfig = env.storage()
        .persistent()
        .get(&ConfigKey::GlobalConfig)
        .unwrap();
    
    assert_eq!(stored_config, config);
}

#[test]
fn test_penalty_rates_storage() {
    let env = Env::default();
    
    let rates = PenaltyRates {
        early_withdrawal: 6000,    // 60%
        mercenary_liquidity: 3000, // 30%
        minimum_duration: 172800,  // 48 hours
    };
    
    // Store penalty rates
    let result = ConfigStorage::set_penalty_rates(&env, &rates);
    assert!(result.is_ok());
    
    // Retrieve and verify
    let stored_rates: PenaltyRates = env.storage()
        .persistent()
        .get(&ConfigKey::PenaltyRates)
        .unwrap();
    
    assert_eq!(stored_rates, rates);
}

#[test]
fn test_corridor_weights_storage() {
    let env = Env::default();
    let asset_pair = String::from_str(&env, "USDC-XLM");
    
    let weights = CorridorWeights {
        asset_pair: asset_pair.clone(),
        weight: 9,      // Very high importance
        base_rate: 800, // 8% base rate
    };
    
    // Store corridor weights
    let result = ConfigStorage::set_corridor_weight(&env, asset_pair.clone(), &weights);
    assert!(result.is_ok());
    
    // Retrieve and verify
    let stored_weights: CorridorWeights = env.storage()
        .persistent()
        .get(&ConfigKey::CorridorWeight(asset_pair))
        .unwrap();
    
    assert_eq!(stored_weights, weights);
}

#[test]
fn test_governance_signer_management() {
    let env = Env::default();
    let signer = Address::generate(&env);
    
    // Initially not authorized
    assert!(!env.storage().persistent().has(&ConfigKey::GovernanceSigner(signer.clone())));
    
    // Add signer
    ConfigStorage::add_governance_signer(&env, signer.clone());
    assert!(env.storage().persistent().has(&ConfigKey::GovernanceSigner(signer.clone())));
    
    // Remove signer
    ConfigStorage::remove_governance_signer(&env, signer.clone());
    assert!(!env.storage().persistent().has(&ConfigKey::GovernanceSigner(signer)));
}

#[test]
fn test_multisig_threshold() {
    let env = Env::default();
    
    // Set valid threshold
    let result = ConfigStorage::set_multisig_threshold(&env, 3);
    assert!(result.is_ok());
    
    let threshold: u32 = env.storage()
        .instance()
        .get(&ConfigKey::MultiSigThreshold)
        .unwrap();
    assert_eq!(threshold, 3);
    
    // Try to set invalid threshold (zero)
    let result = ConfigStorage::set_multisig_threshold(&env, 0);
    assert_eq!(result, Err(Error::ParameterOutOfRange));
}

#[test]
fn test_governance_parameter_updates() {
    let env = Env::default();
    let contract_id = env.register_contract(None, GovernanceConfig);
    let client = GovernanceConfigClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    client.initialize(&admin);
    
    // Test global config update
    let new_config = GlobalConfig {
        time_bonus_daily_increase: 150,  // 1.5% per day
        time_bonus_max: 3000,            // 30% maximum
        stability_threshold_days: 14,    // 14 days
        stability_bonus: 1500,           // 15% bonus
        early_withdrawal_penalty: 4000,  // 40% penalty
        mercenary_threshold_days: 10,    // 10 days minimum
        mercenary_penalty: 2000,         // 20% penalty
        health_weight_liquidity: 3500,   // 35%
        health_weight_volume: 3500,      // 35%
        health_weight_stability: 2000,   // 20%
        health_weight_efficiency: 1000,  // 10%
        max_pools: 500,
        max_providers_per_pool: 5000,
        metric_freshness_threshold: 1800, // 30 minutes
    };
    
    // Admin should be able to update config directly
    client.set_global_params(&admin, &new_config);
    
    let stored_config = client.get_global_config().unwrap();
    assert_eq!(stored_config.time_bonus_daily_increase, 150);
    assert_eq!(stored_config.time_bonus_max, 3000);
    
    // Test penalty rates update
    let new_rates = PenaltyRates {
        early_withdrawal: 6000,    // 60%
        mercenary_liquidity: 3000, // 30%
        minimum_duration: 172800,  // 48 hours
    };
    
    client.set_penalty_rates(&admin, &new_rates);
    
    let stored_rates = client.get_penalty_rates().unwrap();
    assert_eq!(stored_rates.early_withdrawal, 6000);
    assert_eq!(stored_rates.mercenary_liquidity, 3000);
}

#[test]
fn test_governance_signer_management_contract() {
    let env = Env::default();
    let contract_id = env.register_contract(None, GovernanceConfig);
    let client = GovernanceConfigClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let signer1 = Address::generate(&env);
    let signer2 = Address::generate(&env);
    
    client.initialize(&admin);
    
    // Add governance signers
    client.add_authorized_signer(&admin, &signer1);
    client.add_authorized_signer(&admin, &signer2);
    
    // Verify signers are authorized
    assert!(client.is_governance_signer(&signer1));
    assert!(client.is_governance_signer(&signer2));
    
    // Remove a signer
    client.remove_authorized_signer(&admin, &signer1);
    assert!(!client.is_governance_signer(&signer1));
    assert!(client.is_governance_signer(&signer2));
}

#[test]
fn test_multisig_threshold_update() {
    let env = Env::default();
    let contract_id = env.register_contract(None, GovernanceConfig);
    let client = GovernanceConfigClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    client.initialize(&admin);
    
    // Initial threshold should be 1
    assert_eq!(client.get_multisig_threshold(), 1);
    
    // Update threshold
    client.update_multisig_threshold(&admin, &3);
    assert_eq!(client.get_multisig_threshold(), 3);
}

#[test]
fn test_corridor_weights_management() {
    let env = Env::default();
    let contract_id = env.register_contract(None, GovernanceConfig);
    let client = GovernanceConfigClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    client.initialize(&admin);
    
    let asset_pair = String::from_str(&env, "USDC-XLM");
    let weights = CorridorWeights {
        asset_pair: asset_pair.clone(),
        weight: 9,      // Very high importance
        base_rate: 800, // 8% base rate
    };
    
    // Set corridor weights
    client.set_corridor_weights(&admin, &asset_pair, &weights);
    
    // Verify weights are stored
    let stored_weights = client.get_corridor_weight(&asset_pair).unwrap();
    assert_eq!(stored_weights.weight, 9);
    assert_eq!(stored_weights.base_rate, 800);
}

#[test]
fn test_unauthorized_access() {
    let env = Env::default();
    let contract_id = env.register_contract(None, GovernanceConfig);
    let client = GovernanceConfigClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let unauthorized = Address::generate(&env);
    
    client.initialize(&admin);
    
    let new_config = GlobalConfig {
        time_bonus_daily_increase: 100,
        time_bonus_max: 2500,
        stability_threshold_days: 7,
        stability_bonus: 1000,
        early_withdrawal_penalty: 5000,
        mercenary_threshold_days: 7,
        mercenary_penalty: 2500,
        health_weight_liquidity: 4000,
        health_weight_volume: 3000,
        health_weight_stability: 2000,
        health_weight_efficiency: 1000,
        max_pools: 1000,
        max_providers_per_pool: 10000,
        metric_freshness_threshold: 3600,
    };
    
    // Unauthorized user should not be able to update config
    let result = client.try_set_global_params(&unauthorized, &new_config);
    assert!(result.is_err());
    
    // Unauthorized user should not be able to add signers
    let new_signer = Address::generate(&env);
    let result = client.try_add_authorized_signer(&unauthorized, &new_signer);
    assert!(result.is_err());
}

#[test]
fn test_parameter_validation() {
    let env = Env::default();
    let contract_id = env.register_contract(None, GovernanceConfig);
    let client = GovernanceConfigClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    client.initialize(&admin);
    
    // Test invalid time bonus (too high)
    let invalid_config = GlobalConfig {
        time_bonus_daily_increase: 1500, // > 1000 (10%)
        time_bonus_max: 2500,
        stability_threshold_days: 7,
        stability_bonus: 1000,
        early_withdrawal_penalty: 5000,
        mercenary_threshold_days: 7,
        mercenary_penalty: 2500,
        health_weight_liquidity: 4000,
        health_weight_volume: 3000,
        health_weight_stability: 2000,
        health_weight_efficiency: 1000,
        max_pools: 1000,
        max_providers_per_pool: 10000,
        metric_freshness_threshold: 3600,
    };
    
    let result = client.try_set_global_params(&admin, &invalid_config);
    assert!(result.is_err());
    
    // Test invalid health weights (don't sum to 10000)
    let invalid_weights_config = GlobalConfig {
        time_bonus_daily_increase: 100,
        time_bonus_max: 2500,
        stability_threshold_days: 7,
        stability_bonus: 1000,
        early_withdrawal_penalty: 5000,
        mercenary_threshold_days: 7,
        mercenary_penalty: 2500,
        health_weight_liquidity: 5000,  // Sum = 11000, not 10000
        health_weight_volume: 3000,
        health_weight_stability: 2000,
        health_weight_efficiency: 1000,
        max_pools: 1000,
        max_providers_per_pool: 10000,
        metric_freshness_threshold: 3600,
    };
    
    let result = client.try_set_global_params(&admin, &invalid_weights_config);
    assert!(result.is_err());
}

#[test]
fn test_effective_rate_calculation() {
    let base_rate = 500;        // 5%
    let corridor_weight = 8;    // High importance
    let health_score = 7500;    // 75% health
    let time_bonus = 1000;      // 10% time bonus
    let stability_bonus = 1000; // 10% stability bonus
    
    let effective_rate = ConfigUtils::calculate_effective_rate(
        base_rate,
        corridor_weight,
        health_score,
        time_bonus,
        stability_bonus,
    );
    
    // Should be significantly higher than base rate due to multipliers
    assert!(effective_rate > base_rate);
}

#[test]
fn test_time_bonus_calculation() {
    let entry_time = 1234567890;
    let current_time = entry_time + (30 * 86400); // 30 days later
    let daily_increase = 100; // 1% per day
    let max_bonus = 2500;     // 25% max
    
    let bonus = ConfigUtils::calculate_time_bonus(
        entry_time,
        current_time,
        daily_increase,
        max_bonus,
    );
    
    // Should be 30 days * 1% = 30% = 3000 basis points, but capped at 2500
    assert_eq!(bonus, max_bonus);
    
    // Test with shorter duration
    let short_current = entry_time + (10 * 86400); // 10 days
    let short_bonus = ConfigUtils::calculate_time_bonus(
        entry_time,
        short_current,
        daily_increase,
        max_bonus,
    );
    
    assert_eq!(short_bonus, 1000); // 10 days * 1% = 10% = 1000 basis points
}

#[test]
fn test_stability_bonus_qualification() {
    let entry_time = 1234567890;
    let threshold_days = 7;
    
    // Just before threshold
    let before_threshold = entry_time + (6 * 86400);
    assert!(!ConfigUtils::qualifies_for_stability_bonus(
        entry_time,
        before_threshold,
        threshold_days
    ));
    
    // At threshold
    let at_threshold = entry_time + (7 * 86400);
    assert!(ConfigUtils::qualifies_for_stability_bonus(
        entry_time,
        at_threshold,
        threshold_days
    ));
    
    // After threshold
    let after_threshold = entry_time + (14 * 86400);
    assert!(ConfigUtils::qualifies_for_stability_bonus(
        entry_time,
        after_threshold,
        threshold_days
    ));
}

#[test]
fn test_early_withdrawal_penalty() {
    let entry_time = 1234567890;
    let penalty_rate = 5000; // 50%
    let minimum_duration = 86400; // 24 hours
    
    // Early withdrawal (within 24 hours)
    let early_withdrawal = entry_time + 3600; // 1 hour later
    let penalty = ConfigUtils::calculate_early_withdrawal_penalty(
        entry_time,
        early_withdrawal,
        penalty_rate,
        minimum_duration,
    );
    assert_eq!(penalty, penalty_rate);
    
    // Normal withdrawal (after 24 hours)
    let normal_withdrawal = entry_time + 172800; // 48 hours later
    let no_penalty = ConfigUtils::calculate_early_withdrawal_penalty(
        entry_time,
        normal_withdrawal,
        penalty_rate,
        minimum_duration,
    );
    assert_eq!(no_penalty, 0);
}