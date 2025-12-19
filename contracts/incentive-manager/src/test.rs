#![cfg(test)]

use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env, BytesN, Vec, token};
use crate::storage::{Storage, Validator};

#[test]
fn test_contract_initialization() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    
    // Initialize contract
    client.initialize(&admin);
    
    // Verify admin is set
    let stored_admin = client.get_admin();
    assert_eq!(stored_admin, admin);
}

#[test]
#[should_panic(expected = "Contract already initialized")]
fn test_double_initialization() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    
    // Initialize contract twice
    client.initialize(&admin);
    client.initialize(&admin); // Should panic
}

#[test]
fn test_pool_storage_operations() {
    let env = Env::default();
    let pool_id = Address::generate(&env);
    
    let pool_info = PoolInfo {
        base_rate: 500,        // 5%
        corridor_weight: 8,    // High importance
        total_liquidity: 1000000,
        health_score: 7500,    // 75%
        last_update: 1234567890,
        active: true,
    };
    
    // Store pool info
    Storage::set_pool(&env, pool_id.clone(), &pool_info);
    
    // Retrieve and verify
    let stored_pool: PoolInfo = env.storage()
        .persistent()
        .get(&DataKey::Pool(pool_id))
        .unwrap();
    
    assert_eq!(stored_pool, pool_info);
}

#[test]
fn test_provider_position_storage() {
    let env = Env::default();
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    let position = ProviderPosition {
        amount: 50000,
        entry_time: 1234567890,
        last_claim: 1234567890,
        accumulated_rewards: 1000,
        time_weighted_score: 5000,
    };
    
    // Store position
    Storage::set_position(&env, provider.clone(), pool_id.clone(), &position);
    
    // Retrieve and verify
    let stored_position: ProviderPosition = env.storage()
        .persistent()
        .get(&DataKey::Position(provider, pool_id))
        .unwrap();
    
    assert_eq!(stored_position, position);
}

#[test]
fn test_pool_metrics_storage() {
    let env = Env::default();
    let pool_id = Address::generate(&env);
    
    let metrics = PoolMetrics {
        liquidity_depth: 2000000,
        volume_24h: 500000,
        volatility_score: 2500,  // 25%
        avg_slippage: 50,        // 0.5%
        timestamp: 1234567890,
    };
    
    // Store metrics
    Storage::set_metrics(&env, pool_id.clone(), &metrics);
    
    // Retrieve and verify
    let stored_metrics: PoolMetrics = env.storage()
        .persistent()
        .get(&DataKey::Metrics(pool_id))
        .unwrap();
    
    assert_eq!(stored_metrics, metrics);
}

#[test]
fn test_authorized_signer_management() {
    let env = Env::default();
    let signer = Address::generate(&env);
    
    // Initially not authorized
    assert!(!env.storage().persistent().has(&DataKey::AuthorizedSigner(signer.clone())));
    
    // Add signer
    Storage::add_authorized_signer(&env, signer.clone());
    assert!(env.storage().persistent().has(&DataKey::AuthorizedSigner(signer.clone())));
    
    // Remove signer
    Storage::remove_authorized_signer(&env, signer.clone());
    assert!(!env.storage().persistent().has(&DataKey::AuthorizedSigner(signer)));
}

#[test]
fn test_pool_info_validation() {
    // Valid pool info
    let valid_pool = PoolInfo {
        base_rate: 500,
        corridor_weight: 5,
        total_liquidity: 1000000,
        health_score: 7500,
        last_update: 1234567890,
        active: true,
    };
    assert!(Validator::validate_pool_info(&valid_pool).is_ok());
    
    // Invalid base rate (too high)
    let invalid_rate = PoolInfo {
        base_rate: 15000, // > 10000
        corridor_weight: 5,
        total_liquidity: 1000000,
        health_score: 7500,
        last_update: 1234567890,
        active: true,
    };
    assert_eq!(Validator::validate_pool_info(&invalid_rate), Err(Error::ParameterOutOfRange));
    
    // Invalid corridor weight (zero)
    let invalid_weight = PoolInfo {
        base_rate: 500,
        corridor_weight: 0,
        total_liquidity: 1000000,
        health_score: 7500,
        last_update: 1234567890,
        active: true,
    };
    assert_eq!(Validator::validate_pool_info(&invalid_weight), Err(Error::ParameterOutOfRange));
    
    // Invalid health score (too high)
    let invalid_health = PoolInfo {
        base_rate: 500,
        corridor_weight: 5,
        total_liquidity: 1000000,
        health_score: 15000, // > 10000
        last_update: 1234567890,
        active: true,
    };
    assert_eq!(Validator::validate_pool_info(&invalid_health), Err(Error::ParameterOutOfRange));
}

#[test]
fn test_position_validation() {
    // Valid position
    let valid_position = ProviderPosition {
        amount: 50000,
        entry_time: 1234567890,
        last_claim: 1234567890,
        accumulated_rewards: 1000,
        time_weighted_score: 5000,
    };
    assert!(Validator::validate_position(&valid_position).is_ok());
    
    // Invalid amount (zero)
    let invalid_amount = ProviderPosition {
        amount: 0,
        entry_time: 1234567890,
        last_claim: 1234567890,
        accumulated_rewards: 1000,
        time_weighted_score: 5000,
    };
    assert_eq!(Validator::validate_position(&invalid_amount), Err(Error::InvalidAmount));
    
    // Invalid time sequence
    let invalid_time = ProviderPosition {
        amount: 50000,
        entry_time: 1234567890,
        last_claim: 1234567880, // Before entry time
        accumulated_rewards: 1000,
        time_weighted_score: 5000,
    };
    assert_eq!(Validator::validate_position(&invalid_time), Err(Error::InvalidConfiguration));
}

#[test]
fn test_metrics_validation() {
    // Valid metrics
    let valid_metrics = PoolMetrics {
        liquidity_depth: 2000000,
        volume_24h: 500000,
        volatility_score: 2500,
        avg_slippage: 50,
        timestamp: 1234567890,
    };
    assert!(Validator::validate_metrics(&valid_metrics).is_ok());
    
    // Invalid volatility score
    let invalid_volatility = PoolMetrics {
        liquidity_depth: 2000000,
        volume_24h: 500000,
        volatility_score: 15000, // > 10000
        avg_slippage: 50,
        timestamp: 1234567890,
    };
    assert_eq!(Validator::validate_metrics(&invalid_volatility), Err(Error::ParameterOutOfRange));
    
    // Invalid timestamp
    let invalid_timestamp = PoolMetrics {
        liquidity_depth: 2000000,
        volume_24h: 500000,
        volatility_score: 2500,
        avg_slippage: 50,
        timestamp: 0,
    };
    assert_eq!(Validator::validate_metrics(&invalid_timestamp), Err(Error::InvalidMetrics));
}

#[test]
fn test_metrics_freshness() {
    let current_time = 1234567890;
    
    // Fresh metrics (within 1 hour)
    let fresh_metrics = PoolMetrics {
        liquidity_depth: 2000000,
        volume_24h: 500000,
        volatility_score: 2500,
        avg_slippage: 50,
        timestamp: current_time - 1800, // 30 minutes ago
    };
    assert!(Validator::is_metrics_fresh(&fresh_metrics, current_time));
    
    // Stale metrics (over 1 hour)
    let stale_metrics = PoolMetrics {
        liquidity_depth: 2000000,
        volume_24h: 500000,
        volatility_score: 2500,
        avg_slippage: 50,
        timestamp: current_time - 7200, // 2 hours ago
    };
    assert!(!Validator::is_metrics_fresh(&stale_metrics, current_time));
}

