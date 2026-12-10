/* ADTRA AI บนมือถือ 4.44.8 — what makes the AI on the phone answer better without a bigger model:
   - things the person asked it to remember ("จำไว้ว่า…"), kept on this phone and told to the AI every time;
   - a knowledge shelf: documents the person chose to teach it, searched for the best passages for each question
     (word-level search that understands Thai word boundaries — no extra model to download);
   - today's date and time, and how to lay an answer out (tables for comparisons, headings for documents);
   - recognising "draw …", "make it a Word file …", "remember …" in the chat, so the right tool runs.
   None of this leaves the phone. It does not change the model's weights: it is teaching by memory and notes. */
let segmenter = null;
function tokens(text) {
  const s = String(text || "").toLowerCase();
  try {
    segmenter ||= new Intl.Segmenter("th", { granularity: "word" });
    return [...segmenter.segment(s)].filter((p) => p.isWordLike).map((p) => p.segment).filter((w) => w.length > 1 || /[฀-๿぀-鿿]/.test(w));
  } catch {
    return s.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
  }
}
const STOP = new Set(["the", "and", "for", "that", "this", "with", "what", "how", "are", "you", "ที่", "และ", "การ", "ของ", "ใน", "เป็น", "ได้", "ให้", "มี", "ไม่", "ครับ", "ค่ะ", "คะ", "นะ", "จะ", "ว่า", "ก็", "แล้ว", "อะไร", "ไหม", "หน่อย", "ช่วย"]);

/* Cheap, offline task routing. Only a downloaded model can be selected; no routing request is sent to a server. */
export function chatTask(text) {
  const s = String(text || "").trim();
  if (/```|\b(?:code|coding|debug|program|function|javascript|typescript|python|java|sql|html|css|react|bug|algorithm)\b|โค้ด|โปรแกรม|ดีบัก|แก้บั๊ก|ฟังก์ชัน|อัลกอริทึม|เขียนเว็บ/i.test(s)) return "code";
  if (/\b(?:calculate|equation|algebra|integral|derivative|geometry|mathematics|math)\b|คำนวณ|สมการ|คณิต|อนุพันธ์|อินทิกรัล|เรขาคณิต|[=÷×]/i.test(s)) return "math";
  return "chat";
}

/* ------------------------------------------------------------------ memory */
export function memoryIntent(text) {
  const s = String(text || "").trim();
  let m = /^(?:ช่วย)?(?:จำ|จดจำ)(?:ไว้|เอาไว้)?(?:นะ|ด้วย|หน่อย)?(?:ว่า)?\s*[:：]?\s*(.{3,300})$/s.exec(s);
  if (m && !/^(?:ได้|ไม่)/.test(m[1])) return m[1].trim();
  m = /^(?:please\s+)?remember(?:\s+that)?[:\s]+(.{3,300})$/is.exec(s);
  if (m) return m[1].trim();
  m = /^(?:请)?记住[:：,，\s]*(.{2,300})$/s.exec(s);
  if (m) return m[1].trim();
  m = /^(.{2,300}?)(?:を|って)?覚えて(?:おいて|ください)?[。.!！]?$/s.exec(s);
  if (m) return m[1].trim();
  return "";
}
export function forgetIntent(text) {
  return /^(?:ลืม(?:ทุกอย่าง|ที่จำไว้|ความจำ)|forget everything|忘记一切|全部忘れて)/i.test(String(text || "").trim());
}

/* ------------------------------------------------------------------ the knowledge shelf */
function chunksOf(text, size = 700, overlap = 120) {
  const s = String(text || "").replace(/\s+\n/g, "\n").trim();
  if (!s) return [];
  const paras = s.split(/\n{2,}/);
  const out = [];
  let buf = "";
  for (const p of paras) {
    if ((buf + p).length > size && buf) { out.push(buf.trim()); buf = buf.slice(-overlap); }
    if (p.length > size * 1.6) {
      for (let at = 0; at < p.length; at += size - overlap) out.push(p.slice(at, at + size));
      buf = "";
    } else buf += `${p}\n\n`;
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}
let shelf = { key: "", docs: [], df: new Map(), avg: 1 };
/** Builds (or reuses) the search index over the files the person taught. */
export function indexShelf(rows) {
  const key = rows.map((r) => `${r.id}:${r.at}:${(r.text || "").length}`).join("|");
  if (shelf.key === key) return shelf;
  const docs = [];
  const df = new Map();
  for (const row of rows) {
    for (const [k, chunk] of chunksOf(row.text).entries()) {
      const words = tokens(chunk).filter((w) => !STOP.has(w));
      const tf = new Map();
      for (const w of words) tf.set(w, (tf.get(w) || 0) + 1);
      for (const w of tf.keys()) df.set(w, (df.get(w) || 0) + 1);
      docs.push({ row, k, text: chunk, tf, len: words.length || 1 });
    }
  }
  shelf = { key, docs, df, avg: docs.reduce((a, d) => a + d.len, 0) / (docs.length || 1) };
  return shelf;
}
/** The best passages for a question (BM25). */
export function searchShelf(rows, question, limit = 3) {
  if (!rows.length) return [];
  const index = indexShelf(rows);
  const q = [...new Set(tokens(question).filter((w) => !STOP.has(w)))];
  if (!q.length) return [];
  const N = index.docs.length;
  const scored = index.docs.map((d) => {
    let score = 0;
    for (const w of q) {
      const f = d.tf.get(w) || 0;
      if (!f) continue;
      const idf = Math.log(1 + (N - (index.df.get(w) || 0) + 0.5) / ((index.df.get(w) || 0) + 0.5));
      score += idf * ((f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (d.len / index.avg))));
    }
    return { ...d, score };
  }).filter((d) => d.score > 0.8).sort((a, b) => b.score - a.score);
  const seen = new Set();
  const out = [];
  for (const d of scored) {
    const id = `${d.row.id}:${d.k}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ row: d.row, text: d.text, score: Math.round(d.score * 10) / 10 });
    if (out.length >= limit) break;
  }
  return out;
}

