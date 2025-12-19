#![cfg(test)]

use super::*;

#[test]
fn test_pool_info_creation() {
    let pool_info = PoolInfo {
        base_rate: 500,
        corridor_weight: 8,
        total_liquidity: 1000000,
        health_score: 7500,
        last_update: 1234567890,
        active: true,
    };
    
    assert_eq!(pool_info.base_rate, 500);
    assert_eq!(pool_info.corridor_weight, 8);
    assert_eq!(pool_info.active, true);
}

#[test]
fn test_provider_position_creation() {
    let position = ProviderPosition {
        amount: 1000000,
        entry_time: 1234567890,
        last_claim: 1234567890,
        accumulated_rewards: 0,
        time_weighted_score: 0,
    };
    
    assert_eq!(position.amount, 1000000);
    assert_eq!(position.accumulated_rewards, 0);
}

#[test]
fn test_pool_metrics_creation() {
    let metrics = PoolMetrics {
        liquidity_depth: 5000000,
        volume_24h: 1000000,
        volatility_score: 2500,
        avg_slippage: 100,
        timestamp: 1234567890,
    };
    
    assert_eq!(metrics.liquidity_depth, 5000000);
    assert_eq!(metrics.volatility_score, 2500);
}

#[test]
fn test_error_types() {
    let error = Error::PoolNotFound;
    assert_eq!(error as u32, 10);
    
    let error = Error::InvalidAmount;
    assert_eq!(error as u32, 22);
}

#[test]
fn test_basic_functionality() {
    // Just a basic test to verify compilation
    assert_eq!(2 + 2, 4);
}