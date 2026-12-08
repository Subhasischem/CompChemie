'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const pages=['index','organic','physical','ncert','pyq','exam','lab','offline','ai','account','classroom','worksheet'];
for(const p of pages){const html=read(p+'.html');assert(html.includes('href="./mobile.css"'),p+' responsive stylesheet missing');assert(html.includes('src="./mobile.js"'),p+' mobile controls missing');const viewport=html.match(/<meta name="viewport" content="([^"]+)"/)?.[1];assert(viewport?.includes('viewport-fit=cover'),p+' missing safe-area viewport');assert(!/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?:[,\s]|$)/i.test(viewport),p+' blocks browser zoom')}
const css=read('mobile.css');assert(css.includes('@media screen'));assert(css.includes('@media print'));assert(css.includes('prefers-reduced-motion'));new vm.Script(read('mobile.js'));
const sw=read('sw.js');for(const p of ['mobile.css','mobile.js'])assert(sw.includes("'"+p+"'"),p+' not cached');
const version=sw.match(/CACHE='([^']+)'/)[1];assert(read('premium.js').includes(version),'dashboard cache version mismatch');
console.log('Mobile integration checks passed for '+pages.length+' pages. Static checks only: device layout and assistive technology require separate testing.');
