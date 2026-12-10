/* ADTRA AI บนมือถือ 4.44.8 — documents made on the phone, from what the AI wrote.
   One reader turns the AI's markdown into blocks (headings, paragraphs, lists, tables, code, quotes, pictures);
   the chat shows those blocks, and the same blocks become Word (.docx), Excel (.xlsx), PowerPoint (.pptx), PDF,
   Markdown, plain text, a web page, CSV and subtitles (.srt). Everything is made in this browser: Word and Excel are
   written here with JSZip, PowerPoint with PptxGenJS (both downloaded once from jsDelivr), PDF pages are drawn on a
   canvas so Thai, Chinese and Japanese always look right. Nothing is uploaded. */
const JSZIP = "./runtime/jszip/dist/jszip.min.js";
const PPTXGEN = "./runtime/pptxgenjs/dist/pptxgen.bundle.js";

const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/* ------------------------------------------------------------------ reading markdown into blocks */
const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const LIST_ITEM = /^(\s*)([-*+•]|\d{1,3}[.)])\s+(.*)$/;
const splitRow = (line) => {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|") && !s.endsWith("\\|")) s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, "|").replace(/<br\s*\/?>/gi, "\n").trim());
};
const startsBlock = (lines, i) => {
  const line = lines[i];
  return /^\s*```/.test(line) || /^\s*#{1,6}\s+/.test(line) || /^\s*>/.test(line) || LIST_ITEM.test(line)
    || /^\s*([-*_])(\s*\1){2,}\s*$/.test(line) || (line.includes("|") && TABLE_RULE.test(lines[i + 1] || ""));
};

/** Markdown → blocks: heading, para, list, table, code, quote, hr. Unfinished pieces (while streaming) stay readable. */
export function parseBlocks(text) {
  const lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      const lang = line.replace(/^\s*```/, "").trim();
      const body = [];
      i += 1;
      while (i < lines.length && !/^\s*```/.test(lines[i])) { body.push(lines[i]); i += 1; }
      i += 1;
      blocks.push({ type: "code", lang, text: body.join("\n") });
      continue;
    }
    if (!line.trim()) { i += 1; continue; }
    let m = /^\s*(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (m) { blocks.push({ type: "heading", level: m[1].length, text: m[2] }); i += 1; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { blocks.push({ type: "hr" }); i += 1; continue; }
    if (line.includes("|") && TABLE_RULE.test(lines[i + 1] || "")) {
      const head = splitRow(line);
      const align = splitRow(lines[i + 1]).map((c) => (/^:-+:$/.test(c) ? "center" : /-+:$/.test(c) ? "right" : "left"));
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) { rows.push(splitRow(lines[i])); i += 1; }
      const width = Math.max(head.length, ...rows.map((r) => r.length));
      const pad = (r) => [...r, ...Array(Math.max(0, width - r.length)).fill("")].slice(0, width);
      blocks.push({ type: "table", head: pad(head), align: pad(align).map((a) => a || "left"), rows: rows.map(pad) });
      continue;
    }
    if (/^\s*>/.test(line)) {
      const body = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) { body.push(lines[i].replace(/^\s*>\s?/, "")); i += 1; }
      blocks.push({ type: "quote", text: body.join("\n") });
      continue;
    }
    if (LIST_ITEM.test(line)) {
      const items = [];
      const ordered = /^\s*\d/.test(line);
      const start = ordered ? Number(/\d+/.exec(line)[0]) : 1;
      const base = LIST_ITEM.exec(line)[1].length;
      while (i < lines.length) {
        const item = LIST_ITEM.exec(lines[i]);
        if (item) {
          let body = item[3];
          let check = null;
          const box = /^\[( |x|X)\]\s+(.*)$/.exec(body);
          if (box) { check = box[1] !== " "; body = box[2]; }
          items.push({ text: body, level: item[1].length > base + 1 ? 1 : 0, check });
          i += 1;
        } else if (lines[i].trim() && /^\s{2,}\S/.test(lines[i]) && items.length) {
          items[items.length - 1].text += `\n${lines[i].trim()}`;
          i += 1;
        } else break;
      }
      blocks.push({ type: "list", ordered, start, items });
      continue;
    }
    const body = [line];
    i += 1;
    while (i < lines.length && lines[i].trim() && !startsBlock(lines, i)) { body.push(lines[i]); i += 1; }
    blocks.push({ type: "para", text: body.join("\n") });
  }
  return blocks;
}

/** Inline marks → runs: bold, italic, code, strike, links (http/https only). */
export function inlineRuns(text) {
  const runs = [];
  const re = /\*\*(.+?)\*\*|__(.+?)__|`([^`\n]+)`|~~(.+?)~~|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(?<![\p{L}\p{N}*])\*(?!\s)([^*\n]+?)\*(?![\p{L}\p{N}*])|(?<![\p{L}\p{N}_])_(?!\s)([^_\n]+?)_(?![\p{L}\p{N}_])/gu;
  const s = String(text || "");
  let at = 0;
  let m;
  while ((m = re.exec(s))) {
    if (m.index > at) runs.push({ t: s.slice(at, m.index) });
    if (m[1] !== undefined || m[2] !== undefined) runs.push({ t: m[1] ?? m[2], b: true });
    else if (m[3] !== undefined) runs.push({ t: m[3], c: true });
    else if (m[4] !== undefined) runs.push({ t: m[4], s: true });
    else if (m[5] !== undefined) runs.push({ t: m[5], href: m[6] });
    else runs.push({ t: m[7] ?? m[8], i: true });
    at = m.index + m[0].length;
  }
  if (at < s.length) runs.push({ t: s.slice(at) });
  return runs.filter((r) => r.t);
}
const plainInline = (text) => inlineRuns(text).map((r) => r.t).join("");

function inlineHtml(text) {
  return inlineRuns(text).map((r) => {
    let h = esc(r.t).replace(/\n/g, "<br>");
    if (r.c) return `<code>${h}</code>`;
    if (r.href) return `<a href="${esc(r.href)}" target="_blank" rel="noopener noreferrer">${h}</a>`;
    if (r.b) h = `<b>${h}</b>`;
    if (r.i) h = `<i>${h}</i>`;
    if (r.s) h = `<s>${h}</s>`;
    return h;
  }).join("");
}

/** The chat's view of an answer: every piece escaped, tables as real tables. */
export function blocksHtml(blocks) {
  return blocks.map((b) => {
    if (b.type === "heading") return `<b class="h h${Math.min(3, b.level)}">${inlineHtml(b.text)}</b>`;
    if (b.type === "hr") return "<hr>";
    if (b.type === "code") return `<pre><code>${esc(b.text)}</code></pre>`;
    if (b.type === "quote") return `<blockquote>${inlineHtml(b.text)}</blockquote>`;
    if (b.type === "image") return b.url ? `<img class="doc-img" src="${esc(b.url)}" alt="${esc(b.alt || "")}" />` : "";
    if (b.type === "list") {
      const tag = b.ordered ? "ol" : "ul";
      return `<${tag}${b.ordered && b.start !== 1 ? ` start="${b.start}"` : ""}>${b.items.map((it) => `<li class="${it.level ? "sub" : ""}${it.check !== null ? " task" : ""}">${it.check === true ? "☑ " : it.check === false ? "☐ " : ""}${inlineHtml(it.text)}</li>`).join("")}</${tag}>`;
    }
    if (b.type === "table") {
      const cell = (tag, text, k) => `<${tag}${b.align[k] && b.align[k] !== "left" ? ` style="text-align:${b.align[k]}"` : ""}>${inlineHtml(text)}</${tag}>`;
      return `<div class="tbl"><table><thead><tr>${b.head.map((h, k) => cell("th", h, k)).join("")}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c, k) => cell("td", c, k)).join("")}</tr>`).join("")}</tbody></table></div>`;
    }
    return `<p>${inlineHtml(b.text)}</p>`;
  }).join("");
}
export const md = (text) => blocksHtml(parseBlocks(text));

/** Plain text (for reading aloud, .txt and search). */
export function plainText(blocks) {
  return blocks.map((b) => {
    if (b.type === "heading") return plainInline(b.text);
    if (b.type === "hr") return "—";
    if (b.type === "code") return b.text;
    if (b.type === "quote") return plainInline(b.text);
    if (b.type === "list") return b.items.map((it, k) => `${it.level ? "    " : ""}${b.ordered ? `${b.start + k}.` : "•"} ${plainInline(it.text)}`).join("\n");
    if (b.type === "table") return [b.head, ...b.rows].map((r) => r.map(plainInline).join("\t")).join("\n");
    if (b.type === "image") return b.alt ? `[${b.alt}]` : "";
    return plainInline(b.text);
  }).filter(Boolean).join("\n\n");
}
export function titleOf(text, fallback = "ADTRA") {
  const blocks = parseBlocks(text);
  const head = blocks.find((b) => b.type === "heading");
  const first = head ? plainInline(head.text) : plainInline(blocks.find((b) => b.type === "para")?.text || "");
  return (first || fallback).replace(/\s+/g, " ").trim().slice(0, 80) || fallback;
}

/* ------------------------------------------------------------------ small helpers */
let zipPromise = null;
function loadScript(src, ready) {
  return new Promise((resolve, reject) => {
    if (ready()) return resolve(ready());
    const script = document.createElement("script");
    script.src = src;
    script.crossOrigin = "anonymous";
    script.onload = () => (ready() ? resolve(ready()) : reject(new Error(src)));
    script.onerror = () => reject(new Error(src));
    document.head.append(script);
  });
}
const jszip = () => (zipPromise ||= loadScript(JSZIP, () => window.JSZip));
let pptxPromise = null;
const pptxgen = () => (pptxPromise ||= loadScript(PPTXGEN, () => window.PptxGenJS));

const xml = (value) => String(value ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const THAI = /[฀-๿]/;
let segmenter = null;
function words(text, lang = "th") {
  try {
    segmenter ||= new Intl.Segmenter(lang, { granularity: "word" });
    return [...segmenter.segment(text)].map((s) => s.segment);
  } catch {
    return String(text).split(/(\s+)/).filter(Boolean);
  }
}
/* Word does not know where Thai words end, so long Thai lines would break in the middle of a word: a zero-width
   space between Thai words lets it wrap where a person would. */
function thaiBreaks(text) {
  if (!THAI.test(text)) return text;
  const parts = words(text);
  let out = "";
  for (let k = 0; k < parts.length; k += 1) {
    if (k && THAI.test(parts[k]) && THAI.test(parts[k - 1])) out += "​";
    out += parts[k];
  }
  return out;
}
const stamp = (d = new Date()) => d.toISOString().replace(/\.\d+Z$/, "Z");
export function fileName(title, ext, at = Date.now()) {
  const d = new Date(at);
  const pad = (n) => String(n).padStart(2, "0");
  const ascii = String(title || "").normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 40).replace(/^-+|-+$/g, "");
  return `adtra-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${ascii ? `-${ascii}` : ""}.${ext}`;
}
const coreXml = (title) => `${HEAD}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xml(title)}</dc:title><dc:creator>ADTRA AI</dc:creator><cp:lastModifiedBy>ADTRA AI</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${stamp()}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${stamp()}</dcterms:modified></cp:coreProperties>`;
const appXml = (app) => `${HEAD}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>${xml(app)}</Application></Properties>`;
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PKG_REL = "http://schemas.openxmlformats.org/package/2006/relationships";

/* ------------------------------------------------------------------ Word (.docx) */
const W_NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const DOCX_STYLES = `${HEAD}<w:styles ${W_NS}>
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Microsoft YaHei" w:cs="Leelawadee UI"/><w:sz w:val="23"/><w:szCs w:val="26"/><w:lang w:val="en-US" w:eastAsia="zh-CN" w:bidi="th-TH"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="300" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="80"/></w:pPr><w:rPr><w:b/><w:bCs/><w:color w:val="0B4FC4"/><w:sz w:val="44"/><w:szCs w:val="48"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Subtitle"><w:name w:val="Subtitle"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="6" w:color="1F6FEB"/></w:pBdr><w:spacing w:after="240"/></w:pPr><w:rPr><w:color w:val="5B6B86"/><w:sz w:val="20"/><w:szCs w:val="22"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="280" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:bCs/><w:color w:val="0B4FC4"/><w:sz w:val="34"/><w:szCs w:val="38"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="220" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:bCs/><w:color w:val="0D1B34"/><w:sz w:val="29"/><w:szCs w:val="32"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="180" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:bCs/><w:color w:val="1F6FEB"/><w:sz w:val="25"/><w:szCs w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="60"/><w:ind w:left="720"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:qFormat/><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="8" w:color="9DB8E8"/></w:pBdr><w:ind w:left="284"/></w:pPr><w:rPr><w:i/><w:iCs/><w:color w:val="5B6B86"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F2F6FD"/><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="19"/><w:szCs w:val="19"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Caption"><w:name w:val="caption"/><w:basedOn w:val="Normal"/><w:pPr><w:jc w:val="center"/></w:pPr><w:rPr><w:color w:val="5B6B86"/><w:sz w:val="18"/><w:szCs w:val="20"/></w:rPr></w:style>
</w:styles>`;
const NUMBERING = (orderedNums) => `${HEAD}<w:numbering ${W_NS}>
<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl><w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="◦"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="1440" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>
<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/><w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl><w:lvl w:ilvl="1"><w:start w:val="1"/><w:numFmt w:val="lowerLetter"/><w:lvlText w:val="%2."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="1440" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>
<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>
${orderedNums.map(({ id, start }) => `<w:num w:numId="${id}"><w:abstractNumId w:val="1"/><w:lvlOverride w:ilvl="0"><w:startOverride w:val="${start}"/></w:lvlOverride></w:num>`).join("\n")}
</w:numbering>`;

function docxRuns(text, { links, bold = false } = {}) {
  return inlineRuns(text).map((r) => {
    const props = [];
    if (r.c) props.push('<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>');
    if (r.b || bold) props.push("<w:b/><w:bCs/>");
    if (r.i) props.push("<w:i/><w:iCs/>");
    if (r.s) props.push("<w:strike/>");
    if (r.href) props.push('<w:color w:val="1F6FEB"/>');
    if (r.href) props.push('<w:u w:val="single"/>');
    if (r.c) props.push('<w:shd w:val="clear" w:color="auto" w:fill="EEF2F7"/>');
    const rPr = props.length ? `<w:rPr>${props.join("")}</w:rPr>` : "";
    const body = thaiBreaks(r.t).split("\n").map((part, k) => `<w:r>${rPr}${k ? "<w:br/>" : ""}<w:t xml:space="preserve">${xml(part)}</w:t></w:r>`).join("");
    if (r.href && links) {
      const id = `rIdL${links.length + 1}`;
      links.push({ id, href: r.href });
      return `<w:hyperlink r:id="${id}">${body}</w:hyperlink>`;
    }
    return body;
  }).join("");
}
const para = (style, inner, extra = "") => `<w:p>${style || extra ? `<w:pPr>${style ? `<w:pStyle w:val="${style}"/>` : ""}${extra}</w:pPr>` : ""}${inner}</w:p>`;

/** Word document: real headings (so Word's navigation and table of contents work), lists, tables with a header row. */
export async function makeDocx({ title, text, blocks, images = [] }) {
  const JSZip = await jszip();
  blocks ||= parseBlocks(text);
  const links = [];
  const media = [];
  const ordered = [];
  const body = [];
  let nextNum = 2;
  if (title) {
    body.push(para("Title", docxRuns(title)));
    body.push(para("Subtitle", docxRuns(`ADTRA AI · ${new Date().toLocaleDateString()}`)));
  }
  const TEXT_W = 9638;
  for (const b of blocks) {
    if (b.type === "heading") {
      if (title && b.level === 1 && plainInline(b.text).trim() === title.trim()) continue;
      body.push(para(`Heading${Math.min(3, b.level)}`, docxRuns(b.text)));
    } else if (b.type === "para") body.push(para("", docxRuns(b.text, { links })));
    else if (b.type === "quote") body.push(para("Quote", docxRuns(b.text, { links })));
    else if (b.type === "hr") body.push(para("", "", '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="C9D3E3"/></w:pBdr>'));
    else if (b.type === "code") for (const line of b.text.split("\n")) body.push(para("Code", `<w:r><w:t xml:space="preserve">${xml(line || " ")}</w:t></w:r>`));
    else if (b.type === "list") {
      let numId = 1;
      if (b.ordered) { numId = nextNum; nextNum += 1; ordered.push({ id: numId, start: b.start || 1 }); }
      for (const it of b.items) {
        const mark = it.check === true ? "☑ " : it.check === false ? "☐ " : "";
        body.push(para("ListParagraph", (mark ? `<w:r><w:t xml:space="preserve">${mark}</w:t></w:r>` : "") + docxRuns(it.text, { links }), `<w:numPr><w:ilvl w:val="${it.level}"/><w:numId w:val="${numId}"/></w:numPr>`));
      }
    } else if (b.type === "table") {
      const cols = b.head.length || 1;
      const weight = b.head.map((h, k) => Math.max(4, Math.min(40, Math.max(plainInline(h).length, ...b.rows.map((r) => plainInline(r[k] || "").length)))));
      const sum = weight.reduce((a, w) => a + w, 0) || 1;
      const widths = weight.map((w) => Math.round((TEXT_W * w) / sum));
      const border = (side) => `<w:${side} w:val="single" w:sz="4" w:space="0" w:color="C9D3E3"/>`;
      const cell = (textValue, k, header) => `<w:tc><w:tcPr><w:tcW w:w="${widths[k]}" w:type="dxa"/>${header ? '<w:shd w:val="clear" w:color="auto" w:fill="EAF2FF"/>' : ""}</w:tcPr>${para("", docxRuns(textValue, { links, bold: header }), `<w:spacing w:after="40"/>${b.align[k] === "center" ? '<w:jc w:val="center"/>' : b.align[k] === "right" ? '<w:jc w:val="right"/>' : ""}`)}</w:tc>`;
      body.push(`<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${["top", "left", "bottom", "right", "insideH", "insideV"].map(border).join("")}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="04A0" w:firstRow="1" w:lastRow="0" w:firstColumn="1" w:lastColumn="0" w:noHBand="0" w:noVBand="1"/></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>`
        + `<w:tr><w:trPr><w:tblHeader/></w:trPr>${b.head.map((h, k) => cell(h, k, true)).join("")}</w:tr>`
        + b.rows.map((r) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${Array.from({ length: cols }, (_, k) => cell(r[k] || "", k, false)).join("")}</w:tr>`).join("")
        + "</w:tbl>");
      body.push(para("", ""));
    }
  }
  // Pictures (a set the AI drew): one per page width, with its caption.
  for (const [k, img] of images.entries()) {
    const bytes = new Uint8Array(await img.blob.arrayBuffer());
    const id = `rIdM${k + 1}`;
    const name = `image${k + 1}.${/jpe?g/.test(img.blob.type) ? "jpeg" : "png"}`;
    media.push({ id, name, bytes });
    const ratio = (img.height || 1) / (img.width || 1);
    const cx = Math.round(5.9 * 914400);
    const cy = Math.round(cx * ratio);
    body.push(`<w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${k + 1}" name="Picture ${k + 1}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${k + 1}" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`);
    if (img.caption) body.push(para("Caption", docxRuns(img.caption)));
  }
  const zip = new JSZip();
  const types = [
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Default Extension="png" ContentType="image/png"/>',
    '<Default Extension="jpeg" ContentType="image/jpeg"/>',
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>',
    '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>',
    '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>',
    '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>',
    '<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>',
  ];
  zip.file("[Content_Types].xml", `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">${types.join("")}</Types>`);
  zip.file("_rels/.rels", `${HEAD}<Relationships xmlns="${PKG_REL}"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${REL}/extended-properties" Target="docProps/app.xml"/></Relationships>`);
  zip.file("word/_rels/document.xml.rels", `${HEAD}<Relationships xmlns="${PKG_REL}"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${REL}/numbering" Target="numbering.xml"/>${links.map((l) => `<Relationship Id="${l.id}" Type="${REL}/hyperlink" Target="${xml(l.href)}" TargetMode="External"/>`).join("")}${media.map((m) => `<Relationship Id="${m.id}" Type="${REL}/image" Target="media/${m.name}"/>`).join("")}</Relationships>`);
  zip.file("word/document.xml", `${HEAD}<w:document ${W_NS}><w:body>${body.join("")}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  zip.file("word/styles.xml", DOCX_STYLES);
  zip.file("word/numbering.xml", NUMBERING(ordered));
  for (const m of media) zip.file(`word/media/${m.name}`, m.bytes);
  zip.file("docProps/core.xml", coreXml(title || "ADTRA"));
  zip.file("docProps/app.xml", appXml("ADTRA AI"));
  return zip.generateAsync({ type: "blob", mimeType: MIME.docx, compression: "DEFLATE" });
}

/* ------------------------------------------------------------------ Excel (.xlsx) */
const colName = (n) => { let s = ""; n += 1; while (n) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
const NUMBER = /^[-+]?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/;
function sheetXml(rows, { header = true } = {}) {
  const width = Math.max(1, ...rows.map((r) => r.length));
  const cols = Array.from({ length: width }, (_, k) => Math.max(8, Math.min(60, Math.max(...rows.map((r) => String(r[k] ?? "").split("\n").reduce((m, l) => Math.max(m, [...l].length), 0))) * 1.15 + 2)));
  const cells = rows.map((r, y) => `<row r="${y + 1}">${r.map((value, x) => {
    const ref = `${colName(x)}${y + 1}`;
    const v = String(value ?? "");
    if (!v) return `<c r="${ref}" s="${header && y === 0 ? 1 : 2}"/>`;
    if (!(header && y === 0) && NUMBER.test(v.trim()) && !/^0\d/.test(v.trim())) return `<c r="${ref}" s="3"><v>${Number(v.trim().replace(/,/g, ""))}</v></c>`;
    return `<c r="${ref}" t="inlineStr" s="${header && y === 0 ? 1 : 2}"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
  }).join("")}</row>`).join("");
  const last = `${colName(width - 1)}${rows.length}`;
  return `${HEAD}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><dimension ref="A1:${last}"/><sheetViews><sheetView workbookViewId="0">${header && rows.length > 1 ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : ""}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${cols.map((w, k) => `<col min="${k + 1}" max="${k + 1}" width="${w.toFixed(1)}" customWidth="1"/>`).join("")}</cols><sheetData>${cells}</sheetData>${header && rows.length > 1 ? `<autoFilter ref="A1:${last}"/>` : ""}</worksheet>`;
}
/** Every table becomes its own sheet (header row bold, frozen and filterable, numbers as numbers). */
export async function makeXlsx({ title, text, blocks, sheets }) {
  const JSZip = await jszip();
  blocks ||= parseBlocks(text);
  sheets ||= [];
  if (!sheets.length) {
    let n = 0;
    let lastHeading = "";
    for (const b of blocks) {
      if (b.type === "heading") lastHeading = plainInline(b.text);
      if (b.type === "table") { n += 1; sheets.push({ name: lastHeading || `ตาราง ${n}`, rows: [b.head.map(plainInline), ...b.rows.map((r) => r.map(plainInline))], header: true }); }
    }
  }
  if (!sheets.length) {
    // No table in it: one row per paragraph, list item or heading, so nothing is lost.
    const rows = [];
    for (const b of blocks) {
      if (b.type === "list") b.items.forEach((it, k) => rows.push([b.ordered ? `${b.start + k}.` : "•", plainInline(it.text)]));
      else if (b.type !== "hr") rows.push([plainInline(b.type === "code" ? b.text : b.text || "")]);
    }
    sheets.push({ name: title || "ADTRA", rows: rows.length ? rows : [[""]], header: false });
  }
  const used = new Set();
  const named = sheets.map((s, k) => {
    let name = String(s.name || `Sheet${k + 1}`).replace(/[\\/?*[\]:]/g, " ").trim().slice(0, 31) || `Sheet${k + 1}`;
    while (used.has(name.toLowerCase())) name = `${name.slice(0, 28)} ${k + 1}`;
    used.add(name.toLowerCase());
    return { ...s, name };
  });
  const zip = new JSZip();
  zip.file("[Content_Types].xml", `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${named.map((_, k) => `<Override PartName="/xl/worksheets/sheet${k + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`);
  zip.file("_rels/.rels", `${HEAD}<Relationships xmlns="${PKG_REL}"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="${REL}/extended-properties" Target="docProps/app.xml"/></Relationships>`);
  zip.file("xl/workbook.xml", `${HEAD}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${REL}"><bookViews><workbookView/></bookViews><sheets>${named.map((s, k) => `<sheet name="${xml(s.name)}" sheetId="${k + 1}" r:id="rId${k + 1}"/>`).join("")}</sheets></workbook>`);
  zip.file("xl/_rels/workbook.xml.rels", `${HEAD}<Relationships xmlns="${PKG_REL}">${named.map((_, k) => `<Relationship Id="rId${k + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${k + 1}.xml"/>`).join("")}<Relationship Id="rId${named.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`);
  zip.file("xl/styles.xml", `${HEAD}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF0B4FC4"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEAF2FF"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFC9D3E3"/></left><right style="thin"><color rgb="FFC9D3E3"/></right><top style="thin"><color rgb="FFC9D3E3"/></top><bottom style="thin"><color rgb="FFC9D3E3"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  named.forEach((s, k) => zip.file(`xl/worksheets/sheet${k + 1}.xml`, sheetXml(s.rows, { header: s.header !== false })));
  zip.file("docProps/core.xml", coreXml(title || "ADTRA"));
  zip.file("docProps/app.xml", appXml("ADTRA AI"));
  return zip.generateAsync({ type: "blob", mimeType: MIME.xlsx, compression: "DEFLATE" });
}

/* ------------------------------------------------------------------ PowerPoint (.pptx) */
/** Slides from the blocks: a title slide, then one slide per heading (long ones continue on the next slide). */
export function slidePlan(blocks, title) {
  const slides = [];
  let current = null;
  const open = (name) => { current = { title: name, items: [], table: null, code: null }; slides.push(current); };
  for (const b of blocks) {
    if (b.type === "heading") {
      if (!slides.length && b.level === 1 && !title) { title = plainInline(b.text); continue; }
      if (title && b.level === 1 && plainInline(b.text).trim() === title.trim()) continue;
      open(plainInline(b.text));
      continue;
    }
    if (!current) open(title || "ADTRA");
    if (b.type === "para" || b.type === "quote") {
      for (const sentence of plainInline(b.text).split(/\n+/)) if (sentence.trim()) current.items.push({ text: sentence.trim(), level: 0, plain: true });
    } else if (b.type === "list") b.items.forEach((it, k) => current.items.push({ text: plainInline(it.text), level: it.level, n: b.ordered ? b.start + k : 0 }));
    else if (b.type === "table") { if (current.table || current.items.length > 3) open(current.title); current.table = { head: b.head.map(plainInline), rows: b.rows.map((r) => r.map(plainInline)) }; }
    else if (b.type === "code") { if (current.code) open(current.title); current.code = b.text; }
  }
  // Seven lines a slide at most: the rest carries on, titled the same.
  const out = [];
  for (const s of slides) {
    if (s.items.length <= 7) { out.push(s); continue; }
    for (let k = 0; k < s.items.length; k += 7) out.push({ ...s, items: s.items.slice(k, k + 7), table: k ? null : s.table, code: k ? null : s.code, more: k > 0 });
  }
  return { title: title || "ADTRA", slides: out };
}
export async function makePptx({ title, text, blocks, images = [] }) {
  const PptxGenJS = await pptxgen();
  blocks ||= parseBlocks(text);
  const plan = slidePlan(blocks, title);
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  pptx.title = plan.title;
  pptx.author = "ADTRA AI";
  const FONT = "Leelawadee UI";
  pptx.defineSlideMaster({
    title: "ADTRA",
    background: { color: "FFFFFF" },
    objects: [{ rect: { x: 0, y: 0, w: "100%", h: 0.14, fill: { color: "1F6FEB" } } }, { text: { text: "ADTRA AI", options: { x: 0.5, y: 7.02, w: 4, h: 0.3, fontFace: FONT, fontSize: 10, color: "8DA2C0" } } }],
    slideNumber: { x: 12.3, y: 7.02, w: 0.6, h: 0.3, fontFace: FONT, fontSize: 10, color: "8DA2C0" },
  });
  const cover = pptx.addSlide({ masterName: "ADTRA" });
  cover.background = { color: "F2F6FD" };
  cover.addText(plan.title, { x: 0.8, y: 2.3, w: 11.7, h: 1.6, fontFace: FONT, fontSize: 40, bold: true, color: "0B4FC4", valign: "middle" });
  cover.addText(new Date().toLocaleDateString(), { x: 0.8, y: 3.95, w: 11.7, h: 0.5, fontFace: FONT, fontSize: 16, color: "5B6B86" });
  for (const s of plan.slides) {
    const slide = pptx.addSlide({ masterName: "ADTRA" });
    slide.addText(s.more ? `${s.title} (ต่อ)` : s.title, { x: 0.6, y: 0.35, w: 12.1, h: 0.9, fontFace: FONT, fontSize: 28, bold: true, color: "0B4FC4", valign: "middle", fit: "shrink" });
    let y = 1.4;
    if (s.items.length) {
      const h = s.table || s.code ? Math.min(2.4, 0.5 * s.items.length + 0.2) : 5.4;
      slide.addText(s.items.map((it) => ({ text: it.text, options: { bullet: it.plain ? false : it.n ? { type: "number", numberStartAt: it.n } : true, indentLevel: it.level, breakLine: true, paraSpaceAfter: 6 } })), { x: 0.7, y, w: 11.9, h, fontFace: FONT, fontSize: s.items.length > 5 ? 18 : 20, color: "0D1B34", valign: "top", fit: "shrink" });
      y += h + 0.15;
    }
    if (s.table) {
      const rows = [s.table.head.map((t) => ({ text: t, options: { bold: true, color: "0B4FC4", fill: { color: "EAF2FF" } } })), ...s.table.rows.map((r) => r.map((t) => ({ text: t })))];
      slide.addTable(rows, { x: 0.7, y, w: 11.9, fontFace: FONT, fontSize: 13, color: "0D1B34", border: { type: "solid", pt: 0.75, color: "C9D3E3" }, autoPage: true, autoPageRepeatHeader: true, newSlideStartY: 1.2 });
    } else if (s.code) {
      slide.addText(s.code.split("\n").slice(0, 18).join("\n"), { x: 0.7, y, w: 11.9, h: Math.max(1, 6.8 - y), fontFace: "Consolas", fontSize: 12, color: "0D1B34", fill: { color: "F2F6FD" }, valign: "top", fit: "shrink" });
    }
  }
  for (const img of images) {
    const slide = pptx.addSlide({ masterName: "ADTRA" });
    const data = await blobToDataUrl(img.blob);
    const ratio = (img.width || 1) / (img.height || 1);
    const h = 5.9;
    const w = Math.min(12, h * ratio);
    slide.addImage({ data: data.replace(/^data:/, ""), x: (13.33 - w) / 2, y: 0.45, w, h: w / ratio });
    if (img.caption) slide.addText(img.caption, { x: 0.6, y: 6.45, w: 12.1, h: 0.45, fontFace: FONT, fontSize: 14, color: "5B6B86", align: "center", fit: "shrink" });
  }
  return pptx.write({ outputType: "blob" });
}
const blobToDataUrl = (blob) => new Promise((resolve) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.readAsDataURL(blob); });

/* ------------------------------------------------------------------ PDF (pages drawn on a canvas) */
const PAGE = { w: 1240, h: 1754, m: 112 };
const FONT = '"Noto Sans Thai","Leelawadee UI","Tahoma","Microsoft YaHei","Yu Gothic",system-ui,sans-serif';
const MONO = 'ui-monospace,Consolas,"Courier New",monospace';
const fontOf = (run, size, base = {}) => `${run.i || base.i ? "italic " : ""}${run.b || base.b ? 700 : 400} ${size}px ${run.c ? MONO : FONT}`;

/** Lays text out into lines that fit the width, breaking Thai between words. */
function layoutRuns(ctx, runs, size, width, base = {}) {
  const lines = [];
  let line = [];
  let x = 0;
  const flush = () => { lines.push({ items: line, width: x }); line = []; x = 0; };
  for (const run of runs) {
    const parts = run.t.split("\n");
    parts.forEach((part, k) => {
      if (k) flush();
      ctx.font = fontOf(run, size, base);
      for (const piece of words(part)) {
        let text = piece;
        let w = ctx.measureText(text).width;
        if (!line.length && /^\s+$/.test(text)) continue;
        if (x + w > width && line.length) {
          flush();
          if (/^\s+$/.test(text)) continue;
        }
        while (w > width) {
          // One word wider than the line (a long URL): cut it by characters.
          let cut = text.length;
          while (cut > 1 && ctx.measureText(text.slice(0, cut)).width > width - x) cut -= 1;
          line.push({ text: text.slice(0, cut), run, x, w: ctx.measureText(text.slice(0, cut)).width });
          flush();
          text = text.slice(cut);
          w = ctx.measureText(text).width;
        }
        line.push({ text, run, x, w });
        x += w;
      }
    });
  }
  if (line.length || !lines.length) flush();
  return lines;
}

/** Draws every page; each page is handed over as a JPEG as soon as it is full, so long documents fit in a phone's memory. */
export async function renderPages({ title, text, blocks, images = [] }, onPage) {
  try { await document.fonts?.ready; } catch { /* fine */ }
  blocks ||= parseBlocks(text);
  const { w: W, h: H, m: M } = PAGE;
  const CW = W - 2 * M;
  let canvas = null;
  let ctx = null;
  let y = 0;
  let page = 0;
  const finish = async () => {
    if (!canvas) return;
    ctx.font = `400 20px ${FONT}`;
    ctx.fillStyle = "#8da2c0";
    ctx.textAlign = "left";
    ctx.fillText("ADTRA AI", M, H - 56);
    ctx.textAlign = "right";
    ctx.fillText(String(page), W - M, H - 56);
    ctx.textAlign = "left";
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
    await onPage(blob, page, canvas);
    canvas.width = 0;
    canvas.height = 0;
    canvas = null;
  };
  const newPage = async () => {
    await finish();
    page += 1;
    canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = "#1f6feb";
    ctx.fillRect(0, 0, W, 10);
    ctx.textBaseline = "alphabetic";
    y = M;
  };
  const room = async (need) => { if (y + need > H - M) await newPage(); };
  const drawLines = async (lines, size, { x0 = M, color = "#0d1b34", lh = 1.6, base = {}, align = "left", cellW = 0 } = {}) => {
    for (const line of lines) {
      await room(size * lh);
      let dx = 0;
      if (align === "center") dx = (cellW - line.width) / 2;
      if (align === "right") dx = cellW - line.width;
      for (const item of line.items) {
        ctx.font = fontOf(item.run, size, base);
        ctx.fillStyle = item.run.href ? "#1f6feb" : item.run.c ? "#0b4fc4" : color;
        ctx.fillText(item.text, x0 + dx + item.x, y + size);
        if (item.run.s) ctx.fillRect(x0 + dx + item.x, y + size * 0.65, item.w, 2);
        if (item.run.href) ctx.fillRect(x0 + dx + item.x, y + size * 1.12, item.w, 1.5);
      }
      y += size * lh;
    }
  };
  await newPage();
  if (title) {
    const lines = layoutRuns(ctx, [{ t: title, b: true }], 54, CW);
    await drawLines(lines, 54, { color: "#0b4fc4", lh: 1.35 });
    y += 6;
    ctx.font = `400 22px ${FONT}`;
    ctx.fillStyle = "#5b6b86";
    ctx.fillText(`ADTRA AI · ${new Date().toLocaleDateString()}`, M, y + 22);
    y += 46;
    ctx.fillStyle = "#1f6feb";
    ctx.fillRect(M, y, CW, 3);
    y += 34;
  }
  for (const b of blocks) {
    if (b.type === "heading") {
      if (title && b.level === 1 && plainInline(b.text).trim() === title.trim()) continue;
      const size = [0, 42, 35, 30, 28, 27, 27][b.level] || 28;
      y += b.level === 1 ? 26 : 18;
      await room(size * 3);
      await drawLines(layoutRuns(ctx, inlineRuns(b.text), size, CW, { b: true }), size, { color: b.level === 1 ? "#0b4fc4" : b.level === 3 ? "#1f6feb" : "#0d1b34", lh: 1.4, base: { b: true } });
      y += 6;
    } else if (b.type === "para") {
      await drawLines(layoutRuns(ctx, inlineRuns(b.text), 27, CW), 27);
      y += 14;
    } else if (b.type === "quote") {
      const lines = layoutRuns(ctx, inlineRuns(b.text), 27, CW - 40, { i: true });
      const top = y;
      await drawLines(lines, 27, { x0: M + 40, color: "#5b6b86", base: { i: true } });
      ctx.fillStyle = "#9db8e8";
      ctx.fillRect(M + 8, Math.max(M, top), 6, Math.max(20, y - Math.max(M, top)));
      y += 14;
    } else if (b.type === "hr") {
      await room(30);
      ctx.fillStyle = "#c9d3e3";
      ctx.fillRect(M, y + 12, CW, 2);
      y += 30;
    } else if (b.type === "list") {
      for (const [k, it] of b.items.entries()) {
        const indent = 46 + it.level * 40;
        const mark = it.check === true ? "☑" : it.check === false ? "☐" : b.ordered ? `${b.start + k}.` : it.level ? "◦" : "•";
        const lines = layoutRuns(ctx, inlineRuns(it.text), 27, CW - indent);
        await room(27 * 1.6);
        ctx.font = `700 27px ${FONT}`;
        ctx.fillStyle = "#1f6feb";
        ctx.fillText(mark, M + indent - 40 + (b.ordered ? -6 : 6), y + 27);
        await drawLines(lines, 27, { x0: M + indent });
        y += 4;
      }
      y += 10;
    } else if (b.type === "code") {
      ctx.font = `400 22px ${MONO}`;
      const lines = [];
      for (const raw of b.text.split("\n")) {
        let rest = raw || " ";
        while (rest.length) {
          let cut = rest.length;
          while (cut > 1 && ctx.measureText(rest.slice(0, cut)).width > CW - 40) cut -= 1;
          lines.push(rest.slice(0, cut));
          rest = rest.slice(cut);
        }
      }
      y += 6;
      for (const line of lines) {
        await room(34);
        ctx.fillStyle = "#f2f6fd";
        ctx.fillRect(M, y, CW, 34);
        ctx.font = `400 22px ${MONO}`;
        ctx.fillStyle = "#0d1b34";
        ctx.fillText(line, M + 20, y + 25);
        y += 34;
      }
      y += 18;
    } else if (b.type === "table") {
      const cols = b.head.length || 1;
      const pad = 14;
      const size = cols > 5 ? 20 : 23;
      ctx.font = `700 ${size}px ${FONT}`;
      const natural = b.head.map((h, k) => Math.min(CW * 0.6, Math.max(70, ...[h, ...b.rows.map((r) => r[k] || "")].map((t) => { ctx.font = `${t === h ? 700 : 400} ${size}px ${FONT}`; return ctx.measureText(plainInline(t)).width + pad * 2; }))));
      const sum = natural.reduce((a, w) => a + w, 0);
      const widths = natural.map((w) => (w * CW) / sum);
      const rowOf = (cells, header) => cells.map((t, k) => layoutRuns(ctx, inlineRuns(t), size, widths[k] - pad * 2, header ? { b: true } : {}));
      const drawRow = async (cells, header) => {
        const laid = rowOf(cells, header);
        const hRow = Math.max(...laid.map((l) => l.length)) * size * 1.45 + pad * 2;
        if (y + hRow > H - M) { await newPage(); if (!header) await drawRow(b.head, true); }
        let x = M;
        if (header) { ctx.fillStyle = "#eaf2ff"; ctx.fillRect(M, y, CW, hRow); }
        ctx.strokeStyle = "#c9d3e3";
        ctx.lineWidth = 2;
        for (const [k, lines] of laid.entries()) {
          ctx.strokeRect(x, y, widths[k], hRow);
          let ly = y + pad;
          for (const line of lines) {
            let dx = 0;
            const inner = widths[k] - pad * 2;
            if (b.align[k] === "center") dx = (inner - line.width) / 2;
            if (b.align[k] === "right") dx = inner - line.width;
            for (const item of line.items) {
              ctx.font = fontOf(item.run, size, header ? { b: true } : {});
              ctx.fillStyle = header ? "#0b4fc4" : "#0d1b34";
              ctx.fillText(item.text, x + pad + dx + item.x, ly + size);
            }
            ly += size * 1.45;
          }
          x += widths[k];
        }
        y += hRow;
      };
      y += 6;
      await drawRow(b.head, true);
      for (const r of b.rows) await drawRow(Array.from({ length: cols }, (_, k) => r[k] || ""), false);
      y += 22;
    }
  }
  for (const img of images) {
    const bitmap = await createImageBitmap(img.blob);
    const scale = Math.min(CW / bitmap.width, (H - 2 * M - 80) / bitmap.height);
    const w = bitmap.width * scale;
    const h = bitmap.height * scale;
    await room(h + 60);
    ctx.drawImage(bitmap, M + (CW - w) / 2, y, w, h);
    bitmap.close?.();
    y += h + 12;
    if (img.caption) await drawLines(layoutRuns(ctx, [{ t: img.caption }], 22, CW), 22, { color: "#5b6b86" });
    y += 18;
  }
  await finish();
  return page;
}

const pdfText = (s) => `<FEFF${[...String(s)].map((ch) => { const cp = ch.codePointAt(0); if (cp > 0xffff) { const v = cp - 0x10000; return ((0xd800 + (v >> 10)).toString(16) + (0xdc00 + (v & 0x3ff)).toString(16)).toUpperCase(); } return cp.toString(16).padStart(4, "0").toUpperCase(); }).join("")}>`;
/** A real PDF file (A4) whose pages are the pictures drawn above. */
export async function makePdf(input) {
  const enc = new TextEncoder();
  const parts = [];
  let offset = 0;
  const offsets = [];
  const push = (data) => { const bytes = typeof data === "string" ? enc.encode(data) : data; parts.push(bytes); offset += bytes.length; };
  const pages = [];
  await renderPages(input, async (blob) => { pages.push(new Uint8Array(await blob.arrayBuffer())); });
  const n = pages.length;
  const PW = 595.28;
  const PH = 841.89;
  push(new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52, 10, 37, 226, 227, 207, 211, 10])); // %PDF-1.4 and a binary comment
  const obj = (num, ...body) => { offsets[num] = offset; push(`${num} 0 obj\n`); for (const b of body) push(b); push("\nendobj\n"); };
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, `<< /Type /Pages /Kids [${pages.map((_, i) => `${4 + i * 3} 0 R`).join(" ")}] /Count ${n} >>`);
  obj(3, `<< /Title ${pdfText(input.title || "ADTRA")} /Producer (ADTRA AI) /Creator (ADTRA AI) >>`);
  pages.forEach((jpg, i) => {
    const page = 4 + i * 3;
    obj(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im${i} ${page + 2} 0 R >> /ProcSet [/PDF /ImageC] >> /Contents ${page + 1} 0 R >>`);
    const content = `q ${PW} 0 0 ${PH} 0 0 cm /Im${i} Do Q`;
    obj(page + 1, `<< /Length ${content.length} >>\nstream\n`, content, "\nendstream");
    obj(page + 2, `<< /Type /XObject /Subtype /Image /Width ${PAGE.w} /Height ${PAGE.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`, jpg, "\nendstream");
  });
  const size = 4 + n * 3;
  const xref = offset;
  push(`xref\n0 ${size}\n0000000000 65535 f \n`);
  for (let k = 1; k < size; k += 1) push(`${String(offsets[k]).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size ${size} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: MIME.pdf });
}

/* ------------------------------------------------------------------ the small formats */
const csvCell = (v) => { const s = String(v ?? ""); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export function makeCsv({ text, blocks }) {
  blocks ||= parseBlocks(text);
  const tables = blocks.filter((b) => b.type === "table");
  const rows = tables.length ? tables.flatMap((t, k) => [...(k ? [[]] : []), t.head.map(plainInline), ...t.rows.map((r) => r.map(plainInline))]) : plainText(blocks).split("\n").map((l) => [l]);
  return new Blob(["﻿", rows.map((r) => r.map(csvCell).join(",")).join("\r\n")], { type: MIME.csv });
}
export function makeHtml({ title, text, blocks }) {
  blocks ||= parseBlocks(text);
  const page = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title || "ADTRA")}</title><style>body{font:16px/1.65 "Noto Sans Thai","Leelawadee UI",system-ui,sans-serif;color:#0d1b34;max-width:820px;margin:0 auto;padding:32px 20px}h1{color:#0b4fc4}.h{display:block;font-size:1.25em;margin:1.1em 0 .4em}.h1{font-size:1.6em;color:#0b4fc4}table{border-collapse:collapse;width:100%}th,td{border:1px solid #c9d3e3;padding:6px 10px;vertical-align:top}th{background:#eaf2ff;color:#0b4fc4}pre{background:#0f1b33;color:#e6edf9;padding:12px;border-radius:8px;overflow:auto}blockquote{border-left:4px solid #9db8e8;margin:0;padding:4px 14px;color:#5b6b86}small{color:#5b6b86}</style></head><body>${title ? `<h1>${esc(title)}</h1><small>ADTRA AI · ${esc(new Date().toLocaleString())}</small>` : ""}${blocksHtml(blocks)}</body></html>`;
  return new Blob([page], { type: MIME.html });
}
const srtTime = (s) => { const ms = Math.max(0, Math.round(s * 1000)); const h = Math.floor(ms / 3600000); const m = Math.floor((ms % 3600000) / 60000); const sec = Math.floor((ms % 60000) / 1000); return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")},${String(ms % 1000).padStart(3, "0")}`; };
export function makeSrt({ segments = [] }) {
  return new Blob([segments.filter((s) => s.text.trim()).map((s, k) => `${k + 1}\n${srtTime(s.start)} --> ${srtTime(Math.max(s.end, s.start + 0.5))}\n${s.text.trim()}\n`).join("\n")], { type: MIME.srt });
}

export const MIME = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  pdf: "application/pdf",
  md: "text/markdown",
  txt: "text/plain",
  html: "text/html",
  csv: "text/csv",
  srt: "application/x-subrip",
};
/** What each format is called on the buttons. */
export const FORMATS = [
  ["docx", "Word"], ["pdf", "PDF"], ["xlsx", "Excel"], ["pptx", "PowerPoint"], ["md", "Markdown"], ["txt", "TXT"], ["html", "HTML"], ["csv", "CSV"],
];

/** One call for every format. Returns { blob, name, mime, ext }. */
export async function makeFile(format, input) {
  const ext = format;
  const title = input.title || titleOf(input.text || "");
  const data = { ...input, title, blocks: input.blocks || parseBlocks(input.text || "") };
  let blob;
  if (format === "docx") blob = await makeDocx(data);
  else if (format === "xlsx") blob = await makeXlsx(data);
  else if (format === "pptx") blob = await makePptx(data);
  else if (format === "pdf") blob = await makePdf(data);
  else if (format === "csv") blob = makeCsv(data);
  else if (format === "html") blob = makeHtml(data);
  else if (format === "srt") blob = makeSrt(data);
  else if (format === "txt") blob = new Blob([title && !plainText(data.blocks).startsWith(title) ? `${title}\n\n` : "", plainText(data.blocks)], { type: MIME.txt });
  else blob = new Blob([input.text || ""], { type: MIME.md });
  return { blob, name: fileName(title, ext), mime: MIME[format] || blob.type, ext, title };
}

/** A page-like preview of a document made here (the same blocks the file was written from). */
export function previewHtml(format, { title, text, segments }) {
  const blocks = parseBlocks(text || "");
  if (format === "pptx") {
    const plan = slidePlan(blocks, title);
    return `<div class="slides"><div class="slide cover"><b>${esc(plan.title)}</b></div>${plan.slides.map((s) => `<div class="slide"><b>${esc(s.title)}${s.more ? " (ต่อ)" : ""}</b>${s.items.length ? `<ul>${s.items.map((it) => `<li class="${it.level ? "sub" : ""}">${esc(it.text)}</li>`).join("")}</ul>` : ""}${s.table ? blocksHtml([{ type: "table", head: s.table.head, align: s.table.head.map(() => "left"), rows: s.table.rows.slice(0, 6) }]) : ""}${s.code ? `<pre>${esc(s.code.split("\n").slice(0, 8).join("\n"))}</pre>` : ""}</div>`).join("")}</div>`;
  }
  if (format === "srt" && segments?.length) {
    return `<div class="doc-page">${segments.slice(0, 400).map((s) => `<p><small>${srtTime(s.start).slice(0, 8)}</small> ${esc(s.text)}</p>`).join("")}</div>`;
  }
  if (format === "xlsx" || format === "csv") {
    const tables = blocks.filter((b) => b.type === "table");
    if (tables.length) return `<div class="doc-page sheet">${blocksHtml(tables)}</div>`;
  }
  // The document's own "# title" is the title: shown once.
  const body = title && blocks[0]?.type === "heading" && plainInline(blocks[0].text).trim() === String(title).trim() ? blocks.slice(1) : blocks;
  return `<div class="doc-page">${title ? `<b class="h h1">${esc(title)}</b>` : ""}${blocksHtml(body)}</div>`;
}
