/* ADTRA AI บนมือถือ 4.44.8 — sound and video files on the phone: what is said in them becomes text with times,
   which can be translated, summarised, asked about, and kept as a document or subtitles. The file is decoded by the
   browser itself and heard by the speech model on this phone, piece by piece (so long recordings show progress and
   can be stopped). Nothing is uploaded. */
// decodeAudioData inflates compressed input into PCM before we can split it.
// Keep a conservative per-phone budget so a long recording cannot kill the tab.
export function mediaLimits() {
  const ram = Number(navigator.deviceMemory) || 4;
  return ram <= 2 ? { mb: 12, minutes: 8 } : ram <= 4 ? { mb: 24, minutes: 12 } : ram <= 8 ? { mb: 48, minutes: 20 } : { mb: 64, minutes: 30 };
}
export const MAX_MEDIA_MB = 64;
export const MAX_MEDIA_MINUTES = 30;
const RATE = 16000;

export const isMedia = (file) => /^(audio|video)\//.test(file?.type || "") || /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|weba|webm|mp4|m4v|mov|3gp|amr)$/i.test(file?.name || "");
export const isVideo = (file) => /^video\//.test(file?.type || "") || /\.(mp4|m4v|mov|webm|3gp)$/i.test(file?.name || "") && !/^audio\//.test(file?.type || "");

/** The sound of a file as 16 kHz mono (what the speech models hear). */
async function mediaDuration(file) {
  const url = URL.createObjectURL(file);
  const player = document.createElement("audio");
  player.preload = "metadata";
  player.src = url;
  try {
    return await new Promise((resolve) => {
      const done = (value) => { clearTimeout(timer); resolve(value); };
      const timer = setTimeout(() => done(0), 3500);
      player.onloadedmetadata = () => done(Number.isFinite(player.duration) ? player.duration : 0);
      player.onerror = () => done(0);
    });
  } finally {
    player.removeAttribute("src");
    player.load();
    URL.revokeObjectURL(url);
  }
}
export async function decodeAudio(file) {
  const limit = mediaLimits();
  if (file.size > limit.mb * 1048576) throw Object.assign(new Error(`ไฟล์ใหญ่เกิน ${limit.mb} MB สำหรับเครื่องนี้ — ตัดเป็นช่วงสั้นลงก่อน`), { code: "too-big", limit: limit.mb });
  const duration = await mediaDuration(file).catch(() => 0);
  if (duration > limit.minutes * 60) throw Object.assign(new Error(`ไฟล์ยาวเกิน ${limit.minutes} นาทีสำหรับเครื่องนี้ — ตัดเป็นช่วงสั้นลงก่อน`), { code: "too-long", limit: limit.minutes, seconds: duration });
  const data = await file.arrayBuffer();
  const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Ctx) throw Object.assign(new Error("no-audio"), { code: "no-audio" });
  let buffer;
  try {
    buffer = await new Ctx(1, RATE, RATE).decodeAudioData(data);
  } catch {
    throw Object.assign(new Error("cannot-decode"), { code: "cannot-decode" });
  }
  const seconds = buffer.duration;
  if (seconds > limit.minutes * 60) throw Object.assign(new Error(`ไฟล์ยาวเกิน ${limit.minutes} นาทีสำหรับเครื่องนี้ — ตัดเป็นช่วงสั้นลงก่อน`), { code: "too-long", limit: limit.minutes, seconds });
  const out = new Float32Array(buffer.length);
  for (let ch = 0; ch < buffer.numberOfChannels; ch += 1) {
    const d = buffer.getChannelData(ch);
    for (let i = 0; i < d.length; i += 1) out[i] += d[i] / buffer.numberOfChannels;
  }
  return { audio: out, seconds, rate: RATE };
}

/** Where to cut a long recording: about every 28 s, at the quietest moment of the last 4 s, so no word is cut. */
export function pieces(audio, rate = RATE, max = 28) {
  const out = [];
  const step = Math.floor(rate * 0.1);
  let start = 0;
  while (start < audio.length) {
    let end = Math.min(audio.length, start + max * rate);
    if (end < audio.length) {
      let best = end;
      let quiet = Infinity;
      for (let at = end - 4 * rate; at < end; at += step) {
        let sum = 0;
        for (let i = at; i < at + step; i += 1) sum += audio[i] * audio[i];
        if (sum < quiet) { quiet = sum; best = at + Math.floor(step / 2); }
      }
      end = best;
    }
    if (end - start > rate * 0.3) out.push([start, end]);
    start = end;
  }
  return out;
}

