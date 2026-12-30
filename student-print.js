'use strict';
(()=>{
 const $=id=>document.getElementById(id), paper=$('paper'),status=$('cc-print-status');
 let preview,copy;
 function clear(){
  if(preview?.open)preview.close();
  preview?.remove();
  preview=null;
  copy?.remove();
  copy=null;
  document.body.classList.remove('cc-print-student');
 }
 function allowed(){
  return Boolean(window.CCAccess?.account())&&!$('ccEngineBody').hidden&&!$('preview').hidden;
 }
 function element(tag,text){
  const el=document.createElement(tag);
  if(text!==undefined)el.textContent=text;
  return el;
 }
 // Preserve notation but never copy attributes, HTML, controls or answer containers.
 function field(source,tag){
  if(!source?.textContent.trim())throw Error();
  const target=element(tag);
  for(const child of source.childNodes){
   if(child.nodeType===3)target.append(child.data);
   else if(child.nodeName==='BR')target.append(element('br'));
   else if(['SUB','SUP','I','B','EM','STRONG'].includes(child.nodeName)&&!child.hidden)
    target.append(field(child,child.localName));
   else throw Error();
  }
  return target;
 }
 function build(){
  const questions=paper.querySelectorAll(':scope > .q');
  if(!questions.length||questions.length>100)throw Error();
  const sheet=element('article');
  sheet.className='cc-student-paper';
  sheet.append(field(paper.querySelector(':scope > h2'),'h2'),
   element('p','Name ____________________     Date ____________     Questions '+questions.length));
  const goal=$('cc-objective').value.trim();
  if(goal)sheet.append(element('p','Learning objective — '+goal));
  const lines=Number($('cc-lines').value);
  for(const q of questions){
   const item=element('section');
   const section=q.previousElementSibling;
   if(section?.classList.contains('section4'))item.append(field(section,'h3'));
   const prompts=q.querySelectorAll(':scope > p');
   if(prompts.length!==1)throw Error();
   const marks=field(q.querySelector(':scope > .marks'),'strong');
   marks.className='cc-question-marks';
   item.append(marks,field(prompts[0],'p'));
   for(const option of q.querySelectorAll(':scope > .opts > div'))item.append(field(option,'div'));
   if([3,6].includes(lines)){
    const work=element('div');
    work.setAttribute('aria-hidden','true');
    for(let i=0;i<lines;i++)work.append(element('hr'));
    item.append(work);
   }
   sheet.append(item);
  }
  return sheet;
 }
 $('cc-preview-copy').onclick=()=>{
  clear();
  status.textContent='';
  if(!allowed()){status.textContent='Sign in and generate a worksheet first.';return}
  let sheet;
  try{sheet=build()}catch{
   status.textContent='Cannot prepare a text-only student copy in this format. Turn off Include answer key, regenerate and review the original before printing.';return;
  }
  preview=element('dialog');
  preview.id='cc-student-preview';
  preview.setAttribute('aria-label','Student copy preview');
  const print=element('button','Print student copy'),close=element('button','Back to worksheet');
  print.type=close.type='button';
  close.onclick=clear;
  print.onclick=()=>{
   if(!allowed()||!preview?.open){clear();return}
   copy=sheet.cloneNode(true);
   document.body.append(copy);
   document.body.classList.add('cc-print-student');
   window.print();
  };
  preview.addEventListener('cancel',clear);
  preview.append(close,print,sheet);
  document.body.append(preview);
  preview.showModal();
 };
 new MutationObserver(clear).observe(paper,{subtree:true,childList:true,characterData:true});
 window.addEventListener('afterprint',clear);
 window.addEventListener('pagehide',clear);
 window.addEventListener('cc-access-change',()=>{
  if(!window.CCAccess?.account())clear();
 });
})();
