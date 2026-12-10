/* ADTRA AI บนมือถือ 4.44.9 — "บริการ": phone care, 39 บาท/เดือน.
   The page: a "แพ็กเกจ" panel that opens and closes (price, subscribe, renew/cancel), game-style dials for memory,
   storage, heat, battery, charging watts and the processor, and four sections that each open and close and each have
   their own AUTO switch:
   - ขยะและแรม: free memory, this app's leftovers, (Android app) junk files to a 7-day trash, Android's clear-cache screen;
   - ป้องกันไวรัสและมัลแวร์: (Android app) a check of the phone for what phone malware uses — apps from outside a store,
     apps that can read the screen (accessibility), device admins, SMS readers, apps drawn over others, USB debugging,
     no screen lock, an old security patch, root, APK installers lying in Downloads. It is a risk check, not a virus
     database, and it says so;
   - ความเย็นและประสิทธิภาพ: cool low / medium / high / max and max performance — what THIS app does (how long the AI
     answers, thinking, how many processor threads, the 3D character, screen brightness and refresh in the Android app),
     plus Android's battery saver; AUTO picks the level from the phone's temperature. Android does not let an app change
     the whole phone's processor speed, and the page says that;
   - แบตเตอรี่และการชาร์จ: percent, charging or not, the watts going in (volts × amps from Android), temperature, health,
     cycles; AUTO warns when charging runs hot.
   Anything unusual found by an AUTO section is sent as a notification to the phone at once (Android app: a real
   notification even in the background; browser: while the app is open). Nothing measured or found leaves the phone. */
import { T, esc, $, mb, LOCALE, haveModels, CATALOG, APP_VERSION, BUNDLED_ANDROID, onlineNow } from "./core.js?v=4.52.0";

const PRODUCT = "adtra_phone_care";
const STATUS_URL = "/api/aura/v1/phone/care/";
const STATUS_KEY = "adtra.phone.care.status.v1";
const AUTO_KEY = "adtra.phone.care.auto.v2";
const MODE_KEY = "adtra.phone.care.mode.v1";
const LOG_KEY = "adtra.phone.care.log.v1";
const SEEN_KEY = "adtra.phone.care.seen.v1";
const OFFLINE_GRACE_MS = 3 * 24 * 3600 * 1000;
export const AUTO_DEFAULTS = { junk: false, protect: false, cool: false, battery: false, notify: true, ramPct: 15, storePct: 10, tempC: 42, chargeTempC: 40 };
export const MODES = [
  ["normal", "ปกติ", "AI และ 3D ทำงานเต็มที่ตามปกติ"],
  ["cool1", "เย็นน้อย", "คำตอบสั้นลงเล็กน้อย"],
  ["cool2", "เย็นปานกลาง", "ไม่คิดละเอียด คำตอบสั้นลง ใช้ซีพียูน้อยลง"],
  ["cool3", "เย็นสูง", "ซีพียู 2 เธรด คำตอบสั้น หรี่จอ ลดรีเฟรชจอ"],
  ["cool4", "เย็นสูงสุด", "ปิดโมเดลทั้งหมด หยุดสร้างรูป หรี่จอสุด"],
  ["boost", "เร่งประสิทธิภาพสูงสุด", "ใช้การ์ดจอเต็มที่ จอรีเฟรชสูงสุด ไม่ให้จอดับ"],
];
const LIMITS = {
  normal: { maxTokens: 4000, noThink: false, threads: 0, noImages: false },
  cool1: { maxTokens: 900, noThink: false, threads: 0, noImages: false },
  cool2: { maxTokens: 600, noThink: true, threads: 3, noImages: false },
  cool3: { maxTokens: 400, noThink: true, threads: 2, noImages: false },
  cool4: { maxTokens: 250, noThink: true, threads: 1, noImages: true },
  boost: { maxTokens: 4000, noThink: false, threads: 0, noImages: false },
};
const native = () => (window.ADTRAPhone && typeof window.ADTRAPhone.careInfo === "function" ? window.ADTRAPhone : null);
const has = (fn) => Boolean(native() && typeof native()[fn] === "function");
const nativeJson = async (fn, ...args) => {
  try { return has(fn) ? JSON.parse(await native()[fn](...args) || "null") : null; }
  catch { return null; }
};
const read = (key, fallback) => { try { return { ...fallback, ...JSON.parse(localStorage.getItem(key) || "{}") }; } catch { return { ...fallback }; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ } };

let deps = {};
let status = null;
let timer = 0;
let lastMeasure = null;

/* ------------------------------------------------------------------ the cooling level, for the rest of the app */
export function careMode() { return read(MODE_KEY, { mode: "normal", by: "person" }).mode; }
/** How much the AI may do at the current level (phone.js reads it before every answer). */
export function coolLimits() { return LIMITS[careMode()] || LIMITS.normal; }
function setMode(mode, by = "person") {
  if (!LIMITS[mode]) return;
  const before = careMode();
  write(MODE_KEY, { mode, by, at: Date.now() });
  if (has("careSetMode")) { try { native().careSetMode(mode); } catch { /* old app */ } }
  if (mode === "cool4") void deps.unloadModels?.({ keepBusy: true });
  if (mode !== "normal" && mode !== "boost") deps.pauseAvatar?.();
  deps.onMode?.(mode);
  if (before !== mode) log(by === "auto" ? "AUTO · ระดับความเย็น" : "ระดับความเย็น", T(MODES.find(([m]) => m === mode)?.[1] || mode));
}

/* ------------------------------------------------------------------ the subscription */
function cachedCareStatus() {
  const cached = read(STATUS_KEY, {});
  return cached.checkedAt && Date.now() - cached.checkedAt < OFFLINE_GRACE_MS
    ? { ...cached, offline: true } : { ok: false, offline: true, entitled: false };
}

