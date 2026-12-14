'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {compareVersions, parseVersion, loadConfig, validateConfig, validateRepository}=require('../scripts/version-config.cjs');
test('canonical candidate and unchanged active shell sources',()=> {
 const c=validateRepository();
 assert.equal(c.android.versionName,'1.7.10');
 assert.equal(c.android.versionCode,180);
 assert.equal(c.cache.shellRevision,15);
 assert.equal(c.cache.nextShellRevision,16);
});
test('multi-digit semantic components compare numerically without collisions',()=>{
 assert.equal(compareVersions('1.7.10','1.7.9'),1);
 assert.equal(compareVersions('1.7.10','1.8.0'),-1);
 assert.equal(compareVersions('1.10.0','1.9.99'),1);
 assert.equal(compareVersions('1.7.10','1.7.10'),0);
 assert.equal(compareVersions('2.0.0','1.99.99'),1);
});
test('malformed and ambiguous stable versions rejected',()=>{
 for(const s of [null,1,'1.7','01.7.10','1.07.10','1.7.010','1.7.10-beta','1.7.10/evil','1.7.10\n','1000000000.0.0','android-v1.7.10']) assert.throws(()=>parseVersion(s));
});
test('Android code must be a monotonic safe integer',()=>{
 for(const code of [178,179,180.5,'180',2100000001]){
  const c=loadConfig(); c.android.versionCode=code; assert.throws(()=>validateConfig(c));
 }
});
test('semantic downgrade rejected even when versionCode rises',()=>{
 const c=loadConfig();c.android.versionName='1.7.8';assert.throws(()=>validateConfig(c));
});
test('web metadata is independent of Android version',()=>{
 const c=loadConfig();c.web.version='2.0.0';assert.doesNotThrow(()=>validateConfig(c));
 c.web.status='published';assert.throws(()=>validateConfig(c));
});
test('cache revision must advance independently and preserve data cache',()=>{
 const c=loadConfig();c.cache.nextShellRevision=15;assert.throws(()=>validateConfig(c));
 const d=loadConfig();d.cache.dataName='compchemie-data-v2';assert.throws(()=>validateConfig(d));
 const e=loadConfig();e.cache.shellName='compchemie-shell-1.7.10';assert.throws(()=>validateConfig(e));
});
test('application identity and known upgrade baseline cannot drift',()=>{
 const c=loadConfig();c.android.applicationId='com.compchemie.other';assert.throws(()=>validateConfig(c));
 const d=loadConfig();d.android.upgradeBaseline.versionCode=178;assert.throws(()=>validateConfig(d));
});
