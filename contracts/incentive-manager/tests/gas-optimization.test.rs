use soroban_sdk::{
    testutils::{Address as _, AuthorizedFunction, AuthorizedInvocation, Ledger, LedgerInfo},
    Address, Env, IntoVal, Symbol, Vec,
};

use incentive_manager::{
    IncentiveManagerClient, PoolInfo, PoolMetrics, ProviderPosition,
};

#[test]
fn test_gas_optimization_pool_registration() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, incentive_manager::IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);

    // Initialize contract
    client.initialize(&admin);

    // Measure gas for pool registration
    let ledger_info = LedgerInfo {
        timestamp: 12345,
        protocol_version: 1,
        sequence_number: 10,
        network_id: Default::default(),
        base_reserve: 10,
        min_temp_entry_ttl: 10,
        min_persistent_entry_ttl: 10,
        max_entry_ttl: 3110400,
    };
    env.ledger().set(ledger_info);

    // Test basic pool registration gas usage
    let start_instructions = env.budget().cpu_instruction_cost();
    
    client.register_pool(&pool_id, &5000u64, &7u64); // 50% base rate, weight 7
    
    let end_instructions = env.budget().cpu_instruction_cost();
    let gas_used = end_instructions - start_instructions;
    
    // Pool registration should be efficient (under 100k instructions)
    assert!(gas_used < 100_000, "Pool registration used {} instructions, expected < 100k", gas_used);
    
    println!("Pool registration gas usage: {} instructions", gas_used);
}

#[test]
fn test_gas_optimization_position_recording() {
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

    // Measure gas for position recording
    let start_instructions = env.budget().cpu_instruction_cost();
    
    client.record_position(&provider, &pool_id, &1000000000u64); // 100 tokens
    
    let end_instructions = env.budget().cpu_instruction_cost();
    let gas_used = end_instructions - start_instructions;
    
    // Position recording should be efficient
    assert!(gas_used < 80_000, "Position recording used {} instructions, expected < 80k", gas_used);
    
    println!("Position recording gas usage: {} instructions", gas_used);
}

#[test]
fn test_gas_optimization_reward_calculation() {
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
        li.timestamp = 12345 + 86400; // +1 day
    });

    // Measure gas for reward calculation
    let start_instructions = env.budget().cpu_instruction_cost();
    
    let rewards = client.calculate_rewards(&provider, &pool_id);
    
    let end_instructions = env.budget().cpu_instruction_cost();
    let gas_used = end_instructions - start_instructions;
    
    // Reward calculation should be efficient
    assert!(gas_used < 120_000, "Reward calculation used {} instructions, expected < 120k", gas_used);
    assert!(rewards > 0, "Should have accumulated some rewards");
    
    println!("Reward calculation gas usage: {} instructions", gas_used);
    println!("Calculated rewards: {}", rewards);
}

#[test]
fn test_gas_optimization_metrics_update() {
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

    // Create a mock signature (64 bytes)
    let signature = env.bytes_new_from_slice(&[0u8; 64]);

    // Measure gas for metrics update
    let start_instructions = env.budget().cpu_instruction_cost();
    
    client.update_pool_metrics(&pool_id, &metrics, &signature);
    
    let end_instructions = env.budget().cpu_instruction_cost();
    let gas_used = end_instructions - start_instructions;
    
    // Metrics update should be efficient
    assert!(gas_used < 150_000, "Metrics update used {} instructions, expected < 150k", gas_used);
    
    println!("Metrics update gas usage: {} instructions", gas_used);
}

#[test]
fn test_gas_optimization_batch_operations() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, incentive_manager::IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);

    // Setup
    client.initialize(&admin);
    client.register_pool(&pool_id, &5000u64, &7u64);

    // Create multiple providers
    let providers: Vec<Address> = (0..10).map(|_| Address::generate(&env)).collect();
    
    // Record positions for all providers
    for provider in &providers {
        client.record_position(provider, &pool_id, &1000000000u64);
    }

    // Advance time
    env.ledger().with_mut(|li| {
        li.timestamp = 12345 + 86400;
    });

    // Measure gas for batch reward distribution
    let start_instructions = env.budget().cpu_instruction_cost();
    
    client.distribute_batch_rewards(&providers.into());
    
    let end_instructions = env.budget().cpu_instruction_cost();
    let gas_used = end_instructions - start_instructions;
    
    // Batch operations should be more efficient than individual operations
    let gas_per_provider = gas_used / 10;
    assert!(gas_per_provider < 50_000, "Batch distribution used {} instructions per provider, expected < 50k", gas_per_provider);
    
    println!("Batch reward distribution gas usage: {} instructions total, {} per provider", gas_used, gas_per_provider);
}

