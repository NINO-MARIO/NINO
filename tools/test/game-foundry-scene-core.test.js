(function () {
'use strict';
const assert = require('assert');
const core = require('../../game-foundry/scene-core.js');
function scene(extra) { return Object.assign({schemaVersion:1,projectId:'foundry-demo',sceneId:'main',revision:1,name:'Untitled Scene',seed:42,nodes:[]},extra||{}); }
function node(id,extra) { return Object.assign({id:id,name:id,kind:'group',transform:{position:[0,0,0],rotation:[0,0,0],scale:[1,1,1]}},extra||{}); }
function patch(store,revision,key,operations) { return store.applyPatch({expectedRevision:revision,idempotencyKey:key,operations:operations}); }

console.log('== Game Foundry Scene Core v1');
assert.strictEqual(core.validateScene(scene()).ok,true,'empty scene is valid');
assert.strictEqual(core.validateScene(scene({schemaVersion:2})).ok,false,'unknown schema version is rejected');
assert.strictEqual(core.validateScene(scene({projectId:'../escape'})).ok,false,'project IDs are bounded');
assert.strictEqual(core.validateScene(scene({nodes:[node('a',{transform:{position:[0,NaN,0]}})})).ok,false,'non-finite transforms are rejected');
assert.strictEqual(core.validateScene(scene({nodes:[node('a',{transform:{position:[0,0]}})})).ok,false,'malformed vectors are rejected');
assert.strictEqual(core.validateScene(scene({nodes:[node('a',{kind:'mesh'})]})).ok,false,'mesh requires geometry');
assert.strictEqual(core.validateScene(scene({nodes:[node('a',{kind:'camera'})]})).ok,false,'camera requires settings');
assert.strictEqual(core.validateScene(scene({nodes:[node('a',{kind:'light'})]})).ok,false,'light requires settings');
assert.strictEqual(core.validateScene(scene({nodes:[node('a'),node('a')]})).ok,false,'duplicate IDs are rejected');
assert.ok(core.validateScene(scene({nodes:[node('a',{parentId:'missing'})]})).errors.some(function(x){return x.code==='PARENT_NOT_FOUND';}),'missing parent is rejected');
assert.ok(core.validateScene(scene({nodes:[node('a',{parentId:'b'}),node('b',{parentId:'a'})]})).errors.some(function(x){return x.code==='HIERARCHY_CYCLE';}),'parent cycles are rejected');
assert.strictEqual(core.validateScene(scene({nodes:[node('a',{kind:'mesh',geometry:{type:'box',width:10001}})]})).ok,false,'geometry bounds are enforced');
assert.ok(core.validateScene(scene({nodes:[node('a',{kind:'camera',camera:{near:10,far:1}})]})).errors.some(function(x){return x.code==='CAMERA_RANGE';}),'camera range is coherent');

const many=[];for(let i=0;i<513;i++)many.push(node('n'+i));
assert.ok(core.validateScene(scene({nodes:many})).errors.some(function(x){return x.code==='NODE_LIMIT';}),'node budget is enforced');
assert.strictEqual(core.validateScene(scene({animations:[{id:'walk',targetNodeId:'missing',property:'position',keyframes:[{time:0,value:[0,0,0]}]}]})).ok,false,'animation target must exist');
assert.ok(core.validateScene(scene({nodes:[node('a'),node('b')],joints:[{id:'j',kind:'fixed',parentNodeId:'a',childNodeId:'b',minimum:4,maximum:2}]})).errors.some(function(x){return x.code==='JOINT_RANGE';}),'joint range is ordered');

const store=core.createStore(scene());
const addParts=[{type:'node.add',node:node('root')},{type:'node.add',node:node('cube',{kind:'mesh',parentId:'root',geometry:{type:'box',width:1,height:1,depth:1},material:{color:'#aabbcc'}})}];
const first=patch(store,1,'add-parts-1',addParts);
assert.strictEqual(first.ok,true,'multi-operation patch commits atomically');
assert.strictEqual(first.revision,2);
assert.strictEqual(first.snapshot.nodes.length,2);
const replay=patch(store,1,'add-parts-1',addParts);
assert.strictEqual(replay.replayed,true,'identical request is idempotently replayed');
assert.strictEqual(replay.revision,2);
assert.strictEqual(patch(store,1,'add-parts-1',[{type:'scene.update',changes:{name:'different'}}]).code,'IDEMPOTENCY_CONFLICT','same key cannot authorize a different patch');
assert.strictEqual(patch(store,1,'stale-1',[{type:'scene.update',changes:{name:'stale'}}]).code,'REVISION_CONFLICT','stale revision is rejected');

const before=store.getSnapshot();
const rejected=patch(store,2,'atomic-fail',[{type:'node.add',node:node('temporary')},{type:'node.reparent',id:'temporary',parentId:'not-there'}]);
assert.strictEqual(rejected.ok,false,'invalid patch is rejected');
assert.strictEqual(store.getRevision(),2,'rejected patch does not advance revision');
assert.deepStrictEqual(store.getSnapshot(),before,'rejected patch leaves no partial changes');

assert.strictEqual(patch(store,2,'rename-cube',[{type:'node.update',id:'cube',changes:{name:'Blue Cube'}}]).revision,3);
assert.strictEqual(store.undo(3).revision,4,'undo keeps revisions monotonic');
assert.strictEqual(store.getSnapshot().nodes[1].name,'cube');
assert.strictEqual(store.redo(4).revision,5,'redo keeps revisions monotonic');
assert.strictEqual(store.getSnapshot().nodes[1].name,'Blue Cube');
const detached=store.getSnapshot();detached.nodes[0].name='outside mutation';
assert.strictEqual(store.getSnapshot().nodes[0].name,'root','snapshots are defensive copies');
assert.strictEqual(patch(store,5,'empty-update',[{type:'node.update',id:'cube',changes:{}}]).code,'PATCH_REJECTED','empty changes are rejected');
assert.strictEqual(patch(store,5,'remove-root',[{type:'node.remove',id:'root'}]).code,'PATCH_REJECTED','parent with children cannot be removed');
assert.strictEqual(patch(store,5,'remove-cube',[{type:'node.remove',id:'cube'}]).ok,true);
assert.strictEqual(patch(store,6,'remove-root-now',[{type:'node.remove',id:'root'}]).ok,true);

const cyclic=core.createStore(scene({nodes:[node('a'),node('b',{parentId:'a'})]}));
assert.strictEqual(patch(cyclic,1,'cycle',[{type:'node.reparent',id:'a',parentId:'b'}]).code,'VALIDATION_FAILED','reparent cannot create a cycle');
assert.strictEqual(cyclic.getRevision(),1,'cycle rejection leaves revision unchanged');
assert.strictEqual(patch(cyclic,1,'detach',[{type:'node.reparent',id:'b',parentId:null}]).ok,true,'reparent to root is supported');

const linked=core.createStore(scene({nodes:[node('a'),node('b')]}));
assert.strictEqual(patch(linked,1,'add-animation',[{type:'animation.add',animation:{id:'walk',targetNodeId:'a',property:'position',interpolation:'linear',keyframes:[{time:0,value:[0,0,0]},{time:1,value:[1,0,0]}]}}]).ok,true);
assert.strictEqual(patch(linked,2,'add-joint',[{type:'joint.add',joint:{id:'joint-1',kind:'fixed',parentNodeId:'a',childNodeId:'b',axis:[0,1,0]}}]).ok,true);
assert.strictEqual(patch(linked,3,'remove-linked-node',[{type:'node.remove',id:'a'}]).code,'PATCH_REJECTED','referenced nodes cannot be removed');
assert.strictEqual(patch(linked,3,'remove-links',[{type:'animation.remove',id:'walk'},{type:'joint.remove',id:'joint-1'},{type:'node.remove',id:'a'}]).ok,true,'dependencies can be removed before their node atomically');

const bounded=core.createStore(scene());
const tooMany=[];for(let i=0;i<65;i++)tooMany.push({type:'node.add',node:node('x'+i)});
assert.strictEqual(patch(bounded,1,'too-many',tooMany).code,'INVALID_REQUEST','operation count is bounded');
const unsafe=JSON.parse('{"expectedRevision":1,"idempotencyKey":"unsafe","operations":[{"type":"scene.update","changes":{"__proto__":{"polluted":true}}}]}');
assert.strictEqual(bounded.applyPatch(unsafe).code,'INVALID_REQUEST','prototype-sensitive keys are rejected');
assert.strictEqual({}.polluted,undefined,'prototype was not modified');
assert.strictEqual(bounded.applyPatch({expectedRevision:1,idempotencyKey:'extra',operations:[{type:'scene.update',changes:{name:'ok'}}],unexpected:true}).code,'INVALID_REQUEST','unknown request fields are rejected');
assert.strictEqual(bounded.applyPatch({expectedRevision:1,idempotencyKey:'empty',operations:[{type:'scene.update',changes:{}}]}).code,'PATCH_REJECTED','empty scene changes are rejected');

assert.strictEqual(core.canonicalStringify({z:1,a:{y:2,b:3}}),core.canonicalStringify({a:{b:3,y:2},z:1}),'canonical serialization sorts keys deterministically');
console.log('Game Foundry Scene Core tests passed.');
})();