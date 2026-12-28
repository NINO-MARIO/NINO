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
const cases=['ฉันชอบกินข้าว','ฉันชอบแมว','ภาษาไทย','กระต่ายปักกิ่ง','เก่งมาก','ก่้','กำลังทำงาน','NINOรุ่น2','เอกสารไทย123ABC!','คำถามภาษาไทยไม่มีช่องว่าง','คำตอบที่มีเครื่องหมายวรรคตอน, และตัวเลข 12345','abc123def ไทย 42','สวัสดีค่ะ ขอบคุณมาก','คําถามภาษาไทย','🧩ภาษาไทย𠮷','a𠮷b'];
const project=xs=>Array.from(xs,x=>[x.w,x.known]);
for(const text of cases)assert.deepEqual(project(accelerated.segment(text)),project(baseline.segment(text)),'parity mismatch '+JSON.stringify(text));
const jsLearn=new JsLexicon(NINO.BASE_WORDS),rustLearn=new NINO.Lexicon(NINO.BASE_WORDS);
for(const text of ['ทดสอบระบบ','เรียนรู้ภาษาไทย','ระบบใหม่ของฉัน']){
 assert.deepEqual(rustLearn.learn(text),jsLearn.learn(text),'learn mismatch '+text);
 assert.deepEqual(project(rustLearn.segment(text)),project(jsLearn.segment(text)),'post-learn mismatch '+text);
}
const longText='ฉันชอบกินข้าวและอ่านหนังสือภาษาไทยNINOระบบRustWASM'.repeat(12);
assert.deepEqual(project(accelerated.segment(longText)),project(baseline.segment(longText)),'long-input parity mismatch');
const median=xs=>xs.slice().sort((a,b)=>a-b)[Math.floor(xs.length/2)];
function measure(lex,samples,rounds){const start=performance.now();for(let i=0;i<rounds;i++)for(const text of samples)lex.segment(text);return performance.now()-start;}
function compare(samples,rounds){const j=[],r=[];for(let i=0;i<5;i++){j.push(measure(baseline,samples,rounds));r.push(measure(accelerated,samples,rounds));}const jm=median(j),rm=median(r);return {js:jm,rust:rm,speedup:rm?jm/rm:0};}
const short=compare(cases,500),long=compare([longText],120);
console.log('MiM lexicon parity passed: '+cases.length+' short/mixed strings + one long input + 3 learning cycles.');
console.log('Node/WASM hosted benchmark (short/mixed): JS '+short.js.toFixed(2)+' ms; Rust/WASM '+short.rust.toFixed(2)+' ms; speedup '+short.speedup.toFixed(2)+'x.');
console.log('Node/WASM hosted benchmark (long single chunk, '+Array.from(longText).length+' code points x 120): JS '+long.js.toFixed(2)+' ms; Rust/WASM '+long.rust.toFixed(2)+' ms; speedup '+long.speedup.toFixed(2)+'x.');
