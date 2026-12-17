// Offline coefficient catalogue. Anchors verify the deployed source, not a second model.
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const ref={
  apnea:'https://pubmed.ncbi.nlm.nih.gov/7933492/',
  copd:'https://pubmed.ncbi.nlm.nih.gov/33317579/',
  edema:'https://pubmed.ncbi.nlm.nih.gov/18614781/',
  work:'https://pubmed.ncbi.nlm.nih.gov/12441754/',
  fluid:'https://pubmed.ncbi.nlm.nih.gov/10517756/',
  pe:'https://pubmed.ncbi.nlm.nih.gov/31390642/',
  rv:'https://pmc.ncbi.nlm.nih.gov/articles/PMC10927027/',
  bleed:'https://pubmed.ncbi.nlm.nih.gov/33577122/',
  sepsis:'https://pubmed.ncbi.nlm.nih.gov/27931655/',
  mixed:'https://doi.org/10.1016/j.jacadv.2024.101432'
};
const entry=(id,file,anchor,value,unit,range,source,fixture,classification='illustrative')=>
  Object.freeze({id,file,anchor,value,unit,range:Object.freeze(range),source,fixture,classification});
export const parameters=Object.freeze([
  entry('copd.capacity','public/respiratory-core.js','const capacity=5.2*endurance',5.2,'pressure-time proxy',[4.16,6.24],ref.copd,'copd'),
  entry('edema.co2Tau','src/session-cardiopulmonary.js','-Math.max(0,seconds)/20);',20,'s',[16,24],ref.edema,null),
  entry('edema.acidTau','src/session-cardiopulmonary.js','-Math.max(0,seconds)/8);',8,'s',[6.4,9.6],ref.edema,null),
  entry('edema.capacity','src/session-cardiopulmonary.js','const capacity=5.2*(0.8+0.2*reserveBefore);',5.2,'pressure-time proxy',[4.16,6.24],ref.work,'edema'),
  entry('edema.clearanceTau','src/session-disease.js','target>fluid?profile.fill:14400',14400,'s',[11520,17280],ref.fluid,'edema'),
  entry('edema.recruitmentTau','public/respiratory-core.js','recruitmentTarget>previousRecruitment?12:6',12,'s',[9.6,14.4],ref.work,null),
  entry('pe.lowVq','public/disease-core.js','lowVq:45*unrelieved',45,'mmHg proxy',[36,54],ref.pe,'pe'),
  entry('rv.septal','public/cardiopulmonary-core.js','const fillingFactor=1-0.25*septal;',0.25,'fraction',[0.20,0.30],ref.rv,null),
  entry('hemorrhage.refill','public/disease-core.js','0.38*deficit',0.38,'fraction',[0.304,0.456],ref.bleed,'hemorrhage'),
  entry('sepsis.micro','public/disease-core.js','const microTarget=bounded((1-0.45*inflammation)',0.45,'fraction',[0.36,0.54],ref.sepsis,'sepsis'),
  entry('sepsis.leak','public/disease-core.js','relax(q.leak,0.20*inflammation',0.20,'fraction',[0.16,0.24],ref.sepsis,'sepsis'),
  entry('mixed.reserve','public/disease-core.js','Math.max(0,0.85-delivery)/1500',1500,'s',[1200,1800],ref.mixed,'mixed'),
  entry('metabolism.co2Solubility','public/metabolism-core.js','const co2Solubility=0.0307;',0.0307,'mmol/L/mmHg',[0.0307,0.0307],ref.apnea,null,'physicochemical approximation')
]);
export function verifyRegistry(root=process.cwd()){
  for(const p of parameters){
    const source=readFileSync(resolve(root,p.file),'utf8');
    if(source.split(p.anchor).length!==2)throw Error('Missing or ambiguous coefficient '+p.id);
    if(!p.anchor.includes(String(p.value)))throw Error('Incorrect nominal value '+p.id);
  }
  return parameters.length;
}
export function perturb(source,p,value){
  if(!p.fixture||value<p.range[0]||value>p.range[1]||!Number.isFinite(value))throw Error('Invalid perturbation '+p.id);
  if(source.split(p.anchor).length!==2)throw Error('Ambiguous anchor '+p.id);
  // The selected anchors each contain the nominal coefficient exactly once.
  const nominal=String(p.value);
  if(p.anchor.split(nominal).length!==2)throw Error('Ambiguous numeric token '+p.id);
  return source.replace(p.anchor,p.anchor.replace(nominal,String(value)));
}
if(import.meta.main){verifyRegistry();console.log(JSON.stringify(parameters,null,2));}
