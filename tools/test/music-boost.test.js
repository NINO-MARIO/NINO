/* ปุ่มเร่งเสียง (js/music-boost.js): การแปลงค่าตัวเลื่อนเป็นพารามิเตอร์เสียง ไม่ใช้เบราว์เซอร์
   Run: node tools/test/music-boost.test.js */
const path = require('path');
const B = require(path.join(__dirname, '..', '..', 'js', 'music-boost.js'));
const P = B.params;

let pass = 0, fail = 0;
function ok(c, name) { if (c) pass++; else { fail++; console.log('  FAIL: ' + name); } }
function near(a, b, eps) { return Math.abs(a - b) <= (eps || 1e-6); }

// 1. ค่าเริ่มต้นทุกตัวเป็น 0 ต้องไม่เปลี่ยนเสียง: เกนเท่าเดิม ไม่บีบ ไม่ gate ไม่กันแตก
const d = P({ gain: 0, level: 0, nr: 0 });
ok(d.makeup === 1, 'default gain is unity (makeup 1)');
ok(d.compRatio === 1, 'default leveler does not compress (ratio 1)');
ok(d.gateFloor === 1, 'default gate does not attenuate (floor 1)');
ok(d.limit === 1, 'default limiter is off (ratio 1)');
ok(d.hpf === 10, 'default high-pass is almost transparent (10 Hz)');
ok(near(P({}).makeup, 1) && P({}).limit === 1, 'missing settings behave as zero');

// 2. เร่งเสียงเป็น dB: +6 dB ≈ 1.995 เท่า, +12 dB ≈ 3.98 เท่า
ok(near(P({ gain: 6 }).makeup, 1.9953, 1e-3), '+6 dB is about 2x');
ok(near(P({ gain: 12 }).makeup, 3.9811, 1e-3), '+12 dB is about 4x');
ok(P({ gain: 6 }).limit === 20, 'boost turns the limiter on');

// 3. ค่าที่เกินช่วงต้องถูกจำกัด และค่าที่อ่านไม่ได้ต้องเป็นค่าต่ำสุด
ok(P({ gain: 99 }).makeup === P({ gain: 12 }).makeup, 'gain is clamped to 12 dB');
ok(P({ gain: -5 }).makeup === 1, 'negative gain is clamped to 0');
ok(P({ level: 500 }).compRatio === P({ level: 100 }).compRatio, 'level is clamped to 100');
const junk = P({ gain: 'abc', level: null, nr: undefined });
ok(junk.makeup === 1 && junk.compRatio === 1 && junk.gateFloor === 1, 'unreadable values fall back to zero');

// 4. ปรับระดับเสียง: ค่าสุดท้ายคืออัตราส่วน 4 และ threshold -24 dB
ok(P({ level: 100 }).compRatio === 4, 'full leveling uses ratio 4');
ok(P({ level: 100 }).compDb === -24, 'full leveling threshold is -24 dB');
ok(P({ level: 0 }).compDb === -6, 'leveling threshold starts at -6 dB');

// 5. ลดเสียงรบกวน: ช่วง high-pass 10..80 Hz, gate -70..-45 dBFS, เกนเงียบ 1..0.25
ok(P({ nr: 100 }).hpf === 80, 'full noise reduction high-pass is 80 Hz');
ok(P({ nr: 100 }).gateDb === -45, 'full noise reduction gate is -45 dBFS');
ok(near(P({ nr: 100 }).gateFloor, 0.25), 'full noise reduction floor is 0.25 (-12 dB)');

// 6. ค่าที่เพิ่มขึ้นต้องไม่ทำให้พารามิเตอร์ย้อนกลับ (monotonic)
let mono = true, prev = -Infinity;
for (let v = 0; v <= 100; v++) { const r = P({ level: v }).compRatio; if (r < prev) mono = false; prev = r; }
ok(mono, 'leveling ratio never decreases as the slider rises');
mono = true; prev = -Infinity;
for (let v = 0; v <= 100; v++) { const h = P({ nr: v }).hpf; if (h < prev) mono = false; prev = h; }
ok(mono, 'noise reduction high-pass never decreases as the slider rises');

console.log('music-boost: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