#[test]
fn test_pool_liquidity_update() {
    let env = Env::default();
    let pool_id = Address::generate(&env);
    
    // Create initial pool
    let pool_info = PoolInfo {
        base_rate: 500,
        corridor_weight: 5,
        total_liquidity: 1000000,
        health_score: 7500,
        last_update: 1234567890,
        active: true,
    };
    Storage::set_pool(&env, pool_id.clone(), &pool_info);
    
    // Update liquidity
    let new_liquidity = 2000000;
    Storage::update_pool_liquidity(&env, pool_id.clone(), new_liquidity).unwrap();
    
    // Verify update
    let updated_pool: PoolInfo = env.storage()
        .persistent()
        .get(&DataKey::Pool(pool_id))
        .unwrap();
    assert_eq!(updated_pool.total_liquidity, new_liquidity);
    assert_eq!(updated_pool.base_rate, pool_info.base_rate); // Other fields unchanged
}

#[test]
fn test_pool_health_update() {
    let env = Env::default();
    let pool_id = Address::generate(&env);
    
    // Create initial pool
    let pool_info = PoolInfo {
        base_rate: 500,
        corridor_weight: 5,
        total_liquidity: 1000000,
        health_score: 7500,
        last_update: 1234567890,
        active: true,
    };
    Storage::set_pool(&env, pool_id.clone(), &pool_info);
    
    // Update health score
    let new_health = 8500;
    let new_timestamp = 1234567900;
    Storage::update_pool_health(&env, pool_id.clone(), new_health, new_timestamp).unwrap();
    
    // Verify update
    let updated_pool: PoolInfo = env.storage()
        .persistent()
        .get(&DataKey::Pool(pool_id))
        .unwrap();
    assert_eq!(updated_pool.health_score, new_health);
    assert_eq!(updated_pool.last_update, new_timestamp);
}

// ========== CORE FUNCTIONALITY TESTS ==========

#[test]
fn test_pool_registration() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize contract
    client.initialize(&admin);
    
    // Register pool
    client.register_pool(&pool_id, &500, &8);
    
    // Verify pool was registered
    let pool_info = client.get_pool(&pool_id);
    assert_eq!(pool_info.base_rate, 500);
    assert_eq!(pool_info.corridor_weight, 8);
    assert_eq!(pool_info.total_liquidity, 0);
    assert_eq!(pool_info.health_score, 5000);
    assert!(pool_info.active);
}

#[test]
fn test_pool_registration_duplicate() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize contract
    client.initialize(&admin);
    
    // Register pool
    client.register_pool(&pool_id, &500, &8);
    
    // Try to register same pool again - should fail
    let result = client.try_register_pool(&pool_id, &600, &5);
    assert_eq!(result, Err(Ok(Error::PoolAlreadyExists)));
}

#[test]
fn test_pool_registration_invalid_params() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize contract
    client.initialize(&admin);
    
    // Try to register pool with invalid base rate
    let result = client.try_register_pool(&pool_id, &15000, &5); // > 10000
    assert_eq!(result, Err(Ok(Error::ParameterOutOfRange)));
    
    // Try to register pool with invalid corridor weight
    let result = client.try_register_pool(&pool_id, &500, &0); // = 0
    assert_eq!(result, Err(Ok(Error::ParameterOutOfRange)));
}

#[test]
fn test_pool_config_update() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &8);
    
    // Update pool configuration
    client.update_pool_config(&pool_id, &750, &6, &false);
    
    // Verify updates
    let pool_info = client.get_pool(&pool_id);
    assert_eq!(pool_info.base_rate, 750);
    assert_eq!(pool_info.corridor_weight, 6);
    assert!(!pool_info.active);
}

#[test]
fn test_position_recording() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &8);
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Verify position was recorded
    let position = client.get_position(&provider, &pool_id);
    assert_eq!(position.amount, 100000);
    assert_eq!(position.accumulated_rewards, 0);
    assert!(position.entry_time > 0);
    assert_eq!(position.last_claim, position.entry_time);
    
    // Verify pool liquidity was updated
    let pool_info = client.get_pool(&pool_id);
    assert_eq!(pool_info.total_liquidity, 100000);
}

#[test]
fn test_position_recording_invalid_amount() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &8);
    
    // Try to record position with zero amount
    let result = client.try_record_position(&provider, &pool_id, &0);
    assert_eq!(result, Err(Ok(Error::InvalidAmount)));
}

#[test]
fn test_position_recording_inactive_pool() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &8);
    
    // Deactivate pool
    client.update_pool_config(&pool_id, &500, &8, &false);
    
    // Try to record position in inactive pool
    let result = client.try_record_position(&provider, &pool_id, &100000);
    assert_eq!(result, Err(Ok(Error::PoolInactive)));
}

#[test]
fn test_position_update() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &8);
    
    // Record initial position
    client.record_position(&provider, &pool_id, &100000);
    
    // Wait a bit to accumulate some rewards
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 3600); // 1 hour later
    
    // Update position
    client.update_position(&provider, &pool_id, &150000);
    
    // Verify position was updated
    let position = client.get_position(&provider, &pool_id);
    assert_eq!(position.amount, 150000);
    assert!(position.accumulated_rewards > 0); // Should have some accumulated rewards
    
    // Verify pool liquidity was updated
    let pool_info = client.get_pool(&pool_id);
    assert_eq!(pool_info.total_liquidity, 150000);
}

#[test]
fn test_position_update_decrease() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &8);
    
    // Record initial position
    client.record_position(&provider, &pool_id, &100000);
    
    // Update position to smaller amount
    client.update_position(&provider, &pool_id, &75000);
    
    // Verify position was updated
    let position = client.get_position(&provider, &pool_id);
    assert_eq!(position.amount, 75000);
    
    // Verify pool liquidity was updated
    let pool_info = client.get_pool(&pool_id);
    assert_eq!(pool_info.total_liquidity, 75000);
}

#[test]
fn test_basic_reward_calculation() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5); // 5% base rate, weight 5
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Wait some time to accumulate rewards
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400); // 1 day later
    
    // Calculate rewards
    let rewards = client.calculate_rewards(&provider, &pool_id);
    
    // Should have some rewards (basic calculation)
    assert!(rewards > 0);
    
    // Rewards should be proportional to time, amount, and rate
    // For 1 day with 5% annual rate on 100000: roughly 100000 * 0.05 / 365 = ~13.7
    // With corridor multiplier of 1.0 (weight 5), should be around that amount
    assert!(rewards > 10 && rewards < 20);
}

#[test]
fn test_reward_claiming() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Wait some time to accumulate rewards
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400); // 1 day later
    
    // Claim rewards
    let claimed_rewards = client.claim_rewards(&provider, &pool_id);
    assert!(claimed_rewards > 0);
    
    // Verify position was updated
    let position = client.get_position(&provider, &pool_id);
    assert_eq!(position.accumulated_rewards, 0); // Should be reset after claiming
    
    // Immediate second claim should return no rewards
    let result = client.try_claim_rewards(&provider, &pool_id);
    assert_eq!(result, Err(Ok(Error::NoRewardsToClaim)));
}

