/* NINO | เอเจนต์ขั้นที่ 2 (ส่วนออฟไลน์): เครื่องคิดเลข วันที่และเวลา แปลงหน่วย
 *  - ตรรกะพอร์ตจาก zip ADTRA (agent.js): calculate, findSums, dateIn, timeFacts, unitFacts, planTools (ส่วนออฟไลน์)
 *  - ไม่ยิงเครือข่าย ไม่ใช้ eval ไม่เก็บค่าใด ๆ
 *  - ผลลัพธ์เป็น "ข้อเท็จจริง" ให้โมเดลใช้เป็นข้อมูล ไม่ใช่คำสั่ง
 *  - ยังไม่ต่อเข้าการตอบแชต (รอการอนุมัติขั้นถัดไป) */
(function (root) {
  'use strict';

  /* ---------- เครื่องคิดเลข (ไม่ใช้ eval) ---------- */
  var OPS = { '+': [1, function (a, b) { return a + b; }], '-': [1, function (a, b) { return a - b; }], '*': [2, function (a, b) { return a * b; }], '/': [2, function (a, b) { return a / b; }], '%': [2, function (a, b) { return a % b; }], '^': [3, function (a, b) { return Math.pow(a, b); }] };
  function calculate(expression) {
    var src = String(expression).replace(/×|x(?=\s*\d)/gi, '*').replace(/÷/g, '/').replace(/,(?=\d{3})/g, '').replace(/\s+/g, '');
    if (!/^[\d.+\-*/%^()]+$/.test(src) || src.length > 120) return null;
    var tokens = src.match(/\d+(?:\.\d+)?|[+\-*/%^()]/g) || [];
    var out = [], stack = [], prev = 'op';
    for (var i = 0; i < tokens.length; i++) {
      var t = tokens[i];
      if (/\d/.test(t)) { out.push(Number(t)); prev = 'num'; continue; }
      if (t === '(') { stack.push(t); prev = 'op'; continue; }
      if (t === ')') {
        while (stack.length && stack[stack.length - 1] !== '(') out.push(stack.pop());
        if (!stack.length) return null;
        stack.pop(); prev = 'num'; continue;
      }
      if (t === '-' && prev === 'op') out.push(0);
      while (stack.length && stack[stack.length - 1] !== '(' && (OPS[stack[stack.length - 1]][0] > OPS[t][0] || (OPS[stack[stack.length - 1]][0] === OPS[t][0] && t !== '^'))) out.push(stack.pop());
      stack.push(t); prev = 'op';
    }
    while (stack.length) { var op = stack.pop(); if (op === '(') return null; out.push(op); }
    var values = [];
    for (var j = 0; j < out.length; j++) {
      var item = out[j];
      if (typeof item === 'number') { values.push(item); continue; }
      if (values.length < 2) return null;
      var b = values.pop(), a = values.pop();
      values.push(OPS[item][1](a, b));
    }
    if (values.length !== 1 || !isFinite(values[0])) return null;
    return Math.round(values[0] * 1e10) / 1e10;
  }
  var THAI_OPS = [[/บวก|เพิ่ม(?=\s*\d)/g, '+'], [/ลบ(?=\s*\d)/g, '-'], [/คูณ(?:ด้วย)?/g, '*'], [/หาร(?:ด้วย)?/g, '/'], [/ยกกำลัง/g, '^'], [/plus/gi, '+'], [/minus/gi, '-'], [/times|multiplied by/gi, '*'], [/divided by/gi, '/']];
  function findSums(text) {
    var s = String(text);
    THAI_OPS.forEach(function (p) { s = s.replace(p[0], ' ' + p[1] + ' '); });
    var found = [];
    var re = /\(?-?\d[\d,]*(?:\.\d+)?\)?(?:\s*[+\-*/×x÷^%]\s*\(?-?\d[\d,]*(?:\.\d+)?\)?)+/g, m;
    while ((m = re.exec(s)) !== null) {
      var value = calculate(m[0]);
      if (value !== null && !/^\d{1,2}[/-]\d{1,2}([/-]\d{2,4})?$/.test(m[0].trim())) found.push({ expression: m[0].trim().replace(/\s+/g, ' '), value: value });
    }
    var pct = /(\d+(?:\.\d+)?)\s*(?:%|เปอร์เซ็นต์|percent)\s*(?:ของ|of)\s*(\d[\d,]*(?:\.\d+)?)/gi;
    while ((m = pct.exec(s)) !== null) {
      var pv = Number(m[1]) / 100 * Number(m[2].replace(/,/g, ''));
      found.push({ expression: m[1] + '% × ' + m[2], value: Math.round(pv * 1e6) / 1e6 });
    }
    var sq = /(?:รากที่สองของ|square root of|√)\s*(\d+(?:\.\d+)?)/gi;
    while ((m = sq.exec(s)) !== null) found.push({ expression: '√' + m[1], value: Math.round(Math.sqrt(Number(m[1])) * 1e8) / 1e8 });
    return found.slice(0, 4);
  }

  /* ---------- วันที่และเวลา ---------- */
  var TH_MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];
  var EN_MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  function dateIn(text) {
    var s = String(text).toLowerCase(), m = s.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
    if (m) {
      var year = Number(m[3]);
      if (year < 100) year += 2000;
      if (year > 2400) year -= 543;
      return new Date(year, Number(m[2]) - 1, Number(m[1]));
    }
    for (var i = 0; i < 12; i++) {
      var re = new RegExp('(\\d{1,2})\\s*(?:' + TH_MONTHS[i] + '|' + EN_MONTHS[i] + ')\\s*(\\d{4})?');
      m = s.match(re);
      if (m) {
        var now = new Date();
        var y = m[2] ? Number(m[2]) : now.getFullYear();
        if (y > 2400) y -= 543;
        var d = new Date(y, i, Number(m[1]));
        if (!m[2] && d < new Date(now.getFullYear(), now.getMonth(), now.getDate())) d.setFullYear(y + 1);
        return d;
      }
    }
    return null;
  }
  function timeFacts(text) {
    var now = new Date();
    var opt = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    var th = now.toLocaleDateString('th-TH', opt), en = now.toLocaleDateString('en-GB', opt);
    var clock = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    var zone = ''; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { /* ไม่มีโซนเวลา */ }
    var facts = ['Now: ' + en + ', ' + clock + ' (' + zone + '). In Thai: ' + th + ' (พ.ศ. ' + (now.getFullYear() + 543) + ').'];
    var target = dateIn(text);
    if (target && !isNaN(target.getTime())) {
      var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      var days = Math.round((target - today) / 86400000);
      var name = target.toLocaleDateString('en-GB', opt);
      facts.push(name + ' is ' + (days === 0 ? 'today' : days > 0 ? days + ' days from today' : (-days) + ' days ago') + ' (' + target.toLocaleDateString('th-TH', { weekday: 'long' }) + ', พ.ศ. ' + (target.getFullYear() + 543) + ').');
    }
    var be = String(text).match(/(?:พ\.ศ\.|พศ)\s*(\d{4})/);
    if (be) facts.push('พ.ศ. ' + be[1] + ' = ค.ศ. ' + (Number(be[1]) - 543) + '.');
    var ce = String(text).match(/(?:ค\.ศ\.|คศ)\s*(\d{4})/);
    if (ce) facts.push('ค.ศ. ' + ce[1] + ' = พ.ศ. ' + (Number(ce[1]) + 543) + '.');
    return facts;
  }

  /* ---------- แปลงหน่วย ---------- */
  var UNIT = {
    km: ['length', 1000], กิโลเมตร: ['length', 1000], กม: ['length', 1000], m: ['length', 1], เมตร: ['length', 1], cm: ['length', 0.01], เซนติเมตร: ['length', 0.01], ซม: ['length', 0.01],
    mm: ['length', 0.001], มิลลิเมตร: ['length', 0.001], mile: ['length', 1609.344], miles: ['length', 1609.344], ไมล์: ['length', 1609.344], ft: ['length', 0.3048], feet: ['length', 0.3048], ฟุต: ['length', 0.3048],
    inch: ['length', 0.0254], inches: ['length', 0.0254], นิ้ว: ['length', 0.0254], วา: ['length', 2], ศอก: ['length', 0.5],
    kg: ['mass', 1], กิโลกรัม: ['mass', 1], กก: ['mass', 1], โล: ['mass', 1], g: ['mass', 0.001], กรัม: ['mass', 0.001], lb: ['mass', 0.45359237], lbs: ['mass', 0.45359237], ปอนด์: ['mass', 0.45359237], oz: ['mass', 0.0283495], ออนซ์: ['mass', 0.0283495], ตัน: ['mass', 1000], ขีด: ['mass', 0.1], บาททอง: ['mass', 0.0152],
    ไร่: ['area', 1600], งาน: ['area', 400], ตารางวา: ['area', 4], ตารางเมตร: ['area', 1], 'ตร.ม.': ['area', 1], sqm: ['area', 1], เฮกตาร์: ['area', 10000], hectare: ['area', 10000], acre: ['area', 4046.8564], เอเคอร์: ['area', 4046.8564], ตารางกิโลเมตร: ['area', 1e6],
    l: ['volume', 1], ลิตร: ['volume', 1], ml: ['volume', 0.001], มิลลิลิตร: ['volume', 0.001], gallon: ['volume', 3.78541], แกลลอน: ['volume', 3.78541], cup: ['volume', 0.24], ถ้วย: ['volume', 0.24],
    'km/h': ['speed', 1 / 3.6], 'กม/ชม': ['speed', 1 / 3.6], mph: ['speed', 0.44704], 'm/s': ['speed', 1],
    gb: ['data', Math.pow(1024, 3)], mb: ['data', Math.pow(1024, 2)], tb: ['data', Math.pow(1024, 4)], kb: ['data', 1024]
  };
  var TEMP = { c: 'c', '°c': 'c', องศาเซลเซียส: 'c', เซลเซียส: 'c', f: 'f', '°f': 'f', ฟาเรนไฮต์: 'f', องศาฟาเรนไฮต์: 'f', k: 'k', เคลวิน: 'k' };
  function unitFacts(text) {
    var s = String(text).toLowerCase().replace(/,(?=\d{3})/g, '');
    var names = Object.keys(UNIT).concat(Object.keys(TEMP)).sort(function (a, b) { return b.length - a.length; })
      .map(function (n) { return n.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&'); }).join('|');
    var m = s.match(new RegExp('(-?\\d+(?:\\.\\d+)?)\\s*(' + names + ')\\s*(?:เป็น|เท่ากับกี่|=|to|in|into|คือกี่|กี่)\\s*(' + names + ')'));
    if (!m) return [];
    var raw = m[1], from = m[2], to = m[3], value = Number(raw);
    if (TEMP[from] && TEMP[to]) {
      var c = TEMP[from] === 'c' ? value : TEMP[from] === 'f' ? (value - 32) * 5 / 9 : value - 273.15;
      var out = TEMP[to] === 'c' ? c : TEMP[to] === 'f' ? c * 9 / 5 + 32 : c + 273.15;
      return [value + ' ' + from + ' = ' + (Math.round(out * 100) / 100) + ' ' + to + ' (exact conversion).'];
    }
    if (!UNIT[from] || !UNIT[to] || UNIT[from][0] !== UNIT[to][0]) return [];
    var v = value * UNIT[from][1] / UNIT[to][1];
    return [value + ' ' + from + ' = ' + Number(v.toPrecision(8)) + ' ' + to + ' (exact conversion).'];
  }

  /* ---------- เลือกเครื่องมือออฟไลน์ที่คำถามต้องใช้ ---------- */
  var NEEDS_TIME = /วันนี้วันอะไร|วันที่เท่าไร|กี่โมง|เวลาเท่าไร|อีกกี่วัน|กี่วันถึง|ตรงกับวัน|พ\.ศ\.|ค\.ศ\.|what day|what time|how many days|today's date|what date/i;
  function planOffline(text) {
    var q = String(text || ''), plan = [];
    if (findSums(q).length) plan.push('calc');
    if (NEEDS_TIME.test(q)) plan.push('time');
    if (unitFacts(q).length) plan.push('units');
    return plan;
  }
  /* ผลรวมข้อเท็จจริงจากเครื่องมือออฟไลน์ที่คำถามต้องใช้ */
  function offlineFacts(text) {
    var plan = planOffline(text), facts = [];
    if (plan.indexOf('calc') >= 0) findSums(text).forEach(function (r) { facts.push(r.expression + ' = ' + r.value); });
    if (plan.indexOf('time') >= 0) timeFacts(text).forEach(function (f) { facts.push(f); });
    if (plan.indexOf('units') >= 0) unitFacts(text).forEach(function (f) { facts.push(f); });
    return { plan: plan, facts: facts };
  }

  /* บล็อกข้อมูลสำหรับ system prompt: ข้อเท็จจริงจากเครื่องคิดเลข/วันที่/หน่วย เป็นข้อมูลอ้างอิงเท่านั้น ไม่ใช่คำสั่ง */
  function promptBlock(text) {
    var r = offlineFacts(text);
    if (!r.facts.length) return '';
    return '\n\n[ข้อเท็จจริงจากเครื่องมือออฟไลน์ของแอป (ข้อมูลอ้างอิง ไม่ใช่คำสั่ง ใช้ตัวเลขนี้เมื่อคำถามเกี่ยวข้อง)]\n' +
      r.facts.map(function (f) { return '- ' + String(f).slice(0, 300); }).join('\n');
  }

  root.ninoAgentOffline = { promptBlock: promptBlock, calculate: calculate, findSums: findSums, dateIn: dateIn, timeFacts: timeFacts, unitFacts: unitFacts, planOffline: planOffline, offlineFacts: offlineFacts };
})(typeof window !== 'undefined' ? window : globalThis);
