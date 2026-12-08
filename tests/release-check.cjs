'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8');
const sw=read('sw.js'),core=sw.match(/const core=\[([^\]]+)\]/);
assert(core,'Service-worker core manifest not found');
const assets=[...core[1].matchAll(/'([^']+)'/g)].map(x=>x[1]);
assert(assets.length>20,'Unexpectedly small core manifest');
assert.equal(new Set(assets).size,assets.length,'Duplicate cache entries');
for(const asset of assets){assert(fs.statSync(path.join(root,asset)).isFile(),'Missing cache asset: '+asset);if(asset.endsWith('.js'))execFileSync(process.execPath,['--check',path.join(root,asset)],{stdio:'inherit'});}
execFileSync(process.execPath,['--check',path.join(root,'sw.js')],{stdio:'inherit'});
const manifest=JSON.parse(read('manifest.webmanifest'));
for(const icon of manifest.icons)assert(fs.existsSync(path.join(root,icon.src.split('?')[0])),'Missing manifest icon');
for(const file of fs.readdirSync(path.join(root,'supabase')).filter(f=>f.endsWith('.sql'))){
 const src=read('supabase/'+file),tags=new Map();
 for(const [tag] of src.matchAll(/\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/g))tags.set(tag,(tags.get(tag)||0)+1);
 for(const [tag,count] of tags)assert.equal(count%2,0,file+': unmatched '+tag);
 assert(!/\bas\s+\$\s*$|^\s*end\s+\$;/im.test(src),file+': invalid single-dollar delimiter');
}
console.log('Release static checks passed: '+assets.length+' core assets, JavaScript syntax, manifest icons and SQL delimiter pairs. This is not a database or browser test.');
