import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {build} from 'esbuild';
import {convertV4MiniflareOptions,Miniflare} from 'miniflare';

const origin='https://demo.simtact.test';

test('public DEV separates a device code from instructor and library authorization',async()=>{
  const {outputFiles}=await build({entryPoints:['src/worker.js'],bundle:true,format:'esm',
    external:['cloudflare:workers'],write:false});
  const mf=new Miniflare(convertV4MiniflareOptions({
    name:'synthetic-demo-access',
    modules:[{type:'ESModule',path:'worker.js',contents:outputFiles[0].text}],
    compatibilityDate:'2025-11-01',
    durableObjects:{SESSION:{className:'Session',useSQLite:true},LIBRARY:{className:'Library',useSQLite:true}},
  }));
  const sockets=[];
  try {
    const request=(path,options={})=>mf.dispatchFetch(origin+path,options);
    assert.deepEqual(await request('/api/me').then(response=>response.json()),{multi:false,privateDemo:true});
    const create=(source=origin)=>request('/api/demo-room',{method:'POST',headers:{Origin:source,'x-sm':'1'}});
    assert.equal((await create('https://outside.test')).status,403);
    const created=await create(), another=await create();
    assert.equal(created.status,201);
    assert.equal(another.status,201);
    const room=await created.json(), secondRoom=await another.json();
    assert.match(room.code,/^\d{4}$/);
    assert.notEqual(room.code,secondRoom.code);

    async function open(role,key,status=101) {
      const headers={Upgrade:'websocket',Origin:origin};
      if (key) headers['Sec-WebSocket-Protocol']='simtact.v1, simtact.key.'+key;
      const response=await request('/ws/'+room.code+'?role='+role,{headers});
      assert.equal(response.status,status);
      if (status!==101) return;
      if (role==='regia') assert.equal(response.headers.get('Sec-WebSocket-Protocol'),'simtact.v1');
      const ws=response.webSocket, messages=[];
      sockets.push(ws);
      ws.addEventListener('message',event=>messages.push(JSON.parse(event.data)));
      ws.accept();
      return {ws,messages};
    }

    await open('regia',null,403);
    await open('regia',secondRoom.key,403);
    const instructor=await open('regia',room.key);
    const secondInstructor=await open('regia',room.key);
    const monitor=await open('monitor');
    const emit=(peer,t,data)=>peer.ws.send(JSON.stringify({t,data}));
    emit(instructor,'seed',{rhythm:'sinus',hr:82,sys:121,dia:71,pz:'ADULTO'});
    emit(monitor,'history',{type:'list',id:'monitor-attempt'});
    emit(monitor,'ping','ready');
    const received=kind=>monitor.messages.some(frame=>frame.t===kind);
    for (let attempt=0;attempt<80&&!(received('pong')&&received('state'));attempt++) {
      await delay(25);
    }
    assert.ok(secondInstructor.messages.some(frame=>frame.t==='state'&&frame.data.hr===82));
    assert.ok(monitor.messages.some(frame=>frame.t==='state'&&frame.data.hr===82));
    assert.ok(monitor.messages.some(frame=>frame.t==='pong'&&frame.data==='ready'));
    assert.ok(!monitor.messages.some(frame=>frame.t.startsWith('history-')));

    const privateHeaders={'x-sm':'1','x-simtact-room':room.code,'x-simtact-key':room.key,
      'content-type':'application/json',Origin:origin};
    const options={method:'PUT',body:JSON.stringify({titolo:'Caso sintetico privato',fasi:[{stato:{hr:60}}]})};
    assert.equal((await request('/api/casi/private-demo',options)).status,403);
    assert.equal((await request('/api/casi/private-demo',{...options,headers:privateHeaders})).status,200);
    assert.equal((await request('/api/casi/private-demo')).status,404);
    assert.equal((await request('/api/casi/private-demo',{headers:privateHeaders})).status,200);
    const foreignHeaders={...privateHeaders,'x-simtact-room':secondRoom.code,'x-simtact-key':secondRoom.key};
    assert.equal((await request('/api/casi/private-demo',{headers:foreignHeaders})).status,404);

    for (let index=1;index<20;index++) await open('monitor');
    await open('monitor',null,429);
    await open('regia',room.key);
    await open('regia',room.key);
    await open('regia',room.key,429);
  } finally {
    for (const ws of sockets) ws.close();
    await mf.dispose();
  }
});
