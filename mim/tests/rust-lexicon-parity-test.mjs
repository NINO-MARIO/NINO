import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { performance } from 'node:perf_hooks';
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const glue=await import(pathToFileURL(path.join(ROOT,'mim/rust-core/mim_rust.mjs')).href);
assert.equal(typeof glue.initSync,'function');
glue.initSync({module:fs.readFileSync(path.join(ROOT,'mim/rust-core/mim_rust_bg.wasm'))});
const sandbox={console};sandbox.globalThis=sandbox;vm.createContext(sandbox);
for(const file of ['mim/engine/00-core.js','mim/engine/35-lexicon.js'])vm.runInContext(fs.readFileSync(path.join(ROOT,file),'utf8'),sandbox,{filename:file});
const NINO=sandbox.NINO, JsLexicon=NINO.Lexicon;
const baseline=new JsLexicon(NINO.BASE_WORDS);
NINO.RustCore=Object.freeze({createLexicon:()=>new glue.RustLexicon()});
const accelerated=new NINO.Lexicon(NINO.BASE_WORDS);
assert.equal(accelerated.rust,null,'Rust lexicon instance must be deferred until a long chunk needs it');
const cases=['ฉันชอบกินข้าว','ฉันชอบแมว','ภาษาไทย','กระต่ายปักกิ่ง','เก่งมาก','ก่้','กำลังทำงาน','NINOรุ่น2','เอกสารไทย123ABC!','คำถามภาษาไทยไม่มีช่องว่าง','คำตอบที่มีเครื่องหมายวรรคตอน, และตัวเลข 12345','abc123def ไทย 42','สวัสดีค่ะ ขอบคุณมาก','คําถามภาษาไทย','🧩ภาษาไทย𠮷','a𠮷b'];
const project=xs=>Array.from(xs,x=>[x.w,x.known]);
const weightCases=[
 ['zero',0,1],
 ['negative',-2,1],
 ['nan',NaN,1],
 ['positive-infinity',Infinity,1],
 ['negative-infinity',-Infinity,1],
 ['numeric-string','7',1],
 ['oversized',Number.MAX_VALUE,Number.MAX_SAFE_INTEGER],
 ['ทดสอบระบบ',3,3]
];
const jsWeightReference=new JsLexicon([]);
jsWeightReference.rustFailed=true; // keep the reference on the pure JavaScript path
const rustWeightTest=new JsLexicon([]);
for(const [word,weight,expected] of weightCases){
 assert.equal(jsWeightReference.add(word,weight),true);
 assert.equal(rustWeightTest.add(word,weight),true);
 assert.equal(jsWeightReference.freq.get(word),expected,word);
 assert.equal(rustWeightTest.freq.get(word),expected,word);
}
assert.ok(Number.isFinite(jsWeightReference.total));
assert.ok(Number.isFinite(rustWeightTest.total));
const longThai='ทดสอบระบบ'.repeat(12);
assert.deepEqual(project(rustWeightTest.segment(longThai)),project(jsWeightReference.segment(longThai)),
 'Rust and JavaScript must agree after invalid frequency normalization');
assert.ok(rustWeightTest.rust,'long Thai input must exercise the real Rust/WASM implementation');
console.log('MiM invalid frequency parity passed: zero, negative, NaN, infinities, numeric strings, oversized and valid weights.');
for(const text of cases)assert.deepEqual(project(accelerated.segment(text)),project(baseline.segment(text)),'parity mismatch '+JSON.stringify(text));
assert.equal(accelerated.rust,null,'short and mixed messages must stay on the JavaScript path');
const jsLearn=new JsLexicon(NINO.BASE_WORDS),rustLearn=new NINO.Lexicon(NINO.BASE_WORDS);
for(const text of ['ทดสอบระบบ','เรียนรู้ภาษาไทย','ระบบใหม่ของฉัน']){
 assert.deepEqual(rustLearn.learn(text),jsLearn.learn(text),'learn mismatch '+text);
 assert.deepEqual(project(rustLearn.segment(text)),project(jsLearn.segment(text)),'post-learn mismatch '+text);
}
const longLearnText='คำใหม่เฉพาะระบบและคำศัพท์ที่ยังไม่เคยอยู่ในพจนานุกรมNINO'.repeat(4);
assert.deepEqual(rustLearn.learn(longLearnText),jsLearn.learn(longLearnText),'long learn mismatch');
assert.ok(rustLearn.rust,'long learning should exercise Rust-backed add');
assert.deepEqual(project(rustLearn.segment(longLearnText)),project(jsLearn.segment(longLearnText)),'post-long-learn mismatch');
const baseChunk='ฉันชอบกินข้าวและอ่านหนังสือภาษาไทยNINOระบบRustWASM';
const lengths=[1,2,4,8,12];
const samples=lengths.map(multiplier=>baseChunk.repeat(multiplier));
for(const sample of samples)assert.deepEqual(project(accelerated.segment(sample)),project(baseline.segment(sample)),'length-bucket parity mismatch '+Array.from(sample).length);
assert.ok(accelerated.rust,'100+ code-point chunks should initialize the Rust lexicon');
const median=xs=>xs.slice().sort((a,b)=>a-b)[Math.floor(xs.length/2)];
function measure(lex,sample,rounds){const start=performance.now();for(let i=0;i<rounds;i++)lex.segment(sample);return performance.now()-start;}
function compare(sample,rounds){const j=[],r=[];for(let i=0;i<5;i++){j.push(measure(baseline,sample,rounds));r.push(measure(accelerated,sample,rounds));}const jm=median(j),rm=median(r);return {js:jm,routed:rm,ratio:rm?jm/rm:0};}
const short=compare(cases[0],500);
const buckets=samples.map((sample)=>({codePoints:Array.from(sample).length,...compare(sample,80)}));
console.log('MiM lexicon parity passed: '+cases.length+' short/mixed strings + '+lengths.length+' increasing long-input buckets + 3 learning cycles; lazy Rust routing verified.');
console.log('Node runtime-path benchmark (short sample; JavaScript selected): JS '+short.js.toFixed(2)+' ms; routed '+short.routed.toFixed(2)+' ms; ratio '+short.ratio.toFixed(2)+'x.');
for(const bucket of buckets){const selected=bucket.codePoints>=100?'Rust/WASM':'JavaScript';console.log('Node runtime-path benchmark ('+bucket.codePoints+' code points; '+selected+' selected x 80): JS '+bucket.js.toFixed(2)+' ms; routed '+bucket.routed.toFixed(2)+' ms; ratio '+bucket.ratio.toFixed(2)+'x.');}
