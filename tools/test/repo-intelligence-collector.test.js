'use strict';
const assert=require('node:assert/strict');
const {collect,attempt}=require('../repo-intelligence-collector');
function response(body,status=200,link=''){return{ok:status>=200&&status<300,status,headers:{get:n=>n.toLowerCase()==='link'?link:null},json:async()=>body};}
async function main(){
 const repo='NINO-MARIO/NINO',mainSha='a'.repeat(40),headSha='b'.repeat(40),calls=[];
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
 assert.equal(result.snapshot.pull_requests.data[0].head_sha,headSha);
 assert.equal(result.snapshot.pull_requests.data[0].base_sha,mainSha,'default-branch PR ancestry must use the freshly observed main SHA, not stale PR metadata');
 assert.ok(result.markdown.includes('PR \\| sample \\\\ injection'),'Markdown fields must escape pipes and backslashes');
 assert.equal(result.snapshot.pull_requests.data[0].exact_head_checks.status,'In progress','a newer in-progress attempt supersedes an older failure');
 assert.equal(result.snapshot.pull_requests.data[0].exact_head_checks.failed,0);
 assert.equal(result.snapshot.pull_requests.data[0].exact_head_checks.incomplete,1);
 assert.equal(result.snapshot.pull_requests.data[0].exact_head_checks.check_runs.length,2,'only the latest run per check name/app is reported');
 assert.equal(result.snapshot.pull_requests.data[0].ancestry.behind_by,0);
 assert.equal(result.snapshot.issues.data.items.length,1,'PRs must not be counted as Issues');
 assert.equal(result.snapshot.local_ledgers.bugs_worms.active_count,1);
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
 console.log('repo-intelligence collector: exact SHA, PR enrichment, issue filtering, read-only behavior and Unknown semantics passed');
}
main().catch(e=>{process.stderr.write(e.stack+'\n');process.exitCode=1;});
