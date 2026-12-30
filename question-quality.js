'use strict';
window.CCQ=(()=>{
 const repair={
 "OC-01-044":{asset:"0807b9b69dc51ec9bbe6",box:[.02,.759,.985,.921],mask:[0,.906,.83,.921]},
 "PW-08-M-052":{asset:"d2f0027950edeb080a2b6e4c",box:[.051,.708,.509,.914]}
 };
 const key="compchemie-hidden-incomplete-v094";
 let blocked=new Set();try{blocked=new Set(JSON.parse(localStorage.getItem(key)||"[]"))}catch(e){}
 function hidden(id){return blocked.has(id)}
 function hide(id){blocked.add(id);try{localStorage.setItem(key,JSON.stringify([...blocked]))}catch(e){}}
 function eligible(r,layout){return !hidden(r.id)&&(r.layout===layout||Boolean(repair[r.id]))}
 function image(src,alt,id,asset){
  const img=document.createElement("img");img.className="question";img.alt=alt;img.style.cssText="display:block;width:100%;height:auto;max-width:100%;object-fit:contain;cursor:zoom-in";
  const fix=repair[id];
  if(!fix||fix.asset!==asset){prepare(img,src,alt,id,asset);return img}
  prepare(img,null,alt,id,asset);window.CCQViewer?.remember(img,src);img.alt="Loading corrected individual question";const original=new Image();
  original.onload=()=>{try{const w=original.naturalWidth,h=original.naturalHeight,b=fix.box,x=Math.round(b[0]*w),y=Math.round(b[1]*h),x2=Math.round(b[2]*w),y2=Math.round(b[3]*h);const c=document.createElement("canvas");c.width=x2-x;c.height=y2-y;const ctx=c.getContext("2d");ctx.drawImage(original,x,y,c.width,c.height,0,0,c.width,c.height);if(fix.mask){const m=fix.mask;ctx.fillStyle="#fff";ctx.fillRect(Math.round(m[0]*w)-x,Math.round(m[1]*h)-y,Math.round(m[2]*w)-Math.round(m[0]*w),Math.round(m[3]*h)-Math.round(m[1]*h))}img.width=c.width;img.height=c.height;img.src=c.toDataURL("image/png");img.alt=alt}catch(e){fail(img,"Corrected question image could not load. Use Hide incomplete question or retry online.")}};
  original.onerror=()=>{fail(img,"Question image could not load. Use Hide incomplete question or retry online.")};original.src=src||"";return img;
 }
 function zoom(img,trigger=img){if(window.CCQViewer)CCQViewer.open(img,trigger);else if(img.src)window.open(img.src,'_blank','noopener')}
 const selector="#pictures img,#question img,#solution img,#solutionImages img,#key img,#directionImages img,#revpic img,#revkeys img,#review img";
 function fail(img,message){img.alt=message;img.dataset.ccqError="1";img.classList.add("ccq-image-error");img.dispatchEvent(new CustomEvent("ccq-image-error",{bubbles:true}));}
 function reservePng(img,src){
  const prefix='data:image/png;base64,';
  if(typeof src!=='string'||!src.startsWith(prefix))return;
  try{const h=atob(src.slice(prefix.length,prefix.length+32));if(h.length!==24||h.slice(0,8)!=='\x89PNG\r\n\x1a\n'||h.slice(12,16)!=='IHDR')return;const n=i=>h.charCodeAt(i)*16777216+h.charCodeAt(i+1)*65536+h.charCodeAt(i+2)*256+h.charCodeAt(i+3),w=n(16),v=n(20);if(w>0&&v>0&&w<=20000&&v<=20000){img.width=w;img.height=v}}catch{}
 }
 function prepare(img,src,alt,id,asset){img.alt=alt;img.decoding="async";reservePng(img,src);img.dataset.ccq="1";img.tabIndex=0;img.setAttribute("aria-label",alt+" — open image viewer");if(id)img.dataset.questionId=id;if(asset)img.dataset.assetId=asset;img.addEventListener("load",()=>{if(img.naturalHeight*20<img.naturalWidth||img.naturalHeight<24){img.dataset.ccqSuspect="1";}},{once:true});img.addEventListener("error",()=>fail(img,"Image unavailable — retry online or hide incomplete question"),{once:true});if(src!==null){if(typeof src==="string"&&src.length)img.src=src;else queueMicrotask(()=>fail(img,"Missing image asset — do not answer this incomplete question"));}return img;}
 function validAssets(ids,assets){return Array.isArray(ids)&&ids.length>0&&ids.every(a=>typeof assets?.[a]==="string"&&assets[a].length>0)}
 document.addEventListener("click",e=>{const im=e.target.closest?.(selector);if(im&&im.complete&&im.naturalWidth){e.preventDefault();e.stopImmediatePropagation();zoom(im)}},true);
 document.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&e.target.matches?.(selector)&&e.target.naturalWidth){e.preventDefault();zoom(e.target)}});
 function controls(){for(const im of document.querySelectorAll(selector)){if(im.closest('.ccq-viewer')||im.dataset.ccqControl||!im.parentElement)continue;im.dataset.ccqControl='1';const wrap=document.createElement('div');wrap.className='ccq-image-tools';const b=document.createElement('button');b.type='button';b.className='ccq-enlarge';b.textContent='Enlarge image';b.onclick=()=>{if(im.naturalWidth)zoom(im,b);else b.textContent='Image not ready — retry'};wrap.append(b);im.after(wrap);const flag=()=>{if(im.naturalWidth&&(im.naturalHeight*20<im.naturalWidth||im.naturalHeight<24)){const note=document.createElement('span');note.textContent='Possible thin source fragment — inspect before answering.';wrap.append(note);}};if(im.complete)flag();else im.addEventListener('load',flag,{once:true});}}
 let queued=false;const observer=new MutationObserver(records=>{if(queued||!records.some(r=>[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches?.('img')||n.querySelector?.('img')))))return;queued=true;requestAnimationFrame(()=>{queued=false;controls()})});function init(){observer.observe(document.body,{childList:true,subtree:true});controls()}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
 return {repair,hidden,hide,eligible,image,prepare,validAssets};
})();