#![cfg(test)]
use super::*;
use soroban_sdk::Env;

#[test]
fn version_works() {
    let env = Env::default();
    let id = env.register(Crowdfunding, ());
    let client = CrowdfundingClient::new(&env, &id);
    assert_eq!(client.version(), String::from_str(&env, "0.1.0"));
}
