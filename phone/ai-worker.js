/* ADTRA AI บนมือถือ 4.44.8 — every model runs here, on the phone, in a worker so the page never stutters.
   Models are downloaded once from Hugging Face and kept in this browser's own storage (Cache Storage).
   Nothing the user says, writes or makes is sent anywhere: the only network traffic is the library and the model files.
   4.44.7: understanding pictures (Florence-2, SmolVLM), translation, picture tools (background, depth, ×2, objects),
   Moonshine and Whisper turbo hearing, and a natural English voice (Kokoro).
   4.44.8: "think harder" for Qwen3 (its own thinking mode), and hearing long recordings with the time of each line. */
const LIB = "./runtime/transformers/dist/transformers.min.js";
const KOKORO = "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js";

let T = null;
async function lib() {
  if (T) return T;
  T = await import(LIB);
  T.env.allowLocalModels = false;
  T.env.useBrowserCache = true;
  if (self.location.pathname.startsWith("./")) {
    T.env.backends.onnx.wasm.wasmPaths = new URL("./runtime/transformers/dist/", import.meta.url).href;
    T.env.localModelPath = new URL("./runtime/models/", import.meta.url).href;
  }
  try { T.env.backends.onnx.logLevel = "error"; } catch { /* older runtime */ }
  return T;
}

const loaded = new Map(); // key -> { kind, arch, repo, device, ... }
let stopper = null;
let stopRequested = false;
let activeLoads = 0;

const send = (message) => self.postMessage(message);
const finish = (id, data = {}) => send({ id, final: true, ...data });
const fail = (id, error) => send({ id, final: true, error: String(error?.message ?? error ?? "error") });

function progressFor(id, key) {
  const files = new Map();
  let last = 0;
  return (event) => {
    if (event.status === "progress" && event.file) {
      files.set(event.file, { loaded: event.loaded || 0, total: event.total || 0 });
    } else if (event.status === "done" && event.file) {
      const row = files.get(event.file);
      if (row) row.loaded = row.total;
    } else {
      return;
    }
    const now = Date.now();
    if (now - last < 200 && event.status === "progress") return;
    last = now;
    let got = 0;
    let all = 0;
    for (const row of files.values()) { got += row.loaded; all += row.total; }
    send({ id, type: "progress", key, loaded: got, total: all, file: event.file });
  };
}

async function load(id, { key, kind, arch, task, repo, dtype, device, threads = 0, localOnly = false }) {
  activeLoads += 1;
  try {
  const have = loaded.get(key);
  if (have && have.device === device && JSON.stringify(have.dtype) === JSON.stringify(dtype)) return finish(id, { type: "ready", key, device, cached: true });
  if (have) await unload(key);
  const t = await lib();
  t.env.allowLocalModels = localOnly;
  // The cooling level: fewer processor threads, less heat (takes effect for the processor runtime when it first starts).
  if (threads && device === "wasm") { try { t.env.backends.onnx.wasm.numThreads = threads; } catch { /* older runtime */ } }
  const options = { progress_callback: progressFor(id, key), local_files_only: localOnly };
  const started = performance.now();
  const row = { kind, arch, task, repo, device, dtype };
  try {
  if (kind === "chat") {
    row.tokenizer = await t.AutoTokenizer.from_pretrained(repo, options);
    row.model = await t.AutoModelForCausalLM.from_pretrained(repo, { ...options, dtype, device });
  } else if (kind === "ear") {
    row.asr = await t.pipeline("automatic-speech-recognition", repo, { ...options, dtype, device });
  } else if (kind === "image") {
    row.processor = await t.AutoProcessor.from_pretrained(repo, options);
    row.model = await t.MultiModalityCausalLM.from_pretrained(repo, {
      ...options,
      dtype,
      device: { prepare_inputs_embeds: "wasm", language_model: "webgpu", lm_head: "webgpu", gen_head: "webgpu", gen_img_embeds: "webgpu", image_decode: "webgpu" },
    });
  } else if (kind === "see") {
    row.processor = await t.AutoProcessor.from_pretrained(repo, options);
    if (arch === "florence") {
      row.tokenizer = await t.AutoTokenizer.from_pretrained(repo, options);
      row.model = await t.Florence2ForConditionalGeneration.from_pretrained(repo, { ...options, dtype, device });
    } else {
      row.model = await t.AutoModelForVision2Seq.from_pretrained(repo, { ...options, dtype, device });
    }
  } else if (kind === "translate") {
    row.pipe = await t.pipeline("translation", repo, { ...options, dtype, device });
  } else if (kind === "tool") {
    row.pipe = await t.pipeline(task, repo, { ...options, dtype, device });
  } else if (kind === "voice") {
    const { KokoroTTS } = await import(KOKORO);
    row.tts = await KokoroTTS.from_pretrained(repo, { ...options, dtype, device });
  } else {
    throw new Error("unknown model kind");
  }
  } catch (error) {
    // A failed GPU allocation may leave a partial model alive. Release it before a CPU retry.
    for (const part of [row.model, row.asr, row.pipe, row.tts]) {
      try { await part?.dispose?.(); } catch { /* partial model */ }
    }
    throw error;
  }
  loaded.set(key, row);
  return finish(id, { type: "ready", key, device, ms: Math.round(performance.now() - started) });
  } finally { activeLoads -= 1; }
}

