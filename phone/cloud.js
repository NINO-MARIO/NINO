/* Optional user-owned cloud models.  Local models and the offline app never
   depend on this file's network requests.  API keys live in JS memory only. */
import { LANG, T, runtimeMode } from "./core.js?v=4.52.0";
const COPY = {
  th: { disconnected: "ยังไม่เชื่อมต่อ", connected: "เชื่อมต่อแล้ว · คีย์อยู่ในหน่วยความจำแท็บนี้จนกว่าจะปิด", checking: "กำลังตรวจคีย์", found: "เชื่อมต่อแล้ว · พบ", models: "โมเดล · คีย์ไม่ถูกบันทึก", enterKey: "วาง API key ของคุณ", changeKey: "เชื่อมต่อแล้ว · ใส่คีย์ใหม่เพื่อเปลี่ยน", custom: "กำหนดเอง", chosen: "เลือก", done: "แล้ว", offline: "โมเดลที่ใช้คีย์ต้องต่ออินเทอร์เน็ต", missingKey: "ยังไม่ได้ใส่คีย์", failed: "เชื่อมต่อผู้ให้บริการไม่สำเร็จ", stopped: "หยุดแล้ว", timeout: "รอผู้ให้บริการนานเกินไป" },
  en: { disconnected: "Not connected", connected: "Connected · key stays in this tab until it closes", checking: "Checking key for", found: "Connected · found", models: "models · key was not saved", enterKey: "Paste your API key", changeKey: "Connected · enter a new key to replace it", custom: "custom", chosen: "Selected", done: "", offline: "Keyed models need internet", missingKey: "No key entered for", failed: "Could not connect to provider", stopped: "Stopped", timeout: "Provider took too long" },
  zh: { disconnected: "未连接", connected: "已连接 · 密钥仅保留在此标签页内", checking: "正在验证密钥", found: "已连接 · 找到", models: "个模型 · 未保存密钥", enterKey: "粘贴您的 API 密钥", changeKey: "已连接 · 输入新密钥以替换", custom: "自定义", chosen: "已选择", done: "", offline: "使用密钥的模型需要联网", missingKey: "尚未输入密钥", failed: "无法连接提供商", stopped: "已停止", timeout: "等待提供商超时" },
  ja: { disconnected: "未接続", connected: "接続済み · キーはこのタブを閉じるまでのみ保持", checking: "キーを確認中", found: "接続済み ·", models: "モデル · キーは保存されません", enterKey: "API キーを貼り付け", changeKey: "接続済み · 新しいキーを入力して変更", custom: "カスタム", chosen: "選択しました", done: "", offline: "キーモデルにはインターネットが必要です", missingKey: "キーが未入力です", failed: "プロバイダーに接続できません", stopped: "停止しました", timeout: "プロバイダーの応答がタイムアウトしました" },
};
const tr = (key) => (COPY[LANG] || COPY.en)[key];
const ENDPOINT = "/api/adtra/v1/phone/byok/";
const MODEL_ID = /^[\w.:/+\-]{1,160}$/;
const PROVIDERS = {
  groq: { label: "Groq", chat: ["openai/gpt-oss-20b", "openai/gpt-oss-120b"], image: [] },
  cerebras: { label: "Cerebras", chat: ["gpt-oss-120b"], image: [] },
  mistral: { label: "Mistral", chat: ["mistral-small-latest", "mistral-large-latest"], image: [] },
  openai: { label: "OpenAI", chat: ["gpt-6-luna", "gpt-6.1-terra"], image: ["gpt-image-2.6-flare", "gpt-image-2.5-flare", "gpt-image-2.5-sunburst"] },
  gemini: { label: "Google Gemini", chat: ["gemini-3.8-flash"], image: ["gemini-3.1-flash-image"] },
  anthropic: { label: "Anthropic", chat: ["claude-haiku-5-5"], image: [] },
  openrouter: { label: "OpenRouter", chat: ["openai/gpt-oss-120b:free", "openai/gpt-oss-120b", "openai/gpt-oss-20b:free", "openai/gpt-oss-20b"], image: [] },
};
const GPT_OSS_IDS = new Set(["openai/gpt-oss-120b", "gpt-oss-120b", "openai/gpt-oss-120b:free"]);
const keys = new Map();
const catalogs = new Map();
const selected = new Map();
const checks = new Map();
let csrfToken = "";
let inferenceActive = false;

