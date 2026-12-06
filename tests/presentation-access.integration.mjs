import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {build} from 'esbuild';
import {convertV4MiniflareOptions,Miniflare} from 'miniflare';

const origin='https://presentation.simtact.test';

async function frame(peer,type,id){
  for(let attempt=0;attempt<120;attempt++){
    const message=peer.messages.find(item=>item.t===type&&(id===undefined||item.data?.id===id||item.data===id));
    if(message)return message;
    await delay(25);
  }
  assert.fail('Expected '+type+' among '+peer.messages.map(item=>item.t).join(', '));
}

test('a private presentation is isolated to one completed exercise and revoked on rotation, deletion or explicit revocation',async()=>{
  const {outputFiles}=await build({entryPoints:['src/worker.js'],bundle:true,format:'esm',
    external:['cloudflare:workers'],write:false});
  const mf=new Miniflare(convertV4MiniflareOptions({
    name:'synthetic-debriefing-presentation',
    modules:[{type:'ESModule',path:'worker.js',contents:outputFiles[0].text}],
    compatibilityDate:'2025-11-01',
    durableObjects:{SESSION:{className:'Session',useSQLite:true},LIBRARY:{className:'Library',useSQLite:true}},
  }));
  const sockets=[];
  try{
    const createRoom=()=>mf.dispatchFetch(origin+'/api/demo-room',{method:'POST',
      headers:{Origin:origin,'x-sm':'1'}}).then(response=>response.json());
    const room=await createRoom(),otherRoom=await createRoom();
    const open=async(role,{key=null,protocol=role,generation,code=room.code,status=101,headers={}}={})=>{
      const requestHeaders={Upgrade:'websocket',Origin:origin,...headers};
      if(key)requestHeaders['Sec-WebSocket-Protocol']='simtact.v1, simtact.'+protocol+'.'+key;
      const search=new URLSearchParams({role,...(generation&&{run:generation})});
      const response=await mf.dispatchFetch(origin+'/ws/'+code+'?'+search,{headers:requestHeaders});
      assert.equal(response.status,status);
      if(status!==101)return;
      if(key)assert.equal(response.headers.get('Sec-WebSocket-Protocol'),'simtact.v1');
      const ws=response.webSocket,messages=[];
      sockets.push(ws);
      ws.addEventListener('message',event=>messages.push(JSON.parse(event.data)));
      ws.accept();
      return {ws,messages,send:(t,data)=>ws.send(JSON.stringify({t,data}))};
    };
    const regia=await open('regia',{key:room.key,protocol:'key'});
    const monitor=await open('monitor');
    const request=(type,data)=>regia.send('history',{type,...data});
    const invite=(type,data)=>regia.send('presentation-invite',{type,...data});
    regia.send('seed',{rhythm:'sinus',hr:82,sys:121,dia:71,pz:'ADULTO'});
    await frame(monitor,'state');
    request('list',{id:'active-run'});
    const generation=(await frame(regia,'history-list','active-run')).data.active;
    invite('create',{id:'active-invite',generation});
    assert.equal((await frame(regia,'presentation-invite-rejected','active-invite')).data.reason,'active');
    await open('presentation',{generation,status:403});
    monitor.send('presentation-invite',{type:'create',id:'monitor-invite',generation});
    monitor.send('ping','monitor-ready');
    await frame(monitor,'pong','monitor-ready');
    assert.ok(!monitor.messages.some(message=>message.t.startsWith('presentation')));

    const objectives='🩺'.repeat(1200);
    request('objectives',{id:'first-objectives',generation,text:objectives});
    await frame(regia,'history-ack','first-objectives');
    request('conclusion',{id:'first-conclusion',generation,text:'Conclusione sintetica'});
    await frame(regia,'history-ack','first-conclusion');
    request('log-add',{id:'first-observation',generation,event:{category:'help',action:'call',text:'Secondo team'}});
    await frame(regia,'history-logbook','first-observation');
    monitor.send('evt',{k:'shock',id:'monitor-shock',j:200,sync:false});
    await frame(regia,'evt');
    request('finish',{id:'first-complete',generation});
    await frame(regia,'history-ack','first-complete');

    invite('create',{id:'first-invite',generation});
    const {key}=(await frame(regia,'presentation-invite-ack','first-invite')).data;
    assert.match(key,/^[0-9a-f]{64}$/);
    const target={generation,key};
    invite('status',{id:'first-invite-status',generation});
    assert.deepEqual((await frame(regia,'presentation-invite-ack','first-invite-status')).data,
      {id:'first-invite-status',type:'status',generation,active:true});
    const digest=createHash('sha256').update(key).digest('hex');
    await open('presentation',{generation,status:403,headers:{'x-simtact-presentation-digest':digest}});
    await open('presentation',{...target,code:otherRoom.code,status:403});
    await open('presentation',{...target,generation:'another-exercise',status:403});
    await open('presentation',{...target,headers:{Origin:'https://outside.test'},status:403});
    await open('presentation',{generation,key:room.key,status:403});
    await open('regia',{key,protocol:'key',status:403});
    await open('observer',{key,status:403});
    const guest=await open('presentation',target);
    const run=(await frame(guest,'presentation')).data;
    assert.equal(run.generation,generation);
    assert.equal(run.objectives.text,objectives);
    assert.equal(run.conclusion.text,'Conclusione sintetica');
    assert.deepEqual(run.trends,[]);
    assert.deepEqual(run.trendBuckets,[]);
    assert.ok(run.events.some(item=>item.category==='logbook'&&item.data.event.text==='Secondo team'));
    assert.ok(run.events.some(item=>item.category==='resuscitation'&&item.type==='shock'));
    assert.ok(run.events.every(item=>!Object.hasOwn(item,'operationId')&&!Object.hasOwn(item.data,'deviceId')&&
      !Object.hasOwn(item.data,'actorId')&&!Object.hasOwn(item.data,'requestId')));
    assert.ok(!Object.hasOwn(run,'receipts'));
    assert.ok(!JSON.stringify(run).includes(key));

    guest.send('edit',{hr:5});
    guest.send('history',{type:'get',id:'restricted',generation});
    guest.send('history',{type:'delete',id:'restricted-delete',generation});
    guest.send('presentation-invite',{type:'revoke',id:'restricted-revoke',generation});
    regia.send('edit',{hr:86});
    await frame(regia,'state');
    request('list',{id:'second-run'});
    const secondGeneration=(await frame(regia,'history-list','second-run')).data.active;
    assert.notEqual(secondGeneration,generation);
    request('finish',{id:'second-complete',generation:secondGeneration});
    await frame(regia,'history-ack','second-complete');
    invite('create',{id:'second-invite',generation:secondGeneration});
    const second=(await frame(regia,'presentation-invite-ack','second-invite')).data;
    const otherGuest=await open('presentation',{generation:secondGeneration,key:second.key});
    await frame(otherGuest,'presentation');
    assert.deepEqual(guest.messages.map(message=>message.t),['presentation']);
    assert.ok(monitor.messages.every(message=>message.t!=='state'||message.data.hr!==5));

    invite('create',{id:'rotate-first',generation});
    const replacement=(await frame(regia,'presentation-invite-ack','rotate-first')).data;
    await frame(guest,'access-revoked');
    assert.deepEqual(otherGuest.messages.map(message=>message.t),['presentation']);
    await open('presentation',{...target,status:403});
    const nextGuest=await open('presentation',{generation,key:replacement.key});
    await frame(nextGuest,'presentation');
    invite('revoke',{id:'revoke-first',generation});
    await frame(nextGuest,'access-revoked');
    await open('presentation',{generation,key:replacement.key,status:403});

    request('delete',{id:'remove-second',generation:secondGeneration});
    await frame(otherGuest,'access-revoked');
    await open('presentation',{generation:secondGeneration,key:second.key,status:403});
  }finally{
    for(const ws of sockets){
      try{if(ws.readyState===1)ws.close();}catch{}
    }
    await mf.dispose();
  }
});
