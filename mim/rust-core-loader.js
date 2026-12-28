(function (root) {
  'use strict';
  const NINO = root.NINO || (root.NINO = {});
  let loading = null, runtime = null, retry = 0;
  function load() {
    if (runtime) return Promise.resolve(runtime);
    if (!loading) {
      loading = (async function () {
        try {
          const wasm = await import('./mim/rust-core/mim_rust.mjs' + (retry ? '?nino-retry=' + retry : ''));
          await wasm.default();
          runtime = Object.freeze({ version: '0.1.0', createLexicon: () => new wasm.RustLexicon() });
          NINO.RustCore = runtime;
          retry = 0;
          return runtime;
        } catch (_) {
          // A distinct URL lets older WebViews retry a failed module fetch; the Service Worker
          // maps this query variant back to the same precached local Rust asset.
          retry += 1;
          loading = null;
          return null;
        }
      })();
    }
    return loading;
  }
  NINO.RustCoreLoader = Object.freeze({ load });
})(typeof globalThis !== 'undefined' ? globalThis : this);
