'use strict';
CCLab.modules.mechanisms=({panel,el,show,select,slider})=>{
panel.append(el('p','Step through conceptual substitution pathways. These are schematic electron-flow and stereochemistry explanations, not experimental procedures or quantitative simulations.'));
const type=select('Mechanism',[['SN2','SN2 — concerted substitution'],['SN1','SN1 — stepwise substitution']],()=>{step.max=CCLabModels.mechanisms[type.value].steps.length;step.value=1;step.refreshLabel();draw()});
const step=slider('Mechanism stage',1,3,1,1,'',draw),sequence=el('ol');sequence.className='lab-mechanism';panel.append(sequence);
function draw(){const m=CCLabModels.mechanisms[type.value],i=+step.value-1;sequence.replaceChildren();m.steps.forEach(([name,description],j)=>{const li=el('li');li.append(el('strong',name),el('p',description));if(j===i)li.setAttribute('aria-current','step');sequence.append(li)});show(type.value+' · stage '+(i+1)+' of '+m.steps.length+'\n'+m.steps[i].join(': ')+'\n'+m.order)}draw();
};
