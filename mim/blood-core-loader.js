/* MiM Blood WASM loader.
 * Blood is an optional, bounded preflight; the JavaScript path remains authoritative fallback.
 */
(function (root) {
  'use strict';
  const NINO = root.NINO || (root.NINO = {});
  let runtime = null;
  let pending = null;
  const encoder = typeof TextEncoder === 'function' ? new TextEncoder() : null;

  async function load() {
    if (runtime) return runtime;
    if (pending) return pending;
    pending = (async function () {
      try {
        if (typeof WebAssembly !== 'object' || !encoder || typeof fetch !== 'function') return null;
        const response = await fetch('./mim/blood-core/mim_blood.wasm', { cache: 'force-cache' });
        if (!response.ok) return null;
        const bytes = await response.arrayBuffer();
        const module = await WebAssembly.compile(bytes);
        if (WebAssembly.Module.imports(module).length !== 0) return null;
        const instance = await WebAssembly.instantiate(module, {});
        const ex = instance.exports;
        if (!(ex.memory instanceof WebAssembly.Memory) ||
            typeof ex.blood_alloc !== 'function' ||
            typeof ex.blood_free !== 'function' ||
            typeof ex.nino_mim_math_candidate !== 'function') return null;

        runtime = Object.freeze({
          version: '0.0.25',
          isAsciiMathCandidate: function (value) {
            const input = encoder.encode(String(value == null ? '' : value));
            if (!input.length || input.length > 256) return false;
            const ptr = Number(ex.blood_alloc(input.length, 16)) >>> 0;
            if (!ptr) return false;
            try {
              new Uint8Array(ex.memory.buffer, ptr, input.length).set(input);
              return (Number(ex.nino_mim_math_candidate(ptr, input.length)) >>> 0) === 1;
            } catch (_) {
              return false;
            } finally {
              try { ex.blood_free(ptr, input.length); } catch (_) {}
            }
          }
        });
        NINO.BloodCore = runtime;
        return runtime;
      } catch (_) {
        return null;
      } finally {
        pending = null;
      }
    })();
    return pending;
  }

  NINO.BloodCoreLoader = Object.freeze({ load: load });
  load();
})(typeof globalThis !== 'undefined' ? globalThis : this);
