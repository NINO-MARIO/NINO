// Browser test: ข้อมูลออนไลน์เข้า system prompt ของแชตจริง (390 px)
// ตรวจ: เปิดสวิตช์ nino.agentOnline แล้ว คำถามอากาศ/ค่าเงินส่งบล็อกข้อมูลออนไลน์ (จากการตอบจำลอง),
// สวิตช์ปิดไม่เรียกเครือข่ายและไม่มีบล็อก, คำถามทั่วไปไม่เรียกเครือข่ายแม้เปิดสวิตช์
// ทุกคำขอไปเฉพาะฮอสต์ที่อนุมัติ การตอบจำลองทั้งหมด ไม่ยิงเครือข่ายจริง
const { start } = require('./harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

function canned(url) {
  const u = new URL(url);
  const j = (o) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
  if (u.hostname === 'geocoding-api.open-meteo.com') return j({ results: [{ name: 'Bangkok', country: 'Thailand', latitude: 13.75, longitude: 100.5 }] });
  if (u.hostname === 'api.open-meteo.com') return j({ current: { temperature_2m: 31, relative_humidity_2m: 70, precipitation: 0, wind_speed_10m: 8 }, daily: { time: ['2026-12-11'], temperature_2m_min: [24], temperature_2m_max: [33], precipitation_probability_max: [10] } });
  if (u.hostname === 'open.er-api.com') return j({ time_last_update_utc: 'x', rates: { THB: 32.5 } });
  return { status: 404, contentType: 'text/plain', body: 'no' };
}

async function ask(text, switchValue) {
  const h = await start();
  const P = h.page;
  const bodies = [], netHosts = [];
  await h.ctx.route(u => u.hostname === 'generativelanguage.googleapis.com', r => {
    bodies.push(r.request().postData() || '');
    r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'ตอบแล้ว' }] } }] }) });
  });
  await h.ctx.route(u => /open-meteo|er-api|wikipedia|nominatim/.test(u.hostname), r => {
    netHosts.push(new URL(r.request().url()).hostname);
    r.fulfill(canned(r.request().url()));
  });
  await P.addInitScript((sw) => {
    try {
      localStorage.setItem('nino-config-v3', JSON.stringify({ provider: 'gemini', apiKey: 'TEST-KEY-NOT-REAL', model: 'gemini-2.0-flash', modelList: [] }));
      if (sw !== null) localStorage.setItem('nino.agentOnline', sw); else localStorage.removeItem('nino.agentOnline');
    } catch (e) {}
  }, switchValue);
  await P.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(1500);
  await P.fill('#prompt-input', text);
  await P.click('#btn-send').catch(() => {});
  await sleep(3000);
  await h.close();
  return { body: bodies.join('\n'), hosts: netHosts };
}

(async () => {
  console.log('== ข้อมูลออนไลน์ในแชตจริง 390 px');
  const on = await ask('อากาศกรุงเทพวันนี้เป็นยังไง', '1');
  ok(on.body.indexOf('ข้อมูลจากอินเทอร์เน็ต') >= 0, 'สวิตช์เปิด: คำขอมีบล็อกข้อมูลออนไลน์');
  ok(on.body.indexOf('31 °C') >= 0, 'บล็อกมีอุณหภูมิจากการตอบจำลอง');
  ok(on.hosts.length > 0 && on.hosts.every(x => ['geocoding-api.open-meteo.com', 'api.open-meteo.com'].indexOf(x) >= 0), 'สวิตช์เปิด: ไปเฉพาะฮอสต์ที่อนุมัติ');
  const off = await ask('อากาศกรุงเทพวันนี้เป็นยังไง', null);
  ok(off.body.indexOf('ข้อมูลจากอินเทอร์เน็ต') < 0, 'สวิตช์ปิด (ค่าเริ่มต้น): ไม่มีบล็อก');
  ok(off.hosts.length === 0, 'สวิตช์ปิด: ไม่มีการเรียกเครือข่าย');
  const plain = await ask('สวัสดีครับ วันนี้ดีไหม', '1');
  ok(plain.body.indexOf('ข้อมูลจากอินเทอร์เน็ต') < 0 && plain.hosts.length === 0, 'คำถามทั่วไปไม่เรียกเครือข่ายแม้เปิดสวิตช์');
  console.log('  ' + pass + ' passed, ' + fail + ' failed');
  if (fail) process.exit(1);
})().catch(e => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
