'use strict';
window.CCLab={modules:Object.create(null)};
document.addEventListener('DOMContentLoaded',()=>{
const panel=document.getElementById('lab'),obs=document.getElementById('observation'),pick=document.getElementById('experiment');
const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
const show=t=>obs.textContent=t;
function slider(label,min,max,step,value,unit,update){const wrap=el('div');wrap.className='lab-control';const l=el('label',label),o=el('span'),r=el('input');o.className='lab-value';o.setAttribute('aria-hidden','true');r.type='range';r.min=min;r.max=max;r.step=step;r.value=value;r.setAttribute('aria-label',label);l.append(r);wrap.append(l,o);panel.append(wrap);const sync=()=>{o.textContent=r.value+' '+unit;r.setAttribute('aria-valuetext',o.textContent);update()};r.addEventListener('input',sync);o.textContent=r.value+' '+unit;r.setAttribute('aria-valuetext',o.textContent);return r}
function select(label,choices,update){const l=el('label',label),s=el('select');for(const [v,t] of choices)s.add(new Option(t,v));l.append(s);panel.append(l);s.onchange=update;return s}
function canvas(){const c=el('canvas');c.width=720;c.height=400;c.className='lab-canvas';c.setAttribute('role','img');c.setAttribute('aria-label','Experiment visualization');c.setAttribute('aria-describedby','observation');panel.append(c);return c}
const dataTables=new WeakMap();
function plot(c,fn,xmax,ymax,xlabel,ylabel,ymin=0,xmin=0){
 c.setAttribute('aria-label',ylabel+' by '+xlabel);
 let table=dataTables.get(c);
 if(!table){const details=el('details'),head=el('summary','View numerical chart data');details.className='lab-chart-data';table=el('table');details.append(head,table);c.after(details);dataTables.set(c,table)}
 const caption=el('caption','Eleven sampled values from the displayed model'),thead=el('thead'),hr=el('tr'),tbody=el('tbody');
 for(const title of [xlabel,ylabel]){const th=el('th',title);th.scope='col';hr.append(th)}
 thead.append(hr);
 for(let i=0;i<=10;i++){const value=xmin+(xmax-xmin)*i/10,tr=el('tr');tr.append(el('td',String(Number(value.toPrecision(5)))),el('td',String(Number(fn(value).toPrecision(5)))));tbody.append(tr)}
 table.replaceChildren(caption,thead,tbody);
const g=c.getContext('2d'),w=c.width,h=c.height,L=75,R=w-25,T=25,B=h-52;g.fillStyle='#14273d';g.fillRect(0,0,w,h);g.font='14px system-ui';g.strokeStyle='#55748c';g.fillStyle='#e4edf5';for(let i=0;i<=5;i++){let y=B-(B-T)*i/5;g.beginPath();g.moveTo(L,y);g.lineTo(R,y);g.stroke();g.fillText(Number((ymin+(ymax-ymin)*i/5).toPrecision(3)),8,y+4);let x=L+(R-L)*i/5;g.fillText(Number((xmin+(xmax-xmin)*i/5).toPrecision(3)),x-8,B+20)}g.fillText(xlabel,L+100,h-8);g.fillText(ylabel,L,T-7);g.strokeStyle='#52e0ca';g.lineWidth=3;g.beginPath();for(let i=0;i<=400;i++){let x=xmin+(xmax-xmin)*i/400,y=fn(x),px=L+(R-L)*i/400,py=B-(B-T)*(Math.min(ymax,Math.max(ymin,y))-ymin)/(ymax-ymin);if(i)g.lineTo(px,py);else g.moveTo(px,py)}g.stroke();g.lineWidth=1}
function render(){panel.replaceChildren();show('');try{const m=CCLab.modules[pick.value];if(!m)throw Error('This module is not installed yet.');m({panel,el,show,slider,select,canvas,plot})}catch(e){show(e.message)}}
pick.onchange=render;render();
});