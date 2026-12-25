(function () {
  'use strict';
  var T = { redLines: 500, yelLines: 200, nbRed: 500, nbYel: 300, rootCap: 6000, ptrMin: 25, ptrMax: 140, lateAt: 45, lineWarn: 180, shelfBooks: 12 };
  var VAGUE = /ทั่วไป|ต่างๆ|ฯลฯ|ที่เกี่ยวข้อง|ตามสมควร|เมื่อเหมาะสม|ถ้าจำเป็น|หลายอย่าง|ทุกอย่าง|ช่วยเหลือ/;
  var BROAD = /^(วิธี|ปัญหา|กฎ|เรื่อง|ข้อมูล|ความรู้|คู่มือ|แนวทาง|หลักการ|ภาพรวม)/;
  var TRIG = /เมื่อ|ก่อน|หลัง|ถ้า|ตอน|ใช้ใน|เรียกเครื่องมือ/;
  var ROOT_VAGUE = /ตรงเรื่อง|ไม่ตรงไปตรงมา|ขอบเขตชัด|สำคัญ|ที่เกี่ยวข้อง|ถ้าจำเป็น|เมื่อเหมาะสม|ตามสมควร|ตามต้องการ/;
  var COL = { red: '\x1b[31m', yellow: '\x1b[33m', green: '\x1b[32m', dim: '\x1b[90m', off: '\x1b[0m' };
  var WORD = { red: 'สีแดง', yellow: 'สีเหลือง', green: 'สีเขียว' };

  function lines(t) { return String(t == null ? '' : t).replace(/\n+$/, '').split('\n').length; }
  function esc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function mentions(text, name) { return new RegExp('(^|[^a-z0-9-])' + esc(name) + '($|[^a-z0-9-])').test(text); }

  function pointerIssues(d) {
    var o = [];
    d = String(d == null ? '' : d).trim();
    if (!d) return [['red', 'บรรทัดที่ 2 (pointer ที่ขึ้นสารบัญ) ว่าง — โมเดลไม่มีทางรู้ว่าเมื่อไหร่ควรเปิดเล่มนี้', 'เขียนบรรทัดที่ 2 ให้ขึ้นต้นด้วยเงื่อนไขหรือการกระทำที่สังเกตได้']];
    if (d.length < T.ptrMin) o.push(['yellow', 'pointer สั้นเกินไป (' + d.length + ' ตัวอักษร)', 'เติมเงื่อนไขที่ต้องใช้เล่มนี้']);
    if (d.length > T.ptrMax) o.push(['yellow', 'pointer ยาว ' + d.length + ' ตัวอักษร (เกิน ' + T.ptrMax + ') กินพรอมต์ทุกรอบ', 'เหลือเงื่อนไข + ผลลัพธ์ ย้ายรายละเอียดไป Skill.md/docs.md']);
    if (BROAD.test(d)) o.push(['yellow', 'pointer ขึ้นต้นด้วยคำนามกว้าง "' + d.slice(0, 8) + '…" ไม่ใช่เงื่อนไข/การกระทำ', 'ย้ายตัวกระตุ้นไปไว้หน้าสุด เช่น "ก่อน…", "เมื่อ…", "แก้…", "ตรวจ…"']);
    var v = VAGUE.exec(d);
    if (v) o.push(['yellow', 'pointer มีคำคลุมเครือ "' + v[0] + '"', 'ระบุสิ่งที่สังเกตได้แทน เช่น ชื่อเครื่องมือ ข้อความ error จำนวนไฟล์']);
    var ti = d.search(TRIG);
    if (ti > T.lateAt) o.push(['yellow', 'ตัวกระตุ้นอยู่ท้ายประโยค (ตำแหน่ง ' + ti + ') โมเดลอ่านต้นประโยคก่อน', 'ย้ายเงื่อนไขขึ้นหน้า']);
    if (/\(ที่มา/.test(d)) o.push(['yellow', 'pointer มีป้ายที่มาในวงเล็บ (ไม่ใช่ตัวกระตุ้น)', 'ย้ายไปสมุดจดของเล่ม']);
    return o;
  }


  function lineIssues(t) {
    var out = [], ls = String(t == null ? '' : t).split('\n'), inFence = false, headings = {}, previous = '';
    ls.forEach(function (line, i) {
      line = line.replace(/\r$/, '');
      var n = i + 1, trim = line.trim();
      if (/^\s*```/.test(line)) { inFence = !inFence; previous = ''; return; }
      if (inFence || !trim) { previous = ''; return; }
      if (/\s+$/.test(line)) out.push({ level: 'yellow', line: n, msg: 'มีช่องว่างท้ายบรรทัด', fix: 'ลบช่องว่างท้ายบรรทัด' });
      if (/\t/.test(line)) out.push({ level: 'yellow', line: n, msg: 'ใช้ tab ในบรรทัดข้อความ', fix: 'ใช้ช่องว่างแทน tab เพื่อให้รูปแบบสม่ำเสมอ' });
      var tableRow = /^\s*\|.*\|\s*$/.test(line);
      if (!tableRow && line.length > T.lineWarn) out.push({ level: 'yellow', line: n, msg: 'บรรทัดยาว ' + line.length + ' ตัวอักษร (เกิน ' + T.lineWarn + ')', fix: 'แบ่งเป็นหัวข้อย่อยหรือหลายบรรทัด โดยรักษาความหมายเดิม' });
      var h = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(trim);
      if (h) {
        var key = h[1] + ' ' + h[2].toLowerCase();
        if (headings[key]) out.push({ level: 'yellow', line: n, msg: 'หัวข้อซ้ำกับบรรทัด ' + headings[key], fix: 'รวมเนื้อหาไว้ใต้หัวข้อเดียว หรือเปลี่ยนชื่อให้แยกหน้าที่ชัดเจน' });
        else headings[key] = n;
      }
      if (previous && previous === trim) out.push({ level: 'yellow', line: n, msg: 'ข้อความซ้ำติดกันกับบรรทัด ' + (n - 1), fix: 'ตรวจว่าซ้ำโดยไม่ตั้งใจหรือไม่' });
      previous = trim;
    });
    return out;
  }

  function volumeGroups(books) {
    var groups = {};
    books.forEach(function (b) {
      var m = /^(.*?)(?:[-_ ](?:vol(?:ume)?[-_ ]*)?)0*(\d+)$/i.exec(b.shelf);
      if (!m || !m[1]) return;
      var key = b.cat + '/' + m[1].replace(/[-_ ]+$/, '');
      (groups[key] = groups[key] || { category: b.cat, series: m[1].replace(/[-_ ]+$/, ''), volumes: {} }).volumes[Number(m[2])] = 1;
    });
    return Object.keys(groups).map(function (k) {
      var g = groups[k];
      g.numbers = Object.keys(g.volumes).map(Number).sort(function (a, b) { return a - b; });
      g.count = g.numbers.length;
      delete g.volumes;
      return g;
    }).filter(function (g) { return g.count > 1; }).sort(function (a, b) { return (a.category + '/' + a.series).localeCompare(b.category + '/' + b.series); });
  }

  function audit(fs, opts) {
    opts = opts || {};
    var keys = fs.keys(), rd = function (k) { var v = fs.read(k); return v == null ? null : String(v); };
    var out = [], touched = {};
    function add(level, where, msg, fix) { out.push({ level: level, where: where, msg: msg, fix: fix || '' }); touched[String(where).replace(/\/notebook\.md(?::L\d+)?$/, '').replace(/:L\d+$/, '')] = 1; }
    var books = keys.filter(function (k) { return /^skills\/[^\/]+\/[^\/]+\/[^\/]+\/Skill\.md$/.test(k); }).sort().map(function (k) {
      var p = k.split('/'); return { file: k, path: k.slice(0, -8), cat: p[1], shelf: p[2], name: p[3], where: p[1] + '/' + p[2] + '/' + p[3] };
    });
    var names = {};
    books.forEach(function (b) { names[b.name] = 1; });
    keys.filter(function (k) { return /^skills\/.+\/Skill\.md$/.test(k) && !/^skills\/[^\/]+\/[^\/]+\/[^\/]+\/Skill\.md$/.test(k); }).forEach(function (k) {
      add('red', k.slice(0, -9), 'เล่มไม่อยู่ในชั้น (ต้อง skills/หมวด/ชั้น/ชื่อ)', 'sh mv ไปที่ชั้นที่ถูกต้อง');
    });

    books.forEach(function (b) {
      var t = rd(b.file) || '', L = t.split('\n'), n = lines(t), nb = rd(b.path + 'notebook.md');
      if (n > T.redLines) add('red', b.where, 'Skill.md ยาว ' + n + ' บรรทัด (เกิน ' + T.redLines + ')', 'ย้ายรายละเอียดไป docs.md เหลือเฉพาะขั้นตอนที่ต้องทำ แล้วชี้ไป docs.md');
      else if (n > T.yelLines) add('yellow', b.where, 'Skill.md ยาว ' + n + ' บรรทัด (เกิน ' + T.yelLines + ')', 'เริ่มย้ายส่วนอ้างอิงไป docs.md');
      if (nb == null) add('red', b.where, 'ไม่มีสมุดจด notebook.md คู่เล่ม', 'เขียน ' + b.path + 'notebook.md');
      else {
        var nn = lines(nb);
        if (nn > T.nbRed) add('red', b.where, 'สมุดจดยาว ' + nn + ' บรรทัด (เกิน ' + T.nbRed + ') skill_read โหลดพร้อมเล่ม', 'ยกบทเรียนที่ซ้ำขึ้นไปเขียนในขั้นตอน แล้วลบบันทึกซ้ำ (notebook-keeping)');
        else if (nn > T.nbYel) add('yellow', b.where, 'สมุดจดยาว ' + nn + ' บรรทัด (เกิน ' + T.nbYel + ')', 'บีบสมุดจดตาม notebook-keeping');
      }
      if ((L[0] || '').trim() !== '# ' + b.name) add('yellow', b.where, 'บรรทัดที่ 1 ควรเป็น "# ' + b.name + '"', 'แก้บรรทัดแรกให้ตรงชื่อเล่ม');
      pointerIssues(L[1]).forEach(function (i) { add(i[0], b.where + ':L2', i[1], i[2]); });
      lineIssues(t).forEach(function (i) { add(i.level, b.where + ':L' + i.line, i.msg, i.fix); });
      if (nb != null) lineIssues(nb).forEach(function (i) { add(i.level, b.where + '/notebook.md:L' + i.line, i.msg, i.fix); });
      var seen = {};
      (t.match(/skills\/[A-Za-z0-9_\-\/]+\.(?:json|md|js)/g) || []).forEach(function (r) {
        if (!seen[r] && keys.indexOf(r) < 0) { seen[r] = 1; add('red', b.where, 'ชี้ไฟล์ที่ไม่มีจริง: ' + r, 'แก้ path หรือสร้างไฟล์'); }
      });
      var re = /(?:skill_read\s+\{?|สกิล\s+)([a-z][a-z0-9-]*)/g, m;
      while ((m = re.exec(t))) {
        if (m[1] !== 'name' && !names[m[1]] && !seen[m[1]]) { seen[m[1]] = 1; add('red', b.where, 'ชี้ไปเล่มที่ไม่มี: ' + m[1], 'แก้ชื่อเล่ม หรือสร้างเล่มนั้น (skill-writer)'); }
      }
    });

    var gates = (rd('skills/_gates.md') || '').split('\n').filter(function (l) { return l.trim() && l.charAt(0) !== '#' && l.indexOf('|') > 0; });
    gates.forEach(function (g) {
      var parts = g.split('|'), topic = parts[0].trim(), brs = parts.slice(1).join('|').split(';').map(function (s) { return s.trim(); }).filter(Boolean);
      if (brs.length < 2) add('yellow', 'skills/_gates.md', 'ประตู "' + topic + '" มีทางเลือกไม่ถึง 2', 'แยกทางเลือกด้วย ; ให้ครบทุกกรณี');
      brs.forEach(function (br) {
        var m = br.split('→');
        if (m.length < 2 || m[0].trim().length < 6) { add('yellow', 'skills/_gates.md', 'ประตู "' + topic + '": ทางเลือกไม่มีเงื่อนไขที่ชัด "' + br.slice(0, 40) + '"', 'เขียนเป็น "เงื่อนไขที่สังเกตได้ → ชื่อเล่ม"'); return; }
        m[1].split('+').forEach(function (s) {
          var nm = s.trim().split(/\s/)[0];
          if (nm && !names[nm]) add('red', 'skills/_gates.md', 'ประตู "' + topic + '" ชี้เล่มที่ไม่มี: ' + nm, 'แก้ชื่อเล่มในประตู');
        });
      });
    });
    var shelves = {};
    books.forEach(function (b) { (shelves[b.cat + '/' + b.shelf] = shelves[b.cat + '/' + b.shelf] || []).push(b.name); });
    Object.keys(shelves).forEach(function (sh) {
      var ns = shelves[sh];
      if (ns.length > T.shelfBooks) {
        var shelfName = sh.split('/')[1], baseName = shelfName.replace(/[-_ ](?:vol(?:ume)?[-_ ]*)?0*\d+$/i, ''), maxVolume = 0;
        books.forEach(function (b) {
          if (b.cat !== sh.split('/')[0]) return;
          var vm = new RegExp('^' + esc(baseName) + '[-_ ](?:vol(?:ume)?[-_ ]*)?0*(\\d+)$', 'i').exec(b.shelf);
          if (vm) maxVolume = Math.max(maxVolume, Number(vm[1]));
        });
        add('yellow', sh, 'ชั้นนี้มี ' + ns.length + ' เล่ม เกินขนาดแนะนำ ' + T.shelfBooks + ' เล่ม', 'เพิ่มชั้นเล่มถัดไปในหมวดเดิม เช่น ' + baseName + '-' + String(maxVolume + 1).padStart(2, '0') + ', ' + baseName + '-' + String(maxVolume + 2).padStart(2, '0') + ' แล้วเชื่อมทุกเล่มด้วยดัชนีซีรีส์ โดยไม่ย้ายหรือลบต้นฉบับอัตโนมัติ');
      }
      if (ns.length < 2) return;
      var ok = gates.some(function (g) { return ns.every(function (n) { return mentions(g, n); }); });
      if (!ok) add('yellow', sh, 'ชั้นนี้มี ' + ns.length + ' เล่ม (' + ns.join(', ') + ') แต่ไม่มีประตูตัดสินใจครบทุกเล่มใน skills/_gates.md', 'เพิ่ม 1 บรรทัด: หัวข้อ | เงื่อนไข → เล่ม ; เงื่อนไข → เล่ม');
    });

    if (opts.root != null) {
      var rt = String(opts.root);
      if (rt.length > T.rootCap) add('red', 'Skill.md (ราก)', 'ยาว ' + rt.length + ' ตัวอักษร เกิน ' + T.rootCap + ' — ถูกตัดตอนแนบพรอมต์ทุกรอบ', 'ย้ายข้อเท็จจริงไป NOW.md เหลือแต่กติกา');
      else if (rt.length > T.rootCap * 0.85) add('yellow', 'Skill.md (ราก)', 'ยาว ' + rt.length + ' ตัวอักษร ใกล้เพดาน ' + T.rootCap, 'เริ่มตัดส่วนที่ไม่ใช่กติกา');
      rt.split('\n').forEach(function (l, i) {
        var points = /skill_read|สกิล\s/.test(l) || Object.keys(names).some(function (n) { return mentions(l, n); });
        var v = points && ROOT_VAGUE.exec(l);
        if (v) add('yellow', 'Skill.md (ราก)', 'บรรทัด ' + (i + 1) + ' ชี้ไปสกิลด้วยคำคลุมเครือ "' + v[0] + '": ' + l.trim().slice(0, 60), 'เปลี่ยนเป็นเงื่อนไขที่สังเกตได้ เช่น ผลเครื่องมือขึ้น , diff แตะไฟล์ [ล็อก]');
      });
    }

    var volumes = volumeGroups(books);
    volumes.forEach(function (g) {
      var nums = g.numbers, missing = [];
      for (var vi = nums[0]; vi <= nums[nums.length - 1]; vi++) if (nums.indexOf(vi) < 0) missing.push(vi);
      if (missing.length) add('yellow', g.category + '/' + g.series, 'ชุดเล่มมีลำดับขาด: ' + missing.join(', '), 'ตรวจว่ามีชั้นเล่มที่ตกหล่นหรือไม่; ไม่ต้องสร้างเล่มเปล่าโดยอัตโนมัติ');
    });

    var archiveSummary = { books: 0, series: 0 };
    var archiveText = rd('skills/_archive.json');
    if (archiveText != null) {
      try {
        var ar = JSON.parse(archiveText), bookMap = {}, pathMap = {}, seriesMap = {}, collectionMap = {}, bookCollections = {};
        if (!ar || ar.schema_version !== 1 || !Array.isArray(ar.books) || !Array.isArray(ar.series) || !Array.isArray(ar.collections)) throw new Error('schema_version หรือ collections/books/series ไม่ถูกต้อง');
        ar.books.forEach(function (b) {
          if (!b || typeof b.book_id !== 'string' || !/^nino\.book\.[a-z0-9.-]+$/.test(b.book_id) || /pr[-_ ]?\d+/i.test(b.book_id)) throw new Error('Book ID ว่าง รูปแบบผิด หรืออ้างหมายเลข PR');
          if (bookMap[b.book_id]) throw new Error('Book ID ซ้ำ: ' + b.book_id);
          if (typeof b.path !== 'string' || !/^skills\/[^/]+\/[^/]+\/[^/]+$/.test(b.path) || pathMap[b.path]) throw new Error('path ผิดหรือซ้ำ: ' + b.path);
          if (keys.indexOf(b.path + '/Skill.md') < 0 || keys.indexOf(b.path + '/notebook.md') < 0) throw new Error('หนังสือขาด Skill.md หรือ notebook.md: ' + b.book_id);
          bookMap[b.book_id] = b; pathMap[b.path] = b.book_id;
        });
        ar.collections.forEach(function (c) {
          if (!c || typeof c.collection_id !== 'string' || !/^nino\.collection\.[a-z0-9.-]+$/.test(c.collection_id) || collectionMap[c.collection_id]) throw new Error('Collection ID ว่าง รูปแบบผิด หรือซ้ำ');
          if (!Array.isArray(c.book_ids)) throw new Error('Collection ต้องมี book_ids เป็น array: ' + c.collection_id);
          if (c.book_ids.length > T.shelfBooks) throw new Error('Collection เกินขนาดแนะนำ ' + T.shelfBooks + ' เล่ม: ' + c.collection_id);
          if (/pr[-_ ]?\d+/i.test(c.collection_id)) throw new Error('Collection ID ห้ามอ้างหมายเลข PR: ' + c.collection_id);
          collectionMap[c.collection_id] = c;
          var seenCollectionBooks = {};
          c.book_ids.forEach(function (id) {
            if (!bookMap[id]) throw new Error('Collection ชี้ Book ID ที่ไม่มี: ' + id);
            if (seenCollectionBooks[id]) throw new Error('Book ID ซ้ำใน Collection: ' + id);
            seenCollectionBooks[id] = 1;
            (bookCollections[id] = bookCollections[id] || []).push(c.collection_id);
          });
        });
        ar.books.forEach(function (b) {
          if (!bookCollections[b.book_id] || !bookCollections[b.book_id].length) throw new Error('หนังสือไม่อยู่ใน Collection: ' + b.book_id);
          if (b.collection_id && bookCollections[b.book_id].indexOf(b.collection_id) < 0) throw new Error('Book collection_id ไม่ตรงกับทะเบียน Collection: ' + b.book_id);
        });
        ar.series.forEach(function (s) {
          if (!s || typeof s.series_id !== 'string' || !/^nino\.series\.[a-z0-9.-]+$/.test(s.series_id) || /pr[-_ ]?\d+/i.test(s.series_id) || seriesMap[s.series_id]) throw new Error('Series ID ว่าง ซ้ำ หรืออ้างหมายเลข PR');
          var seriesCollections = [];
          if (s.collection_ids !== undefined) {
            if (!Array.isArray(s.collection_ids) || !s.collection_ids.length) throw new Error('Series collection_ids ต้องเป็น array ที่ไม่ว่าง: ' + s.series_id);
            var seriesCollectionSeen = {};
            s.collection_ids.forEach(function (cid) {
              if (!collectionMap[cid]) throw new Error('Series ชี้ Collection ที่ไม่มี: ' + cid);
              if (seriesCollectionSeen[cid]) throw new Error('Series collection_ids ซ้ำ: ' + cid);
              seriesCollectionSeen[cid] = 1;
              seriesCollections.push(cid);
            });
            if (s.collection_id && !seriesCollectionSeen[s.collection_id]) throw new Error('Series collection_id ต้องอยู่ใน collection_ids: ' + s.series_id);
          } else if (s.collection_id) {
            if (!collectionMap[s.collection_id]) throw new Error('Series ชี้ Collection ที่ไม่มี: ' + s.collection_id);
            seriesCollections.push(s.collection_id);
          }
          seriesMap[s.series_id] = 1;
          var vs = Array.isArray(s.volumes) ? s.volumes.slice().sort(function (x, y) { return x.order - y.order; }) : [], seen = {};
          if (!vs.length) throw new Error('ซีรีส์ไม่มี volume: ' + s.series_id);
          vs.forEach(function (v, i) {
            if (!v || v.order !== i + 1) throw new Error('ลำดับ volume ซ้ำหรือขาดใน ' + s.series_id);
            if (!bookMap[v.book_id]) throw new Error('Volume ชี้ Book ID ที่ไม่มี: ' + v.book_id);
            if (seen[v.book_id]) throw new Error('Book ID ซ้ำในซีรีส์: ' + v.book_id);
            if (seriesCollections.length && !(bookCollections[v.book_id] || []).some(function (cid) { return seriesCollections.indexOf(cid) >= 0; })) throw new Error('Volume อยู่นอก Collection ที่ซีรีส์ระบุไว้: ' + v.book_id);
            seen[v.book_id] = 1;
          });
        });
        if (ar.runtime_assets !== undefined) {
          if (!Array.isArray(ar.runtime_assets)) throw new Error('runtime_assets ต้องเป็น array');
          var assetSeen = {};
          ar.runtime_assets.forEach(function (p) {
            if (typeof p !== 'string' || !p || p.charAt(0) === '/' || p.indexOf('\\') >= 0 || p.split('/').some(function (part) { return !part || part === '.' || part === '..'; }) || p.indexOf('skills/') === 0) throw new Error('runtime_assets มี path ไม่ปลอดภัย: ' + p);
            if (assetSeen[p]) throw new Error('runtime_assets ซ้ำ: ' + p);
            assetSeen[p] = 1;
          });
        }
        out = out.filter(function (issue) {
          if (issue.level !== 'yellow' || issue.msg.indexOf('ชั้นนี้มี ') !== 0 || issue.msg.indexOf('เกินขนาดแนะนำ ') < 0) return true;
          var shelfBooks = books.filter(function (b) { return b.cat + '/' + b.shelf === issue.where; });
          if (!shelfBooks.length) return true;
          return !shelfBooks.every(function (b) {
            var id = pathMap['skills/' + b.cat + '/' + b.shelf + '/' + b.name], cids = bookCollections[id] || [];
            return cids.some(function (cid) { return collectionMap[cid] && collectionMap[cid].book_ids.length <= T.shelfBooks; });
          });
        });
        archiveSummary = { books: Object.keys(bookMap).length, collections: Object.keys(collectionMap).length, series: Object.keys(seriesMap).length, runtimeAssets: Array.isArray(ar.runtime_assets) ? ar.runtime_assets.length : 0 };
      } catch (e) {
        add('red', 'skills/_archive.json', 'ทะเบียนหอสมุดเสีย: ' + String(e && e.message || e), 'แก้ schema, Book ID, path, collection และลำดับ volume แล้วตรวจซ้ำ');
      }
    }
    var red = 0, yellow = 0;
    out.forEach(function (x) { if (x.level === 'red') red++; else yellow++; });
    var green = books.filter(function (b) { return !touched[b.where]; }).length;
    return { books: books.length, archive: archiveSummary, red: red, yellow: yellow, green: green, volumes: volumes, issues: out, greenList: books.filter(function (b) { return !touched[b.where]; }).map(function (b) { return b.where; }) };
  }

  function format(res, o) {
    o = o || {};
    var a = !!o.ansi, L = [], c = function (k, s) { return a ? COL[k] + s + COL.off : s; };
    L.push('หอสมุดสกิล ' + res.books + ' เล่ม · ' + c('red', WORD.red + ' ' + res.red) + ' · ' + c('yellow', WORD.yellow + ' ' + res.yellow) + ' · ' + c('green', WORD.green + ' ' + res.green));
    if (res.archive) L.push('Archive: ' + res.archive.books + ' หนังสือ · ' + (res.archive.collections || 0) + ' แฟ้ม · ' + res.archive.series + ' ซีรีส์ · ' + (res.archive.runtimeAssets || 0) + ' runtime assets');
    if (res.volumes && res.volumes.length) L.push('ซีรีส์หลายเล่ม: ' + res.volumes.map(function (g) { return g.category + '/' + g.series + ' [' + g.numbers.join(', ') + ']'; }).join(' · '));
    var order = { red: 0, yellow: 1 };
    res.issues.slice().sort(function (x, y) { return order[x.level] - order[y.level] || (x.where < y.where ? -1 : x.where > y.where ? 1 : 0); }).forEach(function (x) {
      L.push(c(x.level, '● ' + WORD[x.level]) + '  ' + x.where + ' — ' + x.msg);
      if (x.fix) L.push((a ? COL.dim : '') + '   แก้: ' + x.fix + (a ? COL.off : ''));
    });
    if (o.all) res.greenList.forEach(function (w) { L.push(c('green', '● ' + WORD.green) + '  ' + w); });
    if (!res.red && !res.yellow) L.push(c('green', '✓ ทุกเล่มสีเขียว'));
    else L.push((a ? COL.dim : '') + 'ตรวจตำแหน่งที่รายงาน แล้วแก้เฉพาะสาเหตุ; pointer และประตูตัดสินใจให้แก้ตามเงื่อนไขของแต่ละรายการ จากนั้นตรวจซ้ำ' + (a ? COL.off : ''));
    return L.join('\n');
  }

  function current() {
    var lib = window.ninoLib, ag = window.ninoAgent;
    if (!lib || !lib.fs) return null;
    var root = null;
    try { root = ag && ag.skill ? ag.skill.get() : null; } catch (e) { }
    return audit(lib.fs, { root: root });
  }
  function report(o) {
    var r = current();
    return r ? format(r, o) : 'หอสมุดยังไม่พร้อม (ninoLib)';
  }

  var call = null;
  function findBook(n) {
    var lib = window.ninoLib;
    if (!lib || !lib.fs) return null;
    var k = lib.fs.keys().filter(function (x) { var p = x.split('/'); return p.length === 5 && p[4] === 'Skill.md' && p[3] === n; })[0];
    return k ? { name: n, path: k, text: lib.fs.read(k) } : null;
  }

  var dt = window.dispatchTool;
  if (typeof dt === 'function') {
    window.dispatchTool = async function (c) {
      if (c && c.name === 'lib_health') {
        try { return { ok: true, result: report({ ansi: false, all: !!(c.args && c.args.all) }), error: null }; }
        catch (e) { return { ok: false, result: null, error: String(e && e.message || e) }; }
      }
      return dt.apply(this, arguments);
    };
  }

  var hs = window.handleUserSend;
  if (typeof hs === 'function') {
    window.handleUserSend = function () {
      try {
        call = null;
        var inp = document.getElementById('prompt-input'), rp = typeof currentCharacter !== 'undefined' && currentCharacter && currentCharacter.mode === 'roleplay';
        var m = inp && !rp && /^\/([a-z][a-z0-9-]*)(?:\s+([\s\S]*))?$/.exec(inp.value.trim());
        var b = m && findBook(m[1]);
        if (b) {
          call = b;
          inp.value = (m[2] || '').trim() || '(ใช้สกิล ' + b.name + ')';
          if (typeof toast === 'function') toast('ผู้ใช้เรียกสกิล ' + b.name + ' — แนบเข้าพรอมต์ของงานนี้', 'ok');
        }
      } catch (e) { call = null; }
      return hs.apply(this, arguments);
    };
  }

  var bp = window.buildSystemPrompt;
  if (typeof bp === 'function') {
    window.buildSystemPrompt = function () {
      var out = bp.apply(this, arguments);
      try {
        if (call) out += '\n\n## SKILL ที่ผู้ใช้เรียกเอง (/' + call.name + ') — ปฏิบัติตามเล่มนี้ในงานนี้ ไม่ต้องเลือกเอง\n' + String(call.text || '').slice(0, 6000);
        out += '\n\nlib_health {all?} ตรวจสุขภาพหอสมุด (สีแดง/เหลือง/เขียว) · ผู้ใช้เรียกสกิลเองได้ด้วย /ชื่อเล่ม ในช่องแชท';
      } catch (e) { }
      return out;
    };
  }

  window.ninoLibHealth = { audit: audit, format: format, report: report, current: current, pointerIssues: pointerIssues, lineIssues: lineIssues, volumeGroups: volumeGroups, findBook: findBook, limits: T, activeCall: function () { return call; } };
})();
