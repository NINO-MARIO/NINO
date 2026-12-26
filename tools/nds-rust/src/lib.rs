#![forbid(unsafe_code)]

// The previous MIT emulator sources remain in this directory for provenance, but the
// active NINO runtime is the pinned dsemu-core implementation.
pub use dsemu_core::Nds;

#[cfg(target_arch = "wasm32")]
mod wasm;

#[cfg(test)]
mod tests {
    use dsemu_core::Nds;

    #[test]
    fn repository_cartridge_runs_frames_renders_both_screens_and_emits_audio() {
        let rom = include_bytes!("../../test/fixtures/nino-test.nds");
        let mut nds = Nds::new();
        nds.load_rom(rom, None).expect("load repository homebrew test cartridge");

        for _ in 0..3 {
            assert_eq!(nds.run_frame(), 263, "one DS frame must advance 263 scanlines");
        }

        assert_eq!(nds.framebuffer_top().len(), 256 * 192);
        assert_eq!(nds.framebuffer_bottom().len(), 256 * 192);
        let lit = nds.framebuffer_top().iter().chain(nds.framebuffer_bottom()).filter(|px| **px & 0x00FF_FFFF != 0).count();
        assert!(lit > 0, "the test cartridge must render visible pixels");

        let audio = nds.audio_samples();
        assert!((1500..=1700).contains(&audio.len()), "expected one frame of 48 kHz stereo audio samples, got {}", audio.len());

        let state = nds.save_state();
        assert!(!state.is_empty(), "savestate must contain a serialized console");
        nds.run_frame();
        nds.load_state(&state).expect("restore complete console state");
    }
}