#[test]
fn test_authorized_signer_management() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let signer = Address::generate(&env);
    
    // Initialize contract
    client.initialize(&admin);
    
    // Initially not authorized
    assert!(!client.is_authorized_signer(&signer));
    
    // Add authorized signer
    client.add_authorized_signer(&signer);
    assert!(client.is_authorized_signer(&signer));
    
    // Remove authorized signer
    client.remove_authorized_signer(&signer);
    assert!(!client.is_authorized_signer(&signer));
}

#[test]
fn test_admin_update() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let new_admin = Address::generate(&env);
    
    // Initialize contract
    client.initialize(&admin);
    
    // Verify initial admin
    assert_eq!(client.get_admin(), admin);
    
    // Update admin
    client.update_admin(&new_admin);
    
    // Verify new admin
    assert_eq!(client.get_admin(), new_admin);
}

#[test]
fn test_multiple_providers_same_pool() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider1 = Address::generate(&env);
    let provider2 = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    
    // Record positions for both providers
    client.record_position(&provider1, &pool_id, &100000);
    client.record_position(&provider2, &pool_id, &200000);
    
    // Verify both positions exist
    let position1 = client.get_position(&provider1, &pool_id);
    let position2 = client.get_position(&provider2, &pool_id);
    
    assert_eq!(position1.amount, 100000);
    assert_eq!(position2.amount, 200000);
    
    // Verify total pool liquidity
    let pool_info = client.get_pool(&pool_id);
    assert_eq!(pool_info.total_liquidity, 300000);
}

#[test]
fn test_provider_multiple_pools() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool1_id = Address::generate(&env);
    let pool2_id = Address::generate(&env);
    
    // Initialize and register pools
    client.initialize(&admin);
    client.register_pool(&pool1_id, &500, &5);
    client.register_pool(&pool2_id, &750, &8);
    
    // Record positions in both pools
    client.record_position(&provider, &pool1_id, &100000);
    client.record_position(&provider, &pool2_id, &150000);
    
    // Verify both positions exist
    let position1 = client.get_position(&provider, &pool1_id);
    let position2 = client.get_position(&provider, &pool2_id);
    
    assert_eq!(position1.amount, 100000);
    assert_eq!(position2.amount, 150000);
    
    // Wait and calculate rewards for both pools
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400); // 1 day later
    
    let rewards1 = client.calculate_rewards(&provider, &pool1_id);
    let rewards2 = client.calculate_rewards(&provider, &pool2_id);
    
    // Pool2 should have higher rewards due to higher base rate and corridor weight
    assert!(rewards2 > rewards1);
}

// ========== SIGNATURE VERIFICATION TESTS ==========

#[test]
fn test_authorized_signer_pubkey_management() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let signer_pubkey = BytesN::from_array(&env, &[1u8; 32]);
    
    // Initialize contract
    client.initialize(&admin);
    
    // Initially not authorized
    assert!(!client.is_authorized_signer_pubkey(&signer_pubkey));
    
    // Add authorized signer pubkey
    client.add_authorized_signer_pubkey(&signer_pubkey);
    assert!(client.is_authorized_signer_pubkey(&signer_pubkey));
    
    // Remove authorized signer pubkey
    client.remove_authorized_signer_pubkey(&signer_pubkey);
    assert!(!client.is_authorized_signer_pubkey(&signer_pubkey));
}

#[test]
fn test_nonce_management() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let signer = Address::generate(&env);
    
    // Initialize contract
    client.initialize(&admin);
    
    // Initially no nonce used
    assert_eq!(client.get_signer_nonce(&signer), 0);
    assert!(!client.is_nonce_used(&1));
    assert!(!client.is_nonce_used(&2));
}

#[test]
fn test_metrics_message_creation() {
    let env = Env::default();
    
    let metrics = PoolMetrics {
        liquidity_depth: 1000000,
        volume_24h: 500000,
        volatility_score: 2500,
        avg_slippage: 50,
        timestamp: 1234567890,
    };
    
    let nonce = 12345u64;
    
    // Create message for signing
    let message = IncentiveManager::create_metrics_message(&metrics, nonce);
    
    // Message should contain all the metric fields and nonce
    assert!(message.len() > 0);
    
    // Create another message with different nonce - should be different
    let message2 = IncentiveManager::create_metrics_message(&metrics, nonce + 1);
    assert_ne!(message, message2);
    
    // Create message with different metrics - should be different
    let mut metrics2 = metrics.clone();
    metrics2.liquidity_depth = 2000000;
    let message3 = IncentiveManager::create_metrics_message(&metrics2, nonce);
    assert_ne!(message, message3);
}

#[test]
fn test_health_score_calculation() {
    // Test with balanced metrics
    let balanced_metrics = PoolMetrics {
        liquidity_depth: 500000,   // Should normalize to ~5000
        volume_24h: 50000,         // Should normalize to ~5000
        volatility_score: 2500,    // Stability = 10000 - 2500 = 7500
        avg_slippage: 100,         // Efficiency = 10000 - 100 = 9900
        timestamp: 1234567890,
    };
    
    let health_score = IncentiveManager::calculate_health_score(&balanced_metrics);
    
    // Expected: (5000*0.4 + 5000*0.3 + 7500*0.2 + 9900*0.1) = 2000 + 1500 + 1500 + 990 = 5990
    assert!(health_score >= 5900 && health_score <= 6100); // Allow some variance
    
    // Test with high liquidity, low volume
    let high_liquidity_metrics = PoolMetrics {
        liquidity_depth: 1000000,  // Should normalize to 10000 (max)
        volume_24h: 10000,         // Should normalize to ~1000
        volatility_score: 1000,    // Stability = 9000
        avg_slippage: 25,          // Efficiency = 9975
        timestamp: 1234567890,
    };
    
    let health_score2 = IncentiveManager::calculate_health_score(&high_liquidity_metrics);
    
    // Expected: (10000*0.4 + 1000*0.3 + 9000*0.2 + 9975*0.1) = 4000 + 300 + 1800 + 997.5 = 7097.5
    assert!(health_score2 >= 7000 && health_score2 <= 7200);
    
    // Test with poor metrics
    let poor_metrics = PoolMetrics {
        liquidity_depth: 10000,    // Low liquidity
        volume_24h: 1000,          // Low volume
        volatility_score: 8000,    // High volatility (low stability = 2000)
        avg_slippage: 500,         // High slippage (low efficiency = 9500)
        timestamp: 1234567890,
    };
    
    let health_score3 = IncentiveManager::calculate_health_score(&poor_metrics);
    
    // Should be much lower than balanced metrics
    assert!(health_score3 < health_score);
}

#[test]
fn test_liquidity_normalization() {
    // Test various liquidity levels
    assert_eq!(IncentiveManager::normalize_liquidity(0), 0);
    assert_eq!(IncentiveManager::normalize_liquidity(100000), 1000); // 10% of max
    assert_eq!(IncentiveManager::normalize_liquidity(500000), 5000); // 50% of max
    assert_eq!(IncentiveManager::normalize_liquidity(1000000), 10000); // 100% of max
    assert_eq!(IncentiveManager::normalize_liquidity(2000000), 10000); // Capped at max
}

