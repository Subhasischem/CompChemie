'use strict';
window.CCLab={modules:Object.create(null)};
document.addEventListener('DOMContentLoaded',()=>{
const panel=document.getElementById('lab'),obs=document.getElementById('observation'),pick=document.getElementById('experiment');
const el=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e};
const show=t=>obs.textContent=t;
function slider(label,min,max,step,value,unit,update){const wrap=el('div');wrap.className='lab-control';const l=el('label',label+' '),o=el('output'),r=el('input');r.type='range';r.min=min;r.max=max;r.step=step;r.value=value;l.append(o,r);wrap.append(l);panel.append(wrap);const sync=()=>{o.textContent=r.value+' '+unit;update()};r.addEventListener('input',sync);o.textContent=r.value+' '+unit;return r}
function select(label,choices,update){const l=el('label',label),s=el('select');for(const [v,t] of choices)s.add(new Option(t,v));l.append(s);panel.append(l);s.onchange=update;return s}
function canvas(){const c=el('canvas');c.width=720;c.height=400;c.className='lab-canvas';c.setAttribute('aria-label','Experiment visualization');panel.append(c);return c}
function plot(c,fn,xmax,ymax,xlabel,ylabel,ymin=0){const g=c.getContext('2d'),w=c.width,h=c.height,L=75,R=w-25,T=25,B=h-52;g.fillStyle='#14273d';g.fillRect(0,0,w,h);g.font='14px system-ui';g.strokeStyle='#55748c';g.fillStyle='#e4edf5';for(let i=0;i<=5;i++){let y=B-(B-T)*i/5;g.beginPath();g.moveTo(L,y);g.lineTo(R,y);g.stroke();g.fillText(Number((ymin+(ymax-ymin)*i/5).toPrecision(3)),8,y+4);let x=L+(R-L)*i/5;g.fillText(Number((xmax*i/5).toPrecision(3)),x-8,B+20)}g.fillText(xlabel,L+100,h-8);g.fillText(ylabel,L,T-7);g.strokeStyle='#52e0ca';g.lineWidth=3;g.beginPath();for(let i=0;i<=400;i++){let x=xmax*i/400,y=fn(x),px=L+(R-L)*i/400,py=B-(B-T)*(Math.min(ymax,Math.max(ymin,y))-ymin)/(ymax-ymin);if(i)g.lineTo(px,py);else g.moveTo(px,py)}g.stroke();g.lineWidth=1}
function render(){panel.replaceChildren();show('');try{const m=CCLab.modules[pick.value];if(!m)throw Error('This module is not installed yet.');m({panel,el,show,slider,select,canvas,plot})}catch(e){show(e.message)}}
pick.onchange=render;render();
});