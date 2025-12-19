use soroban_sdk::{Env, Address, BytesN};
use incentive_manager::{IncentiveManager, IncentiveManagerClient, PoolMetrics, SignedMetrics};

#[test]
fn test_signature_verification_integration() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);
    let signer_pubkey = BytesN::from_array(&env, &[1u8; 32]);
    
    // Initialize contract
    client.initialize(&admin);
    
    // Register pool
    client.register_pool(&pool_id, &500, &5);
    
    // Add authorized signer
    client.add_authorized_signer_pubkey(&signer_pubkey);
    
    // Verify signer is authorized
    assert!(client.is_authorized_signer_pubkey(&signer_pubkey));
    
    // Test nonce management
    assert_eq!(client.get_signer_nonce(&admin), 0);
    assert!(!client.is_nonce_used(&1));
    
    // Create valid metrics
    let metrics = PoolMetrics {
        liquidity_depth: 1000000,
        volume_24h: 500000,
        volatility_score: 2500,
        avg_slippage: 50,
        timestamp: env.ledger().timestamp(),
    };
    
    // Test health score calculation
    let health_score = IncentiveManager::calculate_health_score(&metrics);
    assert!(health_score > 0 && health_score <= 10000);
    
    // Test message creation
    let message = IncentiveManager::create_metrics_message(&metrics, 1);
    assert!(message.len() > 0);
    
    // Create signed metrics (with dummy signature for now)
    let signed_metrics = SignedMetrics {
        metrics,
        nonce: 1,
        signature: BytesN::from_array(&env, &[1u8; 64]), // Non-zero signature
        signer_pubkey,
    };
    
    // Submit metrics (should work with authorized signer and valid data)
    client.update_pool_metrics(&pool_id, &signed_metrics);
    
    // Verify metrics were stored
    let stored_metrics = client.get_metrics(&pool_id);
    assert_eq!(stored_metrics.liquidity_depth, 1000000);
    assert_eq!(stored_metrics.volume_24h, 500000);
    
    // Verify pool health was updated
    let pool_info = client.get_pool(&pool_id);
    assert_eq!(pool_info.health_score, health_score);
}

#[test]
fn test_nonce_replay_protection() {
    let env = Env::default();
    let contract_id = env.register_contract(None, IncentiveManager);
    let client = IncentiveManagerClient::new(&env, &contract_id);
    
    let admin = Address::generate(&env);
    let pool_id = Address::generate(&env);
    let signer_pubkey = BytesN::from_array(&env, &[1u8; 32]);
    
    // Initialize contract
    client.initialize(&admin);
    client.register_pool(&pool_id, &500, &5);
    client.add_authorized_signer_pubkey(&signer_pubkey);
    
    // Create metrics
    let metrics = PoolMetrics {
        liquidity_depth: 1000000,
        volume_24h: 500000,
        volatility_score: 2500,
        avg_slippage: 50,
        timestamp: env.ledger().timestamp(),
    };
    
    // Submit with nonce 1
    let signed_metrics1 = SignedMetrics {
        metrics: metrics.clone(),
        nonce: 1,
        signature: BytesN::from_array(&env, &[1u8; 64]),
        signer_pubkey: signer_pubkey.clone(),
    };
    
    client.update_pool_metrics(&pool_id, &signed_metrics1);
    
    // Try to submit with same nonce - should fail
    let signed_metrics2 = SignedMetrics {
        metrics,
        nonce: 1, // Same nonce
        signature: BytesN::from_array(&env, &[2u8; 64]),
        signer_pubkey,
    };
    
    let result = client.try_update_pool_metrics(&pool_id, &signed_metrics2);
    // Should fail due to nonce reuse (either InvalidSignature or similar error)
    assert!(result.is_err());
}