/* ADTRA AI บนมือถือ — shared language, settings, local storage, model list, device measurement,
   AI worker, microphone and voice. Local models process content on the phone; explicit web searches
   and user-selected keyed providers use the network as described in the UI.
   4.44.7: many more models — chat (code, maths, a thinker, 3–4B for strong phones), understanding pictures,
   faster hearing, a natural English voice, translation, and picture tools (background, depth, ×2, objects).
   4.44.8: settings for "think harder", answer length, taught files and how many pictures at once. */
import { browserMemoryReason, compatibility, runtimeFailure } from "./model-compatibility.js?v=4.52.0";

export const APP_VERSION = "4.52.0";
export const BASE = "./";
export const BUNDLED_ANDROID = location.pathname.startsWith("./");
const UPDATE_PATH = "/static/core/adtra-phone" + "/version.json";

/* ------------------------------------------------------------------ language */
const LANG_KEY = "adtra.phone.lang.v1";
/* 4.44.7: the app speaks Thai, English, Chinese or Japanese (the last two from packs next to the app). */
export const APP_LANGS = ["th", "en", "zh", "ja"];
export function appLang() {
  let pick = "";
  try { pick = localStorage.getItem(LANG_KEY) || ""; } catch { /* private mode */ }
  if (APP_LANGS.includes(pick)) return pick;
  const nav = navigator.language || "";
  if (/^th\b/i.test(nav)) return "th";
  if (/^zh\b/i.test(nav)) return "zh";
  if (/^ja\b/i.test(nav)) return "ja";
  return "en";
}
export function setAppLang(value) {
  try { value ? localStorage.setItem(LANG_KEY, value) : localStorage.removeItem(LANG_KEY); } catch { /* private mode */ }
}
export const LANG = appLang();
export const THAI = LANG === "th";
export const LOCALE = { th: "th-TH", en: "en-US", zh: "zh-CN", ja: "ja-JP" }[LANG] || "en-US";

