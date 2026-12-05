import assert from 'node:assert/strict';
import {readFile, realpath, stat} from 'node:fs/promises';
import {isAbsolute} from 'node:path';
import {convertV4MiniflareOptions,Miniflare} from 'miniflare';
import {reconcileMedia} from '../src/media-storage.js';

const [directory,mode,...extra]=process.argv.slice(2);
assert.ok(directory&&isAbsolute(directory)&&!extra.length&&[undefined,'--apply'].includes(mode),
  'Usage: node scripts/reconcile-media-local.mjs /absolute/path/to/offline-copy [--apply]');
const persist=await realpath(directory);
assert.ok((await stat(persist)).isDirectory());
const config=JSON.parse(await readFile(new URL('../wrangler.staging-multi.jsonc',import.meta.url),'utf8'));
const [d1]=config.d1_databases;
const [r2]=config.r2_buckets;
assert.equal(config.account_id,'0'.repeat(32));
assert.equal(d1.database_id,'00000000-0000-0000-0000-000000000000');
assert.equal(d1.remote,false);
assert.equal(r2.remote,false);
const mf=new Miniflare(convertV4MiniflareOptions({
  name:config.name,
  modules:[{type:'ESModule',path:'media-maintenance.js',contents:'export default {fetch:()=>new Response(null,{status:404})}'}],
  compatibilityDate:config.compatibility_date,
  host:'127.0.0.1',
  d1Databases:{[d1.binding]:d1.database_id},
  r2Buckets:{[r2.binding]:r2.bucket_name},
  resourcePersistencePath:persist,
}));
try {
  const actions=await reconcileMedia(await mf.getD1Database(d1.binding),await mf.getR2Bucket(r2.binding),{apply:mode==='--apply'});
  console.log(JSON.stringify({applied:mode==='--apply',actions},null,2));
} finally {
  await mf.dispose();
}