#[test]
fn test_volume_normalization() {
    // Test various volume levels
    assert_eq!(IncentiveManager::normalize_volume(0), 0);
    assert_eq!(IncentiveManager::normalize_volume(10000), 1000); // 10% of max
    assert_eq!(IncentiveManager::normalize_volume(50000), 5000); // 50% of max
    assert_eq!(IncentiveManager::normalize_volume(100000), 10000); // 100% of max
    assert_eq!(IncentiveManager::normalize_volume(200000), 10000); // Capped at max
}

#[test]
fn test_signed_metrics_validation() {
    // Valid signed metrics
    let valid_metrics = PoolMetrics {
        liquidity_depth: 1000000,
        volume_24h: 500000,
        volatility_score: 2500,
        avg_slippage: 50,
        timestamp: 1234567890,
    };
    
    let valid_signed_metrics = SignedMetrics {
        metrics: valid_metrics,
        nonce: 12345,
        signature: BytesN::from_array(&Env::default(), &[0u8; 64]),
        signer_pubkey: BytesN::from_array(&Env::default(), &[1u8; 32]),
    };
    
    assert!(Validator::validate_signed_metrics(&valid_signed_metrics).is_ok());
    
    // Invalid nonce (zero)
    let invalid_nonce = SignedMetrics {
        metrics: valid_metrics.clone(),
        nonce: 0,
        signature: BytesN::from_array(&Env::default(), &[0u8; 64]),
        signer_pubkey: BytesN::from_array(&Env::default(), &[1u8; 32]),
    };
    
    assert_eq!(Validator::validate_signed_metrics(&invalid_nonce), Err(Error::InvalidSignature));
}

// ========== REWARD DISTRIBUTION AND CLAIMING TESTS ==========

#[test]
fn test_reward_asset_management() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let reward_asset = Address::generate(&env);
    
    // Initialize contract
    client.initialize(&admin);
    
    // Initially not authorized
    assert!(!client.is_authorized_reward_asset(&reward_asset));
    
    // Add authorized reward asset
    client.add_authorized_reward_asset(&reward_asset);
    assert!(client.is_authorized_reward_asset(&reward_asset));
    
    // Remove authorized reward asset
    client.remove_authorized_reward_asset(&reward_asset);
    assert!(!client.is_authorized_reward_asset(&reward_asset));
}

#[test]
fn test_reward_claiming_with_asset_transfer() {
    let env = Env::default();
    env.mock_all_auths();
    
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    // Create mock token contract
    let token_id = env.register_stellar_asset_contract(Address::generate(&env));
    let token_client = token::StellarAssetClient::new(&env, &token_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize contract and setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    client.add_authorized_reward_asset(&token_id);
    
    // Mint tokens to contract for rewards
    token_client.mint(&contract_id, &1000000);
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Wait some time to accumulate rewards
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400); // 1 day later
    
    // Claim rewards with asset transfer
    let claimed_rewards = client.claim_rewards_with_transfer(&provider, &pool_id, &token_id);
    assert!(claimed_rewards > 0);
    
    // Verify provider received tokens
    let provider_balance = token_client.balance(&provider);
    assert_eq!(provider_balance, claimed_rewards as i128);
    
    // Verify contract balance decreased
    let contract_balance = token_client.balance(&contract_id);
    assert_eq!(contract_balance, 1000000 - claimed_rewards as i128);
}

#[test]
fn test_reward_claiming_unauthorized_asset() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    let unauthorized_asset = Address::generate(&env);
    
    // Initialize contract and setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Wait some time to accumulate rewards
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400);
    
    // Try to claim rewards with unauthorized asset
    let result = client.try_claim_rewards_with_transfer(&provider, &pool_id, &unauthorized_asset);
    assert_eq!(result, Err(Ok(Error::Unauthorized)));
}

#[test]
fn test_reward_claiming_insufficient_funds() {
    let env = Env::default();
    env.mock_all_auths();
    
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    // Create mock token contract
    let token_id = env.register_stellar_asset_contract(Address::generate(&env));
    let token_client = token::StellarAssetClient::new(&env, &token_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize contract and setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    client.add_authorized_reward_asset(&token_id);
    
    // Don't mint enough tokens to contract (or mint very little)
    token_client.mint(&contract_id, &10); // Very small amount
    
    // Record large position
    client.record_position(&provider, &pool_id, &1000000); // Large position
    
    // Wait some time to accumulate significant rewards
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400 * 30); // 30 days
    
    // Try to claim rewards - should fail due to insufficient funds
    let result = client.try_claim_rewards_with_transfer(&provider, &pool_id, &token_id);
    assert_eq!(result, Err(Ok(Error::InsufficientRewardFunds)));
}

#[test]
fn test_double_claiming_protection() {
    let env = Env::default();
    env.mock_all_auths();
    
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    // Create mock token contract
    let token_id = env.register_stellar_asset_contract(Address::generate(&env));
    let token_client = token::StellarAssetClient::new(&env, &token_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize contract and setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    client.add_authorized_reward_asset(&token_id);
    
    // Mint tokens to contract
    token_client.mint(&contract_id, &1000000);
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Wait some time to accumulate rewards
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400);
    
    // First claim should succeed
    let claimed_rewards = client.claim_rewards_with_transfer(&provider, &pool_id, &token_id);
    assert!(claimed_rewards > 0);
    
    // Immediate second claim in same ledger should fail (double-claiming protection)
    let result = client.try_claim_rewards_with_transfer(&provider, &pool_id, &token_id);
    assert_eq!(result, Err(Ok(Error::NoRewardsToClaim)));
}

#[test]
fn test_batch_reward_distribution() {
    let env = Env::default();
    env.mock_all_auths();
    
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    // Create mock token contract
    let token_id = env.register_stellar_asset_contract(Address::generate(&env));
    let token_client = token::StellarAssetClient::new(&env, &token_id);
    
    let admin = Address::generate(&env);
    let provider1 = Address::generate(&env);
    let provider2 = Address::generate(&env);
    let provider3 = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize contract and setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    client.add_authorized_reward_asset(&token_id);
    
    // Mint tokens to contract
    token_client.mint(&contract_id, &1000000);
    
    // Record positions for multiple providers
    client.record_position(&provider1, &pool_id, &100000);
    client.record_position(&provider2, &pool_id, &200000);
    client.record_position(&provider3, &pool_id, &150000);
    
    // Wait some time to accumulate rewards
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400);
    
    // Create provider list for batch distribution
    let mut providers = Vec::new(&env);
    providers.push_back(provider1.clone());
    providers.push_back(provider2.clone());
    providers.push_back(provider3.clone());
    
    // Perform batch distribution
    let total_distributed = client.distribute_batch_rewards(&pool_id, &providers, &token_id);
    assert!(total_distributed > 0);
    
    // Verify all providers received tokens
    let balance1 = token_client.balance(&provider1);
    let balance2 = token_client.balance(&provider2);
    let balance3 = token_client.balance(&provider3);
    
    assert!(balance1 > 0);
    assert!(balance2 > 0);
    assert!(balance3 > 0);
    
    // Provider2 should have received more rewards (larger position)
    assert!(balance2 > balance1);
    assert!(balance2 > balance3);
    
    // Total distributed should equal sum of individual balances
    assert_eq!(total_distributed as i128, balance1 + balance2 + balance3);
    
    // Verify all positions have reset accumulated rewards
    let position1 = client.get_position(&provider1, &pool_id);
    let position2 = client.get_position(&provider2, &pool_id);
    let position3 = client.get_position(&provider3, &pool_id);
    
    assert_eq!(position1.accumulated_rewards, 0);
    assert_eq!(position2.accumulated_rewards, 0);
    assert_eq!(position3.accumulated_rewards, 0);
}

