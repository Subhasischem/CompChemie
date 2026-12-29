'use strict';
globalThis.CCOfflineCore=(()=>{
const DATA='compchemie-data-v1',SHELL='compchemie-shell-2.7.0';
const valid=p=>typeof p==='string'&&Object.prototype.hasOwnProperty.call(globalThis.CC_OFFLINE_FILES,p);
function groups(nx,phys){const all=Object.keys(globalThis.CC_OFFLINE_FILES);return [
{id:'worksheet',title:'School worksheets',page:'worksheet.html',files:['worksheet-engine.html']},
{id:'organic',title:'Advanced Organic Chemistry — entire bank',page:'organic.html',files:all.filter(p=>/^organic-/.test(p))},
{id:'pyq',title:'PYQs and Examination Centre — shared bank',page:'pyq.html',files:all.filter(p=>/^pyq-/.test(p))},
...nx.map(c=>({id:'nx-'+c.id,title:c.name,page:'ncert.html',files:c.files,bank:'NCERT Xtract'})),
...phys.map(c=>({id:'phys-'+c.id,title:c.name,page:'physical.html',files:c.files,bank:'Physical Numericals'}))];}
function summary(files,present){const found=files.filter(p=>present.has(p));return {count:found.length,total:files.length,ready:files.length>0&&found.length===files.length,bytes:files.reduce((n,p)=>n+(globalThis.CC_OFFLINE_FILES[p]||0),0),saved:found.reduce((n,p)=>n+(globalThis.CC_OFFLINE_FILES[p]||0),0)}}
function oldShells(names,current=SHELL){return names.filter(n=>/^compchemie-shell-\d+(?:\.\d+)+$/.test(n)&&n!==current)}
const shellFiles=['index.html','access-gate.css','access-gate.js','protected-content.js','protected-content-v2.js','bank-bootstrap-v2.js','bank-bootstrap.js','organic-ui.js','membership.html','membership.js','membership.css','membership-admin.html','membership-admin.js','share.html','worksheet-share-view.js','traffic.js','traffic.css','traffic-admin.html','traffic-admin.js','releases.html','classroom.html','classroom.css','classroom.js','classroom-grading.js','classroom-analytics.js','classroom-reports.js','classroom-reports.css','classroom-exams.js','classroom-exams.css','classroom-notifications.js','classroom-notifications.css','lab.html','lab.css','lab.js','lab-periodic.js','lab-molecules.js','lab-titration.js','lab-cell.js','lab-gas.js','lab-kinetics.js','offline.html','offline-engine.js','offline.js','offline.css','ai.html','ai.js','ai.css','exam.html','exam-engine.js','exam.js','exam.css','account.html','cloud.js','worksheet.html','worksheet-loader.js','worksheet-share.js','shared-worksheets.html','shared-worksheets.js','sharing-dashboard.css','worksheet-share.css','worksheet-qr.js','premium.js','premium.css','mobile.css','mobile.js','pwa.html','pwa.js','pwa-core.js','offline-files.js','pwa.css','question-quality.js','question-viewer.js','question-viewer.css','manifest.webmanifest','icon-192.png','icon-512.png','pyq.html','pyq-ui.js','organic.html','ncert.html','physical.html','xtract-catalog.js','physical-catalog.js'];return {DATA,SHELL,shellFiles,valid,groups,summary,oldShells};
})();
