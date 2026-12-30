import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const L=createRequire(import.meta.url)('../ai-learning.js');
test('calculation engine checks exact school-formula examples and physical units',()=>{
 const cases=[['molarity',['0.5','0.25'],2,'mol/L'],['moles',['18','18'],1,'mol'],['dilution',['2','25','100'],.5,'mol/L'],['gas',['1','273.15','22.414'],.99998,'atm'],['yield',['9','12'],75,'%']];
 for(const [kind,values,expected,unit] of cases){const result=L.calculate(kind,values);assert.ok(Math.abs(result.value-expected)<.0001,kind);assert.equal(result.unit,unit)}
 assert.match(L.calculate('yield',['12','10']).note,/exceeds 100/);
 for(const [kind,values] of [['molarity',['1','0']],['moles',['-2','18']],['dilution',['2','100','25']],['gas',['1','0','10']],['yield',['','10']],['yield',['0x10','20']],['yield',['Infinity','20']]])assert.throws(()=>L.calculate(kind,values));
 assert.throws(()=>L.calculate('__proto__',['1','2']));assert.equal(L.calculate('molarity',['0','1']).value,0);
});
