/* ADTRA AI บนมือถือ 4.44.8 — a plain (non-module) check that runs even on an old browser engine.
   The app needs a recent engine (Chrome / Android System WebView 92 or newer). On an older one the app cannot start,
   so instead of a blank screen this says what to update. Nothing is sent anywhere. */
(function () {
  var modern = typeof Array.prototype.at === "function";
  if (modern) return;
  var th = /^th/i.test(navigator.language || "");
  var android = /Android/i.test(navigator.userAgent);
  var inApp = /ADTRAPhone\//.test(navigator.userAgent);
  var title = th ? "เบราว์เซอร์ในเครื่องนี้เก่าเกินไป" : "This phone's browser engine is too old";
  var body = th
    ? (inApp || android
      ? "แอปนี้ต้องใช้ Android System WebView และ Chrome รุ่น 92 ขึ้นไป — เปิด Play Store แล้วอัปเดต “Android System WebView” และ “Chrome” จากนั้นเปิดแอปใหม่"
      : "แอปนี้ต้องใช้เบราว์เซอร์รุ่นใหม่ (Chrome, Edge หรือ Safari ล่าสุด) — อัปเดตเบราว์เซอร์แล้วเปิดใหม่")
    : (inApp || android
      ? "This app needs Android System WebView and Chrome 92 or newer — open the Play Store, update “Android System WebView” and “Chrome”, then open the app again."
      : "This app needs a recent browser (the latest Chrome, Edge or Safari) — update it and open the page again.");
  function show() {
    var box = document.createElement("div");
    box.setAttribute("role", "alert");
    box.style.cssText = "position:fixed;inset:0;z-index:99;display:grid;place-items:center;padding:24px;background:#fff;color:#0d1b34;font:15px/1.6 sans-serif;text-align:center";
    var inner = document.createElement("div");
    var h = document.createElement("h2");
    h.textContent = title;
    var p = document.createElement("p");
    p.textContent = body;
    p.style.color = "#5b6b86";
    inner.appendChild(h);
    inner.appendChild(p);
    if (android) {
      var a = document.createElement("a");
      a.href = "https://play.google.com/store/apps/details?id=com.google.android.webview";
      a.textContent = th ? "อัปเดต Android System WebView" : "Update Android System WebView";
      a.style.cssText = "display:inline-block;margin-top:8px;padding:12px 20px;border-radius:12px;background:#1f6feb;color:#fff;text-decoration:none";
      inner.appendChild(a);
    }
    box.appendChild(inner);
    document.body.appendChild(box);
  }
  if (document.body) show();
  else document.addEventListener("DOMContentLoaded", show);
})();
