/* ADTRA AI บนมือถือ 4.44.8 — "ไฟล์": everything the AI made on this phone (pictures, sets of pictures, clips, voice,
   documents, transcripts) and files the person brought in, in folders, each with a real preview. A file can be saved
   to the phone, shared, renamed, moved, asked about in the chat, turned into another format, or taught to the AI.
   Files live in this browser's own storage on the phone (IndexedDB); nothing is uploaded. */
import { APP_VERSION, T, esc, $, store, saveBlob, mb, LOCALE, translatePage } from "./core.js?v=4.52.0";
import { previewHtml, makeFile, FORMATS, parseBlocks, plainText, renderPages } from "./docs.js?v=4.52.0";

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
export const KIND_LABEL = { image: "รูป", video: "วิดีโอ", audio: "เสียง", doc: "เอกสาร", file: "ไฟล์" };
const SYSTEM = [["all", "ทั้งหมด"], ["image", "รูป"], ["video", "วิดีโอ"], ["audio", "เสียง"], ["doc", "เอกสาร"], ["knowledge", "สอน AI"]];
const EXT_OF = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "video/mp4": "mp4", "video/webm": "webm", "audio/wav": "wav", "audio/webm": "webm", "audio/mpeg": "mp3", "audio/mp4": "m4a" };

