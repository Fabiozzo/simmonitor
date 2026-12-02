import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash, randomBytes, randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {build} from 'esbuild';
import {convertV4MiniflareOptions,Miniflare} from 'miniflare';

const origin = 'http://simtact.local';
const patient = {hr:78, sys:125, dia:78, rhythm:'sinus', pz:'ADULTO'};
const snapshot = {
  values:{hr:78, spo2:97, rr:14, etco2:null, temp:36.9},
  nibp:{phase:'idle', s:null, d:null, m:null, at:null, failed:false, cuff:null},
  art:null, alarms:[], audio:{enabled:true, silencedUntil:null, muted:false},
  config:{skin:'icu', layout:null, lead:'II', co2Unit:'mmHg', traces:['ecg','pleth','resp'],
    leadsOff:false, probeOff:false, spo2Bad:false, freeze:false, artLabel:'ABP', soloMedia:false,
    rhythm:'sinus', vtPulse:false, pacerSpikes:false},
};

async function fixture(db, tenant, role) {
  const user = tenant + '-' + role;
  await db.prepare('INSERT OR IGNORE INTO tenants (id,slug,name,created) VALUES (?,?,?,?)')
    .bind(tenant,tenant,tenant,0).run();
  await db.prepare('INSERT INTO users (id,tenant_id,username,role,pw,created) VALUES (?,?,?,?,?,?)')
    .bind(user,tenant,role,role,'',0).run();
  const token = randomBytes(32).toString('hex');
  const hash = createHash('sha256').update(token).digest('hex');
  await db.prepare('INSERT INTO sessions (id,user_id,tenant_id,role,expires) VALUES (?,?,?,?,?)')
    .bind(hash,user,tenant,role,Date.now()+60_000).run();
  return token;
}

async function until(messages, predicate) {
  for (let attempt=0;attempt<120;attempt++) {
    const found = messages.find(predicate);
    if (found) return found;
    await delay(25);
  }
  assert.fail('Expected WebSocket message did not arrive: '+messages.map(m=>m.t).join(', '));
}

test('telemetry crosses only authorized Regia WebSockets and leaves physiology unchanged', async () => {
  const {outputFiles} = await build({entryPoints:['src/worker.js'],bundle:true,format:'esm',
    external:['cloudflare:workers'],write:false});
  const mf = new Miniflare(convertV4MiniflareOptions({
    name:'telemetry-integration',
    modules:[{type:'ESModule',path:'worker.js',contents:outputFiles[0].text}],
    compatibilityDate:'2025-11-01',
    durableObjects:{SESSION:{className:'Session',useSQLite:true}, LIBRARY:{className:'Library',useSQLite:true}},
    d1Databases:{DB:'synthetic-tenant-test'},
  }));
  const sockets = [];
  try {
    assert.equal((await mf.dispatchFetch(origin+'/api/me')).status,200);
    const db = await mf.getD1Database('DB');
    const trainer = await fixture(db,'alpha','formatore');
    const device = await fixture(db,'alpha','dispositivo');
    const otherTenant = await fixture(db,'beta','formatore');
    async function open(query,token,status=101,code='5812',requestOrigin=origin) {
      const headers = {Upgrade:'websocket',Origin:requestOrigin};
      if (token) headers.Cookie = 'sm_sess='+token;
      const response = await mf.dispatchFetch(origin+'/ws/'+code+'?'+query,{headers});
      assert.equal(response.status,status,query);
      if (status!==101) return;
      const ws = response.webSocket, messages = [];
      ws.addEventListener('message',e=>messages.push(JSON.parse(e.data)));
      ws.accept(); sockets.push(ws);
      return {ws,messages,init:await until(messages,m=>m.t==='init'),
        send:(t,data)=>ws.send(JSON.stringify({t,data}))};
    }

    await open('role=regia',device,403);
    await open('role=regia',null,401);
    await open('role=regia',trainer,403,'5812','http://outside.local');
    const a=await open('role=regia',trainer);
    const other=await open('role=regia',otherTenant);
    const secondCode=await open('role=regia',trainer,101,'5813');
    const demo=await open('role=regia&demo=1',null);
    const legacy=await open('role=monitor',device);
    const vent=await open('role=vent',device);
    const requested=randomUUID();
    const m=await open('role=monitor&device='+requested,device);
    const collision=await open('role=monitor&device='+requested,device);
    assert.equal(m.init.deviceId,requested);
    assert.notEqual(collision.init.deviceId,m.init.deviceId);

    a.send('seed',patient);
    const seeded=await until(a.messages,x=>x.t==='state');
    assert.equal((await until(legacy.messages,x=>x.t==='state')).data.hr,78);
    a.send('hemo-start',{inputs:{}});
    const owner=await until(a.messages,x=>x.t==='hemo-owner');
    const activated=await until(a.messages,x=>x.t==='state'&&x.data.hemo?.autonomic);

    for (const unauthorized of [a,vent]) unauthorized.send('telemetry',{seq:40,snapshot});
    m.send('telemetry',{seq:99,snapshot:{...snapshot, extra:'discard'}});
    m.ws.send('{"t":"telemetry","data":'+JSON.stringify('x'.repeat(8192))+'}');
    m.send('telemetry',{seq:1,snapshot});
    const first=await until(a.messages,x=>x.t==='telemetry');
    assert.equal(first.data.id,requested);
    assert.equal(first.data.seq,1);
    assert.deepEqual(first.data.snapshot,snapshot);
    m.send('telemetry',{seq:2,snapshot:{...snapshot, values:{...snapshot.values,hr:99}}});
    await delay(570);
    m.send('telemetry',{seq:3,snapshot:{...snapshot, values:{...snapshot.values,hr:81}}});
    await until(a.messages,x=>x.t==='telemetry'&&x.data.seq===3);
    const stateBeforeTick=a.messages.filter(x=>x.t==='state').at(-1).data;
    assert.ok(stateBeforeTick.rev>seeded.data.rev);
    assert.deepEqual(stateBeforeTick,activated.data);
    assert.equal(stateBeforeTick.hr,75);
    assert.ok(stateBeforeTick.hemo.autonomic);
    a.send('hemo-tick',owner.data);
    await until(a.messages,x=>x.t==='state'&&x.data.rev>stateBeforeTick.rev&&x.data.hemo.autonomic);

    m.send('telemetry',{seq:2,snapshot});
    m.ws.close();
    const offline=await until(a.messages,x=>x.t==='telemetry-offline'&&x.data.id===requested);
    assert.equal(offline.data.connection,first.data.connection);
    const next=await open('role=monitor&device='+requested,device);
    assert.equal(next.init.deviceId,requested);
    next.send('telemetry',{seq:1,snapshot});
    const resumed=await until(a.messages,x=>x.t==='telemetry'&&x.data.id===requested&&
      x.data.connection!==first.data.connection);
    assert.equal(resumed.data.seq,1);
    assert.equal(a.messages.filter(x=>x.t==='telemetry').length,3);
    for(const bystander of [other,secondCode,demo,legacy,vent,collision]){
      assert.equal(bystander.messages.some(x=>x.t.startsWith('telemetry')),false);
    }
  } finally {
    for(const ws of sockets) if(ws.readyState===1) ws.close();
    await mf.dispose();
  }
});
