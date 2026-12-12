'use strict';
const fs=require('node:fs'),vm=require('node:vm'),cp=require('node:child_process'),assert=require('node:assert/strict');
const git=(args,cwd)=>cp.execFileSync('git',args,{cwd,encoding:'utf8',maxBuffer:128*1024*1024});
function verify(snapshot,root,main,rootTree,names,cwd){
  const refs=new Map(), checked=new Set();
  assert(/^[0-9a-f]{40}$/.test(root)&&/^[0-9a-f]{40}$/.test(main)&&/^[0-9a-f]{40}$/.test(rootTree));
  assert.equal(git(['rev-parse',root+'^{tree}'],cwd).trim(),rootTree,'Sanitized root tree changed');
  assert.equal(git(['rev-list','--max-parents=0',root],cwd).trim(),root,'Baseline is not parentless');
  for(const line of snapshot.trim().split('\n')){
    const m=/^([0-9a-f]{40})\t(refs\/(?:heads\/.+|tags\/.+|pull\/[1-9][0-9]*\/(?:head|merge)))$/.exec(line);
    assert(m,'Invalid or unsupported advertised ref');
    const [,sha,ref]=m;
    assert(!refs.has(ref),'Duplicate advertised ref');
    refs.set(ref,sha);
    // Validate the exact fetched object, not a stale local branch or an arbitrary SHA.
    const local=ref.replace(/^refs\//,'refs/audit/');
    assert.equal(git(['rev-parse','--verify',local],cwd).trim(),sha,'Advertised ref changed during fetch');
    const commit=git(['rev-parse',sha+'^{commit}'],cwd).trim();
    assert.equal(git(['rev-list','--max-parents=0',commit],cwd).trim(),root,'Unexpected history root');
    // Inspect every reachable tree, including files introduced then removed and merge parents.
    for(const c of git(['rev-list',commit],cwd).trim().split('\n')){
      if(checked.has(c))continue;
      const paths=git(['ls-tree','-r','-z','--name-only',c],cwd).split('\0');
      assert(!paths.some(p=>names.has(p.split('/').pop())),'Protected path in reachable history');
      checked.add(c);
    }
  }
  assert.equal(refs.get('refs/heads/main'),main,'Main checkout does not match remote');
  assert.equal(refs.get('refs/tags/android-v1.7.8'),root,'Original release tag changed');
  assert.equal([...refs.keys()].filter(r=>r.startsWith('refs/tags/')).length,1,'Unexpected release tag');
  return {refs:refs.size,commits:checked.size,protectedPaths:0};
}
module.exports={verify};
if(require.main===module){
  const c=vm.createContext({});vm.runInContext(fs.readFileSync('offline-files.js','utf8'),c);
  const names=new Set([...Object.keys(c.CC_OFFLINE_FILES),'CompChemie_PYQ_Library_v3.html','CompChemie_PYQ_Library_v4.html','CompChemie_PYQ_Source_Index_v3.json','CompChemie_PYQ_Source_Index_v4.json','CompChemie_Phase5_Android_Project.zip']);
  assert.equal(names.size,151);
  console.log(JSON.stringify(verify(fs.readFileSync(process.argv[2],'utf8'),process.argv[3],process.argv[4],process.argv[5],names)));
}
