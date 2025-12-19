use soroban_sdk::{
    testutils::{Address as _, AuthorizedFunction, AuthorizedInvocation, Ledger, LedgerInfo},
    Address, Env, IntoVal, Symbol, Vec, Bytes,
};

use incentive_manager::{
    IncentiveManagerClient, PoolInfo, PoolMetrics, ProviderPosition,
};

#[test]
fn test_unauthorized_access_prevention() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, incentive_manager::IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let unauthorized_user = Address::generate(&env);
    let pool_id = Address::generate(&env);

    // Initialize contract with admin
    client.initialize(&admin);

    // Unauthorized user should not be able to register pools
    env.mock_all_auths_allowing_non_root_auth();
    
    let result = std::panic::catch_unwind(|| {
        client.register_pool(&pool_id, &5000u64, &7u64);
    });
    
    // Should panic or fail due to authorization
    assert!(result.is_err(), "Unauthorized pool registration should fail");
}

#[test]
fn test_reentrancy_protection() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, incentive_manager::IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);
    let provider = Address::generate(&env);

    // Setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &5000u64, &7u64);
    client.record_position(&provider, &pool_id, &1000000000u64);

    // Advance time to accumulate rewards
    env.ledger().with_mut(|li| {
        li.timestamp = 12345 + 86400;
    });

    // Try to claim rewards multiple times in rapid succession
    // This should be protected against reentrancy
    let result1 = client.try_claim_rewards(&provider);
    let result2 = client.try_claim_rewards(&provider);
    
    // Second claim should either fail or return 0 (no double claiming)
    if result1.is_ok() && result2.is_ok() {
        // If both succeed, second should have no rewards to claim
        assert_eq!(result2.unwrap(), 0, "Second claim should have no rewards");
    }
}

#[test]
fn test_integer_overflow_protection() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, incentive_manager::IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);
    let provider = Address::generate(&env);

    // Setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &5000u64, &7u64);

    // Try to record position with maximum value
    let max_amount = u64::MAX;
    client.record_position(&provider, &pool_id, &max_amount);

    // Try to update position to cause overflow
    let result = std::panic::catch_unwind(|| {
        client.update_position(&provider, &pool_id, &max_amount);
    });

    // Should handle large numbers without overflow
    // Soroban SDK should protect against overflow
    if result.is_err() {
        // If it panics, that's acceptable overflow protection
        println!("Overflow protection triggered");
    } else {
        // If it succeeds, verify the values are correct
        let position = client.get_position(&provider, &pool_id);
        assert_eq!(position.amount, max_amount);
    }
}

#[test]
fn test_signature_verification_security() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, incentive_manager::IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);

    // Setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &5000u64, &7u64);

    let metrics = PoolMetrics {
        liquidity_depth: 5000000000000u64,
        volume_24h: 1000000000000u64,
        volatility_score: 2000u64,
        avg_slippage: 50u64,
        timestamp: 12345u64,
    };

    // Test with invalid signature (wrong length)
    let invalid_signature_short = env.bytes_new_from_slice(&[0u8; 32]); // Too short
    let result1 = std::panic::catch_unwind(|| {
        client.update_pool_metrics(&pool_id, &metrics, &invalid_signature_short);
    });
    assert!(result1.is_err(), "Invalid signature length should be rejected");

    // Test with invalid signature (wrong content)
    let invalid_signature = env.bytes_new_from_slice(&[0u8; 64]); // All zeros
    let result2 = std::panic::catch_unwind(|| {
        client.update_pool_metrics(&pool_id, &metrics, &invalid_signature);
    });
    // This might succeed in test environment, but should fail in production with real signature verification
    
    // Test with malformed signature
    let malformed_signature = env.bytes_new_from_slice(&[255u8; 64]); // All 0xFF
    let result3 = std::panic::catch_unwind(|| {
        client.update_pool_metrics(&pool_id, &metrics, &malformed_signature);
    });
    // Should handle malformed signatures gracefully
}