/* ------------------------------------------------------------------ what the chat asks for */
const COUNT = /(?:×|x|\*)\s*([1-4])\b|([1-4])\s*(?:รูป|ภาพ|แบบ|images?|pictures?|pics?|张|枚)/i;
/** "วาดรูปแมว 4 รูป", "draw a cat", "/วาด ×2 …" → { count, prompt }. */
export function imageIntent(text) {
  const s = String(text || "").trim();
  let m = /^\/(?:img|image|draw|วาด|รูป)(?=\s|$)\s*(.*)$/is.exec(s);
  let rest = m ? m[1] : "";
  if (!m) {
    m = /^(?:ช่วย|ขอ|อยากได้)?\s*(?:วาด|สร้าง|เจน|ทำ|ออกแบบ)\s*(?:รูป(?!แบบ|ร่าง|ทรง)|ภาพ(?!รวม|ลักษณ์|ประกอบการ|ยนตร์))(?:ภาพ|วาด)?\s*(.*)$/s.exec(s)
      || /^(?:ช่วย|ขอ)?\s*วาด\s*(.+)$/s.exec(s)
      || /^(?:ขอ|อยากได้)\s*(?:รูป(?!แบบ|ร่าง|ทรง)|ภาพ(?!รวม|ลักษณ์|ยนตร์))\s*(.+)$/s.exec(s)
      || /^(?:please\s+)?(?:can you\s+)?(?:draw|paint|sketch)(?!\s+(?:a\s+)?(?:conclusion|attention|comparison|line between))\s+(?:me\s+)?(.+)$/is.exec(s)
      || /^(?:please\s+)?(?:can you\s+)?(?:generate|create|make)\s+(?:me\s+)?(?:an?\s+|\d\s+)?(?:image|picture|photo|illustration|drawing)s?\s*(?:of\s+)?(.*)$/is.exec(s)
      || /^(?:画|生成)(?:一张|几张)?(?:图|图片|画)?\s*(.+)$/s.exec(s)
      || /^(.+?)(?:の)?(?:絵|画像)を(?:描いて|作って|生成して)/s.exec(s);
    if (!m) return null;
    rest = m[1] || "";
  }
  const c = COUNT.exec(rest) || COUNT.exec(s);
  const count = c ? Number(c[1] || c[2]) : 0;
  const prompt = rest.replace(COUNT, " ").replace(/^(?:ของ|เป็น|ให้หน่อย|ให้|of)\s+/i, "").replace(/\s*(?:ให้หน่อย|หน่อย|ครับ|ค่ะ|นะ|please)\s*$/i, "").replace(/\s+/g, " ").trim();
  if (prompt.length < 2) return null;
  return { count: [1, 2, 4].includes(count) ? count : count === 3 ? 4 : 0, prompt };
}

