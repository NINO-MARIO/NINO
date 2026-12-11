// Browser test: เครื่องมือออนไลน์ของเอเจนต์ (js/agent-online.js) ที่ 390 px
// ตรวจ: ทุกคำขอไปเฉพาะ 5 ฮอสต์ที่อนุมัติ, ผลอากาศ/ค่าเงิน/วิกิ ถูกต้องจากการตอบจำลอง,
// ฮอสต์นอกรายการถูกปฏิเสธโดยไม่ส่งคำขอ, คำถามทั่วไปไม่เรียกเครือข่าย, เซิร์ฟเวอร์ล้มเหลวได้ไม่ทำให้แอปพัง
// ใช้การตอบจำลองทั้งหมด ไม่ยิงเครือข่ายจริง
const { start } = require('./harness');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }

function canned(url, failGeo) {
  const u = new URL(url);
  const j = (o) => ({ status: 200, contentType: 'application/json', body: JSON.stringify(o) });
  if (u.hostname === 'geocoding-api.open-meteo.com') return failGeo ? { status: 500, contentType: 'text/plain', body: 'x' } : j({ results: [{ name: 'Bangkok', country: 'Thailand', latitude: 13.75, longitude: 100.5 }] });
  if (u.hostname === 'api.open-meteo.com') return j({ current: { temperature_2m: 31, relative_humidity_2m: 70, precipitation: 0, wind_speed_10m: 8 }, daily: { time: ['2026-12-11'], temperature_2m_min: [24], temperature_2m_max: [33], precipitation_probability_max: [10] } });
  if (u.hostname === 'open.er-api.com') return j({ time_last_update_utc: 'Fri, 11 Dec 2026', rates: { THB: 32.5 } });
  if (u.pathname === '/w/api.php') return j({ query: { search: [{ title: 'Thailand' }] } });
  if (u.pathname.indexOf('/api/rest_v1/page/summary/') === 0) return j({ extract: 'Thailand is a country in Southeast Asia.', content_urls: { mobile: { page: 'https://en.wikipedia.org/wiki/Thailand' } } });
  if (u.hostname === 'nominatim.openstreetmap.org') return j([{ display_name: 'Bangkok, Thailand', lat: '13.75', lon: '100.5' }]);
  return { status: 404, contentType: 'text/plain', body: 'no' };
}

async function scenario(failGeo) {
  const h = await start();
  await h.page.goto(h.base + '/index.html', { waitUntil: 'load' });
  await sleep(800);
  const seen = [];
  await h.page.route('**/*', async (route) => {
    const url = route.request().url();
    if (/^(https?:\/\/)(localhost|127\.0\.0\.1)/.test(url) || url.indexOf('file:') === 0 || url.indexOf('data:') === 0) return route.continue();
    seen.push(url);
    return route.fulfill(canned(url, failGeo));
  });
  return { h, seen };
}

(async () => {
  console.log('== เครื่องมือออนไลน์ของเอเจนต์ ที่ 390 px');
  const { h, seen } = await scenario(false);

  const plans = await h.page.evaluate(() => [
    ninoAgentOnline.planOnline('อากาศกรุงเทพวันนี้เป็นยังไง'),
    ninoAgentOnline.planOnline('100 usd เป็น thb'),
    ninoAgentOnline.planOnline('ประเทศไทยคืออะไร'),
    ninoAgentOnline.planOnline('สวัสดีครับ'),
  ]);
  ok(plans[0] === 'weather', 'แผนอากาศ: ' + plans[0]);
  ok(plans[1] === 'money', 'แผนค่าเงิน: ' + plans[1]);
  ok(plans[2] === 'wiki', 'แผนวิกิ: ' + plans[2]);
  ok(plans[3] === '', 'คำทั่วไปไม่เรียกออนไลน์: ' + plans[3]);

  const w = await h.page.evaluate(() => ninoAgentOnline.promptBlock('อากาศกรุงเทพวันนี้เป็นยังไง', 'th'));
  ok(w.kind === 'weather' && w.block.indexOf('31 °C') !== -1 && w.block.indexOf('[ข้อมูลจากอินเทอร์เน็ต') !== -1, 'บล็อกอากาศมีอุณหภูมิ 31 °C และป้ายข้อมูลอ้างอิง');
  ok(w.sources.length === 1, 'อากาศมีแหล่งอ้างอิงหนึ่งรายการ');

  const m = await h.page.evaluate(() => ninoAgentOnline.promptBlock('100 usd เป็น thb', 'th'));
  ok(m.block.indexOf('100 USD = 3250 THB') !== -1 || m.block.indexOf('3250') !== -1, 'ค่าเงิน 100 USD = 3250 THB');

  const wk = await h.page.evaluate(() => ninoAgentOnline.promptBlock('ประเทศไทยคืออะไร', 'en'));
  ok(wk.block.indexOf('Thailand is a country') !== -1, 'วิกิมีข้อความสรุป');

  const refused = await h.page.evaluate(() => ninoAgentOnline.getJson('https://evil.example/x').then(() => 'OK', e => e.message));
  ok(refused === 'HOST_NOT_ALLOWED', 'ฮอสต์นอกรายการถูกปฏิเสธ: ' + refused);

  const plain = await h.page.evaluate(() => ninoAgentOnline.promptBlock('สวัสดีครับ วันนี้ดีไหม', 'th'));
  ok(plain.kind === '' && plain.block === '', 'คำทั่วไปไม่มีบล็อก');

  const hosts = [...new Set(seen.map(u => new URL(u).hostname))];
  const allowed = await h.page.evaluate(() => ninoAgentOnline.ALLOWED);
  ok(hosts.length > 0 && hosts.every(x => allowed.indexOf(x) !== -1), 'ทุกคำขอไปเฉพาะฮอสต์ในรายการ: ' + hosts.join(','));
  ok(seen.every(u => u.indexOf('https://') === 0), 'ทุกคำขอเป็น https');
  ok(!seen.some(u => u.indexOf('evil.example') !== -1), 'ไม่มีคำขอไป evil.example');
  await h.close();

  const bad = await scenario(true);
  const fb = await bad.h.page.evaluate(() => ninoAgentOnline.promptBlock('อากาศกรุงเทพ', 'th'));
  ok(fb.block === '' && fb.error === 'HTTP 500', 'เซิร์ฟเวอร์ล้มเหลวคืนบล็อกว่างพร้อมสาเหตุ: ' + fb.error);
  await bad.h.close();

  console.log('  ' + pass + ' passed, ' + fail + ' failed');
  if (fail) process.exit(1);
})().catch(e => { console.log('FAIL: ' + (e && e.stack || e)); process.exit(1); });
