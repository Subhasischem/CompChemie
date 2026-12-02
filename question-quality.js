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
  if(!fix||fix.asset!==asset){img.src=src||"";return img}
  img.alt="Loading corrected individual question";const original=new Image();
  original.onload=()=>{try{const w=original.naturalWidth,h=original.naturalHeight,b=fix.box,x=Math.round(b[0]*w),y=Math.round(b[1]*h),x2=Math.round(b[2]*w),y2=Math.round(b[3]*h);const c=document.createElement("canvas");c.width=x2-x;c.height=y2-y;const ctx=c.getContext("2d");ctx.drawImage(original,x,y,c.width,c.height,0,0,c.width,c.height);if(fix.mask){const m=fix.mask;ctx.fillStyle="#fff";ctx.fillRect(Math.round(m[0]*w)-x,Math.round(m[1]*h)-y,Math.round(m[2]*w)-Math.round(m[0]*w),Math.round(m[3]*h)-Math.round(m[1]*h))}img.src=c.toDataURL("image/png");img.alt=alt}catch(e){img.alt="Corrected image could not load. Hide this question and retry online."}};
  original.onerror=()=>{img.alt="Question image could not load. Hide this question and retry online."};original.src=src||"";return img;
 }
 function zoom(src,alt){if(!src)return;const d=document.createElement("dialog");d.style.cssText="padding:12px;border:0;border-radius:10px;width:96vw;max-width:none;height:92dvh;max-height:none;box-sizing:border-box;overflow:auto;background:white;color:#123a50";const bar=document.createElement("div");bar.style.cssText="position:sticky;top:0;display:flex;gap:8px;align-items:center;background:white;padding:8px;z-index:1";const close=document.createElement("button"),plus=document.createElement("button"),minus=document.createElement("button");close.textContent="Close";plus.textContent="Zoom +";minus.textContent="Zoom −";for(const b of [close,plus,minus]){b.type="button";b.style.cssText="padding:10px;flex:1;min-width:0"}const im=document.createElement("img");im.src=src;im.alt=alt;let n=100;im.style.cssText="display:block;width:100%;max-width:none;height:auto;object-fit:contain";plus.onclick=()=>{n=Math.min(400,n+50);im.style.width=n+"%"};minus.onclick=()=>{n=Math.max(100,n-50);im.style.width=n+"%"};close.onclick=()=>d.close();bar.append(close,minus,plus);d.append(bar,im);document.body.append(d);d.addEventListener("close",()=>d.remove(),{once:true});d.showModal()}
 document.addEventListener("click",e=>{const im=e.target.closest&&e.target.closest("#pictures img,#question img,#solution img,#solutionImages img,#key img,#directionImages img,#revpic img,#revkeys img");if(im&&im.complete&&im.naturalWidth){e.preventDefault();e.stopImmediatePropagation();zoom(im.currentSrc||im.src,im.alt)}},true);
 return {repair,hidden,hide,eligible,image};
})();