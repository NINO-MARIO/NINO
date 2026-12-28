/* คลังเพลงของผู้ใช้ (ไฟล์เสียงที่ผู้ใช้เพิ่มเองจากเครื่อง) เก็บใน IndexedDB ของแอป
   สองตาราง: meta (ชื่อ ระยะเวลา ขนาด วันที่เพิ่ม) และ files (ตัวไฟล์ Blob)
   ไม่มีการดึงเสียงจากเว็บ ทุกไฟล์มาจากการเลือกของผู้ใช้เอง
   API: window.ninoMusicLib.{list, add, get, remove} */
(function () {
    'use strict';
    var DB = 'nino-music-lib', VER = 1, META = 'meta', FILES = 'files';

    function open() {
        return new Promise(function (resolve, reject) {
            var req = indexedDB.open(DB, VER);
            req.onupgradeneeded = function () {
                var db = req.result;
                if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: 'id', autoIncrement: true });
                if (!db.objectStoreNames.contains(FILES)) db.createObjectStore(FILES, { keyPath: 'id' });
            };
            req.onsuccess = function () { resolve(req.result); };
            req.onerror = function () { reject(req.error); };
        });
    }

    /* รันธุรกรรมหนึ่งรายการ คืนค่าที่ request ให้ไว้ */
    function run(stores, mode, work) {
        return open().then(function (db) {
            return new Promise(function (resolve, reject) {
                var t = db.transaction(stores, mode);
                var result;
                try { result = work(t); } catch (e) { db.close(); return reject(e); }
                t.oncomplete = function () { db.close(); resolve(result && result.value !== undefined ? result.value : undefined); };
                t.onerror = function () { db.close(); reject(t.error); };
                t.onabort = function () { db.close(); reject(t.error || new Error('aborted')); };
            });
        });
    }

    function list() {
        return run([META], 'readonly', function (t) {
            var req = t.objectStore(META).getAll();
            var out = { value: undefined };
            req.onsuccess = function () { out.value = req.result.sort(function (a, b) { return b.addedAt - a.addedAt; }); };
            return out;
        });
    }

    function get(id) {
        return run([FILES], 'readonly', function (t) {
            var req = t.objectStore(FILES).get(id);
            var out = { value: undefined };
            req.onsuccess = function () { out.value = req.result ? req.result.blob : null; };
            return out;
        });
    }

    /* ระยะเวลาของไฟล์ (วินาที) อ่านจาก metadata ของเบราว์เซอร์ ถ้าอ่านไม่ได้คืน null */
    function durationOf(file) {
        return new Promise(function (resolve) {
            var url = URL.createObjectURL(file);
            var a = new Audio();
            var done = false;
            function finish(v) { if (done) return; done = true; URL.revokeObjectURL(url); resolve(v); }
            a.preload = 'metadata';
            a.onloadedmetadata = function () { finish(isFinite(a.duration) ? Math.round(a.duration * 10) / 10 : null); };
            a.onerror = function () { finish(null); };
            setTimeout(function () { finish(null); }, 5000);
            a.src = url;
        });
    }

    function add(file) {
        return durationOf(file).then(function (dur) {
            var meta = {
                title: String(file.name || 'ไม่มีชื่อ').replace(/\.[^.]+$/, ''),
                type: file.type || 'audio/*',
                size: file.size,
                duration: dur,
                addedAt: Date.now()
            };
            return run([META, FILES], 'readwrite', function (t) {
                var out = { value: undefined };
                var req = t.objectStore(META).add(meta);
                req.onsuccess = function () {
                    t.objectStore(FILES).put({ id: req.result, blob: file });
                    out.value = req.result;
                };
                return out;
            });
        });
    }

    function remove(id) {
        return run([META, FILES], 'readwrite', function (t) {
            t.objectStore(META).delete(id);
            t.objectStore(FILES).delete(id);
            return { value: undefined };
        });
    }

    window.ninoMusicLib = { list: list, add: add, get: get, remove: remove };
})();
