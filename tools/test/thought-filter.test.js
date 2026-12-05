const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.resolve(__dirname, '..', '..');
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('  FAIL: ' + n); } }
const sandbox = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/thought-filter.js'), 'utf8'), sandbox);
const F = sandbox.window.ninoThoughtFilter;
const codes = (r) => r.map(x => x.code);
const GOOD = 'ผู้ใช้ดูเศร้าและอยากให้เราอยู่ใกล้ๆ ฉันรู้สึกว่าค่านิยมเรื่องความซื่อสัตย์ถูกแตะ ทางเลือกแรกคือถอยออกไป ทางที่สองคือเข้าไปนั่งข้างเขา ทางที่สองให้ผลดีกว่าในระยะยาว\nส่ง: นั่งลงข้างเขาเงียบๆ น้ำเสียงอ่อนลง';

console.log('== thought filter');
ok(codes(F.analyze('')).join() === 'empty', 'empty text gives one empty note');
ok(codes(F.analyze(GOOD)).length === 0, 'a well-formed note with a decision line is clean');
ok(codes(F.analyze('ทดสอบ\nส่ง: ตอบสั้นๆ')).indexOf('short') >= 0, 'short note is flagged as short');
ok(codes(F.analyze(GOOD + '\nfunction ทำงาน() { console.log(1) }')).indexOf('code') >= 0, 'javascript in a note is flagged');
ok(codes(F.analyze(GOOD + '\n```html\n<p>x</p>\n```')).indexOf('fence') >= 0, 'code fence is flagged');
ok(codes(F.analyze(GOOD + '\n<div>x</div>')).indexOf('html') >= 0, 'html tags are flagged as info');
ok(codes(F.analyze(GOOD.replace('ส่ง:', 'ตัดสิน:'))).indexOf('no-decision') >= 0, 'missing decision line is flagged');
const hedge = GOOD + '\n' + 'อาจจะ บางที ไม่แน่ใจ สงสัย อาจจะ บางที'.repeat(1);
ok(codes(F.analyze(hedge)).indexOf('hedging') >= 0, 'heavy hedging is flagged');
const echo = GOOD + '\nผู้ใช้ถามว่า A ผู้ใช้ถามว่า B ตามที่ผู้ใช้บอก C';
ok(codes(F.analyze(echo)).indexOf('echo') >= 0, 'echoing the user question is flagged');
const rep = GOOD + '\nประโยคนี้ซ้ำกันหลายรอบมากจริงๆ\nประโยคนี้ซ้ำกันหลายรอบมากจริงๆ\nประโยคนี้ซ้ำกันหลายรอบมากจริงๆ';
ok(codes(F.analyze(rep)).indexOf('repeat') >= 0, 'lines repeated three times are flagged');
ok(F.analyze(null)[0].code === 'empty', 'null input is handled');
console.log('passed ' + pass + ', failed ' + fail);
process.exit(fail ? 1 : 0);
