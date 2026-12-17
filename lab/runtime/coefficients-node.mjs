// Node-only catalogue adapter; no runtime mutation or copied A3 coefficients.
import {parameters,verifyRegistry} from '../../scripts/a3-parameters.mjs';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const source='docs/A4-CLINICAL-REFINEMENT.md';
const a4=[
 ['copd.depthCO2','public/respiratory-core.js','0.012*Math.max(0,gas.paco2-reference)',0.012,'1/mmHg'],
 ['copd.depthAcid','public/respiratory-core.js','0.9*Math.max(0,7.35-ph)',0.9,'1/pH'],
 ['copd.depthCap','public/respiratory-core.js','7.35-ph),0,0.25,0)',0.25,'fraction'],
 ['copd.workBlend','public/respiratory-core.js','0.5*pbw*0.005+0.5*measured.volume',0.5,'fraction'],
 ['copd.fatigueSupply','public/respiratory-core.js','refined?1+0.5*(1-supply):1',0.5,'fraction'],
 ['sepsis.extractionOverlap','public/metabolism-core.js','(0.5+0.5*Math.max(p,u))',0.5,'fraction'],
 ['edema.reopeningGain','src/session-cardiopulmonary.js','1+0.35*clamp(cardiorespiration.mechanics?.recruitment??0,0,1)',0.35,'fraction']
].map(([id,file,anchor,value,unit])=>Object.freeze({id,file,anchor,value,unit,source,classification:'illustrative hypothesis',revision:'A4',range:null,fixture:null,writable:false}));
export function catalogue(root=process.cwd()){
  verifyRegistry(root);
  for(const p of a4){
    const text=readFileSync(resolve(root,p.file),'utf8');
    if(text.split(p.anchor).length!==2)throw Error('Missing or ambiguous A4 anchor '+p.id);
  }
  return [...parameters.map(p=>({...p,revision:'A3 baseline',writable:false,rangeMeaning:'historical sensitivity range, not clinical limits'})),...a4];
}
if(import.meta.main)console.log(JSON.stringify(catalogue(),null,2));