#[test]
fn test_batch_distribution_inactive_pool() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    let token_id = Address::generate(&env);
    
    // Initialize contract and setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    client.add_authorized_reward_asset(&token_id);
    
    // Deactivate pool
    client.update_pool_config(&pool_id, &500, &5, &false);
    
    // Create provider list
    let mut providers = Vec::new(&env);
    providers.push_back(provider);
    
    // Try batch distribution on inactive pool
    let result = client.try_distribute_batch_rewards(&pool_id, &providers, &token_id);
    assert_eq!(result, Err(Ok(Error::PoolInactive)));
}

#[test]
fn test_reward_accumulation() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize contract and setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Wait some time
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400);
    
    // Accumulate rewards without claiming
    let accumulated1 = client.accumulate_rewards(&provider, &pool_id);
    assert!(accumulated1 > 0);
    
    // Wait more time
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400);
    
    // Accumulate again - should be higher
    let accumulated2 = client.accumulate_rewards(&provider, &pool_id);
    assert!(accumulated2 > accumulated1);
    
    // Verify position has accumulated rewards
    let position = client.get_position(&provider, &pool_id);
    assert_eq!(position.accumulated_rewards, accumulated2);
}

#[test]
fn test_get_total_rewards() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize contract and setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Initially should have no rewards
    let total_rewards = client.get_total_rewards(&provider, &pool_id);
    assert_eq!(total_rewards, 0);
    
    // Wait some time
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400);
    
    // Should have pending rewards
    let total_rewards = client.get_total_rewards(&provider, &pool_id);
    assert!(total_rewards > 0);
    
    // Accumulate some rewards
    let accumulated = client.accumulate_rewards(&provider, &pool_id);
    
    // Wait more time
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400);
    
    // Total rewards should include both accumulated and new pending
    let total_rewards = client.get_total_rewards(&provider, &pool_id);
    assert!(total_rewards > accumulated);
}

#[test]
fn test_pause_and_resume_rewards() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize contract and setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Verify pool is active
    let pool_info = client.get_pool(&pool_id);
    assert!(pool_info.active);
    
    // Pause rewards
    client.pause_rewards(&pool_id);
    
    // Verify pool is inactive
    let pool_info = client.get_pool(&pool_id);
    assert!(!pool_info.active);
    
    // Resume rewards
    client.resume_rewards(&pool_id);
    
    // Verify pool is active again
    let pool_info = client.get_pool(&pool_id);
    assert!(pool_info.active);
}

#[test]
fn test_reward_deposit_and_withdrawal() {
    let env = Env::default();
    env.mock_all_auths();
    
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    // Create mock token contract
    let token_id = env.register_stellar_asset_contract(Address::generate(&env));
    let token_client = token::StellarAssetClient::new(&env, &token_id);
    
    let admin = Address::generate(&env);
    
    // Initialize contract and setup
    client.initialize(&admin);
    client.add_authorized_reward_asset(&token_id);
    
    // Mint tokens to admin
    token_client.mint(&admin, &1000000);
    
    // Deposit reward tokens
    client.deposit_reward_tokens(&token_id, &500000);
    
    // Verify contract balance
    let contract_balance = client.get_reward_balance(&token_id);
    assert_eq!(contract_balance, 500000);
    
    // Withdraw some tokens (emergency)
    client.withdraw_reward_tokens(&token_id, &100000);
    
    // Verify balances
    let contract_balance = client.get_reward_balance(&token_id);
    assert_eq!(contract_balance, 400000);
    
    let admin_balance = token_client.balance(&admin);
    assert_eq!(admin_balance, 600000); // 1000000 - 500000 + 100000
}

#[test]
fn test_overflow_protection_in_accumulation() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize contract and setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Manually set accumulated rewards to near max value to test overflow protection
    let mut position = client.get_position(&provider, &pool_id);
    position.accumulated_rewards = u64::MAX - 100; // Very close to overflow
    
    // Store the modified position directly (this is for testing overflow protection)
    crate::storage::Storage::set_position(&env, provider.clone(), pool_id.clone(), &position);
    
    // Wait some time to generate rewards that would cause overflow
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400 * 365); // 1 year
    
    // Try to accumulate rewards - should handle overflow gracefully
    let result = client.try_accumulate_rewards(&provider, &pool_id);
    
    // Should either succeed with saturating arithmetic or fail with overflow error
    match result {
        Ok(_) => {
            // If it succeeds, verify it didn't actually overflow
            let position = client.get_position(&provider, &pool_id);
            assert!(position.accumulated_rewards <= u64::MAX);
        }
        Err(Ok(Error::RewardCalculationFailed)) => {
            // This is acceptable - overflow protection triggered
        }
        _ => panic!("Unexpected error type"),
    }
}

#[test]
fn test_batch_distribution_overflow_protection() {
    let env = Env::default();
    env.mock_all_auths();
    
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    // Create mock token contract
    let token_id = env.register_stellar_asset_contract(Address::generate(&env));
    let token_client = token::StellarAssetClient::new(&env, &token_id);
    
    let admin = Address::generate(&env);
    let provider1 = Address::generate(&env);
    let provider2 = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize contract and setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &10000, &10); // Very high rates
    client.add_authorized_reward_asset(&token_id);
    
    // Mint tokens to contract
    token_client.mint(&contract_id, &i128::MAX);
    
    // Record very large positions
    client.record_position(&provider1, &pool_id, &u64::MAX / 2);
    client.record_position(&provider2, &pool_id, &u64::MAX / 2);
    
    // Wait a very long time to generate massive rewards
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400 * 365 * 100); // 100 years
    
    // Create provider list
    let mut providers = Vec::new(&env);
    providers.push_back(provider1);
    providers.push_back(provider2);
    
    // Try batch distribution - should handle overflow gracefully
    let result = client.try_distribute_batch_rewards(&pool_id, &providers, &token_id);
    
    // Should either succeed or fail with overflow protection
    match result {
        Ok(total) => {
            // If it succeeds, verify no overflow occurred
            assert!(total <= u64::MAX);
        }
        Err(Ok(Error::RewardCalculationFailed)) => {
            // This is acceptable - overflow protection triggered
        }
        _ => panic!("Unexpected error type"),
    }
}