const FORMAT_WORDS = [
  ["docx", /\b(?:word|docx|doc)\b|เวิร์ด|เวิด|ไฟล์\s*เวิร์ด/i],
  ["pdf", /\bpdf\b|พีดีเอฟ/i],
  ["xlsx", /\b(?:excel|xlsx|spreadsheet)\b|เอ็กเซล|เอกเซล|สเปรดชีต/i],
  ["pptx", /\b(?:powerpoint|pptx|ppt|slides?|presentation|deck)\b|พาวเวอร์พอยต์|พาวเวอร์พ้อยท์|สไลด์|พรีเซนต์|นำเสนอ/i],
  ["csv", /\bcsv\b/i],
  ["md", /\bmarkdown\b|\.md\b/i],
  ["txt", /\b(?:txt|text file)\b|ไฟล์ข้อความ/i],
  ["html", /\b(?:html|web page)\b|หน้าเว็บ/i],
];
/** "ทำรายงานเรื่อง… เป็น Word", "ทำคำตอบนี้เป็น PDF", "make slides about …" → { format, topic, fromLast }. */
export function docIntent(text) {
  const s = String(text || "").trim();
  const asks = /(?:ทำ|สร้าง|เขียน|จัด|แปลง|เซฟ|บันทึก|ส่งออก|ขอ)(?:เป็น|ให้เป็น)?\s*(?:ไฟล์|เอกสาร|รายงาน|สไลด์|ตาราง|จดหมาย|ใบ|สรุป|โครงร่าง|แผน)|เป็นไฟล์|(?:เป็น|\bas\b|\binto\b|\bto\b)\s*(?:ไฟล์\s*)?(?:pdf|word|docx|excel|xlsx|powerpoint|pptx|ppt|csv|markdown|html|เวิร์ด|เอ็กเซล|สไลด์|พาวเวอร์พอยต์)|(?:make|create|write|export|save|turn|convert|generate)\b.*\b(?:file|document|doc|report|slides?|deck|presentation|spreadsheet|word|pdf|excel|powerpoint)\b|(?:做成|生成|导出).*(?:文件|文档|报告|幻灯片|表格)|(?:ファイル|文書|レポート|スライド)(?:に|を)(?:して|作って)/i;
  if (!asks.test(s)) return null;
  let format = "";
  for (const [f, re] of FORMAT_WORDS) if (re.test(s)) { format = f; break; }
  if (!format) {
    if (/สไลด์|slides?|presentation|幻灯片|スライド/i.test(s)) format = "pptx";
    else if (/ไฟล์ตาราง|spreadsheet/i.test(s)) format = "xlsx";
    else if (/รายงาน|จดหมาย|เอกสาร|report|letter|document|文档|报告|レポート|文書/i.test(s)) format = "docx";
    else return null;
  }
  const topic = s.replace(FORMAT_WORDS.find(([f]) => f === format)?.[1] || /$^/, " ").replace(/\s+/g, " ").trim();
  // What is left once the asking words are gone: nothing much means "this answer, as a file".
  const left = topic.replace(/(?:ช่วย|ขอ|หน่อย|ให้|ที|ครับ|ค่ะ|นะ|ทำ|สร้าง|แปลง|เซฟ|บันทึก|ส่งออก|เป็น|ไฟล์|เอกสาร|please|make|create|export|save|turn|convert|it|into|as|a|file|document|to)/gi, "").replace(/[\s.,!?]/g, "");
  const fromLast = (/(?:คำตอบ|ข้อความ|อัน|ข้อมูล|เนื้อหา)(?:นี้|ข้างบน|ด้านบน|เมื่อกี้|ล่าสุด)|นี้เป็น|\bthis\b|\bthat\b|above|the answer|上面|这个|これ|この|上記/i.test(s) && s.length < 80) || left.length < 4;
  return { format, topic, fromLast };
}

