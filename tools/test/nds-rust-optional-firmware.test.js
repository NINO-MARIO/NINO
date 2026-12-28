/* Rust HLE boot contract: a cartridge can enter the player without external BIOS/firmware.
   Uses a synthetic WASM module stub; proves UI wiring only, not emulator compatibility.
   Run: node tools/test/nds-rust-optional-firmware.test.js */
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os');
const ROOT=path.resolve(__dirname,'..','..');
let pass=0,fail=0;
function ok(c,n){if(c)pass++;else{fail++;console.log('  FAIL: '+n);}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function tapScreenSwitch(page){
 const toTouch=await page.locator('#play').evaluate(x=>!x.classList.contains('np-view-touch'));
 await page.click(toTouch?'#screen-bottom':'#screen-top');
 await page.waitForFunction(w=>document.querySelector('#play').classList.contains(w?'np-view-touch':'np-view-controller'),toTouch,{timeout:5000});
}
function loadPlaywright(){for(const t of ['playwright','/opt/npm-tools/node_modules/playwright',path.join(process.env.HOME||'','.npm-global/lib/node_modules/playwright')]){try{return require(t);}catch(e){}}throw new Error('playwright is not installed');}
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.txt':'text/plain','.png':'image/png','.svg':'image/svg+xml','.woff2':'font/woff2'};
function server(){return http.createServer((req,res)=>{const u=decodeURIComponent(req.url.split('?')[0]),f=path.join(ROOT,u==='/'?'index.html':u);if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end('nf');}res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(res);});}
function fakeNds(){const b=Buffer.alloc(0x400);b.write('HLE BOOT',0,'ascii');b.write('HLE1',12,'ascii');return b;}
async function seedRom(page,rom){const encoded=Buffer.from(rom).toString('base64');await page.evaluate(async b64=>{const db=await new Promise((ok,no)=>{const r=indexedDB.open('nds-library',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});await new Promise((ok,no)=>{const tx=db.transaction('kv','readwrite'),s=tx.objectStore('kv'),raw=atob(b64),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);s.put([{id:'hleboot',title:'HLE BOOT',code:'HLE1',size:bytes.length,name:'nino-hle-boot.nds'}],'roms');s.put(bytes.buffer,'rom:hleboot');tx.oncomplete=()=>{db.close();ok();};tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);});},encoded);}
(async()=>{
 const srv=server();await new Promise(r=>srv.listen(0,'127.0.0.1',r));const base=`http://127.0.0.1:${srv.address().port}`;
 const engine=process.env.NINO_BROWSER||'chromium',type=loadPlaywright()[engine];if(!type)throw new Error('Unsupported browser: '+engine);
 const browser=await type.launch(engine==='chromium'?{args:['--no-sandbox']}:{});try{
  const ctx=await browser.newContext({viewport:{width:390,height:844}});await ctx.route(url=>!url.href.startsWith(base),r=>r.abort());
  await ctx.route('**/rust-core/nds_rust.js',r=>r.fulfill({contentType:'text/javascript',body:
   `export default async function init(){}; export class NdsCore { constructor(){this.version='HLE-TEST';this.loadBios=function(){window.__biosCalls=(window.__biosCalls||0)+1;return{ok:true};};this.loadRom=function(b){return{ok:true,title:'HLE BOOT',code:'HLE1',size:b.length};};this.runFrame=function(){};this.framebuffer=function(){return new Uint8Array(256*384*4);};this.setKeys=function(){};this.setTouch=function(){};this.audioBuffer=function(){return new Int16Array(0);};this.saveData=function(){return new Uint8Array(0);};this.loadSaveData=function(){return true;};this.saveState=function(){return new Uint8Array([1,2,3]);};this.loadState=function(){return true;};this.reset=function(){};} }`}));
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e.message||e)));
  await page.goto(base+'/games/nds/index.html',{waitUntil:'load'});await sleep(1000);
  await seedRom(page,fakeNds());await page.reload({waitUntil:'load'});await sleep(1000);
  ok(/HLE-TEST/.test(await page.textContent('#core')),'Rust core stub reports ready');
  ok((await page.$$('input[data-bios]')).length===0,'no BIOS inputs are required');
  await page.click('#shelf [data-play]');await sleep(500);
  ok(await page.$eval('#play',e=>e.classList.contains('on')),'game opens without external BIOS or firmware');
  ok((await page.evaluate(()=>window.__biosCalls||0))===0,'room does not attempt to load external BIOS files');
  ok(await page.isVisible('#screen-top')&&await page.isVisible('#screen-bottom'),'main game display and reciprocal preview are both visible');
  await tapScreenSwitch(page);
  ok(await page.isVisible('#screen-bottom')&&await page.isVisible('#screen-top')&&await page.locator('#screen-bottom').evaluate(x=>x.classList.contains('np-main-screen')),'tapping the small upper display promotes the lower touchscreen while keeping the upper preview');
  await tapScreenSwitch(page);
  ok(await page.isVisible('#screen-top')&&await page.isVisible('#screen-bottom')&&await page.locator('#screen-top').evaluate(x=>x.classList.contains('np-main-screen')),'tapping the small lower display restores the upper main display without restarting the game');
  ok(errors.length===0,'no browser errors ('+errors.slice(0,2).join(' | ')+')');
  await ctx.close();
 }finally{await browser.close();srv.close();}
 console.log(`\\n${pass} passed, ${fail} failed`);process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
