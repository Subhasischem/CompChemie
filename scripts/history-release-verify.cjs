'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const r=JSON.parse(fs.readFileSync(0,'utf8'));
assert.equal(r.id,470551739);assert.equal(r.tag_name,'android-v1.7.8');assert.equal(r.immutable,false);assert.equal(r.draft,false);
const expected=[
[837713413,'apk-info.txt','fdba1538cfc488655f04ee785274966ceaa88b2fc3787f361bf5047192931a9d'],
[837713414,'CompChemie-Studio-1.7.8-release.apk','fe8fa0f152f1890280613014b2363e57c622c19f099688506395177d385f2ce1'],
[837713412,'SHA256SUMS.txt','8856c132be97a7ad82e8506e7b5656ebc610c4e3b790e696778298426252cf30'],
[837713420,'signature.txt','3f3dd31ea3f42b7eef9552df7a0e359553070d04b9685094e100fa8630db0082']];
assert.equal(r.assets.length,4);
for(const [id,name,hash] of expected){const a=r.assets.find(x=>x.id===id);assert(a);assert.equal(a.name,name);assert.equal(a.digest,'sha256:'+hash)}
console.log(JSON.stringify({id:r.id,tag:r.tag_name,target:r.target_commitish,immutable:r.immutable,assets:expected}));
