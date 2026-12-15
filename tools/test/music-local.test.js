/* Local audio files in the music panel, without a browser. The native app is faked as bridge 7 (audio.* ops).
   Run: node tools/test/music-local.test.js */
/* Music player logic without a browser: a small fake DOM runs js/music.js. Run: node tools/test/music-logic.test.js */
const fs = require('fs'), vm = require('vm');
const path = require('path');
const SRC = fs.readFileSync(path.join(__dirname, '../../js/music.js'), 'utf8');
const ORIGIN = 'https://www.youtube-nocookie.com';
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } };

class El {
  constructor(tag, reg) { this.tag = tag; this.reg = reg; this.attrs = {}; this.listeners = {}; this.style = { cssText: '', width: '', left: '', setProperty: () => {} }; this._cls = new Set(); this._text = ''; this._inner = ''; this.id = ''; this.parentNode = { insertBefore: (c) => reg.add(c) }; this.nextSibling = null; this.value = ''; this.children = []; }
  get textContent() { return this._text; }
  set textContent(v) { this._text = String(v); }
  get innerHTML() { return this._inner; }
  set innerHTML(h) {
    this._inner = h;
    const re = /<(\w+)([^>]*)>/g; let m;
    while ((m = re.exec(h))) {
      const a = m[2], idm = /id="([^"]+)"/.exec(a), actm = /data-act="([^"]+)"/.exec(a);
      if (idm) { const e = new El(m[1], this.reg); e.id = idm[1]; this.reg.byId[idm[1]] = e; }
      if (actm && !this.reg.act[actm[1]]) { const e = new El(m[1], this.reg); e.attrs['data-act'] = actm[1]; this.reg.act[actm[1]] = e; }
    }
  }
  get classList() { const s = this._cls; return { add: (c) => s.add(c), remove: (c) => s.delete(c), contains: (c) => s.has(c), toggle: (c, f) => { const on = f === undefined ? !s.has(c) : !!f; on ? s.add(c) : s.delete(c); return on; } }; }
  setAttribute(n, v) { this.attrs[n] = String(v); }
  getAttribute(n) { return n in this.attrs ? this.attrs[n] : null; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  fire(t, ev) { (this.listeners[t] || []).forEach(f => f(ev)); }
  querySelector(sel) { const m = /\[data-act="([^"]+)"\]/.exec(sel); if (m) return this.reg.act[m[1]] || null; const i = /#([\w-]+)/.exec(sel); return i ? (this.reg.byId[i[1]] || null) : null; }
  closest(sel) { return sel === '[data-act]' && this.attrs['data-act'] !== undefined ? this : null; }
  appendChild(c) { this.children.push(c); if (c.id) this.reg.byId[c.id] = c; return c; }
  insertBefore(c) { if (c.id) this.reg.byId[c.id] = c; return c; }
  getBoundingClientRect() { return { left: 0, top: 0, right: 200, bottom: 40, width: 200, height: 20 }; }
  setPointerCapture() { }
  remove() { }
  focus() { }
}

const reg = { byId: {}, act: {} };
const sent = [], toasts = [], intervals = [], timers = [], winL = [];
const storage = new Map([
  ['nino.music.q', JSON.stringify(['dQw4w9WgXcQ', 'aaaaaaaaaaa', 'file:0123456789abcdef'])]
]);
const localStorage = { getItem: (k) => (storage.has(k) ? storage.get(k) : null), setItem: (k, v) => storage.set(k, String(v)) };

const document = {
  hidden: false,
  body: new El('body', reg),
  getElementById: (id) => reg.byId[id] || null,
  createElement: (tag) => {
    const e = new El(tag, reg);
    if (tag === 'iframe') {
      let s = '';
      Object.defineProperty(e, 'src', {
        get: () => s,
        set: (v) => { s = v; (e.listeners.load || []).forEach(f => f({})); }
      });
      e.contentWindow = { postMessage: (m) => sent.push(JSON.parse(m)) };
    }
    return e;
  },
  addEventListener: () => { },
  querySelector: () => null
};
document.body.appendChild = function (c) { if (c.id) reg.byId[c.id] = c; return c; };
reg.byId['nd-focus'] = new El('div', reg);
reg.byId['nd-focus'].appendChild = (c) => { if (c.id) reg.byId[c.id] = c; return c; };

const ctx = {
  console, JSON, Math, String, Number, Array, Object, Map, Set, Promise, URL, encodeURIComponent,
  document, localStorage, innerWidth: 400,
  location: { protocol: 'https:', origin: 'https://appassets.androidplatform.net' },
  setInterval: (fn) => { intervals.push(fn); return intervals.length; },
  clearInterval: () => { },
  setTimeout: (fn, ms) => { const id = timers.length + 1; timers.push({ id, fn, ms }); return id; },
  clearTimeout: (id) => { const t = timers.find(x => x.id === id); if (t) t.dead = true; },
  toast: (m) => toasts.push(m),
  addEventListener: (t, f) => { if (t === 'message') winL.push(f); }
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(SRC, ctx);

const fire = (data) => winL.forEach(f => f({ origin: ORIGIN, data: JSON.stringify(data) }));
const runTimers = (ms) => timers.filter(t => t.ms === ms && !t.dead && !t.ran).forEach(t => { t.ran = true; t.fn(); });
const st = () => ctx.ninoMusic.state();
const frameSrc = () => reg.byId['nino-yt'] ? reg.byId['nino-yt'].src : '';
const txt = (id) => reg.byId[id].textContent;

/* ---- fake native app (bridge 7) ---- */
const calls = [];
const replies = {};
ctx.ninoNative = {
  bridge: 7,
  call: (op, p) => {
    calls.push({ op, p: p || {} });
    const f = replies[op];
    return Promise.resolve(f ? f(p || {}) : { done: true });
  }
};
const tick = () => new Promise(r => setImmediate(r));
const mk = (op) => calls.filter(c => c.op === op);
const playing = () => ({ state: { item: '0123456789abcdef', playing: true, pos: 5, dur: 100, ended: false } });
const ended = () => ({ state: { item: '0123456789abcdef', playing: false, pos: 100, dur: 100, ended: true } });

async function main() {
  intervals[0]();
  const panel = reg.byId['music-panel'];
  const sheet = reg.byId['music-sheet'];

  console.log('== a local file is a queue item');
  ok(st().n === 3, 'queue holds two YouTube links and one local file');

  console.log('== playing a local file asks the app and keeps YouTube silent');
  replies['audio.state'] = playing;
  ctx.ninoMusic.play(2);
  ok(mk('audio.play').length === 1 && mk('audio.play')[0].p.id === '0123456789abcdef', 'audio.play is sent with the file id');
  ok(frameSrc() === '' || frameSrc() === 'about:blank', 'no YouTube audio while the file plays');
  await tick(); await tick();
  ok(st().state === 'playing', 'state follows the app after it starts');

  console.log('== a game pauses the file and resumes it');
  ctx.ninoMusic.pauseForGame();
  ok(mk('audio.ctl').some(c => c.p.act === 'pause'), 'opening a game pauses the file');
  ctx.ninoMusic.resumeAfterGame();
  ok(mk('audio.ctl').some(c => c.p.act === 'play'), 'closing the game plays the file again');

  console.log('== the play button goes to the app');
  replies['audio.ctl'] = (p) => ({ done: true, state: { item: '0123456789abcdef', playing: p.act !== 'pause', pos: 5, dur: 100, ended: false } });
  const n0 = sent.length;
  (panel.listeners.click || [])[0]({ target: reg.act['toggle'] });
  await tick();
  ok(mk('audio.ctl').some(c => c.p.act === 'toggle'), 'the button asks the app to toggle');
  ok(sent.slice(n0).every(m => m.func !== 'pauseVideo' && m.func !== 'playVideo'), 'YouTube is not touched while a file plays');

  console.log('== a YouTube link stops the file first');
  ctx.ninoMusic.play(0);
  ok(mk('audio.ctl').some(c => c.p.act === 'stop'), 'the app stops the file before YouTube plays');
  ok(frameSrc() !== 'about:blank' && frameSrc() !== '', 'YouTube starts');

  console.log('== when the last file ends, the player stops');
  replies['audio.state'] = ended;
  ctx.ninoMusic.play(2);
  await tick(); await tick();
  ok(st().state === 'idle', 'state goes idle after the last file ends');

  console.log('== an older app that cannot play files says so');
  ctx.ninoNative.bridge = 6;
  ctx.ninoMusic.play(2);
  await tick(); await tick();
  ok(toasts.some(t => String(t).indexOf('ต้องใช้แอป NINO') >= 0), 'the notice names the missing app feature');
  ctx.ninoNative.bridge = 7;

  console.log('== adding a file from the device');
  replies['audio.add'] = () => ({ done: true, item: { id: 'fedcba9876543210', name: 'song.mp3' } });
  (sheet.listeners.click || [])[0]({ target: reg.act['file'] });
  await tick(); await tick();
  ok(mk('audio.add').length === 1, 'the file button asks the app to add a file');
  ok(st().n === 4, 'the new file joins the queue');
  ok(toasts.some(t => String(t).indexOf('เพิ่มแล้ว: song.mp3') >= 0), 'the user sees the new file name');
}

main().then(() => {
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
}, (e) => {
  console.log('  EXCEPTION: ' + (e && e.stack || e));
  process.exit(1);
});
