/* Continuously collect user-approved microphone or tab audio in short PCM
   chunks. Transcription happens separately so model work never pauses capture. */

function resample(input, from, to = 16000) {
  if (from === to) return input;
  const ratio = from / to;
  const output = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < output.length; i += 1) {
    const at = i * ratio;
    const lo = Math.floor(at);
    const hi = Math.min(input.length - 1, lo + 1);
    output[i] = input[lo] + (input[hi] - input[lo]) * (at - lo);
  }
  return output;
}

export async function startMeetingCapture(stream, { onChunk, onLevel, onEnded } = {}) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) throw new Error("เบราว์เซอร์นี้จับเสียงไม่ได้");
  const context = new Ctx();
  try { await context.resume(); } catch { /* state checked below */ }
  if (context.state !== "running") {
    await context.close().catch(() => undefined);
    throw new Error("แตะปุ่มอีกครั้งเพื่ออนุญาตเสียง");
  }
  const source = context.createMediaStreamSource(stream);
  const processor = context.createScriptProcessor(4096, 1, 1);
  const rate = context.sampleRate;
  const chunks = [];
  let buffered = 0;
  let elapsed = 0;
  let stopped = false;
  const pending = [];
  const flush = () => {
    if (buffered < rate * 0.4) { chunks.length = 0; buffered = 0; return; }
    const joined = new Float32Array(buffered);
    let at = 0;
    for (const part of chunks) { joined.set(part, at); at += part.length; }
    const start = elapsed;
    elapsed += buffered / rate;
    chunks.length = 0;
    buffered = 0;
    const audio = resample(joined, rate);
    pending.push(Promise.resolve().then(() => onChunk?.({ audio, start, end: elapsed })));
  };
  processor.onaudioprocess = (event) => {
    if (stopped) return;
    const data = event.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(data));
    buffered += data.length;
    let sum = 0;
    for (let i = 0; i < data.length; i += 1) sum += data[i] * data[i];
    onLevel?.(Math.min(1, Math.sqrt(sum / data.length) * 12));
    if (buffered >= rate * 18) flush();
  };
  source.connect(processor);
  processor.connect(context.destination);
  const stop = async () => {
    if (stopped) return;
    stopped = true;
    flush();
    processor.disconnect();
    source.disconnect();
    stream.getTracks().forEach((track) => track.stop());
    await context.close().catch(() => undefined);
    await Promise.allSettled(pending);
  };
  stream.getTracks().forEach((track) => track.addEventListener("ended", () => { if (!stopped) { void stop().then(() => onEnded?.()); } }, { once: true }));
  return { stop };
}
