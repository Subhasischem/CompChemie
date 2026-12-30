'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
require('../learning-resources.js');
const {number,assess,goal}=globalThis.CCResources;
test('Decimal, fraction, scientific notation and Unicode forms agree',()=>{
 for(const s of ['.0025','1 / 400','2.5e-3','2.5 × 10⁻³','2.5 x 10^−3','2.5*10^-3'])assert.equal(number(s),0.0025,s);
 assert.equal(number('−2.5 × 10²'),-250);
 assert.equal(number('3 × 10⁺⁴'),30000);
});
test('Ambiguous or non-finite values are never graded',()=>{
 for(const s of ['','1 2','1. 2','1e 2','1,2','1/0','2.5 L','1e999','1e-999','1e','10^','× 10²','NaN','Infinity','0x10','1+1']){
  assert.ok(Number.isNaN(number(s)),s);assert.equal(assess(s,{numeric:0}),null);
 }
});
test('Relative tolerance includes both edges and zero is exact',()=>{
 for(const x of ['0.099','0.101'])assert.equal(assess(x,{numeric:.1}),true);
 assert.equal(assess('-99',{numeric:-100}),true);
 assert.equal(assess('101.1',{numeric:100}),false);
 assert.equal(assess('1e-12',{numeric:0}),false);
 assert.equal(assess('-0',{numeric:0}),true);
});
test('Provisional, missing or unusable keys require manual review',()=>{
 for(const q of [{numeric:12,provisional:true},{numeric:NaN},{numeric:Infinity},{numeric:null},{}])assert.equal(assess('12',q),null);
});
test('All public chapter titles map to study objectives',()=>{
 const ctx={window:{}};
 for(const f of ['physical-catalog.js','xtract-catalog.js'])vm.runInNewContext(fs.readFileSync(f,'utf8'),ctx);
 const chapters=[...ctx.window.NX_CATALOG,...ctx.window.PHYS_CATALOG];
 for(const {name} of chapters)assert.notEqual(goal(name),goal(''),name);
 assert.match(goal('Ionic Equilibrium'),/charge and mass/);
 assert.match(goal('Stereochemistry',true),/spatial/);
});
