'use strict';
const assert=require('assert');
const dashboard=require('./status-dashboard-svg.js');
const valid={title:'NINO status',subtitle:'PR evidence snapshot',revision:'0123456789abcdef',metrics:[{label:'Checks',status:'failed',detail:'2 failing'}],findings:[{label:'Merge gate',status:'blocked',detail:'required checks incomplete'}],evidence:[{label:'CI run',status:'verified',url:'https://github.com/example/repo/actions/runs/1'}]};
let count=0;function check(name,fn){fn();count++;console.log('ok   status-dashboard-svg: '+name);}
check('generates deterministic SVG source',()=>{const a=dashboard.renderDashboard(valid),b=dashboard.renderDashboard(valid);assert.strictEqual(a.ok,true);assert.strictEqual(a.svg,b.svg);assert.ok(a.svg.startsWith('<svg '));assert.ok(a.svg.endsWith('</svg>'));});
check('escapes hostile XML and rejects unsafe links',()=>{const r=dashboard.renderDashboard({...valid,title:'<script>alert("x")</script>',evidence:[{label:'unsafe',status:'verified',url:'javascript:alert(1)'}]});assert.strictEqual(r.ok,true);assert.ok(r.svg.includes('&lt;script&gt;'));assert.ok(!r.svg.includes('<script>'));assert.ok(!r.svg.includes('javascript:'));});
check('fails closed for invalid status and oversized collections',()=>{assert.strictEqual(dashboard.renderDashboard({...valid,findings:[{label:'bad',status:'green'}]}).ok,false);assert.strictEqual(dashboard.renderDashboard({...valid,metrics:Array(25).fill({label:'many',status:'unknown'})}).ok,false);});
check('keeps missing evidence explicit',()=>{const r=dashboard.renderDashboard({title:'Empty evidence'});assert.strictEqual(r.ok,true);assert.ok(r.svg.includes('No evidence references supplied'));assert.ok(r.svg.includes('REVISION NOT PROVIDED'));});
check('rejects non-object models',()=>{assert.strictEqual(dashboard.validateModel(null).ok,false);assert.strictEqual(dashboard.renderDashboard([]).ok,false);});
check('removes XML-invalid control characters from text',()=>{const r=dashboard.renderDashboard({...valid,title:'safe\u0001title',findings:[{label:'check\u0007label',status:'passed',detail:'detail\u001ftext'}]});assert.strictEqual(r.ok,true);assert.ok(!/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(r.svg));assert.ok(r.svg.includes('safetitle'));assert.ok(r.svg.includes('checklabel'));});
check('renders validated reusable visualization panels',()=>{const r=dashboard.renderDashboard({...valid,visualizations:[{type:'progress-ring',title:'Coverage',value:65},{type:'bar-chart',title:'Checks',data:[{label:'Pass',value:4},{label:'Fail',value:1}]}]});assert.equal(r.ok,true);assert.ok(r.svg.includes('VISUAL INTELLIGENCE'));assert.ok(r.svg.includes('Coverage'));assert.ok(r.svg.includes('Checks'));});
check('rejects invalid visualization models before rendering',()=>{assert.equal(dashboard.renderDashboard({...valid,visualizations:[{type:'progress-ring',title:'Bad',value:140}]}).ok,false);});
require('./svg-visualization.test.js');
require('../tools/test/status-engine.test.js');
console.log('PASS '+count+' status dashboard SVG checks');