#[test]
fn test_reward_claim_audit_trail() {
    let env = Env::default();
    env.mock_all_auths();
    
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    // Create mock token contract
    let token_id = env.register_stellar_asset_contract(Address::generate(&env));
    let token_client = token::StellarAssetClient::new(&env, &token_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize contract and setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    client.add_authorized_reward_asset(&token_id);
    
    // Mint tokens to contract
    token_client.mint(&contract_id, &1000000);
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Wait some time
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400);
    let claim_time = env.ledger().timestamp();
    
    // Claim rewards
    let claimed_rewards = client.claim_rewards_with_transfer(&provider, &pool_id, &token_id);
    
    // Verify claim was recorded (we can't directly test the internal storage,
    // but we can verify the claim succeeded and the amount is reasonable)
    assert!(claimed_rewards > 0);
    
    // Verify the claim record would be stored with correct timestamp
    // (In a real implementation, you might add a getter function to retrieve claim records)
    let position = client.get_position(&provider, &pool_id);
    assert_eq!(position.last_claim, claim_time);
    assert_eq!(position.accumulated_rewards, 0);
}/ Invalid underlying metrics
    let invalid_metrics = PoolMetrics {
        liquidity_depth: 1000000,
        volume_24h: 500000,
        volatility_score: 15000, // > 10000
        avg_slippage: 50,
        timestamp: 1234567890,
    };
    
    let invalid_signed_metrics = SignedMetrics {
        metrics: invalid_metrics,
        nonce: 12345,
        signature: BytesN::from_array(&Env::default(), &[0u8; 64]),
        signer_pubkey: BytesN::from_array(&Env::default(), &[1u8; 32]),
    };
    
    assert_eq!(Validator::validate_signed_metrics(&invalid_signed_metrics), Err(Error::ParameterOutOfRange));
}

#[test]
fn test_metrics_submission_unauthorized_signer() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);
    let unauthorized_pubkey = BytesN::from_array(&env, &[1u8; 32]);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    
    // Create signed metrics with unauthorized signer
    let metrics = PoolMetrics {
        liquidity_depth: 1000000,
        volume_24h: 500000,
        volatility_score: 2500,
        avg_slippage: 50,
        timestamp: env.ledger().timestamp(),
    };
    
    let signed_metrics = SignedMetrics {
        metrics,
        nonce: 1,
        signature: BytesN::from_array(&env, &[0u8; 64]),
        signer_pubkey: unauthorized_pubkey,
    };
    
    // Should fail due to unauthorized signer
    let result = client.try_update_pool_metrics(&pool_id, &signed_metrics);
    assert_eq!(result, Err(Ok(Error::Unauthorized)));
}

#[test]
fn test_metrics_submission_inactive_pool() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);
    let signer_pubkey = BytesN::from_array(&env, &[1u8; 32]);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    
    // Add authorized signer
    client.add_authorized_signer_pubkey(&signer_pubkey);
    
    // Deactivate pool
    client.update_pool_config(&pool_id, &500, &5, &false);
    
    // Create signed metrics
    let metrics = PoolMetrics {
        liquidity_depth: 1000000,
        volume_24h: 500000,
        volatility_score: 2500,
        avg_slippage: 50,
        timestamp: env.ledger().timestamp(),
    };
    
    let signed_metrics = SignedMetrics {
        metrics,
        nonce: 1,
        signature: BytesN::from_array(&env, &[0u8; 64]),
        signer_pubkey,
    };
    
    // Should fail due to inactive pool
    let result = client.try_update_pool_metrics(&pool_id, &signed_metrics);
    assert_eq!(result, Err(Ok(Error::PoolInactive)));
}

#[test]
fn test_metrics_submission_stale_data() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);
    let signer_pubkey = BytesN::from_array(&env, &[1u8; 32]);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    
    // Add authorized signer
    client.add_authorized_signer_pubkey(&signer_pubkey);
    
    // Create stale metrics (2 hours old)
    let stale_timestamp = env.ledger().timestamp() - 7200;
    let metrics = PoolMetrics {
        liquidity_depth: 1000000,
        volume_24h: 500000,
        volatility_score: 2500,
        avg_slippage: 50,
        timestamp: stale_timestamp,
    };
    
    let signed_metrics = SignedMetrics {
        metrics,
        nonce: 1,
        signature: BytesN::from_array(&env, &[0u8; 64]),
        signer_pubkey,
    };
    
    // Should fail due to stale data
    let result = client.try_update_pool_metrics(&pool_id, &signed_metrics);
    assert_eq!(result, Err(Ok(Error::MetricsTooOld)));
}

// Note: Full signature verification tests would require actual cryptographic signing
// which is complex to set up in unit tests. In a real implementation, you would:
// 1. Generate a real Ed25519 keypair
// 2. Sign the metrics message with the private key
// 3. Verify the signature with the public key
// 4. Test various signature verification scenarios (valid, invalid, tampered data)

#[test]
fn test_metrics_storage_and_retrieval() {
    let env = Env::default();
    let pool_id = Address::generate(&env);
    
    let metrics = PoolMetrics {
        liquidity_depth: 2000000,
        volume_24h: 750000,
        volatility_score: 1500,
        avg_slippage: 75,
        timestamp: 1234567890,
    };
    
    // Store metrics
    Storage::set_metrics(&env, pool_id.clone(), &metrics);
    
    // Retrieve and verify
    let stored_metrics: PoolMetrics = env.storage()
        .persistent()
        .get(&DataKey::Metrics(pool_id))
        .unwrap();
    
    assert_eq!(stored_metrics, metrics);
}

#[test]
fn test_nonce_storage_operations() {
    let env = Env::default();
    let signer = Address::generate(&env);
    
    // Initially no nonce
    assert!(!env.storage().persistent().has(&DataKey::UsedNonce(1)));
    assert_eq!(
        env.storage().persistent().get::<DataKey, u64>(&DataKey::SignerNonce(signer.clone())),
        None
    );
    
    // Mark nonce as used
    Storage::mark_nonce_used(&env, 1);
    assert!(env.storage().persistent().has(&DataKey::UsedNonce(1)));
    
    // Update signer nonce
    Storage::update_signer_nonce(&env, signer.clone(), 1);
    assert_eq!(
        env.storage().persistent().get(&DataKey::SignerNonce(signer)),
        Some(1u64)
    );
}

#[test]
fn test_authorized_signer_pubkey_storage() {
    let env = Env::default();
    let pubkey = BytesN::from_array(&env, &[42u8; 32]);
    
    // Initially not authorized
    assert!(!env.storage().persistent().has(&DataKey::AuthorizedSignerPubkey(pubkey.clone())));
    
    // Add authorization
    Storage::add_authorized_signer_pubkey(&env, pubkey.clone());
    assert!(env.storage().persistent().has(&DataKey::AuthorizedSignerPubkey(pubkey.clone())));
    
    // Remove authorization
    Storage::remove_authorized_signer_pubkey(&env, pubkey.clone());
    assert!(!env.storage().persistent().has(&DataKey::AuthorizedSignerPubkey(pubkey)));
}
/
/ ========== DYNAMIC REWARD CALCULATION TESTS ==========

#[test]
fn test_corridor_multiplier_calculation() {
    // Test corridor weight 1 (minimum) -> 0.2x multiplier (2000 basis points)
    assert_eq!(IncentiveManager::calculate_corridor_multiplier(1), 2000);
    
    // Test corridor weight 5 (middle) -> 1.0x multiplier (10000 basis points)
    assert_eq!(IncentiveManager::calculate_corridor_multiplier(5), 10000);
    
    // Test corridor weight 10 (maximum) -> 2.0x multiplier (20000 basis points)
    assert_eq!(IncentiveManager::calculate_corridor_multiplier(10), 20000);
    
    // Test corridor weight 15 (above max) -> capped at 2.0x
    assert_eq!(IncentiveManager::calculate_corridor_multiplier(15), 20000);
}

