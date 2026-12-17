// Each coefficient is varied in a disposable copy, never in the working tree.
import {cpSync,mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {parameters,verifyRegistry,perturb} from './a3-parameters.mjs';
export function sensitivity(root=process.cwd()){
  verifyRegistry(root);
  const dir=mkdtempSync(join(tmpdir(),'simtact-a3-'));
  try{
    for(const name of ['public','src','scripts'])cpSync(resolve(root,name),join(dir,name),{recursive:true});
    writeFileSync(join(dir,'package.json'),'{"type":"module"}');
    const results=[];
    const run=name=>JSON.parse(execFileSync(process.execPath,['scripts/a3-clinical.mjs','--fixture',name],{cwd:dir,encoding:'utf8',timeout:120000}));
    const baselines=new Map();
    for(const p of parameters.filter(p=>p.fixture)){
      const path=join(dir,p.file),original=readFileSync(path,'utf8');
      if(!baselines.has(p.fixture))baselines.set(p.fixture,run(p.fixture));
      const nominal=baselines.get(p.fixture);
      const variants=p.range.map(value=>{
        try{writeFileSync(path,perturb(original,p,value));return {value,result:run(p.fixture)};}
        finally{writeFileSync(path,original);}
      });
      for(const {result} of variants)for(const key of Object.keys(nominal))if(!Number.isFinite(result[key]))throw Error('Nonfinite '+p.id+' '+key);
      const delta=Object.fromEntries(Object.keys(nominal).map(key=>[key,+(variants[1].result[key]-variants[0].result[key]).toFixed(5)]));
      results.push({id:p.id,fixture:p.fixture,nominal,variants,delta});
    }
    return results;
  }finally{rmSync(dir,{recursive:true,force:true});}
}
if(import.meta.main)console.log(JSON.stringify(sensitivity(),null,2));
