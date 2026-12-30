'use strict';
// Original study prompts. No question text, image data or publisher keys are stored here.
globalThis.CCResources = (() => {
 const objectives = [
  [/Mole and Equivalent|Basic Concepts/i,'Convert masses to amounts in moles and compare stoichiometric ratios.'],
  [/Atomic Structure|Structure of Atom/i,'Relate an electron configuration to the allowed orbital occupancies.'],
  [/Periodicity/i,'Use shielding and effective nuclear charge to compare trends across a period.'],
  [/Bonding/i,'Count bonding and lone pairs to predict molecular shape.'],
  [/Gaseous|States of Matter/i,'Relate pressure, volume and absolute temperature under the stated gas model.'],
  [/Thermochemistry/i,'Combine reaction enthalpies with the correct signs and stoichiometric factors.'],
  [/Thermodynamics/i,'Identify the system and apply a consistent convention for heat and work.'],
  [/Ionic Equilibrium/i,'Write charge and mass balances before approximating ion concentrations.'],
  [/Equilibrium/i,'Compare the reaction quotient with the equilibrium constant at the same temperature.'],
  [/Redox Titrations/i,'Match electrons transferred by the titrant and analyte at equivalence.'],
  [/Redox|Oxidation.Reduction/i,'Assign oxidation numbers and balance atoms, charge and electron transfer.'],
  [/Hydrogen/i,'Compare the oxidation states of hydrogen in different hydrides.'],
  [/Block Elements/i,'Use valence configurations to explain a group trend and its exceptions.'],
  [/Hydrocarbons/i,'Track changes in carbon connectivity and bond order.'],
  [/Environmental/i,'Connect a pollutant to its source and a chemical effect.'],
  [/Solid State|Crystallography/i,'Count particles in a unit cell and relate cell volume to density.'],
  [/Conductances/i,'Distinguish conductance, conductivity and molar conductivity using units.'],
  [/Solutions/i,'Identify the concentration scale and account for the number of dissolved particles.'],
  [/Electrochemistry/i,'Identify the half-reactions and check the sign of the cell potential.'],
  [/Kinetics/i,'Use rate data and units of the rate constant to determine reaction order.'],
  [/Surface Chemistry/i,'Distinguish surface adsorption from absorption into a bulk phase.'],
  [/Isolation of Elements/i,'Relate an extraction step to the chemical change it requires.'],
  [/Coordination/i,'Determine the metal oxidation state and coordination number independently.'],
  [/Haloalkane|Substitution/i,'Compare substitution pathways using substrate structure and reaction conditions.'],
  [/Alcohol|Phenol|Ether/i,'Identify the oxygen functional group and compare its reactivity.'],
  [/Aldehyde|Ketone|Carbonyl/i,'Locate the electrophilic carbon and trace the change in bonding.'],
  [/Amines/i,'Compare basicity using lone-pair availability and solvation.'],
  [/Biomolecules/i,'Identify the functional groups that link the building blocks.'],
  [/Polymers/i,'Relate the repeat unit to its monomer or monomers.'],
  [/Everyday Life/i,'Connect a compound’s functional groups with its stated application.'],
  [/Radioactivity/i,'Relate the fraction remaining to the number of half-lives.'],
  [/Miscellaneous|Mock Test/i,'Choose the governing principle and check the result against the given conditions.'],
  [/Stereochem|Isomer/i,'Compare connectivity and spatial arrangement before assigning stereochemistry.'],
  [/Organic/i,'Track electron pairs and verify formal charge at each step.']
 ];
 function goal(chapter,organic=false){
  return objectives.find(([pattern])=>pattern.test(chapter))?.[1] ||
   (organic?'Map the atoms between reactant and product and check valence.':'Identify the relevant concept and justify the result.');
 }
 // Match a complete number. Removing all whitespace would turn “1 2” into 12.
 function number(input){
  let s=String(input).trim().replace(/−/g,'-');
  const powers='⁰¹²³⁴⁵⁶⁷⁸⁹';
  s=s.replace(/([×x*]\s*10)\s*([⁺⁻]?[⁰¹²³⁴⁵⁶⁷⁸⁹]+)$/u,(_,prefix,exp)=>
   prefix+'^'+[...exp].map(c=>c==='⁻'?'-':c==='⁺'?'+':powers.indexOf(c)).join(''));
  s=s.replace(/\s*[×x*]\s*10\s*\^\s*([+-]?\d+)$/,'e$1');
  const fraction=s.match(/^([+-]?\d+)\s*\/\s*(\d+)$/);
  if(fraction){
   const a=Number(fraction[1]),b=Number(fraction[2]);
   return Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&b>0?a/b:NaN;
  }
  if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s))return NaN;
  const v=Number(s);
  return Number.isFinite(v)&&(v!==0||!/[1-9]/.test(s.split(/e/i)[0]))?v:NaN;
 }
 function assess(input,q){
  const v=number(input),key=q.numeric;
  if(q.provisional||!Number.isFinite(key)||!Number.isFinite(v))return null;
  if(key===0)return v===0;
  return Math.abs(v-key)<=Math.abs(key)*(.01+Number.EPSILON);
 }
 const guides={
  ncert:{
   label:'NCERT Xtract',
   steps:['Restate the claim in your own words.','Check each option against the definition and its conditions.','Use the printed explanation to identify why a tempting alternative fails.'],
   example:['What is conserved when hydrogen and oxygen form water in a closed vessel?',
    ['2H₂ + O₂ → 2H₂O','Two hydrogen molecules and one oxygen molecule form two water molecules.'],
    'Both sides contain four hydrogen atoms and two oxygen atoms. Mass is conserved even though the molecule count changes.']
  },
  physical:{
   label:'Physical Chemistry',
   steps:['List known quantities and convert them to compatible units.','Write the governing equation, isolate the unknown and substitute values.','Check dimensions, sign and order of magnitude before rounding.'],
   example:['Find the concentration of 0.020 mol of solute in 250 mL of solution.',
    ['c = n / V = 0.020 mol / 0.250 L','Concentration equals amount divided by solution volume. Divide zero point zero two zero moles by zero point two five zero litres.'],
    'The result is 0.080 mol per litre. Multiplying by 0.250 L recovers 0.020 mol.']
  },
  organic:{
   label:'Advanced Organic Chemistry',
   steps:['Mark the functional groups and any formal charges.','Trace each electron pair from its source to its destination.','Compare connectivity, stereochemistry and total charge with the key.'],
   example:['Which bonds change in a concerted substitution of bromomethane by hydroxide?',
    ['HO⁻ + CH₃–Br → CH₃–OH + Br⁻','Hydroxide and bromomethane form methanol and bromide. A carbon–oxygen bond forms as the carbon–bromine bond breaks.'],
    'An oxygen lone pair forms the carbon–oxygen bond as the carbon–bromine bonding pair moves to bromine. The net charge remains minus one.']
  }
 };
 function guide(module,chapter,q,hide=false){
  const root=document.getElementById('cc-study-guide');
  if(!root)return;
  root.hidden=hide;
  if(hide){root.replaceChildren();return}
  const g=guides[module],pages=q.pages??q.pdfPages??[q.page];
  const ref=[g.label,chapter,'Question '+q.no,q.id,pages.filter(Boolean).length?'PDF page '+pages.filter(Boolean).join(', '):''].filter(Boolean).join(' · ');
  if(root.dataset.ref===ref&&root.childElementCount)return;
  root.dataset.ref=ref;
  const node=(tag,text)=>{const el=document.createElement(tag);el.textContent=text;return el};
  const panel=node('details',''),list=node('ol','');
  const steps=module==='ncert'&&q.category==='Assertion–reason'?
   ['Evaluate the assertion and reason independently.','If both are true, decide whether the reason explains the assertion.','Use the printed directions to map your conclusion to an option.']:g.steps;
  list.append(...steps.map(s=>node('li',s)));
  const [prompt,[formula,spoken],result]=g.example;
  const equation=node('div',formula);
  equation.className='cc-formula';
  equation.setAttribute('role','img');equation.setAttribute('aria-label',spoken);
  panel.append(node('summary','How to solve · worked example'),list,
   node('strong','Independent practice example'),node('p',prompt),equation,node('p',result),
   node('strong','Source for the current question'),node('p',ref),
   node('p','This question uses a scanned image. Enlarge it to check symbols and diagrams. If any detail is unclear, ask a teacher to review the source before scoring.'));
  root.replaceChildren(node('p',goal(chapter,module==='organic')),panel);
 }
 return Object.freeze({number,assess,guide,goal});
})();
