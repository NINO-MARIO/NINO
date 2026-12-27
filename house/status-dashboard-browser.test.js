'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');

async function runStatusDashboardBrowserTest(){
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(pathToFileURL(path.join(__dirname,'status-dashboard-viewer.html')).href);
  const image=page.locator('#svg-image');
  await page.waitForFunction(()=>{const i=document.querySelector('#svg-image');return i&&i.complete&&i.naturalWidth>0;});
  assert.ok(await page.locator('#preview-view').isVisible(),'rendered preview panel must be visible');
  assert.ok(!(await page.locator('#source-view').isVisible()),'source panel must not replace the preview');
  assert.match(await page.locator('#message').innerText(),/Preview rendered/);
  assert.ok((await image.evaluate(i=>i.naturalWidth))>0,'SVG must be rasterized by the browser image renderer');

  await page.getByRole('tab',{name:'SVG Source Code'}).click();
  assert.ok(await page.locator('#source-view').isVisible(),'source tab must reveal the text view');
  assert.ok(!(await page.locator('#preview-view').isVisible()),'preview must hide while source is selected');
  assert.match(await page.locator('#svg-source').innerText(),/^<svg /,'source view must expose XML as text');

  const model={title:'Browser verification',revision:'browser-test-sha',metrics:[{label:'Preview',status:'passed'}],findings:[{label:'Separate views',status:'verified'}],evidence:[]};
  const beforeModelSrc=await image.getAttribute('src');
  await page.locator('#message').evaluate(el=>el.textContent='Waiting for model render');
  await page.locator('#model-file').setInputFiles({name:'model.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(model))});
  await page.waitForFunction(previous=>{const i=document.querySelector('#svg-image');return i&&i.getAttribute('src')!==previous&&i.complete&&i.naturalWidth>0&&document.querySelector('#message').textContent.includes('Preview rendered');},beforeModelSrc);
  assert.match(await page.locator('#svg-source').innerText(),/Browser verification/);
  assert.ok((await image.evaluate(i=>i.naturalWidth))>0,'uploaded model must render as an image');

  const ledger={schema_version:1,updated_on:'2026-12-27',active_bugs:[{id:'BUG-TEST-1',type:'bug',status:'fix_in_progress',summary:'Preview rendering issue',evidence:[{kind:'test',url:'https://github.com/example/repo/actions/runs/1'}]}],active_worms:[{id:'WORM-TEST-1',type:'worm',status:'investigating',summary:'External AI handoff gap',evidence:[]}],resolved_bugs:[{id:'BUG-OLD-1',type:'bug',status:'resolved',summary:'Resolved regression',resolved_at:'2026-12-27',revision:'abc123',evidence:[]}],resolved_worms:[]};
  const beforeLedgerSrc=await image.getAttribute('src');
  await page.locator('#message').evaluate(el=>el.textContent='Waiting for ledger render');
  await page.locator('#model-file').setInputFiles({name:'bugs-worms.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(ledger))});
  await page.waitForFunction(previous=>{const i=document.querySelector('#svg-image');return i&&i.getAttribute('src')!==previous&&i.complete&&i.naturalWidth>0&&document.querySelector('#message').textContent.includes('Preview rendered');},beforeLedgerSrc);
  const ledgerSource=await page.locator('#svg-source').innerText();
  assert.match(ledgerSource,/NINO Bugs &amp; Worms/,'ledger JSON must map to a named bug/worm dashboard');
  assert.match(ledgerSource,/BUG-TEST-1/,'active bugs must be visible');
  assert.match(ledgerSource,/WORM-TEST-1/,'active worms must be visible');
  assert.match(ledgerSource,/BUG-OLD-1/,'resolved history must remain visible');
  assert.match(ledgerSource,/RESOLVED BUG/,'resolved entries must be visibly labeled');
  assert.match(ledgerSource,/2026-12-27/,'resolved date must be visible in the dashboard');
  assert.match(ledgerSource,/abc123/,'resolved revision must be visible in the dashboard');

  const downloadPromise=page.waitForEvent('download');
  await page.getByRole('button',{name:'บันทึกไฟล์ SVG'}).click();
  const download=await downloadPromise;
  assert.equal(download.suggestedFilename(),'nino-status-dashboard.svg');
  assert.deepEqual(errors,[]);
  console.log('PASS browser-rendered SVG preview, isolated source tab, JSON load, and SVG download');
 }finally{await browser.close();}
}
if(require.main===module)runStatusDashboardBrowserTest().catch(error=>{console.error(error);process.exitCode=1;});
module.exports=runStatusDashboardBrowserTest;