export const EN = {
  "ADTRA AI บนมือถือ": "ADTRA AI on your phone", "AI ในเครื่องคุณ": "AI on this phone",
  "คุย": "Chat", "3D": "3D", "สร้าง": "Create", "โมเดล": "Models", "เครื่อง": "Device", "ตั้งค่า": "Settings",
  "แชท": "Chat", "Work": "Work", "แชทใหม่": "New chat", "ประวัติ": "History", "ส่ง": "Send", "หยุด": "Stop", "พูด": "Speak",
  "พิมพ์ถาม AI ในมือถือ…": "Ask the AI on this phone…", "บอกงานที่อยากให้ช่วย…": "Describe the task…",
  "คุยกับ AI ในมือถือคุณ": "Talk to the AI on your phone",
  "ทุกอย่างรันบนมือถือเครื่องนี้ — ข้อความ เสียง รูป ไม่ถูกส่งไปที่เซิร์ฟเวอร์ไหนเลย": "Everything runs on this phone — your words, voice and pictures are never sent to any server",
  "Work — ผู้ช่วยทำงาน": "Work — a work assistant", "แบ่งงานเป็นขั้น บอกสิ่งที่ต้องทำและวิธีตรวจ": "Splits the job into steps and says what to do and how to check it",
  "ยังไม่มีโมเดลแชทในเครื่อง": "No chat model on this phone yet", "แนะนำสำหรับเครื่องนี้": "Recommended for this phone",
  "ดาวน์โหลด": "Download", "ดาวน์โหลดแล้ว": "Downloaded", "กำลังดาวน์โหลด": "Downloading", "กำลังเตรียมโมเดล": "Preparing the model",
  "ทดสอบจริง": "Real test", "ลบ": "Delete", "ใช้ตัวนี้": "Use this", "กำลังใช้": "In use", "ยกเลิก": "Cancel",
  "พร้อมใช้": "Ready", "ยังไม่ได้ดาวน์โหลด": "Not downloaded", "รันได้ดีมาก": "Runs very well", "รันได้": "Runs", "รันได้แต่ช้า": "Runs, but slowly",
  "เครื่องนี้รันไม่ได้": "This phone cannot run it", "ยังไม่ได้วัดเครื่อง": "Phone not measured yet", "ประมาณ": "about", "วัดจริง": "measured",
  "คำ/วินาที": "tokens/s", "วินาที/รูป": "s per picture", "ทั้งหมด": "All", "เสียง": "Voice", "รูป": "Pictures", "วิดีโอ": "Video",
  "ฟังเสียงพูด": "Hearing (speech to text)", "สร้างรูป": "Pictures", "โมเดลวิดีโอ": "Video models", "แชท · ผู้ช่วย": "Chat · assistant",
  "ต้องมี WebGPU": "Needs WebGPU", "ต้องใช้คอม": "Needs a PC", "ภาษา": "Languages", "สัญญาอนุญาต": "Licence",
  "วัดเครื่องนี้": "Measure this phone", "วัดอีกครั้ง": "Measure again", "กำลังวัด…": "Measuring…",
  "การ์ดจอ (WebGPU)": "Graphics (WebGPU)", "ตัวประมวลผล": "Processor", "หน่วยความจำ": "Memory", "พื้นที่เก็บ": "Storage",
  "มี": "Yes", "ไม่มี": "No", "รองรับ fp16": "fp16 supported", "ไม่รองรับ fp16": "no fp16", "เธรด": "threads", "ว่าง": "free", "ใช้ไป": "used",
  "โมเดลที่เครื่องนี้รันได้": "Models this phone can run", "ผลวัดเป็นค่าประมาณ — กด “ทดสอบจริง” ที่โมเดลเพื่อวัดความเร็วจริง": "These are estimates — press “Real test” on a model to measure its real speed",
  "สร้างรูปในเครื่อง": "Make a picture on this phone", "อธิบายรูปที่อยากได้…": "Describe the picture…", "สร้างรูป ": "Make picture",
  "คลิปจากรูป": "Clip from pictures", "เลือกรูปจากเครื่อง": "Choose pictures", "ทำคลิป": "Make the clip", "ข้อความบนคลิป": "Text on the clip",
  "ซูมและเลื่อนภาพแบบภาพยนตร์ ทำในเครื่อง ไม่ต้องใช้โมเดล": "Film-style zoom and pan, made on this phone, no model needed",
  "ไฟล์ที่สร้างในเครื่อง": "Made on this phone", "ยังไม่มีไฟล์": "Nothing yet", "บันทึก": "Save", "แชร์": "Share",
  "โมเดลวิดีโอ AI ต้องใช้การ์ดจอ 8 GB ขึ้นไป ยังไม่มีมือถือรุ่นไหนรันในเบราว์เซอร์ได้ — สั่งคอมทำผ่าน ADTRA รีโมต": "AI video models need an 8 GB+ graphics card; no phone can run them in a browser yet — ask your PC through ADTRA Remote",
  "เปิด ADTRA รีโมต": "Open ADTRA Remote",
  "คุยกับตัวละคร 3D": "Talk with the 3D character", "แตะไมค์แล้วพูด": "Tap the mic and speak", "กำลังฟัง…": "Listening…", "กำลังคิด…": "Thinking…", "กำลังพูด…": "Speaking…",
  "คุยต่อเนื่อง": "Keep talking", "ตัวละคร": "Character", "ตัวละครในแอป": "Built-in character", "ใช้อวาตาร์ของฉัน (.vrm)": "Use my avatar (.vrm)",
  "ต้องมีโมเดลฟังเสียง": "A hearing model is needed", "ต้องมีโมเดลแชท": "A chat model is needed",
  "ชื่อ AI": "AI name", "ชื่อของคุณ": "Your name", "คุยเหมือนคน": "Talk like a person", "เสียงพูด": "Voice", "ความเร็วเสียง": "Speech rate",
  "ขนาดการแสดงผล": "Display size", "เล็กลง": "Smaller", "ใหญ่ขึ้น": "Larger", "ค่าเริ่มต้น": "Default",
  "ติดตั้งแอป": "Install the app", "ติดตั้งลงหน้าจอหลัก": "Add to the home screen", "แอป Android พร้อมวิดเจ็ต": "Android app with widgets",
  "วิดเจ็ตหน้าจอหลัก": "Home-screen widgets", "อัปเดตแอป": "Update the app", "ตรวจหาอัปเดต": "Check for updates", "อัปเดตเลย": "Update now",
  "เป็นรุ่นล่าสุดแล้ว": "You have the latest version", "มีรุ่นใหม่": "A new version is ready", "รุ่นที่ใช้อยู่": "This version",
  "ความเป็นส่วนตัว": "Privacy", "ลบข้อมูลทั้งหมดในเครื่อง": "Delete everything on this phone", "เก็บโมเดลไว้ถาวร": "Keep models permanently",
  "เซิร์ฟเวอร์ล่มชั่วคราว — ลองใหม่อีกครั้งในอีกสักครู่": "The server is down for a moment — please try again shortly",
  "ดาวน์โหลดไม่สำเร็จ — ตรวจอินเทอร์เน็ตแล้วลองใหม่": "The download failed — check the internet and try again",
  "โมเดลนี้เปิดในเครื่องนี้ไม่ได้ — ลองโมเดลอื่นที่เล็กกว่า": "This model cannot open on this phone — try another, smaller one",
  "หน่วยความจำไม่พอสำหรับโมเดลนี้ — ลองโมเดลที่เล็กกว่า": "Not enough memory for this model — try a smaller one",
  "เครื่องนี้ไม่มี WebGPU — โมเดลนี้ต้องใช้การ์ดจอ": "This phone has no WebGPU — this model needs the graphics chip",
  "ไม่ได้รับอนุญาตให้ใช้ไมค์": "Microphone permission was not given", "ไม่ได้ยินเสียง ลองใหม่อีกครั้ง": "Nothing was heard — try again",
  "ไม่มีเสียงพูดภาษานี้ในเครื่อง — ติดตั้งเสียงในการตั้งค่า Android/iOS": "This phone has no voice for this language — add one in the phone's settings",
  "คัดลอก": "Copy", "คัดลอกแล้ว": "Copied", "เสร็จแล้ว": "Done", "ภาษาของแอป": "App language", "อัตโนมัติ": "Automatic",
  "ไม่มีข้อมูลออกจากเครื่อง": "Nothing leaves this phone", "เปิดหน้าเต็ม": "Open the full app",
  "แตะเพื่อพูด": "Tap to speak", "พิมพ์ถามสั้นๆ…": "Quick question…", "ปิด": "Close", "เมนู": "Menu", "สร้างรูปเลย": "Make the picture",
  "วัดการ์ดจอ ตัวประมวลผล หน่วยความจำ และพื้นที่เก็บ แล้วบอกว่าโมเดลไหนรันได้": "Measures the graphics chip, processor, memory and storage, then says which models will run",
  "ติดตั้งลงหน้าจอหลัก — เปิดเต็มจอเหมือนแอป ใช้ได้แม้ไม่มีอินเทอร์เน็ต (หลังดาวน์โหลดโมเดลแล้ว)": "Add it to the home screen — it opens full screen like an app and works without internet (once the models are downloaded)",
  "ไฟล์ APK ของ ADTRA เอง (ไม่ผ่าน Play Store) — มีวิดเจ็ตปุ่มไมค์และแชทบนหน้าจอหลัก": "ADTRA's own APK file (not from the Play Store) — with mic and chat widgets for the home screen",
  "ดาวน์โหลด APK": "Download the APK", "ปุ่มไมค์บนหน้าจอหลัก": "Mic button for the home screen", "อัปเดตแอป Android": "Update the Android app", "ADTRA รีโมต (สั่งคอม)": "ADTRA Remote (control your PC)",
  "ติดตั้งเว็บบนหน้าจอหลัก": "Add the website to the home screen",
  "ติดตั้ง APK บน Android 8 ขึ้นไปแบบ 64 บิต เปิดแอปและวิดเจ็ตจากหน้าจอหลัก แล้วใช้โมเดลที่ดาวน์โหลดไว้ได้แม้เว็บเข้าไม่ได้": "Install the APK on 64-bit Android 8 or newer. Launch the app and widget from your home screen and use downloaded models while the website is unavailable.",
  "แชท เสียงที่พูด รูป คลิป และอวาตาร์ เก็บในมือถือเครื่องนี้เท่านั้น ไม่ถูกส่งไปที่เซิร์ฟเวอร์ — อินเทอร์เน็ตใช้แค่ตอนดาวน์โหลดโปรแกรมและไฟล์โมเดล (จาก jsDelivr และ Hugging Face) และตอนตรวจหาอัปเดต": "Chats, what you say, pictures, clips and your avatar stay on this phone only and are never sent to a server — the internet is used only to download the program and model files (from jsDelivr and Hugging Face) and to check for updates",
  "เล็ก เร็ว คุยไทยได้": "Small, fast, speaks Thai", "เล็กที่สุดที่คุยไทยได้": "The smallest that speaks Thai", "เร็วที่สุด ภาษาอังกฤษเท่านั้น": "The fastest, English only",
  "ภาษาไทยดีที่สุดในขนาดนี้": "The best Thai at this size", "รองรับภาษาไทยอย่างเป็นทางการ": "Officially supports Thai", "ตอบละเอียดขึ้น": "More detailed answers",
  "เก่งสุดที่มือถือรุ่นใหม่รันได้": "The smartest a new phone can run", "ใหญ่สุด เฉพาะมือถือที่มีการ์ดจอแรง": "The largest, for phones with strong graphics only",
  "ฟังเร็วที่สุด": "Hears the fastest", "สมดุล แนะนำ": "Balanced, recommended", "ฟังภาษาไทยแม่นที่สุด": "Hears Thai the most accurately",
  "สร้างรูป 384×384 ในเครื่อง": "Makes 384×384 pictures on the phone", "วิดีโอ AI — ต้องใช้การ์ดจอ 8 GB ขึ้นไป": "AI video — needs an 8 GB+ graphics card",
  "ไทย อังกฤษ +100 ภาษา": "Thai, English +100 languages", "ไทย อังกฤษ +27 ภาษา": "Thai, English +27 languages", "อังกฤษ": "English",
  "ไทย อังกฤษ +140 ภาษา": "Thai, English +140 languages", "ไทย อังกฤษ +6 ภาษา": "Thai, English +6 languages", "อังกฤษดี ไทยพอใช้": "Good English, fair Thai",
  "99 ภาษา (ไทยพอใช้)": "99 languages (fair Thai)", "99 ภาษา": "99 languages", "99 ภาษา (ไทยดีขึ้นมาก)": "99 languages (much better Thai)",
  "คำสั่งภาษาอังกฤษได้ผลดีที่สุด": "Works best with English prompts", "อังกฤษ จีน": "English, Chinese",
  "จิ๋วที่สุด เปิดได้แทบทุกเครื่อง": "The tiniest, opens on almost any phone", "ออกแบบมาให้มือถือ ตอบไว": "Made for phones, answers fast",
  "ช่วยเขียนโค้ด เล็กและเร็ว": "Helps with code, small and fast", "ออกแบบมาให้มือถือ ฉลาดขึ้น": "Made for phones, smarter",
  "เก่งสุดของ LFM2 ยังเร็ว": "The best LFM2, still fast", "เขียนและแก้โค้ดได้ดีขึ้น": "Writes and fixes code better",
  "คิดเลขและโจทย์คณิตศาสตร์": "Numbers and maths problems", "คิดก่อนตอบ เก่งเหตุผล แต่ช้ากว่า": "Thinks before answering — good reasoning, slower",
  "ภาษาอังกฤษเก่งในขนาดนี้": "Strong English for its size", "ฉลาดขึ้นมาก เฉพาะมือถือ/แท็บเล็ตที่การ์ดจอแรง": "Much smarter — strong-graphics phones and tablets only",
  "เก่งที่สุดในรายการ เฉพาะเครื่องแรงมาก": "The smartest here — very strong devices only",
  "อธิบายรูปละเอียด และอ่านข้อความในรูป (OCR)": "Describes pictures in detail and reads text in them (OCR)", "ถามเกี่ยวกับรูปได้ เล็กที่สุด": "Answers questions about a picture, the smallest",
  "ถามเกี่ยวกับรูปได้ ฉลาดขึ้น": "Answers questions about a picture, smarter", "ฟังภาษาอังกฤษเร็วมาก": "Hears English very fast",
  "ฟังภาษาอังกฤษแม่นและเร็ว": "Hears English accurately and fast", "ฟังภาษาไทยแม่นที่สุดในรุ่นเล็ก": "The most accurate Thai of the small ones",
  "ฟังแม่นที่สุด เครื่องแรงเท่านั้น": "The most accurate — strong devices only", "เสียงพูด AI ภาษาอังกฤษที่เป็นธรรมชาติ": "A natural AI voice for English",
  "แปลไทยเป็นอังกฤษ เล็กและเร็ว": "Thai to English, small and fast", "แปลได้ทั้งสองทาง 100 ภาษา": "Both ways, 100 languages",
  "ลบพื้นหลังรูปคน เร็วมาก": "Removes the background behind people, very fast", "ลบพื้นหลังได้ทุกอย่าง ขอบคมกว่า": "Removes any background, sharper edges",
  "ขยายรูป 2 เท่าให้คมขึ้น (ต้องมีการ์ดจอ — บน CPU ช้าเกินไป)": "Doubles a picture's size, sharper (needs the graphics chip — too slow on the CPU)", "ภาพความลึก (ใกล้-ไกล) จากรูปเดียว": "A depth map (near–far) from one picture",
  "หาและตีกรอบวัตถุในรูป": "Finds and boxes the objects in a picture", "อธิบายเป็นภาษาอังกฤษ (แชทแปลให้)": "Describes in English (the chat translates)",
  "อังกฤษ + ภาษาโปรแกรม": "English + programming languages", "อังกฤษ จีน ญี่ปุ่น เกาหลี +5 ภาษา": "English, Chinese, Japanese, Korean +5",
  "อังกฤษ จีน (ไทยพอใช้)": "English, Chinese (fair Thai)", "99 ภาษา (ไทยดีมาก)": "99 languages (very good Thai)", "อังกฤษ (สำเนียงอเมริกัน/อังกฤษ)": "English (US/UK accents)",
  "ไทย → อังกฤษ": "Thai → English", "100 ภาษา รวมไทย ↔ อังกฤษ": "100 languages incl. Thai ↔ English", "ชื่อวัตถุภาษาอังกฤษ": "Object names in English",
  "เข้าใจรูป": "Understanding pictures", "เสียงพูด AI": "AI voice", "แปลภาษา": "Translation", "เครื่องมือรูป": "Picture tools",
  "แนบรูปหรือไฟล์": "Attach pictures or files", "กำลังอ่านไฟล์…": "Reading the file…", "กำลังดูรูป…": "Looking at the picture…",
  "ต้องมีโมเดลเข้าใจรูป": "A picture-understanding model is needed", "อ่านไฟล์นี้ไม่ได้": "This file cannot be read",
  "ไฟล์ยาว ตัดเหลือส่วนแรก": "Long file — only the first part is used", "กำลังคิดก่อนตอบ…": "Thinking before answering…",
  "ลบพื้นหลัง": "Remove background", "ขยาย ×2": "Upscale ×2", "ภาพความลึก": "Depth map", "หาวัตถุ": "Find objects", "อธิบายรูป": "Describe", "อ่านข้อความในรูป": "Read text",
  "เลือกรูป": "Choose a picture", "แปล": "Translate", "พิมพ์ข้อความที่จะแปล…": "Type the text to translate…", "พิมพ์ข้อความภาษาอังกฤษให้พูด…": "Type English text to speak…",
  "พูดเลย": "Speak it", "เสียงของ AI": "The AI's voice", "เสียงในเครื่อง (ทุกภาษา)": "The phone's voice (every language)", "Kokoro (อังกฤษ เสียงธรรมชาติ)": "Kokoro (English, natural voice)",
  "จับคู่รีโมตคอม (สแกน QR)": "Pair the PC remote (scan the QR)",
  "ลบพื้นหลัง ภาพความลึก หาวัตถุ อธิบายรูป และอ่านข้อความในรูป — ทำในเครื่อง": "Remove the background, depth map, find objects, describe a picture and read its text — on this phone",
  "Kokoro — เสียงอ่านภาษาอังกฤษที่เป็นธรรมชาติ สร้างในเครื่อง (ภาษาไทยใช้เสียงของมือถือ)": "Kokoro — a natural English reading voice made on this phone (Thai uses the phone's own voice)",
  "สลับภาษา": "Swap languages", "จากภาษา": "From", "เป็นภาษา": "To", "เสียง": "Voice", "เสียง Kokoro": "Kokoro voice",
  "ช่วยอธิบายรูปนี้หน่อย": "Please describe this picture.", "ช่วยสรุปไฟล์นี้หน่อย": "Please summarize this file.",
  "ภาษาที่ AI ตอบ": "The AI answers in", "อัตโนมัติ (ตามภาษาที่ถาม)": "Automatic (the question's language)",
  "คำตอบเพี้ยน — เปลี่ยนเป็นโหมดแม่นยำแล้วตอบใหม่": "The answer came out garbled — switching to the precise mode and answering again",
  "โมเดลนี้ตอบเพี้ยนบนเครื่องนี้ — ลองโมเดลอื่น เช่น Qwen2.5 1.5B หรือ Llama 3.2 1B": "This model answers garbled on this phone — try another, such as Qwen2.5 1.5B or Llama 3.2 1B",
  "ภาษาไทย อังกฤษ จีน ญี่ปุ่น — และให้ AI ตอบได้ 20 ภาษา": "Thai, English, Chinese, Japanese — and the AI can answer in 20 languages",
  "กดค้างที่หน้าจอหลัก → วิดเจ็ต → ADTRA AI แล้ววางวิดเจ็ต: ปุ่มไมค์พูดได้ทันที ปุ่มแชทพิมพ์ถามได้ทันที และเห็นคำตอบล่าสุดบนวิดเจ็ต": "Long-press the home screen → Widgets → ADTRA AI: the mic button listens at once, the chat button opens a quick question, and the last answer shows on the widget",
  "วิดเจ็ตบนหน้าจอหลักของ Android ต้องใช้แอป Android (ด้านบน) — หรือกดค้างที่ไอคอน ADTRA AI จะมีทางลัด “พูด” และ “แชทด่วน”": "Android home-screen widgets need the Android app (above) — or long-press the ADTRA AI icon for the “Speak” and “Quick chat” shortcuts",
  "iPhone ยังไม่อนุญาตให้เว็บแอปมีวิดเจ็ต — เพิ่ม “ปุ่มไมค์” ไปที่หน้าจอโฮมแทน (เปิดแล้วฟังทันที)": "iPhone does not allow widgets for web apps yet — add the “Mic button” to the home screen instead (it listens as soon as it opens)",
  "ติดตั้งแล้ว — เปิดจากหน้าจอหลักได้เลย": "Installed — open it from the home screen",
  "iPhone/iPad: กดปุ่มแชร์ (สี่เหลี่ยมมีลูกศรขึ้น) แล้วเลือก “เพิ่มไปยังหน้าจอโฮม”": "iPhone/iPad: press Share and choose “Add to Home Screen”",
  "เปิดเมนูของเบราว์เซอร์ (⋮) แล้วเลือก “ติดตั้งแอป” หรือ “เพิ่มไปยังหน้าจอหลัก”": "Open the browser menu (⋮) and choose “Install app” or “Add to Home screen”",
  "กำลังตรวจ…": "Checking…",
  "สวัสดีค่ะ ฉันชื่อ {name} ยินดีที่ได้คุยกับคุณ": "Hi, I'm {name}. Nice to talk with you.", "ตัวละครในแอป (วาดเอง ไม่ต้องโหลด)": "Drawn character (no download)", "กำลังโหลดตัวละคร": "Loading the character",
  // 4.44.8: files, folders, documents, sound files, memory, phone care
  "วาดรูปแมวนั่งบนดวงจันทร์ 4 รูป": "Draw a cat sitting on the moon, 4 pictures",
  "วาดรูป ×4": "Draw ×4",
  "ทำรายงานเรื่องการประหยัดพลังงานในบ้าน เป็น Word": "Write a report on saving energy at home as a Word file",
  "ทำรายงานเป็น Word": "Report as Word",
  "เปรียบเทียบรถไฟฟ้า รถไฮบริด และรถน้ำมัน เป็นตาราง": "Compare electric, hybrid and petrol cars in a table",
  "ตอบเป็นตาราง": "Answer as a table",
  "จำไว้ว่า ": "Remember that ",
  "จำไว้ว่า…": "Remember that…",
  "แตะเพื่อดู · เก็บในเมนู “ไฟล์”": "Tap to view · kept in “Files”",
  "ลบแล้ว": "Deleted",
  "คิดละเอียด": "Think harder",
  "อ้างอิงจากไฟล์ที่สอน AI": "From files taught to the AI",
  "ทำเป็นไฟล์": "Make a file",
  "ตอบใหม่": "Answer again",
  "คำตอบดี": "Good answer",
  "คำตอบไม่ดี": "Bad answer",
  "เลือกชนิดไฟล์ — ไฟล์จะเก็บในเมนู “ไฟล์” และบันทึกลงเครื่องได้": "Choose a file type — it is kept in “Files” and can be saved to the phone",
  "PDF: หน้ากระดาษคมชัด อ่านและพิมพ์ได้ทุกเครื่อง (เลือกข้อความใน PDF ไม่ได้ — ถ้าจะแก้ใช้ Word)": "PDF: sharp pages that read and print on any device (the text in the PDF cannot be selected — use Word to edit)",
  "สร้างไฟล์แล้ว": "File made",
  "เอกสาร": "Documents",
  "ขอบคุณครับ — กด “ตอบใหม่” ให้ลองตอบอีกแบบได้": "Thanks — press “Answer again” for a different answer",
  "จะถอดเสียงตอนส่ง": "Transcribed when sent",
  "กำลังเปิดไฟล์เสียง…": "Opening the sound…",
  "ไฟล์ใหญ่เกินไป (เกิน 300 MB) — ตัดเป็นช่วงสั้นลงก่อน": "The file is too big (over 300 MB) — cut it into shorter parts first",
  "ไฟล์ยาวเกิน 90 นาที — ตัดเป็นช่วงสั้นลงก่อน": "The file is longer than 90 minutes — cut it into shorter parts first",
  "เปิดเสียงในไฟล์นี้ไม่ได้ — ลองไฟล์ MP3, M4A, WAV หรือ MP4": "The sound in this file cannot be opened — try MP3, M4A, WAV or MP4",
  "กำลังฟัง": "Listening",
  "กำลังดูภาพในวิดีโอ…": "Looking at the video…",
  "ช่วยสรุปว่าในไฟล์นี้พูดอะไรบ้าง": "Summarise what is said in this file",
  "จำไว้แล้ว": "Remembered",
  "ดูหรือลบความจำได้ที่ ตั้งค่า → ความจำของ AI": "See or delete it in Settings → The AI's memory",
  "ลืมทุกอย่างที่เคยจำไว้แล้ว": "Everything remembered has been forgotten",
  "ความจำของ AI": "The AI's memory",
  "ทำเป็นไฟล์แล้ว": "Made into a file",
  "คำถอดเสียง": "Transcript",
  "กำลังทำไฟล์…": "Making the file…",
  "กำลังวาด": "Drawing",
  "ต้องมีโมเดลสร้างรูปก่อน": "A picture model is needed first",
  "ดาวน์โหลดได้ที่เมนู สร้าง → สร้างรูปในเครื่อง": "download it in Create → Make pictures on the phone",
  "รูปที่": "Picture",
  "วาดเสร็จแล้ว": "Done drawing",
  "ทำข้อมูลในคำตอบล่าสุดเป็นตาราง แล้วทำเป็นไฟล์": "Put the data in the last answer into a table and make it a file:",
  "ทำคำตอบล่าสุดเป็นสไลด์นำเสนอ": "Turn the last answer into presentation slides:",
  "ทำคำตอบนี้เป็นไฟล์": "Make this answer a file:",
  "วาดรูป": "Draw",
  "ช่วยจัดคำตอบล่าสุดเป็นตาราง": "Put the last answer in a table",
  "ช่วยสรุปคำตอบล่าสุดให้สั้นลงเหลือไม่กี่ข้อ": "Summarise the last answer in a few short points",
  "ช่วยอธิบายคำตอบล่าสุดให้ละเอียดขึ้น พร้อมตัวอย่าง": "Explain the last answer in more detail, with examples",
  "คิดละเอียด: เปิด — ช้าลงแต่ตอบเหตุผลได้ดีขึ้น": "Think harder: on — slower, but better reasoning",
  "คิดละเอียด: ปิด": "Think harder: off",
  "ไม่อยู่ในโฟลเดอร์": "Not in a folder",
  "โฟลเดอร์": "Folder",
  "ย้ายไปโฟลเดอร์": "Move to folder",
  "โฟลเดอร์ใหม่": "New folder",
  "เปลี่ยนชื่อ": "Rename",
  "ลบโฟลเดอร์": "Delete folder",
  "ค้นหาแชท": "Search chats",
  "ไม่มีแชทในโฟลเดอร์นี้": "No chats in this folder",
  "ยังไม่มีแชท": "No chats yet",
  "ชื่อโฟลเดอร์ใหม่": "New folder name",
  "ย้ายแล้ว": "Moved",
  "ไม่พบแชทนี้แล้ว": "This chat no longer exists",
  "ลบโฟลเดอร์นี้? (แชทข้างในไม่ถูกลบ)": "Delete this folder? (the chats in it are kept)",
  "ทำคลิปจากชุดนี้": "Make a clip from this set",
  "ทำ PDF จากชุดนี้": "Make a PDF of this set",
  "เปิดในไฟล์": "Open in Files",
  "กำลังทำคลิป…": "Making the clip…",
  "คลิป": "Clip",
  "ทำคลิปเสร็จแล้ว — อยู่ในเมนู “ไฟล์”": "The clip is ready — it is in “Files”",
  "พิมพ์ว่าจะให้เขียนเรื่องอะไร": "Type what it should be about",
  "กำลังเขียน…": "Writing…",
  "โมเดลไม่ได้เขียนอะไรออกมา — ลองใหม่อีกครั้ง": "The model wrote nothing — try again",
  "ไม่ได้ยินคำพูดในไฟล์นี้": "No speech was heard in this file",
  "กำลังแปล…": "Translating…",
  "คำแปล": "Translation",
  "กำลังสรุป…": "Summarising…",
  "ภาพในวิดีโอ": "What the video shows",
  "ซับไตเติล": "Subtitles",
  "ถาม AI เรื่องไฟล์นี้": "Ask the AI about this file",
  "ฟังใน": "heard in",
  "หยุดแล้ว": "Stopped",
  "ยังไม่มีสิ่งที่จำไว้": "Nothing remembered yet",
  "ไฟล์นี้ไม่มีข้อความให้ AI อ่าน": "This file has no text for the AI to read",
  "พื้นที่ในเครื่องเต็ม — ลบไฟล์เก่าหรือโมเดลที่ไม่ใช้ก่อน": "The phone's storage is full — delete old files or unused models first",
  "ลบโฟลเดอร์นี้? (ไฟล์ข้างในไม่ถูกลบ ย้ายไปที่ “ทั้งหมด”)": "Delete this folder? (the files in it are kept, under “All”)",
  "เก็บแล้ว": "Kept",
  "ไฟล์": "Files",
  "รูป คลิป เสียง และเอกสารที่ AI สร้างจะมาอยู่ที่นี่เอง": "Pictures, clips, sound and documents the AI makes appear here by themselves",
  "ไม่พบไฟล์นี้แล้ว": "This file no longer exists",
  "ดูตัวอย่างไฟล์ชนิดนี้ไม่ได้ — บันทึกลงเครื่องแล้วเปิดด้วยแอปอื่น": "This kind of file cannot be previewed — save it to the phone and open it with another app",
  "นำเข้าจากเครื่อง": "Imported from the phone",
  "ทำเป็น": "Make as",
  "สอน AI ด้วยไฟล์นี้ (AI จะค้นจากไฟล์นี้ตอนตอบ)": "Teach the AI with this file (it searches this file when answering)",
  "บันทึกลงเครื่อง": "Save to phone",
  "ถาม AI": "Ask the AI",
  "แก้ไขข้อความ": "Edit text",
  "เปิดแชทที่สร้าง": "Open the chat it came from",
  "บันทึกลงเครื่องแล้ว (โฟลเดอร์ ดาวน์โหลด)": "Saved to the phone (Downloads folder)",
  "ชื่อไฟล์ใหม่": "New file name",
  "ลบไฟล์นี้?": "Delete this file?",
  "ชุดรูป": "Picture set",
  "บันทึกและทำไฟล์ใหม่": "Save and remake the file",
  "บันทึกแล้ว": "Saved",
  "AI จะใช้ไฟล์นี้ตอนตอบแล้ว": "The AI now uses this file when answering",
  "เลิกใช้ไฟล์นี้ตอนตอบแล้ว": "The AI no longer uses this file",
  "ยังเปิดสมัครไม่ได้ในตอนนี้ — ลองใหม่ภายหลัง": "Subscribing is not open right now — try again later",
  "เปิดหน้าชำระเงินไม่ได้ — ลองใหม่อีกครั้ง": "The payment page could not open — try again",
  "ยกเลิกการต่ออายุ? ใช้บริการได้จนถึงวันหมดรอบนี้": "Cancel renewal? The service keeps working until the end of this period",
  "ยกเลิกการต่ออายุแล้ว": "Renewal cancelled",
  "ทำไม่สำเร็จ": "It did not work",
  "แอปรุ่นเก่า": "Older app version",
  "ไฟล์โมเดลที่ไม่ได้ใช้แล้ว": "Files of models no longer used",
  "ปิดโมเดลที่ค้างในหน่วยความจำ": "Models closed in memory:",
  "ปิดแอปที่ค้างเบื้องหลัง": "Background apps closed:",
  "แรมว่างเพิ่ม": "RAM freed",
  "คืนหน่วยความจำของแอป": "App memory released",
  "หน่วยความจำว่างอยู่แล้ว — ไม่มีอะไรต้องปล่อย": "Memory is already free — nothing to release",
  "ล้างแล้ว": "Cleared",
  "ไม่มีแคชหรือไฟล์ขยะของแอปให้ล้าง": "No app cache or junk to clear",
  "หยุดโมเดลที่ไม่ได้ใช้": "Unused models stopped:",
  "พักตัวละคร 3D": "3D character paused",
  "พักตัวละคร 3D แล้ว — ไม่มีโมเดลค้าง": "3D character paused — no models were held",
  "แรม (ทั้งเครื่อง)": "RAM (whole phone)",
  "จาก": "of",
  "ใกล้เต็ม": "nearly full",
  "แรมของแอปนี้": "This app's memory",
  "เครื่องนี้มีแรมประมาณ": "This phone has about",
  "เบราว์เซอร์ไม่บอกแรมทั้งเครื่อง": "The browser does not tell the whole phone's RAM",
  "พื้นที่เก็บ (ทั้งเครื่อง)": "Storage (whole phone)",
  "พื้นที่ของแอปนี้": "This app's storage",
  "ใช้ได้ถึง": "up to",
  "ความร้อน (แบตเตอรี่)": "Heat (battery)",
  "แบต": "Battery",
  "ซีพียู": "CPU",
  "คอร์": "cores",
  "ความเร็วตอนนี้": "Speed now",
  "โหลด": "Load",
  "โมเดลที่ค้างอยู่ในแอป": "Models held in the app",
  "บาท": "baht",
  "เดือน": "month",
  "ระบบสมัครบริการกำลังเปิดบนเซิร์ฟเวอร์ — ดูค่าต่างๆ ของเครื่องได้แล้ว ปุ่มทำความสะอาดจะใช้ได้เมื่อสมัครแล้ว": "Subscribing is being switched on at the server — the phone's readings show now; the cleaning buttons work once subscribed",
  "ต่ออายุ": "Renews",
  "ออฟไลน์ — ใช้สถานะล่าสุด": "Offline — using the last status",
  "ยกเลิกการต่ออายุ": "Cancel renewal",
  "เข้าสู่ระบบบัญชี ADTRA ก่อน แล้วสมัครได้ทันที": "Sign in to your ADTRA account first, then subscribe at once",
  "เข้าสู่ระบบ": "Sign in",
  "ต่ออินเทอร์เน็ตเพื่อตรวจการสมัคร": "Connect to the internet to check the subscription",
  "ตรวจอีกครั้ง": "Check again",
  "บัญชี": "Account",
  "สมัครบริการ": "Subscribe",
  "ชำระแล้ว — ตรวจอีกครั้ง": "Paid — check again",
  "Android รุ่นนี้ให้แอปปิดแอปอื่นที่ค้างเบื้องหลังได้": "This Android version lets the app close other apps idling in the background",
  "Android 14 ขึ้นไปไม่ให้แอปใดปิดแอปอื่น — ปล่อยได้เฉพาะหน่วยความจำของแอปนี้": "Android 14 and later let no app close other apps — only this app's memory can be released",
  "ล้างแรมเมื่อแรมว่างต่ำกว่า": "Free RAM when free RAM is below",
  "ล้างแคชเมื่อพื้นที่ว่างต่ำกว่า": "Clear cache when free storage is below",
  "ลดภาระเมื่อร้อนเกิน": "Lighten the load when hotter than",
  "ทำงานเบื้องหลังทุก 15 นาทีด้วย": "also in the background every 15 minutes",
  "ทำงานขณะเปิดแอป": "works while the app is open",
  "เบื้องหลัง": "background",
  "ยังไม่มีประวัติ": "No history yet",
  "ไม่พบไฟล์ขยะ": "No junk files found",
  "ย้ายไปถังขยะ (กู้คืนได้ 7 วัน)": "Move to trash (restorable for 7 days)",
  "ลบถาวรเองหลัง 7 วัน": "deleted for good after 7 days",
  "กู้คืน": "Restore",
  "ลบถาวรตอนนี้": "Delete for good now",
  "ถังขยะว่าง": "The trash is empty",
  "สมัครบริการดูแลมือถือก่อน จึงจะกดล้างได้": "Subscribe to phone care first to use the cleaning buttons",
  "กำลังทำ…": "Working…",
  "เปิดหน้าล้างแคชของ Android แล้ว — กดยืนยันในหน้านั้น (ล้างแค่แคช ไม่ลบไฟล์หรือข้อมูลแอป)": "Android's clear-cache screen is open — confirm there (it clears caches only, never files or app data)",
  "เปิดหน้าพื้นที่เก็บของ Android แล้ว": "Android's storage screen is open",
  "เปิด “อนุญาตให้จัดการไฟล์ทั้งหมด” → เลือก ADTRA AI แล้วกลับมาที่แอป": "Open “Allow access to manage all files” → choose ADTRA AI, then come back to the app",
  "ต้องอนุญาตให้จัดการไฟล์ก่อน จึงจะหาไฟล์ขยะได้": "Allow managing files first to find junk files",
  "พบ": "Found",
  "ยังไม่ได้เลือกไฟล์": "No file selected",
  "ย้ายไปถังขยะแล้ว": "Moved to trash:",
  "ข้าม": "skipped",
  "กู้คืนแล้ว": "Restored",
  "กู้คืนไม่ได้ — ไฟล์เดิมอาจถูกสร้างใหม่แล้ว": "Cannot restore — a file with that name may exist again",
  "ลบไฟล์ในถังขยะถาวร? กู้คืนไม่ได้อีก": "Delete the files in the trash for good? They cannot be restored",
  "ลบถาวรแล้ว": "Deleted for good:",
  "สมัครบริการดูแลมือถือก่อน จึงจะเปิด AUTO ได้": "Subscribe to phone care first to turn on AUTO",
  "ชำระเงินแล้ว — กำลังเปิดบริการ": "Paid — switching the service on",
  "AUTO · ล้างแรม": "AUTO · RAM freed",
  "ล้างแรม": "Free RAM",
  "AUTO · ล้างแคช": "AUTO · cache cleared",
  "ล้างแคช": "Clear cache",
  "AUTO · ลดภาระ": "AUTO · load lightened",
  "ลดภาระ": "Lighten the load",
  "ล้างแคชทุกแอป": "Clear every app's cache",
  "ย้ายไฟล์ขยะไปถังขยะ": "Junk moved to trash",
  "ล้างถังขยะ": "Trash emptied",
  "สมัครแล้ว": "Subscribed",
  "เจ้าของระบบ — ใช้ได้ทั้งหมด": "Owner — everything included",
  "แคชภาพย่อ (สร้างใหม่เองได้)": "Thumbnail caches (rebuilt by themselves)",
  "ไฟล์ดาวน์โหลดไม่เสร็จ": "Unfinished downloads",
  "ไฟล์ชั่วคราว": "Temporary files",
  "ไฟล์ติดตั้ง APK (เลือกเองเท่านั้น)": "APK installers (only if you choose)",
  "สอน AI": "Taught",
  "สวัสดีครับ วันนี้อากาศดีมาก": "Hello, the weather is lovely today",
  "สรุป": "Summary",
  "บันทึกการประชุม": "Meeting notes",
  "ไม่พบไฟล์ที่ค้นหา": "No file matches the search",
  "ทำเป็นตาราง": "As a table",
  "สรุปสั้นๆ": "Shorter",
  "อธิบายละเอียดขึ้น": "More detail",
  "ทำเป็น Word": "As Word",
  "ทำเป็น PDF": "As PDF",
  "ทำเป็น Excel": "As Excel",
  "ทำเป็นสไลด์": "As slides",
  "รูปที่สร้างเก็บในเมนู “ไฟล์” อัตโนมัติ · สร้างทีละรูปจนครบ (มือถือมีหน่วยความจำจำกัด)": "Pictures are kept in “Files” by themselves · made one after another (a phone's memory is limited)",
  "สร้างเอกสาร": "Make a document",
  "AI เขียนให้ แล้วทำเป็นไฟล์ Word, PDF, Excel, PowerPoint และอื่นๆ — เก็บในเมนู “ไฟล์”": "The AI writes it, then it becomes Word, PDF, Excel, PowerPoint and more — kept in “Files”",
  "รายงาน": "Report",
  "จดหมาย / หนังสือ": "Letter",
  "สรุปเนื้อหา": "Summary",
  "แผนงาน": "Work plan",
  "สไลด์นำเสนอ": "Presentation slides",
  "ตารางข้อมูล": "Data table",
  "อื่นๆ (เขียนเอง)": "Other (describe it)",
  "ข้อความ (.txt)": "Text (.txt)",
  "หน้าเว็บ (.html)": "Web page (.html)",
  "เขียนและทำไฟล์": "Write and make the file",
  "ไฟล์เสียงและวิดีโอ → ข้อความ": "Sound and video files → text",
  "ถอดคำพูด แปล สรุป หรือถาม AI จากไฟล์เสียง/วิดีโอ แล้วเก็บเป็นเอกสารหรือซับไตเติล — ฟังในเครื่อง": "Transcribe, translate, summarise or ask the AI about a sound or video file, then keep it as a document or subtitles — heard on the phone",
  "เลือกไฟล์เสียงหรือวิดีโอ": "Choose a sound or video file",
  "พูดภาษาไทย": "Spoken in Thai",
  "พูดภาษาอังกฤษ": "Spoken in English",
  "พูดภาษาจีน": "Spoken in Chinese",
  "พูดภาษาญี่ปุ่น": "Spoken in Japanese",
  "พูดภาษาเกาหลี": "Spoken in Korean",
  "พูดภาษาเวียดนาม": "Spoken in Vietnamese",
  "พูดภาษาอินโดนีเซีย": "Spoken in Indonesian",
  "พูดภาษามลายู": "Spoken in Malay",
  "พูดภาษาลาว": "Spoken in Lao",
  "พูดภาษาเขมร": "Spoken in Khmer",
  "พูดภาษาพม่า": "Spoken in Burmese",
  "พูดภาษาฝรั่งเศส": "Spoken in French",
  "พูดภาษาเยอรมัน": "Spoken in German",
  "พูดภาษาสเปน": "Spoken in Spanish",
  "ถอดเป็นข้อความ": "Transcribe",
  "ถอดแล้วแปล": "Transcribe and translate",
  "ถอดแล้วสรุป": "Transcribe and summarise",
  "ถอดแล้วทำบันทึกการประชุม": "Transcribe into meeting notes",
  "ดูภาพในวิดีโอด้วย (ใช้โมเดลเข้าใจรูป)": "Also look at the video (uses the picture model)",
  "เริ่ม": "Start",
  "ไทย": "Thai",
  "โมเดลวิดีโอ AI ต้องใช้การ์ดจอ 8 GB ขึ้นไป ยังไม่มีมือถือรุ่นไหนรันในเบราว์เซอร์ได้ — สั่งคอมทำผ่าน ADTRA รีโมต · ในมือถือทำคลิปจากชุดรูปที่ AI วาดได้ (กด “ทำคลิปจากชุดนี้”)": "AI video models need a graphics card with 8 GB or more; no phone can run one in a browser yet — have the PC make it through ADTRA Remote · on the phone, make a clip from a set of pictures the AI drew (press “Make a clip from this set”)",
  "ดูทั้งหมดในไฟล์": "See all in Files",
  "นำเข้าไฟล์": "Import files",
  "บริการดูแลมือถือ": "Phone care",
  "ล้างแรม แคช และไฟล์ขยะ ลดความร้อนและภาระเครื่อง ให้มือถือลื่นขึ้น — ไม่แตะรูป วิดีโอ เอกสาร หรือไฟล์งานของคุณ": "Frees RAM, clears caches and junk, cools and lightens the phone so it runs smoother — never touches your photos, videos, documents or work files",
  "ทำทันที": "Do it now",
  "ปิดโมเดลที่ค้าง ปล่อยหน่วยความจำ": "Close held models, release memory",
  "ล้างแคชและไฟล์ขยะ": "Clear cache and junk",
  "ของแอปนี้: รุ่นเก่า โมเดลที่ไม่ใช้": "This app's: old versions, unused models",
  "ลดภาระ CPU": "Lighten the CPU",
  "หยุดโมเดลที่ไม่ใช้ พักตัวละคร 3D": "Stop unused models, pause the 3D character",
  "หน้าของ Android เอง ลบแค่แคช": "Android's own screen, caches only",
  "หาไฟล์ขยะในเครื่อง": "Find junk files on the phone",
  "ภาพย่อ ดาวน์โหลดค้าง ไฟล์ชั่วคราว": "Thumbnails, stuck downloads, temporary files",
  "อนุญาตให้จัดการไฟล์": "Allow managing files",
  "ต้องใช้เพื่อหาไฟล์ขยะและเปิดหน้าล้างแคชทุกแอป": "Needed to find junk files and open the clear-every-app's-cache screen",
  "ถังขยะ": "Trash",
  "ในเบราว์เซอร์ บริการนี้ดูแลได้เฉพาะของแอปนี้ — ติดตั้งแอป Android (ในตั้งค่า) เพื่อดูแรมทั้งเครื่อง ปิดแอปที่ค้าง และหาไฟล์ขยะในเครื่อง": "In a browser this service can only look after this app — install the Android app (in Settings) to see the whole phone's RAM, close idle apps and find junk files",
  "ดูแลอัตโนมัติ": "Automatic care",
  "AUTO (แนะนำ)": "AUTO (recommended)",
  "กำหนดเอง": "Custom",
  "ประวัติการดูแล": "Care history",
  "บริการนี้ไม่ทำอะไร": "What this service never does",
  "ไม่ลบรูป วิดีโอ เพลง เอกสาร หรือไฟล์งาน · ไฟล์ขยะย้ายไปถังขยะก่อนเสมอ กู้คืนได้ 7 วัน · ไม่ปิดแอปที่กำลังใช้หรือเล่นเพลงอยู่ · ไม่ส่งรายชื่อไฟล์หรือแอปออกจากเครื่อง · Android 14 ขึ้นไปไม่ให้แอปใดปิดแอปอื่น จึงปล่อยได้เฉพาะหน่วยความจำของแอปนี้": "Never deletes photos, videos, music, documents or work files · junk always goes to the trash first, restorable for 7 days · never closes the app in use or one playing music · never sends file or app lists off the phone · Android 14 and later let no app close other apps, so only this app's memory is released there",
  "ความฉลาดของคำตอบ": "How the AI answers",
  "ตอบสั้น กระชับ": "Short and to the point",
  "ปกติ": "Normal",
  "ละเอียด ยาว": "Detailed and long",
  "ค้นจากไฟล์ที่สอน AI ตอนตอบ": "Search the files taught to the AI when answering",
  "“คิดละเอียด” (ปุ่มรูปหลอดไฟข้างช่องแชท) ใช้ได้กับ Qwen3 — ช้าลงแต่ตอบเหตุผลได้ดีขึ้น · เลือกไฟล์ที่จะสอน AI ได้ในเมนู “ไฟล์”": "“Think harder” (the light-bulb button by the chat box) works with Qwen3 — slower, but better reasoning · choose files to teach the AI in “Files”",
  "พิมพ์ในแชทว่า “จำไว้ว่า…” หรือเพิ่มเองที่นี่ — AI จะใช้ทุกครั้งที่ตอบ เก็บในเครื่องนี้เท่านั้น": "Type “Remember that…” in the chat or add it here — the AI uses it every time it answers; kept on this phone only",
  "เพิ่ม": "Add",
  "ไฟล์ APK ของ ADTRA เอง (ไม่ผ่าน Play Store) — มีวิดเจ็ตปุ่มไมค์และแชทบนหน้าจอหลัก และบริการดูแลมือถือแบบเต็ม": "ADTRA's own APK (not from the Play Store) — home-screen widgets for the mic and chat, and the full phone care service",
  "บริการดูแลมือถือถามเว็บไซต์แค่ว่าบัญชีสมัครแล้วหรือยัง — ไม่ส่งรายชื่อไฟล์ แอป หรือค่าของเครื่อง": "Phone care only asks the website whether the account is subscribed — it never sends file lists, app lists or the phone's readings",
  "บริการ": "Services",
  "คิดละเอียดก่อนตอบ (ช้าลงแต่ฉลาดขึ้น)": "Think before answering (slower but smarter)",
  "จำนวนรูป": "Number of pictures",
  "ชนิดเอกสาร": "Document type",
  "ชนิดไฟล์": "File type",
  "เรื่องอะไร ใครอ่าน ต้องมีอะไรบ้าง…": "What about, who reads it, what it must include…",
  "ภาษาที่พูดในไฟล์": "Language spoken in the file",
  "ทำอะไร": "What to do",
  "แปลเป็นภาษา": "Translate into",
  "ค้นหาไฟล์…": "Search files…",
  "ค้นหาไฟล์": "Search files",
  "ความยาวคำตอบ": "Answer length",
  "เช่น ฉันเป็นครูสอนคณิต ชอบคำตอบสั้นๆ": "e.g. I teach maths and like short answers",
  "ปกติ (เย็น)": "Normal (cool)",
  "อุ่นเล็กน้อย": "Slightly warm",
  "ร้อนปานกลาง": "Moderately hot",
  "ร้อนมาก": "Very hot",
  "ร้อนจัด — เครื่องลดความเร็วเอง": "Too hot — the phone slows itself down",
  "วิกฤต": "Critical",
  "ตรวจภาษาอัตโนมัติ": "Detect the language",
  // 4.44.9: side menu, drive, model settings, phone care sections
  "โมเดลสะดุดในโหมดนี้ — เปลี่ยนเป็นโหมดที่เสถียรกว่าแล้วตอบใหม่": "The model stumbled in this mode — switching to a steadier one and answering again",
  "โหมดเย็นสูงสุด: หยุดสร้างรูปไว้ก่อน — เปลี่ยนระดับได้ที่ บริการ → ความเย็นและประสิทธิภาพ": "Coolest level: making pictures is paused — change it in Services → Cooling and performance",
  "Work ทำงานบนคอม": "Work runs on your PC",
  "เชื่อมรีโมตคอมก่อน จึงจะใช้ Work ได้": "Pair the PC remote first to use Work",
  "Work ใช้ AI บนคอมของคุณทำงานใหญ่ (โค้ด เอกสาร ไฟล์ในเครื่องคอม) ผ่าน ADTRA รีโมต — มือถือแค่สั่งงานและดูผล": "Work uses the AI on your PC for big jobs (code, documents, files on the PC) through ADTRA Remote — the phone only gives the task and shows the result",
  "เปิดแอป ADTRA บนคอม → เมนู “มือถือ (รีโมต)” → กด Pair the phone ให้ขึ้น QR": "Open ADTRA on the PC → “Phone (remote)” → press Pair the phone to show the QR",
  "กดปุ่มด้านล่าง แล้วสแกน QR บนจอคอม": "Press the button below and scan the QR on the PC screen",
  "จับคู่แล้ว กด Work อีกครั้ง จะเปิดงานบนคอมทันที": "Once paired, press Work again to open the PC's Work",
  "สแกน QR จับคู่คอม": "Scan the QR to pair the PC",
  "รุ่น": "Version",
  "ดาวน์โหลดไม่ครบ": "download incomplete",
  "โมเดลที่ไม่อยู่ในรายการแล้ว": "model no longer in the list",
  "ยังไม่มีโมเดลในเครื่อง": "No models on this phone yet",
  "ลบโมเดลนี้ออกจากเครื่อง?": "Delete this model from the phone?",
  "โหมดที่เคยเพี้ยนบนเครื่องนี้": "Modes that went wrong on this phone",
  "บันทึกแล้ว — โมเดลจะเปิดใหม่ในโหมดนี้ตอนใช้ครั้งต่อไป": "Saved — models open in this mode next time they are used",
  "ล้างแล้ว — จะลองโหมดเร็วอีกครั้ง": "Cleared — the fast modes will be tried again",
  "การตรวจไวรัสและมัลแวร์ต้องใช้แอป Android (ในเบราว์เซอร์ ตรวจได้แค่ว่าแอปนี้เปิดจากเว็บที่ปลอดภัย)": "The virus and malware check needs the Android app (in a browser it can only confirm this app comes from the secure site)",
  "ตรวจแล้ว": "Checked",
  "แอป": "apps",
  "เสี่ยงสูง": "high risk",
  "ควรดู": "worth a look",
  "พบความเสี่ยงในมือถือ": "Risk found on the phone",
  "แรมใกล้เต็ม": "RAM nearly full",
  "เหลือว่าง": "free:",
  "พื้นที่เก็บใกล้เต็ม": "Storage nearly full",
  "มือถือร้อนมาก": "The phone is very hot",
  "เปลี่ยนเป็นเย็นสูงสุดแล้ว": "switched to the coolest level",
  "ชาร์จแล้วเครื่องร้อน": "Hot while charging",
  "ถอดสายหรือใช้หัวชาร์จที่เบาลง": "unplug it or use a gentler charger",
  "แบตเตอรี่ใกล้หมด": "Battery nearly empty",
  "แรมที่ใช้": "RAM used",
  "พื้นที่ที่ใช้": "Storage used",
  "ความร้อนซีพียู": "CPU heat",
  "แบตเตอรี่": "Battery",
  "กำลังชาร์จ": "charging",
  "ไม่ได้ชาร์จ": "not charging",
  "ไฟเข้า": "Power in",
  "ความเร็วซีพียู": "CPU speed",
  "หมุน": "spinning",
  "เครื่องนี้ไม่มีพัดลม (หรือไม่เปิดให้แอปอ่าน)": "This phone has no fan (or does not let apps read it)",
  "ดูพัดลมได้ในแอป Android": "Fans show in the Android app",
  "สถานะ": "Status",
  "เต็มแล้ว": "full",
  "ดูได้ในแอป Android": "shown in the Android app",
  "อุณหภูมิแบต": "Battery temperature",
  "สุขภาพแบต": "Battery health",
  "รอบการชาร์จ": "Charge cycles",
  "ขยะและแรม + AUTO": "Junk and RAM + AUTO",
  "ป้องกันไวรัสและมัลแวร์ + AUTO": "Virus and malware protection + AUTO",
  "ความเย็น 4 ระดับ และเร่งประสิทธิภาพสูงสุด + AUTO": "4 cooling levels and max performance + AUTO",
  "แบตเตอรี่ การชาร์จ วัตต์ + แจ้งเตือน": "Battery, charging, watts + alerts",
  "ชำระด้วยบัตรผ่าน Stripe · ยกเลิกเมื่อไรก็ได้": "Pay by card through Stripe · cancel any time",
  "บริการดูแลมือถือ รายเดือน": "Phone care, monthly",
  "ยังไม่ได้สมัคร": "Not subscribed",
  "ตอนนี้": "Now",
  "พบความเสี่ยงสูง": "High risk found",
  "มีจุดที่ควรดู": "Some things worth a look",
  "ไม่พบความเสี่ยงที่ตรวจได้": "No risk found among what was checked",
  "ดูแอป": "Open app info",
  "แก้ไข": "Fix",
  "นี่คือการตรวจจุดเสี่ยงที่มัลแวร์บนมือถือมักใช้ ไม่ใช่ฐานข้อมูลไวรัส — แอปที่ถูกทำเครื่องหมายไม่ได้แปลว่าเป็นไวรัสเสมอ ถ้าไม่รู้จักแอปไหน ให้ถอนการติดตั้ง": "This checks the spots phone malware usually uses — it is not a virus database. A flagged app is not always a virus; uninstall any app you do not recognise",
  "เปิดหน้าโหมดประหยัดแบตของ Android แล้ว": "Android's battery saver screen is open",
  "เปิดแล้ว": "on",
  "ปิดแล้ว": "off",
  "แจ้งเตือน": "Alert",
  "AUTO · ตรวจไวรัสและมัลแวร์": "AUTO · virus and malware check",
  "ตรวจไวรัสและมัลแวร์": "Virus and malware check",
  "ระดับความเย็น": "Cooling level",
  "AUTO · ระดับความเย็น": "AUTO · cooling level",
  "ยังไม่ได้ตรวจ — กด “ตรวจเครื่องตอนนี้”": "Not checked yet — press “Check the phone now”",
  "การรันโมเดล": "How models run",
  "กันเครื่องค้าง — ปิดโมเดลอื่นก่อนเปิดโมเดลใหม่เมื่อแรมไม่พอ": "Prevent freezing — close other models before opening a new one when RAM is short",
  "ความแม่นยำ": "Precision",
  "อัตโนมัติ (เร็วก่อน ถ้าเพี้ยนเปลี่ยนเอง)": "Automatic (fast first, switches itself if answers go wrong)",
  "แม่นยำ (ไม่ใช้ fp16 บนการ์ดจอ)": "Precise (no fp16 on the graphics chip)",
  "ซีพียูเท่านั้น (เสถียรที่สุด ช้ากว่า)": "Processor only (steadiest, slower)",
  "ลองโหมดเร็วใหม่ทั้งหมด": "Try the fast modes again",
  "โมเดลแต่ละตัวรองรับภาษาไม่เท่ากัน · AUTO เลือกตัวที่ดาวน์โหลดแล้วและเหมาะกับภาษาที่ถาม": "Language support varies by model · AUTO picks a downloaded model suited to the question's language",
  "โมเดลแชทในรายการรองรับหลายภาษา แต่คุณภาพแต่ละภาษาต่างกัน · AUTO เลือกจากโมเดลในเครื่องที่ดาวน์โหลดแล้ว โดยดูงาน ความเร็ว และความจำที่เหลือ": "Chat models support different languages and vary in quality. AUTO picks among downloaded local models by task, speed and available memory.",
  "ใช้ออฟไลน์: เปิดแอปขณะมีเน็ต ดาวน์โหลดโมเดลแล้วกด “ทดสอบจริง” อย่างน้อยหนึ่งครั้งเพื่อเก็บไฟล์รันไทม์ จากนั้นเปิดแอปและใช้โมเดลนั้นได้โดยไม่ต่อเน็ต": "For offline use, open the app online, download a model and run a real test once to cache its runtime files. You can then use that model without internet.",
  "ไดรฟ์": "Drive",
  "พื้นที่ที่แอปนี้ใช้บนมือถือ — โมเดล ไฟล์ และแชท ทั้งหมดอยู่ในเครื่องนี้": "What this app keeps on the phone — models, files and chats, all on this phone",
  "โมเดลในเครื่อง": "Models on this phone",
  "กำลังนับ…": "Counting…",
  "ไฟล์และแชท": "Files and chats",
  "เปิดไฟล์": "Open Files",
  "เปิดประวัติแชท": "Open chat history",
  "ล้างแรม แคช และไฟล์ขยะ ป้องกันไวรัสและมัลแวร์ คุมความร้อน ดูแบตและการชาร์จ — ไม่แตะรูป วิดีโอ เอกสาร หรือไฟล์งานของคุณ": "Frees RAM, clears caches and junk, guards against viruses and malware, keeps the heat down, watches the battery and charging — never touches your photos, videos, documents or work files",
  "แพ็กเกจ": "Packages",
  "แจ้งเตือนเข้ามือถือทันทีเมื่อ AUTO พบสิ่งผิดปกติ": "Alert the phone at once when AUTO finds something wrong",
  "จัดการขยะและเคลียร์แรม": "Junk and RAM",
  "AUTO ล้างแรมเมื่อแรมว่างต่ำกว่า": "AUTO frees RAM when free RAM is below",
  "AUTO ล้างแคชเมื่อพื้นที่ว่างต่ำกว่า": "AUTO clears caches when free storage is below",
  "ป้องกันไวรัสและมัลแวร์": "Virus and malware protection",
  "ตรวจเครื่องตอนนี้": "Check the phone now",
  "แอปนอกสโตร์ แอปที่อ่านหน้าจอ ผู้ดูแลอุปกรณ์ SMS ดีบัก รูท แพตช์ความปลอดภัย": "Apps from outside a store, screen readers, device admins, SMS, debugging, root, security patch",
  "AUTO: ตรวจทุก 30 นาทีขณะเปิดแอป และทุก 15 นาทีเบื้องหลังในแอป Android — แอปใหม่ที่เสี่ยงจะแจ้งเตือนทันที": "AUTO: checks every 30 minutes while the app is open, and every 15 minutes in the background in the Android app — a risky new app is reported at once",
  "ความเย็นและประสิทธิภาพ": "Cooling and performance",
  "AUTO เริ่มทำให้เย็นเมื่อร้อนถึง": "AUTO starts cooling at",
  "พัดลม": "Fans",
  "เปิดโหมดประหยัดแบตของ Android": "Open Android's battery saver",
  "ระดับความเย็นคุมงานของแอปนี้ (ความยาวคำตอบ การคิด เธรดซีพียู ตัวละคร 3D ความสว่างและรีเฟรชจอในแอป Android) — Android ไม่ให้แอปใดปรับความเร็วซีพียูของทั้งเครื่อง": "Cooling levels control what this app does (answer length, thinking, processor threads, the 3D character, screen brightness and refresh in the Android app) — Android lets no app change the whole phone's processor speed",
  "แบตเตอรี่และการชาร์จ": "Battery and charging",
  "AUTO แจ้งเตือนเมื่อชาร์จแล้วร้อนเกิน": "AUTO alerts when charging gets hotter than",
  "วัตต์ แรงดัน กระแส สุขภาพแบต และรอบการชาร์จ ดูได้ในแอป Android": "Watts, volts, current, battery health and charge cycles show in the Android app",
  "ในเบราว์เซอร์ บริการนี้ดูแลได้เฉพาะของแอปนี้ — ติดตั้งแอป Android (ในเมนู → ตั้งค่า) เพื่อดูแรมทั้งเครื่อง ปิดแอปที่ค้าง หาไฟล์ขยะ ตรวจไวรัสและมัลแวร์ และดูวัตต์ตอนชาร์จ": "In a browser this service only looks after this app — install the Android app (Menu → Settings) to see the whole phone's RAM, close idle apps, find junk, check for viruses and malware, and see charging watts",
  "ไม่ลบรูป วิดีโอ เพลง เอกสาร หรือไฟล์งาน · ไฟล์ขยะย้ายไปถังขยะก่อนเสมอ กู้คืนได้ 7 วัน · ไม่ปิดแอปที่กำลังใช้หรือเล่นเพลงอยู่ · ไม่ส่งรายชื่อไฟล์หรือแอปออกจากเครื่อง · การตรวจไวรัสคือการตรวจจุดเสี่ยง ไม่ใช่ฐานข้อมูลไวรัส · Android 14 ขึ้นไปไม่ให้แอปใดปิดแอปอื่น": "Never deletes photos, videos, music, documents or work files · junk always goes to the trash first, restorable for 7 days · never closes the app in use or one playing music · never sends file or app lists off the phone · the virus check looks for risky spots, it is not a virus database · Android 14 and later let no app close other apps",
  "ชื่อ AI เสียง ภาษา ความจำ ความยาวคำตอบ": "AI name, voice, language, memory, answer length",
  "ตั้งค่าโมเดล": "Model settings",
  "ดาวน์โหลด เลือกโมเดลแต่ละงาน กันเครื่องค้าง": "Download, pick a model per job, prevent freezing",
  "พื้นที่เก็บ โมเดล ไฟล์ แชท": "Storage: models, files, chats",
  "วัดเครื่องนี้ โมเดลที่รันได้": "Measure this phone, models it can run",
  "ทุกอย่างที่ AI สร้าง แยกโฟลเดอร์": "Everything the AI made, in folders",
  "ดูแลมือถือ 39 บาท/เดือน": "Phone care, 39 baht/month",
  "ADTRA รีโมต": "ADTRA Remote",
  "สั่งคอม · Work ทำงานบนคอม": "Control the PC · Work on the PC",
  "ติดตั้งและอัปเดต": "Install and update",
  "แอป Android วิดเจ็ต รุ่นใหม่": "Android app, widgets, new versions",
  "เมนูทั้งหมด": "All menus",
  "ปิดเมนู": "Close menu",
  "อ่านหน้าจอและกดแทนคุณได้ (Accessibility)": "Can read the screen and tap for you (Accessibility)",
  "เป็นผู้ดูแลอุปกรณ์ (ล็อก/ลบเครื่องได้)": "Is a device admin (can lock or wipe the phone)",
  "อ่านและส่ง SMS ได้": "Can read and send SMS",
  "แสดงทับแอปอื่นได้": "Can draw over other apps",
  "ติดตั้งแอปอื่นได้": "Can install other apps",
  "ติดตั้งจากนอกสโตร์": "installed from outside a store",
  "เปิด USB debugging อยู่": "USB debugging is on",
  "ไม่ได้ตั้งรหัสล็อกหน้าจอ": "No screen lock set",
  "แพตช์ความปลอดภัยเก่ากว่า 6 เดือน": "Security patch older than 6 months",
  "เครื่องถูกรูท": "The phone is rooted",
  "ไฟล์ติดตั้ง APK ในดาวน์โหลด": "APK installers in Downloads",
  "ตัวเลือกสำหรับนักพัฒนาเปิดอยู่": "Developer options are on",
  "หัวชาร์จ AC": "AC charger",
  "สาย USB": "USB cable",
  "ชาร์จไร้สาย": "wireless",
  "แท่นชาร์จ": "dock",
  "ดี": "Good",
  "ร้อนเกิน": "Overheated",
  "เสื่อม": "Worn",
  "แรงดันเกิน": "Over-voltage",
  "เสีย": "Failed",
  "เย็นเกิน": "Too cold",
  "ไม่ทราบ": "Unknown",
  // 4.44.9: side menu, drive, model settings, phone care sections
  "เร็วสุดในกลุ่มที่คุยไทยได้": "Fastest among models that speak Thai",
  "วัดเครื่องก่อนดาวน์โหลดโมเดลขนาดใหญ่": "Measure this phone before downloading a large model",
  "ต้องมีอย่างน้อย": "Needs at least",
  "AUTO · เร็วและเหมาะกับงาน (ในเครื่อง)": "AUTO · fast and task matched (on this phone)",
  "โค้ดเร็วมาก ใช้กับคำสั่งภาษาอังกฤษ": "Fast coding for English prompts",
  "เล็กและเร็วมาก สำหรับคุยสั้นๆ ภาษาอังกฤษ": "Very small and fast for short English chats",
  "คุยสั้นๆ ภาษาอังกฤษและใช้หน่วยความจำน้อย": "Short English chats with low memory use",
  "อังกฤษ": "English",
  "อังกฤษ · เน้นเขียนโค้ด": "English · coding",
  "อังกฤษ · เน้นโจทย์คณิต": "English · math problems",
  "เขียนและแก้โค้ดได้ละเอียดขึ้น เฉพาะเครื่องที่มีหน่วยความจำพอ": "More detailed coding on phones with enough memory",
  "โจทย์คณิตภาษาอังกฤษ เฉพาะเครื่องที่มีหน่วยความจำพอ": "English math problems on phones with enough memory",
  "ไทย อังกฤษ และหลายภาษา": "Thai, English and more languages",
  "รุ่นสั่งงานโดยตรง ขนาดเล็ก; AUTO เลือกเมื่อวัดแล้วเร็วกว่า": "A small instruct model; AUTO selects it when measured faster",
  "ทดสอบซ้ำ": "Test again",
  "โมเดลออนไลน์ที่ใช้คีย์ต้องต่ออินเทอร์เน็ต": "A keyed online model needs internet",
  "กำลังเชื่อมโมเดลออนไลน์ที่ใช้คีย์ (อาจมีค่าบริการ)": "Connecting to keyed online model (provider fees may apply)",
  "หยุดคำตอบยาวเพื่อให้เครื่องไม่ค้าง — ถามต่อได้": "Stopped a long answer to keep the phone responsive — you can ask to continue",
  "ไฟล์ใหญ่กว่าหน่วยความจำ — รันแบบอ่านจากที่เก็บข้อมูล (ช้ามาก)": "Larger than memory — runs streamed from storage (very slow)",
  "ปรับคำตอบให้อ่านง่ายขึ้น…": "Making the answer easier to read…",
  "รายการแรกที่เครื่องนี้รันได้ดี": "The first model this phone runs well",
  "โมเดลในเครื่องทำงานออฟไลน์ได้หลังโหลดโมเดลและโปรแกรมครบ": "Downloaded local models work offline after the model and runtime finish downloading",
  "เลือกโมเดลออนไลน์แล้ว — ข้อความที่ส่งจะไปยังผู้ให้บริการที่ใช้คีย์ของคุณ": "Online model selected — your sent messages go to your keyed provider",
  "ออนไลน์": "online",
  "ใส่คีย์โมเดลออนไลน์": "Add an online model key",
  "เลือกโมเดลสร้างรูป": "Choose an image model",
  "AUTO · โมเดลสร้างรูปในเครื่อง (ออฟไลน์)": "AUTO · local image model (offline)",
  "โมเดลออนไลน์ · ใส่คีย์ของคุณ": "Online models · use your key",
  "เลือกผู้ให้บริการแล้วใส่ API key ของบัญชีคุณ คีย์อยู่ในหน่วยความจำแท็บนี้เท่านั้น ปิดแท็บแล้วต้องใส่ใหม่ · เมื่อเลือกโมเดลออนไลน์ คีย์ คำถาม และเนื้อหาที่แนบเพื่อให้ AI ตอบจะส่งผ่านเซิร์ฟเวอร์ ADTRA ไปยังผู้ให้บริการ · ผู้ให้บริการอาจคิดค่าบริการตามบัญชีของคุณ": "Choose a provider and enter your own API key. The key stays in this tab's memory; closing the tab clears it. If you select an online model, your key, questions and attached content go through ADTRA's server to that provider. Provider fees may apply.",
  "AUTO และโมเดลในเครื่องยังทำงานออฟไลน์ได้หลังดาวน์โหลดครบ โมเดลออนไลน์ใช้เน็ตและไม่ถูกเลือกให้อัตโนมัติ": "AUTO and downloaded local models work offline after setup. Online models need internet and are never chosen automatically.",
  "ผู้ให้บริการ": "Provider",
  "ผู้ให้บริการโมเดลออนไลน์": "Online model provider",
  "วาง API key ของคุณ": "Paste your API key",
  "เชื่อมต่อและดูโมเดล": "Connect and list models",
  "ลืมคีย์เจ้านี้": "Forget this provider's key",
  "โมเดลแชทออนไลน์": "Online chat model",
  "โมเดลสร้างรูปออนไลน์": "Online image model",
  "GPT-OSS-120B เป็นโมเดล MoE ขนาด 120B (ใช้พารามิเตอร์บางส่วนต่อคำตอบ) ไม่ใช่ Dense 120B และไม่ให้ดาวน์โหลดลงมือถือ เลือกได้ผ่าน Groq หรือผู้ให้บริการที่มีโมเดลนี้": "GPT-OSS-120B is a 120B MoE model (only some parameters run per response), not a dense 120B model. It cannot be downloaded to this phone; select it through Groq or another provider that offers it.",
  "ประเภทโมเดล": "Model type",
  "Model ID อื่นของเจ้านี้": "Another model ID from this provider",
  "ชื่อโมเดลที่กำหนดเอง": "Custom model name",
  "ใช้โมเดลนี้": "Use this model",
  "โหมดในเครื่อง: แชท เสียง รูป คลิป และอวาตาร์อยู่บนมือถือ ไม่ส่งให้เซิร์ฟเวอร์ อินเทอร์เน็ตใช้ตอนดาวน์โหลดโปรแกรม/โมเดลและตรวจอัปเดต · หากเลือกโมเดลออนไลน์และใส่คีย์เอง คีย์ คำถาม เนื้อหาที่แนบ และคำสั่งสร้างรูปจะส่งผ่านเซิร์ฟเวอร์ ADTRA ไปยังผู้ให้บริการที่เลือก": "Local mode keeps chats, voice, images, clips and avatars on this phone. Internet is used to download the program and models and to check updates. If you choose an online model with your key, the key, questions, attachments and image prompts go through ADTRA's server to that provider.",
  "โหมดในเครื่อง: แชท เสียง รูป คลิป และอวาตาร์อยู่บนมือถือ ไม่ส่งให้เซิร์ฟเวอร์ อินเทอร์เน็ตใช้ตอนดาวน์โหลดโปรแกรม/โมเดลและตรวจอัปเดต · เมื่อสั่งค้นเว็บ ระบบส่งเฉพาะคำค้นไปยังเซิร์ฟเวอร์ ADTRA เพื่อหาลิงก์และข้อความตัวอย่าง · วิดีโอ YouTube โหลดจาก YouTube โดยตรง · หากเลือกโมเดลออนไลน์และใส่คีย์เอง คีย์ คำถาม เนื้อหาที่แนบ และคำสั่งสร้างรูปจะส่งผ่านเซิร์ฟเวอร์ ADTRA ไปยังผู้ให้บริการที่เลือก": "Local mode keeps chats, voice, images, clips and avatars on this phone. Internet is used to download the program and models and check updates. An explicit web search sends only its query to ADTRA for links and snippets. YouTube videos load directly from YouTube. If you choose an online model with your key, the key, questions, attachments and image prompts go through ADTRA's server to that provider.",
  "ฉลาดที่สุดและช้าที่สุดในรายการ เฉพาะเครื่องแรงมาก": "Smartest and slowest in the list — only very strong phones",
  // 4.44.9: side menu, drive, model settings, phone care sections
  "AI และ 3D ทำงานเต็มที่ตามปกติ": "AI and 3D at full speed as usual",
  "เย็นน้อย": "Cool: low",
  "คำตอบสั้นลงเล็กน้อย": "Slightly shorter answers",
  "เย็นปานกลาง": "Cool: medium",
  "ไม่คิดละเอียด คำตอบสั้นลง ใช้ซีพียูน้อยลง": "No deep thinking, shorter answers, fewer CPU threads",
  "เย็นสูง": "Cool: high",
  "ซีพียู 2 เธรด คำตอบสั้น หรี่จอ ลดรีเฟรชจอ": "2 CPU threads, short answers, dimmer screen, lower refresh",
  "เย็นสูงสุด": "Cool: max",
  "ปิดโมเดลทั้งหมด หยุดสร้างรูป หรี่จอสุด": "All models closed, no pictures made, dimmest screen",
  "เร่งประสิทธิภาพสูงสุด": "Max performance",
  "ใช้การ์ดจอเต็มที่ จอรีเฟรชสูงสุด ไม่ให้จอดับ": "Graphics chip at full use, highest refresh, screen stays on",
  "เครื่องมือตัวละคร 3D": "3D character tools",
  "ท่าเต้นและท่าทาง": "Dance and poses",
  "ท่าเต้น": "Dance",
  "ท่าเต้นและแอนิเมชัน": "Dance and animations",
  "ท่าทางตัวละคร 3D": "3D character poses",
  "เลือกเสียง": "Choose voice",
  "เลือกเสียงตอบ": "Choose reply voice",
  "ใช้เสียงที่ติดตั้งในเครื่อง · เสียงบางรายการต้องใช้อินเทอร์เน็ต": "Uses voices installed on this device · some voices need internet",
  "เว็บ วิดีโอ และประชุม": "Web, video and meeting",
  "เว็บ รูป วิดีโอ และบันทึกประชุม": "Web, images, video and meeting notes",
  "เว็บ · รูป · วิดีโอ · ประชุม": "Web · images · video · meeting",
  "ปิดหน้าต่างข้างๆ": "Close side panel",
  "ค้นเว็บ": "Search web",
  "ประชุม": "Meeting",
  "ค้นเว็บ…": "Search web…",
  "คำค้นเว็บ": "Web search query",
  "ค้น": "Search",
  "ลิงก์ YouTube หรือคำค้น…": "YouTube link or search…",
  "ลิงก์หรือคำค้น YouTube": "YouTube link or search query",
  "เปิด": "Open",
  "ถอดเสียงในเครื่องด้วยโมเดลฟังเสียงที่ดาวน์โหลดแล้ว · เลือกไมค์หรือเสียงแท็บที่คุณอนุญาต · หยุดได้ทุกเมื่อ": "Transcribe locally with a downloaded speech model · choose microphone or approved tab audio · stop at any time",
  "ฟังผ่านไมค์": "Use microphone",
  "จับเสียงแท็บ": "Capture tab audio",
  "ยังไม่เริ่มฟัง": "Not listening yet",
  "ผู้พูด: ยังระบุจำนวนไม่ได้ · โมเดลนี้ไม่แยกผู้พูดอัตโนมัติ แตะเลือกรหัสผู้พูดในแต่ละช่วงเพื่อแยกบทสนทนา": "Speakers: unknown · this model does not identify speakers automatically. Label each segment to separate the conversation.",
  "เก็บคำถอดเสียงในไฟล์": "Save transcript to Files",
  "สรุปคำถามและคำตอบ": "Summarize questions and answers",
  "ยังไม่ทดสอบ": "Untested",
  "พร้อมทดสอบ": "Ready to test",
  "ทดสอบผ่าน · เร็ว": "Verified · fast",
  "ทดสอบผ่าน · ใช้งานได้": "Verified · usable",
  "ทดสอบผ่าน · ช้า": "Verified · slow",
  "ทดสอบไม่ผ่าน": "Test failed",
  "การใช้งานถูกยกเลิก": "Cancelled",
  "รุ่นนี้ต้องใช้ WebGPU ที่มี shader-f16": "This variant requires WebGPU shader-f16",
  "ค่า RAM จากเบราว์เซอร์เป็นค่าประมาณ ทดสอบได้หลังยืนยัน": "Browser RAM is an estimate. You can confirm a compatibility test.",
  "พื้นที่ว่างไม่พอสำหรับโมเดลนี้": "Not enough free space for this model",
  "หน่วยความจำที่ว่างตอนนี้ไม่พอ ลองโมเดลเล็กกว่าหรือเช็กอีกครั้ง": "Not enough memory available right now. Try a smaller model or check again.",
  "โมเดลเกินงบหน่วยความจำของ Android เครื่องนี้": "This model exceeds this Android device's memory budget",
  "เครื่องร้อนเกินระดับที่รันโมเดลได้ รอให้เย็นลงก่อน": "Android reports severe thermal pressure. Try again when the device cools.",
  "ต้องติดตั้งไฟล์โมเดลก่อน": "Install the model file first",
  "ไฟล์โมเดลไม่ตรงกับขนาดหรือ SHA-256 ที่กำหนด": "The model file did not match the pinned size or SHA-256",
  "คำถามและประวัติยาวเกินบริบทที่เครื่องรองรับ": "The prompt and history exceed this device’s context budget",
  "เอนจินกำลังทำงานอื่น": "The runtime is busy",
  "เอนจิน Native รีสตาร์ต ลองอีกครั้งหรือเลือกโมเดลเล็กลง": "The native service restarted. Try again or choose a smaller model.",
  "เอนจิน Native เปิดโมเดลนี้ไม่ได้": "The native runtime could not open this model",
  "ทดสอบโมเดลนี้จริงหรือไม่": "Run a real compatibility test with this model?",
  "โหลดโมเดลนี้หรือไม่": "Download this model?",
  "นำเข้าไฟล์ GGUF": "Import GGUF",
  "ดาวน์โหลดต่อ": "Resume download",
  "พักดาวน์โหลด": "Pause download",
  "ตรวจอีกครั้ง": "Check again",
  "CPU ในแอป Android · ทดสอบตามโมเดลและค่าที่เครื่องรองรับ": "Android native CPU · verification depends on the model and device configuration",
  "ขนาดโมเดลเกินงบ RAM ของเบราว์เซอร์ ลองรุ่นเล็กหรือเลือก GGUF ในแอป Android": "This model exceeds the browser memory budget. Choose a smaller model or Android GGUF.",
  "รุ่น CPU นี้เกินงบหน่วยความจำของเว็บ เลือกรุ่นเล็กหรือใช้ GGUF ในแอป Android": "This CPU variant exceeds the web memory budget. Choose a smaller model or Android GGUF.",
  "เบราว์เซอร์หลุดจากการ์ดจอ ลองรุ่นที่ใช้หน่วยความจำน้อยลง": "The browser lost its GPU connection. Try a smaller model.",
  "คืนหน่วยความจำแล้ว กำลังใช้โมเดลที่เล็กกว่า": "Memory released. Trying a smaller model.",
  "รันบนคอมที่จับคู่": "Run on paired PC",
  "ติดตั้งบนคอม · ไม่ต้องใช้ API key": "Install on PC · No API key",
  "คอมจะรันโมเดลเอง มือถือต้องเชื่อมกับคอมผ่าน ADTRA รีโมต": "The paired PC runs the model. The phone needs a connection through ADTRA Remote.",
  "ดูโมเดลบนคอมและติดตั้ง": "Manage models on PC",
  "จับคู่คอมเพื่อใช้โมเดล": "Pair a PC to use models",
  "โมเดล GGUF บน Android": "Android GGUF models",
  "แอป Android รันโมเดล GGUF ผ่าน CPU และตรวจ RAM กับพื้นที่ว่างจริงก่อนติดตั้ง": "Android uses a native CPU backend for GGUF and checks available RAM and storage before installing.",
  "ดาวน์โหลด APK รุ่นทดสอบ": "Download Android preview",
  "ปลดจากหน่วยความจำ": "Unload from memory",
  "โหลดอยู่ในหน่วยความจำ": "Loaded in memory",
  "ติดตั้งแล้วในเครื่อง": "Installed on device",
  "ดาวน์โหลดได้บนเครื่องนี้": "Available on this device",
  "รุ่นที่ต้องใช้เครื่องอื่นหรือเอนจินอื่น": "Models that need a different device or backend",
  "พักรุ่นนี้ไว้หลังเบราว์เซอร์ปิดระหว่างรันโมเดล": "This model was paused after the browser closed during a run.",
  "อังกฤษเท่านั้น": "English only",
  "หลายภาษา ขึ้นกับโมเดล": "Multilingual, varies by model",
  "โหมดประมวลผล": "Inference mode",
  "ในเครื่องเท่านั้น": "Local only",
  "ในเครื่องและออนไลน์ตามที่เลือก": "Local and explicitly selected online",
  "ออนไลน์เท่านั้น": "Cloud only",
  "โหมดออนไลน์ต้องเลือกโมเดลที่ใส่คีย์ในตั้งค่า": "Cloud mode requires a keyed model in Settings",
  "ใช้แชทออนไลน์ในหน้าเต็ม": "Open the full app for cloud chat",
  "ตั้งค่าคีย์": "Set up an API key",
  "เลือก GPT-OSS-120B": "Select GPT-OSS-120B",
  "ต้องใช้คีย์และอินเทอร์เน็ต": "Requires an API key and internet",
  "GPT-OSS-120B ใช้ผ่าน Groq, Cerebras หรือ OpenRouter ตามรุ่นที่บัญชีของคุณเปิดให้ใช้": "Use GPT-OSS-120B through Groq, Cerebras, or OpenRouter when your account offers it.",
  "อนุญาตให้ใช้โมเดลออนไลน์เมื่อเลือกเอง": "Allow explicitly selected online models",
  "งาน AI รอนานเกินไป ลองอีกครั้งหรือใช้โมเดลเล็กลง": "The AI task took too long. Try again or choose a smaller model.",
  "ดาวน์โหลด Android รุ่นทดสอบ": "Download Android preview",
  "รุ่นทดสอบ Native AI สำหรับเครื่องทดสอบ": "Native AI preview for test devices",
};
/* Chinese and Japanese: a pack keyed by the Thai text, loaded before anything is drawn. English is the fallback. */
let PACK = null;
if (LANG === "zh" || LANG === "ja") {
  try { PACK = await (await fetch(`${BASE}i18n/${LANG}.json?v=${APP_VERSION}`)).json(); } catch { PACK = null; }
}
export const T = (text) => (THAI ? text : (PACK && PACK[text]) || EN[text] || text);
const known = (text) => Boolean(EN[text] || (PACK && PACK[text]));
export function translatePage(root = document.body) {
  if (THAI) return;
  document.documentElement.lang = LANG;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const text = node.nodeValue.trim();
    if (text && known(text)) node.nodeValue = node.nodeValue.replace(text, T(text));
  }
  for (const el of root.querySelectorAll("[placeholder],[title],[aria-label],[alt]")) {
    for (const attr of ["placeholder", "title", "aria-label", "alt"]) {
      const value = el.getAttribute(attr);
      if (value && known(value)) el.setAttribute(attr, T(value));
    }
  }
}

