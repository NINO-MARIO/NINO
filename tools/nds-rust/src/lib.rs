//! NINO's Rust-only Nintendo DS emulation core.
pub mod bus;
pub mod cpu;
pub mod gpu3d;
pub mod key1;
pub mod ppu;
pub mod render3d;
pub mod state;

#[cfg(target_arch = "wasm32")]
mod wasm;
