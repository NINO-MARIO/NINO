/* NINO | ด่านตรวจคำตอบ (พอร์ตจาก zip ADTRA quality.js): ไม่เรียกโมเดล ไม่มีเครือข่าย
   ใช้: window.ninoQuality.checkAnswer / cleanLeaks / humanize */
(function (root) {
'use strict';
/* 4.52 — checking every answer before it is shown (the owner, 2026-11-18: "เช็คความถูกต้องเเละเช็คความฉลาดของ AI ที่ตอบ
   เพื่อให้มันตอบฉลาดขึ้นทุกครั้ง … ตอบไม่เพี้ยนไม่มีภาษาอื่นหลุดเเละต้องตอบเหมือนคน").
   Nothing here calls a model: these are fast rules the app runs on every answer from every model (on the phone, in the
   browser or online). A failed check makes the app answer again (calmer, another model) — see generate() in phone.js —
   and a few stray words of another script are taken out. The same file runs in Node for the model tests. */

const SCRIPTS = {
  thai: /[฀-๿]/g,
  han: /[一-鿿㐀-䶿]/g,
  kana: /[぀-ヿ]/g,
  hangul: /[가-힯ᄀ-ᇿ]/g,
  latin: /[A-Za-zÀ-ɏ]/g,
  cyrillic: /[Ѐ-ӿ]/g,
  arabic: /[؀-ۿ]/g,
  devanagari: /[ऀ-ॿ]/g,
  lao: /[຀-໿]/g,
  khmer: /[ក-៿]/g,
  myanmar: /[က-႟]/g,
  hebrew: /[֐-׿]/g,
  greek: /[Ͱ-Ͽ]/g,
};
/* The scripts an answer in each language may use. Latin is always allowed a little (names, units, code). */
const HOME = {
  th: ["thai"], en: ["latin"], zh: ["han"], ja: ["kana", "han"], ko: ["hangul", "han"], ru: ["cyrillic"], ar: ["arabic"],
  hi: ["devanagari"], lo: ["lao"], km: ["khmer"], my: ["myanmar"], he: ["hebrew"], el: ["greek"],
  vi: ["latin"], id: ["latin"], ms: ["latin"], fr: ["latin"], de: ["latin"], es: ["latin"], pt: ["latin"], it: ["latin"],
  nl: ["latin"], tr: ["latin"], pl: ["latin"], fil: ["latin"],
};

const count = (text, re) => (text.match(re) || []).length;
const stripCode = (text) => String(text || "").replace(/```[\s\S]*?```/g, " ").replace(/`[^`\n]*`/g, " ");

function scriptCounts(text) {
  const out = {};
  for (const [name, re] of Object.entries(SCRIPTS)) out[name] = count(text, re);
  return out;
}

/** Scripts in the answer that belong neither to the answer's language nor to the question. */
function foreignScripts(answer, lang, question = "") {
  const home = new Set([...(HOME[lang] || ["latin"]), "latin"]);
  const asked = scriptCounts(question);
  const got = scriptCounts(stripCode(answer));
  return Object.keys(got).filter((name) => got[name] > 0 && !home.has(name) && !asked[name]);
}

/** Remove short runs of a foreign script that leaked into an answer ("ผัดกระเพรา是一道菜…" → "ผัดกระเพรา…").
 *  Only when the leak is small; a whole answer in the wrong language is answered again instead. */
function cleanLeaks(answer, lang, question = "") {
  const foreign = foreignScripts(answer, lang, question);
  if (!foreign.length) return answer;
  let out = String(answer);
  for (const name of foreign) {
    const chars = SCRIPTS[name].source.slice(1, -1);
    const run = new RegExp(`[${chars}](?:[${chars}，。、！？：；]|\\s(?=[${chars}]))*`, "g");
    out = out.replace(run, "");
  }
  return out.replace(/[ \t]{2,}/g, " ").replace(/ +([,.!?;:])/g, "$1").replace(/\(\s*\)/g, "").trim();
}

function repeats(text) {
  const tail = text.slice(-320);
  const loop = tail.match(/([\s\S]{1,16}?)\1{9,}$/u);
  if (loop && /\p{L}/u.test(loop[1])) return true;
  // The same sentence or line said three times or more.
  const lines = text.split(/\n+|(?<=[.!?。！？])\s+/).map((s) => s.trim()).filter((s) => s.length >= 12);
  const seen = new Map();
  for (const line of lines) {
    const n = (seen.get(line) || 0) + 1;
    if (n >= 3) return true;
    seen.set(line, n);
  }
  // A list that keeps growing the previous item ("ผัดกระเพราสีเขียวส้ม", "…สีเขียวส้มเขียว", "…เขียวส้มเขียวส้ม"): a loop.
  const items = text.split("\n").map((s) => s.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, "").trim()).filter((s) => s.length >= 4);
  let chain = 0;
  for (let i = 1; i < items.length; i += 1) {
    chain = items[i].length > items[i - 1].length && items[i].startsWith(items[i - 1]) ? chain + 1 : 0;
    if (chain >= 3) return true;
  }
  return false;
}

function garbage(text) {
  if ((text.match(/�/g) || []).length >= 2) return true;
  const dense = stripCode(text).replace(/[\s|:\-*#]/g, "");
  if (dense.length < 40) return false;
  const letters = count(dense, /\p{L}/gu);
  const digits = count(dense, /\p{N}/gu);
  return letters < dense.length * 0.25 && letters + digits < dense.length * 0.6;
}

const TABLE_ASK = /ตาราง|เปรียบเทียบ|เทียบ|table|compare|comparison|vs\.?|ราคา|price|schedule|ตารางเวลา|สรุปเป็น|表|比較|표/iu;
/** A table nobody asked for, whose header cells are long sentences (seen from tiny models: "ทุนที่ต้องการชิ้น | เผาระเพราผัด…"). */
function strayTable(text, question) {
  if (TABLE_ASK.test(question)) return false;
  const rows = text.split("\n").filter((line) => /^\s*\|.*\|\s*$/.test(line));
  if (rows.length < 2) return false;
  const header = rows[0].split("|").map((c) => c.trim()).filter(Boolean);
  const long = header.filter((c) => c.length > 18).length;
  return long >= 2 || header.some((c) => c.length > 40);
}

const BOILERPLATE = /as an ai(?: language)? model|i am an ai developed by|ในฐานะ(?:โมเดล)?(?:ภาษา)?\s*AI|ฉันเป็นโมเดลภาษา|<\|im_start\|>|<\|im_end\|>|<start_of_turn>|<\|endoftext\|>/i;

/** Every check at once: { ok, issues: [...], severe } — severe ones make the app answer again. */
function checkAnswer(answer, { question = "", lang = "", spoken = false } = {}) {
  const text = String(answer || "").trim();
  const issues = [];
  if (!text) issues.push("empty");
  else {
    if (garbage(text)) issues.push("garbage");
    if (repeats(text)) issues.push("repeat");
    const letters = stripCode(text).replace(/[\s\d\p{P}\p{S}]/gu, "");
    if (lang && letters.length >= 12) {
      const home = HOME[lang] || ["latin"];
      const homeCount = home.reduce((sum, name) => sum + count(letters, SCRIPTS[name]), 0);
      // Latin home languages need most letters Latin; the others need a real share of their own script.
      const share = homeCount / letters.length;
      if ((home[0] === "latin" && share < 0.6) || (home[0] !== "latin" && share < 0.2)) issues.push("language");
      else if (foreignScripts(text, lang, question).length) issues.push("leak");
    }
    if (!spoken && strayTable(text, question)) issues.push("table");
    if (BOILERPLATE.test(text)) issues.push("robotic");
    if (text.length < 4 && question.length > 12) issues.push("empty");
  }
  const severe = issues.some((issue) => ["empty", "garbage", "repeat", "language", "table"].includes(issue));
  return { ok: !issues.length, issues, severe };
}

/** What the app tells the person under an answer, in their menu language. */
function checkNote(result, thai = true) {
  if (!result) return "";
  const passed = thai ? "ตรวจคำตอบแล้ว: ภาษาตรง · ไม่วนซ้ำ · อ่านรู้เรื่อง" : "Checked: right language · no loops · readable";
  if (result.ok) return passed;
  const fixed = { leak: thai ? "ตัดคำภาษาอื่นที่หลุดมาออกแล้ว" : "removed words in another script", robotic: thai ? "ปรับให้เป็นธรรมชาติ" : "made it more natural" };
  return result.issues.map((issue) => fixed[issue]).filter(Boolean).join(" · ");
}

/** Rewrite small things that read robotic, without touching the meaning. */
function humanize(answer) {
  return String(answer || "")
    .replace(/<\|im_(?:start|end)\|>|<\|endoftext\|>|<start_of_turn>|<end_of_turn>/g, "")
    .replace(/^(?:as an ai(?: language)? model,?\s*)/i, "")
    .replace(/^(?:ในฐานะ(?:โมเดล)?(?:ภาษา)?\s*AI\s*,?\s*)/u, "")
    .trim();
}

root.ninoQuality = { scriptCounts: scriptCounts, foreignScripts: foreignScripts, cleanLeaks: cleanLeaks, checkAnswer: checkAnswer, checkNote: checkNote, humanize: humanize };
})(typeof window !== 'undefined' ? window : globalThis);
