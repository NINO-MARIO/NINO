(function (root) {
  'use strict';
  const NINO = root.NINO || (root.NINO = {});
  let loading = null, runtime = null;
  function load() {
    if (runtime) return Promise.resolve(runtime);
    if (!loading) {
      loading = (async function () {
        try {
          const wasm = await import('./mim/rust-core/mim_rust.mjs');
          await wasm.default();
          runtime = Object.freeze({ version: '0.1.0', createLexicon: () => new wasm.RustLexicon() });
          NINO.RustCore = runtime;
          return runtime;
        } catch (_) { return null; }
      })();
    }
    return loading;
  }
  NINO.RustCoreLoader = Object.freeze({ load });
})(typeof globalThis !== 'undefined' ? globalThis : this);