/* The language the AI answers in: chosen, or the language of the question. Small models drift (Qwen3 0.6B on a
   phone answered a Thai question with "是以是以…"), so the choice is said in the system prompt AND next to the question. */
export const REPLY_LANGS = [
  ["th", "ไทย"], ["en", "English"], ["zh", "中文"], ["ja", "日本語"], ["ko", "한국어"], ["vi", "Tiếng Việt"], ["id", "Bahasa Indonesia"],
  ["ms", "Bahasa Melayu"], ["lo", "ລາວ"], ["km", "ខ្មែរ"], ["my", "မြန်မာ"], ["fil", "Filipino"], ["hi", "हिन्दी"], ["ar", "العربية"],
  ["ru", "Русский"], ["fr", "Français"], ["de", "Deutsch"], ["es", "Español"], ["pt", "Português"], ["it", "Italiano"],
];
const LANG_NAME = { th: "Thai", en: "English", zh: "Simplified Chinese", ja: "Japanese", ko: "Korean", vi: "Vietnamese", id: "Indonesian", ms: "Malay", lo: "Lao", km: "Khmer", my: "Burmese", fil: "Filipino", hi: "Hindi", ar: "Arabic", ru: "Russian", fr: "French", de: "German", es: "Spanish", pt: "Portuguese", it: "Italian" };
const LANG_HINT = { th: "(ตอบเป็นภาษาไทยเท่านั้น)", en: "(Answer in English only.)", zh: "（只用简体中文回答）", ja: "（日本語だけで答えてください）", ko: "(한국어로만 답하세요)", vi: "(Chỉ trả lời bằng tiếng Việt.)", id: "(Jawab hanya dalam bahasa Indonesia.)", ms: "(Jawab dalam bahasa Melayu sahaja.)" };
export const WHISPER_LANG = { th: "thai", en: "english", zh: "chinese", ja: "japanese", ko: "korean", vi: "vietnamese", id: "indonesian", ms: "malay", lo: "lao", km: "khmer", my: "myanmar", fil: "tagalog", hi: "hindi", ar: "arabic", ru: "russian", fr: "french", de: "german", es: "spanish", pt: "portuguese", it: "italian" };
export function detectLang(text) {
  const s = String(text || "");
  if (/[\u0E00-\u0E7F]/.test(s)) return "th";
  if (/[\u3040-\u30FF]/.test(s)) return "ja";
  if (/[\uAC00-\uD7AF]/.test(s)) return "ko";
  if (/[\u4E00-\u9FFF]/.test(s)) return "zh";
  if (/[\u0E80-\u0EFF]/.test(s)) return "lo";
  if (/[\u1780-\u17FF]/.test(s)) return "km";
  if (/[\u1000-\u109F]/.test(s)) return "my";
  if (/[\u0600-\u06FF]/.test(s)) return "ar";
  if (/[\u0400-\u04FF]/.test(s)) return "ru";
  if (/[\u0900-\u097F]/.test(s)) return "hi";
  // A small offline hint for Latin-script languages. Keep English as the
  // fallback when there is too little evidence, rather than guessing a locale.
  if (/[ăâđêôơưĂÂĐÊÔƠƯ]/.test(s)) return "vi";
  if (/[¿¡ñÑ]/.test(s)) return "es";
  if (/[ãõÃÕ]/.test(s)) return "pt";
  if (/[ßäöüÄÖÜ]/.test(s)) return "de";
  const words = (s.toLowerCase().match(/[a-zà-ÿ]+/g) || []);
  if (words.length >= 2) {
    const markers = {
      fr: ["bonjour", "merci", "je", "suis", "veux", "être", "avec", "pour", "vous", "nous", "est", "une", "les", "des", "dans", "comment", "pourquoi", "quand"],
      es: ["hola", "gracias", "para", "como", "cómo", "que", "qué", "una", "los", "las", "del", "donde", "dónde", "porque"],
      pt: ["olá", "obrigado", "obrigada", "para", "como", "você", "vocês", "uma", "com", "não", "onde", "porque"],
      de: ["hallo", "danke", "bitte", "und", "ich", "nicht", "eine", "einen", "was", "wie", "warum", "kann", "sind"],
      it: ["ciao", "grazie", "per", "come", "sono", "una", "dove", "perché", "questo", "questa", "con", "che"],
      id: ["halo", "terima", "kasih", "saya", "kamu", "anda", "apa", "bagaimana", "mengapa", "dengan", "untuk", "tidak"],
      ms: ["hai", "terima", "kasih", "saya", "awak", "anda", "apa", "bagaimana", "mengapa", "dengan", "untuk", "tidak"],
      vi: ["xin", "chào", "cảm", "ơn", "bạn", "tôi", "là", "của", "và", "không", "như", "thế", "nào"],
    };
    const score = Object.entries(markers).map(([code, list]) => ({ code, hits: words.filter((word) => list.includes(word)).length })).sort((a, b) => b.hits - a.hits);
    if (score[0].hits >= 2 && score[0].hits > (score[1]?.hits || 0)) return score[0].code;
  }
  return s.trim() ? "en" : LANG;
}
/** The answer's language for this question: the person's choice, else the question's own language. */
export function replyLang(question) {
  const chosen = prefs().replyLang;
  return REPLY_LANGS.some(([code]) => code === chosen) ? chosen : detectLang(question);
}
export const langHint = (code) => LANG_HINT[code] || `(Answer only in ${LANG_NAME[code] || "English"}.)`;
export const langName = (code) => LANG_NAME[code] || "English";