#[test]
fn test_gas_optimization_storage_efficiency() {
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

    // Test storage read efficiency
    let start_instructions = env.budget().cpu_instruction_cost();
    
    let pool_info = client.get_pool_info(&pool_id);
    
    let end_instructions = env.budget().cpu_instruction_cost();
    let read_gas = end_instructions - start_instructions;
    
    assert!(read_gas < 20_000, "Pool info read used {} instructions, expected < 20k", read_gas);
    
    // Test storage write efficiency
    let start_instructions = env.budget().cpu_instruction_cost();
    
    client.record_position(&provider, &pool_id, &1000000000u64);
    
    let end_instructions = env.budget().cpu_instruction_cost();
    let write_gas = end_instructions - start_instructions;
    
    assert!(write_gas < 80_000, "Position write used {} instructions, expected < 80k", write_gas);
    
    println!("Storage read gas: {} instructions", read_gas);
    println!("Storage write gas: {} instructions", write_gas);
}

#[test]
fn test_gas_optimization_complex_calculations() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, incentive_manager::IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);

    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);
    let provider = Address::generate(&env);

    // Setup with complex scenario
    client.initialize(&admin);
    client.register_pool(&pool_id, &5000u64, &7u64);
    client.record_position(&provider, &pool_id, &1000000000u64);

    // Update metrics to trigger complex calculations
    let metrics = PoolMetrics {
        liquidity_depth: 5000000000000u64,
        volume_24h: 1000000000000u64,
        volatility_score: 2000u64,
        avg_slippage: 50u64,
        timestamp: 12345u64,
    };
    let signature = env.bytes_new_from_slice(&[0u8; 64]);
    client.update_pool_metrics(&pool_id, &metrics, &signature);

    // Advance time for time-weighted calculations
    env.ledger().with_mut(|li| {
        li.timestamp = 12345 + 86400 * 30; // 30 days
    });

    // Measure gas for complex reward calculation with all bonuses
    let start_instructions = env.budget().cpu_instruction_cost();
    
    let rewards = client.calculate_rewards(&provider, &pool_id);
    
    let end_instructions = env.budget().cpu_instruction_cost();
    let gas_used = end_instructions - start_instructions;
    
    // Complex calculations should still be reasonable
    assert!(gas_used < 200_000, "Complex reward calculation used {} instructions, expected < 200k", gas_used);
    assert!(rewards > 0, "Should have calculated rewards");
    
    println!("Complex calculation gas usage: {} instructions", gas_used);
    println!("Rewards with bonuses: {}", rewards);
}

#[test]
fn test_gas_optimization_memory_usage() {
    let env = Env::default();
    env.mock_all_auths();

    let contract_id = env.register_contract(None, incentive_manager::IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);

    let admin = Address::generate(&env);

    // Initialize contract
    client.initialize(&admin);

    // Test memory efficiency with multiple pools and providers
    let start_memory = env.budget().memory_bytes_cost();
    
    // Create multiple pools
    for i in 0..5 {
        let pool_id = Address::generate(&env);
        client.register_pool(&pool_id, &(5000 + i * 100), &(5 + i));
        
        // Add providers to each pool
        for j in 0..3 {
            let provider = Address::generate(&env);
            client.record_position(&provider, &pool_id, &(1000000000 + j * 100000000));
        }
    }
    
    let end_memory = env.budget().memory_bytes_cost();
    let memory_used = end_memory - start_memory;
    
    // Memory usage should be reasonable for the amount of data stored
    assert!(memory_used < 50_000, "Memory usage {} bytes, expected < 50k", memory_used);
    
    println!("Memory usage for 5 pools with 3 providers each: {} bytes", memory_used);
}

#[test]
fn test_gas_optimization_edge_cases() {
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

    // Test gas usage with zero amounts
    let start_instructions = env.budget().cpu_instruction_cost();
    client.record_position(&provider, &pool_id, &0u64);
    let end_instructions = env.budget().cpu_instruction_cost();
    let zero_amount_gas = end_instructions - start_instructions;
    
    // Test gas usage with maximum amounts
    let start_instructions = env.budget().cpu_instruction_cost();
    client.record_position(&provider, &pool_id, &u64::MAX);
    let end_instructions = env.budget().cpu_instruction_cost();
    let max_amount_gas = end_instructions - start_instructions;
    
    // Edge cases should not significantly increase gas usage
    assert!(zero_amount_gas < 100_000, "Zero amount operation used {} instructions", zero_amount_gas);
    assert!(max_amount_gas < 100_000, "Max amount operation used {} instructions", max_amount_gas);
    
    println!("Zero amount gas: {} instructions", zero_amount_gas);
    println!("Max amount gas: {} instructions", max_amount_gas);
}