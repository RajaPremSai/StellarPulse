#[cfg(test)]
mod tests {
    use super::*;
    use soroban_sdk::{testutils::Address as _, Address, Env};

    #[test]
    fn test_simple_compilation() {
        let env = Env::default();
        let contract_id = env.register_contract(None, IncentiveManager);
        let admin = Address::generate(&env);
        
        // This should compile if the basic structure is correct
        assert!(true);
    }
}