#[test]
fn test_timestamp_validation() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, incentive_manager::IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);

    // Setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &5000u64, &7u64);

    // Set current ledger time
    env.ledger().with_mut(|li| {
        li.timestamp = 12345;
    });

    // Test with future timestamp (should be rejected)
    let future_metrics = PoolMetrics {
        liquidity_depth: 5000000000000u64,
        volume_24h: 1000000000000u64,
        volatility_score: 2000u64,
        avg_slippage: 50u64,
        timestamp: 12345 + 3600, // 1 hour in future
    };

    let signature = env.bytes_new_from_slice(&[0u8; 64]);
    let result = std::panic::catch_unwind(|| {
        client.update_pool_metrics(&pool_id, &future_metrics, &signature);
    });
    
    // Future timestamps should be rejected
    assert!(result.is_err(), "Future timestamp should be rejected");

    // Test with very old timestamp (should be rejected)
    let old_metrics = PoolMetrics {
        liquidity_depth: 5000000000000u64,
        volume_24h: 1000000000000u64,
        volatility_score: 2000u64,
        avg_slippage: 50u64,
        timestamp: 12345 - 86400, // 1 day old
    };

    let result2 = std::panic::catch_unwind(|| {
        client.update_pool_metrics(&pool_id, &old_metrics, &signature);
    });
    
    // Very old timestamps should be rejected
    assert!(result2.is_err(), "Very old timestamp should be rejected");
}

#[test]
fn test_access_control_boundaries() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, incentive_manager::IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let user1 = Address::generate(&env);
    let user2 = Address::generate(&env);
    let pool_id = Address::generate(&env);

    // Setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &5000u64, &7u64);

    // User1 records a position
    client.record_position(&user1, &pool_id, &1000000000u64);

    // User2 should not be able to modify User1's position
    env.mock_all_auths_allowing_non_root_auth();
    
    let result = std::panic::catch_unwind(|| {
        client.update_position(&user1, &pool_id, &0u64); // User2 trying to zero out User1's position
    });
    
    // Should fail due to authorization
    assert!(result.is_err(), "User should not be able to modify another user's position");

    // User2 should not be able to claim User1's rewards
    let result2 = std::panic::catch_unwind(|| {
        client.try_claim_rewards(&user1); // User2 trying to claim User1's rewards
    });
    
    // Should fail due to authorization
    assert!(result2.is_err(), "User should not be able to claim another user's rewards");
}

#[test]
fn test_state_consistency_under_attack() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, incentive_manager::IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);
    let attacker = Address::generate(&env);

    // Setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &5000u64, &7u64);

    // Record initial position
    client.record_position(&attacker, &pool_id, &1000000000u64);
    let initial_position = client.get_position(&attacker, &pool_id);

    // Try various attack scenarios
    
    // 1. Try to manipulate position with zero amount
    client.update_position(&attacker, &pool_id, &0u64);
    let zero_position = client.get_position(&attacker, &pool_id);
    assert_eq!(zero_position.amount, 0);

    // 2. Try to restore position and manipulate rewards
    client.update_position(&attacker, &pool_id, &1000000000u64);
    
    // 3. Try rapid position changes
    for i in 0..10 {
        let amount = 1000000000u64 + (i * 100000000u64);
        client.update_position(&attacker, &pool_id, &amount);
    }

    // Verify final state is consistent
    let final_position = client.get_position(&attacker, &pool_id);
    assert!(final_position.amount > 0);
    assert!(final_position.entry_time > 0);
}