export const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const $ = (selector, root = document) => root.querySelector(selector);
export const mb = (value) => (value >= 1024 ? `${(value / 1024).toFixed(1)} GB` : value >= 1 || value <= 0 ? `${Math.round(value)} MB` : `${Math.max(1, Math.round(value * 1024))} KB`);

/* ------------------------------------------------------------------ settings (this phone only) */
const PREFS_KEY = "adtra.phone.prefs.v1";
const DEFAULT_PREFS = { aiName: "ADTRA", userName: "", human: true, chatModel: "", earModel: "", seeModel: "", aiVoice: "", kokoroVoice: "af_heart", replyLang: "", rate: 1, voice: "", scale: 1, keepTalking: false, avatar: "pixiv", think: false, depth: "normal", useShelf: true, imgCount: 1, guard: true, precision: "auto" };
export function runtimeMode() {
  const mode = prefs().runtimeMode;
  return ["LOCAL_ONLY", "HYBRID_WITH_CONSENT", "CLOUD_ONLY"].includes(mode) ? mode
    : "LOCAL_ONLY";
}
export function prefs() {
  try { return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") }; } catch { return { ...DEFAULT_PREFS }; }
}
export function savePrefs(patch) {
  const next = { ...prefs(), ...patch };
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)); } catch { /* private mode */ }
  return next;
}

