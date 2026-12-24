'use strict';
const assert=require('node:assert/strict');
const {assessPullRequest}=require('../ci/pr-freshness.js');
let passed=0;function check(name,fn){fn();passed++;console.log('ok   '+name);}
const sha=n=>String(n).padStart(40,'0');
check('exact event base passes',()=>assert.equal(assessPullRequest({eventBaseSha:sha(1),liveBaseSha:sha(1),comparison:{status:'identical',behind_by:0}}).stale,false));
check('base moved after event is detected',()=>{const r=assessPullRequest({eventBaseSha:sha(1),liveBaseSha:sha(2),comparison:{status:'ahead',behind_by:0}});assert.equal(r.stale,true);assert.match(r.reasons[0],/moved after the PR event/);});
check('PR behind current base is detected',()=>{const r=assessPullRequest({liveBaseSha:sha(1),comparison:{status:'behind',behind_by:3}});assert.equal(r.stale,true);assert.equal(r.behindBy,3);});
check('diverged history is detected',()=>assert.equal(assessPullRequest({liveBaseSha:sha(1),comparison:{status:'diverged',behind_by:1}}).stale,true));
check('head ahead of base is current',()=>assert.equal(assessPullRequest({liveBaseSha:sha(1),comparison:{status:'ahead',behind_by:0}}).stale,false));
check('malformed base SHA fails closed',()=>assert.throws(()=>assessPullRequest({liveBaseSha:'bad',comparison:{status:'ahead',behind_by:0}}),/SHA/));
check('missing and malformed compare data fail closed',()=>{assert.throws(()=>assessPullRequest({liveBaseSha:sha(1),comparison:null}),/compare response/);assert.throws(()=>assessPullRequest({liveBaseSha:sha(1),comparison:{status:'behind',behind_by:-1}}),/behind_by/);});
console.log('PR freshness watchdog tests: '+passed+' passed');
