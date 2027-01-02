(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root && root.window === root) root.ninoGameFoundryPreviewUI = api;
  if (root && root.document && /(?:^|[?&])game-foundry=1(?:&|$)/.test(root.location.search || '')) {
    var start = function () { api.mount(); };
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var SAMPLE = {
    schemaVersion: 1, projectId: 'foundry-demo', sceneId: 'floating-garden', revision: 1,
    name: 'Floating Garden', seed: 42,
    settings: { units: 'meters', upAxis: 'Y', quality: 'low', background: '#101522' },
    nodes: [
      { id: 'ground', name: 'Ground', kind: 'mesh', transform: { position: [0,0,0], rotation: [0,0,0], scale: [1,1,1] }, geometry: { type: 'plane', width: 6, depth: 6 }, material: { color: '#33475b' } },
      { id: 'island', name: 'Island', kind: 'mesh', transform: { position: [0,0.2,0], rotation: [0,0,0], scale: [1,1,1] }, geometry: { type: 'box', width: 2.5, height: 0.4, depth: 2.5 }, material: { color: '#6d8b68' } },
      { id: 'tower', name: 'Tower', kind: 'mesh', transform: { position: [0,1.15,0], rotation: [0,0,0], scale: [1,1,1] }, geometry: { type: 'box', width: 0.75, height: 1.5, depth: 0.75 }, material: { color: '#b77c98' } },
      { id: 'orb', name: 'Floating orb', kind: 'mesh', transform: { position: [1,1.45,0.45], rotation: [0,0,0], scale: [1,1,1] }, geometry: { type: 'sphere', radius: 0.32 }, material: { color: '#e9c879' } },
      { id: 'trunk', name: 'Tree trunk', kind: 'mesh', transform: { position: [-0.95,0.68,-0.55], rotation: [0,0,0], scale: [1,1,1] }, geometry: { type: 'cylinder', bottomRadius: 0.12, topRadius: 0.1, height: 0.8, segments: 12 }, material: { color: '#805d4b' } },
      { id: 'canopy', name: 'Tree canopy', kind: 'mesh', transform: { position: [-0.95,1.45,-0.55], rotation: [0,0,0], scale: [1,1,1] }, geometry: { type: 'cone', bottomRadius: 0.58, topRadius: 0, height: 1, segments: 12 }, material: { color: '#6da47b' } }
    ]
  };

  var CSS = [
    '#gf-preview-app{position:fixed;inset:0;z-index:10000;display:flex;flex-direction:column;box-sizing:border-box;padding:calc(10px + env(safe-area-inset-top)) calc(12px + env(safe-area-inset-right)) calc(10px + env(safe-area-inset-bottom)) calc(12px + env(safe-area-inset-left));background:#101522;color:#f2edf7;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;overflow:hidden}',
    '#gf-preview-app *{box-sizing:border-box}',
    '.gf-head{display:flex;align-items:center;gap:12px;min-height:52px;border-bottom:1px solid #344052;padding-bottom:9px}',
    '.gf-back{flex:0 0 auto;color:#f5b6d0;text-decoration:none;border:1px solid #66506a;border-radius:9px;padding:8px 11px;font-size:13px}',
    '.gf-title{min-width:0}.gf-title h1{font-size:20px;line-height:1.2;margin:0;font-weight:700}.gf-title p{font-size:11px;color:#9aa9bf;margin:3px 0 0}',
    '.gf-main{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;flex:1;min-height:0;overflow:hidden;padding-top:10px}',
    '.gf-editor,.gf-stage{min-width:0;min-height:0;border:1px solid #35445a;border-radius:12px;background:#171f2e;padding:10px}',
    '.gf-editor{display:flex;flex-direction:column;gap:8px}',
    '.gf-label,.gf-stage-label{font-size:11px;color:#b8c5d8;letter-spacing:.06em;font-weight:700}',
    '#gf-source{width:100%;min-height:116px;height:20vh;max-height:220px;resize:vertical;background:#0b111b;color:#e6edf7;border:1px solid #45556c;border-radius:8px;padding:9px;font:11px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace;tab-size:2;outline-offset:2px}',
    '.gf-actions{display:flex;gap:8px;flex-wrap:wrap}',
    '.gf-button{border:1px solid #586a82;border-radius:8px;padding:8px 12px;background:#26364b;color:#f4edf7;font:600 12px system-ui;cursor:pointer}',
    '.gf-button.primary{background:#6c4266;border-color:#c77fa7}',
    '.gf-button:focus-visible,.gf-back:focus-visible,#gf-source:focus-visible{outline:2px solid #f5b6d0;outline-offset:2px}',
    '#gf-status{min-height:30px;margin:0;color:#9ed9bc;font-size:11px;line-height:1.4;overflow-wrap:anywhere}',
    '.gf-stage{display:flex;flex-direction:column;gap:8px;flex:1}',
    '.gf-stage-head{display:flex;align-items:center;justify-content:space-between;gap:8px}',
    '#gf-revision{font:10px ui-monospace,Consolas,monospace;color:#e6c879}',
    '#gf-preview-image{display:block;width:100%;height:100%;min-height:150px;max-height:100%;object-fit:contain;background:#0b111b;border-radius:8px}',
    '.gf-foot{padding-top:8px;color:#8494aa;font-size:10px;line-height:1.4}',
    '@media(min-width:780px){.gf-main{grid-template-columns:minmax(300px,.82fr) minmax(0,1.18fr)}#gf-source{height:42vh;max-height:none}.gf-stage{height:100%}}',
    '@media(max-height:620px){#gf-source{height:100px;min-height:90px}.gf-head{min-height:42px}.gf-title h1{font-size:17px}.gf-foot{font-size:9px}}'
  ].join('\n');

  function element(doc, tag, id, className, text) {
    var node = doc.createElement(tag);
    if (id) node.id = id;
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function mount() {
    var doc = root && root.document;
    if (!doc || doc.getElementById('gf-preview-app')) return !!(doc && doc.getElementById('gf-preview-app'));
    var core = root.ninoGameFoundrySceneCore, renderer = root.ninoGameFoundryScenePreview;
    if (!core || !renderer || typeof renderer.renderSvg !== 'function') return false;

    var style = element(doc, 'style', 'gf-preview-style', '', CSS);
    doc.head.appendChild(style);
    var app = element(doc, 'main', 'gf-preview-app');
    app.setAttribute('aria-label', 'Game Foundry offline scene preview');

    var head = element(doc, 'header', '', 'gf-head');
    var back = element(doc, 'a', 'gf-back', 'gf-back', '← NINO');
    back.href = './';
    back.setAttribute('aria-label', 'กลับไปหน้า NINO');
    var titleWrap = element(doc, 'div', '', 'gf-title');
    titleWrap.appendChild(element(doc, 'h1', '', '', 'Game Foundry'));
    titleWrap.appendChild(element(doc, 'p', '', '', 'Offline · Scene v1 · Isometric preview'));
    head.appendChild(back);
    head.appendChild(titleWrap);

    var main = element(doc, 'div', '', 'gf-main');
    var editor = element(doc, 'section', '', 'gf-editor');
    editor.appendChild(element(doc, 'label', '', 'gf-label', 'SCENE SOURCE · JSON'));
    var source = element(doc, 'textarea', 'gf-source');
    source.setAttribute('aria-label', 'Scene v1 JSON source');
    source.setAttribute('spellcheck', 'false');
    source.value = JSON.stringify(SAMPLE, null, 2);
    editor.appendChild(source);
    var actions = element(doc, 'div', '', 'gf-actions');
    var renderButton = element(doc, 'button', 'gf-render', 'gf-button primary', 'Preview');
    renderButton.type = 'button';
    var sampleButton = element(doc, 'button', 'gf-sample', 'gf-button', 'Reset sample');
    sampleButton.type = 'button';
    actions.appendChild(renderButton);
    actions.appendChild(sampleButton);
    editor.appendChild(actions);
    var status = element(doc, 'p', 'gf-status');
    status.setAttribute('role', 'status');
    status.setAttribute('aria-live', 'polite');
    editor.appendChild(status);

    var stage = element(doc, 'section', '', 'gf-stage');
    var stageHead = element(doc, 'div', '', 'gf-stage-head');
    stageHead.appendChild(element(doc, 'span', '', 'gf-stage-label', 'ISOMETRIC PREVIEW'));
    stageHead.appendChild(element(doc, 'span', 'gf-revision', '', 'REV —'));
    var image = element(doc, 'img', 'gf-preview-image');
    image.alt = 'Static isometric preview of the current scene';
    stage.appendChild(stageHead);
    stage.appendChild(image);

    main.appendChild(editor);
    main.appendChild(stage);
    app.appendChild(head);
    app.appendChild(main);
    app.appendChild(element(doc, 'footer', '', 'gf-foot', 'Static preview only. Animation, physics, gameplay, saving and export are not implemented in this stage.'));
    doc.body.appendChild(app);

    var currentUrl = '';
    function render() {
      var raw = source.value || '';
      if (raw.length > 262144) {
        status.textContent = 'Preview stopped: JSON exceeds the 256 KB input limit.';
        return false;
      }
      var data;
      try { data = JSON.parse(raw); }
      catch (e) { status.textContent = 'JSON parse error: ' + String(e && e.message || e).slice(0, 180); return false; }
      var result = renderer.renderSvg(data, { width: 640, height: 480 });
      if (!result.ok) {
        var messages = (result.errors || []).slice(0, 4).map(function (x) { return x.message || x.code || String(x); });
        status.textContent = 'Scene not previewed: ' + messages.join(' · ');
        return false;
      }
      var blob = new Blob([result.svg], { type: 'image/svg+xml;charset=utf-8' });
      var nextUrl = root.URL.createObjectURL(blob);
      var previous = currentUrl;
      currentUrl = nextUrl;
      image.src = nextUrl;
      image.alt = 'Isometric preview of ' + String(data.name || 'scene') + ', revision ' + result.sceneRevision;
      doc.getElementById('gf-revision').textContent = 'REV ' + result.sceneRevision;
      status.textContent = 'Preview ready · revision ' + result.sceneRevision + ' · ' + result.renderedNodeCount + ' visible nodes';
      if (previous) root.URL.revokeObjectURL(previous);
      return true;
    }

    renderButton.addEventListener('click', render);
    sampleButton.addEventListener('click', function () { source.value = JSON.stringify(SAMPLE, null, 2); render(); });
    source.addEventListener('keydown', function (event) {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); render(); }
    });
    function cleanup() {
      if (currentUrl) { root.URL.revokeObjectURL(currentUrl); currentUrl = ''; }
    }
    root.addEventListener('pagehide', cleanup, { once: true });
    root.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') { cleanup(); root.location.href = './'; }
    });
    render();
    return true;
  }

  return Object.freeze({ version: '1.0.0', mount: mount, sample: function () { return JSON.parse(JSON.stringify(SAMPLE)); } });
});
