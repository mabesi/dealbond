#![no_std]
use soroban_sdk::{contract, contractimpl, Env, String};

// START KIT: contrato vazio. O cofrinho de crowdfunding é construído ao vivo na aula.
#[contract]
pub struct Crowdfunding;

#[contractimpl]
impl Crowdfunding {
    pub fn version(env: Env) -> String {
        String::from_str(&env, "0.1.0")
    }
}

#[cfg(test)]
mod test;
