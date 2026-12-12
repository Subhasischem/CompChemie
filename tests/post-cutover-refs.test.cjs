'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const {verify}=require('../scripts/post-cutover-refs.cjs');
function fixture(t){
 const cwd=fs.mkdtempSync(path.join(os.tmpdir(),'cc-ref-test-'));t.after(()=>fs.rmSync(cwd,{recursive:true,force:true}));
 const git=(...args)=>cp.execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 git('init','-b','main');git('config','user.name','Fixture');git('config','user.email','fixture@example.invalid');
 const commit=(file,body)=>{fs.writeFileSync(path.join(cwd,file),body);git('add','-A');git('commit','-m','fixture');return git('rev-parse','HEAD');};
 const root=commit('index.html','safe'),tree=git('rev-parse',root+'^{tree}'),main=commit('app.js','safe');
 const refs=new Map();
 function add(ref,sha){refs.set(ref,sha);git('update-ref',ref.replace(/^refs\//,'refs/audit/'),sha);}
 add('refs/heads/main',main);add('refs/tags/android-v1.7.8',root);
 const snapshot=()=>[...refs].map(([ref,sha])=>sha+'\t'+ref).join('\n')+'\n';
 const check=(s=snapshot())=>verify(s,root,main,tree,new Set(['protected.json']),cwd);
 return {git,commit,root,main,tree,add,snapshot,check,cwd};
}
test('sanitized development branch and PR head accepted',t=>{const f=fixture(t);const dev=f.commit('test.js','synthetic');f.add('refs/heads/security/test',dev);f.add('refs/pull/4/head',dev);assert.deepEqual(f.check(),{refs:4,commits:3,protectedPaths:0});});
test('protected file at branch tip rejected',t=>{const f=fixture(t);f.add('refs/heads/security/test',f.commit('protected.json','synthetic'));assert.throws(()=>f.check(),/Protected path/);});
test('deleted protected file still detected in history',t=>{const f=fixture(t);f.commit('protected.json','synthetic');fs.unlinkSync(path.join(f.cwd,'protected.json'));f.add('refs/pull/4/head',f.commit('another.js','safe'));assert.throws(()=>f.check(),/Protected path/);});
test('unrelated root rejected even with clean filenames',t=>{const f=fixture(t);const other=f.git('commit-tree',f.tree,'-m','unrelated');f.add('refs/heads/old',other);assert.throws(()=>f.check(),/Unexpected history root/);});
test('release tag movement rejected',t=>{const f=fixture(t);f.add('refs/tags/android-v1.7.8',f.main);assert.throws(()=>f.check(),/Original release tag changed/);});
test('extra tag rejected',t=>{const f=fixture(t);f.add('refs/tags/unexpected',f.root);assert.throws(()=>f.check(),/Unexpected release tag/);});
test('remote ref changing during fetch rejected',t=>{const f=fixture(t);const snap=f.snapshot();f.add('refs/heads/main',f.root);assert.throws(()=>f.check(snap),/Advertised ref changed/);});
test('duplicate ref rejected',t=>{const f=fixture(t);assert.throws(()=>f.check(f.snapshot()+f.snapshot()),/Duplicate advertised ref/);});
test('missing main or unsupported ref rejected',t=>{const f=fixture(t);assert.throws(()=>f.check(f.snapshot().split('\n').filter(l=>!l.endsWith('refs/heads/main')).join('\n')),/Main checkout/);assert.throws(()=>f.check(f.snapshot()+f.root+'\trefs/other/test\n'),/Invalid or unsupported/);});
test('merge ref with protected second-parent history rejected',t=>{const f=fixture(t);f.git('checkout','-b','side',f.root);const side=f.commit('protected.json','synthetic');const merge=f.git('commit-tree',f.git('rev-parse',f.main+'^{tree}'),'-p',f.main,'-p',side,'-m','synthetic merge');f.add('refs/pull/4/merge',merge);assert.throws(()=>f.check(),/Protected path/);});
