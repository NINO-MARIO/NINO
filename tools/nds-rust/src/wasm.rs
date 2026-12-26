use crate::bus::{self, Bus, Machine, View, IRQ_VBLANK};
use crate::cpu::Cpu;
use crate::ppu::{Ppu, HEIGHT, WIDTH};
use std::cell::RefCell;
use std::rc::Rc;
use wasm_bindgen::prelude::*;

const LINES: u32 = 263;
const INSTR9: u32 = 2000;
const INSTR7: u32 = 500;
const VERSION: &str = "nino-rust-0.1.0";

fn read_u32(data: &[u8], offset: usize) -> Result<u32, String> {
    let bytes = data.get(offset..offset + 4).ok_or_else(|| format!("ROM header truncated at {offset:#x}"))?;
    Ok(u32::from_le_bytes(bytes.try_into().map_err(|_| "invalid ROM header".to_string())?))
}
fn ascii(data: &[u8]) -> String {
    data.iter().take_while(|b| **b != 0).filter(|b| **b >= 0x20 && **b < 0x7f).map(|b| *b as char).collect()
}
fn reply(ok: bool, msg: &str, title: &str, code: &str, size: usize) -> JsValue {
    let o = js_sys::Object::new();
    let _ = js_sys::Reflect::set(&o, &"ok".into(), &ok.into());
    let _ = js_sys::Reflect::set(&o, &"msg".into(), &msg.into());
    let _ = js_sys::Reflect::set(&o, &"title".into(), &title.into());
    let _ = js_sys::Reflect::set(&o, &"code".into(), &code.into());
    let _ = js_sys::Reflect::set(&o, &"size".into(), &size.into());
    o.into()
}

#[wasm_bindgen]
pub struct NdsCore {
    machine: Rc<RefCell<Machine>>,
    cpu9: Cpu<View>,
    cpu7: Cpu<View>,
    ppu: Ppu,
    rom: Vec<u8>,
    key_mask: u16,
    touch_x: u32,
    touch_y: u32,
    touch_down: bool,
    framebuffer: Vec<u8>,
    frames: u64,
}

#[wasm_bindgen]
impl NdsCore {
    #[wasm_bindgen(constructor)]
    pub fn new() -> NdsCore {
        let machine = Rc::new(RefCell::new(Machine::new()));
        let cpu9 = Cpu::new(View { m: machine.clone(), cpu: 0, in_dma: false }, true, 0, 0x0300_2F7C, 0x0300_3F80, 0x0300_3FC0);
        let cpu7 = Cpu::new(View { m: machine.clone(), cpu: 1, in_dma: false }, false, 0, 0x0380_FD80, 0x0380_FF80, 0x0380_FFC0);
        NdsCore { machine, cpu9, cpu7, ppu: Ppu::new(), rom: Vec::new(), key_mask: 0, touch_x: 0, touch_y: 0, touch_down: false, framebuffer: vec![0; WIDTH * HEIGHT * 2 * 4], frames: 0 }
    }

    #[wasm_bindgen(getter)]
    pub fn version(&self) -> String { VERSION.to_string() }

    #[wasm_bindgen(js_name = loadBios)]
    pub fn load_bios(&mut self, _name: String, _bytes: Vec<u8>) -> JsValue {
        reply(true, "Rust HLE BIOS: ไม่จำเป็นต้องใช้ไฟล์ BIOS ภายนอก", "", "", 0)
    }

