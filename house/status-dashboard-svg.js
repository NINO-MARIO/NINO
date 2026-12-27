'use strict';

// Pure, deterministic SVG source generator for evidence-backed status reports.
// Rendering is intentionally delegated to the host (browser, Markdown client, or
// image-capable UI); this module only returns safe SVG text.
const ALLOWED_STATUS = new Set(['verified', 'passed', 'failed', 'blocked', 'running', 'unknown', 'proposed']);
const MAX_ITEMS = 24;
const MAX_TEXT = 240;

function isObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function cleanText(value, fallback) {
  if (typeof value !== 'string') return fallback || '';
  return value.replace(/[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F]/g, '').slice(0, MAX_TEXT);
}
function escapeXml(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}
function safeUrl(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch (_) {
    return null;
  }
}
function normalizeItem(item, kind) {
  if (!isObject(item)) return null;
  const label = cleanText(item.label || item.name, '');
  const status = typeof item.status === 'string' ? item.status : 'unknown';
  if (!label || !ALLOWED_STATUS.has(status)) return null;
  const detail = cleanText(item.detail || item.claim || '', '');
  const href = safeUrl(item.url || item.href);
  return { label, status, detail, href, kind };
}
function validateModel(model) {
  if (!isObject(model)) return { ok: false, errors: ['model_must_be_object'] };
  const errors = [];
  for (const key of ['metrics', 'findings', 'evidence']) {
    if (model[key] !== undefined && (!Array.isArray(model[key]) || model[key].length > MAX_ITEMS)) {
      errors.push(key + '_must_be_array_with_at_most_' + MAX_ITEMS + '_items');
    }
  }
  for (const key of ['metrics', 'findings', 'evidence']) {
    if (Array.isArray(model[key]) && model[key].some(item => !normalizeItem(item, key))) {
      errors.push(key + '_contains_invalid_item');
    }
  }
  return { ok: errors.length === 0, errors };
}
function statusLabel(status) {
  return status.replace(/_/g, ' ').toUpperCase();
}
function statusColor(status) {
  return ({ passed: '#16794a', verified: '#16794a', failed: '#b42318',
    blocked: '#b54708', running: '#175cd3', proposed: '#6941c6',
    unknown: '#667085' })[status] || '#667085';
}
function renderDashboard(model, options) {
  const checked = validateModel(model);
  if (!checked.ok) return { ok: false, errors: checked.errors, svg: null, mode: null };
  const opts = isObject(options) ? options : {};
  const mode = ['source', 'rendered', 'both'].includes(opts.mode) ? opts.mode : 'both';
  const title = cleanText(model.title, 'Status dashboard') || 'Status dashboard';
  const subtitle = cleanText(model.subtitle, '');
  const revision = cleanText(model.revision, '');
  const metrics = (model.metrics || []).map(item => normalizeItem(item, 'metrics'));
  const findings = (model.findings || []).map(item => normalizeItem(item, 'findings'));
  const evidence = (model.evidence || []).map(item => normalizeItem(item, 'evidence'));
  const width = 960;
  const rowHeight = 48;
  const metricRows = Math.max(1, metrics.length);
  const findingRows = Math.max(1, findings.length);
  const evidenceRows = Math.max(1, evidence.length);
  const height = Math.max(300, 260 + metricRows * rowHeight + findingRows * rowHeight + evidenceRows * 34);
  const esc = escapeXml;
  const text = (x, y, value, size, color, weight) =>
    '<text x="' + x + '" y="' + y + '" font-family="Inter,Arial,sans-serif" font-size="' + size +
    '" font-weight="' + (weight || 400) + '" fill="' + color + '">' + esc(value) + '</text>';
  const section = (label, y) => text(32, y, label, 15, '#344054', 700);
  const row = (item, y, compact) => {
    const color = statusColor(item.status);
    const detail = item.detail ? ' — ' + item.detail : '';
    const label = item.label + detail;
    const node = '<g><rect x="32" y="' + (y - 22) + '" width="896" height="' + (compact ? 30 : 40) +
      '" rx="8" fill="#f8fafc" stroke="#e4e7ec"/>' +
      '<circle cx="50" cy="' + (y - (compact ? 7 : 2)) + '" r="5" fill="' + color + '"/>' +
      text(66, y, label, compact ? 12 : 13, '#344054', 500) +
      text(900, y, statusLabel(item.status), 10, color, 700) + '</g>';
    return item.href ? '<a href="' + esc(item.href) + '" target="_blank" rel="noopener noreferrer">' + node + '</a>' : node;
  };
  let y = 142;
  let body = '';
  body += section('KEY SIGNALS', y); y += 32;
  if (metrics.length) metrics.forEach(item => { body += row(item, y, false); y += rowHeight; });
  else { body += text(40, y, 'No metrics supplied', 12, '#667085'); y += rowHeight; }
  body += section('FINDINGS', y + 2); y += 34;
  if (findings.length) findings.forEach(item => { body += row(item, y, false); y += rowHeight; });
  else { body += text(40, y, 'No findings supplied', 12, '#667085'); y += rowHeight; }
  body += section('EVIDENCE TRACE', y + 2); y += 30;
  if (evidence.length) evidence.forEach(item => { body += row(item, y, true); y += 34; });
  else { body += text(40, y, 'No evidence references supplied', 12, '#667085'); y += 34; }
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ' +
    'viewBox="0 0 ' + width + ' ' + height + '" width="' + width + '" height="' + height +
    '" role="img" aria-labelledby="dashboard-title dashboard-desc">' +
    '<title id="dashboard-title">' + esc(title) + '</title>' +
    '<desc id="dashboard-desc">Evidence-aware status summary. Status labels are explicit and not color-only.</desc>' +
    '<rect width="100%" height="100%" rx="18" fill="#ffffff"/>' +
    '<rect x="0" y="0" width="' + width + '" height="104" rx="18" fill="#101828"/>' +
    text(32, 43, title, 24, '#ffffff', 700) +
    text(32, 70, subtitle || 'Evidence-aware status summary', 12, '#d0d5dd', 400) +
    text(928, 70, revision ? 'REV ' + revision.slice(0, 12) : 'REVISION NOT PROVIDED', 10, '#d0d5dd', 600) +
    body + '<line x1="32" y1="' + (height - 26) + '" x2="928" y2="' + (height - 26) +
    '" stroke="#e4e7ec"/>' + text(32, height - 10, 'Generated from supplied model data • Missing evidence remains unknown', 10, '#667085') +
    '</svg>';
  return { ok: true, errors: [], mode, svg, source_available: true,
    source_bytes: Buffer.byteLength(svg, 'utf8'), rendered_preview_requires_host: true };
}

module.exports = Object.freeze({ renderDashboard, validateModel, escapeXml, safeUrl });