async function unload(key) {
  const have = loaded.get(key);
  if (!have) return;
  loaded.delete(key);
  for (const part of [have.model, have.asr, have.pipe, have.tts]) {
    try { await part?.dispose?.(); } catch { /* already gone */ }
  }
}

/* Thinking models write <think>…</think> first; the person only ever sees the answer. A model whose template opens
   the <think> itself (DeepSeek-R1) streams only the closing tag: until it comes, nothing is shown. */
function visible(text, thinks = false) {
  let out = text.replace(/<think>[\s\S]*?<\/think>\s*/g, "");
  if (thinks && out.includes("</think>")) out = out.slice(out.lastIndexOf("</think>") + 8);
  else if (thinks && !text.includes("<think>")) return "";
  const open = out.indexOf("<think>");
  if (open >= 0) out = out.slice(0, open);
  return out.replace(/<\|[^|>]*\|>/g, "").replace(/<｜[^｜>]*｜>/g, "").trimStart();
}

/* An answer gone wrong: a short piece repeating to the end ("是以是以…"), or another script than the answer's language. */
function broken(text, lang, question = "") {
  if ((text.match(/\uFFFD/g) || []).length >= 2) return "garbage";
  // A casual greeting must not produce a stream of broken program identifiers (seen on unstable mobile GPU modes).
  if (/^(?:hi|hello|hey|สวัสดี|หวัดดี|你好|こんにちは)[\s!。！?？]*$/i.test(question.trim())
      && text.length > 90 && (text.match(/\b[A-Za-z]{2,}_[A-Za-z]{2,}\b/g) || []).length >= 2) return "garbage";
  const tail = text.slice(-260);
  const loop = tail.match(/([\s\S]{1,12}?)\1{11,}$/u);
  if (loop && /\p{L}/u.test(loop[1])) return "repeat";
  // 4.44.9: symbols and digits with hardly a letter (")%4/!(&!+.,#3.,#.!-1.%&…" from Qwen3 0.6B on a phone's
  // graphics chip). Tables and code are left alone: they have letters, or digits in rows.
  const dense = text.replace(/```[\s\S]*?```/g, "").replace(/[\s|:\-*#]/g, "");
  if (dense.length >= 40) {
    const lettersOnly = (dense.match(/\p{L}/gu) || []).length;
    const digits = (dense.match(/\p{N}/gu) || []).length;
    if (lettersOnly < dense.length * 0.25 && lettersOnly + digits < dense.length * 0.6) return "garbage";
  }
  const letters = text.replace(/[\s\d\p{P}\p{S}]/gu, "");
  if (letters.length < 40 || !lang) return "";
  const count = (re) => (letters.match(re) || []).length;
  const cjk = count(/[\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF]/g);
  const thai = count(/[\u0E00-\u0E7F]/g);
  const latin = count(/[A-Za-z\u00C0-\u024F]/g);
  if (lang === "th" && thai < letters.length * 0.2 && (cjk > letters.length * 0.35 || latin > letters.length * 0.65)) return "language";
  if (lang === "ko" && count(/[\uAC00-\uD7AF]/g) < letters.length * 0.2 && (latin + thai) > letters.length * 0.6) return "language";
  if (lang === "ja" && count(/[\u3040-\u30FF]/g) < letters.length * 0.08 && (latin + thai) > letters.length * 0.6) return "language";
  if (lang === "zh" && count(/[\u4E00-\u9FFF]/g) < letters.length * 0.2 && (latin + thai) > letters.length * 0.6) return "language";
  if (!["th", "zh", "ja", "ko"].includes(lang) && cjk > letters.length * 0.4) return "language";
  return "";
}

async function chat(id, { key, messages, question = "", maxTokens = 512, timeLimitMs = 90_000, temperature = 0.7, thinks: alwaysThinks = false, think = false, lang = "" }) {
  if (stopRequested) { stopRequested = false; return finish(id, { type: "done", text: "", stopped: true }); }
  const have = loaded.get(key);
  if (!have || have.kind !== "chat") throw new Error("model not loaded");
  const t = await lib();
  const { tokenizer, model } = have;
  // Qwen3 can think before it answers when asked to; DeepSeek-R1 always does. The thinking is never shown.
  const thinks = alwaysThinks || Boolean(think);
  const context = Math.min(model.config?.max_position_embeddings || 4096, have.device === "wasm" ? 2048 : 4096);
  if (messages.reduce((units, message) => units + message.content.length, 0) > context * 10) throw new Error("CONTEXT_OVERFLOW");
  const inputs = tokenizer.apply_chat_template(messages, { add_generation_prompt: true, return_dict: true, enable_thinking: Boolean(think) });
  const inputTokens = inputs.input_ids?.dims?.at(-1) ?? 0;
  if (inputTokens >= context - 8) throw new Error("CONTEXT_OVERFLOW");
  maxTokens = Math.min(maxTokens, context - inputTokens);
  let raw = "";
  let shown = "";
  let tokens = 0;
  let firstAt = 0;
  let lastSend = 0;
  let wrong = "";
  let limited = false;
  let checkedAt = 0;
  const started = performance.now();
  const flush = (force) => {
    if (wrong) return;
    const now = performance.now();
    if (!force && now - lastSend < 45) return;
    lastSend = now;
    const text = visible(raw, thinks);
    // Do not paint a malformed opening while the worker is still checking it.
    // Short healthy answers appear in full as soon as generation finishes.
    if (!force && text.length < 50) return;
    if (!force && /^(?:hi|hello|hey|สวัสดี|หวัดดี|你好|こんにちは)[\s!。！?？]*$/i.test(question.trim()) && text.length < 100) return;
    if (text !== shown) {
      shown = text;
      send({ id, type: "text", text });
    } else if (thinks && !text && raw) {
      send({ id, type: "thinking", chars: raw.length });
    }
  };
  const streamer = new t.TextStreamer(tokenizer, {
    skip_prompt: true,
    skip_special_tokens: !thinks,
    callback_function: (piece) => {
      raw += piece;
      if (!limited && performance.now() - started > timeLimitMs) { limited = true; stopper?.interrupt(); }
      if (!wrong && tokens - checkedAt >= 12) {
        checkedAt = tokens;
        wrong = broken(visible(raw, thinks), lang, question);
        if (wrong) stopper?.interrupt();
      }
      flush(false);
    },
    token_callback_function: () => { tokens += 1; if (!firstAt) firstAt = performance.now(); },
  });
  stopper = new t.InterruptableStoppingCriteria();
  try {
    await model.generate({
      ...inputs,
      max_new_tokens: thinks ? Math.max(maxTokens + 900, 1500) : maxTokens,
      do_sample: temperature > 0,
      temperature: Math.max(0.05, temperature),
      top_p: 0.9,
      repetition_penalty: 1.08,
      streamer,
      stopping_criteria: stopper,
    });
  } finally {
    stopper = null;
  }
  const seconds = (performance.now() - (firstAt || started)) / 1000;
  wrong ||= broken(visible(raw, thinks), lang, question);
  if (!wrong) flush(true);
  const stopped = stopRequested;
  stopRequested = false;
  return finish(id, {
    type: "done",
    broken: wrong,
    stopped,
    limited,
    text: visible(raw, thinks).trim() || (thinks ? visible(raw.replace(/^[\s\S]*<\/think>/, ""), false).trim() : ""),
    tokens,
    firstMs: Math.round((firstAt || performance.now()) - started),
    tps: tokens > 1 && seconds > 0 ? Math.round(((tokens - 1) / seconds) * 10) / 10 : 0,
  });
}

async function listen(id, { key, audio, language, task = "transcribe", timestamps = false, auto = false }) {
  const have = loaded.get(key);
  if (!have || have.kind !== "ear") throw new Error("model not loaded");
  const started = performance.now();
  const options = have.arch === "moonshine" ? {} : { ...(auto ? {} : { language: language || "thai" }), task: task === "translate" ? "translate" : "transcribe", chunk_length_s: 30, stride_length_s: 5, ...(timestamps ? { return_timestamps: true } : {}) };
  const out = await have.asr(audio, options);
  const one = Array.isArray(out) ? out[0] : out;
  const text = String(one?.text || "").trim();
  const chunks = Array.isArray(one?.chunks) ? one.chunks.map((c) => ({ text: String(c.text || ""), timestamp: Array.isArray(c.timestamp) ? c.timestamp : [0, null] })) : null;
  return finish(id, { type: "heard", text, chunks, ms: Math.round(performance.now() - started) });
}

async function draw(id, { key, prompt }) {
  const have = loaded.get(key);
  if (!have || have.kind !== "image") throw new Error("model not loaded");
  const t = await lib();
  const { processor, model } = have;
  const inputs = await processor([{ role: "<|User|>", content: prompt }], { chat_template: "text_to_image" });
  const total = processor.num_image_tokens;
  const started = performance.now();
  class Steps extends t.BaseStreamer {
    constructor() { super(); this.count = null; this.last = 0; }
    put() {
      if (this.count === null) { this.count = 0; return; } // the first call is the prompt
      this.count += 1;
      const now = performance.now();
      if (now - this.last > 250 || this.count === total) {
        this.last = now;
        send({ id, type: "step", done: this.count, total, ms: Math.round(now - started) });
      }
    }
    end() {}
  }
  const outputs = await model.generate_images({ ...inputs, min_new_tokens: total, max_new_tokens: total, do_sample: true, streamer: new Steps() });
  const blob = await outputs[0].toBlob();
  return finish(id, { type: "image", blob, ms: Math.round(performance.now() - started) });
}

/* Understanding a picture: a detailed description, the text in it, or an answer to a question about it. */
async function see(id, { key, image, mode = "describe", question = "" }) {
  const have = loaded.get(key);
  if (!have || have.kind !== "see") throw new Error("model not loaded");
  const t = await lib();
  const started = performance.now();
  const picture = await t.RawImage.fromBlob(image);
  if (have.arch === "florence") {
    const task = mode === "ocr" ? "<OCR>" : "<MORE_DETAILED_CAPTION>";
    const prompts = have.processor.construct_prompts(task);
    const inputs = await have.processor(picture, prompts);
    const ids = await have.model.generate({ ...inputs, max_new_tokens: mode === "ocr" ? 384 : 256 });
    const generated = have.tokenizer.batch_decode(ids, { skip_special_tokens: false })[0];
    const result = have.processor.post_process_generation(generated, task, picture.size);
    const text = String(result?.[task] ?? "").replace(/<\/?s>|<pad>/g, "").trim();
    return finish(id, { type: "seen", text, ms: Math.round(performance.now() - started) });
  }
  const ask = mode === "ocr" ? "Read all the text in this image exactly as written." : question.trim() || "Describe this image in detail. Mention any visible text.";
  const messages = [{ role: "user", content: [{ type: "image" }, { type: "text", text: ask }] }];
  const prompt = have.processor.apply_chat_template(messages, { add_generation_prompt: true });
  const inputs = await have.processor(prompt, [picture], { do_image_splitting: false });
  let raw = "";
  const streamer = new t.TextStreamer(have.processor.tokenizer, { skip_prompt: true, skip_special_tokens: true, callback_function: (piece) => { raw += piece; send({ id, type: "text", text: raw.trim() }); } });
  stopper = new t.InterruptableStoppingCriteria();
  try {
    await have.model.generate({ ...inputs, max_new_tokens: 320, do_sample: false, repetition_penalty: 1.1, streamer, stopping_criteria: stopper });
  } finally {
    stopper = null;
  }
  return finish(id, { type: "seen", text: raw.replace(/<end_of_utterance>/g, "").trim(), ms: Math.round(performance.now() - started) });
}

/* Translation, a paragraph at a time so long text neither overflows the model nor stalls the page. */
async function translate(id, { key, text, from = "th", to = "en" }) {
  const have = loaded.get(key);
  if (!have || have.kind !== "translate") throw new Error("model not loaded");
  const started = performance.now();
  const parts = String(text || "").split(/\n+/).flatMap((para) => para.length > 380 ? para.match(/[^.!?。]+[.!?。]?\s*/g) || [para] : [para]);
  const out = [];
  for (const part of parts) {
    if (!part.trim()) { out.push(""); continue; }
    const result = have.arch === "m2m100" ? await have.pipe(part, { src_lang: from, tgt_lang: to, max_new_tokens: 400 }) : await have.pipe(part, { max_new_tokens: 400 });
    out.push(String(result?.[0]?.translation_text ?? "").trim());
    send({ id, type: "text", text: out.join("\n") });
  }
  return finish(id, { type: "translated", text: out.join("\n").trim(), ms: Math.round(performance.now() - started) });
}

/* Picture tools: a new picture (cut-out, depth, ×2) or the boxes of what is in it. */
async function tool(id, { key, image }) {
  const have = loaded.get(key);
  if (!have || have.kind !== "tool") throw new Error("model not loaded");
  const t = await lib();
  const started = performance.now();
  const picture = await t.RawImage.fromBlob(image);
  if (have.task === "object-detection") {
    const boxes = await have.pipe(picture, { threshold: 0.6, percentage: false });
    return finish(id, { type: "boxes", boxes, width: picture.width, height: picture.height, ms: Math.round(performance.now() - started) });
  }
  let out = await have.pipe(picture);
  if (Array.isArray(out)) out = out[0];
  const result = out?.depth || out;
  if (!result?.toBlob) throw new Error("no picture came back");
  const blob = await result.toBlob("image/png");
  return finish(id, { type: "picture", blob, ms: Math.round(performance.now() - started) });
}

/* A natural English voice: a WAV clip made on the phone. */
async function speak(id, { key, text, voice = "af_heart" }) {
  const have = loaded.get(key);
  if (!have || have.kind !== "voice") throw new Error("model not loaded");
  const started = performance.now();
  const audio = await have.tts.generate(String(text || "").slice(0, 600), { voice });
  const blob = audio.toBlob();
  return finish(id, { type: "audio", blob, seconds: audio.audio.length / audio.sampling_rate, ms: Math.round(performance.now() - started) });
}

/* How fast this phone's processor multiplies numbers (the CPU half of "measure this phone"). */
function cpuBench() {
  const n = 160;
  const a = new Float32Array(n * n).map(() => Math.random());
  const b = new Float32Array(n * n).map(() => Math.random());
  const c = new Float32Array(n * n);
  let runs = 0;
  const started = performance.now();
  while (performance.now() - started < 450) {
    for (let i = 0; i < n; i += 1) {
      for (let k = 0; k < n; k += 1) {
        const av = a[i * n + k];
        const row = k * n;
        const out = i * n;
        for (let j = 0; j < n; j += 1) c[out + j] += av * b[row + j];
      }
    }
    runs += 1;
  }
  const seconds = (performance.now() - started) / 1000;
  return Math.round(((2 * n * n * n * runs) / seconds / 1e9) * 100) / 100;
}

self.onmessage = async (event) => {
  const { id, type } = event.data || {};
  try {
    if (type === "load") return await load(id, event.data);
    if (type === "unload") { await unload(event.data.key); return finish(id, { type: "unloaded" }); }
    if (type === "chat") return await chat(id, event.data);
    if (type === "listen") return await listen(id, event.data);
    if (type === "draw") return await draw(id, event.data);
    if (type === "see") return await see(id, event.data);
    if (type === "translate") return await translate(id, event.data);
    if (type === "tool") return await tool(id, event.data);
    if (type === "speak") return await speak(id, event.data);
    if (type === "stop") { if (stopper || activeLoads) stopRequested = true; stopper?.interrupt(); return finish(id, { type: "stopped" }); }
    if (type === "cpu") return finish(id, { type: "cpu", gflops: cpuBench(), cores: self.navigator?.hardwareConcurrency || 0 });
    if (type === "loaded") return finish(id, { type: "loaded", keys: [...loaded.keys()] });
    return fail(id, "unknown request");
  } catch (error) {
    if (type === "chat") stopRequested = false;
    return fail(id, error);
  }
};