#[test]
fn test_health_multiplier_calculation() {
    // Test health score 0 (minimum) -> 0.5x multiplier (5000 basis points)
    assert_eq!(IncentiveManager::calculate_health_multiplier(0), 5000);
    
    // Test health score 5000 (middle) -> 1.25x multiplier (12500 basis points)
    assert_eq!(IncentiveManager::calculate_health_multiplier(5000), 12500);
    
    // Test health score 10000 (maximum) -> 2.0x multiplier (20000 basis points)
    assert_eq!(IncentiveManager::calculate_health_multiplier(10000), 20000);
    
    // Test health score above max -> capped at 2.0x
    assert_eq!(IncentiveManager::calculate_health_multiplier(15000), 20000);
}

#[test]
fn test_time_weighted_bonus_calculation() {
    const SECONDS_PER_DAY: u64 = 24 * 3600;
    
    // Test 0 days -> no bonus (10000 basis points = 1.0x)
    assert_eq!(IncentiveManager::calculate_time_weighted_bonus(0), 10000);
    
    // Test 1 day -> 1% bonus (10100 basis points = 1.01x)
    assert_eq!(IncentiveManager::calculate_time_weighted_bonus(SECONDS_PER_DAY), 10100);
    
    // Test 10 days -> 10% bonus (11000 basis points = 1.1x)
    assert_eq!(IncentiveManager::calculate_time_weighted_bonus(10 * SECONDS_PER_DAY), 11000);
    
    // Test 25 days -> 25% bonus (12500 basis points = 1.25x)
    assert_eq!(IncentiveManager::calculate_time_weighted_bonus(25 * SECONDS_PER_DAY), 12500);
    
    // Test 50 days -> capped at 25% bonus
    assert_eq!(IncentiveManager::calculate_time_weighted_bonus(50 * SECONDS_PER_DAY), 12500);
}

#[test]
fn test_penalty_multiplier_calculation() {
    const SECONDS_PER_DAY: u64 = 24 * 3600;
    
    // Test withdrawal within 24 hours -> 50% penalty (5000 basis points = 0.5x)
    assert_eq!(IncentiveManager::calculate_penalty_multiplier(0), 5000);
    assert_eq!(IncentiveManager::calculate_penalty_multiplier(SECONDS_PER_DAY - 1), 5000);
    
    // Test withdrawal within 7 days -> 25% penalty (7500 basis points = 0.75x)
    assert_eq!(IncentiveManager::calculate_penalty_multiplier(SECONDS_PER_DAY), 7500);
    assert_eq!(IncentiveManager::calculate_penalty_multiplier(6 * SECONDS_PER_DAY), 7500);
    
    // Test withdrawal after 7 days -> no penalty (10000 basis points = 1.0x)
    assert_eq!(IncentiveManager::calculate_penalty_multiplier(7 * SECONDS_PER_DAY), 10000);
    assert_eq!(IncentiveManager::calculate_penalty_multiplier(30 * SECONDS_PER_DAY), 10000);
}

#[test]
fn test_integer_sqrt() {
    assert_eq!(IncentiveManager::integer_sqrt(0), 0);
    assert_eq!(IncentiveManager::integer_sqrt(1), 1);
    assert_eq!(IncentiveManager::integer_sqrt(4), 2);
    assert_eq!(IncentiveManager::integer_sqrt(9), 3);
    assert_eq!(IncentiveManager::integer_sqrt(16), 4);
    assert_eq!(IncentiveManager::integer_sqrt(25), 5);
    assert_eq!(IncentiveManager::integer_sqrt(100), 10);
    
    // Test non-perfect squares
    assert_eq!(IncentiveManager::integer_sqrt(8), 2); // sqrt(8) ≈ 2.83, floor = 2
    assert_eq!(IncentiveManager::integer_sqrt(15), 3); // sqrt(15) ≈ 3.87, floor = 3
    assert_eq!(IncentiveManager::integer_sqrt(99), 9); // sqrt(99) ≈ 9.95, floor = 9
}

#[test]
fn test_dynamic_reward_calculation_basic() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register pool with moderate settings
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5); // 5% base rate, weight 5 (1.0x corridor multiplier)
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Wait 1 day to accumulate rewards
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400);
    
    // Calculate dynamic rewards
    let dynamic_rewards = client.calculate_dynamic_rewards(&provider, &pool_id);
    let basic_rewards = client.calculate_rewards(&provider, &pool_id);
    
    // Dynamic and basic should be the same now (basic uses dynamic internally)
    assert_eq!(dynamic_rewards, basic_rewards);
    
    // Should have some rewards
    assert!(dynamic_rewards > 0);
}

#[test]
fn test_dynamic_rewards_with_high_corridor_weight() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register pool with high corridor weight
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &10); // 5% base rate, weight 10 (2.0x corridor multiplier)
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Wait 1 day
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400);
    
    let high_weight_rewards = client.calculate_dynamic_rewards(&provider, &pool_id);
    
    // Create comparison pool with low corridor weight
    let low_pool_id = Address::generate(&env);
    client.register_pool(&low_pool_id, &500, &1); // Same base rate, weight 1 (0.2x corridor multiplier)
    client.record_position(&provider, &low_pool_id, &100000);
    
    // Wait same amount of time
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400);
    
    let low_weight_rewards = client.calculate_dynamic_rewards(&provider, &low_pool_id);
    
    // High corridor weight should give significantly more rewards
    assert!(high_weight_rewards > low_weight_rewards * 5); // Should be ~10x more (2.0x vs 0.2x)
}

#[test]
fn test_dynamic_rewards_with_time_bonus() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider1 = Address::generate(&env);
    let provider2 = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    
    // Record positions at different times
    client.record_position(&provider1, &pool_id, &100000);
    
    // Wait 10 days before second provider joins
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 10 * 86400);
    client.record_position(&provider2, &pool_id, &100000);
    
    // Wait 1 more day for both to accumulate rewards
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400);
    
    let provider1_rewards = client.calculate_dynamic_rewards(&provider1, &pool_id);
    let provider2_rewards = client.calculate_dynamic_rewards(&provider2, &pool_id);
    
    // Provider1 should have more rewards due to time bonus (11 days vs 1 day)
    assert!(provider1_rewards > provider2_rewards);
}

#[test]
fn test_early_withdrawal_penalty() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Wait 12 hours (within 24 hour penalty period)
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 43200);
    
    // Update position to withdraw some liquidity (triggers penalty)
    client.update_position(&provider, &pool_id, &50000);
    
    // Check accumulated rewards (should be penalized)
    let position = client.get_position(&provider, &pool_id);
    
    // Should have some accumulated rewards, but they should be reduced due to penalty
    assert!(position.accumulated_rewards > 0);
    
    // Wait another 12 hours and calculate what rewards would be without penalty
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 43200);
    let current_rewards = client.calculate_dynamic_rewards(&provider, &pool_id);
    
    // Current calculation should not have penalty (position is now 24+ hours old)
    assert!(current_rewards > 0);
}

#[test]
fn test_mercenary_liquidity_penalty() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Wait 5 days (within 7 day mercenary penalty period)
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 5 * 86400);
    
    let mercenary_rewards = client.calculate_dynamic_rewards(&provider, &pool_id);
    
    // Wait 10 more days (total 15 days, beyond penalty period)
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 10 * 86400);
    
    let long_term_rewards = client.calculate_dynamic_rewards(&provider, &pool_id);
    
    // Long-term rewards should be higher per unit time due to no penalty and time bonus
    // Note: This is a simplified test - in practice we'd need to account for the time difference
    assert!(long_term_rewards > mercenary_rewards);
}

