/* NINO observability (web side). Loaded first so boot errors are captured.
   - bounded in-page ring buffer of sanitized operational events
   - deliberate events are sanitized before forwarding to the native log
   - diagnostic reports contain operational evidence, not private conversation content */
(function () {
  'use strict';
  if (window.ninoObs) return;
  var MAX = 300, ring = [], marks = {}, T0 = Date.now(), seq = 0, dropped = 0;
  var SECRET_KEY = /(?:authorization|cookie|token|api[_-]?key|password|passwd|secret|session(?:[_-]?id)?|client[_-]?secret|private[_-]?key)/i;
  var SECRET_VALUE = /\b(?:AIza[0-9A-Za-z_-]{20,}|gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g;

  function safeText(value, limit) {
    var s = String(value == null ? '' : value);
    s = s.replace(/(authorization\s*[:=]\s*)(?:Basic|Bearer)\s+[^\s,;"']+/gi, '$1[REDACTED]');
    s = s.replace(/((?:set-cookie|cookie)\s*[:=]\s*)[^\r\n]*/gi, '$1[REDACTED]');
    s = s.replace(/(Bearer\s+)[A-Za-z0-9._~+\/-]+=*/gi, '$1[REDACTED]');
    s = s.replace(/([?&](?:access_token|refresh_token|token|api[_-]?key|apikey|key|password|passwd|secret|session|code)=)[^&#\s]*/gi, '$1[REDACTED]');
    s = s.replace(/(https?:\/\/)[^\s/@:]+:[^\s/@]+@/gi, '$1[REDACTED]@');
    s = s.replace(/\b(authorization|cookie|api[_-]?key|token|password|passwd|secret|session(?:[_-]?id)?|client[_-]?secret)\s*[:=]\s*["']?[^\s,;"']+/gi, '$1=[REDACTED]');
    s = s.replace(SECRET_VALUE, '[REDACTED]');
    s = s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ');
    s = s.replace(/[\r\n]+/g, ' ⏎ ').replace(/[\t]+/g, ' ');
    return s.slice(0, Number.isInteger(limit) && limit > 0 ? limit : 700);
  }

  function safeValue(value, depth) {
    if (value == null || typeof value === 'boolean' || typeof value === 'number') return value;
    if (typeof value === 'string') return safeText(value, 400);
    if (value instanceof Error) return { name: safeText(value.name, 80), message: safeText(value.message, 300), stack: safeText(value.stack || '', 700) };
    if (depth >= 3) return '[DEPTH_LIMIT]';
    if (Array.isArray(value)) return value.slice(0, 20).map(function (item) { return safeValue(item, depth + 1); });
    if (typeof value === 'object') {
      var out = {};
      Object.keys(value).slice(0, 30).forEach(function (key) {
        try { out[safeText(key, 80)] = SECRET_KEY.test(key) ? '[REDACTED]' : safeValue(value[key], depth + 1); }
        catch (e) { out[safeText(key, 80)] = '[UNAVAILABLE]'; }
      });
      return out;
    }
    return safeText(value, 200);
  }

  function safeTag(tag) {
    var s = String(tag == null ? 'event' : tag).replace(/[^a-zA-Z0-9_.:-]/g, '_').slice(0, 64);
    return s || 'event';
  }

  function push(level, tag, msg) {
    var l = ['D', 'I', 'W', 'E'].indexOf(level) >= 0 ? level : 'I';
    ring.push({ v: 1, id: ++seq, t: Date.now(), l: l, tag: safeTag(tag), msg: safeText(msg) });
    if (ring.length > MAX) { ring.shift(); dropped += 1; }
  }

  function fmt(args) {
    try {
      return Array.prototype.map.call(args, function (x) {
        if (x instanceof Error) return safeText(x.stack || x.message);
        if (x && typeof x === 'object') {
          try { return JSON.stringify(safeValue(x, 0)); } catch (e) { return '[UNSERIALIZABLE]'; }
        }
        return safeText(x);
      }).join(' ').slice(0, 700);
    } catch (e) { return '?'; }
  }

  var oe = console.error, ow = console.warn;
  console.error = function () { var m = fmt(arguments); push('E', 'console', m); return oe.call(console, m); };
  console.warn = function () { var m = fmt(arguments); push('W', 'console', m); return ow.call(console, m); };
  window.addEventListener('error', function (e) {
    if (e.target && e.target !== window && (e.target.src || e.target.href)) {
      push('W', 'resource', 'failed to load ' + (e.target.src || e.target.href));
      return;
    }
    push('E', 'window', (e.message || 'error') + ' @ ' + String(e.filename || '').split('/').pop() + ':' + (e.lineno || 0));
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    var r = e.reason;
    push('E', 'promise', r && r.stack ? r.stack : String(r));
  });

  function native() { return !!(window.NINO_NATIVE && window.ninoNative && window.ninoNative.call); }

  function log(level, tag, msg) {
    var l = ['D', 'I', 'W', 'E'].indexOf(level) >= 0 ? level : 'I';
    var t = safeTag(tag), m = safeText(msg, 1500);
    push(l, t, m);
    if (native()) { try { var pending = window.ninoNative.call('log.add', { level: l, tag: t, msg: m }); if (pending && typeof pending.catch === 'function') pending.catch(function () {}); } catch (e) {} }
  }

  function errors(sinceMs) {
    var from = sinceMs ? Date.now() - sinceMs : 0;
    return ring.filter(function (x) { return x.l === 'E' && x.t >= from; }).map(function (x) { return Object.assign({}, x); });
  }
  function bootErrors(secs) {
    var to = T0 + (secs || 6) * 1000;
    return ring.filter(function (x) { return x.l === 'E' && x.t <= to; }).length;
  }
  function mark(name) { marks[safeTag(name)] = Date.now() - T0; }

  function formatReport(p) {
    var L = [];
    L.push('NINO diagnostic report · ' + safeText(p.at || new Date().toISOString(), 80));
    var a = p.app || {};
    L.push('app: v' + safeText(a.version || '?', 40) + ' build ' + safeText(a.build || '?', 40) + ' · bundle ' + safeText(a.bundle || 'n/a', 100) + (a.native ? ' · native ' + safeText(a.native, 20) : ' · browser'));
    var g = p.page || {};
    L.push('page: ' + safeText(g.url || '?', 240) + ' · viewport ' + (g.vw || '?') + 'x' + (g.vh || '?') + ' · online=' + g.online + ' · uptime ' + (g.uptime || 0) + 's');
    var er = p.errors || [];
    L.push('', 'page errors (' + er.length + '):');
    er.slice(-12).forEach(function (x) { var firstLine = String(x.msg == null ? '' : x.msg).split(/\r?\n| ⏎ /)[0]; L.push('  ' + new Date(x.t).toISOString().slice(11, 19) + ' [' + safeTag(x.tag) + '] ' + safeText(firstLine).slice(0, 200)); });
    if (!er.length) L.push('  none');
    var m = p.metrics;
    if (m) {
      L.push('', 'native metrics:');
      ['uptimeSec', 'jvmUsedMb', 'jvmMaxMb', 'nativeHeapMb', 'deviceAvailMb', 'deviceLowMemory', 'bundleBytes', 'activeBundle', 'webview'].forEach(function (k) {
        if (m[k] !== undefined) L.push('  ' + k + ': ' + safeText(m[k], 120));
      });
      var c = m.counters || {};
      var ks = Object.keys(c).sort();
      if (ks.length) L.push('  counters: ' + ks.map(function (k) { return safeTag(k) + '=' + safeText(c[k], 80); }).join(' '));
    }
    if (p.nativeLog && p.nativeLog.length) {
      L.push('', 'native log (warnings and errors):');
      p.nativeLog.slice(-25).forEach(function (x) { L.push('  ' + safeText(x.l, 8) + '/' + safeTag(x.tag) + ': ' + safeText(x.msg, 220)); });
    }
    if (p.crash) L.push('', 'last native crash:', safeText(p.crash, 1800));
    if (p.dropped) L.push('', 'web log buffer evicted ' + p.dropped + ' older event(s) after reaching its bounded capacity.');
    return L.join('\n');
  }

  async function report() {
    var pageUrl = '';
    try { pageUrl = String(location.href || '').split('?')[0].split('#')[0]; } catch (e) {}
    var parts = {
      at: new Date().toISOString(),
      app: { version: self.NINO_VERSION, build: self.NINO_BUILD, native: native() ? 'yes' : '', bundle: (window.ninoOta && window.ninoOta.running && window.ninoOta.running().id) || '' },
      page: { url: safeText(pageUrl, 240), vw: window.innerWidth, vh: window.innerHeight, online: navigator.onLine, uptime: Math.round((Date.now() - T0) / 1000) },
      errors: ring.filter(function (x) { return x.l === 'E'; }),
      dropped: dropped
    };
    if (native()) {
      var N = window.ninoNative;
      try { parts.metrics = (await N.call('metrics')).metrics; } catch (e) {}
      try { parts.nativeLog = (await N.call('log.tail', { n: 60, level: 'W' })).lines; } catch (e) {}
      try { parts.crash = (await N.call('log.crash')).crash; } catch (e) {}
    }
    return formatReport(parts);
  }

  window.ninoObs = {
    log: log, push: push, errors: errors, bootErrors: bootErrors, mark: mark, report: report,
    ring: function () { return ring.map(function (x) { return Object.assign({}, x); }); },
    uptime: function () { return Date.now() - T0; },
    stats: function () { return { buffered: ring.length, capacity: MAX, dropped: dropped, sequence: seq }; },
    sanitize: safeText,
    _format: formatReport
  };
})();