/* ------------------------------------------------------------------ IndexedDB: chats, pictures, clips, the avatar file */
let dbPromise = null;
function db() {
  dbPromise ||= new Promise((resolve, reject) => {
    const req = indexedDB.open("adtra-phone", 1);
    req.onupgradeneeded = () => {
      for (const name of ["threads", "media", "kv"]) if (!req.result.objectStoreNames.contains(name)) req.result.createObjectStore(name, { keyPath: "id" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}
async function tx(store, mode, run) {
  const handle = await db();
  return new Promise((resolve, reject) => {
    const t = handle.transaction(store, mode);
    const req = run(t.objectStore(store));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
export const store = {
  put: (name, value) => tx(name, "readwrite", (s) => s.put(value)),
  get: (name, id) => tx(name, "readonly", (s) => s.get(id)),
  all: (name) => tx(name, "readonly", (s) => s.getAll()),
  del: (name, id) => tx(name, "readwrite", (s) => s.delete(id)),
  clear: (name) => tx(name, "readwrite", (s) => s.clear()),
};

/* ------------------------------------------------------------------ the models */
/* Sizes are the real file sizes on Hugging Face for each precision (checked 2026-11-16 and 2026-11-17). */
const JANUS16 = { prepare_inputs_embeds: "q8", language_model: "q4f16", lm_head: "q4f16", gen_head: "fp16", gen_img_embeds: "fp16", image_decode: "fp32" };
const JANUS32 = { prepare_inputs_embeds: "q8", language_model: "q4", lm_head: "q4", gen_head: "fp32", gen_img_embeds: "fp32", image_decode: "fp32" };
const EAR_GPU = { encoder_model: "fp32", decoder_model_merged: "q4" };
const Q8 = "q8";
const vlm = (embed, vision, decoder) => ({ embed_tokens: embed, vision_encoder: vision, decoder_model_merged: decoder });
const florence = (embed, vision, enc, dec) => ({ embed_tokens: embed, vision_encoder: vision, encoder_model: enc, decoder_model_merged: dec });
export const CATALOG = [
  // ---------------------------------------------------------------- chat
  { id: "smollm2-135m", kind: "chat", autoEligible: false, languageCodes: ["en"], name: "SmolLM2 135M", repo: "onnx-community/SmolLM2-135M-Instruct-ONNX", params: 0.135, langs: "อังกฤษ", note: "เล็กและเร็วมาก สำหรับคุยสั้นๆ ภาษาอังกฤษ", license: "Apache-2.0", v: { gpu16: { dtype: "q4f16", mb: 117 }, gpu: { dtype: "q4", mb: 181 }, cpu: { dtype: "q8", mb: 136 } } },
  { id: "smollm2-360m", kind: "chat", autoEligible: false, languageCodes: ["en"], name: "SmolLM2 360M", repo: "onnx-community/SmolLM2-360M-Instruct-ONNX", params: 0.36, langs: "อังกฤษ", note: "คุยสั้นๆ ภาษาอังกฤษและใช้หน่วยความจำน้อย", license: "Apache-2.0", v: { gpu16: { dtype: "q4f16", mb: 272 }, gpu: { dtype: "q4", mb: 386 }, cpu: { dtype: "q8", mb: 363 } } },
  { id: "qwen2.5-0.5b", kind: "chat", name: "Qwen2.5 0.5B", repo: "onnx-community/Qwen2.5-0.5B-Instruct", params: 0.5, langs: "ไทย อังกฤษ +27 ภาษา", note: "เร็วสุดในกลุ่มที่คุยไทยได้", license: "Apache-2.0", v: { gpu16: { dtype: "q4f16", mb: 483 }, gpu: { dtype: "q4", mb: 786 }, cpu: { dtype: "q8", mb: 512 } } },
  { id: "qwen2.5-coder-0.5b", kind: "chat", specialty: "code", languageCodes: ["en"], name: "Qwen2.5 Coder 0.5B", repo: "onnx-community/Qwen2.5-Coder-0.5B-Instruct", params: 0.5, langs: "อังกฤษ · เน้นเขียนโค้ด", note: "โค้ดเร็วมาก ใช้กับคำสั่งภาษาอังกฤษ", license: "Apache-2.0", v: { gpu16: { dtype: "q4f16", mb: 555 }, gpu: { dtype: "q4", mb: 862 }, cpu: { dtype: "q8", mb: 639 } } },
  { id: "qwen3-0.6b", kind: "chat", name: "Qwen3 0.6B", repo: "onnx-community/Qwen3-0.6B-ONNX", params: 0.6, langs: "ไทย อังกฤษ +100 ภาษา", note: "เล็ก เร็ว คุยไทยได้", license: "Apache-2.0", v: { gpu16: { dtype: "q4f16", mb: 570 }, gpu: { dtype: "q4", mb: 919 }, cpu: { dtype: "q8", mb: 618 } } },
  { id: "qwen3-0.6b-instruct", kind: "chat", name: "Qwen3 0.6B Instruct", repo: "onnx-community/Qwen3-0.6B-Instruct-ONNX", params: 0.6, langs: "ไทย อังกฤษ และหลายภาษา", note: "รุ่นสั่งงานโดยตรง ขนาดเล็ก; AUTO เลือกเมื่อวัดแล้วเร็วกว่า", license: "Apache-2.0", v: { gpu16: { dtype: "q4f16", mb: 648 }, gpu: { dtype: "q4", mb: 997 }, cpu: { dtype: "q8", mb: 754 } } },
  { id: "llama3.2-1b", kind: "chat", name: "Llama 3.2 1B", repo: "onnx-community/Llama-3.2-1B-Instruct-ONNX", params: 1.24, langs: "ไทย อังกฤษ +6 ภาษา", note: "รองรับภาษาไทยอย่างเป็นทางการ", license: "Llama 3.2 Community License", v: { gpu16: { dtype: "q4f16", mb: 1090 }, gpu: { dtype: "q4", mb: 1693 }, cpu: { dtype: "q8", mb: 1237 } } },
  { id: "qwen2.5-1.5b", kind: "chat", name: "Qwen2.5 1.5B", repo: "onnx-community/Qwen2.5-1.5B-Instruct", params: 1.5, langs: "ไทย อังกฤษ +27 ภาษา", note: "ตอบละเอียดขึ้น", license: "Apache-2.0", v: { gpu16: { dtype: "q4f16", mb: 1222 }, gpu: { dtype: "q4", mb: 1788 }, cpu: { dtype: "q8", mb: 1579 } } },
  { id: "qwen2.5-coder-1.5b", kind: "chat", specialty: "code", languageCodes: ["en"], name: "Qwen2.5 Coder 1.5B", repo: "onnx-community/Qwen2.5-Coder-1.5B-Instruct", params: 1.5, langs: "อังกฤษ · เน้นเขียนโค้ด", note: "เขียนและแก้โค้ดได้ละเอียดขึ้น เฉพาะเครื่องที่มีหน่วยความจำพอ", license: "Apache-2.0", v: { gpu16: { dtype: "q4f16", mb: 1340 }, gpu: { dtype: "q4", mb: 1920 }, cpu: { dtype: "q8", mb: 1800 } } },
  { id: "qwen3-1.7b", kind: "chat", name: "Qwen3 1.7B", repo: "onnx-community/Qwen3-1.7B-ONNX", params: 1.7, langs: "ไทย อังกฤษ +100 ภาษา", note: "เก่งสุดที่มือถือรุ่นใหม่รันได้", license: "Apache-2.0", v: { gpu16: { dtype: "q4f16", mb: 1426 }, gpu: { dtype: "q4", mb: 2147 }, cpu: { dtype: "q8", mb: 1742 } } },
  { id: "llama3.2-3b", kind: "chat", name: "Llama 3.2 3B", repo: "onnx-community/Llama-3.2-3B-Instruct-ONNX", params: 3.2, langs: "ไทย อังกฤษ +6 ภาษา", note: "ฉลาดขึ้นมาก เฉพาะมือถือ/แท็บเล็ตที่การ์ดจอแรง", license: "Llama 3.2 Community License", v: { gpu16: { dtype: "q4f16", mb: 2407 } } },
  { id: "phi3.5-mini", kind: "chat", name: "Phi-3.5 mini", repo: "onnx-community/Phi-3.5-mini-instruct-onnx-web", params: 3.8, langs: "อังกฤษดี ไทยพอใช้", note: "ใหญ่สุด เฉพาะมือถือที่มีการ์ดจอแรง", license: "MIT", v: { gpu16: { dtype: "q4f16", mb: 2317 } } },
  { id: "qwen3-4b", kind: "chat", name: "Qwen3 4B", repo: "onnx-community/Qwen3-4B-ONNX", params: 4.0, langs: "ไทย อังกฤษ +100 ภาษา", note: "ฉลาดที่สุดและช้าที่สุดในรายการ เฉพาะเครื่องแรงมาก", license: "Apache-2.0", v: { gpu16: { dtype: "q4f16", mb: 2833 } } },
  // ---------------------------------------------------------------- understanding pictures
  { id: "florence-2-base", kind: "see", arch: "florence", name: "Florence-2 base", repo: "onnx-community/Florence-2-base-ft", params: 0.23, langs: "อธิบายเป็นภาษาอังกฤษ (แชทแปลให้)", note: "อธิบายรูปละเอียด และอ่านข้อความในรูป (OCR)", license: "MIT", v: { gpu16: { dtype: florence("fp16", "fp16", "q4", "q4"), mb: 357 }, gpu: { dtype: florence("q4", "q4", "q4", "q4"), mb: 333 }, cpu: { dtype: florence(Q8, Q8, Q8, Q8), mb: 275 } } },
  { id: "smolvlm-256m", kind: "see", arch: "smolvlm", name: "SmolVLM 256M", repo: "HuggingFaceTB/SmolVLM-256M-Instruct", params: 0.26, langs: "อังกฤษ", note: "ถามเกี่ยวกับรูปได้ เล็กที่สุด", license: "Apache-2.0", v: { gpu16: { dtype: vlm("fp16", "q4f16", "q4f16"), mb: 189 }, gpu: { dtype: vlm("q4", "q4", "q4"), mb: 265 }, cpu: { dtype: vlm(Q8, Q8, Q8), mb: 259 } } },
  { id: "smolvlm-500m", kind: "see", arch: "smolvlm", name: "SmolVLM 500M", repo: "HuggingFaceTB/SmolVLM-500M-Instruct", params: 0.51, langs: "อังกฤษ", note: "ถามเกี่ยวกับรูปได้ ฉลาดขึ้น", license: "Apache-2.0", v: { gpu16: { dtype: vlm("fp16", "q4f16", "q4f16"), mb: 358 }, gpu: { dtype: vlm("q4", "q4", "q4"), mb: 485 }, cpu: { dtype: vlm(Q8, Q8, Q8), mb: 511 } } },
  // ---------------------------------------------------------------- hearing (speech to text)
  { id: "whisper-tiny", kind: "ear", name: "Whisper tiny", repo: "onnx-community/whisper-tiny", params: 0.04, langs: "99 ภาษา (ไทยพอใช้)", note: "ฟังเร็วที่สุด", license: "Apache-2.0", v: { gpu: { dtype: EAR_GPU, mb: 120 }, cpu: { dtype: "q8", mb: 41 } } },
  { id: "whisper-base", kind: "ear", name: "Whisper base", repo: "onnx-community/whisper-base", params: 0.07, langs: "99 ภาษา", note: "สมดุล แนะนำ", license: "Apache-2.0", v: { gpu: { dtype: EAR_GPU, mb: 206 }, cpu: { dtype: "q8", mb: 77 } } },
  { id: "whisper-small", kind: "ear", name: "Whisper small", repo: "onnx-community/whisper-small", params: 0.24, langs: "99 ภาษา (ไทยดีขึ้นมาก)", note: "ฟังภาษาไทยแม่นที่สุดในรุ่นเล็ก", license: "Apache-2.0", v: { gpu: { dtype: EAR_GPU, mb: 586 }, cpu: { dtype: "q8", mb: 249 } } },
  { id: "whisper-turbo", kind: "ear", name: "Whisper large-v3 turbo", repo: "onnx-community/whisper-large-v3-turbo", params: 0.81, langs: "99 ภาษา (ไทยดีมาก)", note: "ฟังแม่นที่สุด เครื่องแรงเท่านั้น", license: "MIT", v: { gpu: { dtype: { encoder_model: "q4", decoder_model_merged: "q4" }, mb: 759 }, cpu: { dtype: "q8", mb: 1085 } } },
  // ---------------------------------------------------------------- a voice
  { id: "kokoro-82m", kind: "voice", name: "Kokoro 82M", repo: "onnx-community/Kokoro-82M-v1.0-ONNX", params: 0.082, langs: "อังกฤษ (สำเนียงอเมริกัน/อังกฤษ)", note: "เสียงพูด AI ภาษาอังกฤษที่เป็นธรรมชาติ", license: "Apache-2.0", v: { gpu: { dtype: "fp32", mb: 326 }, cpu: { dtype: "q8", mb: 92 } } },
  // ---------------------------------------------------------------- translation
  { id: "m2m100-418m", kind: "translate", arch: "m2m100", name: "M2M100 418M", repo: "Xenova/m2m100_418M", params: 0.42, langs: "100 ภาษา รวมไทย ↔ อังกฤษ", note: "แปลได้ทั้งสองทาง 100 ภาษา", license: "MIT", v: { gpu16: { dtype: "q4f16", mb: 729 }, cpu: { dtype: "q8", mb: 632 } } },
  // ---------------------------------------------------------------- picture tools
  { id: "modnet", kind: "tool", task: "background-removal", tool: "cutout", name: "MODNet", repo: "Xenova/modnet", params: 0.007, langs: "—", note: "ลบพื้นหลังรูปคน เร็วมาก", license: "Apache-2.0", v: { gpu16: { dtype: "fp16", mb: 13 }, gpu: { dtype: "fp32", mb: 26 }, cpu: { dtype: "q8", mb: 7 } } },
  { id: "isnet", kind: "tool", task: "background-removal", tool: "cutout", name: "IS-Net", repo: "onnx-community/ISNet-ONNX", params: 0.044, langs: "—", note: "ลบพื้นหลังได้ทุกอย่าง ขอบคมกว่า", license: "Apache-2.0", v: { gpu16: { dtype: "fp16", mb: 88 }, gpu: { dtype: "fp32", mb: 176 }, cpu: { dtype: "q8", mb: 44 } } },
  { id: "depth-anything-v2", kind: "tool", task: "depth-estimation", tool: "depth", name: "Depth Anything V2 small", repo: "onnx-community/depth-anything-v2-small", params: 0.025, langs: "—", note: "ภาพความลึก (ใกล้-ไกล) จากรูปเดียว", license: "Apache-2.0", v: { gpu16: { dtype: "fp16", mb: 50 }, gpu: { dtype: "fp32", mb: 99 }, cpu: { dtype: "q8", mb: 27 } } },
  { id: "yolos-tiny", kind: "tool", task: "object-detection", tool: "detect", name: "YOLOS tiny", repo: "Xenova/yolos-tiny", params: 0.006, langs: "ชื่อวัตถุภาษาอังกฤษ", note: "หาและตีกรอบวัตถุในรูป", license: "Apache-2.0", v: { gpu16: { dtype: "fp16", mb: 13 }, gpu: { dtype: "fp32", mb: 26 }, cpu: { dtype: "q8", mb: 10 } } },
  // ---------------------------------------------------------------- making pictures
  { id: "janus-pro-1b", kind: "image", name: "Janus-Pro 1B", repo: "onnx-community/Janus-Pro-1B-ONNX", params: 1.0, langs: "คำสั่งภาษาอังกฤษได้ผลดีที่สุด", note: "สร้างรูป 384×384 ในเครื่อง", license: "MIT · DeepSeek Model License", v: { gpu16: { dtype: JANUS16, mb: 1594 }, gpu: { dtype: JANUS32, mb: 1773 } } },
  // ---------------------------------------------------------------- video (PC only)
  { id: "ltx-video", kind: "video", name: "LTX-Video 2B", pcOnly: true, langs: "อังกฤษ", note: "วิดีโอ AI — ต้องใช้การ์ดจอ 8 GB ขึ้นไป", license: "LTXV Open Weights License" },
  { id: "wan2.1-1.3b", kind: "video", name: "Wan 2.1 T2V 1.3B", pcOnly: true, langs: "อังกฤษ จีน", note: "วิดีโอ AI — ต้องใช้การ์ดจอ 8 GB ขึ้นไป", license: "Apache-2.0" },
];
export const KINDS = ["chat", "see", "ear", "voice", "translate", "tool", "image", "video"];
export const byId = (id) => CATALOG.find((m) => m.id === id);

const nativeRows = new Map();
export let androidProfile = null;
export async function onlineNow() {
  if (!BUNDLED_ANDROID || !window.adtraNative) return navigator.onLine;
  return window.adtraNative.request("isOnline").catch(() => navigator.onLine);
}
let profileRequest = null;
export function refreshNativeProfile() {
  if (!window.adtraNative) return Promise.resolve(null);
  profileRequest ||= readNativeProfile().finally(() => { profileRequest = null; });
  return profileRequest;
}
async function readNativeProfile() {
  try {
    await window.adtraNative.ready;
    androidProfile = await window.adtraNative.request("profile");
    for (const entry of androidProfile.models || []) {
      const known = nativeRows.get(entry.id);
      nativeRows.set(entry.id, entry);
      // A model row already in the list keeps its object; only the phone's facts are refreshed.
      if (known) { const shown = byId(entry.id); if (shown) Object.assign(shown, { streamed: entry.streamed, downloading: entry.downloading }); }
      if (byId(entry.id)) continue;
      CATALOG.push({
        ...entry, kind: "chat", native: true, params: entry.params / 1e9,
        name: entry.name + " · " + entry.quant, languageCodes: entry.languages,
        langs: entry.languages?.length === 1 ? "อังกฤษเท่านั้น" : entry.langNote || "หลายภาษา ขึ้นกับโมเดล",
        note: entry.note || "CPU ในแอป Android · ทดสอบตามโมเดลและค่าที่เครื่องรองรับ",
      });
    }
    return androidProfile;
  } catch {
    return null;
  }
}

export const nativeRow = (id) => nativeRows.get(id);

/* 4.52 — tokens per second on this phone before it is measured: the chip's memory speed divided by the bytes one token
   reads (the whole file for a dense model, the active part for a mixture of experts). A model larger than the free
   memory is streamed from storage and is limited by the storage speed instead. Measured speeds always win. */
const SOC_BANDWIDTH = [
  [/mt6789|helio\s*g99|mt8781/i, 9.5], [/mt6785|helio\s*g9[05]/i, 8], [/mt6768|mt6769|helio\s*g[78]\d/i, 6], [/mt6833|dimensity\s*7[02]0/i, 8.5],
  [/mt6877|dimensity\s*9[02]0|dimensity\s*10[58]0|mt6886|mt6855/i, 12], [/mt6893|mt689[15]|dimensity\s*1[12]00/i, 14],
  [/mt698\d|dimensity\s*9\d00/i, 26], [/sm8[5-9]\d0|snapdragon\s*8\s*(?:gen|elite)/i, 30], [/sm8[34]\d0|sm8250|sm8350/i, 20],
  [/sm7\d\d\d|snapdragon\s*7/i, 12], [/sm6\d\d\d|snapdragon\s*6/i, 8], [/sm4\d\d\d/i, 5], [/exynos\s*2[0-4]\d\d|s5e99/i, 22],
  [/exynos|s5e8/i, 10], [/tensor|gs\d0\d|zuma/i, 20], [/kirin\s*9/i, 18], [/unisoc|ums|sc98/i, 5],
];
export function phoneChip() {
  const p = androidProfile || {};
  return [p.soc, p.hardware, p.board].filter(Boolean).join(" ").trim();
}
export function memoryBandwidthGBs() {
  const chip = phoneChip();
  for (const [re, gbs] of SOC_BANDWIDTH) if (re.test(chip)) return gbs;
  const ram = (androidProfile?.totalBytes || 0) / 2 ** 30 || savedDevice()?.ram || 4;
  return ram >= 11 ? 18 : ram >= 7 ? 10 : ram >= 5 ? 8 : 6;
}
export function nativeTps(model) {
  const row = nativeRows.get(model.id) || model;
  const bytes = row.bytes || model.bytes || 0;
  if (!bytes) return 0;
  const active = (row.activeParams && row.params) ? bytes * (row.activeParams / row.params) : bytes;
  if (row.streamed) {
    // Pages that stay in memory are read again for free; the rest comes from storage at about 0.8 GB/s.
    const cache = Math.max(0, (androidProfile?.availableBytes || 2 ** 31) - 2 ** 30);
    const miss = Math.max(0.15, 1 - cache / bytes);
    return Math.max(0.05, Math.round((0.8e9 / (active * miss)) * 100) / 100);
  }
  // Measured on the same llama.cpp (2026-11-18, PC CPU, 4 threads): Qwen3.5's linear attention and Gemma's large
  // vocabularies cost extra work per token beyond reading the weights.
  const arch = { qwen35: 0.65, gemma3: 0.7, gemma3n: 0.6, phi3: 0.9, "gpt-oss": 0.8 }[row.arch || model.arch] || 1;
  return Math.max(0.1, Math.round((memoryBandwidthGBs() * 1e9 * 0.85 * arch / active) * 10) / 10);
}

export function nativeInstallState(id, installed) {
  const row = nativeRows.get(id);
  if (!row) return;
  row.installed = installed;
  row.partialBytes = 0;
  if (!installed) markModel(id, null);
}

const HAVE_KEY = "adtra.phone.models.v1";
export function haveModels() {
  let rows;
  try { rows = JSON.parse(localStorage.getItem(HAVE_KEY) || "{}") || {}; } catch { rows = {}; }
  for (const id of Object.keys(rows)) if (id.startsWith("native:") && !nativeRows.get(id)?.installed) delete rows[id];
  for (const [id, item] of nativeRows) {
    if (item.installed) rows[id] = { ...rows[id], tier: "native", mb: item.bytes / 1048576 };
  }
  return rows;
}
export function markModel(id, patch) {
  const all = haveModels();
  if (patch === null) delete all[id];
  else all[id] = { ...(all[id] || {}), ...patch };
  try { localStorage.setItem(HAVE_KEY, JSON.stringify(all)); } catch { /* private mode */ }
  return all;
}

/* ------------------------------------------------------------------ measuring this phone */
const DEV_KEY = "adtra.phone.device.v1";
export function savedDevice() {
  try { return JSON.parse(localStorage.getItem(DEV_KEY) || "null"); } catch { return null; }
}
export async function probeGpu() {
  let timer;
  try {
    if (!navigator.gpu) return { ok: false, why: "no-webgpu" };
    const adapter = await Promise.race([
      navigator.gpu.requestAdapter({ powerPreference: "high-performance" }),
      new Promise((resolve) => { timer = setTimeout(() => resolve(null), 2500); }),
    ]);
    if (!adapter) return { ok: false, why: "no-adapter" };
    const info = adapter.info || {};
    return { ok: true, f16: adapter.features.has("shader-f16"), vendor: info.vendor || "", arch: info.architecture || "", maxBufferMb: Math.round(adapter.limits.maxBufferSize / 1048576), adapter };
  } catch (error) {
    return { ok: false, why: String(error?.message || error) };
  } finally { clearTimeout(timer); }
}
const MATMUL = `
@group(0) @binding(0) var<storage, read> A: array<f32>;
@group(0) @binding(1) var<storage, read> B: array<f32>;
@group(0) @binding(2) var<storage, read_write> C: array<f32>;
const N: u32 = 512u;
var<workgroup> As: array<f32, 256>;
var<workgroup> Bs: array<f32, 256>;
@compute @workgroup_size(16, 16)
fn main(@builtin(global_invocation_id) g: vec3<u32>, @builtin(local_invocation_id) l: vec3<u32>) {
  var acc = 0.0;
  for (var t = 0u; t < N / 16u; t = t + 1u) {
    As[l.y * 16u + l.x] = A[g.y * N + t * 16u + l.x];
    Bs[l.y * 16u + l.x] = B[(t * 16u + l.y) * N + g.x];
    workgroupBarrier();
    for (var k = 0u; k < 16u; k = k + 1u) { acc = acc + As[l.y * 16u + k] * Bs[k * 16u + l.x]; }
    workgroupBarrier();
  }
  C[g.y * N + g.x] = acc;
}`;
async function gpuGflops(adapter) {
  const device = await adapter.requestDevice();
  try {
    const n = 512;
    const bytes = n * n * 4;
    const data = new Float32Array(n * n).map(() => Math.random());
    const mk = (usage) => device.createBuffer({ size: bytes, usage });
    const a = mk(GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    const b = mk(GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    const c = mk(GPUBufferUsage.STORAGE);
    device.queue.writeBuffer(a, 0, data);
    device.queue.writeBuffer(b, 0, data);
    const pipeline = device.createComputePipeline({ layout: "auto", compute: { module: device.createShaderModule({ code: MATMUL }), entryPoint: "main" } });
    const group = device.createBindGroup({ layout: pipeline.getBindGroupLayout(0), entries: [a, b, c].map((buffer, binding) => ({ binding, resource: { buffer } })) });
    const run = async (times) => {
      const enc = device.createCommandEncoder();
      for (let i = 0; i < times; i += 1) {
        const pass = enc.beginComputePass();
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.dispatchWorkgroups(n / 16, n / 16);
        pass.end();
      }
      device.queue.submit([enc.finish()]);
      await device.queue.onSubmittedWorkDone();
    };
    await run(2);
    let times = 4;
    let ms = 0;
    for (let round = 0; round < 6; round += 1) {
      const started = performance.now();
      await run(times);
      ms = performance.now() - started;
      if (ms > 250) break;
      times *= 2;
    }
    return Math.round(((2 * n * n * n * times) / (ms / 1000) / 1e9) * 10) / 10;
  } finally {
    device.destroy();
  }
}
export async function measureDevice(ai) {
  const gpu = await probeGpu();
  if (gpu.ok) {
    try { gpu.gflops = await gpuGflops(gpu.adapter); } catch (error) { gpu.gflops = 0; gpu.benchError = String(error?.message || error); }
  }
  delete gpu.adapter;
  let cpu = { gflops: 0, cores: navigator.hardwareConcurrency || 0 };
  try { cpu = await ai.request({ type: "cpu" }); } catch { /* the worker could not start */ }
  let quota = 0;
  let usage = 0;
  try { ({ quota = 0, usage = 0 } = await navigator.storage.estimate()); } catch { /* not available */ }
  let model = "";
  try { model = (await navigator.userAgentData?.getHighEntropyValues?.(["model"]))?.model || ""; } catch { /* not available */ }
  const device = {
    at: Date.now(),
    model,
    ram: navigator.deviceMemory || 0,
    gpu,
    cpu: { gflops: cpu.gflops || 0, cores: cpu.cores || navigator.hardwareConcurrency || 0 },
    storage: { quotaMb: Math.round(quota / 1048576), usedMb: Math.round(usage / 1048576), freeMb: Math.round((quota - usage) / 1048576) },
  };
  try { localStorage.setItem(DEV_KEY, JSON.stringify(device)); } catch { /* private mode */ }
  return device;
}

export function variantFor(model, device) {
  if (model?.native) return { device: "native", tier: "native", dtype: model.quant, mb: model.bytes / 1048576 };
  if (!model?.v) return null;
  const gpu = device?.gpu?.ok;
  // 4.44.7: a precision that gave garbage on this phone (fp16 on some phone graphics chips) is skipped from then on.
  const precision = prefs().precision || "auto";
  const avoid = [...avoidedTiers(model.id), ...(precision === "safe" ? ["gpu16"] : precision === "cpu" ? ["gpu16", "gpu"] : [])];
  if (precision === "cpu" && !model.v.cpu) return null;
  if (gpu && device.gpu.f16 && model.v.gpu16 && !avoid.includes("gpu16")) return { ...model.v.gpu16, device: "webgpu", tier: "gpu16" };
  if (gpu && model.v.gpu && !avoid.includes("gpu")) return { ...model.v.gpu, device: "webgpu", tier: "gpu" };
  if (gpu && !device.gpu.f16 && model.v.gpu16 && !model.v.gpu && !model.v.cpu) return null;
  if (model.v.cpu && !avoid.includes("cpu")) return { ...model.v.cpu, device: "wasm", tier: "cpu" };
  return null;
}

const ALLOCATION_KEY = "adtra.phone.web-allocation.v1";
const INTERRUPTED_KEY = "adtra.phone.web-interrupted.v1";
const browserRam = (device) => androidProfile?.totalBytes ? androidProfile.totalBytes / 1073741824 : device?.ram || navigator.deviceMemory || 0;
const mobileBrowser = () => BUNDLED_ANDROID || /Android|iPhone|iPad/i.test(navigator.userAgent);
const browserReason = (model, v, device) => browserMemoryReason(model, v, browserRam(device), mobileBrowser());
function interruptedTiers() {
  try { return JSON.parse(sessionStorage.getItem(INTERRUPTED_KEY) || "{}"); } catch { return {}; }
}
function avoidedTiers(id) {
  return [...(haveModels()[id]?.avoid || []), ...(interruptedTiers()[id] || [])];
}

function rememberInterruptedLoad() {
  try {
    const row = JSON.parse(sessionStorage.getItem(ALLOCATION_KEY) || "null");
    sessionStorage.removeItem(ALLOCATION_KEY);
    if (!row || Date.now() - row.at > 10 * 60_000 || !byId(row.id)?.v?.[row.tier]) return;
    const entries = interruptedTiers();
    entries[row.id] = [...new Set([...(entries[row.id] || []), row.tier])];
    sessionStorage.setItem(INTERRUPTED_KEY, JSON.stringify(entries));
  } catch { /* storage unavailable */ }
}

/* Estimates inform downloads. Only capability and current safety limits block a test. */
function estimateFit(model, device) {
  const have = haveModels()[model.id];
  if (model.native) {
    const row = nativeRows.get(model.id);
    const reason = androidProfile?.available ? row?.reason || "" : "BACKEND_UNSUPPORTED";
    const tps = reason ? 0 : have?.tps || have?.lastTps || nativeTps(model);
    const level = reason ? "no" : tps >= 9 ? "great" : tps >= 4 ? "ok" : "slow";
    const streamed = Boolean(row?.streamed);
    const why = reason ? nativeReason(reason) : streamed
      ? `${T("ไฟล์ใหญ่กว่าหน่วยความจำ — รันแบบอ่านจากที่เก็บข้อมูล (ช้ามาก)")} ~${tps} ${T("คำ/วินาที")}` : "";
    return { level, reason, v: variantFor(model, device), why, tps, measured: Boolean(have?.tps || have?.lastTps), streamed,
      partialBytes: row?.partialBytes || 0, requiredBytes: row?.requiredBytes || 0, downloading: Boolean(row?.downloading),
      downloadReason: row?.downloadReason || (reason === "NO_STORAGE" ? reason : "") };
  }
  if (model.pcOnly) return { level: "no", reason: "PC_ONLY", why: T("โมเดลวิดีโอ AI ต้องใช้การ์ดจอ 8 GB ขึ้นไป ยังไม่มีมือถือรุ่นไหนรันในเบราว์เซอร์ได้ — สั่งคอมทำผ่าน ADTRA รีโมต") };
  // An unmeasured phone may only be offered a small CPU model. A large download must wait for a RAM/GPU check.
  if (!device) {
    if (have?.tier && model.v?.[have.tier] && !avoidedTiers(model.id).includes(have.tier)) {
      const v = { ...model.v[have.tier], device: have.tier === "cpu" ? "wasm" : "webgpu", tier: have.tier };
      const reason = browserReason(model, v, device);
      return { level: reason ? "no" : "unknown", reason, v, why: reason ? nativeReason(reason) : T("ยังไม่ได้วัดเครื่อง") };
    }
    const small = model.v?.cpu?.mb <= 700 && model.kind !== "image";
    return small ? estimateFit(model, { quick: true })
      : { level: "no", reason: "DEVICE_UNMEASURED", why: T("วัดเครื่องก่อนดาวน์โหลดโมเดลขนาดใหญ่") };
  }
  const v = variantFor(model, device);
  if (!v) {
    if (interruptedTiers()[model.id]?.length) return { level: "no", reason: "RUNTIME_INTERRUPTED", why: T("พักรุ่นนี้ไว้หลังเบราว์เซอร์ปิดระหว่างรันโมเดล") };
    const f16 = device.gpu?.ok && !device.gpu.f16 && model.v?.gpu16 && !model.v?.gpu && !model.v?.cpu;
    return { level: "no", reason: "BACKEND_UNSUPPORTED", why: T(f16 ? "รุ่นนี้ต้องใช้ WebGPU ที่มี shader-f16" : "เครื่องนี้ไม่มี WebGPU — โมเดลนี้ต้องใช้การ์ดจอ"), needGpu: true };
  }
  const reasons = [];
  let level = "great";
  const free = device.storage?.freeMb || 0;
  if (!have && Number.isFinite(device.storage?.freeMb) && v.mb * 1.15 > free) return { level: "no", reason: "NO_STORAGE", why: T("พื้นที่ว่างไม่พอสำหรับโมเดลนี้"), v };
  const memoryReason = browserReason(model, v, device);
  if (memoryReason) return { level: "no", reason: memoryReason, v, why: nativeReason(memoryReason) };
  if (device.quick) return { level: "unknown", v, why: T("ยังไม่ได้วัดเครื่อง") };
  if (v.device === "webgpu" && device.gpu.maxBufferMb && model.kind === "chat" && model.params >= 1.4 && device.gpu.maxBufferMb < 1024) {
    level = level === "great" ? "ok" : level;
    reasons.push(`maxBuffer ${device.gpu.maxBufferMb} MB`);
  }
  let speed = have?.tps || have?.lastTps || 0;
  const measured = Boolean(speed);
  if (!speed) {
    const g = v.device === "webgpu" ? (device.gpu.gflops || 0) * 0.11 : (device.cpu.gflops || 0) * 4;
    speed = model.params ? Math.round((g / model.params) * 10) / 10 : 0;
  }
  if (model.kind === "chat") {
    if (speed > 0 && speed < 4) level = "slow";
    else if (speed > 0 && speed < 9 && level === "great") level = "ok";
  }
  if (!["chat", "image"].includes(model.kind)) return { level, v, measured: false, why: reasons.join(" · ") };
  if (model.kind === "image" && v.device === "webgpu") {
    const seconds = speed ? Math.round(576 / Math.max(0.5, speed * 1.6)) : 0;
    if (seconds > 600) level = "slow";
    return { level, v, seconds, measured, why: reasons.join(" · ") };
  }
  return { level, v, tps: speed, measured, why: reasons.join(" · ") };
}
export const LEVEL_TEXT = { great: "รันได้ดีมาก", ok: "รันได้", slow: "รันได้แต่ช้า", no: "เครื่องนี้รันไม่ได้", unknown: "ยังไม่ได้วัดเครื่อง" };
export const COMPAT_TEXT = {
  UNKNOWN: "ยังไม่ได้วัดเครื่อง", DETECTING: "กำลังวัด…", UNTESTED: "ยังไม่ทดสอบ", READY_TO_TEST: "พร้อมทดสอบ",
  TESTING: "กำลังวัด…", VERIFIED_FAST: "ทดสอบผ่าน · เร็ว", VERIFIED_USABLE: "ทดสอบผ่าน · ใช้งานได้",
  VERIFIED_SLOW: "ทดสอบผ่าน · ช้า", UNSUPPORTED: "เครื่องนี้รันไม่ได้", FAILED: "ทดสอบไม่ผ่าน",
  OUT_OF_MEMORY: "หน่วยความจำที่ว่างตอนนี้ไม่พอ ลองโมเดลเล็กกว่าหรือเช็กอีกครั้ง", CANCELLED: "การใช้งานถูกยกเลิก",
};
export function nativeReason(code) {
  const messages = {
    BACKEND_UNSUPPORTED: "โมเดลนี้เปิดในเครื่องนี้ไม่ได้ — ลองโมเดลอื่นที่เล็กกว่า",
    MODEL_EXCEEDS_DEVICE_RAM: "โมเดลเกินงบหน่วยความจำของ Android เครื่องนี้",
    MEMORY_PRESSURE: "หน่วยความจำที่ว่างตอนนี้ไม่พอ ลองโมเดลเล็กกว่าหรือเช็กอีกครั้ง",
    OUT_OF_MEMORY: "หน่วยความจำที่ว่างตอนนี้ไม่พอ ลองโมเดลเล็กกว่าหรือเช็กอีกครั้ง",
    MEMORY_BUDGET: "ขนาดโมเดลเกินงบ RAM ของเบราว์เซอร์ ลองรุ่นเล็กหรือเลือก GGUF ในแอป Android",
    WASM_MEMORY_LIMIT: "รุ่น CPU นี้เกินงบหน่วยความจำของเว็บ เลือกรุ่นเล็กหรือใช้ GGUF ในแอป Android",
    DEVICE_LOST: "เบราว์เซอร์หลุดจากการ์ดจอ ลองรุ่นที่ใช้หน่วยความจำน้อยลง",
    SERVICE_TIMEOUT: "งาน AI รอนานเกินไป ลองอีกครั้งหรือใช้โมเดลเล็กลง",
    NO_STORAGE: "พื้นที่ว่างไม่พอสำหรับโมเดลนี้",
    THERMAL_LIMIT: "เครื่องร้อนเกินระดับที่รันโมเดลได้ รอให้เย็นลงก่อน",
    CONTEXT_OVERFLOW: "คำถามและประวัติยาวเกินบริบทที่เครื่องรองรับ",
    MODEL_NOT_FOUND: "ต้องติดตั้งไฟล์โมเดลก่อน",
    INVALID_MODEL: "ไฟล์โมเดลไม่ตรงกับขนาดหรือ SHA-256 ที่กำหนด",
    SERVICE_RESTARTED: "เอนจิน Native รีสตาร์ต ลองอีกครั้งหรือเลือกโมเดลเล็กลง",
    BUSY: "เอนจินกำลังทำงานอื่น",
    CANCELLED: "การใช้งานถูกยกเลิก",
    LOAD_FAILED: "เอนจิน Native เปิดโมเดลนี้ไม่ได้",
    DOWNLOAD_FAILED: "ดาวน์โหลดไม่สำเร็จ — ตรวจอินเทอร์เน็ตแล้วลองใหม่",
    INCOMPLETE_DOWNLOAD: "ดาวน์โหลดไม่สำเร็จ — ตรวจอินเทอร์เน็ตแล้วลองใหม่",
  };
  return messages[code] ? T(messages[code]) : "";
}
export function modelIdentity(model, variant, device) {
  return JSON.stringify(model.native ? [model.id, model.sha256, androidProfile?.engine, androidProfile?.abi, androidProfile?.cpuProfile]
    : [model.repo, variant?.tier, variant?.dtype, device?.gpu?.vendor, device?.gpu?.arch, device?.ram, navigator.userAgent]);
}
export function fitFor(model, device) {
  const fit = estimateFit(model, device);
  const have = haveModels()[model.id];
  const identity = modelIdentity(model, fit.v, device);
  const evidence = have?.compat;
  const verdict = compatibility({ reason: fit.reason, backend: fit.v?.device, ready: Boolean(fit.v && (device || model.native)), identity, evidence });
  if (verdict.evidence?.state.startsWith("VERIFIED_")) {
    const provedLevel = { VERIFIED_FAST: "great", VERIFIED_USABLE: "ok", VERIFIED_SLOW: "slow" }[verdict.state];
    return { ...fit, ...verdict, why: "", level: provedLevel, tps: verdict.evidence.tps, measured: true };
  }
  return { ...fit, ...verdict };
}

export function recommend(kind, device) {
  if (kind === "chat" && BUNDLED_ANDROID && androidProfile?.available) {
    const picks = recommendNative();
    const best = picks.balanced || picks.fastest;
    if (best) return { model: best, fit: fitFor(best, device) };
  }
  const order = {
    chat: ["qwen2.5-0.5b", "qwen3-0.6b", "llama3.2-1b", "qwen2.5-1.5b", "qwen3-1.7b"],
    ear: ["whisper-base", "whisper-small", "whisper-tiny"],
    see: ["florence-2-base", "smolvlm-500m", "smolvlm-256m"],
    voice: ["kokoro-82m"],
    translate: ["m2m100-418m"],
    cutout: ["isnet", "modnet"], depth: ["depth-anything-v2"], detect: ["yolos-tiny"],
    image: ["janus-pro-1b"],
  }[kind] || [];
  const rank = { great: 3, ok: 2, slow: 1 };
  let best = null;
  for (const id of order) {
    const model = byId(id);
    const fit = fitFor(model, device);
    if (!rank[fit.level]) continue;
    if (!best || rank[fit.level] > rank[best.fit.level]) best = { model, fit };
    if (fit.level === "great") break;
  }
  return best;
}

/** 4.52 — the three picks shown on the Models page for this phone: the fastest, the smart-and-fast one (about 7+
 *  words a second, the default), and the smartest that still runs at a usable speed. Multilingual models only. */
export function recommendNative(lang = "th") {
  const rows = CATALOG.filter((m) => m.native && m.kind === "chat" && !m.specialty && m.autoEligible !== false
    && (!m.languageCodes || m.languageCodes.includes(lang)));
  const ok = rows.map((m) => ({ m, fit: fitFor(m, savedDevice()) })).filter(({ fit }) => fit.level !== "no" && !fit.streamed && !fit.downloadReason);
  if (!ok.length) return {};
  const bySpeed = [...ok].sort((a, b) => b.fit.tps - a.fit.tps);
  const smart = (list) => [...list].sort((a, b) => smartness(b.m, lang) - smartness(a.m, lang))[0]?.m || null;
  return {
    fastest: bySpeed[0]?.m || null,
    balanced: smart(ok.filter(({ fit }) => fit.tps >= 7)) || bySpeed[0]?.m || null,
    smartest: smart(ok.filter(({ fit }) => fit.tps >= 2.5)) || null,
  };
}

export function installedSpeechModel(lang = "auto", device = savedDevice()) {
  const installed = haveModels();
  const canListen = (model) => model?.kind === "ear" && installed[model.id] && !installed[model.id].unstable
    && (model.arch !== "moonshine" || lang === "en") && fitFor(model, device).level !== "no";
  const chosen = byId(prefs().earModel);
  return canListen(chosen) ? chosen : CATALOG.find(canListen) || null;
}

/** AUTO stays local and uses only downloaded, compatible models. A specialist wins only for its own task and language. */
export function selectLocalChatModel({ task = "chat", lang = "en", device = savedDevice(), exclude = [], smallerThanMb = Infinity } = {}) {
  const have = haveModels();
  const blocked = new Set(exclude);
  const available = CATALOG.filter((m) => {
    if (m.kind !== "chat" || m.autoEligible === false || !have[m.id] || have[m.id].unstable || blocked.has(m.id)) return false;
    if (m.languageCodes && !m.languageCodes.includes(lang)) return false;
    const fit = fitFor(m, device);
    return (fit.v?.mb ?? Infinity) < smallerThanMb && fit.level !== "no" && !["FAILED", "OUT_OF_MEMORY"].includes(fit.state);
  });
  if (!available.length) return null;
  const specialists = available.filter((m) => m.specialty === task);
  const general = available.filter((m) => !m.specialty);
  const candidates = (specialists.length ? specialists : general.length ? general : available).filter((m) => !fitFor(m, device).streamed);
  if (!candidates.length) return null;
  // 4.52 — the smartest model that still answers at a comfortable speed for the chosen thinking level; the fastest
  // when none is fast enough. Answers that failed the app's checks lower a model's score (it learns per phone).
  const level = Math.max(0, Math.min(3, Number(prefs().thinkLevel ?? 1)));
  const floor = [Infinity, 7, 3.5, 2][level];
  const speedOf = (m) => fitFor(m, device).tps || have[m.id]?.lastTps || 10 / (m.params || 1);
  const fast = candidates.filter((m) => speedOf(m) >= floor);
  const pool = fast.length ? fast : candidates;
  pool.sort((a, b) => (fast.length ? smartness(b, lang) - smartness(a, lang) : 0) || speedOf(b) - speedOf(a) || a.params - b.params);
  return pool[0];
}

/* How capable a model is, roughly: its size, its generation and how well it writes this language, times the share of
   its answers on this phone that passed the checks. */
const FAMILY = [[/qwen3\.5|qwen35/i, 1.6], [/gemma-?3n/i, 1.35], [/qwen3/i, 1.3], [/gpt-oss/i, 2.2], [/gemma-?3/i, 1.05], [/qwen2\.5/i, 1], [/phi-?4/i, 1.1], [/llama-?3/i, 0.9], [/phi/i, 0.85], [/smollm/i, 0.5]];
const WEAK_THAI = /llama|phi|smollm/i;
/* Thai, measured 2026-11-18 on the same llama.cpp with the app's prompts: Gemma 3n wrote the most natural, correct
   Thai at its size; the small Qwen models write fluent Thai but get more facts and spellings wrong. */
const THAI_FIT = [[/gemma-?3n/i, 1.3], [/qwen/i, 0.85]];
export function smartness(model, lang = "en") {
  const key = `${model.id} ${model.family || ""} ${model.name || ""}`;
  const family = FAMILY.find(([re]) => re.test(key))?.[1] || 1;
  const params = Math.max(0.1, (model.activeParams ? model.activeParams / 1e9 : model.params) || 0.5);
  const qa = haveModels()[model.id]?.qa;
  const passRate = qa?.n >= 3 ? 0.5 + 0.5 * (qa.ok / qa.n) : 1;
  const langFit = lang !== "th" ? 1 : WEAK_THAI.test(key) ? 0.6 : THAI_FIT.find(([re]) => re.test(key))?.[1] || 1;
  return Math.log2(1 + params * 4) * family * langFit * passRate;
}
/** Remember whether an answer from this model passed the checks (AUTO prefers models that pass on this phone). */
export function noteAnswerQuality(modelId, ok) {
  if (!modelId) return;
  const qa = haveModels()[modelId]?.qa || { n: 0, ok: 0 };
  const n = Math.min(40, qa.n + 1);
  const scaled = qa.n >= 40 ? qa.ok * (39 / 40) : qa.ok;
  markModel(modelId, { qa: { n, ok: Math.min(n, scaled + (ok ? 1 : 0)) } });
}

/* ------------------------------------------------------------------ the AI worker */
export function startAi() {
  rememberInterruptedLoad();
  let worker;
  let seq = 0;
  let workerGeneration = 0;
  let nativeRunning = 0;
  let loadChain = Promise.resolve();
  let active = null;
  const queue = [];
  const loads = new Map();
  const listeners = new Set();
  const idleMs = { load: 90_000, draw: 300_000, listen: 180_000, translate: 150_000, see: 120_000, tool: 120_000, speak: 120_000 };
  const busyError = () => Object.assign(new Error(nativeReason("BUSY")), { code: "BUSY" });
  const clearAllocation = () => { try { sessionStorage.removeItem(ALLOCATION_KEY); } catch { /* storage unavailable */ } };
  const failRuntime = (error) => {
    const code = runtimeFailure(error);
    return code ? Object.assign(new Error(nativeReason(code) || code), { code }) : error;
  };
  const resetWorker = (error) => {
    ++workerGeneration;
    worker?.terminate();
    worker = null;
    if (active) {
      clearTimeout(active.timer);
      active.reject(error);
      active = null;
    }
    for (const job of queue.splice(0)) job.reject(error);
    for (const id of ai.ready) {
      if (id.startsWith("native:")) continue;
      ai.ready.delete(id);
      ai.used.delete(id);
    }
    loads.clear();
    loadChain = Promise.resolve();
    clearAllocation();
  };
  const watch = (job) => {
    clearTimeout(job.timer);
    const { type, timeLimitMs } = job.message;
    const timeout = type === "chat" ? Math.min(180_000, Math.max(2_000, (timeLimitMs ?? 90_000) + 10_000)) : idleMs[type] || 15_000;
    job.timer = setTimeout(() => resetWorker(Object.assign(new Error(T("งาน AI รอนานเกินไป ลองอีกครั้งหรือใช้โมเดลเล็กลง")), { code: "SERVICE_TIMEOUT" })), timeout);
  };
  const onMessage = (event) => {
    const msg = event.data || {};
    for (const fn of listeners) { try { fn(msg); } catch { /* a listener failed */ } }
    const job = active;
    if (!job || job.id !== msg.id) return;
    if (!msg.final) {
      if (job.message.type === "load" && msg.type === "progress") watch(job);
      try { job.on?.(msg); } catch { /* rendering progress must not stop the engine */ }
      return;
    }
    const error = msg.error ? failRuntime(Object.assign(new Error(msg.error), { code: msg.code })) : null;
    if (error && ["OUT_OF_MEMORY", "DEVICE_LOST"].includes(error.code)) return resetWorker(error);
    clearTimeout(job.timer);
    active = null;
    clearAllocation();
    if (error) job.reject(error);
    else job.resolve(msg);
    dispatch();
  };
  const openWorker = () => {
    const generation = workerGeneration;
    const next = new Worker(new URL(`./ai-worker.js?v=${APP_VERSION}`, import.meta.url), { type: "module" });
    next.onmessage = (event) => { if (generation === workerGeneration) onMessage(event); };
    next.onerror = next.onmessageerror = (event) => {
      if (generation === workerGeneration) resetWorker(failRuntime(new Error(event.message || nativeReason("SERVICE_RESTARTED"))));
    };
    return next;
  };
  function dispatch() {
    if (active || nativeRunning || !queue.length) return;
    active = queue.shift();
    try {
      worker ||= openWorker();
      watch(active);
      const { key, type, tier } = active.message;
      const activeTier = tier || ai.used.get(key)?.tier;
      if (key && activeTier && !["unload", "stop"].includes(type)) {
        try { sessionStorage.setItem(ALLOCATION_KEY, JSON.stringify({ id: key, tier: activeTier, at: Date.now() })); } catch { /* storage unavailable */ }
      }
      worker.postMessage({ ...active.message, id: active.id });
    } catch (error) {
      resetWorker(error);
    }
  }
  const workerRequest = (message, on) => new Promise((resolve, reject) => {
    if (queue.length >= 3) return reject(busyError());
    queue.push({ id: ++seq, message, resolve, reject, on });
    dispatch();
  });
  async function nativeRequest(command, args, onEvent) {
    if (!window.adtraNative) throw new Error("BACKEND_UNSUPPORTED");
    if (active || nativeRunning) throw busyError();
    nativeRunning++;
    try { return await window.adtraNative.request(command, args, onEvent); }
    finally { nativeRunning--; dispatch(); }
  }
  async function nativeChat(message, on) {
    let raw = "";
    const output = (text) => text.replace(/<think>[\s\S]*?<\/think>\s*/g, "").split("<think>")[0].trimStart();
    // 4.52: Qwen3 and Qwen3.5 think only when asked — otherwise the answer starts after an empty think block.
    // GPT-OSS takes the reasoning level (low, medium, high) from the thinking level.
    const qwen = /^native:qwen3(?:\.5)?-/.test(message.key);
    const oss = /^native:gpt-oss/.test(message.key);
    const prefill = qwen && !message.think ? "<think>\n\n</think>\n\n" : oss ? (["low", "low", "medium", "high"][message.thinkLevel ?? 1] || "low") : "";
    const threads = ai.threads || bestThreads(message.key);
    const started = Date.now();
    let thinking = 0;
    const result = await nativeRequest("chat", {
      model: message.key, messages: message.messages, maxTokens: message.maxTokens, threads,
      limitMs: message.timeLimitMs, temperature: message.temperature, prefill,
    }, (event, data) => {
      if (event !== "text") return;
      raw += data;
      const text = output(raw);
      if (text) on?.({ type: "text", text });
      else if (raw.includes("<think>")) { thinking += data.length; on?.({ type: "thinking", chars: thinking }); }
    });
    if (result.tps) noteThreads(message.key, threads, result.tps);
    return { ...result, type: "done", text: output(result.text || "").trim(), ms: Date.now() - started };
  }
  /* 4.52 — the phone's best thread count, measured: 2, 4 and 6 are each tried once, then the fastest is kept
     (hot or battery-saving phones are held at 2 by the app). */
  const THREAD_KEY = "adtra.phone.threads.v1";
  function threadTable() { try { return JSON.parse(localStorage.getItem(THREAD_KEY) || "{}") || {}; } catch { return {}; } }
  function bestThreads(key) {
    const cores = androidProfile?.cpuThreads || navigator.hardwareConcurrency || 4;
    const options = [2, 4, 6].filter((n) => n <= cores);
    const seen = threadTable()[key] || {};
    const untried = options.find((n) => !seen[n]);
    if (untried) return untried;
    return options.reduce((best, n) => (seen[n] > (seen[best] || 0) ? n : best), options[0] || 2);
  }
  function noteThreads(key, threads, tps) {
    const all = threadTable();
    const row = all[key] || {};
    row[threads] = row[threads] ? Math.round((row[threads] * 0.6 + tps * 0.4) * 10) / 10 : tps;
    all[key] = row;
    try { localStorage.setItem(THREAD_KEY, JSON.stringify(all)); } catch { /* private mode */ }
  }
  const ai = {
    request(message, on) {
      if (message.type === "stop") return ai.stop();
      return message.type === "chat" && message.key?.startsWith("native:") ? nativeChat(message, on) : workerRequest(message, on);
    },
    listen(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    loading: loads,
    ready: new Set(),
    used: new Map(),
    async ensure(model, device, onProgress) {
      if (model.native) {
        const v = variantFor(model, device);
        if (!haveModels()[model.id]) throw new Error("MODEL_NOT_FOUND");
        const result = await nativeRequest("load", { model: model.id });
        for (const id of ai.ready) {
          if (!id.startsWith("native:") || id === model.id) continue;
          ai.ready.delete(id);
          ai.used.delete(id);
        }
        const used = { ...v, loadMs: result.loadMs };
        ai.ready.add(model.id);
        ai.used.set(model.id, used);
        return used;
      }
      const v = variantFor(model, device || savedDevice() || { gpu: await probeGpu() });
      if (!v) throw new Error(T("เครื่องนี้ไม่มี WebGPU — โมเดลนี้ต้องใช้การ์ดจอ"));
      const memoryReason = browserReason(model, v, device);
      if (memoryReason) throw Object.assign(new Error(nativeReason(memoryReason)), { code: memoryReason });
      if (ai.ready.has(model.id)) return ai.used.get(model.id) || v;
      if (!loads.has(model.id)) {
        if (loads.size >= 3) throw busyError();
        const watchers = new Set();
        const generation = workerGeneration;
        const one = async (variant) => {
          const localOnly = BUNDLED_ANDROID && !(await onlineNow());
          if (generation !== workerGeneration) throw new Error("CANCELLED");
          return workerRequest({ type: "load", key: model.id, kind: model.kind, arch: model.arch || "", task: model.task || "", repo: model.repo, dtype: variant.dtype, device: variant.device, tier: variant.tier, threads: ai.threads || 0, localOnly }, (msg) => {
          if (msg.type === "progress") for (const fn of watchers) fn(msg);
          });
        };
        // When the graphics chip cannot open a model, the processor version is tried before giving up.
        const loadOnce = () => one(v).then(() => v).catch(async (error) => {
          if (generation !== workerGeneration || v.device !== "webgpu" || !model.v.cpu
              || ["OUT_OF_MEMORY", "SERVICE_TIMEOUT", "CANCELLED"].includes(runtimeFailure(error))
              || avoidedTiers(model.id).includes("cpu")) throw error;
          const cpu = { ...model.v.cpu, device: "wasm", tier: "cpu" };
          if (browserReason(model, cpu, device)) throw error;
          await one(cpu);
          return cpu;
        });
        const job = loadChain.then(loadOnce);
        loadChain = job.catch(() => undefined);
        job.watchers = watchers;
        loads.set(model.id, job);
        job.then((used) => {
          if (generation !== workerGeneration) return;
          ai.ready.add(model.id);
          ai.used.set(model.id, used);
          markModel(model.id, { tier: used.tier, mb: used.mb, at: Date.now() });
          try { navigator.storage?.persist?.(); } catch { /* not available */ }
        }).catch(() => undefined).finally(() => { if (loads.get(model.id) === job) loads.delete(model.id); });
      }
      const job = loads.get(model.id);
      if (onProgress) job.watchers.add(onProgress);
      try { return await job; }
      catch (error) { throw Object.assign(new Error(friendlyLoadError(error)), { code: runtimeFailure(error) || error.code }); }
      finally { job.watchers?.delete(onProgress); }
    },
    async unload(model) {
      if (model.native) await nativeRequest("unload", { model: model.id });
      else if (worker) await workerRequest({ type: "unload", key: model.id });
      ai.ready.delete(model.id);
      ai.used.delete(model.id);
    },
    resetBrowser() { resetWorker(Object.assign(new Error("CANCELLED"), { code: "CANCELLED" })); },
    get busy() { return Boolean(active || nativeRunning || queue.length || loads.size); },
    cancelModelOperation(model) {
      if (model.native) return window.adtraNative.request("cancel", { model: model.id });
      resetWorker(new Error("CANCELLED"));
      return Promise.resolve();
    },
    async stop() {
      if (active || queue.length || loads.size) resetWorker(new Error("CANCELLED"));
      if (nativeRunning && window.adtraNative) await window.adtraNative.request("cancel").catch(() => {});
      return { type: "stopped" };
    },
  };
  return ai;
}
export function friendlyLoadError(error) {
  const text = String(error?.message ?? error ?? "");
  if (nativeReason(error?.code || text)) return nativeReason(error?.code || text);
  // The runtime sometimes throws a bare number (an internal error code) — never shown to the person.
  if (typeof error === "number" || /^\d{3,}$/.test(text.trim())) return T("โมเดลนี้เปิดในเครื่องนี้ไม่ได้ — ลองโมเดลอื่นที่เล็กกว่า");
  if (/fetch|network|Failed to fetch|NetworkError|load failed/i.test(text)) return T("ดาวน์โหลดไม่สำเร็จ — ตรวจอินเทอร์เน็ตแล้วลองใหม่");
  if (/file was not found locally/i.test(text)) return THAI ? "ไฟล์โมเดลยังไม่ครบ เปิดอินเทอร์เน็ตแล้วดาวน์โหลดโมเดลอีกครั้ง" : "The model files are incomplete. Go online and download the model again.";
  if (/memory|OOM|allocation|Out of memory|RangeError|buffer/i.test(text)) return T("หน่วยความจำไม่พอสำหรับโมเดลนี้ — ลองโมเดลที่เล็กกว่า");
  if (/webgpu|adapter|GPU/i.test(text)) return T("เครื่องนี้ไม่มี WebGPU — โมเดลนี้ต้องใช้การ์ดจอ");
  if (/\b5\d\d\b|\b4\d\d\b|status/i.test(text)) return T("เซิร์ฟเวอร์ล่มชั่วคราว — ลองใหม่อีกครั้งในอีกสักครู่");
  return text.slice(0, 200);
}

/* Removes a model's files from this phone. */
export async function deleteModelFiles(model) {
  let removed = 0;
  try {
    for (const name of await caches.keys()) {
      if (!/transformers/i.test(name)) continue;
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        if (request.url.includes(`/${model.repo}/`)) { await cache.delete(request); removed += 1; }
      }
    }
  } catch { /* Cache Storage is not available */ }
  markModel(model.id, null);
  return removed;
}

/* ------------------------------------------------------------------ what the AI is told */
export function systemPrompt(mode, { spoken = false, lang = "" } = {}) {
  const p = prefs();
  const name = (p.aiName || "ADTRA").slice(0, 40);
  const lines = [
    `You are ${name}, a friendly AI assistant that runs on the user's phone. Tools the app runs for you (calculator, calendar, web search and others) give you their results below when they were used; otherwise you answer from your own knowledge.`,
    lang ? `Always reply in ${langName(lang)} only${lang === "th" ? " (ภาษาไทย — every word in Thai script, except names, numbers and code)" : ""}, whatever language the user writes in. Never switch to another language or script.` : "Always reply in the same language as the user's latest message (Thai in, Thai out; English in, English out).",
  ];
  if (p.userName) lines.push(`The user's name is ${p.userName.slice(0, 40)}.`);
  if (p.human !== false) lines.push("Talk like a warm, natural person: answer the question directly first in clear short sentences, then add the useful details; show empathy when it fits and ask one follow-up question only when it helps. Never repeat yourself. If you are not sure of a fact, say so instead of inventing it. Do not say you are a language model unless asked.");
  if (mode === "work") lines.push("You are a practical work assistant: split the task into numbered steps, give concrete commands or code, say how to check each step, and keep it short.");
  if (spoken) lines.push("Your reply is spoken aloud: answer in one to three short sentences, no markdown, no lists, no emoji, no code.");
  return lines.join(" ");
}

/* ------------------------------------------------------------------ the microphone */
export async function recordSpeech({ onLevel, maxMs = 15000, silenceMs = 1100, signal, stream: sharedStream } = {}) {
  let stream = sharedStream;
  if (!stream) {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      throw new Error(T("ไม่ได้รับอนุญาตให้ใช้ไมค์"));
    }
  }
  const ownsStream = !sharedStream;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  if (ctx.state !== "running") {
    await Promise.race([ctx.resume().catch(() => undefined), new Promise((resolve) => setTimeout(resolve, 500))]);
  }
  if (ctx.state !== "running") {
    // Opened without a tap (a shortcut or widget): the browser keeps sound off until the person touches the screen.
    if (ownsStream) stream.getTracks().forEach((track) => track.stop());
    ctx.close().catch(() => undefined);
    throw new Error(T("แตะเพื่อพูด"));
  }
  const source = ctx.createMediaStreamSource(stream);
  const node = ctx.createScriptProcessor(4096, 1, 1);
  const chunks = [];
  const started = performance.now();
  let floor = 0;
  let floorN = 0;
  let heard = false;
  let lastLoud = started;
  let done = false;
  return new Promise((resolve) => {
    const watchdog = setTimeout(() => void stop(), maxMs + 2000);
    const stop = async () => {
      if (done) return;
      done = true;
      clearTimeout(watchdog);
      try { node.disconnect(); source.disconnect(); } catch { /* already */ }
      if (ownsStream) stream.getTracks().forEach((track) => track.stop());
      const rate = ctx.sampleRate;
      try { await ctx.close(); } catch { /* already */ }
      resolve({ audio: resample(join(chunks), rate, 16000), heard });
    };
    node.onaudioprocess = (event) => {
      if (done) return;
      const data = event.inputBuffer.getChannelData(0);
      chunks.push(new Float32Array(data));
      let sum = 0;
      for (let i = 0; i < data.length; i += 1) sum += data[i] * data[i];
      const rms = Math.sqrt(sum / data.length);
      const now = performance.now();
      if (now - started < 350) { floor += rms; floorN += 1; }
      const threshold = Math.max(0.012, (floorN ? floor / floorN : 0.01) * 2.6);
      onLevel?.(Math.min(1, rms / (threshold * 4)));
      if (rms > threshold && now - started > 200) { heard = true; lastLoud = now; }
      if ((heard && now - lastLoud > silenceMs) || now - started > maxMs || (!heard && now - started > 7000)) void stop();
    };
    source.connect(node);
    node.connect(ctx.destination);
    signal?.addEventListener("abort", () => void stop(), { once: true });
    if (signal?.aborted) void stop();
  });
}
function join(chunks) {
  const out = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}
function resample(data, from, to) {
  if (from === to) return data;
  const ratio = from / to;
  const out = new Float32Array(Math.floor(data.length / ratio));
  for (let i = 0; i < out.length; i += 1) {
    const x = i * ratio;
    const i0 = Math.floor(x);
    const i1 = Math.min(data.length - 1, i0 + 1);
    out[i] = data[i0] + (data[i1] - data[i0]) * (x - i0);
  }
  return out;
}
export const langOf = (text) => (/[฀-๿]/.test(text) ? "th" : "en");

/* ------------------------------------------------------------------ the voice (the phone's own speech engine) */
export function voicesReady() {
  if (BUNDLED_ANDROID && window.adtraNative) {
    return window.adtraNative.request("localVoices").then((list) => Array.isArray(list) ? list : []).catch(() => []);
  }
  return new Promise((resolve) => {
    if (!("speechSynthesis" in window)) return resolve([]);
    const now = speechSynthesis.getVoices();
    if (now.length) return resolve(now);
    const timer = setTimeout(() => resolve(speechSynthesis.getVoices()), 1500);
    speechSynthesis.addEventListener("voiceschanged", () => { clearTimeout(timer); resolve(speechSynthesis.getVoices()); }, { once: true });
  });
}
export function pickVoice(voices, lang, wanted = "") {
  const list = voices.filter((v) => (v.lang || "").toLowerCase().startsWith(lang));
  return list.find((v) => v.voiceURI === wanted) || list.find((v) => v.localService) || list[0] || null;
}

export function stopVoice() {
  if (BUNDLED_ANDROID && window.adtraNative) return window.adtraNative.request("stopLocalSpeech").catch(() => false);
  window.speechSynthesis?.cancel?.();
  return Promise.resolve();
}

export function speakVoice(text, voice, { rate = 1, onBoundary } = {}) {
  if (!voice || !text.trim()) return Promise.resolve(false);
  if (BUNDLED_ANDROID && window.adtraNative && voice.voiceURI.startsWith("android:")) {
    return window.adtraNative.request("speakLocal", { text, voice: voice.voiceURI, rate },
      (event, index) => { if (event === "progress") onBoundary?.(index); }).catch(() => false);
  }
  if (!("speechSynthesis" in window)) return Promise.resolve(false);
  return new Promise((resolve) => {
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = rate;
    utterance.onboundary = (event) => onBoundary?.(event.charIndex || 0);
    const finish = (played) => { clearTimeout(timer); resolve(played); };
    utterance.onend = () => finish(true);
    utterance.onerror = () => finish(false);
    const timer = setTimeout(() => {
      window.speechSynthesis.cancel();
      finish(false);
    }, Math.min(30000, Math.max(5000, text.length * 280)));
    try { window.speechSynthesis.speak(utterance); } catch { finish(false); }
  });
}

/* ------------------------------------------------------------------ files out of the app */
export async function saveBlob(blob, name) {
  if (window.ADTRAPhone?.saveFile) {
    const base64 = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
      reader.readAsDataURL(blob);
    });
    return window.ADTRAPhone.saveFile(name, blob.type || "application/octet-stream", base64);
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return name;
}

/* ------------------------------------------------------------------ updates */
export function newer(a, b) {
  const pa = String(a || "0").split(".").map(Number);
  const pb = String(b || "0").split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  }
  return false;
}
export async function latestVersion() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${UPDATE_PATH}?t=${Date.now()}`, { cache: "no-store", signal: controller.signal });
    if (response.ok) return await response.json();
    throw new Error();
  } catch {
    throw new Error(T("เซิร์ฟเวอร์ล่มชั่วคราว — ลองใหม่อีกครั้งในอีกสักครู่"));
  } finally {
    clearTimeout(timeout);
  }
}
export function apkVersion() {
  try { return window.ADTRAPhone ? { code: Number(window.ADTRAPhone.versionCode()) || 0, name: String(window.ADTRAPhone.versionName() || "") } : null; } catch { return null; }
}
