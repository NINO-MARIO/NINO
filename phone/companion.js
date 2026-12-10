/* The assistant routes the current request to public sources. Model output never
   controls the URL, the query, or which tools are run. */

export function youtubeId(value) {
  try {
    const url = new URL(String(value || "").trim());
    const host = url.hostname.toLowerCase();
    let id = "";
    if (host === "youtu.be" || host === "www.youtu.be") id = url.pathname.split("/")[1] || "";
    else if (["youtube.com", "www.youtube.com", "m.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"].includes(host)) {
      id = url.pathname === "/watch" ? url.searchParams.get("v") || "" : /^\/(?:embed|shorts|live)\//.test(url.pathname) ? url.pathname.split("/")[2] || "" : "";
    }
    return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : "";
  } catch { return ""; }
}

export function companionIntent(value) {
  const text = String(value || "").trim();
  const directId = (text.match(/https?:\/\/[^\s<>]+/i) || []).map(youtubeId).find(Boolean);
  if (directId) return { type: "video", id: directId, query: "" };
  if (/(?:ฟัง|ถอดเสียง|บันทึก|สรุป|เริ่ม|listen|transcrib|record)\s*(?:การ)?\s*(?:ประชุม|meeting|conference)/i.test(text)) return { type: "meeting" };
  if (/^(?:请)?(?:开始|打开|记录|转录|总结)\s*(?:会议|会议录音|会议记录)/u.test(text)
      || /^(?:会議|ミーティング)(?:を)?(?:録音|文字起こし|記録|要約)/u.test(text)
      || /^(?:회의|미팅)(?:를|을)?\s*(?:녹음|전사|기록|요약|시작)/u.test(text)) return { type: "meeting" };
  const video = text.match(/^(?:ช่วย\s*)?(?:เปิด|ดู|เล่น|หา|ค้นหา|open|play|watch|find)\s*(?:คลิป|วิดีโอ|video)?\s*(?:ใน|บน|on)?\s*(?:ยูทูบ|ยูทูป|youtube|YouTube)\s*(?:เรื่อง|เกี่ยวกับ|for|about)?\s*[:：]?\s*(.*)$/i);
  if (video) return { type: "video", query: video[1]?.trim() || "", id: "" };
  const otherVideo = text.match(/^(?:请)?(?:打开|播放|搜索|查找)\s*(?:YouTube|油管)(?:上|的|视频)?\s*(.*)$/iu)
    || text.match(/^(?:YouTube|ユーチューブ)(?:で|の)?\s*(?:動画を)?(?:開いて|再生して|探して|検索して)\s*(.*)$/iu)
    || text.match(/^(?:유튜브|YouTube)(?:에서)?\s*(?:열어|재생|검색|찾아)\s*(.*)$/iu);
  if (otherVideo) return { type: "video", query: otherVideo[1]?.trim() || "", id: "" };
  const web = text.match(/^(?:ช่วย\s*)?(?:ค้น(?:หา)?(?:ข้อมูล)?(?:จาก|ใน|บน)?\s*(?:เว็บ|อินเทอร์เน็ต|google)|หา(?:ข้อมูล)?\s*(?:จาก|ใน|บน)\s*เว็บ|search\s+(?:the\s+)?web\s*(?:for)?|look\s+up\s+(?:on\s+the\s+web)?)\s*[:：]?\s*(.*)$/i);
  if (web) return { type: "web", query: web[1]?.trim() || text };
  const otherWeb = text.match(/^(?:请)?(?:搜索|查找)(?:网页|网络|网上|互联网)(?:上|的)?\s*(.*)$/u)
    || text.match(/^(?:ウェブ|ネット|インターネット)(?:で|から)?\s*(?:検索して|調べて)\s*(.*)$/u)
    || text.match(/^(?:웹|인터넷)(?:에서)?\s*(?:검색|찾아)\s*(.*)$/u);
  if (otherWeb) return { type: "web", query: otherWeb[1]?.trim() || text };
  return null;
}

