'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {assessPullRequest,run}=require('../ci/pr-freshness.js');
let passed=0;function check(name,fn){fn();passed++;console.log('ok   '+name);}
const admissionWorkflow=fs.readFileSync(path.join(__dirname,'../../.github/workflows/pr-script-water-treatment.yml'),'utf8');
check('trusted PR head revalidation explicitly receives the read-only GitHub token',()=>{
  const start=admissionWorkflow.indexOf('- name: Fetch PR head as data without executing it');
  const end=admissionWorkflow.indexOf('\n      - name:',start+1);
  assert.ok(start>=0 && end>start,'trusted PR data-fetch step must exist');
  const step=admissionWorkflow.slice(start,end);
  assert.ok(step.includes('          GH_TOKEN: ${{ github.token }}'),'trusted PR data-fetch step must receive GH_TOKEN');
});
const sha=n=>String(n).padStart(40,'0');
const compare=(status,behind,mergeBase,base=sha(1))=>({status,behind_by:behind,base_commit:{sha:base},merge_base_commit:{sha:mergeBase},requested_head_sha:sha(3),commits:[]});
check('PR on main with exact live ancestry passes',()=>assert.equal(assessPullRequest({eventBaseRef:'main',eventBaseSha:sha(1),liveBaseSha:sha(1),comparison:compare('ahead',0,sha(1))}).stale,false));
check('old queued event base is superseded by exact live-main ancestry',()=>{const r=assessPullRequest({eventBaseRef:'main',eventBaseSha:sha(1),liveBaseSha:sha(2),comparison:compare('ahead',0,sha(2),sha(2))});assert.equal(r.stale,false);assert.equal(r.baseSnapshotDrift,true);assert.match(r.reasons.join(' '),/event base snapshot was older/);});
check('PR based on a retired feature branch is flagged even when head contains live main',()=>{const r=assessPullRequest({eventBaseRef:'legacy-parent',eventBaseSha:sha(1),liveBaseSha:sha(2),comparison:compare('ahead',0,sha(2))});assert.equal(r.stale,true);assert.match(r.reasons.join(' '),/does not target the moving main base/);});
check('PR behind current main is detected',()=>{const r=assessPullRequest({liveBaseSha:sha(1),comparison:compare('behind',3,sha(3))});assert.equal(r.stale,true);assert.equal(r.behindBy,3);});
check('diverged history is detected',()=>assert.equal(assessPullRequest({liveBaseSha:sha(1),comparison:compare('diverged',1,sha(2))}).stale,true));
check('head ahead of live main is current only when merge-base equals main',()=>assert.equal(assessPullRequest({liveBaseSha:sha(1),comparison:compare('ahead',0,sha(1))}).stale,false));
check('PR identical to main is classified as no-diff rather than stale',()=>{const r=assessPullRequest({liveBaseSha:sha(1),comparison:compare('identical',0,sha(1))});assert.equal(r.stale,false);assert.equal(r.state,'no_diff');});
check('comparison against a stale base SHA is deferred without blocking',()=>{const r=assessPullRequest({liveBaseSha:sha(1),comparison:compare('ahead',0,sha(1),sha(2))});assert.equal(r.stale,false);assert.equal(r.state,'comparison_unstable');assert.match(r.reasons.join(' '),/did not use the exact current main SHA/);});
check('wrong merge-base is detected even when behind count is zero',()=>{const r=assessPullRequest({liveBaseSha:sha(1),comparison:compare('ahead',0,sha(2))});assert.equal(r.stale,true);assert.match(r.reasons.join(' '),/does not descend from the exact current main base/);});
check('compare request must bind the exact PR head SHA',()=>assert.throws(()=>assessPullRequest({eventHeadSha:sha(4),liveBaseSha:sha(1),comparison:compare('ahead',0,sha(1))}),/exact PR head SHA/));
check('malformed live main SHA fails closed',()=>assert.throws(()=>assessPullRequest({liveBaseSha:'bad',comparison:compare('ahead',0,sha(1))}),/SHA/));
check('missing or malformed compare data fails closed',()=>{assert.throws(()=>assessPullRequest({liveBaseSha:sha(1),comparison:null}),/compare response/);assert.throws(()=>assessPullRequest({liveBaseSha:sha(1),comparison:compare('behind',-1,sha(1))}),/behind_by/);assert.throws(()=>assessPullRequest({liveBaseSha:sha(1),comparison:{status:'ahead',behind_by:0,merge_base_commit:{sha:sha(1)},requested_head_sha:sha(3)}}),/base SHA/);assert.throws(()=>assessPullRequest({liveBaseSha:sha(1),comparison:{status:'ahead',behind_by:0,base_commit:{sha:sha(1)},requested_head_sha:sha(3)}}),/merge-base SHA/);assert.throws(()=>assessPullRequest({liveBaseSha:sha(1),comparison:{status:'ahead',behind_by:0,base_commit:{sha:sha(1)},merge_base_commit:{sha:sha(1)}}}),/exact head SHA/);});
console.log('Moving-main PR freshness watchdog tests: '+passed+' passed');

