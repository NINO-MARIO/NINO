'use strict';
const assert=require('node:assert/strict');
const viz=require('./svg-visualization.js');
let passed=0;function check(name,fn){fn();passed++;console.log('ok   svg-visualization: '+name);}
const sample=[
 {type:'progress-ring',title:'Coverage',value:72.5},
 {type:'bar-chart',title:'Checks',data:[{label:'Pass',value:8},{label:'Fail',value:2}]},
 {type:'line-chart',title:'Latency',data:[{label:'A',value:8},{label:'B',value:5},{label:'C',value:7}]},
 {type:'pie-chart',title:'Work mix',data:[{label:'Core',value:3},{label:'Docs',value:1}]},
 {type:'system-map',title:'Dependencies',nodes:[{id:'a',label:'Feed'},{id:'b',label:'Model'},{id:'c',label:'View'}],edges:[{from:'a',to:'b'},{from:'b',to:'c'}]},
 {type:'pixel-grid',title:'Pixel UI',pixels:[[0,7,7],[0,7,6],[0,0,0]]}
];
check('renders all six visual primitives deterministically',()=>{const a=viz.renderVisualizations(sample),b=viz.renderVisualizations(sample);assert.equal(a.ok,true);assert.equal(a.svg,b.svg);for(const token of ['<circle','<rect','<polyline','<line','<style>'])assert.ok(a.svg.includes(token));});
check('bounds component and series counts',()=>{assert.equal(viz.validate(Array(13).fill(sample[0])).ok,false);assert.equal(viz.validate([{type:'line-chart',title:'Long',data:Array(33).fill({label:'x',value:1})}]).ok,false);});
check('rejects invalid values, broken map edges and malformed pixel grids',()=>{assert.equal(viz.validate([{type:'progress-ring',title:'Bad',value:101}]).ok,false);assert.equal(viz.validate([{type:'system-map',title:'Bad',nodes:[{id:'a',label:'A'},{id:'b',label:'B'}],edges:[{from:'a',to:'missing'}]}]).ok,false);assert.equal(viz.validate([{type:'pixel-grid',title:'Bad',pixels:[[16]]}]).ok,false);});
check('escapes hostile labels and never accepts external markup or URLs',()=>{const r=viz.renderVisualizations([{type:'bar-chart',title:'<script>x</script>',data:[{label:'<img>',value:2}]}]);assert.equal(r.ok,true);assert.ok(r.svg.includes('&lt;script&gt;'));assert.ok(r.svg.includes('&lt;img&gt;'));assert.ok(!/<script|foreignObject|href=|javascript:|url\s*\(/i.test(r.svg));});
check('rejects overflow totals and invalid canvas geometry',()=>{assert.equal(viz.validate([{type:'pie-chart',title:'Overflow',data:[{label:'A',value:Number.MAX_VALUE},{label:'B',value:Number.MAX_VALUE}]}]).ok,false);assert.equal(viz.renderVisualizations(sample,{width:-1}).ok,false);});
check('renders system maps with prototype-like identifiers safely',()=>{const r=viz.renderVisualizations([{type:'system-map',title:'Prototype-safe',nodes:[{id:'__proto__',label:'A'},{id:'constructor',label:'B'}],edges:[{from:'__proto__',to:'constructor'}]}]);assert.equal(r.ok,true);assert.ok(r.svg.includes('A'));assert.ok(r.svg.includes('B'));});
check('supports reduced motion and a static empty result',()=>{assert.ok(viz.renderVisualizations([sample[0]]).svg.includes('prefers-reduced-motion'));assert.deepEqual(viz.renderVisualizations([]),{ok:true,errors:[],svg:'',height:0});});
console.log('PASS '+passed+' SVG visualization checks');
