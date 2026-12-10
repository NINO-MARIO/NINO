/* Estimates and successful runs are separate. Evidence belongs to one backend and artifact. */
export function compatibility({ reason = "", backend = "", evidence, identity, ready = false, active = "" } = {}) {
  if (active) return { state: active, reason, backend };
  if (["BACKEND_UNSUPPORTED", "PC_ONLY", "MODEL_EXCEEDS_DEVICE_RAM", "MEMORY_BUDGET", "WASM_MEMORY_LIMIT"].includes(reason)) {
    return { state: "UNSUPPORTED", reason, backend };
  }
  if (reason) return { state: "UNTESTED", reason, backend };
  if (evidence && evidence.identity === identity) {
    return { state: evidence.state, reason: evidence.reason || "", backend, evidence };
  }
  return { state: ready ? "READY_TO_TEST" : "UNKNOWN", reason, backend };
}

// Weight size alone misses temporary buffers, the KV cache, and memory reserved by the OS.
export function browserMemoryReason(model, variant, ramGiB, mobile) {
  if (!variant) return "BACKEND_UNSUPPORTED";
  const wasm = variant.device === "wasm";
  const workMb = variant.mb * (model.kind === "image" ? 2.2 : wasm ? 1.65 : 1.5) + (wasm ? 256 : 448);
  if (wasm && workMb > 2048) return "WASM_MEMORY_LIMIT";
  const safeRamMb = ramGiB ? ramGiB * 1024 - (mobile ? 1024 : 768) : 1440;
  return workMb > safeRamMb ? "MEMORY_BUDGET" : "";
}

export function runtimeFailure(value) {
  const message = String(value?.message ?? value ?? "");
  if (value?.code) return value.code;
  if (/out[ _]of[ _]memory|bad_alloc|\boom\b|allocation fail|failed to allocate|memory access out of bounds|aborted\(/i.test(message)) return "OUT_OF_MEMORY";
  if (/device.*lost|lost.*device/i.test(message)) return "DEVICE_LOST";
  if (/context_overflow/i.test(message)) return "CONTEXT_OVERFLOW";
  return "";
}

export function observedChat(out, languageOkay = true) {
  if (out.stopped) return { state: "CANCELLED", reason: "CANCELLED" };
  if (!languageOkay || out.broken || !/\p{L}/u.test(out.text || "") || !Number.isFinite(out.tokens) || out.tokens < 2) {
    return { state: "FAILED", reason: "INVALID_OUTPUT" };
  }
  const tps = Math.max(0, out.tps || 0);
  return { state: tps >= 9 ? "VERIFIED_FAST" : tps >= 4 ? "VERIFIED_USABLE" : "VERIFIED_SLOW",
    tps, firstMs: out.firstMs || 0, tokens: out.tokens, loadMs: out.loadMs ?? null };
}
