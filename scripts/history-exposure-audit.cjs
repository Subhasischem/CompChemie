'use strict';
const fs=require('node:fs'),vm=require('node:vm'),cp=require('node:child_process'),assert=require('node:assert/strict');
const git=(args)=>cp.execFileSync('git',args,{encoding:'utf8',maxBuffer:128*1024*1024});
const c=vm.createContext({});vm.runInContext(fs.readFileSync('offline-files.js','utf8'),c);
const protectedNames=new Set([...Object.keys(c.CC_OFFLINE_FILES),'CompChemie_PYQ_Library_v3.html','CompChemie_PYQ_Library_v4.html','CompChemie_PYQ_Source_Index_v3.json','CompChemie_PYQ_Source_Index_v4.json','CompChemie_Phase5_Android_Project.zip']);
assert.equal(protectedNames.size,151);
const sensitive=p=>protectedNames.has(p.split('/').pop());
const refs=fs.readFileSync(process.argv[2],'utf8').trim().split('\n').map(l=>l.trim().split(/\s+/));
assert(refs.length);
const report=[];
for(const [sha,ref] of refs){
 assert(/^[0-9a-f]{40}$/.test(sha)&&/^refs\/(heads|tags|pull)\//.test(ref));
 const commit=git(['rev-parse',sha+'^{commit}']).trim();
 const tip=git(['ls-tree','-r','--name-only',commit]).trim().split('\n');
 const historical=git(['log','--full-history','--format=','--name-only',commit,'--']).split('\n').filter(Boolean);
 const hits=[...new Set(historical.filter(sensitive))];
 const other=[...new Set(historical.filter(p=>/\.(pdf|zip|apk|jks|keystore|gpg|dump|7z|rar)$/i.test(p)&&!sensitive(p)))];
 report.push({ref,sha,commit,reachableCommits:Number(git(['rev-list','--count',commit]).trim()),protectedAtTip:tip.filter(sensitive).length,protectedHistoricalPaths:hits.length,otherArchivePaths:other});
}
const main=report.find(x=>x.ref==='refs/heads/main');assert(main&&main.protectedAtTip===0,'Public main still contains known protected paths');
console.log(JSON.stringify({scope:'reachable public refs; known protected paths and archive filename candidates, not proof of absence of renamed or embedded copies',refs:report},null,2));
