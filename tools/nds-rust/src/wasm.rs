use dsemu_core::Nds;
use wasm_bindgen::prelude::*;

const VERSION: &str = "nino-dsemu-0.1.2";
const SCREEN_BYTES: usize = 256 * 192 * 4 * 2;

fn unix_now() -> u64 {
    (js_sys::Date::now().max(0.0) / 1000.0) as u64
}

fn reply(ok: bool, msg: &str, title: &str, code: &str, size: usize) -> JsValue {
    let object = js_sys::Object::new();
    let _ = js_sys::Reflect::set(&object, &"ok".into(), &JsValue::from_bool(ok));
    let _ = js_sys::Reflect::set(&object, &"msg".into(), &JsValue::from_str(msg));
    let _ = js_sys::Reflect::set(&object, &"title".into(), &JsValue::from_str(title));
    let _ = js_sys::Reflect::set(&object, &"code".into(), &JsValue::from_str(code));
    let _ = js_sys::Reflect::set(&object, &"size".into(), &JsValue::from_f64(size as f64));
    object.into()
}

#[wasm_bindgen]
pub struct NdsCore {
    nds: Nds,
    rom: Vec<u8>,
    frames: u64,
}

#[wasm_bindgen]
impl NdsCore {
    #[wasm_bindgen(constructor)]
    pub fn new() -> NdsCore {
        let mut nds = Nds::new();
        nds.set_rtc_unix_time(unix_now());
        NdsCore { nds, rom: Vec::new(), frames: 0 }
    }

    #[wasm_bindgen(getter)]
    pub fn version(&self) -> String {
        VERSION.to_string()
    }

    #[wasm_bindgen(js_name = loadBios)]
    pub fn load_bios(&mut self, _name: String, _bytes: Vec<u8>) -> JsValue {
        reply(true, "ใช้ FreeBIOS ที่สร้างจาก Rust ภายในแกน ไม่ต้องใช้ BIOS ภายนอก", "", "", 0)
    }

    #[wasm_bindgen(js_name = loadRom)]
    pub fn load_rom(&mut self, data: Vec<u8>) -> JsValue {
        if data.len() < 0x200 {
            return reply(false, "ตลับ NDS สั้นเกินไปหรือส่วนหัวไม่ครบ", "", "", data.len());
        }

        let mut next = Nds::new();
        next.set_rtc_unix_time(unix_now());
        if let Err(error) = next.load_rom(&data, None) {
            return reply(false, &format!("โหลดตลับไม่สำเร็จ: {error}"), "", "", data.len());
        }

        let title = next.game_title().unwrap_or_default();
        let code = next.game_code().unwrap_or_default();
        self.nds = next;
        self.rom = data;
        self.frames = 0;
        reply(true, "โหลดตลับเข้าสู่ dsemu-core แล้ว", &title, &code, self.rom.len())
    }

    #[wasm_bindgen(js_name = setKeys)]
    pub fn set_keys(&mut self, mask: u32) {
        // NINO's controls are active-high; the DS KEYINPUT register is active-low.
        self.nds.set_keys((!(mask as u16) & 0x0fff) as u32);
    }

    #[wasm_bindgen(js_name = setTouch)]
    pub fn set_touch(&mut self, x: u32, y: u32, down: bool) {
        if down {
            self.nds.touch_screen(x.min(255) as u16, y.min(191) as u16);
        } else {
            self.nds.release_screen();
        }
    }

    #[wasm_bindgen(js_name = runFrame)]
    pub fn run_frame(&mut self) -> u64 {
        if self.rom.is_empty() {
            return self.frames;
        }
        self.nds.run_frame();
        self.frames = self.frames.saturating_add(1);
        self.frames
    }

    pub fn framebuffer(&self) -> Vec<u8> {
        let mut out = Vec::with_capacity(SCREEN_BYTES);
        for pixel in self.nds.framebuffer_top().iter().chain(self.nds.framebuffer_bottom()) {
            out.extend_from_slice(&pixel.to_le_bytes());
        }
        out
    }

    #[wasm_bindgen(js_name = audioBuffer)]
    pub fn audio_buffer(&self) -> Vec<i16> {
        self.nds.audio_samples().to_vec()
    }

    pub fn status(&self) -> String {
        if self.rom.is_empty() {
            "ยังไม่ได้โหลดตลับ".into()
        } else {
            format!("running · frame {}", self.frames)
        }
    }

    #[wasm_bindgen(js_name = reset)]
    pub fn reset(&mut self) {
        if self.rom.is_empty() {
            self.nds.reset();
            self.frames = 0;
            return;
        }
        let rom = self.rom.clone();
        let save = self.nds.save_data().map(ToOwned::to_owned);
        let mut next = Nds::new();
        next.set_rtc_unix_time(unix_now());
        if next.load_rom(&rom, None).is_ok() {
            if let Some(data) = save.as_deref() {
                next.load_save_data(data);
            }
            self.nds = next;
            self.frames = 0;
        }
    }

    #[wasm_bindgen(js_name = skipBios)]
    pub fn skip_bios(&mut self, _skip: bool) {
        // dsemu-core performs the supported HLE direct boot path.
    }

    #[wasm_bindgen(js_name = saveData)]
    pub fn save_data(&self) -> Vec<u8> {
        self.nds.save_data().unwrap_or(&[]).to_vec()
    }

    #[wasm_bindgen(js_name = loadSaveData)]
    pub fn load_save_data(&mut self, data: Vec<u8>) -> bool {
        if self.rom.is_empty() {
            return false;
        }
        self.nds.load_save_data(&data);
        true
    }

    #[wasm_bindgen(js_name = saveState)]
    pub fn save_state(&mut self) -> Vec<u8> {
        self.nds.save_state()
    }

    #[wasm_bindgen(js_name = loadState)]
    pub fn load_state(&mut self, data: Vec<u8>) -> bool {
        if self.rom.is_empty() {
            return false;
        }
        // Upstream documents that a mid-stream state error can partially mutate the machine.
        // Keep the user's running game intact if an imported/corrupt savestate is rejected.
        let rollback = self.nds.save_state();
        if self.nds.load_state(&data).is_ok() {
            true
        } else {
            let _ = self.nds.load_state(&rollback);
            false
        }
    }
}
