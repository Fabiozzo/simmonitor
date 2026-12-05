import assert from 'node:assert/strict';
import test from 'node:test';
import {cp,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {build} from 'esbuild';
import {convertV4MiniflareOptions,Miniflare} from 'miniflare';

const baseline=process.env.SIMTACT_BASELINE_WORKER;
const origin='https://demo-upgrade.simtact.test';

async function bundle(entry) {
  const {outputFiles}=await build({entryPoints:[entry],bundle:true,format:'esm',external:['cloudflare:workers'],write:false});
  return outputFiles[0].text;
}

function runtime(script,persist) {
  return new Miniflare(convertV4MiniflareOptions({
    name:'synthetic-history-upgrade',compatibilityDate:'2025-11-01',
    modules:[{type:'ESModule',path:'worker.js',contents:script}],
    durableObjects:{SESSION:{className:'Session',useSQLite:true},LIBRARY:{className:'Library',useSQLite:true}},
    resourcePersistencePath:persist,
  }));
}

async function connect(mf,room) {
  const response=await mf.dispatchFetch(origin+'/ws/'+room.code+'?role=regia',{headers:{
    Upgrade:'websocket',Origin:origin,'Sec-WebSocket-Protocol':'simtact.v1, simtact.key.'+room.key,
  }});
  assert.equal(response.status,101);
  const ws=response.webSocket;
  const frames=[];
  ws.addEventListener('message',event=>frames.push(JSON.parse(event.data)));
  ws.accept();
  async function capture(predicate) {
    for(let i=0;i<100;i++){
      const index=frames.findIndex(predicate);
      if(index!==-1) return frames.splice(index,1)[0].data;
      await delay(20);
    }
    assert.fail('Expected frame among '+frames.map(frame=>frame.t).join(', '));
  }
  async function history(type,id,extra={}) {
    ws.send(JSON.stringify({t:'history',data:{type,id,...extra}}));
    const reply=await capture(frame=>frame.t.startsWith('history-')&&frame.data?.id===id);
    assert.equal(reply.reason,undefined);
    return reply;
  }
  const init=await capture(frame=>frame.t==='init');
  return {ws,init,history,capture};
}

test('published baseline updates in place and the untouched checkpoint can boot the baseline after interruption',
  {skip:!baseline&&'Pass the worker path from an isolated archive of 2.28-dev'},async()=>{
  const [before,after]=await Promise.all([bundle(baseline),bundle('src/worker.js')]);
  const directory=await mkdtemp(join(tmpdir(),'simtact-history-upgrade-'));
  const current=join(directory,'room');
  const checkpoint=join(directory,'before');
  let mf;
  try {
    mf=runtime(before,current);
    const response=await mf.dispatchFetch(origin+'/api/demo-room',{method:'POST',headers:{Origin:origin,'x-sm':'1'}});
    assert.equal(response.status,201);
    const room=await response.json();
    const initial=await connect(mf,room);
    initial.ws.send(JSON.stringify({t:'seed',data:{hr:78,sys:125,dia:78,rhythm:'sinus',pz:'ADULTO'}}));
    await initial.capture(frame=>frame.t==='state'&&frame.data?.hr===78);
    const generation=(await initial.history('list','old-list')).active;
    await initial.history('note','old-note',{generation,category:'closed-loop',text:'Note from baseline'});
    const {run:old}=await initial.history('get','old-export',{generation});
    initial.ws.close(1000);
    await mf.dispose();
    mf=null;
    await cp(current,checkpoint,{recursive:true});

    mf=runtime(after,current);
    const upgraded=await connect(mf,room);
    assert.equal(upgraded.init.hr,78);
    await upgraded.history('note','new-note',{generation,category:'closed-loop',text:'Note from upgraded room'});
    upgraded.ws.close(1000);
    await mf.dispose();
    mf=runtime(after,current);
    const recovered=await connect(mf,room);
    const {run:saved}=await recovered.history('get','after-interruption',{generation});
    assert.deepEqual(saved.events.find(event=>event.note?.text==='Note from baseline'),old.events.find(event=>event.note));
    assert.ok(saved.events.some(event=>event.note?.text==='Note from upgraded room'));
    recovered.ws.close(1000);
    await mf.dispose();

    mf=runtime(before,checkpoint);
    const restored=await connect(mf,room);
    assert.equal(restored.init.hr,78);
    const {run:previous}=await restored.history('get','restored-export',{generation});
    assert.ok(previous.events.some(event=>event.note?.text==='Note from baseline'));
    assert.equal(previous.events.some(event=>event.note?.text==='Note from upgraded room'),false);
    restored.ws.close(1000);
  } finally {
    await mf?.dispose();
    await rm(directory,{force:true,recursive:true});
  }
});
