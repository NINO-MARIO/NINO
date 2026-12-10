/* ADTRA ไมค์ 4.44.8 — the small screen a home-screen widget or shortcut opens: it listens at once,
   answers with the model on this phone, says the answer aloud and shows it. Nothing leaves the phone. */
import {
  T, translatePage, esc, $, prefs, byId, haveModels, savedDevice, probeGpu, startAi, friendlyLoadError,
  systemPrompt, recordSpeech, voicesReady, pickVoice, speakVoice, stopVoice, replyLang, langHint, LANG, installedSpeechModel,
  BUNDLED_ANDROID, refreshNativeProfile, runtimeMode, selectLocalChatModel,
  fitFor,
} from "../core.js?v=4.52.0";

const ai = startAi();
const params = new URLSearchParams(location.search);
let busy = false;
let abort = null;

function toast(text) {
  const box = $("#toast");
  box.textContent = text;
  box.hidden = false;
  setTimeout(() => { box.hidden = true; }, 3800);
}
async function device() {
  const saved = savedDevice();
  if (saved) return saved;
  if (BUNDLED_ANDROID && window.adtraNative) return { quick: true, gpu: { ok: false, why: "native-first" } };
  const gpu = await probeGpu();
  delete gpu.adapter;
  return { quick: true, gpu };
}
function state(text, orb = "idle") {
  $("#wState").textContent = T(text);
  $("#wOrb").dataset.state = orb;
}
function needModels(kind) {
  const label = kind === "ear" ? "ต้องมีโมเดลฟังเสียง" : "ต้องมีโมเดลแชท";
  $("#wAnswer").innerHTML = `<b>${esc(T(label))}</b><p><a class="btn primary" href="./index.html?kind=${kind}#models">${esc(T("โมเดล"))}</a></p>`;
}
function cloudInFullApp() {
  $("#wAnswer").innerHTML = `<b>${esc(T("ใช้แชทออนไลน์ในหน้าเต็ม"))}</b><a class="btn primary" href="./index.html">${esc(T("เปิดหน้าเต็ม"))}</a>`;
}

function localChat(question) {
  const preferred = byId(prefs().chatModel);
  const device = savedDevice();
  const record = preferred && haveModels()[preferred.id];
  if (preferred?.kind === "chat" && record && !record.unstable) {
    const fit = fitFor(preferred, device);
    if (fit.level !== "no" && !["FAILED", "OUT_OF_MEMORY"].includes(fit.state)) return preferred;
  }
  return selectLocalChatModel({ lang: question ? replyLang(question) : LANG, device });
}

async function answer(question) {
  if (runtimeMode() === "CLOUD_ONLY") return cloudInFullApp();
  const p = prefs();
  const chat = localChat(question);
  if (!chat) return needModels("chat");
  const lang = replyLang(question);
  const signal = abort?.signal;
  $("#wAnswer").innerHTML = `<span class="you">${esc(question)}</span><span id="wText"><span class="typing"><i></i><i></i><i></i></span></span>`;
  state("กำลังคิด…", "think");
  await ai.ensure(chat, await device());
  signal?.throwIfAborted();
  const out = await ai.request({
    type: "chat", key: chat.id, maxTokens: 220, temperature: 0.7, thinks: Boolean(chat.thinks),
    lang,
    messages: [{ role: "system", content: systemPrompt("chat", { spoken: true, lang }) }, { role: "user", content: `${question}\n\n${langHint(lang)}` }],
  }, (msg) => { if (msg.type === "text") $("#wText").textContent = msg.text; });
  signal?.throwIfAborted();
  const text = out.text || "…";
  $("#wText").textContent = text;
  try { localStorage.setItem("adtra.phone.last.v1", JSON.stringify({ text: text.slice(0, 400), at: Date.now() })); } catch { /* private mode */ }
  window.ADTRAPhone?.setWidget?.(JSON.stringify({ name: p.aiName, text: text.slice(0, 180) }));
  const voices = await voicesReady();
  signal?.throwIfAborted();
  const voice = pickVoice(runtimeMode() === "LOCAL_ONLY" || !navigator.onLine ? voices.filter((entry) => entry.localService) : voices, lang, p.voice);
  if (voice && out.text) {
    state("กำลังพูด…", "speak");
    await speakVoice(text.replace(/[*#`_>|]/g, " "), voice, { rate: p.rate || 1 });
  }
}

async function listenOnce() {
  if (busy) { abort?.abort(); void stopVoice(); void ai.stop(); return; }
  if (runtimeMode() === "CLOUD_ONLY") return cloudInFullApp();
  busy = true;
  abort = new AbortController();
  try {
    const dev = await device();
    const ear = installedSpeechModel(prefs().replyLang || "auto", dev);
    if (!ear) return needModels("ear");
    if (!localChat()) return needModels("chat");
    abort.signal.throwIfAborted();
    state("กำลังฟัง…", "listen");
    const [{ audio, heard }] = await Promise.all([
      recordSpeech({ signal: abort.signal, onLevel: (level) => $("#wOrb").style.setProperty("--level", level.toFixed(2)) }),
      ai.ensure(ear, dev),
    ]);
    if (!heard || audio.length < 4000) throw new Error(T("ไม่ได้ยินเสียง ลองใหม่อีกครั้ง"));
    state("กำลังคิด…", "think");
    abort.signal.throwIfAborted();
    const { text } = await ai.request({ type: "listen", key: ear.id, audio, auto: true });
    if (text) await answer(text);
  } catch (error) {
    if (!abort.signal.aborted) toast(friendlyLoadError(error));
  } finally {
    busy = false;
    abort.abort();
    abort = null;
    state("แตะเพื่อพูด");
  }
}

$("#wOrb").addEventListener("click", () => void listenOnce());
$("#wForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = $("#wInput").value.trim();
  if (!text || busy) return;
  $("#wInput").value = "";
  busy = true;
  abort = new AbortController();
  try { await answer(text); } catch (error) { if (!abort.signal.aborted) toast(friendlyLoadError(error)); }
  finally { busy = false; abort = null; state("แตะเพื่อพูด"); }
});

translatePage();
$("#wName").textContent = prefs().aiName || "ADTRA";
try {
  const last = JSON.parse(localStorage.getItem("adtra.phone.last.v1") || "null");
  if (last?.text) $("#wAnswer").textContent = last.text;
} catch { /* nothing yet */ }
await refreshNativeProfile();
if (!BUNDLED_ANDROID && "serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("./sw.js?v=4.52.0", { scope: "./" }).catch(() => undefined);
const go = params.get("go");
if (go === "chat") $("#wInput").focus();
else if (go === "mic") setTimeout(() => void listenOnce(), 350);
window.adtraGo = (where) => { if (where === "mic") void listenOnce(); else $("#wInput").focus(); };
