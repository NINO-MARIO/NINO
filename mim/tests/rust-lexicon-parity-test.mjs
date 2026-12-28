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
const median=xs=>xs.slice().sort((a,b)=>a-b)[Math.floor(xs.length/2)];
function measure(lex){const start=performance.now();for(let i=0;i<500;i++)for(const text of cases)lex.segment(text);return performance.now()-start;}
const j=[],r=[];for(let i=0;i<5;i++){j.push(measure(baseline));r.push(measure(accelerated));}
const jm=median(j),rm=median(r);
console.log('MiM lexicon parity passed: '+cases.length+' strings + 3 learning cycles.');
console.log('Node/WASM hosted benchmark only: JS '+jm.toFixed(2)+' ms; Rust/WASM '+rm.toFixed(2)+' ms; speedup '+(rm?jm/rm:0).toFixed(2)+'x.');
