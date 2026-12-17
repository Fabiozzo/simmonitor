import {mkdirSync,readFileSync,writeFileSync,rmSync,copyFileSync,existsSync} from 'node:fs';
import {resolve,dirname,relative} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {catalogue} from './runtime/coefficients-node.mjs';
const root=resolve(import.meta.dirname,'..'),out=resolve(root,'lab/dist');
const roots=['lab/app/main.mjs','lab/app/worker.mjs'];
const allowed=p=>/^lab\/(app|runtime)\/[\w-]+\.mjs$/.test(p)&&!p.endsWith('-node.mjs')||/^public\/[\w-]+-(core|examples)\.js$/.test(p)||/^src\/(session-[\w-]+|respiratory-stress|synthetic-blood-gas)\.js$/.test(p);
const seen=new Set();
function visit(p){
 if(seen.has(p))return;
 if(!allowed(p))throw Error('Unexpected browser dependency '+p);
 seen.add(p);const s=readFileSync(resolve(root,p),'utf8');
 // Current source uses static relative imports and exports. Reject dynamic imports.
 if(/\bimport\s*\(/.test(s))throw Error('Dynamic dependency in '+p);
 for(const m of s.matchAll(/(?:\bfrom\s*|\bimport\s*)['"]([^'"]+)['"]/g)){
  if(!m[1].startsWith('.'))throw Error('Non-relative dependency '+m[1]);
  visit(relative(root,resolve(root,dirname(p),m[1])).replaceAll('\\','/'));
 }
}
roots.forEach(visit);
const engine=[...seen].filter(p=>p.startsWith('src/')||p.startsWith('public/')).sort();
const hash=createHash('sha256');for(const p of engine)hash.update(p+'\0').update(readFileSync(resolve(root,p))).update('\0');
const coefficients=catalogue(root);
const commit=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
rmSync(out,{recursive:true,force:true});mkdirSync(out,{recursive:true});
function copy(p,d=p){const target=resolve(out,d);mkdirSync(dirname(target),{recursive:true});copyFileSync(resolve(root,p),target)}
for(const p of seen)copy(p);
copy('lab/app/index.html','index.html');copy('lab/app/style.css');
writeFileSync(resolve(out,'build.json'),JSON.stringify({version:'0.3-preview',commit,engineSha256:hash.digest('hex'),engineFiles:engine},null,2));
writeFileSync(resolve(out,'coefficients.json'),JSON.stringify(coefficients,null,2));
console.log('Lab build: '+seen.size+' modules; '+engine.length+' shared engine files');
