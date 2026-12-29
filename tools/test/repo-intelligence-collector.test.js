'use strict';
const assert=require('node:assert/strict');
const {collect,attempt,collectAgentRuntime,buildEventActivity,resolveEventActivity,sanitizeRepositoryEvent}=require('../repo-intelligence-collector');
function response(body,status=200,link=''){return{ok:status>=200&&status<300,status,headers:{get:n=>n.toLowerCase()==='link'?link:null},json:async()=>body};}
async function main(){
 const repo='NINO-MARIO/NINO',mainSha='a'.repeat(40),headSha='b'.repeat(40),calls=[];
 const previousEvent={type:'push',after:'f'.repeat(40)};
 assert.deepEqual(resolveEventActivity(null,{event_activity:previousEvent}),previousEvent,'scheduled no-change scans must retain the last meaningful event');
 const newEvent={type:'issue_comment',comment_id:88};
 assert.equal(resolveEventActivity(newEvent,{event_activity:previousEvent}),newEvent,'a new event must replace the prior event observation');
 assert.equal(resolveEventActivity(null,null),null,'first scan without an event must remain Unknown');
 const commentEvent=buildEventActivity('issue_comment',{action:'edited',sender:{login:'reviewer'},issue:{id:10,number:4},comment:{id:88,body:'must never be copied into the feed',updated_at:'2026-12-29T03:04:05Z'}});
 assert.equal(commentEvent.type,'issue_comment');
 assert.equal(commentEvent.number,4);
 assert.equal(commentEvent.comment_id,88);
 assert.equal(commentEvent.revision_at,'2026-12-29T03:04:05Z');
 assert.equal(Object.prototype.hasOwnProperty.call(commentEvent,'body'),false,'raw comment text must never enter the event ledger');
 assert.equal(buildEventActivity('schedule',{}),null,'scheduled scans are not repository activity');
 const checkEvent=buildEventActivity('check_run',{action:'completed',check_run:{id:91,name:'External security scan',status:'completed',conclusion:'success',head_sha:'c'.repeat(40),app:{slug:'external-checker'},completed_at:'2026-12-29T03:05:00Z'}});
 assert.equal(checkEvent.check_run_id,91);
 assert.equal(checkEvent.app_slug,'external-checker');
 assert.equal(checkEvent.conclusion,'success');
 const pushEvent=buildEventActivity('push',{ref:'refs/heads/feature',before:'d'.repeat(40),after:'e'.repeat(40),sender:{login:'author'}});
 assert.equal(pushEvent.after,'e'.repeat(40));
 assert.equal(pushEvent.actor,'author');
 const protectionEvent=buildEventActivity('branch_protection_rule',{action:'edited',rule:{id:3,name:'main',enforcement:'active',required_status_checks:{strict:true}}});
 assert.match(protectionEvent.rule_digest,/^[0-9a-f]{64}$/);
 const apiEvent=sanitizeRepositoryEvent({id:'evt-1',type:'IssueCommentEvent',actor:{login:'reviewer'},created_at:'2026-12-29T03:06:00Z',payload:{action:'created',issue:{id:10,number:4},comment:{id:89,body:'private raw comment must not persist'}}});
 assert.equal(apiEvent.event_id,'evt-1');
 assert.equal(apiEvent.type,'IssueCommentEvent');
 assert.equal(apiEvent.number,4);
 assert.equal(apiEvent.resource_id,89);
 assert.equal(Object.prototype.hasOwnProperty.call(apiEvent,'body'),false,'repository event history must omit raw comment bodies');
 const data={
 '/git/ref/heads/main':{object:{sha:mainSha}},
 '':{full_name:repo,default_branch:'main',visibility:'public',html_url:'https://github.com/'+repo},
 '/branches?per_page=100':[{name:'main'}],
 '/pulls?state=open&sort=updated&direction=desc&per_page=100':[{number:3,title:'PR | sample \\ injection',html_url:'https://github.com/'+repo+'/pull/3',state:'open',draft:false,base:{ref:'main',sha:'c'.repeat(40)},head:{ref:'feature',sha:headSha}}],
 '/issues?state=open&sort=updated&direction=desc&per_page=100':[{number:4,title:'Issue',html_url:'https://github.com/'+repo+'/issues/4',labels:[],assignees:[]},{number:3,pull_request:{url:'x'}}],
 '/actions/workflows?per_page=100':{workflows:[{id:1,name:'CI'}]},
 '/actions/runs?per_page=100':{workflow_runs:[]},
 '/actions/artifacts?per_page=100':{artifacts:[]},
 '/releases?per_page=100':[],
 '/rulesets?per_page=100':[],
 '/code-scanning/alerts?state=open&per_page=100':[],
 '/dependabot/alerts?state=open&per_page=100':[],
 '/secret-scanning/alerts?state=open&per_page=100':[],
 '/events?per_page=100':[{id:'evt-1',type:'IssueCommentEvent',actor:{login:'reviewer'},created_at:'2026-12-29T03:06:00Z',payload:{action:'created',issue:{id:10,number:4},comment:{id:89,body:'must not appear'}}}],
 '/branches/main/protection':{required_status_checks:{strict:true}},
 ['/commits/'+mainSha+'/status']:{statuses:[{context:'ci',state:'success'}]},
 ['/commits/'+mainSha+'/check-runs?per_page=100']:{check_runs:[{name:'CI',status:'completed',conclusion:'success'}]},
 ['/compare/'+mainSha+'...'+headSha]:{status:'ahead',ahead_by:1,behind_by:0,merge_base_commit:{sha:mainSha}},
 ['/commits/'+headSha+'/check-runs?per_page=100']:{check_runs:[{name:'CI',status:'completed',conclusion:'failure',created_at:'2026-12-29T00:00:00Z'},{name:'CI',status:'in_progress',conclusion:null,created_at:'2026-12-29T01:00:00Z'},{name:'superseded attempt',status:'completed',conclusion:'cancelled',created_at:'2026-12-29T00:30:00Z'}]},
 ['/commits/'+headSha+'/status']:{statuses:[]},
 '/pulls/3/reviews?per_page=100':[{user:{login:'reviewer'},state:'APPROVED',submitted_at:'2026-12-29T00:00:00Z'}]
 };
 const fake=async url=>{const u=new URL(url),key=u.pathname.replace('/repos/'+repo,'')+u.search;calls.push(key);return Object.prototype.hasOwnProperty.call(data,key)?response(data[key]):response({message:'denied'},403);};
 const result=await collect({repository:repo,api:'https://api.test',token:'test',fetch:fake,ledger:{active_bugs:[{}],active_worms:[],resolved_bugs:[],resolved_worms:[]},taskState:'present',buildState:'present'});
 assert.equal(result.snapshot.snapshot_main_sha,mainSha);
 assert.equal(result.snapshot.event_activity,null,'test collection without an event must not invent activity');
 assert.equal(result.snapshot.repository_events.status,'Partial','the bounded GitHub Events API window must never be labelled a complete event archive');
 assert.equal(result.snapshot.repository_events.data.items[0].event_id,'evt-1');
 assert.equal(Object.prototype.hasOwnProperty.call(result.snapshot.repository_events.data.items[0],'body'),false);
 const eventResult=await collect({repository:repo,api:'https://api.test',token:'test',fetch:fake,eventActivity:commentEvent});
 assert.deepEqual(eventResult.snapshot.event_activity,commentEvent,'sanitized event activity must be included in the machine-readable snapshot');

 assert.equal(result.snapshot.main_consistency.status,'Verified','main SHA must be re-read after all evidence collection');
 assert.equal(result.snapshot.main_consistency.confirmed_main_sha,mainSha);
 assert.equal(result.snapshot.agent_runtime.status,'Unknown');
 assert.equal(result.snapshot.pull_requests.data[0].head_sha,headSha);
 assert.equal(result.snapshot.pull_requests.data[0].base_sha,mainSha,'default-branch PR ancestry must use the freshly observed main SHA, not stale PR metadata');
 assert.ok(result.markdown.includes('PR \\| sample \\\\ injection'),'Markdown fields must escape pipes and backslashes');
 assert.equal(result.snapshot.pull_requests.data[0].exact_head_checks.status,'In progress','a newer in-progress attempt supersedes an older failure');
 assert.equal(result.snapshot.pull_requests.data[0].exact_head_checks.failed,0);
 assert.equal(result.snapshot.pull_requests.data[0].exact_head_checks.pagination_complete,true);
 assert.equal(result.snapshot.pull_requests.data[0].exact_head_checks.incomplete,1);
 assert.equal(result.snapshot.pull_requests.data[0].exact_head_checks.check_runs.length,2,'only the latest run per check name/app is reported');
 assert.equal(result.snapshot.pull_requests.data[0].ancestry.behind_by,0);
 assert.equal(result.snapshot.issues.data.items.length,1,'PRs must not be counted as Issues');
 assert.equal(result.snapshot.local_ledgers.bugs_worms.active_count,1);
 assert.equal(result.snapshot.main_checks.check_runs.length,1);
 assert.equal(result.snapshot.main_checks.statuses.length,1);
 assert.equal(result.snapshot.main_checks.pagination_complete,true);
 assert.equal(result.snapshot.agent_runtime.status,'Unknown');
 assert.match(result.markdown,/read-only|GET requests/i);
 assert.ok(calls.every(x=>!/POST|PATCH|DELETE/.test(x)));
 const failedData={...data,['/commits/'+headSha+'/check-runs?per_page=100']:{check_runs:[{name:'CI',status:'completed',conclusion:'failure'}]}};
 const failedFetch=async url=>{const u=new URL(url),key=u.pathname.replace('/repos/'+repo,'')+u.search;return Object.prototype.hasOwnProperty.call(failedData,key)?response(failedData[key]):response({message:'denied'},403);};
 const failedResult=await collect({repository:repo,api:'https://api.test',token:'test',fetch:failedFetch});
 assert.equal(failedResult.snapshot.pull_requests.data[0].exact_head_checks.status,'Failed','actual failed checks remain failures');
 assert.equal(failedResult.snapshot.pull_requests.data[0].exact_head_checks.failed,1);
 const denied=await attempt(async()=>{const e=new Error('forbidden');e.status=403;throw e;});
 assert.equal(denied.status,'Unknown','permission denial must not be represented as zero');
 const hiddenFetch=async url=>{const u=new URL(url),key=u.pathname.replace('/repos/'+repo,'')+u.search;
  if(key==='/commits/'+mainSha+'/status'||key==='/commits/'+mainSha+'/check-runs?per_page=100'||key==='/commits/'+headSha+'/status'||key==='/commits/'+headSha+'/check-runs?per_page=100')return response({message:'denied'},403);
  return Object.prototype.hasOwnProperty.call(data,key)?response(data[key]):response({message:'denied'},403);
 };
 const hidden=await collect({repository:repo,api:'https://api.test',token:'test',fetch:hiddenFetch});
 assert.equal(hidden.snapshot.domains.main_checks.status,'Unknown');
 assert.equal(hidden.snapshot.main_checks.check_runs,null,'unreadable Main checks must not appear as an empty check list');
 assert.equal(hidden.snapshot.main_checks.statuses,null,'unreadable commit statuses must not appear as an empty list');
 assert.equal(hidden.snapshot.pull_requests.data[0].exact_head_checks.check_runs,null);
 assert.equal(hidden.snapshot.pull_requests.data[0].exact_head_checks.statuses,null);
 assert.equal(hidden.snapshot.pull_requests.data[0].exact_head_checks.coverage,'Partial');
 const noRegistry=await collectAgentRuntime({url:'',token:''});
 assert.equal(noRegistry.status,'Unknown');
 assert.equal(noRegistry.active_count,null,'unconfigured Sentinel must never become an inferred zero-agent inventory');
 const statusToken='agent-status-test-token-012345678901234567890';
 const registryRequests=[];
 const registry=await collectAgentRuntime({url:'https://sentinel.example.test',token:statusToken,fetch:async(url,options)=>{
  registryRequests.push({url:String(url),options});
  return{ok:true,status:200,text:async()=>JSON.stringify({ok:true,registry:{status:'partial',configured_agent_count:2,live_configured_agent_count:1,inventory_scope:'configured_per_instance_keys_only',inventory_complete:false,observed_at:'2026-12-29T03:00:00.000Z',agents:[
   {agent_id:'nino-runtime-one',status:'live',identity_status:'key_authenticated',capability_status:'within_configured_allowlist_self_report',provider:'nino-runtime',model:'node-task-worker',runtime_version:'node-test',capabilities:['runtime.health-check'],context_classes:['task-metadata'],egress_hosts:['api.github.com'],received_at:'2026-12-29T03:00:00.000Z',expires_at:'2026-12-29T03:01:30.000Z'},
   {agent_id:'nino-runtime-two',status:'unknown',reason:'No fresh authenticated heartbeat.'}
  ]}})};
 }});
 assert.equal(registry.registry_access_status,'Verified');
 assert.equal(registry.status,'Partial');
 assert.equal(registry.configured_agent_count,2);
 assert.equal(registry.live_configured_agent_count,1);
 assert.equal(registry.active_count,null,'configured keys are not a complete runtime inventory');
 assert.equal(registry.agents[0].identity_status,'key_authenticated');
 assert.equal(registry.agents[0].capability_status,'within_configured_allowlist_self_report');
 assert.equal(registryRequests[0].options.method,'GET');
 assert.equal(registryRequests[0].url,'https://sentinel.example.test/v1/agents/status');
 assert.equal(registryRequests[0].options.headers.Authorization,'Bearer '+statusToken);
 assert.ok(!JSON.stringify(registry).includes(statusToken),'operator credential must never enter the report');
 const unauthorized=await collectAgentRuntime({url:'https://sentinel.example.test',token:statusToken,fetch:async()=>({ok:false,status:401,text:async()=>''})});
 assert.equal(unauthorized.status,'Unknown','unauthenticated Sentinel access must remain Unknown');
 let mainReads=0;
 const movedFetch=async url=>{const u=new URL(url),key=u.pathname.replace('/repos/'+repo,'')+u.search;
  if(key==='/git/ref/heads/main'){mainReads++;return response({object:{sha:mainReads===1?mainSha:'d'.repeat(40)}});}
  return Object.prototype.hasOwnProperty.call(data,key)?response(data[key]):response({message:'denied'},403);
 };
 const pagedFetch=async url=>{const u=new URL(url),key=u.pathname.replace('/repos/'+repo,'')+u.search;
  if(key==='/commits/'+headSha+'/check-runs?per_page=100')return response(data[key],200,'<https://api.test/repos/'+repo+'/commits/'+headSha+'/check-runs?per_page=100&page=2>; rel="next"');
  if(key==='/commits/'+headSha+'/check-runs?per_page=100&page=2')return response({check_runs:[{name:'CI-extra',app:{id:2},status:'completed',conclusion:'success',created_at:'2026-12-29T02:00:00Z'}]});
  return Object.prototype.hasOwnProperty.call(data,key)?response(data[key]):response({message:'denied'},403);
 };
 const paged=await collect({repository:repo,api:'https://api.test',token:'test',fetch:pagedFetch});
 assert.equal(paged.snapshot.pull_requests.data[0].exact_head_checks.check_runs.length,3,'check runs from linked pages must all be included before latest-attempt grouping');
 assert.equal(paged.snapshot.pull_requests.data[0].exact_head_checks.pagination_complete,true);
 const historyCalls=[];
 const historyFetch=async url=>{const u=new URL(url),key=u.pathname.replace('/repos/'+repo,'')+u.search;historyCalls.push(key);
  if(key==='/actions/runs?per_page=100')return response({workflow_runs:[{id:1,name:'one'}]},200,'<https://api.test/repos/'+repo+'/actions/runs?per_page=100&page=2>; rel="next"');
  if(key==='/actions/runs?per_page=100&page=2')return response({workflow_runs:[{id:2,name:'two'}]},200,'<https://api.test/repos/'+repo+'/actions/runs?per_page=100&page=3>; rel="next"');
  if(key==='/actions/runs?per_page=100&page=3')return response({workflow_runs:[{id:3,name:'three'}]},200,'<https://api.test/repos/'+repo+'/actions/runs?per_page=100&page=4>; rel="next"');
  if(key==='/actions/runs?per_page=100&page=4')return response({workflow_runs:[{id:4,name:'four'}]});
  return Object.prototype.hasOwnProperty.call(data,key)?response(data[key]):response({message:'denied'},403);
 };
 const history=await collect({repository:repo,api:'https://api.test',token:'test',fetch:historyFetch,historyPageCap:4});
 assert.equal(history.snapshot.pagination_policy.history_max_pages,4);
 assert.equal(history.snapshot.workflow_runs.data.pages,4,'configurable history pagination must follow all pages within the configured cap');
 assert.equal(history.snapshot.workflow_runs.data.complete,true);
 assert.equal(history.snapshot.workflow_runs.data.observed_total,4);
 assert.ok(historyCalls.includes('/actions/runs?per_page=100&page=4'));
 await assert.rejects(()=>collect({repository:repo,api:'https://api.test',token:'test',fetch:fake,historyPageCap:21}),/historyPageCap/);
 const moved=await collect({repository:repo,api:'https://api.test',token:'test',fetch:movedFetch});
 assert.equal(moved.snapshot.main_consistency.status,'Stale','a moving main branch invalidates the snapshot');
 assert.equal(moved.snapshot.coverage.completeness,'Partial');
 assert.ok(moved.markdown.includes('Main consistency: **Stale**'));
 console.log('repo-intelligence collector: exact SHA, race detection, Agent Sentinel metadata, PR enrichment, read-only behavior and Unknown semantics passed');
}
main().catch(e=>{process.stderr.write(e.stack+'\n');process.exitCode=1;});
