'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),html=fs.readFileSync(path.join(__dirname,'status-dashboard-viewer.html'),'utf8');
function check(n,f){f();console.log('ok   status-dashboard-viewer: '+n);}
check('has distinct preview and source panels',()=>{assert.match(html,/<div id="svg-preview"/);assert.match(html,/<section id="preview-view"/);assert.match(html,/<section id="source-view"/);assert.match(html,/<pre><code id="svg-source"><\/code><\/pre>/);});
check('preview is an image and source is text-only',()=>{assert.match(html,/<img id="svg-image"/);assert.match(html,/src\.textContent=currentSvg/);assert.match(html,/img\.onload=\(\)=>/);assert.match(html,/img\.onerror=\(\)=>/);assert.doesNotMatch(html,/src\.innerHTML\s*=/);});
check('tabs switch independently and download uses same source',()=>{assert.match(html,/function setView\(n\)/);assert.match(html,/pv\.hidden=!p/);assert.match(html,/sv\.hidden=p/);assert.match(html,/new Blob\(\[currentSvg\]/);});
check('viewer loads shared browser-compatible generator',()=>{assert.match(html,/<script src="\.\/status-dashboard-svg\.js"><\/script>/);});
console.log('PASS status dashboard viewer checks');
