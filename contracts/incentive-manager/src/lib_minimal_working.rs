#![no_std]
use soroban_sdk::{contract, contractimpl, Env, Address};

#[contract]
pub struct IncentiveManager;

#[contractimpl]
impl IncentiveManager {
    pub fn hello(env: Env) -> u32 {
        42
    }
}