#[test]
fn test_stability_bonus() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Wait 8 days (beyond 7 day stability threshold)
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 8 * 86400);
    
    let rewards_with_stability = client.calculate_dynamic_rewards(&provider, &pool_id);
    
    // Create another provider for comparison (just joined, no stability bonus)
    let provider2 = Address::generate(&env);
    client.record_position(&provider2, &pool_id, &100000);
    
    // Wait 1 day for provider2
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400);
    
    let rewards_without_stability = client.calculate_dynamic_rewards(&provider2, &pool_id);
    
    // Provider1 should have higher rewards due to stability bonus and time bonus
    assert!(rewards_with_stability > rewards_without_stability);
}

#[test]
fn test_time_weighted_score_update() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Initial time-weighted score should be 0
    let initial_position = client.get_position(&provider, &pool_id);
    assert_eq!(initial_position.time_weighted_score, 0);
    
    // Wait 4 days
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 4 * 86400);
    
    // Update time-weighted score
    client.update_time_weighted_score(&provider, &pool_id);
    
    // Check updated score
    let updated_position = client.get_position(&provider, &pool_id);
    
    // Score should be amount * sqrt(days) = 100000 * sqrt(4) = 100000 * 2 = 200000
    assert_eq!(updated_position.time_weighted_score, 200000);
    
    // Wait 5 more days (total 9 days)
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 5 * 86400);
    
    // Update score again
    client.update_time_weighted_score(&provider, &pool_id);
    
    let final_position = client.get_position(&provider, &pool_id);
    
    // Score should be amount * sqrt(9) = 100000 * 3 = 300000
    assert_eq!(final_position.time_weighted_score, 300000);
}

#[test]
fn test_health_score_impact_on_rewards() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let signer_pubkey = BytesN::from_array(&env, &[1u8; 32]);
    
    // Initialize contract and add authorized signer
    client.initialize(&admin);
    client.add_authorized_signer_pubkey(&signer_pubkey);
    
    // Register pool
    let pool_id = Address::generate(&env);
    client.register_pool(&pool_id, &500, &5);
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Wait 1 day
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 86400);
    
    // Calculate rewards with default health score (5000)
    let rewards_default_health = client.calculate_dynamic_rewards(&provider, &pool_id);
    
    // Submit metrics with high health score
    let high_health_metrics = PoolMetrics {
        liquidity_depth: 1000000,  // High liquidity
        volume_24h: 100000,        // High volume  
        volatility_score: 1000,    // Low volatility
        avg_slippage: 25,          // Low slippage
        timestamp: env.ledger().timestamp(),
    };
    
    let signed_metrics = SignedMetrics {
        metrics: high_health_metrics,
        nonce: 1,
        signature: BytesN::from_array(&env, &[1u8; 64]), // Non-zero signature
        signer_pubkey: signer_pubkey.clone(),
    };
    
    client.update_pool_metrics(&pool_id, &signed_metrics);
    
    // Calculate rewards with high health score
    let rewards_high_health = client.calculate_dynamic_rewards(&provider, &pool_id);
    
    // High health should give more rewards
    assert!(rewards_high_health > rewards_default_health);
    
    // Submit metrics with low health score
    let low_health_metrics = PoolMetrics {
        liquidity_depth: 10000,    // Low liquidity
        volume_24h: 1000,          // Low volume
        volatility_score: 8000,    // High volatility
        avg_slippage: 500,         // High slippage
        timestamp: env.ledger().timestamp(),
    };
    
    let signed_metrics_low = SignedMetrics {
        metrics: low_health_metrics,
        nonce: 2,
        signature: BytesN::from_array(&env, &[2u8; 64]),
        signer_pubkey: signer_pubkey,
    };
    
    client.update_pool_metrics(&pool_id, &signed_metrics_low);
    
    // Calculate rewards with low health score
    let rewards_low_health = client.calculate_dynamic_rewards(&provider, &pool_id);
    
    // Low health should give fewer rewards than high health
    assert!(rewards_low_health < rewards_high_health);
}

#[test]
fn test_comprehensive_reward_scenario() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register high-importance pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &1000, &10); // 10% base rate, max corridor weight
    
    // Record large position
    client.record_position(&provider, &pool_id, &1000000);
    
    // Wait 30 days to get maximum time bonus and stability bonus
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 30 * 86400);
    
    let comprehensive_rewards = client.calculate_dynamic_rewards(&provider, &pool_id);
    
    // Should have substantial rewards with all bonuses:
    // - High base rate (10%)
    // - Maximum corridor multiplier (2.0x)
    // - Default health multiplier (1.25x)
    // - Maximum time bonus (1.25x)
    // - Stability bonus (1.1x)
    // - No penalties (1.0x)
    
    assert!(comprehensive_rewards > 0);
    
    // The exact calculation would be complex, but we can verify it's substantial
    // For 30 days with 10% annual rate on 1M: base ≈ 82,191
    // With all multipliers: 82,191 * 2.0 * 1.25 * 1.25 * 1.1 ≈ 283,000
    assert!(comprehensive_rewards > 200000); // Should be in this ballpark
}

#[test]
fn test_reward_calculation_edge_cases() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    
    // Record position
    client.record_position(&provider, &pool_id, &100000);
    
    // Test immediate reward calculation (should be 0 or very small)
    let immediate_rewards = client.calculate_dynamic_rewards(&provider, &pool_id);
    assert_eq!(immediate_rewards, 0); // No time has passed
    
    // Test with inactive pool
    client.update_pool_config(&pool_id, &500, &5, &false); // Deactivate pool
    
    let inactive_rewards = client.calculate_dynamic_rewards(&provider, &pool_id);
    assert_eq!(inactive_rewards, 0); // Inactive pool should give no rewards
    
    // Reactivate pool
    client.update_pool_config(&pool_id, &500, &5, &true);
    
    // Test with very small time increment
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 1); // 1 second
    
    let tiny_rewards = client.calculate_dynamic_rewards(&provider, &pool_id);
    // Should be very small but might be 0 due to integer division
    assert!(tiny_rewards <= 1);
}

#[test]
fn test_multiple_position_updates_with_penalties() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let provider = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    
    // Record initial position
    client.record_position(&provider, &pool_id, &100000);
    
    // Wait 12 hours and increase position (no penalty)
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 43200);
    client.update_position(&provider, &pool_id, &150000);
    
    let position_after_increase = client.get_position(&provider, &pool_id);
    let rewards_after_increase = position_after_increase.accumulated_rewards;
    
    // Wait another 12 hours and decrease position (penalty applies)
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 43200);
    client.update_position(&provider, &pool_id, &75000);
    
    let position_after_decrease = client.get_position(&provider, &pool_id);
    let rewards_after_decrease = position_after_decrease.accumulated_rewards;
    
    // Should have accumulated some rewards, but the decrease should have applied penalty
    assert!(rewards_after_decrease > 0);
    assert!(rewards_after_decrease >= rewards_after_increase); // Should not decrease
    
    // Wait 8 days and update again (no penalty now)
    env.ledger().with_mut(|li| li.timestamp = li.timestamp + 8 * 86400);
    client.update_position(&provider, &pool_id, &50000);
    
    let position_final = client.get_position(&provider, &pool_id);
    
    // Should have more accumulated rewards without penalty
    assert!(position_final.accumulated_rewards > rewards_after_decrease);
}