export async function careStatus(refresh = false) {
  if (BUNDLED_ANDROID && !await onlineNow()) {
    status = cachedCareStatus();
    return status;
  }
  if (!refresh && status && !status.offline) return status;
  try {
    const response = await fetch(`${STATUS_URL}?v=${APP_VERSION}&t=${Date.now()}`, { credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json" } });
    if (response.status === 404) { status = { ok: false, soon: true }; return status; }
    const data = await response.json();
    status = { ...data, checkedAt: Date.now() };
    write(STATUS_KEY, status);
  } catch {
    status = cachedCareStatus();
  }
  return status;
}
const entitled = () => Boolean(status?.entitled);
async function csrf() {
  const response = await fetch("/api/aura/v1/csrf/", { credentials: "same-origin", headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" } });
  const data = await response.json().catch(() => ({}));
  return String(data.csrfToken || "");
}
async function subscribe() {
  const offer = status?.offer;
  if (!offer) return deps.toast?.(T("ยังเปิดสมัครไม่ได้ในตอนนี้ — ลองใหม่ภายหลัง"), "warn");
  if (status?.signedIn === false) { location.href = status.loginUrl || "/login/?next=./index.html%23care"; return; }
  const token = await csrf();
  const response = await fetch("/api/aura/v1/access/checkout/", {
    method: "POST",
    credentials: "same-origin",
    headers: { Accept: "application/json", "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest", "X-CSRFToken": token },
    body: JSON.stringify({ productKey: PRODUCT, planSlug: offer.planSlug, billingCycle: "monthly" }),
  });
  const data = await response.json().catch(() => ({}));
  if (data.checkoutUrl) { location.href = data.checkoutUrl; return; }
  if (data.code === "SUBSCRIPTION_ALREADY_ACTIVE") { await careStatus(true); return renderCare(); }
  if (response.status === 401) { location.href = status?.loginUrl || "/login/?next=./index.html%23care"; return; }
  deps.toast?.(data.error || T("เปิดหน้าชำระเงินไม่ได้ — ลองใหม่อีกครั้ง"), "bad");
}
async function cancelRenewal() {
  if (!confirm(T("ยกเลิกการต่ออายุ? ใช้บริการได้จนถึงวันหมดรอบนี้"))) return;
  const token = await csrf();
  const response = await fetch("/api/aura/v1/access/cancel/", { method: "POST", credentials: "same-origin", headers: { Accept: "application/json", "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest", "X-CSRFToken": token }, body: JSON.stringify({ productKey: PRODUCT }) });
  const data = await response.json().catch(() => ({}));
  deps.toast?.(response.ok && data.ok !== false ? T("ยกเลิกการต่ออายุแล้ว") : data.error || T("ทำไม่สำเร็จ"), response.ok ? "good" : "bad");
  await careStatus(true);
  renderCare();
}

/* ------------------------------------------------------------------ measuring */
async function measure() {
  const out = { native: Boolean(native()), at: Date.now() };
  const info = await nativeJson("careInfo");
  if (info) Object.assign(out, info);
  try {
    const { quota = 0, usage = 0 } = await navigator.storage.estimate();
    out.appStore = { usedMb: usage / 1048576, quotaMb: quota / 1048576 };
  } catch { /* not available */ }
  try {
    const m = performance.memory;
    if (m) out.heap = { usedMb: m.usedJSHeapSize / 1048576, limitMb: m.jsHeapSizeLimit / 1048576 };
  } catch { /* not available */ }
  if (!out.battery && navigator.getBattery) {
    try {
      const b = await navigator.getBattery();
      out.battery = { level: Math.round(b.level * 100), charging: b.charging, web: true };
    } catch { /* not available */ }
  }
  out.deviceMemory = navigator.deviceMemory || 0;
  out.loaded = deps.loadedModels?.() || [];
  lastMeasure = out;
  return out;
}
const pct = (part, whole) => (whole ? Math.round((part / whole) * 100) : 0);

/* This app's own leftovers: older versions, files of models no longer kept, unfinished downloads. */
async function appLeftovers() {
  const found = [];
  const have = haveModels();
  const busy = new Set(deps.busyModels?.() || []);
  const keptRepos = CATALOG.filter((m) => (have[m.id] || busy.has(m.id)) && m.repo).map((m) => `/${m.repo}/`);
  try {
    for (const name of await caches.keys()) {
      if (/^adtra-phone-\d/.test(name) && name !== `adtra-phone-${APP_VERSION}`) {
        const cache = await caches.open(name);
        found.push({ id: `cache:${name}`, label: `${T("แอปรุ่นเก่า")} (${name.replace(/^adtra-/, "")})`, bytes: await sizeOf(cache, await cache.keys()), kind: "old-app" });
      }
      if (/transformers/i.test(name)) {
        const cache = await caches.open(name);
        const byRepo = new Map();
        for (const request of await cache.keys()) {
          if (keptRepos.some((repo) => request.url.includes(repo))) continue;
          const repo = (/huggingface\.co\/([^/]+\/[^/]+)\//.exec(request.url) || [])[1] || "model";
          if (!byRepo.has(repo)) byRepo.set(repo, []);
          byRepo.get(repo).push(request);
        }
        for (const [repo, requests] of byRepo) found.push({ id: `model:${name}:${repo}`, label: `${T("ไฟล์โมเดลที่ไม่ได้ใช้แล้ว")} · ${repo}`, bytes: await sizeOf(cache, requests), kind: "unused-model", cache: name, repo });
      }
    }
  } catch { /* Cache Storage not available */ }
  return found;
}
async function sizeOf(cache, requests) {
  let total = 0;
  for (const request of requests.slice(0, 400)) {
    try {
      const response = await cache.match(request);
      total += Number(response?.headers.get("content-length") || 0) || (await response.clone().blob()).size;
    } catch { /* unreadable */ }
  }
  return total;
}
async function clearLeftovers(items) {
  let freed = 0;
  for (const item of items) {
    try {
      if (item.kind === "old-app") await caches.delete(item.id.slice(6));
      if (item.kind === "unused-model") {
        const cache = await caches.open(item.cache);
        for (const request of await cache.keys()) if (request.url.includes(`/${item.repo}/`)) await cache.delete(request);
      }
      freed += item.bytes || 0;
    } catch { /* skip that one */ }
  }
  return freed;
}

/* ------------------------------------------------------------------ history and notifications */
function log(what, detail = "") {
  const rows = read(LOG_KEY, { rows: [] }).rows || [];
  rows.unshift({ at: Date.now(), what, detail });
  write(LOG_KEY, { rows: rows.slice(0, 40) });
}
/** Tells the phone at once: a real notification in the Android app, the browser's own while the app is open. */
async function alertPhone(title, body, tag) {
  const a = autoSettings();
  if (!a.notify) return;
  const seen = read(SEEN_KEY, {});
  if (tag && seen[tag] && Date.now() - seen[tag] < 6 * 3600 * 1000) return; // the same warning at most every 6 hours
  if (tag) write(SEEN_KEY, { ...seen, [tag]: Date.now() });
  log("แจ้งเตือน", `${title} — ${body}`);
  if (has("careNotify")) { try { native().careNotify(title, body); return; } catch { /* old app */ } }
  try {
    if ("Notification" in window && Notification.permission === "granted") {
      const reg = await navigator.serviceWorker?.getRegistration?.();
      if (reg?.showNotification) await reg.showNotification(title, { body, tag, icon: "./aura-ai-icon-192.png" });
      else new Notification(title, { body, tag });
      return;
    }
  } catch { /* not allowed */ }
  deps.toast?.(`${title} — ${body}`, "warn");
}
async function askNotify() {
  if (has("careAskNotify")) { try { native().careAskNotify(); } catch { /* old app */ } return; }
  try { if ("Notification" in window && Notification.permission === "default") await Notification.requestPermission(); } catch { /* not available */ }
}

/* ------------------------------------------------------------------ the actions */
async function freeMemory({ auto = false } = {}) {
  const before = await measure();
  const unloaded = await deps.unloadModels?.({ keepBusy: true });
  deps.pauseAvatar?.();
  const nativeResult = await nativeJson("careFreeRam");
  await new Promise((resolve) => setTimeout(resolve, 600));
  const after = await measure();
  const sysFreed = nativeResult ? Math.max(0, (nativeResult.after || 0) - (nativeResult.before || 0)) : 0;
  const heapFreed = before.heap && after.heap ? Math.max(0, before.heap.usedMb - after.heap.usedMb) : 0;
  const parts = [];
  if (unloaded) parts.push(`${T("ปิดโมเดลที่ค้างในหน่วยความจำ")} ${unloaded}`);
  if (nativeResult?.closed) parts.push(`${T("ปิดแอปที่ค้างเบื้องหลัง")} ${nativeResult.closed}`);
  if (sysFreed) parts.push(`${T("แรมว่างเพิ่ม")} ${mb(sysFreed / 1048576)}`);
  else if (heapFreed > 1) parts.push(`${T("คืนหน่วยความจำของแอป")} ${mb(heapFreed)}`);
  const text = parts.join(" · ") || T("หน่วยความจำว่างอยู่แล้ว — ไม่มีอะไรต้องปล่อย");
  log(auto ? "AUTO · ล้างแรม" : "ล้างแรม", text);
  return text;
}
async function cleanApp({ auto = false } = {}) {
  let freed = await clearLeftovers(await appLeftovers());
  freed += Number((await nativeJson("careCleanOwn"))?.freed || 0);
  const text = freed > 0 ? `${T("ล้างแล้ว")} ${mb(freed / 1048576)}` : T("ไม่มีแคชหรือไฟล์ขยะของแอปให้ล้าง");
  log(auto ? "AUTO · ล้างแคช" : "ล้างแคช", text);
  return text;
}
let lastScan = null;
async function securityScan({ auto = false } = {}) {
  const result = await nativeJson("careSecurity");
  if (!result) return { text: T("การตรวจไวรัสและมัลแวร์ต้องใช้แอป Android (ในเบราว์เซอร์ ตรวจได้แค่ว่าแอปนี้เปิดจากเว็บที่ปลอดภัย)"), result: null };
  lastScan = { ...result, at: Date.now() };
  const high = (result.risks || []).filter((r) => r.level === "high");
  const text = `${T("ตรวจแล้ว")} ${result.checkedApps || 0} ${T("แอป")} · ${T("เสี่ยงสูง")} ${high.length} · ${T("ควรดู")} ${(result.risks || []).length - high.length}`;
  log(auto ? "AUTO · ตรวจไวรัสและมัลแวร์" : "ตรวจไวรัสและมัลแวร์", text);
  if (high.length) await alertPhone(T("พบความเสี่ยงในมือถือ"), high.slice(0, 2).map((r) => `${r.app || ""} ${T(r.label)}`.trim()).join(" · "), `risk:${high.map((r) => r.kind + r.app).join(",")}`);
  return { text, result };
}

/* ------------------------------------------------------------------ AUTO (each section has its own switch) */
export function autoSettings() { return read(AUTO_KEY, AUTO_DEFAULTS); }
function saveAuto(patch) {
  const next = { ...autoSettings(), ...patch };
  write(AUTO_KEY, next);
  if (has("careSetAuto")) {
    try { native().careSetAuto(JSON.stringify({ ...next, enabled: entitled() && (next.junk || next.protect || next.cool || next.battery) })); } catch { /* old app */ }
  }
  schedule();
  return next;
}
const lastAuto = {};
const due = (key, ms = 5 * 60 * 1000) => { const now = Date.now(); if (lastAuto[key] && now - lastAuto[key] < ms) return false; lastAuto[key] = now; return true; };
function levelForTemp(temp, limit) {
  if (temp < limit - 4) return "normal";
  if (temp < limit - 2) return "cool1";
  if (temp < limit) return "cool2";
  if (temp < limit + 3) return "cool3";
  return "cool4";
}
async function autoTick() {
  const a = autoSettings();
  if (!entitled() || document.hidden || !(a.junk || a.protect || a.cool || a.battery)) return;
  const m = await measure();
  const ramFree = m.ram?.total ? pct(m.ram.avail, m.ram.total) : null;
  const storeFree = m.storage?.total ? pct(m.storage.free, m.storage.total) : null;
  const temp = m.battery?.tempC ?? null;
  if (a.junk) {
    if (ramFree !== null && ramFree < a.ramPct && due("ram")) {
      await freeMemory({ auto: true });
      if (ramFree < Math.max(5, a.ramPct / 2)) await alertPhone(T("แรมใกล้เต็ม"), `${T("เหลือว่าง")} ${ramFree}%`, "ram");
    }
    if (storeFree !== null && storeFree < a.storePct && due("store")) {
      await cleanApp({ auto: true });
      await alertPhone(T("พื้นที่เก็บใกล้เต็ม"), `${T("เหลือว่าง")} ${storeFree}%`, "store");
    }
  }
  if (a.cool && temp !== null && due("cool", 60 * 1000)) {
    const level = levelForTemp(temp, a.tempC);
    if (level !== careMode() && careMode() !== "boost") setMode(level, "auto");
    if (temp >= a.tempC + 3) await alertPhone(T("มือถือร้อนมาก"), `${temp.toFixed(1)} °C — ${T("เปลี่ยนเป็นเย็นสูงสุดแล้ว")}`, "hot");
  }
  if (a.battery && m.battery) {
    if (m.battery.charging && temp !== null && temp >= a.chargeTempC) await alertPhone(T("ชาร์จแล้วเครื่องร้อน"), `${temp.toFixed(1)} °C · ${T("ถอดสายหรือใช้หัวชาร์จที่เบาลง")}`, "charge-hot");
    if (!m.battery.charging && m.battery.level != null && m.battery.level <= 15) await alertPhone(T("แบตเตอรี่ใกล้หมด"), `${m.battery.level}%`, "battery-low");
  }
  if (a.protect && due("protect", 30 * 60 * 1000)) await securityScan({ auto: true });
  if (!$('[data-pane="care"]').hidden) { renderDials(m); renderLog(); }
}
function schedule() {
  clearInterval(timer);
  const a = autoSettings();
  if (a.junk || a.protect || a.cool || a.battery) timer = setInterval(() => void autoTick(), 30 * 1000);
}

/* ------------------------------------------------------------------ the dials (a car's dashboard, as in games) */
function dial({ label, value, text, unit = "", sub = "", min = 0, max = 100, warn = 70, hot = 88, reverse = false }) {
  const v = Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : min;
  const f = (v - min) / (max - min || 1);
  const A0 = -120;
  const A1 = 120;
  const angle = A0 + (A1 - A0) * f;
  const R = 46;
  const point = (deg, r = R) => { const rad = ((deg - 90) * Math.PI) / 180; return [60 + r * Math.cos(rad), 60 + r * Math.sin(rad)]; };
  const arc = (a, b, r = R) => { const [x1, y1] = point(a, r); const [x2, y2] = point(b, r); return `M${x1.toFixed(1)} ${y1.toFixed(1)} A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`; };
  const clamp = (p) => Math.max(min, Math.min(max, p));
  const zoneAt = (p) => A0 + (A1 - A0) * ((clamp(p) - min) / (max - min || 1));
  // Low is bad for a battery (reverse), high is bad for heat and fullness.
  const zones = (reverse
    ? [[min, hot, "z-hot"], [hot, warn, "z-warm"], [warn, max, "z-ok"]]
    : [[min, warn, "z-ok"], [warn, hot, "z-warm"], [hot, max, "z-hot"]]).filter(([a, b]) => clamp(b) > clamp(a));
  const ticks = Array.from({ length: 11 }, (_, k) => { const a = A0 + ((A1 - A0) * k) / 10; const [x1, y1] = point(a, R - 7); const [x2, y2] = point(a, R - (k % 5 ? 11 : 14)); return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`; }).join("");
  const level = reverse ? (v <= hot ? "hot" : v <= warn ? "warm" : "ok") : (v >= hot ? "hot" : v >= warn ? "warm" : "ok");
  return `<div class="dial lv-${level}" role="img" aria-label="${esc(`${label} ${text ?? v}${unit}`)}">
    <svg viewBox="0 0 120 104" aria-hidden="true"><path class="track" d="${arc(A0, A1)}"/>${zones.map(([a, b, cls]) => `<path class="${cls}" d="${arc(zoneAt(a), zoneAt(b))}"/>`).join("")}<path class="glow" d="${arc(A0, Math.max(A0 + 0.5, angle), R - 9)}"/><g class="ticks">${ticks}</g><g class="needle" style="transform: rotate(${angle.toFixed(1)}deg)"><path d="M60 60 L58 52 L60 20 L62 52 Z"/></g><circle class="hub" cx="60" cy="60" r="5"/></svg>
    <b class="dial-value">${esc(text ?? String(Math.round(v)))}<small>${esc(unit)}</small></b><span class="dial-label">${esc(label)}</span>${sub ? `<small class="dial-sub">${esc(sub)}</small>` : ""}</div>`;
}
function renderDials(m) {
  const box = $("#careDials");
  if (!box) return;
  const out = [];
  if (m.ram?.total) out.push(dial({ label: T("แรมที่ใช้"), value: 100 - pct(m.ram.avail, m.ram.total), unit: "%", sub: `${T("ว่าง")} ${mb(m.ram.avail / 1048576)} / ${mb(m.ram.total / 1048576)}` }));
  else out.push(dial({ label: T("แรมของแอปนี้"), value: m.heap ? m.heap.usedMb : 0, text: m.heap ? String(Math.round(m.heap.usedMb)) : "—", unit: "MB", max: m.heap ? Math.max(256, m.heap.limitMb / 4) : 256, sub: m.deviceMemory ? `${T("เครื่องนี้มีแรมประมาณ")} ${m.deviceMemory} GB` : "" }));
  if (m.storage?.total) out.push(dial({ label: T("พื้นที่ที่ใช้"), value: 100 - pct(m.storage.free, m.storage.total), unit: "%", sub: `${T("ว่าง")} ${mb(m.storage.free / 1048576)}` }));
  else if (m.appStore) out.push(dial({ label: T("พื้นที่ของแอปนี้"), value: pct(m.appStore.usedMb, m.appStore.quotaMb), text: mb(m.appStore.usedMb), sub: `${T("ใช้ได้ถึง")} ${mb(m.appStore.quotaMb)}` }));
  const temp = m.cpu?.tempC ?? m.battery?.tempC;
  if (temp != null) out.push(dial({ label: m.cpu?.tempC != null ? T("ความร้อนซีพียู") : T("ความร้อน (แบตเตอรี่)"), value: temp, text: temp.toFixed(1), unit: "°C", min: 20, max: 60, warn: 40, hot: 45, sub: m.thermal?.label ? T(m.thermal.label) : "" }));
  if (m.battery?.level != null) out.push(dial({ label: T("แบตเตอรี่"), value: m.battery.level, unit: "%", warn: 30, hot: 15, reverse: true, sub: m.battery.charging ? T("กำลังชาร์จ") : T("ไม่ได้ชาร์จ") }));
  if (m.battery?.watts != null) out.push(dial({ label: T("ไฟเข้า"), value: m.battery.watts, text: m.battery.watts.toFixed(1), unit: "W", max: Math.max(30, Math.ceil(m.battery.watts / 10) * 10), warn: 999, hot: 999, sub: m.battery.charging ? `${(m.battery.volts || 0).toFixed(2)} V · ${Math.round(m.battery.amps * 1000 || 0)} mA` : T("ไม่ได้ชาร์จ") }));
  if (m.cpu?.mhzNow) out.push(dial({ label: T("ความเร็วซีพียู"), value: pct(m.cpu.mhzNow, m.cpu.mhzMax || m.cpu.mhzNow), text: String(Math.round(m.cpu.mhzNow)), unit: "MHz", sub: `${m.cpu.cores} ${T("คอร์")}` }));
  else if (m.cpu?.cores) out.push(dial({ label: T("ซีพียู"), value: 0, text: String(m.cpu.cores), unit: T("คอร์"), sub: "" }));
  box.innerHTML = out.join("");
  // Fans (gaming phones with a cooler): only when the phone shows one.
  const fans = m.fans || [];
  const fanBox = $("#careFans");
  if (fanBox) fanBox.innerHTML = fans.length ? fans.map((f) => `<div class="fan-row"><span class="fan ${f.state > 0 ? "spin" : ""}"></span><b>${esc(f.type)}</b><small>${f.state > 0 ? `${T("หมุน")} ${f.state}/${f.max}` : T("หยุด")}</small></div>`).join("") : `<p class="hint">${esc(m.native ? T("เครื่องนี้ไม่มีพัดลม (หรือไม่เปิดให้แอปอ่าน)") : T("ดูพัดลมได้ในแอป Android"))}</p>`;
  const bat = $("#careBattery");
  if (bat) {
    const b = m.battery || {};
    const rows = [
      [T("แบตเตอรี่"), b.level != null ? `${b.level}%` : "—"],
      [T("สถานะ"), b.charging ? `${T("กำลังชาร์จ")}${b.plug ? ` · ${T(b.plug)}` : ""}` : b.full ? T("เต็มแล้ว") : T("ไม่ได้ชาร์จ")],
      [T("ไฟเข้า"), b.watts != null ? `${b.watts.toFixed(1)} W (${(b.volts || 0).toFixed(2)} V × ${Math.round((b.amps || 0) * 1000)} mA)` : m.native ? "—" : T("ดูได้ในแอป Android")],
      [T("อุณหภูมิแบต"), b.tempC != null ? `${b.tempC.toFixed(1)} °C` : "—"],
      [T("สุขภาพแบต"), b.health ? T(b.health) : "—"],
      [T("รอบการชาร์จ"), b.cycles != null ? String(b.cycles) : "—"],
    ];
    bat.innerHTML = rows.map(([k, v]) => `<div class="kv"><small>${esc(k)}</small><b>${esc(v)}</b></div>`).join("");
  }
}

/* ------------------------------------------------------------------ the page */
function planHtml(s) {
  const price = s?.offer ? `${Number(s.offer.monthlyPrice).toLocaleString(LOCALE)} ${s.offer.currency === "THB" ? T("บาท") : s.offer.currency}/${T("เดือน")}` : `39 ${T("บาท")}/${T("เดือน")}`;
  const features = `<ul class="plan-list"><li>${esc(T("ขยะและแรม + AUTO"))}</li><li>${esc(T("ป้องกันไวรัสและมัลแวร์ + AUTO"))}</li><li>${esc(T("ความเย็น 4 ระดับ และเร่งประสิทธิภาพสูงสุด + AUTO"))}</li><li>${esc(T("แบตเตอรี่ การชาร์จ วัตต์ + แจ้งเตือน"))}</li></ul>`;
  let action = "";
  if (s?.entitled) {
    const until = s.periodEnd ? new Date(s.periodEnd).toLocaleDateString(LOCALE) : "";
    action = `<div class="row"><span class="badge level-ok">${esc(T(s.access === "owner" ? "เจ้าของระบบ — ใช้ได้ทั้งหมด" : "สมัครแล้ว"))}</span>${until ? `<span class="hint">${esc(s.cancelAtPeriodEnd ? T("ใช้ได้ถึง") : T("ต่ออายุ"))} ${esc(until)}</span>` : ""}${s.offline ? `<span class="hint">${esc(T("ออฟไลน์ — ใช้สถานะล่าสุด"))}</span>` : ""}</div>${s.access !== "owner" && !s.cancelAtPeriodEnd && s.periodEnd ? `<button type="button" class="ghost small" data-care-cancel>${esc(T("ยกเลิกการต่ออายุ"))}</button>` : ""}`;
  } else if (s?.soon) action = `<p class="hint">${esc(T("ระบบสมัครบริการกำลังเปิดบนเซิร์ฟเวอร์ — ดูค่าต่างๆ ของเครื่องได้แล้ว ปุ่มทำความสะอาดจะใช้ได้เมื่อสมัครแล้ว"))}</p><button type="button" class="small" data-care-refresh>${esc(T("ตรวจอีกครั้ง"))}</button>`;
  else if (s?.signedIn === false) action = `<p class="hint">${esc(T("เข้าสู่ระบบบัญชี ADTRA ก่อน แล้วสมัครได้ทันที"))}</p><a class="btn primary" href="${esc(s.loginUrl || "/login/?next=./index.html%23care")}">${esc(T("เข้าสู่ระบบ"))}</a>`;
  else if (s?.offline) action = `<p class="hint">${esc(T("ต่ออินเทอร์เน็ตเพื่อตรวจการสมัคร"))}</p><button type="button" class="small" data-care-refresh>${esc(T("ตรวจอีกครั้ง"))}</button>`;
  else action = `${s?.account ? `<p class="hint">${esc(T("บัญชี"))}: ${esc(s.account)}</p>` : ""}<div class="row"><button type="button" class="primary" data-care-subscribe>${esc(T("สมัครบริการ"))} ${esc(price)}</button><button type="button" class="ghost small" data-care-refresh>${esc(T("ชำระแล้ว — ตรวจอีกครั้ง"))}</button></div><p class="hint">${esc(T("ชำระด้วยบัตรผ่าน Stripe · ยกเลิกเมื่อไรก็ได้"))}</p>`;
  return `<div class="plan-card"><div class="plan-head"><b>${esc(T("บริการดูแลมือถือ รายเดือน"))}</b><b class="price">${esc(price)}</b></div>${features}${action}</div>`;
}

export async function renderCare(refresh = false) {
  const s = await careStatus(refresh);
  $("#carePlan").innerHTML = planHtml(s);
  $("#careState").textContent = s?.entitled ? T("สมัครแล้ว") : T("ยังไม่ได้สมัคร");
  $("#careState").className = `badge ${s?.entitled ? "level-ok" : "level-slow"}`;
  if (!s?.entitled) $("#carePackages").open = true;
  const m = await measure();
  renderDials(m);
  const locked = !entitled();
  document.querySelectorAll('[data-pane="care"] [data-care-action]').forEach((b) => b.classList.toggle("locked", locked));
  document.querySelectorAll("[data-native-only]").forEach((el) => { el.hidden = !native(); });
  document.querySelectorAll("[data-web-only]").forEach((el) => { el.hidden = Boolean(native()); });
  if (native()) {
    $("#careAllFiles").hidden = m.allFiles !== false;
    $("#careKillNote").textContent = m.canCloseOthers ? T("Android รุ่นนี้ให้แอปปิดแอปอื่นที่ค้างเบื้องหลังได้") : T("Android 14 ขึ้นไปไม่ให้แอปใดปิดแอปอื่น — ปล่อยได้เฉพาะหน่วยความจำของแอปนี้");
    renderTrash();
  }
  const a = autoSettings();
  for (const key of ["junk", "protect", "cool", "battery"]) { const box = document.querySelector(`[data-auto="${key}"]`); if (box) box.checked = Boolean(a[key]); }
  $("#careNotify").checked = Boolean(a.notify);
  for (const [id, key, unit] of [["careRam", "ramPct", "%"], ["careStore", "storePct", "%"], ["careTemp", "tempC", " °C"], ["careChargeTemp", "chargeTempC", " °C"]]) {
    $(`#${id}`).value = a[key];
    $(`#${id}Out`).textContent = `${a[key]}${unit}`;
  }
  const mode = careMode();
  $("#careModes").innerHTML = MODES.map(([id, name, what]) => `<button type="button" class="mode ${id === mode ? "on" : ""} m-${id}" data-care-mode="${id}"><b>${esc(T(name))}</b><small>${esc(T(what))}</small></button>`).join("");
  $("#careModeNow").textContent = `${T("ตอนนี้")}: ${T(MODES.find(([id]) => id === mode)?.[1] || "ปกติ")}${read(MODE_KEY, {}).by === "auto" ? ` (AUTO)` : ""}`;
  renderScan();
  renderLog();
}
function renderScan() {
  const box = $("#careScan");
  if (!box) return;
  if (!lastScan) { box.innerHTML = `<p class="hint">${esc(T(native() ? "ยังไม่ได้ตรวจ — กด “ตรวจเครื่องตอนนี้”" : "การตรวจไวรัสและมัลแวร์ต้องใช้แอป Android (ในเบราว์เซอร์ ตรวจได้แค่ว่าแอปนี้เปิดจากเว็บที่ปลอดภัย)"))}</p>`; return; }
  const risks = lastScan.risks || [];
  box.innerHTML = `<div class="scan-sum ${risks.some((r) => r.level === "high") ? "bad" : risks.length ? "warn" : "good"}"><b>${esc(risks.some((r) => r.level === "high") ? T("พบความเสี่ยงสูง") : risks.length ? T("มีจุดที่ควรดู") : T("ไม่พบความเสี่ยงที่ตรวจได้"))}</b><small>${esc(T("ตรวจแล้ว"))} ${lastScan.checkedApps || 0} ${esc(T("แอป"))} · ${esc(new Date(lastScan.at).toLocaleTimeString(LOCALE))}</small></div>`
    + risks.slice(0, 40).map((r) => `<div class="risk lv-${esc(r.level)}"><span class="dot"></span><div><b>${esc(r.app ? `${r.app}` : T(r.label))}</b><small>${esc(r.app ? T(r.label) : "")}${r.why ? ` · ${esc(String(r.why).split(" · ").map((w) => T(w)).join(" · "))}` : ""}</small></div>${r.pkg ? `<button type="button" class="tiny" data-care-appinfo="${esc(r.pkg)}">${esc(T("ดูแอป"))}</button>` : r.fix ? `<button type="button" class="tiny" data-care-fix="${esc(r.fix)}">${esc(T("แก้ไข"))}</button>` : ""}</div>`).join("")
    + `<p class="hint">${esc(T("นี่คือการตรวจจุดเสี่ยงที่มัลแวร์บนมือถือมักใช้ ไม่ใช่ฐานข้อมูลไวรัส — แอปที่ถูกทำเครื่องหมายไม่ได้แปลว่าเป็นไวรัสเสมอ ถ้าไม่รู้จักแอปไหน ให้ถอนการติดตั้ง"))}</p>`;
}
async function renderLog() {
  const logRows = read(LOG_KEY, { rows: [] }).rows || [];
  const bg = (await nativeJson("careLog"))?.rows || [];
  const all = [...logRows, ...bg.map((r) => ({ ...r, what: `${r.what} (${T("เบื้องหลัง")})` }))].sort((x, y) => y.at - x.at).slice(0, 30);
  $("#careLog").innerHTML = all.length ? all.map((r) => `<div class="log-row"><small>${esc(new Date(r.at).toLocaleString(LOCALE, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }))}</small><b>${esc(T(r.what.replace(/ \(.+\)$/, "")))}${/\(.+\)$/.test(r.what) ? ` ${esc(/\(.+\)$/.exec(r.what)[0])}` : ""}</b><span>${esc(r.detail)}</span></div>`).join("") : `<p class="hint">${esc(T("ยังไม่มีประวัติ"))}</p>`;
}

/* ------------------------------------------------------------------ junk files and the trash (Android app) */
let junk = [];
function renderJunk() {
  const box = $("#careJunk");
  if (!junk.length) { box.innerHTML = `<p class="hint">${esc(T("ไม่พบไฟล์ขยะ"))}</p>`; return; }
  const groups = { thumbs: "แคชภาพย่อ (สร้างใหม่เองได้)", partial: "ไฟล์ดาวน์โหลดไม่เสร็จ", temp: "ไฟล์ชั่วคราว", installer: "ไฟล์ติดตั้ง APK (เลือกเองเท่านั้น)" };
  box.innerHTML = Object.entries(groups).map(([cat, label]) => {
    const items = junk.filter((j) => j.category === cat);
    if (!items.length) return "";
    const total = items.reduce((a, j) => a + j.bytes, 0);
    return `<details class="junk-group" ${cat === "installer" ? "" : "open"}><summary><label><input type="checkbox" data-junk-all="${cat}" ${cat === "installer" ? "" : "checked"} /> ${esc(T(label))}</label><small>${items.length} · ${mb(total / 1048576)}</small></summary>${items.slice(0, 200).map((j) => `<label class="junk-row"><input type="checkbox" data-junk="${esc(j.path)}" data-cat="${cat}" ${cat === "installer" ? "" : "checked"} /><span>${esc(j.path)}</span><small>${mb(j.bytes / 1048576)}</small></label>`).join("")}</details>`;
  }).join("") + `<div class="row"><button type="button" class="primary" data-care-trash>${esc(T("ย้ายไปถังขยะ (กู้คืนได้ 7 วัน)"))}</button></div>`;
}
async function renderTrash() {
  const rows = (await nativeJson("careTrashList"))?.rows || [];
  $("#careTrash").innerHTML = rows.length
    ? `<p class="hint">${rows.length} ${esc(T("ไฟล์"))} · ${mb(rows.reduce((a, r) => a + (r.bytes || 0), 0) / 1048576)} · ${esc(T("ลบถาวรเองหลัง 7 วัน"))}</p>${rows.slice(0, 60).map((r) => `<div class="junk-row"><span>${esc(r.from)}</span><button type="button" class="tiny" data-care-restore="${esc(r.id)}">${esc(T("กู้คืน"))}</button></div>`).join("")}<div class="row"><button type="button" class="ghost danger small" data-care-empty>${esc(T("ลบถาวรตอนนี้"))}</button></div>`
    : `<p class="hint">${esc(T("ถังขยะว่าง"))}</p>`;
}

/** Wires the page: deps = { toast, unloadModels({keepBusy}), pauseAvatar(), loadedModels(), busyModels(), onMode(mode) }. */
export function initCare(d) {
  deps = d;
  const pane = $('[data-pane="care"]');
  pane.addEventListener("click", async (event) => {
    const t = event.target.closest("button, a");
    if (!t) return;
    if (t.dataset.careSubscribe !== undefined) return void subscribe();
    if (t.dataset.careRefresh !== undefined) return void renderCare(true);
    if (t.dataset.careCancel !== undefined) return void cancelRenewal();
    if (t.dataset.careAppinfo) { if (has("careOpenApp")) native().careOpenApp(t.dataset.careAppinfo); return; }
    if (t.dataset.careFix) { if (has("careOpenSettings")) native().careOpenSettings(t.dataset.careFix); return; }
    const action = t.dataset.careAction || t.dataset.careMode && "mode" || (t.dataset.careTrash !== undefined ? "trash" : t.dataset.careRestore ? "restore" : t.dataset.careEmpty !== undefined ? "empty" : "");
    if (!action) return;
    if (!entitled() && action !== "notify") {
      deps.toast?.(T("สมัครบริการดูแลมือถือก่อน จึงจะกดล้างได้"), "warn");
      $("#carePackages").open = true;
      $("#carePackages").scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    t.disabled = true;
    const note = t.closest(".care-sec")?.querySelector(".care-result") || $("#careResult");
    note.textContent = T("กำลังทำ…");
    try {
      if (action === "mode") { setMode(t.dataset.careMode); note.textContent = `${T("ตอนนี้")}: ${T(MODES.find(([id]) => id === t.dataset.careMode)?.[1] || "")}`; await renderCare(); }
      if (action === "ram") note.textContent = await freeMemory();
      if (action === "clean") note.textContent = await cleanApp();
      if (action === "saver") { if (has("careOpenSettings")) native().careOpenSettings("battery_saver"); note.textContent = T("เปิดหน้าโหมดประหยัดแบตของ Android แล้ว"); }
      if (action === "scan-security") { const r = await securityScan(); note.textContent = r.text; renderScan(); }
      if (action === "allcache") {
        const how = await native()?.careClearAllCaches?.();
        note.textContent = how === "system" ? T("เปิดหน้าล้างแคชของ Android แล้ว — กดยืนยันในหน้านั้น (ล้างแค่แคช ไม่ลบไฟล์หรือข้อมูลแอป)") : T("เปิดหน้าพื้นที่เก็บของ Android แล้ว");
        log("ล้างแคชทุกแอป", how || "");
      }
      if (action === "allfiles") { native()?.careAskAllFiles?.(); note.textContent = T("เปิด “อนุญาตให้จัดการไฟล์ทั้งหมด” → เลือก ADTRA AI แล้วกลับมาที่แอป"); }
      if (action === "scan") {
        const result = await nativeJson("careScan") || { items: [] };
        if (result.needsPermission) { note.textContent = T("ต้องอนุญาตให้จัดการไฟล์ก่อน จึงจะหาไฟล์ขยะได้"); $("#careAllFiles").hidden = false; }
        else { junk = result.items || []; renderJunk(); note.textContent = `${T("พบ")} ${junk.length} ${T("ไฟล์")} · ${mb(junk.reduce((a, j) => a + j.bytes, 0) / 1048576)}`; }
      }
      if (action === "trash") {
        const paths = [...pane.querySelectorAll("[data-junk]:checked")].map((c) => c.dataset.junk);
        if (!paths.length) { note.textContent = T("ยังไม่ได้เลือกไฟล์"); return; }
        const result = await nativeJson("careTrash", JSON.stringify(paths)) || {};
        note.textContent = `${T("ย้ายไปถังขยะแล้ว")} ${result.moved || 0} ${T("ไฟล์")} · ${mb((result.bytes || 0) / 1048576)}${result.skipped ? ` · ${T("ข้าม")} ${result.skipped}` : ""}`;
        log("ย้ายไฟล์ขยะไปถังขยะ", note.textContent);
        junk = junk.filter((j) => !paths.includes(j.path));
        renderJunk();
        renderTrash();
      }
      if (action === "restore") { const r = await nativeJson("careRestore", t.dataset.careRestore); note.textContent = r?.ok ? T("กู้คืนแล้ว") : T("กู้คืนไม่ได้ — ไฟล์เดิมอาจถูกสร้างใหม่แล้ว"); renderTrash(); }
      if (action === "empty") {
        if (!confirm(T("ลบไฟล์ในถังขยะถาวร? กู้คืนไม่ได้อีก"))) return;
        const r = await nativeJson("careEmptyTrash", 0) || {};
        note.textContent = `${T("ลบถาวรแล้ว")} ${r.deleted || 0} ${T("ไฟล์")} · ${mb((r.bytes || 0) / 1048576)}`;
        log("ล้างถังขยะ", note.textContent);
        renderTrash();
      }
      renderDials(await measure());
      renderLog();
    } catch (error) {
      note.textContent = String(error?.message || error);
    } finally {
      t.disabled = false;
    }
  });
  pane.addEventListener("change", async (event) => {
    const all = event.target.closest("[data-junk-all]");
    if (all) pane.querySelectorAll(`[data-junk][data-cat="${all.dataset.junkAll}"]`).forEach((c) => { c.checked = all.checked; });
    const auto = event.target.closest("[data-auto]");
    if (auto) {
      if (auto.checked && !entitled()) { auto.checked = false; deps.toast?.(T("สมัครบริการดูแลมือถือก่อน จึงจะเปิด AUTO ได้"), "warn"); $("#carePackages").open = true; return; }
      saveAuto({ [auto.dataset.auto]: auto.checked });
      if (auto.checked) await askNotify();
      deps.toast?.(`${T("AUTO")} ${T(auto.dataset.autoName || "")}: ${auto.checked ? T("เปิดแล้ว") : T("ปิดแล้ว")}`, "good");
      if (auto.checked) void autoTick();
    }
    if (event.target.id === "careNotify") { saveAuto({ notify: event.target.checked }); if (event.target.checked) await askNotify(); }
  });
  pane.addEventListener("input", (event) => {
    const map = { careRam: ["ramPct", "%"], careStore: ["storePct", "%"], careTemp: ["tempC", " °C"], careChargeTemp: ["chargeTempC", " °C"] };
    const hit = map[event.target.id];
    if (!hit) return;
    $(`#${event.target.id}Out`).textContent = `${event.target.value}${hit[1]}`;
    saveAuto({ [hit[0]]: Number(event.target.value) });
  });
  // Coming back from the payment page.
  const params = new URLSearchParams(location.search);
  if (params.get("product") === PRODUCT && params.get("payment") === "success") deps.toast?.(T("ชำระเงินแล้ว — กำลังเปิดบริการ"), "good");
  // A level chosen earlier is applied again (the Android app forgets it when it restarts).
  if (careMode() !== "normal" && has("careSetMode")) { try { native().careSetMode(careMode()); } catch { /* old app */ } }
  if (BUNDLED_ANDROID) {
    status = cachedCareStatus();
    schedule();
  } else {
    void careStatus(true).then(() => schedule());
  }
}
