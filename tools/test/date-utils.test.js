// ทดสอบ DateUtils (js/dateManager.js) และตัวเชื่อมเวลา (js/connector.js): พรอมต์ทุกโหมด, เครื่องมือ now, history.log
const vm = require('vm');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', '..');

let pass = 0, fail = 0;
function ok(c, m) { if (c) pass++; else { fail++; console.log('  FAIL: ' + m); } }

function run(files, extra) {
  const store = {};
  const ls = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: k => { delete store[k]; }
  };
  const ctx = Object.assign({ console: { log() {}, error() {}, warn() {} }, localStorage: ls, setTimeout, clearTimeout }, extra || {});
  ctx.window = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return { ctx, store };
}

const D = run(['js/dateManager.js']).ctx.ninoDate;
const d = new Date(Date.UTC(2026, 11, 7, 5, 52, 0)); // จันทร์ 7 ธันวาคม 2569 เวลา 12:52:00 เวลาไทย
ok(D.format(d, 'iso') === '2026-12-07T12:52:00+07:00', 'iso');
ok(D.format(d, 'date') === '2026-12-07', 'date');
ok(D.format(d, 'time') === '12:52:00', 'time');
ok(D.format(d, 'datetime') === '2026-12-07 12:52:00', 'datetime');
ok(D.format(d, 'epoch') === String(Math.floor(d.getTime() / 1000)), 'epoch');
const th = D.format(d, 'thai');
ok(th.includes('2569') && th.includes('ธันวาคม'), 'thai ต้องเป็นพ.ศ. 2569 และธันวาคม (ได้: ' + th + ')');
ok(D.format(d) === D.iso(d), 'ค่าเริ่มต้นเป็น iso');
ok(D.format(new Date(Date.UTC(2026, 11, 6, 17, 0, 0)), 'datetime') === '2026-12-07 00:00:00', 'เที่ยงคืนเขตเวลาไทยข้ามวัน');
ok(D.format(new Date(Date.UTC(2026, 11, 7, 16, 59, 59)), 'time') === '23:59:59', 'ก่อนเที่ยงคืนไทยหนึ่งวินาที');
D.FORMATS.forEach(f => ok(typeof D.format(d, f) === 'string' && D.format(d, f).length > 0, 'ทุกรูปแบบคืนค่า: ' + f));
let threw = false; try { D.format(d, 'xx'); } catch (e) { threw = true; }
ok(threw, 'รูปแบบไม่รู้จักต้องโยน error');
threw = false; try { D.format('ไม่ใช่วัน'); } catch (e) { threw = true; }
ok(threw, 'วันที่ไม่ถูกต้องต้องโยน error');
const cl = D.context(d);
ok(cl.includes('วันจันทร์') && cl.includes('7 ธันวาคม 2569') && cl.includes('12:52:00'), 'บรรทัดเวลาต้องมีวัน วันที่ พ.ศ. และเวลา: ' + cl);
ok(cl.includes('ห้ามเดา'), 'บรรทัดเวลาต้องสั่งให้ใช้ค่านี้ ไม่เดา');

async function main() {
  const BASE_SYS = 'BASE-SYS', BASE_RP = 'BASE-RP';
  const S = run(['js/dateManager.js', 'js/connector.js'], {
    dispatchTool: async c => ({ ok: true, result: 'base:' + c.name }),
    buildSystemPrompt: () => BASE_SYS,
    buildRoleplaySystemPrompt: () => BASE_RP
  });
  const fixed = new Date(Date.UTC(2026, 11, 7, 5, 52, 0));
  S.ctx.ninoDate.now = () => fixed;

  const sys = S.ctx.buildSystemPrompt();
  ok(sys.startsWith(BASE_SYS) && sys.includes('[เวลาจริง]') && sys.includes('วันจันทร์'), 'โหมดโค้ดได้บรรทัดเวลาต่อท้ายพรอมต์เดิม');
  const rp = S.ctx.buildRoleplaySystemPrompt({});
  ok(rp.startsWith(BASE_RP) && rp.includes('[เวลาจริง]'), 'โหมดโรลเพลย์ได้บรรทัดเวลาต่อท้ายพรอมต์เดิม');
  S.ctx.ninoDate.now = () => new Date(Date.UTC(2026, 11, 7, 7, 5, 9));
  ok(S.ctx.buildSystemPrompt().includes('14:05:09'), 'เวลาในพรอมต์อัปเดตทุกครั้งที่สร้างพรอมต์');

  S.ctx.ninoDate.now = () => fixed;
  const r = await S.ctx.dispatchTool({ name: 'now', args: { format: 'datetime' } });
  ok(r.ok && r.result.tz === 'Asia/Bangkok' && r.result.format === 'datetime', 'เครื่องมือ now คืนค่าเขตเวลา Asia/Bangkok');
  ok(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(r.result.text), 'รูปแบบ datetime ถูกต้อง: ' + r.result.text);
  const r2 = await S.ctx.dispatchTool({ name: 'now' });
  ok(r2.ok && r2.result.format === 'iso', 'ไม่ระบุรูปแบบให้ใช้ iso');
  const r3 = await S.ctx.dispatchTool({ name: 'now', args: { format: 'zz' } });
  ok(r3.ok === false && /รูปแบบ/.test(r3.error), 'รูปแบบผิดคืน error ไม่โยนออก');
  const r4 = await S.ctx.dispatchTool({ name: 'gh_tree' });
  ok(r4.result === 'base:gh_tree', 'เครื่องมืออื่นส่งต่อให้ตัวเดิม');
  const logged = JSON.parse(S.store['history.log'] || '[]');
  ok(logged.length === 2 && logged[logged.length - 1].includes('now'), 'เครื่องมือ now บันทึกลง history.log');
  for (let i = 0; i < 510; i++) S.ctx.ninoDate.appendLog('x' + i);
  const lg = S.ctx.ninoDate.readLog();
  ok(lg.length === 500 && lg[lg.length - 1].endsWith('x509'), 'history.log วนทับไม่เกิน 500 บรรทัด (ได้ ' + lg.length + ')');

  const broken = run(['js/dateManager.js', 'js/connector.js'], {
    localStorage: { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } },
    dispatchTool: async () => ({ ok: true, result: 'x' }),
    buildSystemPrompt: () => BASE_SYS
  });
  ok(broken.ctx.ninoDate.appendLog('a') === false, 'localStorage ใช้ไม่ได้ appendLog ไม่โยน');
  const rb = await broken.ctx.dispatchTool({ name: 'now' });
  ok(rb.ok === true, 'localStorage ใช้ไม่ได้ เครื่องมือ now ยังทำงาน');
  ok(broken.ctx.buildSystemPrompt().startsWith(BASE_SYS), 'ไม่มี storage พรอมต์ยังสร้างได้');

  const none = run(['js/dateManager.js', 'js/connector.js'], { dispatchTool: async () => ({ ok: true, result: 'x' }) });
  ok(typeof none.ctx.buildSystemPrompt === 'undefined', 'ไม่มีตัวสร้างพรอมต์ connector ไม่สร้างฟังก์ชันขึ้นเอง');

  console.log('date-utils: passed ' + pass + ', failed ' + fail);
  process.exit(fail ? 1 : 0);
}
main();