export const cloudProviders = PROVIDERS;
export const cloudConnected = () => [...keys.keys()];
export const cloudLabel = (provider) => PROVIDERS[provider]?.label || provider;
export const cloudReference = (choice) => `cloud:${choice.provider}:${choice.model}`;
export function cloudChoice(reference, kind = "chat") {
  const [provider, ...parts] = reference.replace(/^cloud:/, "").split(":");
  if (!keys.has(provider)) return null;
  const favorite = selected.get(`${provider}:${kind}`);
  const model = parts.length ? parts.join(":") : favorite;
  const row = (catalogs.get(provider) || []).find((item) => item.id === model && item.kind === kind);
  return model && (row || model === favorite) ? { provider, model, kind, name: row?.name || model } : null;
}
export function cloudChatChoices(current) {
  return cloudConnected().flatMap((provider) => {
    const catalog = (catalogs.get(provider) || []).filter((row) => row.kind === "chat");
    const favorite = selected.get(`${provider}:chat`);
    const names = new Map(catalog.map((row) => [row.id, row.name || row.id]));
    if (favorite && !names.has(favorite)) names.set(favorite, favorite);
    const ids = [...new Set([current?.provider === provider ? current.model : null, favorite,
      ...PROVIDERS[provider].chat, ...names.keys()])].filter((id) => names.has(id)).slice(0, 12);
    return ids.map((model) => ({ provider, model, kind: "chat", name: names.get(model) }));
  });
}
export const gptOssChoices = (choices = cloudChatChoices()) => choices.filter((choice) => GPT_OSS_IDS.has(choice.model));
export const cloudModelName = (choice) => GPT_OSS_IDS.has(choice.model)
  ? `GPT-OSS-120B${choice.model.endsWith(":free") ? " · Free" : ""}` : choice.name;
export function cloudImageChoices() {
  return cloudConnected().map((provider) => cloudChoice(provider, "image")).filter(Boolean);
}
function notifyChange() { document.dispatchEvent(new CustomEvent("adtra-cloud-change")); }

