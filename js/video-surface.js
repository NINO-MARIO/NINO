(function (root) {
  'use strict';
  var BLANK_POSTER = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

  var CSS = [
    'video[data-nv-managed]{opacity:0;transition:opacity .22s ease;background:transparent}',
    'video[data-nv-managed][data-nv-ready="1"]{opacity:1}',
    'video:not([controls])::-webkit-media-controls,' +
    'video:not([controls])::-webkit-media-controls-enclosure,' +
    'video:not([controls])::-webkit-media-controls-panel,' +
    'video:not([controls])::-webkit-media-controls-start-playback-button{display:none!important;-webkit-appearance:none!important}'
  ].join('\n');

  function injectCss() {
    if (document.getElementById('nino-video-css')) return;
    var s = document.createElement('style');
    s.id = 'nino-video-css';
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  function markReady(v) {
    if (v.readyState >= 2) v.setAttribute('data-nv-ready', '1');
  }

  function enhance(v, opts) {
    if (!v || v.tagName !== 'VIDEO') return v;
    opts = opts || {};
    if (!v.getAttribute('poster')) {
      v.setAttribute('poster', opts.poster || BLANK_POSTER);
    }
    v.playsInline = true;
    v.setAttribute('playsinline', '');
    v.setAttribute('webkit-playsinline', '');
    v.setAttribute('disablepictureinpicture', '');

    if (v.getAttribute('data-nv-wired') === '1') return v;
    v.setAttribute('data-nv-wired', '1');

    if (opts.revealOnFrame !== false && !v.controls) {
      v.setAttribute('data-nv-managed', '1');
      v.setAttribute('data-nv-ready', v.readyState >= 2 ? '1' : '0');
      var onFrame = function () { markReady(v); };
      v.addEventListener('loadeddata', onFrame);
      v.addEventListener('playing', onFrame);
      v.addEventListener('emptied', function () {
        v.setAttribute('data-nv-ready', '0');
      });
    }
    return v;
  }

  function create(opts) {
    opts = opts || {};
    var v = document.createElement('video');
    v.muted = opts.muted !== false;
    v.loop = !!opts.loop;
    v.autoplay = !!opts.autoplay;
    if (v.muted) v.setAttribute('muted', '');
    if (v.loop) v.setAttribute('loop', '');
    if (v.autoplay) v.setAttribute('autoplay', '');
    if (opts.controls) v.controls = true;
    if (opts.preload) v.setAttribute('preload', opts.preload);
    if (opts.className) v.className = opts.className;
    enhance(v, opts);
    if (opts.src) v.src = opts.src;
    return v;
  }

  function sweep(node) {
    if (!node || node.nodeType !== 1) return;
    if (node.tagName === 'VIDEO') enhance(node);
    else if (node.querySelectorAll) {
      node.querySelectorAll('video').forEach(function (v) { enhance(v); });
    }
  }

  function boot() {
    injectCss();
    sweep(document.documentElement);
    var mo = new MutationObserver(function (list) {
      for (var i = 0; i < list.length; i++) {
        var added = list[i].addedNodes;
        for (var j = 0; j < added.length; j++) sweep(added[j]);
      }
    });
    mo.observe(document.documentElement, { childList: true, subtree: true });
  }

  root.ninoVideo = { BLANK_POSTER: BLANK_POSTER, create: create, enhance: enhance };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})(typeof window !== 'undefined' ? window : this);
