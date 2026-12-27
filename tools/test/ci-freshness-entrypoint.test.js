'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {run}=require('../ci/pr-freshness.js');
const mainSha='1'.repeat(40), headSha='2'.repeat(40);
function response(body){return {ok:true,status:200,json:async()=>body};}
async function exercise(eventName,event,expectedCalls){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nino-freshness-'));
  const eventPath=path.join(dir,'event.json'), summaryPath=path.join(dir,'summary.md');
  fs.writeFileSync(eventPath,JSON.stringify(event));
  const saved={};
  for(const key of ['GH_REPO','GH_TOKEN','GH_EVENT_NAME','GH_EVENT_PATH','GITHUB_STEP_SUMMARY']) saved[key]=process.env[key];
  const originalFetch=global.fetch, originalLog=console.log, originalWarn=console.warn, originalError=console.error;
  const calls=[];
  global.fetch=async url=>{
    const value=String(url);calls.push(value);
    if(value.endsWith('/branches/main')) return response({commit:{sha:mainSha}});
    if(value.includes('/compare/main...')) return response({status:'ahead',behind_by:0,base_commit:{sha:mainSha},merge_base_commit:{sha:mainSha},head_commit:{sha:headSha}});
    if(value.includes('/pulls?state=open&per_page=100&page=')) return response([]);
    if(value.endsWith('/pulls/42')) return response({number:42,base:{ref:'main',sha:mainSha},head:{sha:headSha}});
    throw new Error('Unexpected GitHub API request: '+value);
  };
  process.env.GH_REPO='NINO-MARIO/NINO';process.env.GH_TOKEN='test-token';
  process.env.GH_EVENT_NAME=eventName;process.env.GH_EVENT_PATH=eventPath;process.env.GITHUB_STEP_SUMMARY=summaryPath;
  console.log=()=>{};console.warn=()=>{};console.error=()=>{};
  try{
    await run();
    assert.equal(calls.length,expectedCalls,'unexpected API call count for '+eventName);
    const summary=fs.readFileSync(summaryPath,'utf8');
    if(eventName==='pull_request_target') assert.match(summary,/PR base freshness: current/);
    else assert.match(summary,/Open PRs inspected: 0/);
  }finally{
    global.fetch=originalFetch;console.log=originalLog;console.warn=originalWarn;console.error=originalError;
    for(const [key,value] of Object.entries(saved)){if(value===undefined) delete process.env[key];else process.env[key]=value;}
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
(async()=>{
  await exercise('push',{ref:'refs/heads/main',after:mainSha},4);
  await exercise('schedule',{schedule:'17 3 * * *'},4);
  await exercise('workflow_dispatch',{inputs:{}},4);
  await exercise('pull_request_target',{pull_request:{number:42,base:{ref:'main',sha:mainSha},head:{sha:headSha}}},4);
  console.log('PR freshness watchdog executable entrypoint tests: 4 event paths passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
