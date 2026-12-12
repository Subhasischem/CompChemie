'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
function verify(root){
 const out=path.join(root,'public-shell-preview');
 const allow=JSON.parse(fs.readFileSync(path.join(root,'scripts/public-shell-allowlist.json'),'utf8'));
 const report=JSON.parse(fs.readFileSync(path.join(root,'public-shell-report.json'),'utf8'));
 const c=vm.createContext({});vm.runInContext(fs.readFileSync(path.join(root,'offline-files.js'),'utf8'),c);
 const protectedNames=new Set([...Object.keys(c.CC_OFFLINE_FILES),'CompChemie_PYQ_Library_v3.html','CompChemie_PYQ_Library_v4.html','CompChemie_PYQ_Source_Index_v3.json','CompChemie_PYQ_Source_Index_v4.json','CompChemie_Phase5_Android_Project.zip']);
 assert.equal(protectedNames.size,151);
 assert.equal(new Set(allow).size,allow.length);
 assert(!allow.includes('.nojekyll'));
 const expected=[...allow,'.nojekyll'].sort();
 assert.deepEqual(fs.readdirSync(out).sort(),expected,'Unexpected or missing public shell entry');
 assert.equal(report.count,allow.length);
 assert.equal(report.files.length,allow.length);
 assert.deepEqual(report.files.map(x=>x.name).sort(),[...allow].sort());
 let bytes=0;
 for(const name of expected){
  assert(/^[a-zA-Z0-9_.-]+$/.test(name)&&!protectedNames.has(name),'Protected or invalid public path');
  assert(!/\.(zip|apk|sql|pdf|jks|keystore|dump|rar|7z)$/i.test(name),'Unexpected public archive');
  const file=path.join(out,name),stat=fs.lstatSync(file);
  assert(stat.isFile()&&stat.nlink===1,'Nonregular or linked public file');
  const data=fs.readFileSync(file);
  if(name==='.nojekyll'){assert.equal(data.length,0);continue;}
  const entry=report.files.find(x=>x.name===name);
  assert.equal(entry.bytes,data.length);assert.equal(entry.sha256,crypto.createHash('sha256').update(data).digest('hex'));
  assert.deepEqual(data,fs.readFileSync(path.join(root,name)),'Public file differs from reviewed source');
  bytes+=data.length;
 }
 assert.equal(report.bytes,bytes);
 return {allowlistedFiles:allow.length,markerFiles:1,bytes,knownProtectedFiles:0};
}
module.exports={verify};
if(require.main===module)console.log(JSON.stringify(verify(root)));
