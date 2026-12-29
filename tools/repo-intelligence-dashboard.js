#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const dashboard=require('../house/status-dashboard-svg.js');
function buildRepositoryIntelligenceDashboard(snapshot,options={}){
 const outputDir=path.resolve(options.outputDir||process.cwd());
 fs.mkdirSync(outputDir,{recursive:true});
 const model=dashboard.fromRepositoryIntelligence(snapshot);
 if(!model)throw new Error('Input is not a repository-intelligence snapshot with a full main SHA.');
 const rendered=dashboard.renderDashboard(model);
 if(!rendered.ok)throw new Error('Dashboard model validation failed: '+rendered.errors.join(', '));
 const viewerPath=options.viewerPath||path.join(__dirname,'..','house','status-dashboard-viewer.html');
 const libraryPath=options.libraryPath||path.join(__dirname,'..','house','status-dashboard-svg.js');
 let html=fs.readFileSync(viewerPath,'utf8');
 const library=fs.readFileSync(libraryPath,'utf8');
 const visualizationPath=options.visualizationPath||path.join(__dirname,'..','house','svg-visualization.js');
 const visualization=fs.readFileSync(visualizationPath,'utf8');
 const scriptTag='<script src="./svg-visualization.js"></script><script src="./status-dashboard-svg.js"></script>';
 if(html.split(scriptTag).length!==2)throw new Error('Viewer generator script markers missing or ambiguous.');
 if(library.includes('</script>')||visualization.includes('</script>'))throw new Error('Generator source contains an unsafe script terminator.');
 const encoded=Buffer.from(JSON.stringify(snapshot),'utf8').toString('base64');
 const bootstrap='<script>window.NINO_REPO_INTELLIGENCE=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob("'+encoded+'"),c=>c.charCodeAt(0))));</script>';
 html=html.replace(scriptTag,'<script>'+visualization+'</script><script>'+library+'</script>'+bootstrap);
 const boot='else {render(window.NINO_REPO_INTELLIGENCE||empty);';
 if(!html.includes(boot))throw new Error('Viewer does not support automatic repository snapshot loading.');
 const htmlPath=path.join(outputDir,'repo-intelligence-dashboard.html');
 const svgPath=path.join(outputDir,'repo-intelligence-dashboard.svg');
 fs.writeFileSync(htmlPath,html,{encoding:'utf8',flag:'w'});
 fs.writeFileSync(svgPath,rendered.svg,{encoding:'utf8',flag:'w'});
 return{htmlPath,svgPath,model,svg:rendered.svg,bytes:{html:Buffer.byteLength(html),svg:Buffer.byteLength(rendered.svg)}};
}
function main(argv){
 const input=path.resolve(argv[0]||'repo-intelligence.json');
 const outputDir=path.resolve(argv[1]||process.cwd());
 const snapshot=JSON.parse(fs.readFileSync(input,'utf8'));
 const result=buildRepositoryIntelligenceDashboard(snapshot,{outputDir});
 process.stdout.write('Generated self-contained dashboard HTML ('+result.bytes.html+' bytes) and SVG ('+result.bytes.svg+' bytes) for main '+snapshot.snapshot_main_sha+'.\n');
}
if(require.main===module){try{main(process.argv.slice(2));}catch(error){process.stderr.write('Repository dashboard generation failed: '+error.message+'\n');process.exitCode=1;}}
module.exports={buildRepositoryIntelligenceDashboard};
