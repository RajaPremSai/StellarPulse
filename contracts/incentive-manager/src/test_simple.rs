#![cfg(test)]

use super::*;
use soroban_sdk::{testutils::Address as _, Address, Env};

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
fn test_pool_registration() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);
    
    // Initialize contract
    client.initialize(&admin);
    
    // Register pool
    client.register_pool(&pool_id, &500, &8); // 5% base rate, weight 8
    
    // Verify pool is registered
    let pool_info = client.get_pool(&pool_id);
    assert_eq!(pool_info.base_rate, 500);
    assert_eq!(pool_info.corridor_weight, 8);
    assert_eq!(pool_info.active, true);
}

#[test]
fn test_position_recording() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);
    let provider = Address::generate(&env);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &8);
    
    // Record position
    client.record_position(&provider, &pool_id, &1000000);
    
    // Verify position is recorded
    let position = client.get_position(&provider, &pool_id);
    assert_eq!(position.amount, 1000000);
    assert!(position.entry_time > 0);
}

#[test]
fn test_reward_calculation() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);
    let provider = Address::generate(&env);
    
    // Initialize and register pool
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &8); // 5% APY
    
    // Record position
    client.record_position(&provider, &pool_id, &1000000);
    
    // Calculate rewards (should be 0 initially since no time has passed)
    let rewards = client.calculate_rewards(&provider, &pool_id);
    assert_eq!(rewards, 0);
}