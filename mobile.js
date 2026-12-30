'use strict';
(()=>{const links=[['Home','index.html'],['Practice','index.html#practice'],['Progress','index.html#progress'],['Worksheets','worksheet.html'],['Exam Studio','exam.html'],['Virtual Chemistry Lab','lab.html'],['Offline Learning Tools','offline.html'],['Chemistry AI','ai.html'],['Classroom Studio','classroom.html'],['Account and backup','account.html'],['Offline downloads','pwa.html']];
const groups=[
 ['Workspace',[links[0],links[1],links[2]]],
 ['Practice & exams',[links[3],['Final Exam Booster','booster.html'],['Interactive PYQs','pyq.html'],['NCERT Xtract','ncert.html'],['Advanced Organic Chemistry','organic.html'],['Physical Numericals','physical.html'],['Entrance Practice MCQs','worksheet.html?tab=entrance8'],links[4]]],
 ['Study tools',[links[5],links[6],links[7],links[8]]],
 ['Account & downloads',[links[9],links[10]]]
];
const paths=['m3 10 9-7 9 7v10h-6v-7H9v7H3z','M4 19V5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0 0 4h14M8 7h8M8 11h8','M3 3v18h18M8 16v-5m5 5V7m5 9V4','M6 2h8l4 4v16H6zM14 2v5h5M9 11h6m-6 4h6'];
function el(tag,txt,cls){const e=document.createElement(tag);if(txt)e.textContent=txt;if(cls)e.className=cls;return e}
function anchor(label,url){const a=el('a',label);a.href='./'+url;return a}
function navigation(){let n=document.querySelector('.cc-bottom,nav[aria-label="Main navigation"]');if(!n){n=el('nav',null,'cc-bottom');n.setAttribute('aria-label','CompChemie navigation');links.slice(0,4).forEach(([label,url],i)=>{const a=anchor(label,url);a.replaceChildren();const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');for(const [k,v] of Object.entries({'viewBox':'0 0 24 24','width':'23','height':'23','fill':'none','stroke':'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',paths[i]);svg.append(p);a.append(svg,el('span',label));n.append(a)});document.body.append(n)}
document.body.classList.add('cc-has-nav');const measure=()=>{const h=n.getBoundingClientRect().height;if(h>0)document.documentElement.style.setProperty('--cc-nav-space',Math.ceil(h)+'px')};if('ResizeObserver'in window)new ResizeObserver(measure).observe(n);measure();
function current(){if(!n.classList.contains('cc-bottom'))return;const module=document.body.dataset.module,hash=location.hash;for(const a of n.querySelectorAll('a'))a.removeAttribute('aria-current');let i=module==='home'?(hash==='#practice'?1:hash==='#progress'?2:0):['pyq','organic','physical','ncert','exam','lab','offline','ai','classroom'].includes(module)?1:-1;if(i>=0)n.querySelectorAll('a')[i]?.setAttribute('aria-current',module==='home'&&i===0?'page':'location')}
current();window.addEventListener('hashchange',current);
const vv=window.visualViewport;let base=vv?.height||innerHeight;let queued=false;function keyboard(){queued=false;const a=document.activeElement,editing=a?.matches('textarea,input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=range]):not([type=file]),[contenteditable=true]');const height=vv?.height||innerHeight;if(!editing&&Math.abs((vv?.scale||1)-1)<.05)base=height;document.body.classList.toggle('cc-keyboard-open',!!editing&&Math.abs((vv?.scale||1)-1)<.05&&base-height>140)}
function schedule(){if(!queued){queued=true;requestAnimationFrame(keyboard)}}vv?.addEventListener('resize',schedule);window.addEventListener('resize',schedule);document.addEventListener('focusin',schedule);document.addEventListener('focusout',schedule);window.addEventListener('orientationchange',()=>{base=vv?.height||innerHeight;schedule()});
}
function menu(){
 const header=document.querySelector('.cc-header-inner'),theme=header?.querySelector('.cc-theme');
 if(!header||!theme||typeof HTMLDialogElement==='undefined')return;
 const actions=el('div',null,'cc-header-actions'),b=el('button','Modules','cc-module-menu-button');
 b.type='button';b.setAttribute('aria-haspopup','dialog');b.setAttribute('aria-expanded','false');b.setAttribute('aria-controls','cc-module-menu');
 theme.before(actions);actions.append(b,theme);
 const d=el('dialog',null,'cc-mobile-menu');d.id='cc-module-menu';d.setAttribute('aria-labelledby','cc-module-menu-title');
 const top=el('div',null,'cc-menu-top'),title=el('h2','Study modules');title.id='cc-module-menu-title';
 const close=el('button','Close menu','secondary');close.type='button';close.onclick=()=>d.close();top.append(title,close);d.append(top);
 const grid=el('div',null,'cc-menu-grid');let focusTarget=null;
 for(const [label,items] of groups){
  const section=el('section',null,'cc-menu-group');section.append(el('h3',label));
  for(const [name,url] of items){const a=anchor(name,url);a.addEventListener('click',event=>{
   if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;
   const target=new URL(a.href);
   if(target.pathname===location.pathname&&target.search===location.search&&target.hash){
    focusTarget=document.getElementById(target.hash.slice(1));
   }
   d.close();
  });section.append(a)}
  grid.append(section);
 }
 d.append(grid);document.body.append(d);
 function markCurrent(){
  for(const a of d.querySelectorAll('a')){
   const target=new URL(a.href),current=target.pathname===location.pathname&&target.search===location.search&&target.hash===location.hash;
   if(current)a.setAttribute('aria-current',target.hash?'location':'page');else a.removeAttribute('aria-current');
  }
 }
 b.onclick=()=>{if(!d.open){focusTarget=null;markCurrent();d.showModal();b.setAttribute('aria-expanded','true');close.focus()}};
 d.addEventListener('close',()=>{
  b.setAttribute('aria-expanded','false');
  if(focusTarget){const target=focusTarget;focusTarget=null;target.tabIndex=-1;requestAnimationFrame(()=>target.focus({preventScroll:true}))}
  else b.focus();
 });
 window.addEventListener('hashchange',markCurrent);
}
function accessibility(){const main=document.querySelector('main');if(main)main.tabIndex=-1;for(const id of ['feedback','verdict','loadstatus','load','available','notestatus','stamp','imagewarning']){const e=document.getElementById(id);if(e&&!e.hasAttribute('role')&&!e.hasAttribute('aria-live'))e.setAttribute('role','status')}
const skip=document.querySelector('.cc-skip');if(skip&&main)skip.addEventListener('click',()=>main.focus({preventScroll:true}));
for(const t of document.querySelectorAll('main table')){if(t.closest('.paper,.cc-report-paper,.lab-scroll,.cc-table-scroll'))continue;const p=el('div',null,'cc-table-scroll');p.tabIndex=0;p.setAttribute('role','region');p.setAttribute('aria-label','Scrollable table');t.before(p);p.append(t)}
}
function init(){if(!document.body.classList.contains('cc-app'))return;if(document.body.dataset.module!=='account'){navigation();menu()}
 accessibility()}if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
