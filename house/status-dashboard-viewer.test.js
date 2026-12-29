'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),html=fs.readFileSync(path.join(__dirname,'status-dashboard-viewer.html'),'utf8');
function check(n,f){f();console.log('ok   status-dashboard-viewer: '+n);}
check('has distinct preview and source panels',()=>{assert.match(html,/<div id="svg-preview"/);assert.match(html,/<section id="preview-view"/);assert.match(html,/<section id="source-view"/);assert.match(html,/<pre><code id="svg-source"><\/code><\/pre>/);});
check('preview is an image and source is text-only',()=>{assert.match(html,/<img id="svg-image"/);assert.match(html,/src\.textContent=currentSvg/);assert.match(html,/img\.onload=\(\)=>/);assert.match(html,/img\.onerror=\(\)=>/);assert.doesNotMatch(html,/src\.innerHTML\s*=/);});
check('tabs switch independently and download uses same source',()=>{assert.match(html,/function setView\(n\)/);assert.match(html,/pv\.hidden=!p/);assert.match(html,/sv\.hidden=p/);assert.match(html,/new Blob\(\[currentSvg\]/);});
check('viewer loads shared browser-compatible generator',()=>{assert.match(html,/<script src="\.\/status-dashboard-svg\.js"><\/script>/);});
check('viewer polls the GitHub bot live snapshot without caching',()=>{assert.match(html,/id="live-status"/);assert.match(html,/nino-live-status\/repo-intelligence\.json/);assert.match(html,/cache:'no-store'/);assert.match(html,/setInterval\(refreshLive,15000\)/);assert.match(html,/main_consistency\.confirmed_main_sha!==data\.snapshot_main_sha/);});
check('viewer maps the canonical bug worm ledger into dashboard rows',()=>{assert.match(html,/function toDashboardModel\(data\)/);assert.match(html,/data\.active_bugs\.concat\(data\.active_worms\)/);assert.match(html,/Resolved records/);assert.match(html,/RESOLVED /);assert.match(html,/resolved_at/);assert.match(html,/toDashboardModel\(model\)/);});
console.log('PASS status dashboard viewer checks');