/** How each kind of document should be written, so the file comes out well structured. */
export function docInstruction(format) {
  if (format === "pptx") return "Write it as presentation slides in markdown: a '# Title' line first, then one '## Slide title' per slide with 3 to 6 short bullet points each ('- ...'). Put any comparison in a markdown table. No closing remarks outside the slides.";
  if (format === "xlsx" || format === "csv") return "Answer with the data as one or more markdown tables (a header row, then one row per item). Use plain numbers without units in number columns and put the unit in the header. A short '## heading' before each table. No long paragraphs.";
  return "Write it as a complete, well-structured document in markdown: a '# Title' line, short introduction, '## ' section headings, paragraphs, bullet lists where useful, and markdown tables for any comparison or figures. End with a short conclusion. Do not add chatter before or after the document.";
}

/** Lines added to the AI's instructions: the date, how to format, memories and knowledge passages. */
export function promptExtras({ memories = [], passages = [], locale = "th-TH", depth = "normal", small = false, question = "" } = {}) {
  const now = new Date();
  // 4.52: small models put tables everywhere when told tables are welcome ("เมนูผัดกระเพรามีอะไรบ้าง" came back as a
  // table of nonsense) — they only get the table rule when the question asks for one.
  const wantsTable = /ตาราง|เปรียบเทียบ|เทียบ|table|compare|vs\b|ราคา|price|schedule|表|比較|표/i.test(question);
  const lines = [
    `Today is ${now.toLocaleDateString("en-GB", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}, local time ${now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })} (${Intl.DateTimeFormat().resolvedOptions().timeZone || locale}).`,
    small && !wantsTable
      ? "Format: plain sentences; use a short list or numbered steps when it helps. Do not use tables."
      : "Format answers in markdown when it helps: use a table (| a | b |) for comparisons, schedules, prices or any data with columns; numbered steps for instructions; '## ' headings for long answers; bold for key words. Keep simple chat replies plain.",
    "If you are not sure of a fact, say so instead of inventing it.",
  ];
  if (depth === "short") lines.push("Keep answers short: at most a few sentences unless the user asks for more.");
  if (depth === "long") lines.push("Give thorough, detailed answers with examples.");
  if (depth === "deep") lines.push("Think the question through step by step, then give a complete, well-organised and detailed answer with examples, checking each fact and number before you write it.");
  if (memories.length) lines.push(`What the user asked you to remember (use when relevant): ${memories.map((m) => `- ${m.text}`).join(" ")}`);
  if (passages.length) {
    lines.push("Passages from the user's own documents that may answer the question. Prefer them over your own knowledge, and name the document you used:");
    for (const p of passages) lines.push(`[${p.row.name || "document"}] ${p.text.replace(/\s+/g, " ").slice(0, 900)}`);
  }
  return lines.join(" ");
}
