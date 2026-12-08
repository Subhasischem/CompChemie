'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),cp=require('node:child_process');
const c=vm.createContext({});vm.runInContext(fs.readFileSync('offline-files.js','utf8'),c);
const names=Object.keys(c.CC_OFFLINE_FILES).sort();
assert.equal(names.length,146);
for(const n of names)assert(/^(?:worksheet-engine\.html|(?:organic-data|organic-images-\d+|pyq-records|pyq-images-\d+|xtract-\d{2}(?:-images-\d+)?|physical-\d{2}(?:-images-\d+)?)\.js)$/.test(n));
const legacy=['CompChemie_PYQ_Library_v3.html','CompChemie_PYQ_Library_v4.html','CompChemie_PYQ_Source_Index_v3.json','CompChemie_PYQ_Source_Index_v4.json','CompChemie_Phase5_Android_Project.zip'];
const paths=[...names,...legacy];assert.equal(new Set(paths).size,151);
const tracked=cp.execFileSync('git',['ls-files','-z'],{encoding:'utf8'}).split('\0');const present=paths.filter(n=>tracked.includes(n));assert(present.length===0||present.length===151,'Partial retirement state; stop');
if(process.argv[2]==='--apply'){assert.equal(process.env.CC_RETIRE_APPROVED,'yes');assert.equal(present.length,151);cp.execFileSync('git',['rm','--',...paths],{stdio:'inherit'});assert(!paths.some(n=>fs.existsSync(n)));}else{assert(!process.argv[2],'Unknown option');}
console.log(JSON.stringify({protected:146,legacy:5,tracked:present.length,action:process.argv[2]?'staged removal':'read-only plan'},null,2));