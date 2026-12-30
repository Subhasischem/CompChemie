'use strict';
(function(root){
  const specs=Object.freeze({
    molarity:{label:'Molarity',fields:[['Amount of solute','mol'],['Solution volume','L']],formula:'M = n / V',unit:'mol/L',compute:([n,v])=>n/v,valid:([n,v])=>n>=0&&v>0},
    moles:{label:'Amount from mass',fields:[['Mass','g'],['Molar mass','g/mol']],formula:'n = m / M',unit:'mol',compute:([m,M])=>m/M,valid:([m,M])=>m>=0&&M>0},
    dilution:{label:'Dilution (final concentration)',fields:[['Initial concentration','mol/L'],['Initial solution volume','mL'],['Final solution volume','mL']],formula:'C₂ = C₁V₁ / V₂',unit:'mol/L',compute:([c,v,V])=>c*v/V,valid:([c,v,V])=>c>=0&&v>0&&V>=v},
    gas:{label:'Ideal gas pressure',fields:[['Amount of gas','mol'],['Absolute temperature','K'],['Volume','L']],formula:'P = nRT / V; R = 0.082057 L·atm/(mol·K)',unit:'atm',compute:([n,t,v])=>n*0.082057*t/v,valid:([n,t,v])=>n>=0&&t>0&&v>0},
    yield:{label:'Percent yield',fields:[['Actual yield','g'],['Theoretical yield','g']],formula:'Yield = actual / theoretical × 100',unit:'%',compute:([a,t])=>100*a/t,valid:([a,t])=>a>=0&&t>0}
  });
  function calculate(kind,raw){
    if(!Object.hasOwn(specs,kind))throw Error('Select a supported calculation.');
    const spec=specs[kind];
    if(!Array.isArray(raw)||raw.length!==spec.fields.length||raw.some(v=>typeof v!=='string'||!v.trim()||!/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(v.trim())))throw Error('Enter valid numeric quantities in the indicated units.');
    const values=raw.map(Number);
    if(values.some(v=>!Number.isFinite(v)||Math.abs(v)>1e100)||!spec.valid(values))throw Error('Check the physical ranges and units; denominators and absolute temperature must be positive.');
    const value=spec.compute(values);
    if(!Number.isFinite(value)||Math.abs(value)>1e100)throw Error('Result is outside the supported numeric range.');
    return {value,formatted:Number(value.toPrecision(6)).toString(),unit:spec.unit,formula:spec.formula,note:kind==='yield'&&value>100?'Yield exceeds 100%; check purity, measurement and assumptions.':kind==='gas'?'Assumes ideal-gas behaviour.':kind==='dilution'?'Assumes conserved solute and no reaction.':'Check the given quantities and significant figures.'};
  }
  const prompts={
    general:'Explain a chemistry concept with one worked example and a check question.',
    mole:'Explain how to identify the limiting reagent in a balanced equation.',
    atomic:'Compare atomic radius and ionisation energy trends, including exceptions.',
    bonding:'Explain bond polarity and molecular geometry using VSEPR.',
    thermo:'How do enthalpy, entropy and Gibbs energy determine spontaneity?',
    equilibrium:'Explain the relationship between K, Q and the direction of reaction.',
    solutions:'Explain molarity, molality and how dilution changes concentration.',
    electro:'Explain how to determine cell potential from reduction potentials.',
    kinetics:'Explain how reaction order differs from molecularity.',
    organic:'Explain how to distinguish substitution from elimination mechanisms.',
    inorganic:'Explain oxidation states, coordination number and ligand naming.',
    practical:'Explain how to interpret a titration curve conceptually and safely.'
  };
  const suggested=topic=>prompts[topic]||prompts.general;
  const api={specs,calculate,suggested};if(typeof module!=='undefined')module.exports=api;else root.CCAILearn=api;
})(typeof window!=='undefined'?window:globalThis);