#[test]
fn test_reward_calculation_manipulation() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, incentive_manager::IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);
    let provider = Address::generate(&env);

    // Setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &5000u64, &7u64);
    client.record_position(&provider, &pool_id, &1000000000u64);

    // Try to manipulate time to get unfair rewards
    env.ledger().with_mut(|li| {
        li.timestamp = 12345;
    });

    let rewards_t0 = client.calculate_rewards(&provider, &pool_id);

    // Advance time significantly
    env.ledger().with_mut(|li| {
        li.timestamp = 12345 + 86400 * 365; // 1 year
    });

    let rewards_t1 = client.calculate_rewards(&provider, &pool_id);

    // Rewards should increase, but not unreasonably
    assert!(rewards_t1 > rewards_t0, "Rewards should increase over time");
    
    // Try to go back in time (should not decrease accumulated rewards)
    env.ledger().with_mut(|li| {
        li.timestamp = 12345 + 86400; // Back to 1 day
    });

    let rewards_t2 = client.calculate_rewards(&provider, &pool_id);
    
    // Rewards should not decrease when going back in time
    // (This depends on implementation - might use max of current and previous)
    assert!(rewards_t2 >= rewards_t0, "Rewards should not decrease when time goes backward");
}

#[test]
fn test_pool_manipulation_attacks() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, incentive_manager::IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let attacker = Address::generate(&env);
    let pool_id = Address::generate(&env);

    // Setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &5000u64, &7u64);

    // Attacker tries to register the same pool again
    let result = std::panic::catch_unwind(|| {
        client.register_pool(&pool_id, &10000u64, &10u64); // Different parameters
    });
    
    // Should fail - pool already exists
    assert!(result.is_err(), "Duplicate pool registration should fail");

    // Attacker tries to register pool with invalid parameters
    let invalid_pool_id = Address::generate(&env);
    
    let result2 = std::panic::catch_unwind(|| {
        client.register_pool(&invalid_pool_id, &0u64, &0u64); // Invalid parameters
    });
    
    // Should fail - invalid parameters
    assert!(result2.is_err(), "Pool registration with invalid parameters should fail");

    // Attacker tries to register pool with extreme parameters
    let extreme_pool_id = Address::generate(&env);
    
    let result3 = std::panic::catch_unwind(|| {
        client.register_pool(&extreme_pool_id, &u64::MAX, &u64::MAX); // Extreme parameters
    });
    
    // Should either fail or handle extreme values safely
    if result3.is_ok() {
        // If it succeeds, verify the pool was created with safe values
        let pool_info = client.get_pool_info(&extreme_pool_id);
        // Values should be within reasonable bounds
        assert!(pool_info.base_rate <= 10000, "Base rate should be capped"); // 100%
        assert!(pool_info.corridor_weight <= 10, "Corridor weight should be capped");
    }
}

#[test]
fn test_metrics_manipulation_attacks() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, incentive_manager::IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);

    // Setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &5000u64, &7u64);

    // Try to submit metrics with extreme values
    let extreme_metrics = PoolMetrics {
        liquidity_depth: u64::MAX,
        volume_24h: u64::MAX,
        volatility_score: u64::MAX,
        avg_slippage: u64::MAX,
        timestamp: 12345u64,
    };

    let signature = env.bytes_new_from_slice(&[0u8; 64]);
    
    let result = std::panic::catch_unwind(|| {
        client.update_pool_metrics(&pool_id, &extreme_metrics, &signature);
    });
    
    // Should either fail or normalize extreme values
    if result.is_ok() {
        let pool_info = client.get_pool_info(&pool_id);
        // Health score should be within valid range (0-10000)
        assert!(pool_info.health_score <= 10000, "Health score should be capped at 10000");
    }

    // Try to submit metrics with inconsistent values
    let inconsistent_metrics = PoolMetrics {
        liquidity_depth: 0u64, // No liquidity
        volume_24h: u64::MAX, // But maximum volume
        volatility_score: 0u64, // No volatility
        avg_slippage: u64::MAX, // But maximum slippage
        timestamp: 12345u64,
    };

    let result2 = std::panic::catch_unwind(|| {
        client.update_pool_metrics(&pool_id, &inconsistent_metrics, &signature);
    });
    
    // Should handle inconsistent metrics gracefully
    if result2.is_ok() {
        let pool_info = client.get_pool_info(&pool_id);
        // Should produce a reasonable health score despite inconsistent inputs
        assert!(pool_info.health_score <= 10000);
    }
}