const mainSha=sha(10), headSha=sha(11);
function mockResponse(body){return {ok:true,status:200,json:async()=>body};}
async function exerciseEntrypoint(eventName,event,expectedCalls,openPrs=[]){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nino-freshness-'));
  const eventPath=path.join(dir,'event.json'), summaryPath=path.join(dir,'summary.md');
  fs.writeFileSync(eventPath,JSON.stringify(event));
  const keys=['GH_REPO','GH_TOKEN','GH_EVENT_NAME','GH_EVENT_PATH','GITHUB_STEP_SUMMARY'];
  const saved=Object.fromEntries(keys.map(key=>[key,process.env[key]]));
  const originalFetch=global.fetch, originalLog=console.log, originalWarn=console.warn, originalError=console.error;
  const calls=[];
  global.fetch=async url=>{
    const value=String(url);calls.push(value);
    if(value.endsWith('/branches/main')) return mockResponse({commit:{sha:mainSha}});
    if(value.includes('/compare/main...')) return mockResponse(eventName==='pull_request_target'?{status:'ahead',behind_by:0,base_commit:{sha:mainSha},merge_base_commit:{sha:mainSha},commits:[]}:{status:'diverged',behind_by:1,base_commit:{sha:mainSha},merge_base_commit:{sha:sha(9)},commits:[]});
    if(value.includes('/pulls?state=open&per_page=100&page=')) return mockResponse(openPrs);
    if(value.endsWith('/pulls/42')) return mockResponse({number:42,state:'open',base:{ref:'main',sha:mainSha},head:{sha:headSha}});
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
    else if(openPrs.length) {assert.match(summary,/Open PRs inspected: 1/);assert.match(summary,/Needs base migration\/refresh: 1/);}
    else assert.match(summary,/Open PRs inspected: 0/);
  }finally{
    global.fetch=originalFetch;console.log=originalLog;console.warn=originalWarn;console.error=originalError;
    for(const [key,value] of Object.entries(saved)){if(value===undefined) delete process.env[key];else process.env[key]=value;}
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
(async()=>{
  await exerciseEntrypoint('push',{ref:'refs/heads/main',after:mainSha},5,[{number:42,state:'open',base:{ref:'main',sha:sha(9)},head:{sha:headSha}}]);
  await exerciseEntrypoint('schedule',{schedule:'17 3 * * *'},4);
  await exerciseEntrypoint('workflow_dispatch',{inputs:{}},4);
  await exerciseEntrypoint('pull_request_target',{pull_request:{number:42,base:{ref:'main',sha:mainSha},head:{sha:headSha}}},4);
  console.log('PR freshness watchdog executable entrypoint tests: 4 event paths passed');
})().catch(error=>{console.error(error);process.exitCode=1;});
