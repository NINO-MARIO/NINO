/* ADTRA AI บนมือถือ 4.44.7 — reading what the person attaches to a chat, on the phone.
   Pictures stay pictures (a small preview for the chat, the full picture for the model that looks at it).
   Text, code, CSV/JSON, PDF, Word, Excel and PowerPoint become plain text for the chat model. Nothing is uploaded:
   the PDF reader and the ZIP reader are libraries downloaded once from jsDelivr; the file never leaves the phone. */
const PDFJS = "./runtime/pdfjs/build/pdf.min.mjs";
const PDFJS_WORKER = "./runtime/pdfjs/build/pdf.worker.min.mjs";
const JSZIP = "./runtime/jszip/dist/jszip.min.js";
export const MAX_FILE_CHARS = 24000;
export const ACCEPT = "image/*,.pdf,.docx,.xlsx,.pptx,.txt,.md,.csv,.tsv,.json,.html,.htm,.css,.js,.mjs,.ts,.tsx,.jsx,.py,.java,.kt,.swift,.c,.cpp,.h,.cs,.go,.rs,.php,.rb,.sql,.xml,.yml,.yaml,.ini,.log,.srt,.vtt";
const TEXT_EXT = /\.(txt|md|csv|tsv|json|html?|css|m?js|tsx?|jsx|py|java|kt|swift|c|cpp|h|cs|go|rs|php|rb|sql|xml|ya?ml|ini|log|srt|vtt)$/i;

let jszipPromise = null;
function loadJsZip() {
  if (window.JSZip) return Promise.resolve(window.JSZip);
  jszipPromise ||= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = JSZIP;
    script.crossOrigin = "anonymous";
    script.onload = () => (window.JSZip ? resolve(window.JSZip) : reject(new Error("JSZip")));
    script.onerror = () => reject(new Error("JSZip"));
    document.head.append(script);
  });
  return jszipPromise;
}

let pdfPromise = null;
async function loadPdf() {
  pdfPromise ||= import(PDFJS).then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(PDFJS_WORKER, location.href).href;
    return pdfjs;
  }).catch((error) => {
    pdfPromise = null;
    throw error;
  });
  return pdfPromise;
}

const decodeXml = (text) => text.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, "&");

async function pdfText(file) {
  const pdfjs = await loadPdf();
  const source = new URL(PDFJS, location.href);
  const loading = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    cMapUrl: new URL("../cmaps/", source).href,
    cMapPacked: true,
    standardFontDataUrl: new URL("../standard_fonts/", source).href,
  });
  try {
    const doc = await loading.promise;
    const pages = [];
    let total = 0;
    for (let n = 1; n <= doc.numPages && total < MAX_FILE_CHARS * 1.2; n += 1) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      const text = content.items.map((item) => `${item.str}${item.hasEOL ? "\n" : ""}`).join(" ").replace(/[ \t]+\n/g, "\n").trim();
      pages.push(`— หน้า ${n} —\n${text}`);
      total += text.length;
    }
    return { text: pages.join("\n\n"), pages: doc.numPages };
  } finally {
    await loading.destroy();
  }
}

async function docxText(file) {
  const JSZip = await loadJsZip();
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const xml = await zip.file("word/document.xml")?.async("string");
  if (!xml) throw new Error("docx");
  const text = xml
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<w:br\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "");
  return { text: decodeXml(text).replace(/\n{3,}/g, "\n\n").trim() };
}

async function pptxText(file) {
  const JSZip = await loadJsZip();
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const slides = Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name)).sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
  const out = [];
  for (const [index, name] of slides.entries()) {
    const xml = await zip.file(name).async("string");
    const words = [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((m) => decodeXml(m[1]));
    out.push(`— สไลด์ ${index + 1} —\n${words.join(" ")}`);
  }
  return { text: out.join("\n\n"), pages: slides.length };
}

async function xlsxText(file) {
  const JSZip = await loadJsZip();
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const shared = [];
  const sharedXml = await zip.file("xl/sharedStrings.xml")?.async("string");
  if (sharedXml) {
    for (const si of sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)) shared.push(decodeXml([...si[1].matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((m) => m[1]).join("")));
  }
  const sheets = Object.keys(zip.files).filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/.test(name)).sort();
  const out = [];
  for (const [index, name] of sheets.entries()) {
    const xml = await zip.file(name).async("string");
    const rows = [];
    for (const row of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
      const cells = [];
      for (const cell of row[1].matchAll(/<c([^>]*)>([\s\S]*?)<\/c>/g)) {
        const shared_ = /t="s"/.test(cell[1]);
        const inline = cell[2].match(/<t[^>]*>([^<]*)<\/t>/);
        const value = cell[2].match(/<v>([^<]*)<\/v>/)?.[1] ?? "";
        cells.push(inline ? decodeXml(inline[1]) : shared_ ? shared[Number(value)] ?? "" : decodeXml(value));
      }
      rows.push(cells.join("\t"));
      if (rows.length > 400) break;
    }
    out.push(`— ชีต ${index + 1} —\n${rows.join("\n")}`);
  }
  return { text: out.join("\n\n"), pages: sheets.length };
}

async function thumbnail(file, size = 220) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const out = { thumb: canvas.toDataURL("image/jpeg", 0.8), width: bitmap.width, height: bitmap.height };
  bitmap.close?.();
  return out;
}

/** One attached file, ready for the chat: { kind: "image" | "text", name, size, text?, thumb?, blob?, truncated } */
export async function readAttachment(file) {
  const name = file.name || "file";
  const base = { name, size: file.size, type: file.type || "" };
  if ((file.type || "").startsWith("image/")) {
    const { thumb, width, height } = await thumbnail(file);
    return { ...base, kind: "image", blob: file, thumb, width, height };
  }
  let read;
  if (/\.pdf$/i.test(name) || file.type === "application/pdf") read = await pdfText(file);
  else if (/\.docx$/i.test(name)) read = await docxText(file);
  else if (/\.pptx$/i.test(name)) read = await pptxText(file);
  else if (/\.xlsx$/i.test(name)) read = await xlsxText(file);
  else if (TEXT_EXT.test(name) || (file.type || "").startsWith("text/") || /json|xml|javascript/.test(file.type || "")) read = { text: await file.text() };
  else throw new Error("unsupported");
  const text = String(read.text || "").replace(/\u0000/g, "");
  const truncated = text.length > MAX_FILE_CHARS;
  return { ...base, kind: "text", text: truncated ? text.slice(0, MAX_FILE_CHARS) : text, chars: text.length, pages: read.pages || 0, truncated };
}

/** What the chat model is told about the attachments of one message. */
export function attachmentContext(items) {
  return items.map((item) => {
    if (item.kind === "image") return `[รูปที่แนบ: ${item.name}]\n${item.seen || "(ยังไม่ได้ดูรูป)"}`;
    return `[ไฟล์ที่แนบ: ${item.name}${item.truncated ? ` — ยาว ${item.chars} ตัวอักษร ใช้เฉพาะส่วนแรก` : ""}]\n\`\`\`\n${item.text}\n\`\`\``;
  }).join("\n\n");
}
