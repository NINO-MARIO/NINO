'use strict';
(function attach(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;if(root)root.NINOSvgVisualization=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
const MAX_COMPONENTS=12,MAX_POINTS=32,PALETTE=Object.freeze(['#0b1220','#1d2939','#344054','#667085','#98a2b3','#d0d5dd','#f9fafb','#22d3ee','#38bdf8','#818cf8','#a78bfa','#c084fc','#f472b6','#fb7185','#fbbf24','#34d399']);
const TYPES=new Set(['progress-ring','bar-chart','line-chart','pie-chart','system-map','pixel-grid']);
const clean=v=>String(v==null?'':v).replace(/[\u0000-\u001f\u007f-\u009f]/g,'').replace(/\p{Cf}/gu,ch=>ch==='\u200c'||ch==='\u200d'?ch:'').replace(/[\u034f\u115f\u1160\u17b4\u17b5\u2800\u3164\uffa0]/gu,'').slice(0,72);
const esc=v=>clean(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const num=v=>typeof v==='number'&&Number.isFinite(v);
const fail=errors=>({ok:false,errors});
function validate(items){
 if(!Array.isArray(items)||items.length>MAX_COMPONENTS)return fail(['visualizations_must_be_array_with_at_most_'+MAX_COMPONENTS+'_items']);
 const errors=[];
 items.forEach((c,i)=>{
  const p='visualizations['+i+']';
  if(!c||typeof c!=='object'||Array.isArray(c)){errors.push(p+'_must_be_object');return;}
  if(!TYPES.has(c.type)){errors.push(p+'_unsupported_type');return;}
  if(typeof c.title!=='string'||!clean(c.title)){errors.push(p+'_title_required');}
  if(c.type==='progress-ring'&&(!num(c.value)||c.value<0||c.value>100))errors.push(p+'_value_must_be_0_to_100');
  if(c.type==='bar-chart'||c.type==='line-chart'){
   const d=c.data,limit=c.type==='line-chart'?MAX_POINTS:8,min=c.type==='line-chart'?2:1;
   if(!Array.isArray(d)||d.length<min||d.length>limit||d.some(x=>!x||typeof x.label!=='string'||!clean(x.label)||!num(x.value)||x.value<0))errors.push(p+'_invalid_data');
  }
  if(c.type==='pie-chart'){const total=Array.isArray(c.data)?c.data.reduce((sum,x)=>sum+(num(x&&x.value)?x.value:0),0):0;if(!Array.isArray(c.data)||c.data.length<1||c.data.length>8||c.data.some(x=>!x||typeof x.label!=='string'||!clean(x.label)||!num(x.value)||x.value<0)||!Number.isFinite(total)||total<=0)errors.push(p+'_invalid_segments');}
  if(c.type==='system-map'){
   const ns=c.nodes,es=c.edges||[],ids=new Set();
   if(!Array.isArray(ns)||ns.length<2||ns.length>8||ns.some(n=>!n||typeof n.id!=='string'||!clean(n.id)||typeof n.label!=='string'||!clean(n.label)||ids.has(n.id)||(ids.add(n.id),false)))errors.push(p+'_invalid_nodes');
   if(!Array.isArray(es)||es.length>16||es.some(e=>!e||!ids.has(e.from)||!ids.has(e.to)||e.from===e.to))errors.push(p+'_invalid_edges');
  }
  if(c.type==='pixel-grid'){
   const g=c.pixels;
   if(!Array.isArray(g)||g.length<1||g.length>24||g.some(row=>!Array.isArray(row)||row.length<1||row.length>24||row.some(v=>v!==null&&(!Number.isInteger(v)||v<0||v>=PALETTE.length))))errors.push(p+'_invalid_pixel_grid');
   else if(g.some(row=>row.length!==g[0].length))errors.push(p+'_pixel_rows_must_have_equal_width');
  }
 });
 return{ok:errors.length===0,errors};
}
const text=(x,y,value,size=10,color='#d0d5dd',anchor='start',weight=400)=>'<text x="'+x+'" y="'+y+'" fill="'+color+'" font-size="'+size+'" font-weight="'+weight+'" text-anchor="'+anchor+'" font-family="Inter,Arial,sans-serif">'+esc(value)+'</text>';
function renderOne(c,x,y,w,h){
 const title=text(x+16,y+25,c.title,13,'#e5f3ff','start',700),base='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="12" fill="#101e2c" stroke="#29465c"/>';
 if(c.type==='progress-ring'){
  const cx=x+100,cy=y+124,r=52,circ=2*Math.PI*r,offset=circ*(1-c.value/100);
  return '<g>'+base+title+'<circle class="nino-viz-pulse" cx="'+cx+'" cy="'+cy+'" r="'+(r+8)+'" fill="none" stroke="#22d3ee" stroke-width="2" opacity=".5"/><circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="none" stroke="#344054" stroke-width="10"/><circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="none" stroke="#22d3ee" stroke-width="10" stroke-linecap="round" stroke-dasharray="'+circ.toFixed(2)+'" stroke-dashoffset="'+offset.toFixed(2)+'" transform="rotate(-90 '+cx+' '+cy+')"/>'+text(cx,cy+6,c.value.toFixed(0)+'%',22,'#f9fafb','middle',700)+text(x+180,y+111,c.value.toFixed(1)+' percent',12,'#9bb3c5')+text(x+180,y+133,'verified input only',10,'#667085')+'</g>';
 }
 if(c.type==='bar-chart'){
  const d=c.data,max=Math.max(1,...d.map(v=>v.value)),left=x+54,top=y+58,chartW=w-78,chartH=116,step=chartW/d.length,bars=d.map((v,i)=>{const bh=v.value/max*chartH,bx=left+i*step+step*.18;return '<rect x="'+bx.toFixed(2)+'" y="'+(top+chartH-bh).toFixed(2)+'" width="'+(step*.62).toFixed(2)+'" height="'+bh.toFixed(2)+'" rx="4" fill="'+PALETTE[7+i%9]+'"/>'+text(bx+step*.31,top+chartH+17,v.label,9,'#9bb3c5','middle')+text(bx+step*.31,top+chartH-bh-6,String(v.value),9,'#e5f3ff','middle',600);}).join('');
  return '<g>'+base+title+'<path d="M'+left+' '+top+'V'+(top+chartH)+'H'+(x+w-18)+'" fill="none" stroke="#475467"/>'+bars+'</g>';
 }
 if(c.type==='line-chart'){
  const d=c.data,max=Math.max(1,...d.map(v=>v.value)),min=Math.min(0,...d.map(v=>v.value)),range=Math.max(1,max-min),left=x+38,top=y+58,cw=w-62,ch=112,pts=d.map((v,i)=>({x:left+i*cw/(d.length-1),y:top+ch-(v.value-min)/range*ch})),poly=pts.map(p=>p.x.toFixed(1)+','+p.y.toFixed(1)).join(' ');
  return '<g>'+base+title+'<path d="M'+left+' '+top+'V'+(top+ch)+'H'+(x+w-20)+'" fill="none" stroke="#475467"/><polyline points="'+poly+'" fill="none" stroke="#22d3ee" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'+pts.map((p,i)=>'<circle cx="'+p.x.toFixed(1)+'" cy="'+p.y.toFixed(1)+'" r="3.5" fill="#f9fafb"/>'+text(p.x,top+ch+17,d[i].label,8,'#9bb3c5','middle')).join('')+'</g>';
 }
 if(c.type==='pie-chart'){
  const d=c.data,total=d.reduce((s,v)=>s+v.value,0),cx=x+116,cy=y+128,r=58,circ=2*Math.PI*r;let offset=0;
  const arcs=d.map((v,i)=>{const len=circ*v.value/total,part='<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="none" stroke="'+PALETTE[7+i%9]+'" stroke-width="18" stroke-dasharray="'+len.toFixed(2)+' '+(circ-len).toFixed(2)+'" stroke-dashoffset="'+(-offset).toFixed(2)+'" transform="rotate(-90 '+cx+' '+cy+')"/>';offset+=len;return part+'<circle cx="'+(x+224)+'" cy="'+(y+65+i*19)+'" r="4" fill="'+PALETTE[7+i%9]+'"/>'+text(x+235,y+69+i*19,v.label+' '+(v.value/total*100).toFixed(1)+'%',9,'#cbd5e1');}).join('');
  return '<g>'+base+title+'<circle cx="'+cx+'" cy="'+cy+'" r="'+r+'" fill="none" stroke="#344054" stroke-width="18"/>'+arcs+'</g>';
 }
 if(c.type==='system-map'){
  const ns=c.nodes,es=c.edges||[],cx=x+w/2,cy=y+126,rad=Math.min(78,ns.length*10+36),pos=Object.create(null);
  ns.forEach((n,i)=>{const a=-Math.PI/2+2*Math.PI*i/ns.length;pos[n.id]={x:cx+Math.cos(a)*rad,y:cy+Math.sin(a)*rad};});
  const lines=es.map(e=>'<line x1="'+pos[e.from].x.toFixed(1)+'" y1="'+pos[e.from].y.toFixed(1)+'" x2="'+pos[e.to].x.toFixed(1)+'" y2="'+pos[e.to].y.toFixed(1)+'" stroke="#22d3ee" stroke-opacity=".55" stroke-width="1.5"/>').join('');
  const nodes=ns.map((n,i)=>{const p=pos[n.id],col=PALETTE[7+i%9];return '<g><circle cx="'+p.x.toFixed(1)+'" cy="'+p.y.toFixed(1)+'" r="15" fill="#1d2939" stroke="'+col+'" stroke-width="2"/>'+text(p.x,p.y+31,n.label,9,'#e5f3ff','middle',600)+'</g>';}).join('');
  return '<g>'+base+title+lines+nodes+'</g>';
 }
 if(c.type==='pixel-grid'){
  const g=c.pixels,rows=g.length,cols=g[0].length,cell=Math.max(3,Math.min(8,Math.floor(160/cols),Math.floor(120/rows))),gw=cols*cell,gh=rows*cell,left=x+(w-gw)/2,top=y+52+(128-gh)/2;
  const cells=[];g.forEach((row,ry)=>row.forEach((v,cx)=>{if(v!==null)cells.push('<rect x="'+(left+cx*cell)+'" y="'+(top+ry*cell)+'" width="'+cell+'" height="'+cell+'" fill="'+PALETTE[v]+'"/>');}));
  return '<g>'+base+title+'<rect x="'+left+'" y="'+top+'" width="'+gw+'" height="'+gh+'" fill="#0b1220"/>'+cells.join('')+'</g>';
 }
 return '';
}
function renderVisualizations(items,options={}){
 const v=validate(items);if(!v.ok)return{ok:false,errors:v.errors,svg:'',height:0};
 if(!items.length)return{ok:true,errors:[],svg:'',height:0};
 const x=Number.isFinite(options.x)?options.x:32,y=Number.isFinite(options.y)?options.y:142,w=Number.isFinite(options.width)?options.width:896;if(x<0||x>10000||y<0||y>10000||w<240||w>4096||x+w>12000)return{ok:false,errors:['invalid_visualization_layout'],svg:'',height:0};const gap=24,pw=(w-gap)/2,ph=210,rowGap=16,parts=[];
 items.forEach((c,i)=>{const col=i%2,row=Math.floor(i/2);parts.push(renderOne(c,x+col*(pw+gap),y+row*(ph+rowGap),pw,ph));});
 const height=Math.ceil(items.length/2)*(ph+rowGap)-rowGap,animated=items.some(c=>c.type==='progress-ring');
 const style=animated?'<style>@keyframes nino-viz-pulse{0%,100%{opacity:.25}50%{opacity:.7}}.nino-viz-pulse{animation:nino-viz-pulse 2.4s ease-in-out infinite}@media(prefers-reduced-motion:reduce){.nino-viz-pulse{animation:none}}</style>':'';
 return{ok:true,errors:[],svg:style+parts.join(''),height};
}
return Object.freeze({validate,renderVisualizations,PALETTE});
});