async function csrf(signal) {
  if (csrfToken) return csrfToken;
  const response = await fetch("/api/aura/v1/csrf/", { signal, credentials: "same-origin", cache: "no-store", headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" } });
  if (!response.ok) throw new Error("เปิดการเชื่อมต่อคีย์ไม่ได้");
  const json = await response.json();
  csrfToken = String(json.csrfToken || "");
  if (!csrfToken) throw new Error("เปิดการเชื่อมต่อคีย์ไม่ได้");
  return csrfToken;
}
async function call(provider, payload, { signal, timeout = 90_000, key = keys.get(provider) } = {}) {
  if (!navigator.onLine) throw new Error(tr("offline"));
  if (!key) throw new Error(`${tr("missingKey")} ${cloudLabel(provider)}`);
  const inference = payload.action !== "models";
  if (inference && inferenceActive) throw new Error(T("เอนจินกำลังทำงานอื่น"));
  if (inference) inferenceActive = true;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const onAbort = () => controller.abort();
  signal?.addEventListener("abort", onAbort, { once: true });
  if (signal?.aborted) onAbort();
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST", credentials: "same-origin", cache: "no-store", signal: controller.signal,
      headers: { Accept: "application/json", "Content-Type": "application/json", "X-Requested-With": "XMLHttpRequest", "X-CSRFToken": await csrf(controller.signal) },
      body: JSON.stringify({ provider, key, ...payload }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.ok) throw new Error(LANG === "th" ? (result.message || `${tr("failed")} (${response.status})`) : `${tr("failed")} (${response.status})`);
    return result;
  } catch (error) {
    if (error?.name === "AbortError") throw new Error(signal?.aborted ? tr("stopped") : tr("timeout"));
    throw error;
  } finally {
    if (inference) inferenceActive = false;
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}
export async function cloudModels(provider, key) {
  if (!Object.hasOwn(PROVIDERS, provider)) throw new Error("ผู้ให้บริการไม่ถูกต้อง");
  if (!key?.trim()) throw new Error(tr("missingKey"));
  checks.get(provider)?.abort();
  const controller = new AbortController();
  checks.set(provider, controller);
  try {
    const result = await call(provider, { action: "models" }, { timeout: 20_000, key: key.trim(), signal: controller.signal });
    if (checks.get(provider) !== controller) throw new Error(tr("stopped"));
    const rows = Array.isArray(result.models) ? result.models.filter((row) => typeof row?.id === "string" && MODEL_ID.test(row.id) && ["chat", "image"].includes(row.kind)) : [];
    keys.set(provider, key.trim());
    catalogs.set(provider, rows);
    for (const kind of ["chat", "image"]) {
      const list = rows.filter((row) => row.kind === kind);
      const preferred = PROVIDERS[provider][kind].find((id) => list.some((row) => row.id === id));
      selected.delete(`${provider}:${kind}`);
      if (preferred || list[0]?.id) selected.set(`${provider}:${kind}`, preferred || list[0].id);
    }
    notifyChange();
    return rows;
  } finally {
    if (checks.get(provider) === controller) checks.delete(provider);
  }
}
export function cloudSelect(provider, kind, model) {
  if (!Object.hasOwn(PROVIDERS, provider) || !["chat", "image"].includes(kind) || !MODEL_ID.test(model)) throw new Error("ชื่อโมเดลไม่ถูกต้อง");
  if (kind === "image" && !["openai", "gemini"].includes(provider)) throw new Error("ผู้ให้บริการนี้ยังไม่รองรับสร้างรูปในแอป");
  selected.set(`${provider}:${kind}`, model);
  notifyChange();
}
export function cloudForget(provider) {
  checks.get(provider)?.abort();
  checks.delete(provider);
  keys.delete(provider);
  catalogs.delete(provider);
  notifyChange();
}
export async function cloudChat(choice, messages, { signal, maxTokens = 900 } = {}) {
  if (runtimeMode() === "LOCAL_ONLY") throw new Error(T("ในเครื่องเท่านั้น"));
  if (!choice) throw new Error("ยังไม่ได้เลือกโมเดลออนไลน์");
  const out = await call(choice.provider, { action: "chat", model: choice.model, messages, maxTokens }, { signal, timeout: 90_000 });
  return { text: out.text, model: `${cloudLabel(choice.provider)} · ${out.model}` };
}
export async function cloudImage(choice, prompt, { signal } = {}) {
  if (runtimeMode() === "LOCAL_ONLY") throw new Error(T("ในเครื่องเท่านั้น"));
  if (!choice) throw new Error("ยังไม่ได้เลือกโมเดลสร้างรูปออนไลน์");
  const out = await call(choice.provider, { action: "image", model: choice.model, prompt }, { signal, timeout: 120_000 });
  const binary = atob(out.image);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return { blob: new Blob([bytes], { type: out.mime || "image/png" }), model: `${cloudLabel(choice.provider)} · ${out.model}` };
}

/** Settings screen.  Never repopulates or saves the key field. */
export function initCloudSettings() {
  const provider = document.querySelector("#cloudProvider");
  const key = document.querySelector("#cloudKey");
  const status = document.querySelector("#cloudStatus");
  const chat = document.querySelector("#cloudChatModel");
  const image = document.querySelector("#cloudImageModel");
  const manual = document.querySelector("#cloudCustomModel");
  if (!provider || !key || !status || !chat || !image || !manual) return;
  const msg = (value, bad = false) => { status.textContent = value; status.classList.toggle("bad", bad); };
  const fill = (select, kind) => {
    const id = provider.value;
    const known = catalogs.get(id) || [];
    const all = keys.has(id) ? known.filter((row) => row.kind === kind)
      : PROVIDERS[id][kind].map((model) => ({ id: model, name: model, kind }));
    const seen = new Set();
    select.replaceChildren();
    for (const row of all) {
      if (seen.has(row.id)) continue;
      seen.add(row.id);
      const option = document.createElement("option");
      option.value = row.id;
      option.textContent = row.name;
      select.append(option);
    }
    const chosen = selected.get(`${id}:${kind}`);
    if (chosen && !seen.has(chosen)) {
      const option = document.createElement("option");
      option.value = chosen;
      option.textContent = `${chosen} · ${tr("custom")}`;
      select.prepend(option);
    }
    select.disabled = !keys.has(id) || !select.options.length;
    select.value = chosen || select.options[0]?.value || "";
  };
  const paint = () => {
    const id = provider.value;
    key.value = "";
    key.placeholder = keys.has(id) ? tr("changeKey") : tr("enterKey");
    fill(chat, "chat");
    fill(image, "image");
    msg(keys.has(id) ? `${cloudLabel(id)} ${tr("connected")}` : `${cloudLabel(id)} ${tr("disconnected")}`);
  };
  provider.addEventListener("change", paint);
  document.querySelector("#cloudConnect")?.addEventListener("click", async () => {
    const id = provider.value;
    msg(`${tr("checking")} ${cloudLabel(id)}…`);
    try {
      const models = await cloudModels(id, key.value);
      if (provider.value === id) {
        paint();
        msg(`${cloudLabel(id)} ${tr("found")} ${models.length} ${tr("models")}`);
      }
    } catch (error) { if (provider.value === id && error.message !== tr("stopped")) msg(String(error.message || error), true); }
  });
  document.querySelector("#cloudForget")?.addEventListener("click", () => { cloudForget(provider.value); paint(); });
  chat.addEventListener("change", () => cloudSelect(provider.value, "chat", chat.value));
  image.addEventListener("change", () => cloudSelect(provider.value, "image", image.value));
  document.querySelector("#cloudUseCustom")?.addEventListener("click", () => {
    try {
      cloudSelect(provider.value, document.querySelector("#cloudCustomKind")?.value || "chat", manual.value.trim());
      paint(); msg(`${tr("chosen")} ${manual.value.trim()} ${tr("done")}`.trim()); manual.value = "";
    } catch (error) { msg(String(error.message || error), true); }
  });
  paint();
}