    #[wasm_bindgen(js_name = loadRom)]
    pub fn load_rom(&mut self, mut data: Vec<u8>) -> JsValue {
        if data.len() < 0x160 { return reply(false, "ตลับ NDS สั้นเกินไปหรือส่วนหัวไม่ครบ", "", "", data.len()); }
        let title = ascii(&data[0..12]);
        let code = ascii(&data[12..16]);
        if data.len() > 0x4800 {
            if let Ok(gamecode) = read_u32(&data, 0x0c) { let _ = crate::key1::decrypt_secure_area(gamecode, &mut data[0x4000..0x4800]); }
        }
        let f = match (|| -> Result<[u32; 8], String> { Ok([read_u32(&data,0x20)?,read_u32(&data,0x24)?,read_u32(&data,0x28)?,read_u32(&data,0x2c)?,read_u32(&data,0x30)?,read_u32(&data,0x34)?,read_u32(&data,0x38)?,read_u32(&data,0x3c)?]) })() {
            Ok(v) => v, Err(e) => return reply(false, &e, &title, &code, data.len())
        };
        let (o9,e9,a9,n9,o7,e7,a7,n7)=(f[0] as usize,f[1],f[2],f[3] as usize,f[4] as usize,f[5],f[6],f[7] as usize);
        if o9.checked_add(n9).map_or(true, |end| end>data.len()) || o7.checked_add(n7).map_or(true, |end| end>data.len()) {
            return reply(false,"ตำแหน่งข้อมูล ARM9/ARM7 อยู่นอกขอบเขตตลับ",&title,&code,data.len());
        }
        let machine=Rc::new(RefCell::new(Machine::new()));
        machine.borrow_mut().rom=data.clone();
        let mut cpu9=Cpu::new(View{m:machine.clone(),cpu:0,in_dma:false},true,e9,0x0300_2F7C,0x0300_3F80,0x0300_3FC0);
        let mut cpu7=Cpu::new(View{m:machine.clone(),cpu:1,in_dma:false},false,e7,0x0380_FD80,0x0380_FF80,0x0380_FFC0);
        for i in 0..n9 { cpu9.bus.write8(a9+i as u32,data[o9+i]); }
        for i in 0..n7 { cpu7.bus.write8(a7+i as u32,data[o7+i]); }
        for i in 0..0x170.min(data.len()) { cpu9.bus.write8(0x027F_FE00+i as u32,data[i]); }
        cpu9.bus.write32(0x027F_F800,0x0000_1FC2); cpu9.bus.write32(0x027F_F804,0x0000_1FC2);
        cpu9.bus.write32(0x027F_FC00,0x0000_1FC2); cpu9.bus.write32(0x027F_FC04,0x0000_1FC2);
        cpu9.bus.write16(0x027F_F850,0x5835); cpu9.bus.write16(0x027F_FC10,0x5835); cpu9.bus.write32(0x027F_FC40,1);
        let settings=bus::user_settings_block();
        for (i,b) in settings.iter().enumerate(){cpu9.bus.write8(0x027F_FC80+i as u32,*b);}
        self.machine=machine; self.cpu9=cpu9; self.cpu7=cpu7; self.ppu=Ppu::new(); self.rom=data;
        self.frames=0; self.key_mask=0; self.touch_down=false;
        reply(true,"โหลดตลับเข้าสู่แกน Rust แล้ว",&title,&code,self.rom.len())
    }

    #[wasm_bindgen(js_name = setKeys)]
    pub fn set_keys(&mut self, mask: u32) { self.key_mask=(mask as u16)&0x0fff; }

    #[wasm_bindgen(js_name = setTouch)]
    pub fn set_touch(&mut self, x: u32, y: u32, down: bool) { self.touch_x=x.min(255); self.touch_y=y.min(191); self.touch_down=down; }

    #[wasm_bindgen(js_name = runFrame)]
    pub fn run_frame(&mut self) -> u64 {
        if self.rom.is_empty() { return self.frames; }
        {
            let mut m=self.machine.borrow_mut();
            m.keyinput=(!self.key_mask)&0x03ff;
            let x_released=if self.key_mask&(1<<10)!=0 {0} else {1};
            let y_released=if self.key_mask&(1<<11)!=0 {0} else {2};
            m.extkeyin=0x7c|x_released|y_released;
            m.touch_x=self.touch_x; m.touch_y=self.touch_y; m.touch_down=self.touch_down;
            if self.touch_down {m.extkeyin &= !0x40;} else {m.extkeyin |= 0x40;}
        }
        for line in 0..LINES {
            {
                let mut m=self.machine.borrow_mut(); m.now+=1; m.vcount=line as u16;
                for cpu in 0..2 {
                    let in_vblank=(192..262).contains(&line); let stat=&mut m.dispstat[cpu];
                    *stat=(*stat&!1)|in_vblank as u16;
                    let target=(*stat>>8)|((*stat&0x80)<<1); let matched=line as u16==target;
                    *stat=(*stat&!4)|(matched as u16)<<2;
                    if matched && *stat&0x20!=0 {m.if_[cpu]|=1<<2;}
                }
                if line==192 {for cpu in 0..2 {if m.dispstat[cpu]&8!=0 {m.if_[cpu]|=IRQ_VBLANK;}}}
                if m.gxstat_irq!=0 {m.if_[0]|=1<<21;}
            }
            if line==192 {self.cpu9.bus.dma_service(bus::DMA_VBLANK);self.cpu7.bus.dma_service(bus::DMA_VBLANK);}
            self.machine.borrow_mut().tick_timers(2124);
            for _ in 0..(INSTR7/8) {self.cpu9.run_slice(INSTR9/(INSTR7/8));self.cpu7.run_slice(8);}
        }
        self.ppu.render_frame(&mut self.machine.borrow_mut());
        let pow=self.machine.borrow().powcnt1;
        let (upper,lower)=if pow&0x8000!=0 {(&self.ppu.fb_a,&self.ppu.fb_b)} else {(&self.ppu.fb_b,&self.ppu.fb_a)};
        let mut i=0; for px in upper.iter().chain(lower.iter()) {self.framebuffer[i]=(*px>>16) as u8;self.framebuffer[i+1]=(*px>>8) as u8;self.framebuffer[i+2]=*px as u8;self.framebuffer[i+3]=255;i+=4;}
        self.frames+=1; self.frames
    }

