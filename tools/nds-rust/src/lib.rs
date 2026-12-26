#![forbid(unsafe_code)]

// The previous MIT emulator sources remain in this directory for provenance, but the
// active NINO runtime is the pinned dsemu-core implementation.
pub use dsemu_core::Nds;

#[cfg(target_arch = "wasm32")]
mod wasm;

#[cfg(test)]
mod tests {
    use dsemu_core::{
        Nds,
        scheduler::Scheduler,
        spu::{Spu, SpuBus},
    };

    fn make_bootable_test_nds() -> Vec<u8> {
        let mut rom = vec![0u8; 0x10000];
        rom[0x00..0x0C].copy_from_slice(b"DSEMU TEST  ");
        rom[0x0C..0x10].copy_from_slice(b"####");
        rom[0x20..0x24].copy_from_slice(&0x8000u32.to_le_bytes());
        rom[0x24..0x28].copy_from_slice(&0x0200_0000u32.to_le_bytes());
        rom[0x28..0x2C].copy_from_slice(&0x0200_0000u32.to_le_bytes());
        rom[0x2C..0x30].copy_from_slice(&0x1000u32.to_le_bytes());
        rom[0x30..0x34].copy_from_slice(&0x6000u32.to_le_bytes());
        rom[0x34..0x38].copy_from_slice(&0x0238_0000u32.to_le_bytes());
        rom[0x38..0x3C].copy_from_slice(&0x0238_0000u32.to_le_bytes());
        rom[0x3C..0x40].copy_from_slice(&0x0800u32.to_le_bytes());

        let arm9: [u32; 7] = [
            0xE3A0_0404, 0xE3A0_1801, 0xE580_1000, 0xE3A0_2405,
            0xE3A0_3E3E, 0xE1C2_30B0, 0xEAFF_FFFE,
        ];
        for (i, word) in arm9.iter().enumerate() {
            rom[0x8000 + i * 4..0x8000 + i * 4 + 4].copy_from_slice(&word.to_le_bytes());
        }

        let arm7: [u32; 5] = [0xE3A0_0404, 0xE3A0_1C05, 0xE280_0F60, 0xE1C0_10B0, 0xEAFF_FFFE];
        for (i, word) in arm7.iter().enumerate() {
            rom[0x6000 + i * 4..0x6000 + i * 4 + 4].copy_from_slice(&word.to_le_bytes());
        }
        rom
    }

    #[test]
    fn synthetic_cartridge_runs_both_cpus_renders_both_screens_and_produces_audio() {
        let rom = make_bootable_test_nds();
        let mut nds = Nds::new();
        nds.load_rom(&rom, None).expect("load synthetic NDS cartridge");
        assert_eq!(nds.run_frame(), 263);
        assert_eq!(nds.run_frame(), 263);
        assert_eq!(nds.bus.ipc.sync9 & 0xF, 5, "ARM7 must signal ARM9 through IPCSYNC");

        let top = nds.framebuffer_top();
        let pixel = top[100 * 256 + 100];
        assert_eq!(pixel & 0xFF, 0);
        assert_eq!((pixel >> 8) & 0xFF, 0xFB);
        assert_eq!((pixel >> 16) & 0xFF, 0);
        assert_eq!(pixel >> 24, 0xFF);
        assert_eq!(nds.framebuffer_bottom().len(), 256 * 192);

        let audio = nds.audio_samples();
        assert!((1500..=1700).contains(&audio.len()), "expected 48 kHz stereo samples, got {}", audio.len());

        let state = nds.save_state();
        assert!(!state.is_empty(), "savestate must contain a serialized console");
        nds.run_frame();
        nds.load_state(&state).expect("restore complete console state");
    }

    #[test]
    fn spu_psg_channel_generates_nonzero_48khz_audio() {
        let mut spu = Spu::new();
        let mut sched = Scheduler::new();
        spu.reset(&mut sched, 0);
        spu.set_power_cnt(1);
        spu.set_bias(0x200);
        spu.write16(0x0400_0500, 0x807F);

        spu.write16(0x0400_0488, 0xFE00);
        spu.write32(0x0400_0480, (1 << 31) | (3 << 29) | (3 << 24) | (64 << 16) | 127);

        struct DummySpuBus;
        impl SpuBus for DummySpuBus {
            fn read32(&self, _addr: u32) -> u32 { 0 }
            fn write32(&mut self, _addr: u32, _val: u32) {}
        }
        let mut bus = DummySpuBus;
        for _ in 0..546 {
            spu.mix(512, &mut bus, &mut sched, 0);
        }
        assert!(spu.output_samples.len() > 1500);
        assert!(spu.output_samples.iter().any(|&sample| sample > 1000));
        assert!(spu.output_samples.iter().any(|&sample| sample < -1000));
    }
}