export function searchIntent(value, enabled) {
  const explicit = companionIntent(value);
  if (explicit || !enabled) return explicit;
  const text = String(value || "").trim();
  const thai = text.match(/^(?:ช่วย\s*|ขอ\s*)?(?:ค้นหา|ค้น|หา|เปิด|ขอดู|ดู|ให้ดู|ส่ง)?\s*(รูปภาพ|รูป|ภาพ|คลิปวิดีโอ|คลิป|วิดีโอ)\s*(?:ของ|เกี่ยวกับ|เรื่อง|ที่เป็น)?\s*[:：]?\s*(.+)$/u);
  const english = text.match(/^(?:please\s+)?(?:search(?:\s+for)?|find|show(?:\s+me)?|open|play|send(?:\s+me)?)\s+(?:some\s+|a\s+)?(images?|pictures?|photos?|videos?|clips?)\s+(?:(?:of|about|for)\s+)?(.+)$/i);
  const media = thai || english;
  if (media) return { type: /คลิป|วิดีโอ|video|clip/i.test(media[1]) ? "clip" : "image", query: media[2].trim() };
  const otherMedia = text.match(/^(?:请)?(?:找|搜索|查找|播放|打开|给我看)\s*(.+?)(?:的)?\s*(图片|照片|视频|影片)$/u)
    || text.match(/^(.+?)(?:の)?\s*(画像|写真|動画)(?:を)?(?:探して|検索して|見せて|再生して)$/u)
    || text.match(/^(.+?)\s*(사진|이미지|영상|동영상)(?:을|를)?\s*(?:검색|찾아|보여|재생).*$/u);
  if (otherMedia) return { type: /视频|影片|動画|영상/u.test(otherMedia[2]) ? "clip" : "image", query: otherMedia[1].trim() };
  const lookup = text.match(/^(?:ช่วย\s*|ขอ\s*)?(?:ค้นหา(?:ข้อมูล)?|หาข้อมูล|ค้นข้อมูล|ขอข้อมูล)\s*(?:เรื่อง|เกี่ยวกับ)?\s*(.+)$/u)
    || text.match(/^(?:please\s+)?(?:find\s+information\s+(?:about|on)|search\s+for)\s+(.+)$/i);
  if (lookup) return { type: "web", query: lookup[1].trim(), automatic: true };
  if (isQuestion(text) || /ล่าสุด|ข่าววันนี้|ปัจจุบัน|ข่าวเกี่ยวกับ|\blatest\b|\bnews about\b/i.test(text)) {
    return { type: "web", query: text, automatic: true };
  }
  return null;
}

export function publicUrl(value, host = "") {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port
      && (!host || url.hostname === host) ? url.href : "";
  } catch { return ""; }
}

