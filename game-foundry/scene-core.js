(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root && root.window === root) root.ninoGameFoundrySceneCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  var LIMITS = Object.freeze({ nodes: 512, operations: 64, animations: 128, joints: 128, history: 64, idempotency: 256, errors: 100, vector: 100000, geometry: 10000 });
  var ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,95}$/;
  var PROJECT = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
  var HEX = /^#[0-9a-fA-F]{6}$/;
  var BAD = Object.create(null);
  BAD['__proto__'] = BAD.prototype = BAD.constructor = true;

  function err(code, path, message) { return { code: code, path: path || '$', message: message }; }
  function clone(v, path, seen, budget, depth) {
    path = path || '$'; seen = seen || new Set(); budget = budget || { n: 0 }; depth = depth || 0;
    if (++budget.n > 30000) throw err('INPUT_TOO_LARGE', path, 'Scene input exceeds the structural item budget.');
    if (depth > 40) throw err('INPUT_TOO_DEEP', path, 'Scene input exceeds the nesting limit.');
    if (v === null || typeof v === 'string' || typeof v === 'boolean') return v;
    if (typeof v === 'number') { if (!Number.isFinite(v)) throw err('NON_FINITE_NUMBER', path, 'Numbers must be finite.'); return v; }
    if (typeof v !== 'object') throw err('NON_JSON_VALUE', path, 'Only plain JSON values are accepted.');
    if (seen.has(v)) throw err('CYCLIC_INPUT', path, 'Cyclic input is not valid JSON data.');
    seen.add(v);
    var out, keys = Object.keys(v), i, k, d;
    if (Array.isArray(v)) {
      if (Object.getOwnPropertySymbols(v).length || Object.getOwnPropertyNames(v).length !== keys.length + 1 || keys.length !== v.length) throw err('NON_JSON_ARRAY', path, 'Arrays must be dense and cannot have custom properties.');
      out = [];
      for (i = 0; i < v.length; i++) {
        if (!Object.prototype.hasOwnProperty.call(v, i)) throw err('NON_JSON_ARRAY', path + '[' + i + ']', 'Sparse arrays are not accepted.');
        out.push(clone(v[i], path + '[' + i + ']', seen, budget, depth + 1));
      }
    } else {
      var proto = Object.getPrototypeOf(v);
      if ((proto !== Object.prototype && proto !== null) || Object.getOwnPropertySymbols(v).length || Object.getOwnPropertyNames(v).length !== keys.length) throw err('NON_PLAIN_OBJECT', path, 'Only plain enumerable data objects are accepted.');
      out = {};
      for (i = 0; i < keys.length; i++) {
        k = keys[i];
        if (BAD[k]) throw err('UNSAFE_KEY', path + '.' + k, 'Prototype-sensitive keys are not accepted.');
        d = Object.getOwnPropertyDescriptor(v, k);
        if (!d || !Object.prototype.hasOwnProperty.call(d, 'value')) throw err('ACCESSOR_NOT_ALLOWED', path + '.' + k, 'Getters and setters are not accepted.');
        out[k] = clone(d.value, path + '.' + k, seen, budget, depth + 1);
      }
    }
    seen.delete(v);
    return out;
  }
  function sortValue(v) {
    if (Array.isArray(v)) return v.map(sortValue);
    if (v && typeof v === 'object') { var o = {}, ks = Object.keys(v).sort(); ks.forEach(function (k) { o[k] = sortValue(v[k]); }); return o; }
    return v;
  }
  function canonicalStringify(v) { return JSON.stringify(sortValue(clone(v))); }
  function add(e, code, path, message) { if (e.length < LIMITS.errors) e.push(err(code, path, message)); }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function obj(v, p, e, allow) {
    if (!isObj(v)) { add(e, 'TYPE_OBJECT', p, 'Expected an object.'); return false; }
    if (allow) Object.keys(v).forEach(function (k) { if (allow.indexOf(k) < 0) add(e, 'UNKNOWN_PROPERTY', p + '.' + k, 'Property is not allowed by scene schema v1.'); });
    return true;
  }
  function req(v, list, p, e) { list.forEach(function (k) { if (!Object.prototype.hasOwnProperty.call(v, k)) add(e, 'REQUIRED', p + '.' + k, 'Required property is missing.'); }); }
  function str(v, p, e, min, max, re) {
    if (typeof v !== 'string') { add(e, 'TYPE_STRING', p, 'Expected a string.'); return; }
    if (min != null && v.length < min) add(e, 'STRING_TOO_SHORT', p, 'String is too short.');
    if (max != null && v.length > max) add(e, 'STRING_TOO_LONG', p, 'String is too long.');
    if (re && !re.test(v)) add(e, 'STRING_FORMAT', p, 'String format is invalid.');
  }
  function num(v, p, e, min, max, exclusive, integer) {
    if (typeof v !== 'number' || !Number.isFinite(v)) { add(e, 'TYPE_NUMBER', p, 'Expected a finite number.'); return; }
    if (integer && !Number.isInteger(v)) add(e, 'TYPE_INTEGER', p, 'Expected an integer.');
    if (min != null && (exclusive ? v <= min : v < min)) add(e, exclusive ? 'NUMBER_MIN_EXCLUSIVE' : 'NUMBER_MIN', p, 'Number is below the allowed range.');
    if (max != null && v > max) add(e, 'NUMBER_MAX', p, 'Number exceeds the allowed range.');
  }
  function en(v, list, p, e) { if (list.indexOf(v) < 0) add(e, 'ENUM_VALUE', p, 'Unsupported v1 value.'); }
  function vec(v, p, e) {
    if (!Array.isArray(v) || v.length !== 3) { add(e, 'VECTOR3', p, 'Expected a three-number vector.'); return; }
    for (var i = 0; i < 3; i++) num(v[i], p + '[' + i + ']', e, -LIMITS.vector, LIMITS.vector, false, false);
  }
  function color(v, p, e) { if (typeof v !== 'string' || !HEX.test(v)) add(e, 'COLOR_FORMAT', p, 'Expected a six-digit hexadecimal color.'); }

  function validateNode(n, i, e, ids) {
    var p = '$.nodes[' + i + ']';
    if (!obj(n, p, e, ['id','name','kind','parentId','transform','geometry','material','camera','light','parameters','tags','physics'])) return;
    req(n, ['id','name','kind','transform'], p, e);
    if (n.id !== undefined) { str(n.id,p+'.id',e,1,96,ID); if (typeof n.id === 'string') { if (ids.has(n.id)) add(e,'DUPLICATE_ID',p+'.id','Entity IDs must be unique across a scene.'); ids.add(n.id); } }
    if (n.name !== undefined) str(n.name,p+'.name',e,1,120);
    if (n.kind !== undefined) en(n.kind,['group','mesh','camera','light','marker'],p+'.kind',e);
    if (n.parentId !== undefined) str(n.parentId,p+'.parentId',e,1,96,ID);
    if (n.transform !== undefined && obj(n.transform,p+'.transform',e,['position','rotation','scale'])) ['position','rotation','scale'].forEach(function(k){if(n.transform[k]!==undefined)vec(n.transform[k],p+'.transform.'+k,e);});
    if (n.kind === 'mesh' && n.geometry === undefined) add(e,'MESH_GEOMETRY_REQUIRED',p+'.geometry','Mesh nodes require geometry.');
    if (n.geometry !== undefined && obj(n.geometry,p+'.geometry',e,['type','width','height','depth','radius','topRadius','bottomRadius','majorRadius','minorRadius','segments'])) {
      req(n.geometry,['type'],p+'.geometry',e);
      if(n.geometry.type!==undefined)en(n.geometry.type,['box','sphere','cylinder','cone','plane','torus'],p+'.geometry.type',e);
      ['width','height','depth','radius','bottomRadius','majorRadius','minorRadius'].forEach(function(k){if(n.geometry[k]!==undefined)num(n.geometry[k],p+'.geometry.'+k,e,0,LIMITS.geometry,true,false);});
      if(n.geometry.topRadius!==undefined)num(n.geometry.topRadius,p+'.geometry.topRadius',e,0,LIMITS.geometry,false,false);
      if(n.geometry.segments!==undefined)num(n.geometry.segments,p+'.geometry.segments',e,3,128,false,true);
    }
    if(n.material!==undefined&&obj(n.material,p+'.material',e,['color','metalness','roughness','opacity','doubleSided'])){
      if(n.material.color!==undefined)color(n.material.color,p+'.material.color',e);
      ['metalness','roughness','opacity'].forEach(function(k){if(n.material[k]!==undefined)num(n.material[k],p+'.material.'+k,e,0,1,false,false);});
      if(n.material.doubleSided!==undefined&&typeof n.material.doubleSided!=='boolean')add(e,'TYPE_BOOLEAN',p+'.material.doubleSided','Expected a boolean.');
    }
    if(n.kind==='camera'&&n.camera===undefined)add(e,'CAMERA_REQUIRED',p+'.camera','Camera nodes require camera settings.');
    if(n.camera!==undefined&&obj(n.camera,p+'.camera',e,['projection','fov','near','far'])){
      if(n.camera.projection!==undefined)en(n.camera.projection,['perspective','orthographic'],p+'.camera.projection',e);
      if(n.camera.fov!==undefined)num(n.camera.fov,p+'.camera.fov',e,1,179,false,false);
      if(n.camera.near!==undefined)num(n.camera.near,p+'.camera.near',e,0,null,true,false);
      if(n.camera.far!==undefined)num(n.camera.far,p+'.camera.far',e,0,null,true,false);
      if(typeof n.camera.near==='number'&&typeof n.camera.far==='number'&&n.camera.far<=n.camera.near)add(e,'CAMERA_RANGE',p+'.camera.far','Far distance must exceed near distance.');
    }
    if(n.kind==='light'&&n.light===undefined)add(e,'LIGHT_REQUIRED',p+'.light','Light nodes require light settings.');
    if(n.light!==undefined&&obj(n.light,p+'.light',e,['type','color','intensity'])){
      if(n.light.type!==undefined)en(n.light.type,['ambient','directional','point','spot'],p+'.light.type',e);
      if(n.light.color!==undefined)color(n.light.color,p+'.light.color',e);
      if(n.light.intensity!==undefined)num(n.light.intensity,p+'.light.intensity',e,0,10000,false,false);
    }
    if(n.parameters!==undefined&&obj(n.parameters,p+'.parameters',e)){
      var pk=Object.keys(n.parameters);if(pk.length>32)add(e,'PARAMETER_LIMIT',p+'.parameters','At most 32 parameters are allowed.');
      pk.forEach(function(k){var v=n.parameters[k];if(typeof v!=='string'&&typeof v!=='number'&&typeof v!=='boolean')add(e,'PARAMETER_TYPE',p+'.parameters.'+k,'Parameters must be scalar strings, numbers or booleans.');if(typeof v==='number'&&!Number.isFinite(v))add(e,'TYPE_NUMBER',p+'.parameters.'+k,'Parameter numbers must be finite.');});
    }
    if(n.tags!==undefined){if(!Array.isArray(n.tags))add(e,'TYPE_ARRAY',p+'.tags','Expected an array.');else{if(n.tags.length>16)add(e,'TAG_LIMIT',p+'.tags','At most 16 tags are allowed.');n.tags.forEach(function(v,j){str(v,p+'.tags['+j+']',e,0,48);});}}
    if(n.physics!==undefined&&obj(n.physics,p+'.physics',e,['bodyType','collider','mass','friction','restitution','isTrigger'])){
      if(n.physics.bodyType!==undefined)en(n.physics.bodyType,['static','dynamic','kinematic'],p+'.physics.bodyType',e);
      if(n.physics.collider!==undefined)en(n.physics.collider,['box','sphere','capsule','mesh'],p+'.physics.collider',e);
      if(n.physics.mass!==undefined)num(n.physics.mass,p+'.physics.mass',e,0,100000,true,false);
      ['friction','restitution'].forEach(function(k){if(n.physics[k]!==undefined)num(n.physics[k],p+'.physics.'+k,e,0,1,false,false);});
      if(n.physics.isTrigger!==undefined&&typeof n.physics.isTrigger!=='boolean')add(e,'TYPE_BOOLEAN',p+'.physics.isTrigger','Expected a boolean.');
    }
  }

  function validateScene(input) {
    var e=[],s;
    try{s=clone(input);}catch(x){return{ok:false,errors:[err(x.code||'INVALID_JSON',x.path||'$',x.message||'Invalid JSON data.')]};}
    if(!obj(s,'$',e,['schemaVersion','projectId','sceneId','revision','name','seed','settings','nodes','metadata','animations','joints']))return{ok:false,errors:e};
    req(s,['schemaVersion','projectId','sceneId','revision','name','seed','nodes'],'$',e);
    if(s.schemaVersion!==undefined&&s.schemaVersion!==1)add(e,'SCHEMA_VERSION','$.schemaVersion','Only schema version 1 is supported.');
    if(s.projectId!==undefined)str(s.projectId,'$.projectId',e,1,64,PROJECT);
    if(s.sceneId!==undefined)str(s.sceneId,'$.sceneId',e,1,64,PROJECT);
    if(s.revision!==undefined)num(s.revision,'$.revision',e,1,Number.MAX_SAFE_INTEGER,false,true);
    if(s.name!==undefined)str(s.name,'$.name',e,1,120);
    if(s.seed!==undefined)num(s.seed,'$.seed',e,0,4294967295,false,true);
    if(s.settings!==undefined&&obj(s.settings,'$.settings',e,['units','upAxis','quality','background'])){
      if(s.settings.units!==undefined)en(s.settings.units,['meters','centimeters','pixels'],'$.settings.units',e);
      if(s.settings.upAxis!==undefined)en(s.settings.upAxis,['Y','Z'],'$.settings.upAxis',e);
      if(s.settings.quality!==undefined)en(s.settings.quality,['low','medium','high'],'$.settings.quality',e);
      if(s.settings.background!==undefined)color(s.settings.background,'$.settings.background',e);
    }
    var ids=new Set(),nodeIds=new Set();
    if(s.nodes!==undefined){if(!Array.isArray(s.nodes))add(e,'TYPE_ARRAY','$.nodes','Expected an array.');else{
      if(s.nodes.length>LIMITS.nodes)add(e,'NODE_LIMIT','$.nodes','Scene exceeds the 512-node limit.');
      s.nodes.forEach(function(n,i){validateNode(n,i,e,ids);if(isObj(n)&&typeof n.id==='string')nodeIds.add(n.id);});
    }}
    if(s.metadata!==undefined&&obj(s.metadata,'$.metadata',e)){
      var mk=Object.keys(s.metadata);if(mk.length>32)add(e,'METADATA_LIMIT','$.metadata','At most 32 metadata properties are allowed.');
      mk.forEach(function(k){var v=s.metadata[k];if(v!==null&&typeof v!=='string'&&typeof v!=='number'&&typeof v!=='boolean')add(e,'METADATA_TYPE','$.metadata.'+k,'Metadata values must be scalar JSON values.');});
    }
    if(s.animations!==undefined){if(!Array.isArray(s.animations))add(e,'TYPE_ARRAY','$.animations','Expected an array.');else{
      if(s.animations.length>LIMITS.animations)add(e,'ANIMATION_LIMIT','$.animations','At most 128 animations are allowed.');
      s.animations.forEach(function(a,i){
        var p='$.animations['+i+']';if(!obj(a,p,e,['id','targetNodeId','property','interpolation','keyframes']))return;
        req(a,['id','targetNodeId','property','keyframes'],p,e);
        ['id','targetNodeId'].forEach(function(k){if(a[k]!==undefined){str(a[k],p+'.'+k,e,1,96,ID);if(k==='id'&&typeof a.id==='string'){if(ids.has(a.id))add(e,'DUPLICATE_ID',p+'.id','Entity IDs must be unique across a scene.');ids.add(a.id);}}});
        if(a.property!==undefined)en(a.property,['position','rotation','scale'],p+'.property',e);
        if(a.interpolation!==undefined)en(a.interpolation,['step','linear'],p+'.interpolation',e);
        if(a.keyframes!==undefined){if(!Array.isArray(a.keyframes))add(e,'TYPE_ARRAY',p+'.keyframes','Expected an array.');else{
          if(a.keyframes.length<1||a.keyframes.length>256)add(e,'KEYFRAME_LIMIT',p+'.keyframes','Animations require 1 to 256 keyframes.');
          var last=-1;a.keyframes.forEach(function(f,j){var q=p+'.keyframes['+j+']';if(!obj(f,q,e,['time','value']))return;req(f,['time','value'],q,e);if(f.time!==undefined){num(f.time,q+'.time',e,0,3600,false,false);if(typeof f.time==='number'&&f.time<=last)add(e,'KEYFRAME_ORDER',q+'.time','Keyframe times must be strictly increasing.');if(typeof f.time==='number')last=f.time;}if(f.value!==undefined)vec(f.value,q+'.value',e);});
        }}
      });
    }}
    if(s.joints!==undefined){if(!Array.isArray(s.joints))add(e,'TYPE_ARRAY','$.joints','Expected an array.');else{
      if(s.joints.length>LIMITS.joints)add(e,'JOINT_LIMIT','$.joints','At most 128 joints are allowed.');
      s.joints.forEach(function(j,i){
        var p='$.joints['+i+']';if(!obj(j,p,e,['id','kind','parentNodeId','childNodeId','axis','minimum','maximum']))return;
        req(j,['id','kind','parentNodeId','childNodeId'],p,e);
        ['id','parentNodeId','childNodeId'].forEach(function(k){if(j[k]!==undefined){str(j[k],p+'.'+k,e,1,96,ID);if(k==='id'&&typeof j.id==='string'){if(ids.has(j.id))add(e,'DUPLICATE_ID',p+'.id','Entity IDs must be unique across a scene.');ids.add(j.id);}}});
        if(j.kind!==undefined)en(j.kind,['fixed','revolute','prismatic'],p+'.kind',e);
        if(j.axis!==undefined){vec(j.axis,p+'.axis',e);if(Array.isArray(j.axis)&&j.axis.length===3&&j.axis.every(function(v){return typeof v==='number'&&Number.isFinite(v)&&v===0;}))add(e,'JOINT_AXIS_ZERO',p+'.axis','Joint axis cannot be zero.');}
        if(j.minimum!==undefined)num(j.minimum,p+'.minimum',e,-LIMITS.vector,LIMITS.vector,false,false);
        if(j.maximum!==undefined)num(j.maximum,p+'.maximum',e,-LIMITS.vector,LIMITS.vector,false,false);
        if(typeof j.minimum==='number'&&typeof j.maximum==='number'&&j.minimum>j.maximum)add(e,'JOINT_RANGE',p,'Joint minimum must not exceed maximum.');
      });
    }}
    if(Array.isArray(s.nodes)){
      var byId=new Map();s.nodes.forEach(function(n){if(isObj(n)&&typeof n.id==='string'&&!byId.has(n.id))byId.set(n.id,n);});
      s.nodes.forEach(function(n,i){if(!isObj(n)||typeof n.parentId!=='string')return;if(!byId.has(n.parentId))add(e,'PARENT_NOT_FOUND','$.nodes['+i+'].parentId','Parent node does not exist.');if(n.parentId===n.id)add(e,'HIERARCHY_CYCLE','$.nodes['+i+'].parentId','A node cannot parent itself.');});
      var visiting=new Set(),visited=new Set();
      function visit(id){if(visiting.has(id))return true;if(visited.has(id))return false;visiting.add(id);var n=byId.get(id),cycle=!!(n&&typeof n.parentId==='string'&&byId.has(n.parentId)&&visit(n.parentId));visiting.delete(id);visited.add(id);return cycle;}
      byId.forEach(function(_,id){if(visit(id))add(e,'HIERARCHY_CYCLE','$.nodes','Node parent hierarchy must be acyclic.');});
      if(Array.isArray(s.animations))s.animations.forEach(function(a,i){if(isObj(a)&&typeof a.targetNodeId==='string'&&!nodeIds.has(a.targetNodeId))add(e,'ANIMATION_TARGET_NOT_FOUND','$.animations['+i+'].targetNodeId','Animation target node does not exist.');});
      if(Array.isArray(s.joints))s.joints.forEach(function(j,i){if(!isObj(j))return;if(typeof j.parentNodeId==='string'&&!nodeIds.has(j.parentNodeId))add(e,'JOINT_NODE_NOT_FOUND','$.joints['+i+'].parentNodeId','Joint parent node does not exist.');if(typeof j.childNodeId==='string'&&!nodeIds.has(j.childNodeId))add(e,'JOINT_NODE_NOT_FOUND','$.joints['+i+'].childNodeId','Joint child node does not exist.');if(j.parentNodeId===j.childNodeId)add(e,'JOINT_SELF_LINK','$.joints['+i+']','A joint cannot connect a node to itself.');});
    }
    return{ok:e.length===0,errors:e};
  }

  function at(items,id){for(var i=0;i<items.length;i++)if(items[i]&&items[i].id===id)return i;return-1;}
  function opError(e,code,p,msg){add(e,code,p,msg);return false;}
  function applyOp(s,o,i,e){
    var p='$.operations['+i+']',n,k,idx;
    if(!obj(o,p,e))return false;
    if(typeof o.type!=='string')return opError(e,'OPERATION_TYPE',p+'.type','Operation type is required.');
    if(o.type==='node.add'){
      if(!obj(o,p,e,['type','node']))return false;
      if(!isObj(o.node)||typeof o.node.id!=='string')return opError(e,'NODE_REQUIRED',p+'.node','node.add requires a node with a stable id.');
      if(at(s.nodes,o.node.id)>=0)return opError(e,'DUPLICATE_ID',p+'.node.id','Node ID already exists.');
      s.nodes.push(clone(o.node));return true;
    }
    if(o.type==='node.update'){
      if(!obj(o,p,e,['type','id','changes']))return false;
      if(typeof o.id!=='string'||!isObj(o.changes)||!Object.keys(o.changes).length)return opError(e,'UPDATE_SHAPE',p,'node.update requires id and non-empty changes.');
      idx=at(s.nodes,o.id);if(idx<0)return opError(e,'NODE_NOT_FOUND',p+'.id','Node to update does not exist.');
      k=['name','transform','geometry','material','camera','light','parameters','tags','physics'];
      Object.keys(o.changes).forEach(function(x){if(k.indexOf(x)<0)add(e,'IMMUTABLE_OR_UNKNOWN_FIELD',p+'.changes.'+x,'Field cannot be changed through node.update.');});
      if(e.length)return false;n=s.nodes[idx];
      Object.keys(o.changes).forEach(function(x){if(x==='transform'&&isObj(o.changes.transform))n.transform=Object.assign({},n.transform||{},clone(o.changes.transform));else n[x]=clone(o.changes[x]);});
      return true;
    }
    if(o.type==='node.reparent'){
      if(!obj(o,p,e,['type','id','parentId']))return false;
      if(typeof o.id!=='string'||(o.parentId!==null&&typeof o.parentId!=='string'))return opError(e,'REPARENT_SHAPE',p,'node.reparent requires id and a parentId string or null.');
      idx=at(s.nodes,o.id);if(idx<0)return opError(e,'NODE_NOT_FOUND',p+'.id','Node to reparent does not exist.');
      if(o.parentId===null)delete s.nodes[idx].parentId;else s.nodes[idx].parentId=o.parentId;return true;
    }
    if(o.type==='node.remove'){
      if(!obj(o,p,e,['type','id'])||typeof o.id!=='string')return opError(e,'REMOVE_SHAPE',p+'.id','node.remove requires a node id.');
      idx=at(s.nodes,o.id);if(idx<0)return opError(e,'NODE_NOT_FOUND',p+'.id','Node to remove does not exist.');
      if(s.nodes.some(function(x){return x.parentId===o.id;}))return opError(e,'NODE_HAS_CHILDREN',p+'.id','Remove or reparent child nodes first.');
      if((s.animations||[]).some(function(x){return x.targetNodeId===o.id;}))return opError(e,'NODE_HAS_ANIMATIONS',p+'.id','Remove animations targeting this node first.');
      if((s.joints||[]).some(function(x){return x.parentNodeId===o.id||x.childNodeId===o.id;}))return opError(e,'NODE_HAS_JOINTS',p+'.id','Remove joints referencing this node first.');
      s.nodes.splice(idx,1);return true;
    }
    if(o.type==='scene.update'){
      if(!obj(o,p,e,['type','changes'])||!isObj(o.changes)||!Object.keys(o.changes).length)return opError(e,'UPDATE_SHAPE',p+'.changes','scene.update requires non-empty changes.');
      k=['name','seed','settings','metadata'];Object.keys(o.changes).forEach(function(x){if(k.indexOf(x)<0)add(e,'IMMUTABLE_OR_UNKNOWN_FIELD',p+'.changes.'+x,'Field cannot be changed through scene.update.');});
      if(e.length)return false;
      Object.keys(o.changes).forEach(function(x){if((x==='settings'||x==='metadata')&&isObj(o.changes[x]))s[x]=Object.assign({},s[x]||{},clone(o.changes[x]));else s[x]=clone(o.changes[x]);});return true;
    }
    if(o.type==='animation.add'){
      if(!obj(o,p,e,['type','animation'])||!isObj(o.animation)||typeof o.animation.id!=='string')return opError(e,'ANIMATION_REQUIRED',p+'.animation','animation.add requires a stable animation id.');
      s.animations=s.animations||[];if(at(s.animations,o.animation.id)>=0)return opError(e,'DUPLICATE_ID',p+'.animation.id','Animation ID already exists.');
      s.animations.push(clone(o.animation));return true;
    }
    if(o.type==='animation.update'){
      if(!obj(o,p,e,['type','id','changes'])||typeof o.id!=='string'||!isObj(o.changes)||!Object.keys(o.changes).length)return opError(e,'UPDATE_SHAPE',p,'animation.update requires id and non-empty changes.');
      idx=at(s.animations||[],o.id);if(idx<0)return opError(e,'ANIMATION_NOT_FOUND',p+'.id','Animation does not exist.');
      k=['targetNodeId','property','interpolation','keyframes'];Object.keys(o.changes).forEach(function(x){if(k.indexOf(x)<0)add(e,'IMMUTABLE_OR_UNKNOWN_FIELD',p+'.changes.'+x,'Field cannot be changed through animation.update.');});
      if(e.length)return false;Object.assign(s.animations[idx],clone(o.changes));return true;
    }
    if(o.type==='animation.remove'){
      if(!obj(o,p,e,['type','id'])||typeof o.id!=='string')return opError(e,'REMOVE_SHAPE',p+'.id','animation.remove requires an id.');
      idx=at(s.animations||[],o.id);if(idx<0)return opError(e,'ANIMATION_NOT_FOUND',p+'.id','Animation does not exist.');
      s.animations.splice(idx,1);return true;
    }
    if(o.type==='joint.add'){
      if(!obj(o,p,e,['type','joint'])||!isObj(o.joint)||typeof o.joint.id!=='string')return opError(e,'JOINT_REQUIRED',p+'.joint','joint.add requires a stable joint id.');
      s.joints=s.joints||[];if(at(s.joints,o.joint.id)>=0)return opError(e,'DUPLICATE_ID',p+'.joint.id','Joint ID already exists.');
      s.joints.push(clone(o.joint));return true;
    }
    if(o.type==='joint.update'){
      if(!obj(o,p,e,['type','id','changes'])||typeof o.id!=='string'||!isObj(o.changes)||!Object.keys(o.changes).length)return opError(e,'UPDATE_SHAPE',p,'joint.update requires id and non-empty changes.');
      idx=at(s.joints||[],o.id);if(idx<0)return opError(e,'JOINT_NOT_FOUND',p+'.id','Joint does not exist.');
      k=['kind','parentNodeId','childNodeId','axis','minimum','maximum'];Object.keys(o.changes).forEach(function(x){if(k.indexOf(x)<0)add(e,'IMMUTABLE_OR_UNKNOWN_FIELD',p+'.changes.'+x,'Field cannot be changed through joint.update.');});
      if(e.length)return false;Object.assign(s.joints[idx],clone(o.changes));return true;
    }
    if(o.type==='joint.remove'){
      if(!obj(o,p,e,['type','id'])||typeof o.id!=='string')return opError(e,'REMOVE_SHAPE',p+'.id','joint.remove requires an id.');
      idx=at(s.joints||[],o.id);if(idx<0)return opError(e,'JOINT_NOT_FOUND',p+'.id','Joint does not exist.');
      s.joints.splice(idx,1);return true;
    }
    return opError(e,'UNKNOWN_OPERATION',p+'.type','Operation is not in the v1 allowlist.');
  }

  function createStore(initial, options) {
    options=options||{};
    var maxHistory=Number.isInteger(options.maxHistory)?Math.max(1,Math.min(LIMITS.history,options.maxHistory)):32;
    var maxKeys=Number.isInteger(options.maxIdempotency)?Math.max(1,Math.min(LIMITS.idempotency,options.maxIdempotency)):128;
    var current;
    try{current=clone(initial);}catch(x){throw new Error('Invalid initial scene: '+(x.message||x.code));}
    var initialCheck=validateScene(current);
    if(!initialCheck.ok){var ie=new Error('Invalid initial scene: '+initialCheck.errors.map(function(x){return x.code+' at '+x.path;}).join(', '));ie.code='INVALID_INITIAL_SCENE';ie.errors=initialCheck.errors;throw ie;}
    var undo=[],redo=[],cache=new Map();
    function snap(){return clone(current);}
    function fail(code,errors){return{ok:false,code:code,revision:current.revision,errors:errors||[],snapshot:snap()};}
    function cas(expected){
      if(!Number.isInteger(expected)||expected<1)return fail('INVALID_EXPECTED_REVISION',[err('INVALID_EXPECTED_REVISION','$.expectedRevision','A positive integer expectedRevision is required.')]);
      if(expected!==current.revision)return fail('REVISION_CONFLICT',[err('REVISION_CONFLICT','$.expectedRevision','Scene revision changed; read the latest snapshot before retrying.')]);
      if(current.revision>=Number.MAX_SAFE_INTEGER)return fail('REVISION_EXHAUSTED',[err('REVISION_EXHAUSTED','$.revision','Scene revision cannot be incremented safely.')]);
      return null;
    }
    function keep(stack,value){stack.push(clone(value));while(stack.length>maxHistory)stack.shift();}
    function move(from,to,expected,label){
      var blocked=cas(expected);if(blocked)return blocked;
      if(!from.length)return fail(label==='undo'?'NO_UNDO':'NO_REDO',[err(label==='undo'?'NO_UNDO':'NO_REDO','$','No history entry is available.')]);
      var target=clone(from.pop());keep(to,current);target.revision=current.revision+1;
      var check=validateScene(target);if(!check.ok)return fail('HISTORY_INVALID',check.errors);
      current=target;return{ok:true,code:label.toUpperCase(),revision:current.revision,snapshot:snap(),replayed:false};
    }
    function remember(key,signature,result){cache.set(key,{signature:signature,result:clone(result)});while(cache.size>maxKeys)cache.delete(cache.keys().next().value);}
    return Object.freeze({
      getSnapshot:snap,
      getRevision:function(){return current.revision;},
      getHistoryState:function(){return{undoDepth:undo.length,redoDepth:redo.length};},
      serialize:function(){return canonicalStringify(current);},
      applyPatch:function(request){
        var r;try{r=clone(request);}catch(x){return fail(x.code||'INVALID_REQUEST',[err(x.code||'INVALID_REQUEST',x.path||'$',x.message||'Request must be JSON data.')]);}
        var re=[];
        if(!obj(r,'$',re,['expectedRevision','idempotencyKey','operations']))return fail('INVALID_REQUEST',re);
        req(r,['expectedRevision','idempotencyKey','operations'],'$',re);
        if(!Number.isInteger(r.expectedRevision)||r.expectedRevision<1)add(re,'INVALID_EXPECTED_REVISION','$.expectedRevision','A positive integer expectedRevision is required.');
        if(typeof r.idempotencyKey!=='string'||!/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(r.idempotencyKey))add(re,'INVALID_IDEMPOTENCY_KEY','$.idempotencyKey','A bounded idempotency key is required.');
        if(!Array.isArray(r.operations)||r.operations.length<1||r.operations.length>LIMITS.operations)add(re,'OPERATION_LIMIT','$.operations','A patch must contain 1 to 64 operations.');
        if(re.length)return fail('INVALID_REQUEST',re);
        var signature=canonicalStringify({expectedRevision:r.expectedRevision,operations:r.operations}),cached=cache.get(r.idempotencyKey);
        if(cached){if(cached.signature!==signature)return fail('IDEMPOTENCY_CONFLICT',[err('IDEMPOTENCY_CONFLICT','$.idempotencyKey','This key was already used for a different patch.')]);var replay=clone(cached.result);replay.replayed=true;return replay;}
        var blocked=cas(r.expectedRevision);if(blocked)return blocked;
        var next=clone(current),oe=[];
        for(var i=0;i<r.operations.length;i++){if(!applyOp(next,r.operations[i],i,oe)||oe.length)break;}
        if(oe.length)return fail('PATCH_REJECTED',oe);
        next.revision=current.revision+1;
        var checked=validateScene(next);if(!checked.ok)return fail('VALIDATION_FAILED',checked.errors);
        keep(undo,current);redo=[];current=next;
        var result={ok:true,code:'APPLIED',revision:current.revision,snapshot:snap(),replayed:false,operationCount:r.operations.length};
        remember(r.idempotencyKey,signature,result);return result;
      },
      undo:function(expected){return move(undo,redo,expected,'undo');},
      redo:function(expected){return move(redo,undo,expected,'redo');}
    });
  }
  return Object.freeze({version:'1.0.0',limits:LIMITS,validateScene:validateScene,canonicalStringify:canonicalStringify,createStore:createStore});
});