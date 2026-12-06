import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {build} from 'esbuild';
import {convertV4MiniflareOptions,Miniflare} from 'miniflare';

const origin='https://observer.simtact.test';
const protocols=(role,key)=>key ? 'simtact.v1, simtact.'+role+'.'+key : undefined;

async function frame(peer,type,id) {
  for (let attempt=0;attempt<120;attempt++) {
    const message=peer.messages.find(item=>item.t===type&&(id===undefined||item.data?.id===id||item.data===id||item.ack===id));
    if (message) return message;
    await delay(25);
  }
  assert.fail('Expected '+type+' among '+peer.messages.map(item=>item.t).join(', '));
}

test('DEV Observer invitation reconnects privately and cannot command the simulator',async()=>{
  const {outputFiles}=await build({entryPoints:['src/worker.js'],bundle:true,format:'esm',
    external:['cloudflare:workers'],write:false});
  const mf=new Miniflare(convertV4MiniflareOptions({
    name:'synthetic-observer-access',
    modules:[{type:'ESModule',path:'worker.js',contents:outputFiles[0].text}],
    compatibilityDate:'2025-11-01',
    durableObjects:{SESSION:{className:'Session',useSQLite:true},LIBRARY:{className:'Library',useSQLite:true}},
  }));
  const sockets=[];
  try {
    const create=()=>mf.dispatchFetch(origin+'/api/demo-room',{method:'POST',
      headers:{Origin:origin,'x-sm':'1'}}).then(response=>response.json());
    const room=await create(), secondRoom=await create();
    const open=async(role,protocol,{code=room.code,status=101,source=origin,headers={}}={})=>{
      const requestHeaders={Upgrade:'websocket',Origin:source,...headers};
      if (protocol) requestHeaders['Sec-WebSocket-Protocol']=protocol;
      const response=await mf.dispatchFetch(origin+'/ws/'+code+'?role='+role,{headers:requestHeaders});
      assert.equal(response.status,status);
      if (status!==101) return;
      if (protocol) assert.equal(response.headers.get('Sec-WebSocket-Protocol'),'simtact.v1');
      const ws=response.webSocket, messages=[], closed=[];
      sockets.push(ws);
      ws.addEventListener('message',event=>messages.push(JSON.parse(event.data)));
      ws.addEventListener('close',event=>closed.push(event.code));
      ws.accept();
      return {ws,messages,closed,send:(t,data,editId)=>ws.send(JSON.stringify({t,data,editId}))};
    };

    await open('observer',null,{status:403});
    await open('observer',protocols('key',room.key),{status:403});
    await open('observer',protocols('observer',room.key),{status:403});
    const regia=await open('regia',protocols('key',room.key));
    const monitor=await open('monitor');
    regia.send('seed',{rhythm:'sinus',hr:82,sys:121,dia:71,pz:'ADULTO'});
    await frame(monitor,'state');
    monitor.send('observer-invite',{type:'create',id:'monitor-invite'});
    monitor.send('ping','monitor-ready');
    await frame(monitor,'pong','monitor-ready');
    assert.ok(!monitor.messages.some(message=>message.t.startsWith('observer-invite-')));

    regia.send('observer-invite',{type:'create',id:'create-link'});
    const {key}=(await frame(regia,'observer-invite-ack','create-link')).data;
    assert.match(key,/^[0-9a-f]{64}$/);
    assert.notEqual(key,room.key);
    const observerProtocol=protocols('observer',key);
    await open('regia',protocols('key',key),{status:403});
    await open('observer',observerProtocol,{source:'https://outside.test',status:403});
    await open('observer',observerProtocol,{code:secondRoom.code,status:403});
    const digest=createHash('sha256').update(key).digest('hex');
    await open('observer',null,{status:403,headers:{'x-simtact-observer-digest':digest}});
    const observer=await open('observer',observerProtocol);
    assert.deepEqual(Object.keys(await frame(observer,'init')).sort(),['data','serverNow','t']);
    assert.equal((await frame(observer,'init')).data,null);
    assert.ok(Number.isSafeInteger((await frame(observer,'init')).serverNow));
    observer.send('history',{type:'list',id:'restricted-history'});
    observer.send('history',{type:{toString:0},id:'malformed-history'});
    observer.send('observer-invite',{type:'revoke',id:'restricted-invite'});
    observer.send('edit',{hr:5},1);
    observer.send('evt',{k:'shock',id:'restricted-shock',j:200,sync:false});
    observer.send('therapy',{type:'give',id:'restricted-therapy'});
    observer.send('ega',{type:'sample',id:'restricted-ega'});
    observer.send('scenario',{type:'end',id:'restricted-scenario'});
    observer.send('ping','observer-ready');
    await frame(observer,'pong','observer-ready');
    monitor.send('evt',{k:'shock',id:'device-shock',j:200,sync:false});
    assert.deepEqual(await frame(observer,'logbook-changed'),{t:'logbook-changed'});
    observer.send('history',{type:'log-get',id:'observer-history'});
    const initialLogbook=(await frame(observer,'history-logbook','observer-history')).data;
    const deviceEvent=initialLogbook.events.find(row=>row.event.action==='shock');
    assert.equal(deviceEvent.kind,'observed');
    assert.equal(deviceEvent.role,'monitor');
    const {generation,startedAt}=initialLogbook.run;
    observer.send('history',{type:'log-add',id:'observer-add',generation,observedAt:startedAt,
      event:{category:'help',action:'call'}});
    const {events}=(await frame(observer,'history-logbook','observer-add')).data;
    const original=events.find(row=>row.event.category==='help');
    assert.equal(original.canEdit,true);
    assert.equal(original.kind,'observed');
    assert.equal(Object.hasOwn(original,'actorId'),false);

    regia.send('edit',{hr:86},3);
    assert.equal((await frame(regia,'state',3)).data.hr,86);
    assert.ok(monitor.messages.every(message=>message.t!=='state'||message.data.hr!==5));
    observer.send('ping','observer-after-edit');
    await frame(observer,'pong','observer-after-edit');
    assert.ok(observer.messages.every(message=>['init','pong','history-logbook','logbook-changed'].includes(message.t)));

    observer.ws.close();
    const reconnected=await open('observer',observerProtocol);
    assert.equal((await frame(reconnected,'init')).data,null);
    reconnected.send('history',{type:'log-correct',id:'observer-correction',generation,
      target:original.id,expected:original.revision,event:{category:'help',action:'call',text:'Second team'}});
    const corrected=(await frame(reconnected,'history-logbook','observer-correction')).data.events.find(row=>row.id===original.id);
    assert.equal(corrected.event.text,'Second team');
    assert.deepEqual(corrected.original.event,{category:'help',action:'call'});
    regia.send('observer-invite',{type:'create',id:'rotate-link'});
    const {key:rotated}=(await frame(regia,'observer-invite-ack','rotate-link')).data;
    await frame(reconnected,'access-revoked');
    for (let attempt=0;attempt<80&&!reconnected.closed.length;attempt++) await delay(25);
    assert.deepEqual(reconnected.closed,[1008]);
    await open('observer',observerProtocol,{status:403});
    const replacement=await open('observer',protocols('observer',rotated));
    replacement.send('history',{type:'log-correct',id:'foreign-correction',generation,
      target:original.id,expected:corrected.revision,event:{category:'help',action:'call'}});
    assert.equal((await frame(replacement,'history-rejected','foreign-correction')).data.reason,'forbidden');
    regia.send('observer-invite',{type:'revoke',id:'revoke-link'});
    await frame(regia,'observer-invite-ack','revoke-link');
    await frame(replacement,'access-revoked');
    await open('observer',protocols('observer',rotated),{status:403});
  } finally {
    for (const ws of sockets) {
      try { if (ws.readyState===1) ws.close(); } catch {}
    }
    await mf.dispose();
  }
});