/** Hears the whole recording: [{ start, end, text }] with times in seconds. */
export async function transcribe(ai, model, audio, { language, task = "transcribe", onProgress, signal, rate = RATE } = {}) {
  const parts = pieces(audio, rate);
  const segments = [];
  const total = audio.length / rate;
  const started = performance.now();
  for (const [k, [a, b]] of parts.entries()) {
    if (signal?.aborted) break;
    const slice = audio.slice(a, b);
    const offset = a / rate;
    // No language given: Whisper finds it itself (forcing Thai on English speech gave a loop of nonsense).
    const out = await ai.request({ type: "listen", key: model.id, audio: slice, language, auto: !language, task, timestamps: model.arch !== "moonshine" });
    const chunks = Array.isArray(out.chunks) && out.chunks.length ? out.chunks : [{ timestamp: [0, (b - a) / rate], text: out.text }];
    for (const c of chunks) {
      const text = String(c.text || "").trim();
      if (!text) continue;
      const s = Number(c.timestamp?.[0] ?? 0);
      const e = c.timestamp?.[1] == null ? (b - a) / rate : Number(c.timestamp[1]);
      segments.push({ start: offset + s, end: offset + Math.max(s, e), text });
    }
    onProgress?.({ done: k + 1, of: parts.length, seconds: b / rate, total, ms: performance.now() - started, text: segments.map((s) => s.text).join(" ") });
  }
  return { segments: merge(segments), seconds: total, ms: Math.round(performance.now() - started) };
}

/* The same line reported twice for the same moment is kept once (a sentence really said twice stays twice). */
function merge(segments) {
  const out = [];
  for (const s of segments) {
    const last = out[out.length - 1];
    if (last && last.text === s.text && Math.abs(s.start - last.start) < 0.05) { last.end = Math.max(last.end, s.end); continue; }
    out.push({ ...s });
  }
  return out;
}

export const clock = (s) => {
  const t = Math.max(0, Math.round(s));
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const sec = t % 60;
  return `${h ? `${h}:` : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(sec).padStart(2, "0")}`;
};

/** The transcript as a document: a title, what it is, then every line with its time. */
export function transcriptMarkdown({ name, segments, seconds, model, lang, heading = "คำถอดเสียง", info = "" }) {
  const lines = segments.map((s) => `**[${clock(s.start)}]** ${s.text}`);
  return `# ${heading}: ${name}\n\n${info || `${clock(seconds)} · ${model || ""}${lang ? ` · ${lang}` : ""}`}\n\n${lines.join("\n\n")}\n`;
}
/** Plain words with times, for the chat model to read (kept short enough for a phone). */
export function transcriptContext(segments, max = 16000) {
  let out = "";
  for (const s of segments) {
    const line = `[${clock(s.start)}] ${s.text}\n`;
    if (out.length + line.length > max) { out += "…\n"; break; }
    out += line;
  }
  return out;
}

/** A few still frames from a video (for the picture model to describe what is shown). */
export async function grabFrames(file, count = 4, width = 640) {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = url;
  try {
    await new Promise((resolve, reject) => {
      video.onloadedmetadata = resolve;
      video.onerror = () => reject(new Error("video"));
      setTimeout(() => reject(new Error("video")), 15000);
    });
    const duration = Number.isFinite(video.duration) ? video.duration : 0;
    if (!duration || !video.videoWidth) return [];
    const scale = Math.min(1, width / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const g = canvas.getContext("2d");
    const frames = [];
    for (let k = 0; k < count; k += 1) {
      const time = (duration * (k + 0.5)) / count;
      await new Promise((resolve) => {
        const done = () => { video.removeEventListener("seeked", done); resolve(); };
        video.addEventListener("seeked", done);
        video.currentTime = time;
        setTimeout(done, 4000);
      });
      g.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
      if (blob) frames.push({ time, blob });
    }
    return frames;
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

/** A still from the middle of a video, as the file's thumbnail. */
export async function posterOf(blob) {
  try {
    const [frame] = await grabFrames(blob instanceof File ? blob : new File([blob], "clip", { type: blob.type || "video/mp4" }), 1, 360);
    return frame?.blob || null;
  } catch {
    return null;
  }
}
