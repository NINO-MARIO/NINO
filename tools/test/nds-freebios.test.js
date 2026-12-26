/* Rust NDS room: obsolete FreeBIOS/external firmware UI must not remain visible.
   The Rust HLE path does not require or bundle Nintendo firmware files.
   Run: node tools/test/nds-freebios.test.js */
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const ROOT = path.resolve(__dirname, '..', '..');
let pass = 0, fail = 0;
function ok(c, name) { if (c) pass++; else { fail++; console.log('  FAIL: ' + name); } }
const sleep = ms => new Promise(r => setTimeout(r, ms));
function loadPlaywright() {
  for (const t of ['playwright', '/opt/npm-tools/node_modules/playwright', path.join(process.env.HOME || '', '.npm-global/lib/node_modules/playwright')]) {
    try { return require(t); } catch (e) { /* next */ }
  }
  throw new Error('playwright is not installed');
}
const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.txt':'text/plain', '.png':'image/png', '.svg':'image/svg+xml', '.woff2':'font/woff2' };
function server() {
  return http.createServer((req,res) => {
    const u=decodeURIComponent(req.url.split('?')[0]), f=path.join(ROOT,u==='/ ' ? 'index.html' : u);
    if(!f.startsWith(ROOT)||!fs.existsSync(f)||fs.statSync(f).isDirectory()){res.writeHead(404);return res.end('nf');}
    res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream'});
    fs.createReadStream(f).pipe(res);
  });
}
(async()=>{
  const srv=server(); await new Promise(r=>srv.listen(0,'127.0.0.1',r));
  const base=`http://127.0.0.1:${srv.address().port}`;
  const engine=process.env.NINO_BROWSER||'chromium', type=loadPlaywright()[engine];
  if(!type)throw new Error('Unsupported browser: '+engine);
  const browser=await type.launch(engine==='chromium'?{args:['--no-sandbox']}:{});
  try{
    const ctx=await browser.newContext({viewport:{width:390,height:844}});
    await ctx.route(url=>!url.href.startsWith(base),r=>r.abort());
    await ctx.route('**/rust-core/nds_rust.js',r=>r.abort());
    const page=await ctx.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(String(e.message||e)));
    await page.goto(base+'/games/nds/index.html',{waitUntil:'load'}); await sleep(900);
    ok(await page.$('#bios')===null,'legacy BIOS cabinet is removed');
    ok(await page.$('#usefree')===null,'obsolete FreeBIOS button is removed');
    ok((await page.textContent('#core-info')).includes('HLE BIOS'),'setup explains that Rust HLE needs no external firmware');
    ok((await page.$$('input[data-bios]')).length===0,'no external BIOS upload controls remain');
    const bad=path.join(os.tmpdir(),'nino-obsolete-bios.bin'); fs.writeFileSync(bad,Buffer.alloc(16384));
    await page.setInputFiles('#add',bad); await sleep(300);
    ok(/ไม่ใช่ตลับ \.nds/.test(await page.textContent('#toast')),'a raw BIOS binary is not mistaken for a cartridge');
    ok(errors.length===0,'no browser errors ('+errors.slice(0,2).join(' | ')+')');
    await ctx.close();
  }finally{await browser.close();srv.close();}
  console.log(`\\n${pass} passed, ${fail} failed`); process.exit(fail?1:0);
})().catch(e=>{console.error(e);process.exit(1);});
