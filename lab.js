'use strict';
window.CCLab={modules:Object.create(null)};
document.addEventListener('DOMContentLoaded',()=>{
const panel=document.getElementById('lab'),obs=document.getElementById('observation'),pick=document.getElementById('experiment');
const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
const show=t=>{if(obs.textContent!==t)obs.textContent=t};
let serial=0;
function slider(label,min,max,step,value,unit,update){const wrap=el('div');wrap.className='lab-control';const l=el('label',label),o=el('output'),r=el('input');r.id='lab-range-'+(++serial);l.htmlFor=r.id;r.type='range';r.min=min;r.max=max;r.step=step;r.value=value;o.htmlFor=r.id;wrap.append(l,o,r);panel.append(wrap);r.refreshLabel=()=>{o.textContent=r.value+' '+unit;r.setAttribute('aria-valuetext',o.textContent)};r.oninput=()=>{r.refreshLabel();update()};r.refreshLabel();return r}
function select(label,choices,update){const l=el('label',label),s=el('select');s.id='lab-select-'+(++serial);l.htmlFor=s.id;for(const [v,t] of choices)s.add(new Option(t,v));panel.append(l,s);s.onchange=update;return s}
function canvas(name='Experiment visualization'){const c=el('canvas');c.width=720;c.height=400;c.className='lab-canvas';c.setAttribute('role','img');c.setAttribute('aria-label',name);c.setAttribute('aria-describedby','observation');panel.append(c);return c}
const tables=new WeakMap();
function plot(c,fn,xmax,ymax,xlabel,ylabel,ymin=0,xmin=0,current=null,extra=[]){
 const g=c.getContext('2d'),w=c.width,h=c.height,L=78,R=w-25,T=25,B=h-52,px=x=>L+(R-L)*(x-xmin)/(xmax-xmin),py=y=>B-(B-T)*(y-ymin)/(ymax-ymin);
 g.fillStyle='#14273d';g.fillRect(0,0,w,h);g.font='16px system-ui';g.strokeStyle='#55748c';g.fillStyle='#e4edf5';
 for(let i=0;i<=5;i++){let y=B-(B-T)*i/5;g.beginPath();g.moveTo(L,y);g.lineTo(R,y);g.stroke();g.fillText(Number((ymin+(ymax-ymin)*i/5).toPrecision(3)),8,y+4);g.fillText(Number((xmin+(xmax-xmin)*i/5).toPrecision(3)),px(xmin+(xmax-xmin)*i/5)-8,B+23)}
 g.fillText(xlabel,L+100,h-8);g.fillText(ylabel,L,T-7);g.strokeStyle='#52e0ca';g.lineWidth=3;g.beginPath();for(let i=0;i<=400;i++){let x=xmin+(xmax-xmin)*i/400,y=fn(x);if(i)g.lineTo(px(x),py(y));else g.moveTo(px(x),py(y))}g.stroke();g.lineWidth=1;
 if(current!==null&&current>=xmin&&current<=xmax){g.fillStyle='#fff';g.beginPath();g.arc(px(current),py(fn(current)),6,0,Math.PI*2);g.fill()}
 c.setAttribute('aria-label',ylabel+' by '+xlabel);
 let entry=tables.get(c);if(!entry){const details=el('details'),summary=el('summary','View chart data table'),table=el('table'),caption=el('caption','Sampled curve values, including the selected point'),head=el('thead'),hr=el('tr'),body=el('tbody');details.className='lab-chart-data';for(const label of [xlabel,ylabel]){const th=el('th',label);th.scope='col';hr.append(th)}head.append(hr);table.append(caption,head,body);details.append(summary,table);c.after(details);entry={body};tables.set(c,entry)}
 entry.body.replaceChildren();const values=[xmin,...[1,2,3,4,5,6,7,8,9].map(i=>xmin+(xmax-xmin)*i/10),xmax,...extra,...(current===null?[]:[current])].filter(x=>x>=xmin&&x<=xmax);for(const x of [...new Set(values)].sort((a,b)=>a-b)){const tr=el('tr');tr.append(el('td',Number(x.toPrecision(5))+(x===current?' (selected)':'')),el('td',String(Number(fn(x).toPrecision(5)))));entry.body.append(tr)}
}
function render(){panel.replaceChildren();show('');try{const m=CCLab.modules[pick.value];if(!m)throw Error('This module is not installed yet.');m({panel,el,show,slider,select,canvas,plot})}catch(e){show(e.message)}}
pick.onchange=render;document.getElementById('labReset').onclick=render;render();
});
