const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..');
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/assoc-recall.js'), 'utf8'), sandbox);
const A = sandbox.window.ninoAssoc;
const ep = (id, text, importance) => ({ id, text, importance: importance || 1 });

console.log('== associative recall');
const eps = [
  ep('a', 'เราไปทะเลที่หัวหินด้วยกันตอนหน้าฝน'),
  ep('b', 'เขาให้ของขวัญเป็นเรือไม้ที่หัวหิน'),
  ep('c', 'ทะเลสงบมากวันนั้น เรือไม้ลอยอยู่ไกลๆ'),
  ep('d', 'วันนี้ทำการบ้านคณิตศาสตร์'),
];
const hits = A.recall(eps, 'หัวหิน', { k: 5 });
const ids = hits.map(h => h.ep.id);
ok(ids.indexOf('a') >= 0 && ids.indexOf('b') >= 0, 'direct keyword matches are recalled (hop 1)');
ok(ids.indexOf('c') >= 0 && hits.find(h => h.ep.id === 'c').hops === 2, 'episode sharing two new keywords is reached on hop 2');
ok(ids.indexOf('d') < 0, 'unrelated episode is not recalled');
ok(A.recall(eps, '', { k: 5 }).length === 0, 'empty query gives nothing');
ok(A.recall(eps, 'และ ของ', { k: 5 }).length === 0, 'stopwords only give nothing');
ok(A.recall(eps, 'หัวหิน', { k: 1 }).length === 1, 'k limits the result size');
const keyHi = A.recall([ep('x', 'ฝนตกหนัก', 1), ep('y', 'ฝนตกหนัก', 5)], 'ฝนตก', { k: 2 });
ok(keyHi[0].ep.id === 'y', 'higher importance ranks first among equal matches');
ok(A.recall(null, 'หัวหิน').length === 0, 'missing episode list is handled');
console.log('passed ' + pass + ', failed ' + fail);
process.exit(fail ? 1 : 0);