export function publicQuery(value) {
  return String(value || "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 200);
}

export function wikimediaMediaUrl(value) {
  return publicUrl(value, "upload.wikimedia.org") || publicUrl(value, "thumb.wikimedia.org");
}

async function wikiPages(host, params, signal) {
  const query = new URLSearchParams({ action: "query", format: "json", formatversion: "2", origin: "*",
    generator: "search", ...params });
  const response = await fetch("https://" + host + "/w/api.php?" + query, {
    credentials: "omit", referrerPolicy: "no-referrer", signal,
  });
  if (!response.ok) throw new Error("Search request failed");
  const payload = await response.json();
  if (payload.error) throw new Error("Search request failed");
  return (payload.query?.pages || []).sort((a, b) => (a.index || 0) - (b.index || 0));
}

async function encyclopedia(query, lang, signal) {
  const codes = new Set([lang === "fil" ? "tl" : lang, "en"].filter((code) => /^[a-z]{2,3}$/.test(code)));
  for (const code of codes) {
    const host = code + ".wikipedia.org";
    let pages;
    try {
      pages = await wikiPages(host, { gsrsearch: query, gsrlimit: "5", prop: "extracts|info",
        inprop: "url", exintro: "1", explaintext: "1", exchars: "480" }, signal);
    } catch (error) {
      if (code === "en" || signal?.aborted) throw error;
      continue;
    }
    const rows = pages.map((page) => ({
      title: String(page.title || "").slice(0, 180), url: publicUrl(page.fullurl, host),
      snippet: String(page.extract || "").slice(0, 480), source: "Wikipedia (" + code + ")",
    })).filter((row) => row.title && row.url);
    if (rows.length) return rows;
  }
  return [];
}

async function commons(query, type, signal) {
  const video = type === "clip";
  const pages = await wikiPages("commons.wikimedia.org", { gsrsearch: query + (video ? " filetype:video" : " filetype:bitmap"),
    gsrnamespace: "6", gsrlimit: video ? "3" : "6", prop: "imageinfo", iiprop: "url|mime",
    ...(video ? {} : { iiurlwidth: "480" }),
  }, signal);
  return pages.flatMap((page) => {
    const info = page.imageinfo?.[0];
    if (!info || !(video ? /^(video\/|application\/ogg$)/.test(info.mime) : /^image\/(?:png|jpeg|webp|gif)$/.test(info.mime))) return [];
    const url = publicUrl(info.descriptionurl, "commons.wikimedia.org");
    const media = wikimediaMediaUrl(video ? info.url : info.thumburl);
    if (!url || !media) return [];
    return [{ title: String(page.title || "").replace(/^File:/, "").slice(0, 180), url, media, source: "Wikimedia Commons" }];
  });
}

export async function lookupPublic(value, { type = "web", lang = "en", signal, native } = {}) {
  const query = publicQuery(value);
  if (!query) return [];
  if (type === "image" || type === "clip") return commons(query, type, signal);
  let rows = [];
  if (native) {
    try {
      const results = await native("webLookup", { query, youtube: type === "video" });
      signal?.throwIfAborted();
      if (Array.isArray(results)) rows = results.slice(0, 5).filter((row) => publicUrl(row?.url) && row.title);
    } catch (error) {
      if (signal?.aborted) throw error;
    }
  }
  return rows.length || type === "video" ? rows : encyclopedia(query, lang, signal);
}

/* Browser-action acknowledgements do not need another model load. They use
   the language of the command, even when the app's menu language differs. */
const ACTION_TEXT = {
  th: { meeting: "เปิดหน้าถอดเสียงประชุมแล้ว แตะฟังผ่านไมค์หรือจับเสียงแท็บเพื่อเริ่ม", video: "เปิดวิดีโอข้างๆ แล้ว", videoSearch: "เปิดหน้าค้นหา YouTube แล้ว เลือกวิดีโอที่ต้องการ", webEmpty: "ไม่พบผลค้นเว็บ ลองคำค้นอื่น", webResults: "ผลค้นเว็บ เปิดลิงก์ต้นฉบับในหน้าต่างข้าง", sources: "แหล่งค้นหา" },
  en: { meeting: "The meeting panel is open. Choose microphone or tab audio to start.", video: "The video is open beside me.", videoSearch: "YouTube search is open. Choose a video.", webEmpty: "No web results. Try another query.", webResults: "Web results. Open the source links in the side panel.", sources: "Search sources" },
  zh: { meeting: "会议转录面板已打开。请选择麦克风或标签页音频开始。", video: "视频已在旁边打开。", videoSearch: "已打开 YouTube 搜索，请选择视频。", webEmpty: "没有找到网页结果，请换个关键词。", webResults: "网页搜索结果，请在侧边栏打开原始链接。", sources: "搜索来源" },
  ja: { meeting: "会議の文字起こし画面を開きました。マイクかタブの音声を選んで開始してください。", video: "動画を横に開きました。", videoSearch: "YouTube の検索画面を開きました。動画を選んでください。", webEmpty: "検索結果が見つかりません。別の言葉で試してください。", webResults: "ウェブの検索結果です。横の画面で元のリンクを開いてください。", sources: "検索元" },
  ko: { meeting: "회의 전사 화면을 열었습니다. 마이크나 탭 오디오를 선택해 시작하세요.", video: "동영상을 옆에 열었습니다.", videoSearch: "YouTube 검색을 열었습니다. 동영상을 선택하세요.", webEmpty: "웹 검색 결과가 없습니다. 다른 검색어를 사용하세요.", webResults: "웹 검색 결과입니다. 옆 화면에서 원본 링크를 여세요.", sources: "검색 출처" },
};
export function companionReply(kind, lang) {
  const media = {
    th: ["เปิดรูปที่พบในแผงข้างแล้ว", "พบวิดีโอและเปิดแผงข้างแล้ว กดเล่นได้เลย", "ไม่พบรูปหรือวิดีโอที่เปิดได้ ลองคำค้นอื่น", "ค้นเว็บต้องใช้อินเทอร์เน็ต"],
    en: ["The images are in the side panel.", "The video is in the side panel. Press play to watch.", "I couldn't find matching media. Try another query.", "Web search needs an internet connection."],
    zh: ["找到的图片已在侧边栏打开。", "视频已在侧边栏打开，可以播放。", "没有找到符合条件的图片或视频。", "网页搜索需要互联网连接。"],
    ja: ["見つかった画像を横の画面に表示しました。", "動画を横の画面で再生できます。", "一致する画像や動画が見つかりませんでした。", "ウェブ検索にはインターネット接続が必要です。"],
    ko: ["찾은 이미지가 옆 패널에 표시됩니다.", "옆 패널에서 동영상을 재생할 수 있습니다.", "일치하는 이미지나 동영상을 찾지 못했습니다.", "웹 검색에는 인터넷 연결이 필요합니다."],
  };
  const index = ["images", "clips", "mediaEmpty", "offline"].indexOf(kind);
  if (index !== -1) return (media[lang] || media.en)[index];
  return (ACTION_TEXT[lang] || ACTION_TEXT.en)[kind] || "";
}

export function isQuestion(text) {
  const s = String(text || "").trim();
  return /[?？]/.test(s) || /(?:ไหม|มั้ย|หรือเปล่า|หรือไม่|อะไร|อย่างไร|ยังไง|ทำไม|เมื่อไร|เมื่อไหร่|ที่ไหน|ใคร|เท่าไร|กี่|ช่วยอธิบาย)/.test(s)
    || /^(?:who|what|when|where|why|how|which|can|could|would|should|is|are|do|does|did)\b/i.test(s);
}

export function speakerReport(segments) {
  const labeled = new Set(segments.map((s) => s.speaker).filter(Boolean));
  const pairs = [];
  let pending = null;
  for (const segment of segments) {
    if (isQuestion(segment.text)) pending = segment;
    else if (pending) {
      pairs.push({ question: pending, answer: segment });
      pending = null;
    }
  }
  return { labeled: labeled.size, complete: segments.length > 0 && segments.every((s) => s.speaker), pairs };
}

export function transcriptText(segments, clock) {
  return segments.map((s) => `[${clock(s.start)}] ${s.speaker ? `${s.speaker}: ` : ""}${s.text}`).join("\n");
}
