import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';

const [destination]=process.argv.slice(2);
assert.ok(destination,'Pass an empty directory containing a git archive of 55050f2.');
const workerPath=join(destination,'src/worker.js');
const appPath=join(destination,'public/index.html');
const worker=await readFile(workerPath,'utf8');
const app=await readFile(appPath,'utf8');
const digest=value=>createHash('sha256').update(value).digest('hex');
assert.equal(digest(worker),'e7301f67b819308f0b0faf38a6e4ac9662c7439c2bc96758c48efa15279242c7');
assert.equal(digest(app),'075e9a2b3a726c117b5230babefa3067caa2f88ab55faad55f1c32ce3a15c754');
const candidate=worker.replace('  if (p.startsWith("/api/super/")) {',`  if (p.startsWith("/api/super/") || p.startsWith("/api/admin/") ||
      (p.startsWith("/api/media") && (!isTrainer(a) || method !== "GET" && method !== "HEAD"))) {
    return err("requires_newer_worker", 409);
  }
  if (p.startsWith("/api/super/")) {`).replace('export class Session extends DurableObject {',`export class Session extends DurableObject {
  async protectedStorage() {
    const saved=await this.ctx.storage.get(["history:index","demoRoom","clock","scenarioTenant","state"]);
    const state=saved.get("state");
    return saved.has("history:index")||saved.has("demoRoom")||saved.has("clock")||
      saved.has("scenarioTenant")||["scenario","resus","hemo","therapy","metabolism"].some(key=>state?.[key]!=null);
  }
`).replace('  async fetch(request) {\n    const r = new URL(request.url).searchParams.get("role");',
  '  async fetch(request) {\n    if (await this.protectedStorage()) return err("requires_newer_worker", 409);\n    const r = new URL(request.url).searchParams.get("role");')
  .replace('  async webSocketMessage(ws, message) {\n',
    '  async webSocketMessage(ws, message) {\n    if (await this.protectedStorage()) { ws.close(1008,"requires newer worker"); return; }\n')
  .replace('  async alarm() { await this.ctx.storage.deleteAll(); }',`  async alarm() {
    if (await this.protectedStorage()) return;
    const state=await this.ctx.storage.get("state");
    const expires=Number(state?.rev)+7*24*3600*1000;
    if (expires>Date.now()) await this.ctx.storage.setAlarm(expires);
    else await this.ctx.storage.deleteAll();
  }`);
await writeFile(workerPath,candidate);
await writeFile(appPath,app.replace("const APP_VERSION = '2.15';","const APP_VERSION = '2.15.1-rollback';"));
