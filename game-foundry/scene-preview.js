(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module && module.exports) module.exports = api;
  if (root && root.window === root) root.ninoGameFoundryScenePreview = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var core = root && root.ninoGameFoundrySceneCore;
  if (!core && typeof require === 'function') {
    try { core = require('./scene-core.js'); } catch (e) { core = null; }
  }

  var LIMITS = Object.freeze({ minWidth: 240, maxWidth: 1280, minHeight: 240, maxHeight: 960, segments: 32, svgChars: 900000, nodes: 512 });
  var NOTES = Object.freeze([
    'Static isometric preview only; animation, physics and gameplay are not simulated.',
    'Camera and light nodes are shown as scene markers; camera projection and dynamic lighting are not evaluated.'
  ]);

  function failure(code, message, details) {
    return { ok: false, code: code, errors: [{ code: code, message: message }].concat(details || []), svg: '', width: 0, height: 0, sceneRevision: null, nodeCount: 0, renderedNodeCount: 0, notes: NOTES.slice() };
  }
  function finite(n) { return typeof n === 'number' && Number.isFinite(n); }
  function vector(t, key, fallback) {
    var v = t && Array.isArray(t[key]) ? t[key] : fallback;
    return [v[0], v[1], v[2]];
  }
  function fmt(n) {
    if (!finite(n)) return '0';
    if (Math.abs(n) < 0.005) n = 0;
    return String(Number(n.toFixed(2)));
  }
  function xml(value) {
    return String(value == null ? '' : value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function color(value) { return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : '#79a8c7'; }
  function shade(hex, factor) {
    var c = hex.slice(1), out = '#';
    for (var i = 0; i < 6; i += 2) {
      var n = Math.max(0, Math.min(255, Math.round(parseInt(c.slice(i, i + 2), 16) * factor)));
      out += n.toString(16).padStart(2, '0');
    }
    return out;
  }
  function avg(values) { return values.length ? values.reduce(function (a, b) { return a + b; }, 0) / values.length : 0; }
  function applyLocal(point, transform) {
    var s = vector(transform, 'scale', [1, 1, 1]);
    var r = vector(transform, 'rotation', [0, 0, 0]);
    var p = vector(transform, 'position', [0, 0, 0]);
    var x = point[0] * s[0], y = point[1] * s[1], z = point[2] * s[2];
    var cx = Math.cos(r[0]), sx = Math.sin(r[0]);
    var cy = Math.cos(r[1]), sy = Math.sin(r[1]);
    var cz = Math.cos(r[2]), sz = Math.sin(r[2]);
    var y1 = y * cx - z * sx, z1 = y * sx + z * cx;
    var x2 = x * cy + z1 * sy, z2 = -x * sy + z1 * cy;
    var x3 = x2 * cz - y1 * sz, y3 = x2 * sz + y1 * cz;
    return [x3 + p[0], y3 + p[1], z2 + p[2]];
  }
  function axisPoint(x, vertical, depth, upAxis) { return upAxis === 'Z' ? [x, depth, vertical] : [x, vertical, depth]; }
  function project(point, upAxis) {
    if (upAxis === 'Z') return [point[0] - point[1], (point[0] + point[1]) * 0.5 - point[2], point[0] + point[1] - point[2]];
    return [point[0] - point[2], (point[0] + point[2]) * 0.5 - point[1], point[0] + point[2] - point[1]];
  }

  function renderSvg(scene, options) {
    options = options && typeof options === 'object' ? options : {};
    if (!core || typeof core.validateScene !== 'function' || typeof core.canonicalStringify !== 'function') return failure('SCENE_CORE_UNAVAILABLE', 'Scene Core is not available.');
    var width = options.width === undefined ? 640 : options.width;
    var height = options.height === undefined ? 480 : options.height;
    if (!Number.isInteger(width) || width < LIMITS.minWidth || width > LIMITS.maxWidth || !Number.isInteger(height) || height < LIMITS.minHeight || height > LIMITS.maxHeight) {
      return failure('INVALID_VIEWPORT', 'Preview dimensions must be integers within the supported viewport bounds.');
    }

    var checked = core.validateScene(scene);
    if (!checked || checked.ok !== true) return failure('INVALID_SCENE', 'Scene v1 validation failed.', checked && Array.isArray(checked.errors) ? checked.errors.slice(0, 10) : []);
    var snapshot;
    try { snapshot = JSON.parse(core.canonicalStringify(scene)); }
    catch (e) { return failure('INVALID_SCENE', 'Scene could not be safely canonicalized.'); }
    if (!snapshot || !Array.isArray(snapshot.nodes) || snapshot.nodes.length > LIMITS.nodes) return failure('NODE_LIMIT', 'Scene node budget is exceeded.');

    try {
      var nodes = snapshot.nodes;
      var byId = new Map(nodes.map(function (n) { return [n.id, n]; }));
      var upAxis = snapshot.settings && snapshot.settings.upAxis === 'Z' ? 'Z' : 'Y';
      var background = color(snapshot.settings && snapshot.settings.background || '#101522');
      var shapes = [];
      var rendered = new Set();

      function worldPoint(node, local) {
        var result = local.slice(), current = node, steps = 0;
        while (current) {
          if (++steps > LIMITS.nodes) throw new Error('Transform ancestry exceeds the scene node budget.');
          result = applyLocal(result, current.transform || {});
          if (!result.every(finite)) throw new Error('World transform is not finite.');
          current = current.parentId ? byId.get(current.parentId) : null;
        }
        return result;
      }
      function projected(node, local) { return project(worldPoint(node, local), upAxis); }
      function addPolygon(node, points, fill, opacity, label) {
        var ps = points.map(function (p) { return projected(node, p); });
        shapes.push({ type: 'polygon', points: ps, color: fill, opacity: opacity, depth: avg(ps.map(function (p) { return p[2]; })), label: label || node.name });
        rendered.add(node.id);
      }
      function dims(g, key, fallback) { return finite(g[key]) ? g[key] : fallback; }

      nodes.forEach(function (node) {
        var base = color(node.material && node.material.color);
        var opacity = node.material && finite(node.material.opacity) ? node.material.opacity : 1;
        if (node.kind === 'group') return;
        if (node.kind === 'marker' || node.kind === 'camera' || node.kind === 'light') {
          var c = projected(node, [0, 0, 0]);
          var size = node.kind === 'camera' ? 0.28 : 0.22;
          shapes.push({ type: node.kind, center: c, size: size, color: base, opacity: opacity, depth: c[2], label: node.name, bounds: [[c[0] - size, c[1] - size], [c[0] + size, c[1] + size]] });
          rendered.add(node.id);
          return;
        }
        if (node.kind !== 'mesh' || !node.geometry) return;
        var g = node.geometry;
        if (g.type === 'box') {
          var w = dims(g, 'width', 1) / 2, h = dims(g, 'height', 1) / 2, d = dims(g, 'depth', 1) / 2;
          var v = [
            axisPoint(-w,-h,-d,upAxis),axisPoint(w,-h,-d,upAxis),axisPoint(-w,h,-d,upAxis),axisPoint(w,h,-d,upAxis),
            axisPoint(-w,-h,d,upAxis),axisPoint(w,-h,d,upAxis),axisPoint(-w,h,d,upAxis),axisPoint(w,h,d,upAxis)
          ];
          addPolygon(node, [v[2],v[3],v[7],v[6]], shade(base,1.16), opacity);
          addPolygon(node, [v[4],v[5],v[7],v[6]], shade(base,0.88), opacity);
          addPolygon(node, [v[1],v[3],v[7],v[5]], shade(base,0.72), opacity);
        } else if (g.type === 'plane') {
          var pw = dims(g, 'width', 1) / 2, pd = dims(g, 'depth', 1) / 2;
          addPolygon(node, [axisPoint(-pw,0,-pd,upAxis),axisPoint(pw,0,-pd,upAxis),axisPoint(pw,0,pd,upAxis),axisPoint(-pw,0,pd,upAxis)], shade(base,0.96), opacity);
        } else if (g.type === 'sphere') {
          var radius = dims(g, 'radius', 0.5);
          var center = projected(node, [0,0,0]);
          var ax = projected(node, axisPoint(radius,0,0,upAxis)), ay = projected(node, axisPoint(0,radius,0,upAxis)), az = projected(node, axisPoint(0,0,radius,upAxis));
          var rx = Math.sqrt(Math.pow(ax[0]-center[0],2)+Math.pow(ay[0]-center[0],2)+Math.pow(az[0]-center[0],2));
          var ry = Math.sqrt(Math.pow(ax[1]-center[1],2)+Math.pow(ay[1]-center[1],2)+Math.pow(az[1]-center[1],2));
          shapes.push({type:'ellipse',center:center,rx:Math.max(0.5,rx),ry:Math.max(0.5,ry),color:base,opacity:opacity,depth:center[2],label:node.name,bounds:[[center[0]-rx,center[1]-ry],[center[0]+rx,center[1]+ry]]});
          rendered.add(node.id);
        } else if (g.type === 'cylinder' || g.type === 'cone') {
          var seg = Math.min(LIMITS.segments, Math.max(3, Number.isInteger(g.segments) ? g.segments : 16));
          var ch = dims(g, 'height', 1), rb = dims(g, 'bottomRadius', dims(g, 'radius', 0.5));
          var rt = dims(g, 'topRadius', g.type === 'cone' ? 0 : dims(g, 'radius', 0.5));
          var bottom = [], top = [];
          for (var ci = 0; ci < seg; ci++) {
            var angle = Math.PI * 2 * ci / seg;
            bottom.push(axisPoint(rb*Math.cos(angle),-ch/2,rb*Math.sin(angle),upAxis));
            top.push(axisPoint(rt*Math.cos(angle),ch/2,rt*Math.sin(angle),upAxis));
          }
          for (var si = 0; si < seg; si++) {
            var sn = (si + 1) % seg;
            var mid = Math.PI * 2 * (si + 0.5) / seg;
            addPolygon(node,[bottom[si],bottom[sn],top[sn],top[si]],shade(base,0.78+0.22*Math.max(0,Math.cos(mid))),opacity);
          }
          addPolygon(node,top,shade(base,1.12),opacity);
        } else if (g.type === 'torus') {
          var major = dims(g,'majorRadius',0.75), minor = dims(g,'minorRadius',0.25);
          var ts = Math.min(LIMITS.segments,Math.max(8,Number.isInteger(g.segments)?g.segments:24));
          var outer=[], inner=[];
          for (var ti=0;ti<ts;ti++) {
            var ta=Math.PI*2*ti/ts;
            outer.push(projected(node,axisPoint((major+minor)*Math.cos(ta),0,(major+minor)*Math.sin(ta),upAxis)));
            inner.push(projected(node,axisPoint((major-minor)*Math.cos(-ta),0,(major-minor)*Math.sin(-ta),upAxis)));
          }
          shapes.push({type:'torus',outer:outer,inner:inner,color:base,opacity:opacity,depth:avg(outer.map(function(p){return p[2];})),label:node.name});
          rendered.add(node.id);
        }
      });

      var bounds = [];
      shapes.forEach(function (shape) {
        if (shape.points) shape.points.forEach(function (p) { bounds.push([p[0],p[1]]); });
        if (shape.bounds) shape.bounds.forEach(function (p) { bounds.push(p); });
        if (shape.outer) shape.outer.concat(shape.inner).forEach(function (p) { bounds.push([p[0],p[1]]); });
      });
      var minX=0,maxX=0,minY=0,maxY=0;
      if (bounds.length) {
        minX=Math.min.apply(null,bounds.map(function(p){return p[0];}));
        maxX=Math.max.apply(null,bounds.map(function(p){return p[0];}));
        minY=Math.min.apply(null,bounds.map(function(p){return p[1];}));
        maxY=Math.max.apply(null,bounds.map(function(p){return p[1];}));
      }
      var spanX=Math.max(1,maxX-minX), spanY=Math.max(1,maxY-minY), pad=42;
      var scale=Math.min((width-pad*2)/spanX,(height-pad*2)/spanY,80);
      var offsetX=(width-spanX*scale)/2-minX*scale;
      var offsetY=(height-spanY*scale)/2-minY*scale;
      function screen(p) { return [p[0]*scale+offsetX,p[1]*scale+offsetY]; }
      function pointList(ps) { return ps.map(function(p){var q=screen(p);return fmt(q[0])+','+fmt(q[1]);}).join(' '); }
      function pathRing(ps) {
        if (!ps.length) return '';
        var q=screen(ps[0]), d='M '+fmt(q[0])+' '+fmt(q[1]);
        for(var i=1;i<ps.length;i++){q=screen(ps[i]);d+=' L '+fmt(q[0])+' '+fmt(q[1]);}
        return d+' Z';
      }
      function title(label) { return '<title>'+xml(label)+'</title>'; }
      function draw(shape) {
        var start='<g aria-label="'+xml(shape.label)+'">'+title(shape.label), end='</g>';
        var fill=' fill="'+shape.color+'" fill-opacity="'+fmt(shape.opacity)+'" stroke="#0b0d14" stroke-opacity="0.48" stroke-width="1.2" stroke-linejoin="round"';
        if(shape.type==='polygon') return start+'<polygon points="'+pointList(shape.points)+'"'+fill+'/>'+end;
        if(shape.type==='ellipse') { var c=screen(shape.center); return start+'<ellipse cx="'+fmt(c[0])+'" cy="'+fmt(c[1])+'" rx="'+fmt(shape.rx*scale)+'" ry="'+fmt(shape.ry*scale)+'"'+fill+'/>'+end; }
        if(shape.type==='torus') return start+'<path d="'+pathRing(shape.outer)+' '+pathRing(shape.inner)+'" fill="'+shape.color+'" fill-opacity="'+fmt(shape.opacity)+'" fill-rule="evenodd" stroke="#0b0d14" stroke-opacity="0.5" stroke-width="1.2"/>'+end;
        var c2=screen(shape.center), z=shape.size*scale;
        if(shape.type==='light') return start+'<circle cx="'+fmt(c2[0])+'" cy="'+fmt(c2[1])+'" r="'+fmt(z*0.48)+'" fill="'+shape.color+'" fill-opacity="'+fmt(shape.opacity)+'" stroke="#f4e5a0"/><path d="M '+fmt(c2[0]-z)+' '+fmt(c2[1])+' h '+fmt(z*2)+' M '+fmt(c2[0])+' '+fmt(c2[1]-z)+' v '+fmt(z*2)+'" stroke="'+shape.color+'" stroke-width="2"/>'+end;
        if(shape.type==='camera') return start+'<path d="M '+fmt(c2[0]-z)+' '+fmt(c2[1]-z*0.45)+' L '+fmt(c2[0]+z)+' '+fmt(c2[1]-z*0.45)+' L '+fmt(c2[0]+z*0.5)+' '+fmt(c2[1]+z*0.8)+' L '+fmt(c2[0]-z*0.5)+' '+fmt(c2[1]+z*0.8)+' Z" fill="'+shape.color+'" fill-opacity="'+fmt(shape.opacity)+'" stroke="#0b0d14"/><circle cx="'+fmt(c2[0])+'" cy="'+fmt(c2[1])+'" r="'+fmt(z*0.18)+'" fill="#101522"/>'+end;
        return start+'<polygon points="'+fmt(c2[0])+','+fmt(c2[1]-z)+' '+fmt(c2[0]+z)+','+fmt(c2[1])+' '+fmt(c2[0])+','+fmt(c2[1]+z)+' '+fmt(c2[0]-z)+','+fmt(c2[1])+'" fill="'+shape.color+'" fill-opacity="'+fmt(shape.opacity)+'" stroke="#0b0d14"/>'+end;
      }
      shapes.sort(function(a,b){return a.depth-b.depth;});
      var content = shapes.map(draw).join('');
      if (!shapes.length) content = '<text x="'+fmt(width/2)+'" y="'+fmt(height/2)+'" text-anchor="middle" fill="#c9c1d1" font-family="sans-serif" font-size="16">Empty scene</text>';
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+xml(snapshot.name)+'" data-scene-revision="'+snapshot.revision+'"><title>'+xml(snapshot.name)+'</title><desc>Deterministic static isometric preview of scene '+xml(snapshot.sceneId)+'.</desc><rect width="100%" height="100%" fill="'+background+'"/>'+content+'</svg>';
      if (svg.length > LIMITS.svgChars) return failure('SVG_SIZE_LIMIT','Preview output exceeds the bounded SVG size.');
      return {ok:true,code:'RENDERED',errors:[],svg:svg,width:width,height:height,sceneRevision:snapshot.revision,nodeCount:nodes.length,renderedNodeCount:rendered.size,notes:NOTES.slice()};
    } catch (e) {
      return failure('RENDER_FAILED','Scene preview could not be rendered safely.');
    }
  }

  return Object.freeze({version:'1.0.0',limits:LIMITS,renderSvg:renderSvg});
});
