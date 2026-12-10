/* The Android WebView provides this transport only to the app's HTTPS origin.
   On the website and older APKs the existing web runtime stays available. */
(() => {
  const port = window.ADTRAPhoneHost;
  if (!port || !location.pathname.startsWith("./")) return;
  const pending = new Map();
  let sequence = 0;
  let version = { code: 0, name: "" };
  port.onmessage = ({ data }) => {
    let msg;
    try { msg = JSON.parse(data); } catch { return; }
    const request = pending.get(msg.id);
    if (!request) return;
    if (msg.event === "progress" || msg.event === "text") {
      request.touch();
      request.onEvent?.(msg.event, msg.value);
      return;
    }
    request.clear();
    pending.delete(msg.id);
    if (msg.event === "done") request.resolve(msg.value);
    else {
      const reason = String(msg.value || "RUNTIME_FAILED");
      request.reject(Object.assign(new Error(reason), { code: reason }));
    }
  };

  const request = (cmd, args = {}, onEvent) => new Promise((resolve, reject) => {
    const id = ++sequence;
    const fileAction = cmd === "download" || cmd === "pickModel";
    const shortTimeout = { profile: 20000, version: 8000, webLookup: 12000, localVoices: 8000, speakLocal: 35000, stopLocalSpeech: 3000, isOnline: 3000 };
    const timeout = fileAction ? 600000 : shortTimeout[cmd] || 180000;
    const expired = () => {
      pending.delete(id);
      reject(Object.assign(new Error("SERVICE_TIMEOUT"), { code: "SERVICE_TIMEOUT" }));
      if (cmd === "chat" || cmd === "load" || fileAction) void request("cancel").catch(() => {});
    };
    let timer = setTimeout(expired, timeout);
    const clear = () => clearTimeout(timer);
    const touch = () => {
      clear();
      timer = setTimeout(expired, timeout);
    };
    pending.set(id, { resolve, reject, onEvent, clear, touch });
    try {
      port.postMessage(JSON.stringify({ id, cmd, args }));
    } catch (error) {
      clear();
      pending.delete(id);
      reject(error);
    }
  });
  const ready = request("version").then((current) => { version = current; }).catch(() => {});
  window.adtraNative = Object.freeze({ request, ready });
  const platform = { versionName: () => version.name, versionCode: () => version.code };
  for (const method of ["careInfo", "careFreeRam", "careCleanOwn", "careScan", "careTrash", "careTrashList",
    "careRestore", "careEmptyTrash", "careClearAllCaches", "careAskAllFiles", "careSetAuto", "careSecurity",
    "careNotify", "careAskNotify", "careOpenApp", "careOpenSettings", "careSetMode", "careLog",
    "saveFile", "setWidget", "openExternal"]) {
    platform[method] = (...values) => request(method, { values }).catch(() => null);
  }
  window.ADTRAPhone = Object.freeze(platform);
})();
