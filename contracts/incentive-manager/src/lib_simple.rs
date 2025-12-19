#![no_std]
use soroban_sdk::{contract, contractimpl, contracttype, contracterror, Env, Address};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum Error {
    Unauthorized = 1,
}

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PoolInfo {
    pub base_rate: u64,
    pub active: bool,
}

#[contract]
pub struct IncentiveManager;

#[contractimpl]
impl IncentiveManager {
    pub fn initialize(env: Env, admin: Address) {
        // Simple initialization
    }
}