    pub fn framebuffer(&self) -> Vec<u8> { self.framebuffer.clone() }
    pub fn status(&self) -> String { if self.rom.is_empty(){"ยังไม่ได้โหลดตลับ".into()}else{format!("running · frame {}",self.frames)} }
    #[wasm_bindgen(js_name = audioBuffer)]
    pub fn audio_buffer(&self) -> Vec<i16> { Vec::new() }
    #[wasm_bindgen(js_name = reset)]
    pub fn reset(&mut self) { let rom=self.rom.clone(); if !rom.is_empty(){let save=self.machine.borrow().save.clone();let _=self.load_rom(rom);let mut m=self.machine.borrow_mut();let n=save.len().min(m.save.len());m.save[..n].copy_from_slice(&save[..n]);} }
    #[wasm_bindgen(js_name = skipBios)]
    pub fn skip_bios(&mut self, _skip: bool) { /* Rust HLE BIOS is always used. */ }
    #[wasm_bindgen(js_name = saveData)]
    pub fn save_data(&self) -> Vec<u8> { self.machine.borrow().save.clone() }
    #[wasm_bindgen(js_name = loadSaveData)]
    pub fn load_save_data(&mut self, data: Vec<u8>) -> bool { let mut m=self.machine.borrow_mut(); let n=data.len().min(m.save.len()); m.save[..n].copy_from_slice(&data[..n]); true }

    #[wasm_bindgen(js_name = saveState)]
    pub fn save_state(&self) -> Vec<u8> {
        let machine=self.machine.borrow();
        let snapshot=crate::state::SaveState { machine:&*machine, cpu9:&self.cpu9.st, cpu7:&self.cpu7.st, ppu:&self.ppu, frame:self.frames as u32 };
        let body=bincode::serde::encode_to_vec(&snapshot,bincode::config::standard()).unwrap_or_default();
        let mut out=Vec::with_capacity(body.len()+12);
        out.extend_from_slice(b"NDSSTATE");
        out.extend_from_slice(&1u32.to_le_bytes());
        out.extend_from_slice(&body);
        out
    }

    #[wasm_bindgen(js_name = loadState)]
    pub fn load_state(&mut self, data: Vec<u8>) -> bool {
        if data.len()<12 || &data[..8]!=b"NDSSTATE" || u32::from_le_bytes(data[8..12].try_into().unwrap())!=1 { return false; }
        let decoded=bincode::serde::decode_from_slice::<crate::state::SaveState,_>(&data[12..],bincode::config::standard());
        let (snapshot,_)=match decoded { Ok(v)=>v, Err(_)=>return false };
        let crate::state::SaveState { machine, cpu9, cpu7, ppu, frame }=snapshot;
        {
            let mut current=self.machine.borrow_mut();
            let io_log=current.io_log.take();
            *current=machine;
            current.rom=self.rom.clone();
            current.io_log=io_log;
        }
        self.cpu9.restore(cpu9);
        self.cpu7.restore(cpu7);
        self.ppu=ppu;
        self.frames=frame as u64;
        true
    }
}