export function kindOf(type = "", name = "") {
  if (/^image\//.test(type)) return "image";
  if (/^video\//.test(type)) return "video";
  if (/^audio\//.test(type)) return "audio";
  if (/\.(pdf|docx?|xlsx?|pptx?|md|txt|csv|tsv|json|html?|srt|vtt|log|xml|ya?ml)$/i.test(name) || /^text\//.test(type) || /pdf|officedocument|msword|ms-excel|powerpoint/.test(type)) return "doc";
  return "file";
}
export const extOf = (row) => row.format || (row.name && /\.([a-z0-9]{1,5})$/i.exec(row.name)?.[1]?.toLowerCase()) || EXT_OF[row.type] || (row.kind === "video" ? "webm" : row.kind === "audio" ? "wav" : row.kind === "image" ? "png" : "bin");
export function displayName(row) {
  if (row.name) return row.name;
  const label = T(KIND_LABEL[row.kind] || "ไฟล์");
  return `${row.prompt ? row.prompt.slice(0, 48) : label}`;
}
function downloadName(row) {
  const d = new Date(row.at || Date.now());
  const pad = (n) => String(n).padStart(2, "0");
  const base = (row.name || "").replace(/\.[a-z0-9]{1,5}$/i, "").normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 40);
  return `adtra-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}${base ? `-${base}` : ""}.${extOf(row)}`;
}

/* ------------------------------------------------------------------ storage */
const listeners = new Set();
export const onFilesChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const changed = () => { for (const fn of listeners) { try { fn(); } catch { /* a view failed */ } } };

export async function allFiles() {
  const rows = await store.all("media").catch(() => []);
  return rows.map((r) => ({ ...r, kind: r.kind || kindOf(r.type, r.name) })).sort((a, b) => b.at - a.at);
}
export const getFile = (id) => store.get("media", id).catch(() => null);
/** Keeps a file: { kind, blob, name?, prompt?, folder?, source?, format?, thread?, set?, origin? }. */
export async function keepFile(row) {
  const full = { id: uid(), at: Date.now(), origin: "made", folder: "", ...row };
  full.type ||= full.blob?.type || "";
  full.size = full.blob?.size || 0;
  full.kind ||= kindOf(full.type, full.name);
  try {
    await store.put("media", full);
  } catch {
    throw new Error(T("พื้นที่ในเครื่องเต็ม — ลบไฟล์เก่าหรือโมเดลที่ไม่ใช้ก่อน"));
  }
  changed();
  return full;
}
export async function updateFile(id, patch) {
  const row = await getFile(id);
  if (!row) return null;
  const next = { ...row, ...patch };
  if (patch.blob) next.size = patch.blob.size;
  await store.put("media", next);
  changed();
  return next;
}
export async function dropFile(id) {
  await store.del("media", id);
  forgetUrl(id);
  changed();
}

/* Folders: one list for files, one for chats. */
export async function folders(scope) {
  const row = await store.get("kv", `folders.${scope}`).catch(() => null);
  return Array.isArray(row?.list) ? row.list : [];
}
async function saveFolders(scope, list) {
  await store.put("kv", { id: `folders.${scope}`, list });
  changed();
}
export async function addFolder(scope, name) {
  const clean = String(name || "").trim().slice(0, 40);
  if (!clean) return null;
  const list = await folders(scope);
  const found = list.find((f) => f.name === clean);
  if (found) return found;
  const folder = { id: uid(), name: clean, at: Date.now() };
  await saveFolders(scope, [...list, folder]);
  return folder;
}
export async function renameFolder(scope, id, name) {
  const clean = String(name || "").trim().slice(0, 40);
  if (!clean) return;
  await saveFolders(scope, (await folders(scope)).map((f) => (f.id === id ? { ...f, name: clean } : f)));
}
export async function dropFolder(scope, id) {
  await saveFolders(scope, (await folders(scope)).filter((f) => f.id !== id));
}

/* Object URLs for previews, made once per file and let go when the file goes. */
const urls = new Map();
export function urlFor(row, part = "blob") {
  const key = `${row.id}:${part}`;
  if (!urls.has(key) && row[part]) urls.set(key, URL.createObjectURL(row[part]));
  return urls.get(key) || "";
}
function forgetUrl(id) {
  for (const [key, url] of urls) if (key.startsWith(`${id}:`)) { URL.revokeObjectURL(url); urls.delete(key); }
}

/** A small picture for a file in a grid or a chat bubble. */
export function thumbHtml(row) {
  if (row.kind === "image") return `<img src="${esc(urlFor(row))}" alt="${esc(displayName(row))}" loading="lazy" />`;
  if (row.kind === "video") return row.poster ? `<img src="${esc(urlFor(row, "poster"))}" alt="" loading="lazy" /><span class="play">▶</span>` : `<video src="${esc(urlFor(row))}" muted playsinline preload="metadata"></video><span class="play">▶</span>`;
  if (row.kind === "audio") return `<span class="ficon audio"><svg viewBox="0 0 24 24"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg></span>`;
  const ext = extOf(row).toUpperCase();
  const lines = row.source ? plainText(parseBlocks(row.source)).slice(0, 160) : (row.text || "").slice(0, 160);
  return `<span class="ficon doc fmt-${esc(extOf(row))}"><b>${esc(ext)}</b><small>${esc(lines)}</small></span>`;
}

/* ------------------------------------------------------------------ the Files tab */
let deps = {};
let view = { folder: "all", q: "" };
/** Wires the tab: deps = { toast, openSheet, closeSheet, askAi(row), openThread(id), clipFrom(rows) }. */
export function initFiles(d) {
  deps = d;
  $("#fileSearch").addEventListener("input", (event) => { view.q = event.target.value.trim().toLowerCase(); void renderFiles(); });
  const onFolder = async (event) => {
    const b = event.target.closest("[data-folder],[data-folder-add],[data-folder-rename],[data-folder-drop]");
    if (!b) return;
    if (b.dataset.folderAdd !== undefined) {
      const name = prompt(T("ชื่อโฟลเดอร์ใหม่"));
      const f = await addFolder("files", name);
      if (f) view.folder = f.id;
    } else if (b.dataset.folderRename) {
      const list = await folders("files");
      const cur = list.find((f) => f.id === b.dataset.folderRename);
      const name = prompt(T("ชื่อโฟลเดอร์ใหม่"), cur?.name || "");
      if (name) await renameFolder("files", b.dataset.folderRename, name);
    } else if (b.dataset.folderDrop) {
      if (!confirm(T("ลบโฟลเดอร์นี้? (ไฟล์ข้างในไม่ถูกลบ ย้ายไปที่ “ทั้งหมด”)"))) return;
      for (const row of (await allFiles()).filter((r) => r.folder === b.dataset.folderDrop)) await updateFile(row.id, { folder: "" });
      await dropFolder("files", b.dataset.folderDrop);
      view.folder = "all";
    } else view.folder = b.dataset.folder;
    void renderFiles();
  };
  $("#fileFolders").addEventListener("click", onFolder);
  $("#fileNote").addEventListener("click", onFolder);
  $("#fileImport").addEventListener("change", async (event) => {
    const files = [...(event.target.files || [])].slice(0, 20);
    event.target.value = "";
    const userFolder = (await folders("files")).some((f) => f.id === view.folder) ? view.folder : "";
    for (const file of files) {
      const kind = kindOf(file.type, file.name);
      await keepFile({ kind, blob: file, type: file.type, name: file.name, origin: "imported", folder: userFolder });
    }
    if (files.length) deps.toast?.(`${T("เก็บแล้ว")} ${files.length} ${T("ไฟล์")}`, "good");
  });
  $("#fileGrid").addEventListener("click", (event) => {
    const tile = event.target.closest("[data-file]");
    if (tile) void openFile(tile.dataset.file);
  });
  onFilesChange(() => { if (!$('[data-pane="files"]').hidden) void renderFiles(); });
}

export async function renderFiles() {
  const [rows, list] = await Promise.all([allFiles(), folders("files")]);
  if (view.folder !== "all" && !SYSTEM.some(([id]) => id === view.folder) && !list.some((f) => f.id === view.folder)) view.folder = "all";
  const count = (id) => rows.filter((r) => match(r, id)).length;
  const user = list.find((f) => f.id === view.folder);
  $("#fileFolders").innerHTML = SYSTEM.map(([id, label]) => `<button type="button" class="chip ${view.folder === id ? "on" : ""}" data-folder="${id}">${esc(T(label))}<small>${count(id)}</small></button>`).join("")
    + list.map((f) => `<button type="button" class="chip folder ${view.folder === f.id ? "on" : ""}" data-folder="${esc(f.id)}"><svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>${esc(f.name)}<small>${count(f.id)}</small></button>`).join("")
    + `<button type="button" class="chip add" data-folder-add>＋ ${esc(T("โฟลเดอร์"))}</button>`;
  const shown = rows.filter((r) => match(r, view.folder) && (!view.q || `${r.name || ""} ${r.prompt || ""} ${(r.text || "").slice(0, 4000)} ${r.source ? r.source.slice(0, 4000) : ""}`.toLowerCase().includes(view.q)));
  const bytes = rows.reduce((a, r) => a + (r.size || r.blob?.size || 0), 0);
  $("#fileNote").innerHTML = `${shown.length} ${esc(T("ไฟล์"))} · ${esc(T("ทั้งหมด"))} ${mb(bytes / 1048576)}${user ? ` · <button type="button" class="tiny" data-folder-rename="${esc(user.id)}">${esc(T("เปลี่ยนชื่อ"))}</button> <button type="button" class="tiny danger" data-folder-drop="${esc(user.id)}">${esc(T("ลบโฟลเดอร์"))}</button>` : ""}`;
  $("#fileGrid").innerHTML = shown.length ? shown.map((r) => `<figure class="ftile k-${esc(r.kind)}" data-file="${esc(r.id)}"><div class="fthumb">${thumbHtml(r)}${r.knowledge ? '<span class="kbadge" title="สอน AI">AI</span>' : ""}</div><figcaption><b>${esc(displayName(r))}</b><small>${esc(T(KIND_LABEL[r.kind] || "ไฟล์"))} · ${esc(new Date(r.at).toLocaleDateString(LOCALE, { day: "numeric", month: "short" }))} · ${mb((r.size || r.blob?.size || 0) / 1048576)}</small></figcaption></figure>`).join("")
    : `<div class="empty files-empty"><span class="glyph"><svg viewBox="0 0 24 24"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg></span><b>${esc(T(view.q ? "ไม่พบไฟล์ที่ค้นหา" : "ยังไม่มีไฟล์"))}</b><p class="hint">${esc(T("รูป คลิป เสียง และเอกสารที่ AI สร้างจะมาอยู่ที่นี่เอง"))}</p></div>`;
  translatePage($('[data-pane="files"]'));
}
function match(row, folder) {
  if (folder === "all") return true;
  if (folder === "knowledge") return Boolean(row.knowledge);
  if (SYSTEM.some(([id]) => id === folder)) return row.kind === folder || (folder === "doc" && row.kind === "file");
  return row.folder === folder;
}

/* ------------------------------------------------------------------ one file, opened */
async function readText(row) {
  if (row.text) return row.text;
  if (row.source) return plainText(parseBlocks(row.source));
  if (row.kind !== "doc" && row.kind !== "file") return "";
  try {
    const { readAttachment } = await import(`./files.js?v=${APP_VERSION}`);
    const file = row.blob instanceof File ? row.blob : new File([row.blob], row.name || `file.${extOf(row)}`, { type: row.type || row.blob?.type || "" });
    const read = await readAttachment(file);
    const text = read.text || "";
    if (text) await updateFile(row.id, { text: text.slice(0, 120000) });
    return text;
  } catch {
    return "";
  }
}

export async function openFile(id) {
  const row = await getFile(id);
  if (!row) return deps.toast?.(T("ไม่พบไฟล์นี้แล้ว"), "warn");
  row.kind ||= kindOf(row.type, row.name);
  const list = await folders("files");
  const ext = extOf(row);
  let body = "";
  if (row.kind === "image") {
    body = `<img class="full" src="${esc(urlFor(row))}" alt="" />`;
    if (row.set) {
      const mates = (await allFiles()).filter((r) => r.set === row.set).sort((a, b) => (a.setIndex || 0) - (b.setIndex || 0));
      if (mates.length > 1) body += `<div class="set-strip">${mates.map((m) => `<button type="button" class="set-thumb ${m.id === row.id ? "on" : ""}" data-open-file="${esc(m.id)}"><img src="${esc(urlFor(m))}" alt="" /></button>`).join("")}</div>`;
    }
  } else if (row.kind === "video") body = `<video class="full" src="${esc(urlFor(row))}" ${row.poster ? `poster="${esc(urlFor(row, "poster"))}"` : ""} controls playsinline></video>`;
  else if (row.kind === "audio") body = `<audio class="full-audio" src="${esc(urlFor(row))}" controls></audio>`;
  else if (row.source) body = `<div class="doc-preview">${previewHtml(ext, { title: row.title || "", text: row.source, segments: row.segments })}</div>`;
  else if (ext === "pdf" || ext === "docx" || ext === "xlsx" || ext === "pptx" || row.kind === "doc") body = `<div class="doc-preview"><div class="doc-page"><p class="hint" data-reading>${esc(T("กำลังอ่านไฟล์…"))}</p></div></div>`;
  else body = `<p class="hint">${esc(T("ดูตัวอย่างไฟล์ชนิดนี้ไม่ได้ — บันทึกลงเครื่องแล้วเปิดด้วยแอปอื่น"))}</p>`;
  const meta = `${esc(T(KIND_LABEL[row.kind] || "ไฟล์"))} · ${esc(ext.toUpperCase())} · ${mb((row.size || row.blob?.size || 0) / 1048576)} · ${esc(new Date(row.at).toLocaleString(LOCALE))}${row.origin === "imported" ? ` · ${esc(T("นำเข้าจากเครื่อง"))}` : ""}`;
  const formats = row.source ? `<div class="fmt-row"><span class="hint">${esc(T("ทำเป็น"))}</span>${FORMATS.filter(([f]) => f !== ext).map(([f, label]) => `<button type="button" class="chip" data-convert="${f}">${esc(label)}</button>`).join("")}${row.segments?.length && ext !== "srt" ? '<button type="button" class="chip" data-convert="srt">SRT</button>' : ""}</div>` : "";
  const setTools = row.set ? `<div class="row"><button type="button" class="small" data-set-clip="${esc(row.set)}">${esc(T("ทำคลิปจากชุดนี้"))}</button><button type="button" class="small" data-set-pdf="${esc(row.set)}">${esc(T("ทำ PDF จากชุดนี้"))}</button></div>` : "";
  const teach = row.kind === "doc" || row.kind === "file" ? `<label class="switch"><input type="checkbox" data-teach="${esc(row.id)}" ${row.knowledge ? "checked" : ""} /><span>${esc(T("สอน AI ด้วยไฟล์นี้ (AI จะค้นจากไฟล์นี้ตอนตอบ)"))}</span></label>` : "";
  deps.openSheet(displayName(row), `${body}<p class="hint">${meta}</p>${row.prompt && row.prompt !== row.name ? `<p class="hint">“${esc(row.prompt)}”</p>` : ""}
    ${formats}${setTools}${teach}
    <div class="row file-actions">
      <button type="button" class="primary" data-file-save="${esc(row.id)}">${esc(T("บันทึกลงเครื่อง"))}</button>
      <button type="button" data-file-share="${esc(row.id)}">${esc(T("แชร์"))}</button>
      <button type="button" data-file-ask="${esc(row.id)}">${esc(T("ถาม AI"))}</button>
      ${row.source ? `<button type="button" data-file-edit="${esc(row.id)}">${esc(T("แก้ไขข้อความ"))}</button>` : ""}
      ${row.thread ? `<button type="button" class="ghost" data-file-thread="${esc(row.thread)}">${esc(T("เปิดแชทที่สร้าง"))}</button>` : ""}
    </div>
    <div class="row file-actions">
      <select data-file-move="${esc(row.id)}" aria-label="${esc(T("ย้ายไปโฟลเดอร์"))}"><option value="">${esc(T("ไม่อยู่ในโฟลเดอร์"))}</option>${list.map((f) => `<option value="${esc(f.id)}" ${row.folder === f.id ? "selected" : ""}>${esc(f.name)}</option>`).join("")}<option value="__new">＋ ${esc(T("โฟลเดอร์ใหม่"))}…</option></select>
      <button type="button" class="ghost" data-file-rename="${esc(row.id)}">${esc(T("เปลี่ยนชื่อ"))}</button>
      <button type="button" class="ghost danger" data-file-drop="${esc(row.id)}">${esc(T("ลบ"))}</button>
    </div>`);
  wireSheet(row);
  if (!row.source && (row.kind === "doc" || row.kind === "file")) {
    const text = await readText(row);
    const box = document.querySelector("#sheetBody [data-reading]");
    if (box) box.parentElement.innerHTML = text ? `<div class="plain">${esc(text.slice(0, 8000))}${text.length > 8000 ? "…" : ""}</div>` : `<p class="hint">${esc(T("ดูตัวอย่างไฟล์ชนิดนี้ไม่ได้ — บันทึกลงเครื่องแล้วเปิดด้วยแอปอื่น"))}</p>`;
  }
  if (row.source && ext === "pdf") {
    // A PDF made here: show its real pages.
    const box = document.querySelector("#sheetBody .doc-preview");
    if (box) {
      const imgs = [];
      try {
        await renderPages({ title: row.title || "", text: row.source }, async (blob, n) => { if (n <= 6) imgs.push(URL.createObjectURL(blob)); });
        box.innerHTML = `<div class="pdf-pages">${imgs.map((u) => `<img src="${u}" alt="" />`).join("")}</div>`;
      } catch { /* keep the text preview */ }
    }
  }
}

function wireSheet(row) {
  const body = $("#sheetBody");
  body.onclick = async (event) => {
    const t = event.target.closest("[data-open-file],[data-file-save],[data-file-share],[data-file-ask],[data-file-edit],[data-file-thread],[data-file-rename],[data-file-drop],[data-convert],[data-set-clip],[data-set-pdf],[data-edit-save]");
    if (!t) return;
    if (t.dataset.openFile) return openFile(t.dataset.openFile);
    const fresh = (await getFile(row.id)) || row;
    if (t.dataset.fileSave) { await saveBlob(fresh.blob, downloadName(fresh)); deps.toast?.(T("บันทึกลงเครื่องแล้ว (โฟลเดอร์ ดาวน์โหลด)"), "good"); }
    if (t.dataset.fileShare) {
      const file = new File([fresh.blob], downloadName(fresh), { type: fresh.blob.type || fresh.type || "application/octet-stream" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: displayName(fresh) }).catch(() => undefined);
      else { await saveBlob(fresh.blob, downloadName(fresh)); deps.toast?.(T("บันทึกลงเครื่องแล้ว (โฟลเดอร์ ดาวน์โหลด)"), "good"); }
    }
    if (t.dataset.fileAsk) { deps.closeSheet?.(); deps.askAi?.(fresh, await readText(fresh)); }
    if (t.dataset.fileThread) { deps.closeSheet?.(); deps.openThread?.(t.dataset.fileThread); }
    if (t.dataset.fileRename) {
      const name = prompt(T("ชื่อไฟล์ใหม่"), displayName(fresh));
      if (name && name.trim()) { await updateFile(fresh.id, { name: name.trim().slice(0, 80) }); await openFile(fresh.id); }
    }
    if (t.dataset.fileDrop) {
      if (!confirm(`${T("ลบไฟล์นี้?")} ${displayName(fresh)}`)) return;
      await dropFile(fresh.id);
      deps.closeSheet?.();
    }
    if (t.dataset.convert) {
      t.disabled = true;
      try {
        const made = await makeFile(t.dataset.convert, { title: fresh.title || "", text: fresh.source, segments: fresh.segments });
        const copy = await keepFile({ kind: "doc", blob: made.blob, type: made.mime, name: `${(fresh.title || displayName(fresh)).replace(/\.[a-z0-9]{1,5}$/i, "").slice(0, 60)}.${made.ext}`, format: made.ext, source: fresh.source, title: fresh.title || "", segments: fresh.segments, folder: fresh.folder, thread: fresh.thread, origin: fresh.origin === "transcript" ? "transcript" : "made" });
        deps.toast?.(`${T("สร้างไฟล์แล้ว")}: ${copy.name}`, "good");
        await openFile(copy.id);
      } catch (error) {
        deps.toast?.(String(error?.message || error), "bad");
        t.disabled = false;
      }
    }
    if (t.dataset.setClip || t.dataset.setPdf) {
      const mates = (await allFiles()).filter((r) => r.set === (t.dataset.setClip || t.dataset.setPdf)).sort((a, b) => (a.setIndex || 0) - (b.setIndex || 0));
      t.disabled = true;
      try {
        if (t.dataset.setClip) await deps.clipFrom?.(mates);
        else {
          const images = [];
          for (const m of mates) { const bmp = await createImageBitmap(m.blob); images.push({ blob: m.blob, width: bmp.width, height: bmp.height, caption: m.prompt || "" }); bmp.close?.(); }
          const made = await makeFile("pdf", { title: mates[0]?.prompt?.slice(0, 80) || T("ชุดรูป"), text: "", images });
          const copy = await keepFile({ kind: "doc", blob: made.blob, type: made.mime, name: `${(mates[0]?.prompt || T("ชุดรูป")).slice(0, 50)}.pdf`, format: "pdf", folder: mates[0]?.folder || "", thread: mates[0]?.thread });
          deps.toast?.(`${T("สร้างไฟล์แล้ว")}: ${copy.name}`, "good");
        }
      } catch (error) {
        deps.toast?.(String(error?.message || error), "bad");
      } finally {
        t.disabled = false;
      }
    }
    if (t.dataset.fileEdit) {
      body.querySelector(".doc-preview").innerHTML = `<textarea class="doc-edit" rows="14">${esc(fresh.source)}</textarea><div class="row"><button type="button" class="primary" data-edit-save="${esc(fresh.id)}">${esc(T("บันทึกและทำไฟล์ใหม่"))}</button></div>`;
    }
    if (t.dataset.editSave) {
      const text = body.querySelector(".doc-edit").value;
      t.disabled = true;
      try {
        const made = await makeFile(extOf(fresh), { title: fresh.title || "", text, segments: fresh.segments });
        await updateFile(fresh.id, { blob: made.blob, source: text, at: Date.now() });
        await openFile(fresh.id);
        deps.toast?.(T("บันทึกแล้ว"), "good");
      } catch (error) {
        deps.toast?.(String(error?.message || error), "bad");
        t.disabled = false;
      }
    }
  };
  body.onchange = async (event) => {
    const move = event.target.closest("[data-file-move]");
    const teach = event.target.closest("[data-teach]");
    if (move) {
      let folder = move.value;
      if (folder === "__new") {
        const f = await addFolder("files", prompt(T("ชื่อโฟลเดอร์ใหม่")));
        folder = f?.id || "";
      }
      await updateFile(row.id, { folder });
      deps.toast?.(T("ย้ายแล้ว"), "good");
      await openFile(row.id);
    }
    if (teach) {
      const fresh = (await getFile(row.id)) || row;
      const text = teach.checked ? await readText(fresh) : fresh.text;
      if (teach.checked && !text) { teach.checked = false; return deps.toast?.(T("ไฟล์นี้ไม่มีข้อความให้ AI อ่าน"), "warn"); }
      await updateFile(row.id, { knowledge: teach.checked, text: (text || "").slice(0, 120000) });
      deps.toast?.(teach.checked ? T("AI จะใช้ไฟล์นี้ตอนตอบแล้ว") : T("เลิกใช้ไฟล์นี้ตอนตอบแล้ว"), "good");
    }
  };
}

/** The files the person taught the AI (for the knowledge search). */
export async function taughtFiles() {
  return (await allFiles()).filter((r) => r.knowledge && r.text);
}
