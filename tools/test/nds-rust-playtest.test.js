/* Browser integration for the real NINO Rust/WASM NDS player. */
'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os'),assert=require('assert');
const ROOT=path.resolve(__dirname,'..','..'),ROM=path.join(__dirname,'fixtures','nino-self-test.nds');
const VERSION='nino-dsemu-0.1.2',OUT=process.env.PLAYTEST_OUT||path.join(os.tmpdir(),'nino-rust-ui-playtest');
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.wasm':'application/wasm','.nds':'application/octet-stream','.woff2':'font/woff2'};
function loadPlaywright(){for(const n of ['playwright','/opt/npm-tools/node_modules/playwright',path.join(process.env.HOME||'','.npm-global/lib/node_modules/playwright')]){try{return require(n);}catch(_){}}throw new Error('Playwright missing');}
function server(){return http.createServer((req,res)=>{let p;try{p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch(_){res.writeHead(400);return res.end('bad path');}const rel=p==='/'?'index.html':p.replace(/^\/+/,'');const file=path.resolve(ROOT,rel),r=path.relative(ROOT,file);if(!r||r==='..'||r.startsWith('..'+path.sep)||path.isAbsolute(r)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end('not found');}res.writeHead(200,{'Content-Type':MIME[path.extname(file).toLowerCase()]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(file).pipe(res);});}
async function seedRom(page,rom){const encoded=Buffer.from(rom).toString('base64');await page.evaluate(async b64=>{const db=await new Promise((ok,no)=>{const r=indexedDB.open('nds-library',1);r.onupgradeneeded=()=>r.result.createObjectStore('kv');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});await new Promise((ok,no)=>{const tx=db.transaction('kv','readwrite'),s=tx.objectStore('kv'),raw=atob(b64),bytes=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);s.put([{id:'playtest',title:'NINO TEST',code:'NST1',size:bytes.length,name:'nino-self-test.nds'}],'roms');s.put(bytes.buffer,'rom:playtest');tx.oncomplete=()=>{db.close();ok();};tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error);});},encoded);await page.reload({waitUntil:'load'});}
async function storedSize(page,key){return page.evaluate(async k=>{const db=await new Promise((ok,no)=>{const r=indexedDB.open('nds-library',1);r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});const v=await new Promise((ok,no)=>{const r=db.transaction('kv','readonly').objectStore('kv').get(k);r.onsuccess=()=>ok(r.result||null);r.onerror=()=>no(r.error);});db.close();return v?(v.byteLength||v.length||0):0;},key);}
async function color(page,want){await page.waitForFunction(c=>{const b=window.ndsCore.framebuffer(),i=(100*256+100)*4,p=b.slice(i,i+4);if(p[3]!==255)return false;if(c==='green')return p[0]<12&&p[1]>240&&p[2]<12;if(c==='red')return p[0]>240&&p[1]<12&&p[2]<12;return p[0]<12&&p[1]<12&&p[2]>240;},want,{timeout:12000});}
(async()=>{assert(fs.existsSync(ROM),'committed NINO self-test ROM is required');fs.mkdirSync(OUT,{recursive:true});const srv=server();await new Promise(ok=>srv.listen(0,'127.0.0.1',ok));const base='http://127.0.0.1:'+srv.address().port,browserName=process.env.NINO_BROWSER||'chromium',type=loadPlaywright()[browserName];if(!type)throw new Error('Unsupported browser '+browserName);const browser=await type.launch(browserName==='chromium'?{args:['--no-sandbox']}:{}),ctx=await browser.newContext({viewport:{width:390,height:844}});await ctx.route(u=>!u.href.startsWith(base),r=>r.abort());const page=await ctx.newPage(),errs=[];let passes=0;const check=(v,n)=>{assert(v,n);passes++;console.log('PASS '+n);};page.on('pageerror',e=>errs.push(String(e.message||e)));page.on('requestfailed',r=>{if(r.url().includes('/rust-core/'))errs.push('Rust core request failed '+r.url());});
try{
 await page.goto(base+'/games/nds/index.html',{waitUntil:'load'});
 await page.waitForFunction(v=>window.ndsCore&&window.ndsCore.version===v,VERSION,{timeout:90000});
 check(await page.evaluate(()=>window.NDS_CORE.check(window.ndsCore).ok),'actual Rust WASM exports satisfy NDS contract');
 check(await page.evaluate(()=>window.NDS_CORE.check(window.ndsCore).isTest===false),'active core is not a test renderer');
 await seedRom(page,fs.readFileSync(ROM));
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('#shelf [data-play]')).some(x=>/NINO TEST/.test(x.textContent)),null,{timeout:15000});
 check(await page.locator('#shelf [data-play]').count()===1,'homebrew ROM appears in existing cartridge library');
 await page.click('#shelf [data-play]');
 await page.waitForFunction(()=>document.querySelector('#play').classList.contains('on'),null,{timeout:10000});
 await page.waitForFunction(()=>window.NDS_PLAYER&&window.NDS_PLAYER.status()==='running',null,{timeout:15000});
 check(await page.evaluate(()=>window.ndsCore.status().startsWith('running')),'existing player UI starts and advances real emulator');
 await color(page,'green');await page.keyboard.down('x');await color(page,'red');await page.keyboard.up('x');await color(page,'green');
 await page.keyboard.down('ArrowRight');await color(page,'blue');await page.keyboard.up('ArrowRight');await color(page,'green');
 check(await page.locator('#screen-top').evaluate(c=>{const p=c.getContext('2d').getImageData(100,100,1,1).data;return p[3]===255&&p[0]<12&&p[1]>240&&p[2]<12;}),'real framebuffer reaches visible top-screen canvas');
 if(!(await page.locator('#play').evaluate(x=>x.classList.contains('np-view-controller')))) await page.click('#np-view-prev');
 await page.click('#np-view-next');
 check(await page.locator('#screen-bottom').isVisible() && await page.locator('.np-console').evaluate(x=>getComputedStyle(x).display==='none'),'touch input is tested on the separate Page 2 only');
 await page.evaluate(()=>{window.__ndsPagePaints={top:0,bottom:0};const draw=CanvasRenderingContext2D.prototype.drawImage;CanvasRenderingContext2D.prototype.drawImage=function(){if(this.canvas.id==='screen-top')window.__ndsPagePaints.top++;if(this.canvas.id==='screen-bottom')window.__ndsPagePaints.bottom++;return draw.apply(this,arguments);};});
 await page.waitForTimeout(180);
 check(await page.evaluate(()=>window.__ndsPagePaints.bottom>0&&window.__ndsPagePaints.top===0),'touch page paints only the visible lower display to reduce canvas work');
 await page.locator('#screen-bottom').scrollIntoViewIfNeeded();
 await page.evaluate(()=>{const c=window.ndsCore,send=c.setTouch.bind(c);window.__rustTouchCalls=[];c.setTouch=function(x,y,d){window.__rustTouchCalls.push([x,y,d]);return send(x,y,d);};});
 const b=await page.locator('#screen-bottom').boundingBox();if(!b)throw new Error('bottom screen is not visible');
 await page.mouse.move(b.x+b.width*.25,b.y+b.height*.5);await page.mouse.down();
 await page.waitForFunction(()=>window.__rustTouchCalls.some(x=>x[2]&&x[0]>=0&&x[0]<=255&&x[1]>=0&&x[1]<=191),null,{timeout:8000});await page.mouse.up();
 await page.waitForFunction(()=>window.__rustTouchCalls.some(x=>x[2]===false),null,{timeout:8000});
 check(true,'stylus down/release reaches actual Rust setTouch API');
 await page.click('#np-view-prev');
 check(await page.locator('#screen-top').isVisible() && await page.locator('.np-console').isVisible(),'return to controller Page 1 without resetting the running Rust emulator');
 await page.waitForTimeout(300);
 await page.evaluate(()=>{window.__ndsPagePaints={top:0,bottom:0};});
 await page.waitForTimeout(300);
 const controllerPaint=await page.evaluate(()=>({paints:window.__ndsPagePaints,view:window.NDS_PLAYER.settings().screenView,status:window.NDS_PLAYER.status(),topActive:document.querySelector('#screen-top').getAttribute('data-nds-active'),bottomActive:document.querySelector('#screen-bottom').getAttribute('data-nds-active'),topRects:document.querySelector('#screen-top').getClientRects().length,bottomRects:document.querySelector('#screen-bottom').getClientRects().length}));
 check(controllerPaint.paints.top>0&&controllerPaint.paints.bottom===0,'controller page paints only the visible upper display to reduce canvas work: '+JSON.stringify(controllerPaint));
 const a=await page.evaluate(()=>({len:window.ndsCore.audioBuffer().length,stereo:window.ndsCore.audioBuffer().length%2===0,calls:window.NDS_PLAYER.audioCalls()}));
 check(a.len>=1500&&a.len<=1700&&a.stereo,'Rust core returns expected 48 kHz stereo buffer; fixture is silent');
 check(a.calls>0,'player consumes actual Rust audio buffers');
 check(await page.evaluate(()=>window.ndsCore.saveData().length)>0,'Rust core provides cartridge save RAM');
 await page.evaluate(()=>window.NDS_PLAYER.flushSave());check(await storedSize(page,'save:playtest')>0,'player persists save RAM in IndexedDB');
 check(await page.evaluate(()=>window.ndsCore.saveState().length)>12,'Rust core exports full-machine savestates');
 await page.click('#np-state-save');await page.waitForFunction(()=>/บันทึกสถานะแล้ว/.test(document.querySelector('#toast').textContent),null,{timeout:10000});
 check(await storedSize(page,'state:playtest')>12,'player persists savestate in IndexedDB');
 await page.click('#np-state-load');await page.waitForFunction(()=>/โหลดสถานะแล้ว/.test(document.querySelector('#toast').textContent),null,{timeout:10000});
 await page.click('#np-pause');await page.waitForFunction(()=>document.querySelector('#fps').textContent==='หยุดอยู่',null,{timeout:5000});
 await page.click('#np-pause');await page.waitForFunction(()=>window.NDS_PLAYER.status()==='running',null,{timeout:5000});
 await page.click('button:has-text("ตั้งค่า")');
 await page.locator('#np-control-mode').selectOption('stick');
 await page.click('button:has-text("ตั้งค่า")');
 await page.setViewportSize({width:844,height:390});

 const viewport = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, r: (() => { const r=document.querySelector('#play').getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; })(), tv: (() => { const r=document.querySelector('.np-tv').getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; })(), game: (() => { const r=document.querySelector('#screen-top').getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; })(), controls: (() => { const r=document.querySelector('.np-console').getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height}; })() }));
 check(viewport.r.x===0 && viewport.r.y===0 && Math.abs(viewport.r.w-viewport.w)<=1 && Math.abs(viewport.r.h-viewport.h)<=1,'Page 1 player host covers the entire landscape viewport: '+JSON.stringify(viewport.r));
 check(viewport.game.x>=viewport.tv.x-1 && viewport.game.y>=viewport.tv.y-1 && Math.abs(viewport.game.w-viewport.tv.w)<=2 && Math.abs(viewport.game.h-viewport.tv.h)<=2 && viewport.controls.x>=0 && viewport.controls.x+viewport.controls.w<=viewport.w+1,'Page 1 game canvas fills its display region and joystick/button panel stays inside the fullscreen viewport');
 check(await page.locator('#play').evaluate(x=>x.classList.contains('np-view-controller')) && await page.locator('#screen-top').isVisible(),'Page 1 shows the main game display in fullscreen landscape');
 check(await page.locator('#screen-bottom').evaluate(x=>getComputedStyle(x).display==='none') && await page.locator('.np-console').isVisible(),'Page 1 contains joystick and ABXY controls while the touch screen is hidden');
 check(await page.locator('#np-view-prev').isDisabled() && await page.locator('#np-view-next').isEnabled(),'right arrow advances from Page 1 to Page 2');
 await page.screenshot({path:path.join(OUT,'01-controller-page.png'),fullPage:true});
 await page.click('#np-view-next');
 check(await page.locator('#play').evaluate(x=>x.classList.contains('np-view-touch')) && await page.locator('#screen-top').evaluate(x=>getComputedStyle(x).display==='none'),'Page 2 is a separate touch-only fullscreen page');
 check(await page.locator('#screen-bottom').isVisible() && await page.locator('.np-console').evaluate(x=>getComputedStyle(x).display==='none'),'Page 2 hides all joystick and controller buttons');
 const touchFill=await page.evaluate(()=>{const c=document.querySelector('#screen-bottom').getBoundingClientRect(),p=document.querySelector('.np-tv').getBoundingClientRect();return Math.abs(c.x-p.x)<=1&&Math.abs(c.y-p.y)<=1&&Math.abs(c.width-p.width)<=2&&Math.abs(c.height-p.height)<=2;});
 check(touchFill,'Page 2 touch canvas fills the entire separate fullscreen display area');
 check(await page.locator('.np-bar').evaluate(x=>getComputedStyle(x).display==='none'),'Page 2 hides the secondary controller toolbar');
 await page.screenshot({path:path.join(OUT,'02-touch-page.png'),fullPage:true});
 const fullTouch = await page.locator('#screen-bottom').boundingBox();
 const touchHit = await page.evaluate(({x,y})=>{const el=document.elementFromPoint(x,y);return el&&el.id;},{x:fullTouch.x+fullTouch.width*.5,y:fullTouch.y+fullTouch.height*.5});
 check(touchHit==='screen-bottom','Page 2 touchscreen is unobstructed and responds to the stylus');
 await page.click('#np-view-prev');
 check(await page.locator('#play').evaluate(x=>x.classList.contains('np-view-controller')) && await page.locator('.np-console').isVisible(),'left arrow returns to Page 1 controller mode');
 await page.screenshot({path:path.join(OUT,'03-controller-return.png'),fullPage:true});
 await page.click('button:has-text("ตั้งค่า")');
 await page.locator('#np-control-mode').selectOption('stick');
 await page.locator('#np-stick-autohide').check();
 await page.locator('#np-graphics-mode').selectOption('performance');
 check(await page.locator('#play').evaluate(x=>x.classList.contains('np-performance')),'performance graphics profile is applied');
 await page.locator('#np-graphics-mode').selectOption('smooth');
 check(await page.locator('#screen-top').evaluate(x=>x.classList.contains('np-smooth')),'smooth graphics profile is applied to the DS screens');
 await page.locator('#np-graphics-mode').selectOption('balanced');
 await page.click('button:has-text("ตั้งค่า")');
 const stick = page.locator('#np-stick-zone'), stickBox = await stick.boundingBox();
 if (!stickBox) throw new Error('virtual thumbstick hit zone is missing');
 const sx = stickBox.x + stickBox.width * .52, sy = stickBox.y + stickBox.height * .52;
 const hit = await page.evaluate(({x,y}) => { const zone=document.querySelector('#np-stick-zone'), target=document.elementFromPoint(x,y); return {target:target&&target.id, targetClass:target&&target.className, inside:!!(target&&(target===zone||zone.contains(target))), display:getComputedStyle(zone).display, pointerEvents:getComputedStyle(zone).pointerEvents}; }, {x:sx,y:sy});
 check(hit.inside, 'virtual stick touch zone is the topmost hit target at its centre: '+JSON.stringify(hit));
 const rightBit = await page.evaluate(() => NDS_PLAYER.BITS.RIGHT);
 await page.evaluate(() => { const player=window.NDS_PLAYER, before=player.beforeFrame.bind(player); window.__ndsObservedMasks=[]; player.beforeFrame=function(){window.__ndsObservedMasks.push(player.mask()); return before();}; });
 await page.mouse.move(sx,sy); await page.mouse.down();
 await page.waitForFunction(()=>document.querySelector('#np-stick-zone').classList.contains('active'),null,{timeout:3000});
 await page.mouse.move(sx+55,sy,{steps:6});
 await page.waitForFunction(bit=>!!(window.NDS_PLAYER.mask() & (1<<bit)),rightBit,{timeout:4000});
 await page.waitForFunction(bit=>window.__ndsObservedMasks.some(mask=>mask & (1<<bit)),rightBit,{timeout:4000});
 check(await stick.evaluate(x=>x.classList.contains('active')),'finger-following joystick becomes active on touch and sets the Right mask');
 await page.mouse.up();
 await page.waitForFunction(bit=>{const a=window.__ndsObservedMasks;return a.length>0 && (a[a.length-1] & (1<<bit))===0;},rightBit,{timeout:8000});
 await page.waitForFunction(()=>!document.querySelector('#np-stick-zone').classList.contains('visible'),null,{timeout:5000});
 check(true,'virtual joystick releases input and fades after idle');
 await page.click('button:has-text("ตั้งค่า")');
 await page.locator('#np-control-mode').selectOption('dpad');
 await page.click('button:has-text("ตั้งค่า")');
 check(await page.locator('#np-dpad').isVisible(),'D-pad mode restores the fixed directional controls');
 await page.setViewportSize({width:844,height:390});
 const landscapeOverlay = await page.evaluate(() => {
   const host = document.querySelector('#play').getBoundingClientRect();
   const panel = document.querySelector('.np-console');
   const panelRect = panel.getBoundingClientRect();
   const panelStyle = getComputedStyle(panel);
   const left = document.querySelector('#np-dpad').getBoundingClientRect();
   const right = document.querySelector('#np-face').getBoundingClientRect();
   return {
     host: {x:host.x,y:host.y,w:host.width,h:host.height},
     panel: {x:panelRect.x,y:panelRect.y,w:panelRect.width,h:panelRect.height},
     background: panelStyle.backgroundColor,
     position: panelStyle.position,
     pointerEvents: panelStyle.pointerEvents,
     dpadCenter: left.x + left.width / 2,
     faceCenter: right.x + right.width / 2,
     midpoint: host.width / 2
   };
 });
 check(landscapeOverlay.position==='absolute' &&
   landscapeOverlay.panel.x<=1 &&
   Math.abs(landscapeOverlay.panel.w-landscapeOverlay.host.w)<=2 &&
   landscapeOverlay.background==='rgba(0, 0, 0, 0)' &&
   landscapeOverlay.pointerEvents==='none',
   'landscape controls are a transparent overlay covering the fullscreen game viewport: '+JSON.stringify(landscapeOverlay));
 check(landscapeOverlay.dpadCenter<landscapeOverlay.midpoint &&
   landscapeOverlay.faceCenter>landscapeOverlay.midpoint,
   'landscape D-pad stays on the left and ABXY stays on the right: '+JSON.stringify(landscapeOverlay));
 await page.setViewportSize({width:390,height:844});
 await page.click('#np-view-next');
 check(await page.locator('#play').evaluate(x=>x.classList.contains('np-view-touch')) && await page.locator('.np-console').evaluate(x=>getComputedStyle(x).display==='none'),'portrait Page 2 stays separate and controller-free');
 await page.click('#np-view-prev');
 check(/จอสัมผัส.*มี/.test(await page.locator('#np-support').innerText()),'settings report actual stylus API');
 await page.screenshot({path:path.join(OUT,'real-rust-player.png'),fullPage:true});
 await page.click('#np-exit-game');await page.waitForFunction(()=>!document.querySelector('#play').classList.contains('on'),null,{timeout:5000});
 check(errs.length===0,'no browser exceptions or Rust WASM asset errors: '+errs.join(' | '));
}finally{await ctx.close();await browser.close();srv.close();}
console.log('Real Rust/WASM NDS UI: '+passes+' assertions passed.');
})().catch(e=>{console.error(e);process.exit(1);});
