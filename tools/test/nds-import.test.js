/* NDS cartridge import regression: ROM-only import, drag/drop, ZIP safety and rejection paths.
   Run: node tools/test/nds-import.test.js
   The active Rust core generates its own FreeBIOS; external BIOS uploads are intentionally absent. */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), zlib = require('zlib');
const ROOT = path.resolve(__dirname, '..', '..');
let pass = 0, fail = 0;
function ok(c, name) { if (c) pass++; else { fail++; console.log('  FAIL: ' + name); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));
function loadPlaywright() {
  for (const t of ['playwright', '/opt/npm-tools/node_modules/playwright', path.join(process.env.HOME || '', '.npm-global/lib/node_modules/playwright')]) {
    try { return require(t); } catch (e) { /* try next */ }
  }
  throw new Error('playwright is not installed');
}
const MIMEA = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.woff2':'font/woff2', '.png':'image/png', '.svg':'image/svg+xml', '.txt':'text/plain', '.md':'text/plain' };
function server() {
  return http.createServer((req,res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    const f = path.join(ROOT, u === '/' ? 'index.html' : u);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('nf'); }
    res.writeHead(200, {'Content-Type':MIMEA[path.extname(f)] || 'application/octet-stream'});
    fs.createReadStream(f).pipe(res);
  });
}
function fakeNds(title, code) {
  const b = Buffer.alloc(0x400);
  b.write(title,0,'ascii'); b.write(code,12,'ascii');
  return b;
}
function makeZip(entries) {
  const locals=[], centrals=[]; let offset=0;
  for (const e of entries) {
    const name=Buffer.from(e.name,'utf8'), data=zlib.deflateRawSync(e.data);
    const lh=Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50,0); lh.writeUInt16LE(20,4); lh.writeUInt16LE(8,8);
    lh.writeUInt32LE(data.length,18); lh.writeUInt32LE(e.data.length,22); lh.writeUInt16LE(name.length,26);
    const ch=Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50,0); ch.writeUInt16LE(20,4); ch.writeUInt16LE(20,6); ch.writeUInt16LE(8,10);
    ch.writeUInt32LE(data.length,20); ch.writeUInt32LE(e.data.length,24); ch.writeUInt16LE(name.length,28); ch.writeUInt32LE(offset,42);
    locals.push(lh,name,data); centrals.push(ch,name); offset+=30+name.length+data.length;
  }
  const cd=Buffer.concat(centrals), end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50,0); end.writeUInt16LE(entries.length,8); end.writeUInt16LE(entries.length,10);
  end.writeUInt32LE(cd.length,12); end.writeUInt32LE(offset,16);
  return Buffer.concat([...locals,cd,end]);
}
async function openRoom(page,base) { await page.goto(base+'/games/nds/index.html',{waitUntil:'load'}); await sleep(900); }
async function waitForTitle(page,title) {
  await page.waitForFunction(t => Array.from(document.querySelectorAll('#shelf [data-play]')).some(e => e.textContent.includes(t)), title, {timeout:8000});
}
(async()=>{
  const srv=server(); await new Promise(r=>srv.listen(0,'127.0.0.1',r));
  const base=`http://127.0.0.1:${srv.address().port}`;
  const engineName=process.env.NINO_BROWSER||'chromium', browserType=loadPlaywright()[engineName];
  if(!browserType) throw new Error('Unsupported NINO_BROWSER: '+engineName);
  const browser=await browserType.launch(engineName==='chromium'?{args:['--no-sandbox']}:{});
  try {
    const c1=await browser.newContext({viewport:{width:390,height:844}});
    await c1.route(url=>!url.href.startsWith(base),r=>r.abort());
    const p1=await c1.newPage(), errors=[];
    p1.on('pageerror',e=>errors.push(String(e.message||e)));
    await openRoom(p1,base);
    console.log('== 1. Rust HLE BIOS contract and ROM-only picker');
    ok(await p1.locator('input[data-bios]').count()===0,'external BIOS upload controls are absent');
    ok(/HLE BIOS/.test(await p1.textContent('#core-info')),'room explains that external BIOS files are not required');
    const romA=path.join(os.tmpdir(),'nino-nds-import-a.nds'), romB=path.join(os.tmpdir(),'nino-nds-import-b.nds');
    fs.writeFileSync(romA,fakeNds('MULTI','MLTI')); fs.writeFileSync(romB,fakeNds('SECOND','SCND'));
    await p1.setInputFiles('#add',[romA,romB]);
    await waitForTitle(p1,'MULTI'); await waitForTitle(p1,'SECOND');
    ok(true,'one picker selection imports multiple NDS cartridges');
    console.log('== 2. drag and drop');
    await p1.evaluate(b64=>{
      const bin=atob(b64),u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
      const dt=new DataTransfer(); dt.items.add(new File([u],'DROPPED.nds'));
      document.dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true,cancelable:true}));
    },fakeNds('DROPPED','DRP1').toString('base64'));
    await waitForTitle(p1,'DROPPED');
    ok(true,'dropped cartridge appears on the shelf');
    ok(errors.length===0,'no page errors ('+errors.slice(0,3).join(' | ')+')');
    await c1.close();

    console.log('== 3. ZIP archive and unsafe/invalid entry handling');
    const c2=await browser.newContext({viewport:{width:390,height:844}});
    await c2.route(url=>!url.href.startsWith(base),r=>r.abort());
    const p2=await c2.newPage(); await openRoom(p2,base);
    const zipPath=path.join(os.tmpdir(),'nino-nds-import-pack.zip');
    fs.writeFileSync(zipPath,makeZip([
      {name:'games/ZIPCART.nds',data:fakeNds('ZIPCART','ZIPC')},
      {name:'readme.txt',data:Buffer.from('ignored')},
      {name:'../escape.nds',data:fakeNds('ESCAPE','EVIL')}
    ]));
    await p2.setInputFiles('#add',zipPath); await waitForTitle(p2,'ZIPCART');
    ok(true,'deflated NDS cartridge inside ZIP is imported');
    const titles=await p2.$$eval('#shelf [data-play]',els=>els.map(e=>e.textContent));
    ok(!titles.some(t=>/ESCAPE/.test(t)),'ZIP path traversal entry is ignored');
    const small=path.join(os.tmpdir(),'nino-nds-import-small.nds');
    fs.writeFileSync(small,Buffer.alloc(100));
    await p2.setInputFiles('#add',small); await sleep(300);
    ok(/สั้นเกินไป/.test(await p2.textContent('#toast')),'undersized .nds file is rejected clearly');
    const wrong=path.join(os.tmpdir(),'nino-nds-import-wrong.txt'); fs.writeFileSync(wrong,'not a ROM');
    await p2.setInputFiles('#add',wrong); await sleep(300);
    ok(/ไม่ใช่ตลับ/.test(await p2.textContent('#toast')),'non-ROM file is rejected clearly');
    await c2.close();
  } finally { await browser.close(); srv.close(); }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
