import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash, pbkdf2Sync, randomBytes, randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {build} from 'esbuild';
import {convertV4MiniflareOptions,Miniflare} from 'miniflare';
import '../public/event-core.js';

const origin = 'http://simtact.local';
const customOrigin = 'https://training.example.test';
const baseDomain = 'clients.example.test';
const alphaOrigin = 'https://alpha.'+baseDomain;
const betaOrigin = 'https://beta.'+baseDomain;
const patient = {hr:78, sys:125, dia:78, rhythm:'sinus', pz:'ADULTO'};
const snapshot = {
  values:{hr:78, spo2:97, rr:14, etco2:null, temp:36.9},
  nibp:{phase:'idle', s:null, d:null, m:null, at:null, failed:false, cuff:null},
  art:null, alarms:[], audio:{enabled:true, silencedUntil:null, muted:false},
  config:{skin:'icu', layout:null, lead:'II', co2Unit:'mmHg', traces:['ecg','pleth','resp'],
    leadsOff:false, probeOff:false, spo2Bad:false, freeze:false, artLabel:'ABP', soloMedia:false,
    rhythm:'sinus', vtPulse:false, pacerSpikes:false},
};

async function fixture(db, tenant, role, password) {
  const user = tenant + '-' + role;
  await db.prepare('INSERT OR IGNORE INTO tenants (id,slug,name,created) VALUES (?,?,?,?)')
    .bind(tenant,tenant,tenant,0).run();
  const salt = randomBytes(16);
  const hashPw = password
    ? 'pbkdf2$100000$'+salt.toString('base64')+'$'+pbkdf2Sync(password,salt,100000,32,'sha256').toString('base64')
    : '';
  await db.prepare('INSERT INTO users (id,tenant_id,username,role,pw,created) VALUES (?,?,?,?,?,?)')
    .bind(user,tenant,role,role,hashPw,0).run();
  const token = randomBytes(32).toString('hex');
  const hash = createHash('sha256').update(token).digest('hex');
  await db.prepare('INSERT INTO sessions (id,user_id,tenant_id,role,expires) VALUES (?,?,?,?,?)')
    .bind(hash,user,tenant,role,Date.now()+180_000).run();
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

test('telemetry, physiology, diagnostics and history respect tenants, sessions, roles and clock ownership', async () => {
  const {outputFiles} = await build({entryPoints:['src/worker.js'],bundle:true,format:'esm',
    external:['cloudflare:workers'],write:false});
  const mf = new Miniflare(convertV4MiniflareOptions({
    name:'telemetry-integration',
    modules:[{type:'ESModule',path:'worker.js',contents:outputFiles[0].text}],
    compatibilityDate:'2025-11-01',
    bindings:{BASE_DOMAIN:baseDomain},
    durableObjects:{SESSION:{className:'Session',useSQLite:true}, LIBRARY:{className:'Library',useSQLite:true}},
    d1Databases:{DB:'synthetic-tenant-test'},
  }));
  const sockets = [];
  try {
    assert.equal((await mf.dispatchFetch(origin+'/api/me')).status,200);
    const db = await mf.getD1Database('DB');
    const password = randomUUID();
    const trainer = await fixture(db,'alpha','formatore',password);
    const device = await fixture(db,'alpha','dispositivo');
    const otherTenant = await fixture(db,'beta','formatore');
    async function open(query,token,{status=101,code='5812',host=origin,requestOrigin=host,key}={}) {
      const headers = {Upgrade:'websocket',Origin:requestOrigin};
      if (token) headers.Cookie = 'sm_sess='+token;
      if (key) headers['Sec-WebSocket-Protocol']='simtact.v1, simtact.key.'+key;
      const response = await mf.dispatchFetch(host+'/ws/'+code+'?'+query,{headers});
      assert.equal(response.status,status,query);
      if (status!==101) return;
      const ws = response.webSocket, messages = [];
      ws.addEventListener('message',e=>messages.push(JSON.parse(e.data)));
      ws.accept(); sockets.push(ws);
      return {ws,messages,init:await until(messages,m=>m.t==='init'),
        send:(t,data,opId)=>ws.send(JSON.stringify({t,data,opId}))};
    }

    async function login(host, body) {
      return mf.dispatchFetch(host+'/api/login',{
        method:'POST',
        headers:{'content-type':'application/json','x-sm':'1'},
        body:JSON.stringify({username:'formatore',password,...body}),
      });
    }

    async function history(peer,type,fields={},expected) {
      const {id=randomUUID(),...data}=fields;
      const before=peer.messages.length;
      peer.send('history',{type,id,...data});
      const frame=await until(peer.messages,entry=>peer.messages.indexOf(entry)>=before &&
        entry.t.startsWith('history-') && entry.data?.id===id);
      assert.equal(frame.t,expected ?? ({list:'history-list',get:'history-run'}[type] ?? 'history-ack'),
        JSON.stringify(frame));
      return frame.data;
    }

    await open('role=regia',device,{status:403});
    await open('role=regia',null,{status:401});
    await open('role=regia',trainer,{status:403,requestOrigin:'http://outside.local'});
    await open('role=regia',trainer,{host:alphaOrigin,requestOrigin:betaOrigin,status:403});
    await open('role=regia',trainer,{host:alphaOrigin,requestOrigin:alphaOrigin.replace('https:','http:'),status:403});
    await open('role=regia',trainer,{host:alphaOrigin,requestOrigin:alphaOrigin+':8443',status:403});
    await open('role=regia&demo=1',null,{host:alphaOrigin,requestOrigin:betaOrigin,status:403});
    await open('role=regia',otherTenant,{host:alphaOrigin,status:401});
    await open('role=regia',trainer,{host:betaOrigin,status:401});

    const onSubdomain = await login(alphaOrigin,{tenant:'beta'});
    const onAlias = await login(customOrigin,{tenant:'alpha'});
    const aliasCookie = onAlias.headers.get('set-cookie');
    const clientCookie = onSubdomain.headers.get('set-cookie');
    for (const [result,cookie] of [[onAlias,aliasCookie],[onSubdomain,clientCookie]]) {
      assert.equal(result.status,200);
      assert.match(cookie,/; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/);
      assert.doesNotMatch(cookie,/;\s*Domain=/i);
    }
    const aliasTrainer = /^sm_sess=([0-9a-f]{64});/.exec(aliasCookie)[1];
    const subdomainTrainer = /^sm_sess=([0-9a-f]{64});/.exec(clientCookie)[1];
    const aliasMe = await mf.dispatchFetch(customOrigin+'/api/me',{headers:{Cookie:'sm_sess='+aliasTrainer}}).then(r=>r.json());
    const subdomainMe = await mf.dispatchFetch(alphaOrigin+'/api/me',{headers:{Cookie:'sm_sess='+subdomainTrainer}}).then(r=>r.json());
    assert.equal(aliasMe.hostTenant,false);
    assert.equal(subdomainMe.hostTenant,true);
    assert.equal(aliasMe.tenant.slug,'alpha');
    assert.equal(subdomainMe.tenant.slug,'alpha');

    const a=await open('role=regia',trainer);
    const aliasRegia=await open('role=regia',aliasTrainer,{host:customOrigin});
    const subdomainRegia=await open('role=regia',subdomainTrainer,{host:alphaOrigin});
    const other=await open('role=regia',otherTenant,{host:betaOrigin});
    const secondCode=await open('role=regia',trainer,{host:alphaOrigin,code:'5813'});
    const reservation=await mf.dispatchFetch(alphaOrigin+'/api/demo-room',{
      method:'POST',headers:{'x-sm':'1',Origin:alphaOrigin},
    });
    assert.equal(reservation.status,201);
    const {code:demoCode,key}=await reservation.json();
    await open('role=regia&demo=1',null,{host:alphaOrigin,code:demoCode,status:403});
    const demo=await open('role=regia&demo=1',null,{host:alphaOrigin,code:demoCode,key});
    const legacy=await open('role=monitor',device);
    const vent=await open('role=vent',device);
    const screen=await open('role=screen',device,{host:alphaOrigin});
    const requested=randomUUID();
    const m=await open('role=monitor&device='+requested,device,{host:alphaOrigin});
    const collision=await open('role=monitor&device='+requested,device);
    assert.equal(m.init.deviceId,requested);
    assert.notEqual(collision.init.deviceId,m.init.deviceId);

    a.send('seed',patient);
    const seeded=await until(a.messages,x=>x.t==='state');
    assert.equal((await until(legacy.messages,x=>x.t==='state')).data.hr,78);
    const manualList=await history(a,'list');
    assert.ok(manualList.active);
    const {run:manualRun}=await history(a,'get',{generation:manualList.active});
    assert.equal(manualRun.generation,manualList.active);
    assert.equal(manualRun.scenario.mode,'manual');
    assert.ok(manualRun.events.length>0);
    assert.ok(manualRun.events.every(event=>event.simulatedAt===null));
    assert.ok(manualRun.trends.some(trend=>trend.stream==='canonical'&&trend.values.hr===78));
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
    for(const sameTenant of [aliasRegia,subdomainRegia]){
      assert.deepEqual((await until(sameTenant.messages,x=>x.t==='telemetry')).data,first.data);
    }
    m.send('telemetry',{seq:2,snapshot:{...snapshot, values:{...snapshot.values,hr:99}}});
    await delay(570);
    m.send('telemetry',{seq:3,snapshot:{...snapshot, values:{...snapshot.values,hr:81}}});
    await until(a.messages,x=>x.t==='telemetry'&&x.data.seq===3);
    const stateBeforeTick=a.messages.filter(x=>x.t==='state').at(-1).data;
    assert.ok(stateBeforeTick.rev>seeded.data.rev);
    assert.deepEqual(stateBeforeTick,activated.data);
    for (const key of ['hr','sys','dia']) assert.equal(stateBeforeTick[key],patient[key]);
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
    for(const bystander of [other,secondCode,demo,legacy,vent,screen,collision]){
      assert.equal(bystander.messages.some(x=>x.t.startsWith('telemetry')),false);
    }

    // A separate session exercises v2 controls over the actual durable protocol.
    secondCode.send('seed',{...patient,hr:75,sys:86,dia:54});
    await until(secondCode.messages,x=>x.t==='state');
    const peer=await open('role=regia',trainer,{host:alphaOrigin,code:'5813'});
    secondCode.send('hemo-start',{inputs:{volume:55},reserves:{chronotropic:0}});
    const run=await until(secondCode.messages,x=>x.t==='hemo-owner');
    const started=await until(secondCode.messages,x=>x.t==='state'&&x.data.hemo?.autonomic);
    assert.equal(started.data.hemo.autonomic.version,2);
    assert.equal(started.data.hemo.autonomic.referenceMap,89);
    assert.equal(started.data.hr,75);

    const change=(socket,reserves)=>socket.send('hemo-edit',{run:run.data,changes:{linked:true,reserves}});
    change(secondCode,{inotropic:20});
    change(peer,{vasoconstrictor:60});
    const merged=await until(secondCode.messages,x=>x.t==='state'&&x.data.hemo?.reserves?.inotropic===20&&
      x.data.hemo.reserves.vasoconstrictor===60);
    assert.equal(merged.data.hemo.reserves.chronotropic,0);
    await delay(500);
    peer.send('hemo-tick',run.data);
    // A following edit on the same socket establishes that its attempted tick was processed.
    change(peer,{vasoconstrictor:60});
    const followerUpdate=await until(secondCode.messages,x=>x.t==='state'&&x.data.rev>merged.data.rev);
    assert.deepEqual(followerUpdate.data.hemo.autonomic.responses,started.data.hemo.autonomic.responses);
    secondCode.send('hemo-tick',run.data);
    const stepped=await until(secondCode.messages,x=>x.t==='state'&&x.data.hemo?.autonomic?.responses?.vasoconstrictor>0);
    assert.equal(stepped.data.hr,75);
    assert.equal(stepped.data.hemo.autonomic.responses.chronotropic,0);

    secondCode.ws.close();
    const paused=await until(peer.messages,x=>x.t==='state'&&x.data.hemo?.paused);
    assert.deepEqual(paused.data.hemo.paused,stepped.data.hemo.autonomic);
    const reconnected=await open('role=regia',trainer,{host:alphaOrigin,code:'5813'});
    assert.deepEqual(reconnected.init.data.hemo,paused.data.hemo);
    reconnected.send('hemo-start',paused.data.hemo);
    const continued=await until(reconnected.messages,x=>x.t==='state'&&x.data.hemo?.autonomic);
    assert.deepEqual(continued.data.hemo.autonomic,stepped.data.hemo.autonomic);
    assert.equal(continued.data.sys,stepped.data.sys);

    const resusCode = '5814';
    const instructor = await open('role=regia',trainer,{code:resusCode});
    const follower = await open('role=regia',trainer,{host:alphaOrigin,code:resusCode});
    const resusMonitor = await open('role=monitor',device,{code:resusCode});
    const foreign = await open('role=regia',otherTenant,{host:betaOrigin,code:resusCode});
    instructor.send('seed',{...patient,sys:4,dia:1,rr:14,etco2:35});
    const beforeArrest = await until(instructor.messages,x=>x.t==='state');
    resusMonitor.send('resus',{type:'arrest'});
    resusMonitor.send('ping','role-barrier');
    await until(resusMonitor.messages,x=>x.t==='pong'&&x.data==='role-barrier');
    assert.equal(instructor.messages.filter(x=>x.t==='state').length,1);
    assert.equal(resusMonitor.messages.some(x=>x.t==='resus-rejected'),false);

    const arrestSentAt=Date.now();
    instructor.send('resus',{type:'arrest',rhythm:'sinus',hr:78});
    const resusRun = await until(instructor.messages,x=>x.t==='hemo-owner');
    const arrest = await until(instructor.messages,x=>x.t==='state'&&x.data.resus?.phase==='arrest');
    assert.ok(arrest.data.rev>beforeArrest.data.rev);
    assert.equal(arrest.data.hemoRun,resusRun.data);
    assert.equal(arrest.data.rhythm,'sinus');
    assert.equal(arrest.data.sys,0);
    assert.equal(arrest.data.resus.perfusion.spontaneous,0);
    assert.equal(arrest.data.resus.perfusion.compressions,0);
    const arrestView=await until(resusMonitor.messages,x=>x.t==='state'&&x.data.rev===arrest.data.rev);
    assert.deepEqual(arrestView.data.circulation,{source:'none',rate:0});
    for (const field of ['hemo','hemoRun','resus','resusPacing','cardioPulmonary','therapy','disease','scenario','metabolism']) {
      assert.equal(Object.hasOwn(arrestView.data,field),false,field);
    }

    follower.send('resus',{type:'cpr',run:'stale'});
    assert.equal((await until(follower.messages,x=>x.t==='resus-rejected')).data,'stale');
    const command = (socket,type,options={},opId) =>
      socket.send('resus',{type,run:resusRun.data,...options},opId);
    command(follower,'settings',{ventilation:201});
    await until(follower.messages,x=>x.t==='resus-rejected'&&x.data==='invalid');
    const shockOperation=randomUUID();
    const shockOptions={rhythm:'vf',artifact:false};
    command(follower,'shock',shockOptions,shockOperation);
    const shocked = await until(instructor.messages,x=>x.t==='state'&&x.data.resus&&x.data.rhythm==='vf');
    assert.deepEqual(shocked.data.resus,arrest.data.resus);
    command(instructor,'shock',shockOptions,shockOperation);
    await history(instructor,'list');
    assert.equal(instructor.messages.filter(x=>x.t==='state').at(-1).data.rev,shocked.data.rev);
    const observedShock={k:'shock',id:'synthetic-observed-shock',j:150,sync:false};
    resusMonitor.send('evt',observedShock);
    resusMonitor.send('evt',observedShock);
    command(follower,'pace',{electrical:true,rate:70});
    const paced = await until(instructor.messages,x=>x.t==='state'&&x.data.resusPacing?.electrical);
    assert.equal(paced.data.rhythm,'paced');
    assert.equal(paced.data.resusPacing.mechanical,false);
    assert.equal(paced.data.resus.perfusion.spontaneous,0);
    command(follower,'pace',{electrical:false});
    await until(resusMonitor.messages,x=>x.t==='state'&&x.data.rev>paced.data.rev&&x.data.rhythm==='vf');
    command(follower,'rhythm',{rhythm:'sinus',hr:78});
    await until(resusMonitor.messages,x=>x.t==='state'&&x.data.rev>paced.data.rev&&x.data.rhythm==='sinus');
    command(follower,'cpr',{ventilating:true});
    const cpr = await until(follower.messages,x=>x.t==='state'&&x.data.resus?.phase==='cpr');
    assert.equal(cpr.data.rr,14);
    await delay(500);
    follower.send('hemo-tick',resusRun.data);
    command(follower,'settings',{quality:65});
    const settings = await until(instructor.messages,x=>x.t==='state'&&x.data.resus?.quality===65);
    assert.equal(settings.data.resus.elapsed,0);
    instructor.send('hemo-tick',resusRun.data);
    const compressed = await until(follower.messages,x=>x.t==='state'&&x.data.resus?.perfusion.compressions>0);
    assert.equal(compressed.data.resus.perfusion.spontaneous,0);
    assert.equal(compressed.data.resus.myocardial,0);
    assert.ok(compressed.data.resus.time.compressions>0);
    const accounted=compressed.data.resus.time.noFlow+compressed.data.resus.time.lowFlow;
    assert.ok(accounted>=0.45&&accounted<=(Date.now()-arrestSentAt)/1000+0.001);
    const measuredCpr=await until(resusMonitor.messages,x=>x.t==='state'&&x.data.rev===compressed.data.rev);
    assert.deepEqual(measuredCpr.data.circulation,{source:'compressions',rate:compressed.data.resus.rate});

    instructor.ws.close();
    const resusPaused = await until(follower.messages,x=>x.t==='state'&&x.data.resus?.paused);
    assert.equal(resusPaused.data.resus.elapsed,compressed.data.resus.elapsed);
    assert.equal(resusPaused.data.sys,0);
    assert.equal(resusPaused.data.hemoRun,'');
    assert.equal(resusPaused.data.resus.perfusion.compressions,0);
    assert.deepEqual(resusPaused.data.resus.time,compressed.data.resus.time);
    const newRegia = await open('role=regia',trainer,{code:resusCode});
    assert.deepEqual(newRegia.init.data,resusPaused.data);
    newRegia.send('resus',{type:'resume'});
    const resumedRun = await until(newRegia.messages,x=>x.t==='hemo-owner');
    assert.notEqual(resumedRun.data,resusRun.data);
    const resumedCpr = await until(newRegia.messages,x=>x.t==='state'&&x.data.hemoRun===resumedRun.data);
    assert.equal(resumedCpr.data.resus.elapsed,resusPaused.data.resus.elapsed);
    command(newRegia,'rosc');
    assert.equal((await until(newRegia.messages,x=>x.t==='resus-rejected')).data,'stale');
    command(newRegia,'rosc',{run:resumedRun.data});
    const rosc = await until(newRegia.messages,x=>x.t==='state'&&x.data.resus?.phase==='rosc');
    assert.ok(rosc.data.resus.perfusion.spontaneous>0);
    assert.ok(rosc.data.resus.myocardial>0);
    assert.equal(rosc.data.resus.perfusion.compressions,0);
    assert.deepEqual([rosc.data.sys,rosc.data.dia],[1,0]);
    newRegia.send('edit',{vent:{on:true},vAppl:{act:true}});
    const attachedVent = await until(newRegia.messages,x=>x.t==='state'&&x.data.vent?.on);
    assert.deepEqual(attachedVent.data.resus,rosc.data.resus);

    newRegia.send('edit',{sys:82,dia:40});
    const manual = await until(resusMonitor.messages,x=>x.t==='state'&&x.data.sys===82);
    assert.equal(Object.hasOwn(manual.data,'resus'),false);
    assert.equal(Object.hasOwn(manual.data,'hemoRun'),false);
    assert.equal(manual.data.dia,40);
    const {active:arrestGeneration}=await history(newRegia,'list');
    const {run:arrestHistory}=await history(newRegia,'get',{generation:arrestGeneration});
    const acceptedShocks=arrestHistory.events.filter(event=>event.category==='resuscitation'&&event.type==='shock'&&
      event.kind==='accepted');
    const pacingEvent=arrestHistory.events.find(event=>event.category==='resuscitation'&&event.type==='pace'&&
      event.data.electrical?.capture===true);
    const observedShocks=arrestHistory.events.filter(event=>event.category==='resuscitation'&&event.type==='shock'&&
      event.kind==='observed');
    assert.equal(acceptedShocks.length,1);
    assert.equal(acceptedShocks[0].data.electrical.rhythm,'vf');
    assert.equal(acceptedShocks[0].data.mechanical.spontaneousFlow,0);
    assert.equal(pacingEvent.data.mechanical.capture,false);
    assert.equal(observedShocks.length,1);
    assert.equal(observedShocks[0].data.energyJ,150);
    for (const bystander of [foreign,aliasRegia,secondCode,demo]) {
      assert.equal(bystander.messages.some(x=>x.t==='state'&&x.data.resus),false);
    }

    const conventional = await open('role=regia',trainer,{host:alphaOrigin,code:'5815'});
    const conventionalMonitor = await open('role=monitor',device,{code:'5815'});
    conventional.send('seed',{...patient,hr:75,sys:49,dia:25,rr:14,etco2:35});
    await until(conventional.messages,x=>x.t==='state');
    conventional.send('hemo-start',{inputs:{volume:70,obstruction:20,svr:60}});
    const conventionalRun = await until(conventional.messages,x=>x.t==='hemo-owner');
    conventional.send('resus',{type:'arrest',run:conventionalRun.data,rhythm:'sinus',hr:87});
    const captured = await until(conventional.messages,x=>x.t==='state'&&x.data.resus?.phase==='arrest');
    assert.deepEqual(captured.data.resus.substrate,{volume:70,obstruction:20,svr:60,contractility:100});
    conventional.send('resus',{type:'rosc',run:conventionalRun.data,ventilation:65,roscFunction:45});
    const postArrest = await until(conventional.messages,x=>x.t==='state'&&x.data.resus?.phase==='rosc');
    assert.equal(postArrest.data.resus.roscFunction,45);
    conventional.send('hemo-start',{});
    const bridged = await until(conventional.messages,x=>x.t==='state'&&x.data.hemoHandoff);
    assert.equal(bridged.data.hemoHandoff.co,postArrest.data.resus.perfusion.spontaneous);
    for (const key of ['hr','sys','dia','etco2','rr']) assert.equal(bridged.data[key],postArrest.data[key]);
    assert.equal(bridged.data.resus,null);
    assert.equal(bridged.data.hemo.inputs.volume,70);
    assert.notEqual(bridged.data.hemoRun,conventionalRun.data);
    const deviceBridged=await until(conventionalMonitor.messages,x=>x.t==='state'&&x.data.rev===bridged.data.rev);
    assert.deepEqual(deviceBridged.data.circulation,{source:'spontaneous',rate:0});
    assert.equal(Object.hasOwn(deviceBridged.data,'hemoHandoff'),false);

    const therapyCode = '5816';
    const therapist = await open('role=regia',trainer,{code:therapyCode});
    const therapyObserver = await open('role=regia',trainer,{code:therapyCode});
    const therapyMonitor = await open('role=monitor',device,{code:therapyCode});
    const foreignTherapy = await open('role=regia',otherTenant,{host:betaOrigin,code:therapyCode});
    therapist.send('seed',{...patient,hr:50,rr:14,etco2:35});
    const beforeTherapy=await until(therapist.messages,x=>x.t==='state');
    const infusion = {id:'sample-infusion',type:'start',drug:'norepinephrine',route:'io',
      dose:30,unit:'mcg/min'};
    therapyMonitor.send('therapy',{...infusion,id:'from-device'});
    therapist.send('therapy',{...infusion,id:'wrong-unit',unit:'mL/min'});
    assert.equal((await until(therapist.messages,x=>x.t==='therapy-rejected'&&x.data.id==='wrong-unit')).data.reason,'invalid');
    therapist.send('therapy',{...infusion,id:'bad-type',type:{toString:0,valueOf:0}});
    assert.equal((await until(therapist.messages,x=>x.t==='therapy-rejected'&&x.data.id==='bad-type')).data.reason,'invalid');
    assert.equal(therapist.messages.some(x=>x.t==='hemo-owner'),false);
    therapist.send('therapy',infusion);
    await until(therapist.messages,x=>x.t==='therapy-ack'&&x.data.id==='sample-infusion');
    const therapyRun = await until(therapist.messages,x=>x.t==='hemo-owner');
    const confirmed = await until(therapyObserver.messages,x=>x.t==='state'&&x.data.therapy);
    assert.equal(confirmed.data.hemoRun,therapyRun.data);
    for (const key of ['hr','sys','dia']) assert.equal(confirmed.data[key],beforeTherapy.data[key]);
    assert.deepEqual(confirmed.data.therapy.journal.map(entry=>entry.id),['sample-infusion']);
    const publicFrame = await until(therapyMonitor.messages,x=>x.t==='state'&&x.data.rev===confirmed.data.rev);
    assert.equal(Object.hasOwn(publicFrame.data,'therapy'),false);
    assert.equal(Object.hasOwn(publicFrame.data,'therapyElectrical'),false);
    const joinedMonitor = await open('role=monitor',device,{code:therapyCode});
    assert.equal(Object.hasOwn(joinedMonitor.init.data,'therapy'),false);
    assert.equal(foreignTherapy.messages.some(x=>x.t==='state'),false);
    assert.equal(therapyMonitor.messages.some(x=>x.t==='therapy-ack'||x.t==='therapy-rejected'),false);
    const afterFirst = therapist.messages.length;
    therapist.send('therapy',infusion);
    await until(therapist.messages,x=>x.t==='therapy-ack'&&therapist.messages.indexOf(x)>=afterFirst);
    await delay(500);
    therapist.send('hemo-tick',therapyRun.data);
    const progressed = await until(therapist.messages,x=>x.t==='state'&&x.data.therapy?.elapsed>0);
    assert.ok(progressed.data.therapy.infusions[0].delivered>0);
    assert.equal(progressed.data.therapy.journal.length,1);
    therapist.ws.close();
    const stoppedClock = await until(therapyObserver.messages,x=>x.t==='state'&&x.data.therapy&&x.data.hemoReason==='connection');
    assert.deepEqual(stoppedClock.data.therapy,progressed.data.therapy);
    const resumedTherapy = await open('role=regia',trainer,{code:therapyCode});
    assert.deepEqual(resumedTherapy.init.data.therapy,stoppedClock.data.therapy);
    resumedTherapy.send('hemo-start',{});
    const resumedTherapyRun = await until(resumedTherapy.messages,x=>x.t==='hemo-owner');
    assert.notEqual(resumedTherapyRun.data,therapyRun.data);
    resumedTherapy.send('therapy',{...infusion,run:therapyRun.data});
    assert.equal((await until(resumedTherapy.messages,x=>x.t==='therapy-rejected')).data.reason,'stale');
    resumedTherapy.send('therapy',{id:'adjust-infusion',type:'rate',infusionId:infusion.id,dose:35,unit:'mcg/min',
      run:resumedTherapyRun.data});
    await until(resumedTherapy.messages,x=>x.t==='therapy-ack'&&x.data.id==='adjust-infusion');
    resumedTherapy.send('therapy',{id:'end-infusion',type:'stop',infusionId:infusion.id,run:resumedTherapyRun.data});
    await until(resumedTherapy.messages,x=>x.t==='therapy-ack'&&x.data.id==='end-infusion');
    const stoppedInfusion = await until(resumedTherapy.messages,x=>x.t==='state'&&x.data.therapy?.journal.length===3);
    assert.deepEqual(stoppedInfusion.data.therapy.infusions,[]);
    assert.equal(stoppedInfusion.data.therapy.elapsed,progressed.data.therapy.elapsed);
    resumedTherapy.send('edit',{hr:220});
    const manuallySet = await until(resumedTherapy.messages,x=>x.t==='state'&&x.data.hr===220);
    assert.equal(manuallySet.data.hemoRun,'');
    resumedTherapy.send('hemo-start',{});
    assert.equal((await until(resumedTherapy.messages,x=>x.t==='hemo-rejected')).data,'unrepresentable');
    resumedTherapy.send('therapy',{...infusion,id:'outside-domain'});
    assert.equal((await until(resumedTherapy.messages,x=>x.t==='therapy-rejected'&&x.data.id==='outside-domain')).data.reason,'unrepresentable');
    assert.equal(resumedTherapy.messages.filter(x=>x.t==='state').at(-1).data.rev,manuallySet.data.rev);
    assert.equal(manuallySet.data.therapy.journal.length,3);

    const {active:therapyHistory}=await history(resumedTherapy,'list');
    const {run:therapyArchive}=await history(resumedTherapy,'get',{generation:therapyHistory});
    const treatmentEvents=therapyArchive.events.filter(event=>event.category==='therapy');
    assert.deepEqual(treatmentEvents.map(event=>event.type),['start','rate','stop']);
    assert.ok(treatmentEvents.every(event=>event.kind==='accepted'&&event.role==='regia'));

    // Both instructors submit before receiving an owner token. Only one cold admission commits.
    const concurrentCode = '5817';
    const firstRegia = await open('role=regia',trainer,{code:concurrentCode});
    const secondRegia = await open('role=regia',trainer,{code:concurrentCode});
    firstRegia.send('seed',{...patient,hr:50});
    await until(secondRegia.messages,x=>x.t==='state');
    const bolus = {type:'dose',drug:'atropine',route:'iv',dose:500,unit:'mcg'};
    firstRegia.send('therapy',{...bolus,id:'first-instructor'});
    secondRegia.send('therapy',{...bolus,id:'second-instructor'});
    const replies=await Promise.all([firstRegia,secondRegia].map(regia=>
      until(regia.messages,x=>x.t==='therapy-ack'||x.t==='therapy-rejected')));
    const accepted=replies.find(x=>x.t==='therapy-ack');
    const rejected=replies.find(x=>x.t==='therapy-rejected');
    assert.ok(accepted);
    assert.equal(rejected?.data.reason,'stale');
    const canonical=await until(firstRegia.messages,x=>x.t==='state'&&x.data.therapy);
    assert.deepEqual(canonical.data.therapy.journal.map(entry=>entry.id),[accepted.data.id]);
    assert.equal(canonical.data.hr,50);
    assert.equal([firstRegia,secondRegia].filter(regia=>regia.messages.some(x=>x.t==='hemo-owner')).length,1);

    {
      const integratedCode = '5818';
      const integratedInstructor = await open('role=regia',trainer,{code:integratedCode});
      const integratedObserver = await open('role=regia',trainer,{code:integratedCode});
      const mixedDevice = await open('role=monitor',device,{code:integratedCode});
      const primaryVent = await open('role=vent',device,{code:integratedCode});
      const secondaryVent = await open('role=vent',device,{code:integratedCode});
      const isolatedRegia = await open('role=regia',otherTenant,{host:betaOrigin,code:integratedCode});
      const settings = {on:true,mode:'(S)CMV+',f:18,fio2:45,peep:5,vt:500};
      const sendSettings = (socket,id,v=settings,msg='') => socket.send('evt',{k:'vent',id,v,msg});
      const seededVitals = {hr:50,sys:125,dia:78,rr:14,spo2:97,etco2:36};
      integratedInstructor.send('seed',{...patient,...seededVitals,vlink:true,drive:0});
      const integratedInitial = await until(integratedObserver.messages,x=>x.t==='state');
      sendSettings(primaryVent,'before-opt-in');
      const legacyEvent = await until(integratedObserver.messages,x=>x.t==='evt'&&x.data.id==='before-opt-in');
      assert.equal(legacyEvent.data.authoritative,false);
      assert.deepEqual(integratedObserver.messages.filter(x=>x.t==='state'),[integratedInitial]);

      integratedInstructor.send('therapy',{...bolus,id:'integrated-dose',cardiopulmonary:true});
      const integratedRun = (await until(integratedInstructor.messages,x=>x.t==='hemo-owner')).data;
      const coupled = await until(integratedObserver.messages,x=>x.t==='state'&&x.data.cardioPulmonary);
      for (const [k,v] of Object.entries(seededVitals)) assert.equal(coupled.data[k],v);
      assert.equal(coupled.data.vent.f,18);
      assert.equal(coupled.data.therapy.elapsed,0);
      const publicCoupled = await until(mixedDevice.messages,x=>x.t==='state'&&x.data.rev===coupled.data.rev);
      assert.equal(Object.hasOwn(publicCoupled.data,'therapy'),false);
      assert.equal(Object.hasOwn(publicCoupled.data,'cardioPulmonary'),false);
      assert.equal(publicCoupled.data.modeledBreathing,true);
      const ventilationView=await until(primaryVent.messages,x=>x.t==='state'&&x.data.rev===coupled.data.rev);
      assert.equal(ventilationView.data.deviceVentilation.effectiveDrive,coupled.data.cardioPulmonary.mechanics?.effectiveDrive);
      assert.equal(Object.hasOwn(ventilationView.data,'cardioPulmonary'),false);
      sendSettings(integratedObserver,'forged-settings',{...settings,f:50},'invalid role');
      sendSettings(primaryVent,'invalid-settings',{...settings,mode:'invalid'},'invalid mode');
      sendSettings(primaryVent,'malformed-settings',{...settings,f:{valueOf:0,toString:0}},'invalid type');
      sendSettings(secondaryVent,'unowned-settings',{...settings,f:30},'another device');
      sendSettings(primaryVent,'change-rate',{...settings,f:20},'rate');
      const authoritativeEvent = await until(integratedObserver.messages,x=>x.t==='evt'&&x.data.id==='change-rate');
      assert.equal(authoritativeEvent.data.authoritative,true);
      const changedSettings = await until(integratedObserver.messages,x=>x.t==='state'&&x.data.vent?.f===20);
      assert.deepEqual(changedSettings.data.cardioPulmonary.gas,coupled.data.cardioPulmonary.gas);
      assert.equal(changedSettings.data.hemoRun,integratedRun);
      assert.equal(changedSettings.data.therapy.elapsed,0);
      assert.equal(integratedObserver.messages.some(x=>x.t==='evt'&&
        ['forged-settings','invalid-settings','malformed-settings','unowned-settings'].includes(x.data.id)),false);
      await delay(500);
      integratedObserver.send('hemo-tick',integratedRun);
      integratedInstructor.send('hemo-tick',integratedRun);
      const breathed = await until(integratedObserver.messages,x=>x.t==='state'&&x.data.rr===20);
      assert.equal(breathed.data.cardioPulmonary.mechanics.source,'mechanical');
      assert.ok(breathed.data.therapy.elapsed>=0.45&&breathed.data.therapy.elapsed<4);
      primaryVent.ws.close();
      const uncoupledDevice = await until(integratedObserver.messages,x=>x.t==='state'&&x.data.vent?.on===false);
      assert.equal(uncoupledDevice.data.hemoRun,integratedRun);
      assert.deepEqual(uncoupledDevice.data.therapy,breathed.data.therapy);
      sendSettings(secondaryVent,'takeover',{...settings,f:24},'new running device');
      const takeover = await until(integratedObserver.messages,x=>x.t==='state'&&x.data.vent?.f===24);
      assert.equal(takeover.data.cardioPulmonary.gas.rr,20);
      integratedObserver.send('edit',{spo2:83});
      const integratedOverride = await until(integratedObserver.messages,x=>x.t==='state'&&x.data.spo2===83);
      assert.equal(integratedOverride.data.cardioPulmonary,null);
      assert.equal(integratedOverride.data.hemoRun,'');
      sendSettings(secondaryVent,'same-after-override',{...settings,f:24});
      sendSettings(secondaryVent,'periodic-amended',{...settings,f:25});
      await delay(100);
      assert.equal(integratedObserver.messages.some(x=>x.t==='evt'&&['same-after-override','periodic-amended'].includes(x.data.id)),false);
      assert.equal(integratedObserver.messages.filter(x=>x.t==='state').at(-1).data.rev,integratedOverride.data.rev);
      integratedObserver.send('edit',{vlink:false});
      await until(integratedObserver.messages,x=>x.t==='state'&&x.data.vlink===false);
      integratedObserver.send('resus',{type:'arrest',rhythm:'sinus',hr:70});
      const arrestWithoutVent = await until(integratedObserver.messages,x=>x.t==='state'&&x.data.resus?.phase==='arrest');
      assert.equal(arrestWithoutVent.data.cardioPulmonary,null);
      integratedObserver.send('edit',{vlink:true});
      const linkedDuringArrest = await until(integratedObserver.messages,x=>x.t==='state'&&
        x.data.resus?.phase==='arrest'&&x.data.cardioPulmonary);
      assert.equal(linkedDuringArrest.data.vent.f,25);
      assert.equal(linkedDuringArrest.data.hemoRun,arrestWithoutVent.data.hemoRun);
      assert.deepEqual([linkedDuringArrest.data.sys,linkedDuringArrest.data.dia,linkedDuringArrest.data.rr,linkedDuringArrest.data.etco2],
        [0,0,0,0]);
      assert.equal(isolatedRegia.messages.some(x=>x.t==='state'||x.t==='evt'),false);
    }

    {
      const code = '5819';
      const controller = await open('role=regia',trainer,{code});
      const observer = await open('role=regia',subdomainTrainer,{code,host:alphaOrigin});
      const receivingMonitor = await open('role=monitor',device,{code});
      const receivingScreen = await open('role=screen',device,{code});
      const otherDevice = await open('role=vent',device,{code});
      const unrelatedTenant = await open('role=regia',otherTenant,{code,host:betaOrigin});
      const unrelatedSession = await open('role=regia',trainer,{code:'5820'});
      const manualId=randomUUID(),repeatId=randomUUID(),firstId=randomUUID(),secondId=randomUUID();
      const latest = peer=>peer.messages.filter(frame=>frame.t==='state').at(-1)?.data ?? peer.init.data;
      const stateAfter = (peer,rev,predicate=()=>true)=>until(peer.messages,frame=>(frame.t==='state'&&
        frame.data.rev>rev&&predicate(frame.data))).then(frame=>frame.data);
      const sample = (state,id)=>state.egaSamples?.find(entry=>entry.id===id);
      async function tick(peer,run,elapsed){
        await delay(515);
        const before = latest(observer);
        peer.send('hemo-tick',run);
        const next = await stateAfter(observer,before.rev,state=>state.metabolism.elapsed>elapsed);
        assert.ok(next.metabolism.elapsed-elapsed>=0.45-1e-8&&next.metabolism.elapsed-elapsed<4);
        return next;
      }

      controller.send('seed',{...patient,drive:14,rr:14,spo2:97,etco2:36,vlink:true,metabolism:{version:1},
        egaSamples:[{id:firstId,issuedDate:7}],show:{id:firstId,to:'tutti',report:{results:{hb:9}}}});
      const cleanSeed = await stateAfter(observer,0);
      for (const field of ['metabolism','egaSamples','show']) assert.equal(Object.hasOwn(cleanSeed,field),false);
      for (const peer of [unrelatedTenant,unrelatedSession]) {
        peer.send('seed',patient);
        await stateAfter(peer,0);
      }
      // Zero is also the historical seed default. Only the subsequent
      // explicit edit should authorize apnea before the clock starts.
      const breathing=await open('role=regia',trainer,{code:'5846'});
      breathing.send('seed',{...patient,rr:14,spo2:97,etco2:36,drive:0,vlink:true});
      const baseline=await stateAfter(breathing,0);
      breathing.send('edit',{drive:0});
      const requested=await stateAfter(breathing,baseline.rev);
      breathing.send('hemo-start',{cardiopulmonary:true,metabolism:true});
      const breathingRun=(await until(breathing.messages,x=>x.t==='hemo-owner')).data;
      const linked=await stateAfter(breathing,requested.rev,s=>s.cardioPulmonary?.metabolic);
      assert.equal(linked.cardioPulmonary.drive,0);
      await delay(510);
      breathing.send('hemo-tick',breathingRun);
      const initialApnea=await stateAfter(breathing,linked.rev);
      assert.equal(initialApnea.cardioPulmonary.mechanics.source,'apnea');
      assert.equal(initialApnea.rr,0);
      assert.ok(initialApnea.metabolism.gas.paco2>linked.metabolism.gas.paco2);
      breathing.ws.close();

      observer.send('ega',{type:'sample',id:manualId});
      const manual=await stateAfter(observer,cleanSeed.rev,state=>!!sample(state,manualId));
      const firstManual=sample(manual,manualId);
      assert.equal(firstManual.source,'synthetic');
      assert.equal(firstManual.issuedDate,firstManual.sampledDate);
      assert.equal(firstManual.sampledAt,firstManual.availableAt);
      assert.equal(Object.hasOwn(firstManual,'snapshot'),false);
      assert.equal(Object.hasOwn(manual,'metabolism'),false);
      assert.deepEqual([manual.hr,manual.sys,manual.dia,manual.rr,manual.spo2,manual.etco2],[78,125,78,14,97,36]);
      const manualReader=await open('role=regia',trainer,{code});
      assert.deepEqual(sample(manualReader.init.data,manualId),firstManual);
      manualReader.send('ega',{type:'sample',id:repeatId});
      const repeatedManual=await stateAfter(observer,manual.rev,state=>!!sample(state,repeatId));
      assert.equal(sample(repeatedManual,repeatId).results.hb,firstManual.results.hb);
      assert.deepEqual(sample(repeatedManual,manualId),firstManual);
      assert.equal(repeatedManual.show,undefined);
      manualReader.ws.close();

      controller.send('hemo-start',{cardiopulmonary:true,metabolism:true});
      const originalRun = (await until(controller.messages,frame=>frame.t==='hemo-owner')).data;
      const activated = await stateAfter(observer,cleanSeed.rev,state=>state.cardioPulmonary?.metabolic);
      assert.deepEqual([activated.hr,activated.sys,activated.dia,activated.rr,activated.spo2,activated.etco2],[78,125,78,14,97,36]);
      assert.equal(activated.metabolism.elapsed,0);
      assert.equal(Object.hasOwn(await stateAfter(receivingScreen,cleanSeed.rev),'metabolism'),false);

      const requestFirst = {type:'sample',id:firstId};
      receivingMonitor.send('ega',requestFirst);
      otherDevice.send('metabolism',{settings:{hemoglobin:22}});
      observer.send('ega',requestFirst);
      const firstSampled = await stateAfter(observer,activated.rev,state=>!!sample(state,firstId));
      const firstReady = sample(firstSampled,firstId);
      assert.equal(firstReady.source,'physiological');
      assert.equal(firstReady.issuedDate,firstReady.sampledDate);
      assert.equal(firstReady.availableAt,firstReady.sampledAt);
      assert.equal(Object.hasOwn(firstReady,'snapshot'),false);
      await until(observer.messages,frame=>frame.t==='ega-ack'&&frame.data.type==='sample'&&frame.data.id===firstId);
      observer.send('ega',requestFirst);
      await until(observer.messages,()=>observer.messages.filter(frame=>frame.t==='ega-ack'&&frame.data.id===firstId).length===2);
      assert.equal(latest(observer).egaSamples.length,3);
      assert.equal(latest(observer).show,undefined);

      observer.send('metabolism',{settings:{hemoglobin:7,apneicFio2:0.75,na:131,cl:106,k:3.2,ica:1.04,glucose:6.4}});
      observer.send('edit',{drive:0});
      const newInputs = await stateAfter(observer,firstSampled.rev,state=>state.drive===0&&state.metabolismSettings?.hemoglobin===7);
      assert.equal(newInputs.metabolism.oxygen.hb,activated.metabolism.oxygen.hb);
      await delay(515);
      observer.send('hemo-tick',originalRun);
      await delay(50);
      assert.equal(latest(observer).metabolism.elapsed,0);
      controller.send('hemo-tick',originalRun);
      const apneic = await stateAfter(observer,newInputs.rev,state=>state.metabolism.elapsed>0);
      assert.equal(apneic.metabolism.oxygen.hb,7);
      assert.equal(apneic.rr,0);
      assert.ok(apneic.metabolism.gas.paco2>activated.metabolism.gas.paco2);
      controller.send('ega',{type:'sample',id:secondId,sampleType:'arterial'});
      const secondSampled = await stateAfter(observer,apneic.rev,state=>!!sample(state,secondId));
      assert.equal(sample(secondSampled,secondId).fio2,0.75);
      controller.ws.close();
      const paused = await stateAfter(observer,secondSampled.rev,state=>state.hemoReason==='connection');
      assert.equal(paused.metabolism.elapsed,apneic.metabolism.elapsed);
      const replacement = await open('role=regia',trainer,{code});
      assert.deepEqual(replacement.init.data.egaSamples,paused.egaSamples);
      assert.deepEqual(replacement.init.data.metabolism.stores,paused.metabolism.stores);
      replacement.send('hemo-start',{cardiopulmonary:true,metabolism:true});
      const resumedRun = (await until(replacement.messages,frame=>frame.t==='hemo-owner')).data;
      assert.notEqual(resumedRun,originalRun);
      const resumed = await stateAfter(observer,paused.rev,state=>state.hemoRun===resumedRun);
      const actual=await tick(replacement,resumedRun,resumed.metabolism.elapsed);
      const firstIssued = sample(actual,firstId),secondIssued = sample(actual,secondId);
      assert.equal(firstIssued.issuedDate,firstIssued.sampledDate);
      assert.equal(secondIssued.issuedDate,secondIssued.sampledDate);
      assert.ok(secondIssued.issuedDate>=firstIssued.issuedDate);
      assert.equal(firstIssued.results.hb,13);
      assert.equal(secondIssued.results.hb,7);
      assert.equal(firstIssued.results.hct,39);
      assert.equal(secondIssued.results.hct,21);
      assert.deepEqual(firstIssued.baseline,{na:140,k:4,cl:104,ica:1.2,glucose:5});
      assert.deepEqual(secondIssued.baseline,{na:131,k:3.2,cl:106,ica:1.04,glucose:6.4});
      assert.equal(secondIssued.results.anionGap,131-(106+secondIssued.results.hco3));
      assert.equal(firstIssued.results.paco2,activated.metabolism.gas.paco2);
      assert.equal(secondIssued.results.paco2,apneic.metabolism.gas.paco2);
      assert.equal(Object.hasOwn(firstIssued,'snapshot'),false);
      assert.equal(Object.hasOwn(secondIssued,'snapshot'),false);
      assert.ok(actual.metabolism.gas.paco2>secondIssued.results.paco2);
      assert.equal(actual.metabolism.elapsed>=secondIssued.availableAt,true);
      for (const peer of [receivingMonitor,receivingScreen,otherDevice]) {
        const frame = peer===receivingScreen
          ? peer.messages.findLast(message=>message.t==='state')
          : await until(peer.messages,message=>message.t==='state'&&message.data.rev===actual.rev);
        if (peer===receivingScreen) {
          assert.ok(frame.data.rev<actual.rev,'unchanged screen projection omits tick-only revisions');
          assert.equal(frame.data.show,null);
        }
        assert.equal(Object.hasOwn(frame.data,'egaSamples'),false);
        assert.equal(Object.hasOwn(frame.data,'metabolismSettings'),false);
        assert.equal(frame.data.show?.report,undefined);
      }

      observer.send('ega',{type:'supplement',id:firstId,values:{hb:20}});
      assert.equal((await until(observer.messages,frame=>frame.t==='ega-rejected'&&frame.data.type==='supplement')).data.reason,'invalid');
      observer.send('ega',{type:'supplement',id:firstId,values:{na:137}});
      const supplemented = await stateAfter(observer,actual.rev,state=>sample(state,firstId)?.manual.na===137);
      const corrected = sample(supplemented,firstId);
      assert.deepEqual(corrected.results,{...firstIssued.results,anionGap:137-(104+firstIssued.results.hco3)});
      assert.deepEqual(corrected.baseline,firstIssued.baseline);
      unrelatedTenant.send('ega',{type:'publish',id:firstId,to:'tutti'});
      unrelatedSession.send('ega',{type:'publish',id:firstId,to:'tutti'});
      for(const peer of [unrelatedTenant,unrelatedSession]) {
        const denied = await until(peer.messages,frame=>frame.t==='ega-rejected');
        assert.equal(denied.data.reason,'unavailable');
        assert.equal(Object.hasOwn(latest(peer),'egaSamples'),false);
      }

      observer.send('ega',{type:'publish',id:firstId,to:'schermo',template:'poct',units:'si'});
      const published = await stateAfter(receivingScreen,supplemented.rev,state=>state.show?.id===firstId);
      assert.deepEqual(published.show.report.results,corrected.results);
      assert.deepEqual(published.show.report.baseline,firstIssued.baseline);
      assert.deepEqual(published.show.report.manual,{na:137});
      assert.deepEqual([published.show.report.template,published.show.report.units],['poct','si']);
      assert.equal(published.show.report.source,'physiological');
      assert.equal(Object.hasOwn(published.show.report,'snapshot'),false);
      assert.equal((await stateAfter(receivingMonitor,supplemented.rev)).show,null);
      assert.equal(Object.hasOwn(await stateAfter(otherDevice,supplemented.rev),'show'),false);
      const lateMonitor = await open('role=monitor',device,{code});
      const lateScreen = await open('role=screen',device,{code});
      assert.equal(lateMonitor.init.data.show,null);
      assert.deepEqual(lateScreen.init.data.show,published.show);
      observer.send('ega',{type:'publish',id:secondId,to:'monitor'});
      const monitorPublication = await stateAfter(receivingMonitor,published.rev,state=>state.show?.id===secondId);
      assert.equal(monitorPublication.show.report.template,'simtact');
      assert.equal((await stateAfter(receivingScreen,published.rev)).show,null);
      observer.send('edit',{show:null});
      const hidden = await stateAfter(receivingMonitor,monitorPublication.rev,state=>state.show===null);
      const legacyShow = {id:'m000000000000000000000002',to:'tutti',n:160};
      observer.send('edit',{show:legacyShow});
      assert.deepEqual((await stateAfter(receivingMonitor,hidden.rev,state=>state.show?.id===legacyShow.id)).show,legacyShow);
    }
    {
      const code='5821';
      const controller=await open('role=regia',trainer,{code});
      const observer=await open('role=regia',subdomainTrainer,{code,host:alphaOrigin});
      const monitor=await open('role=monitor',device,{code});
      const machine=await open('role=vent',device,{code});
      const otherTenantPeer=await open('role=regia',otherTenant,{code,host:betaOrigin});
      const otherSessionPeer=await open('role=regia',trainer,{code:'5822'});
      const latest=peer=>peer.messages.filter(frame=>frame.t==='state').at(-1)?.data ?? peer.init.data;
      const stateAfter=(peer,rev,predicate=()=>true)=>until(peer.messages,frame=>frame.t==='state'&&
        frame.data.rev>rev&&predicate(frame.data)).then(frame=>frame.data);
      const dose={type:'dose',id:'rsi-test',drug:'rocuronium',dose:70,unit:'mg',route:'iv'};

      controller.send('seed',{...patient,drive:14,rr:14,spo2:97,etco2:36,vlink:true,neurology:{sedation:1},
        airwaySettings:{bagging:true}});
      const cleanSeed=await stateAfter(observer,0);
      assert.equal(Object.hasOwn(cleanSeed,'airwaySettings'),false);
      assert.equal(Object.hasOwn(cleanSeed,'neurology'),false);
      const isolated=[otherTenantPeer,otherSessionPeer];
      const initialRevisions=await Promise.all(isolated.map(async peer=>{
        peer.send('seed',patient);
        return (await stateAfter(peer,0)).rev;
      }));

      const vent={on:true,mode:'PCV+',f:18,fio2:45,peep:5,dpc:12,pHi:40,plim:40};
      machine.send('evt',{k:'vent',id:'paired-rsi',v:vent,msg:'Integrazione sintetica'});
      await until(observer.messages,frame=>frame.t==='evt'&&frame.data.id==='paired-rsi');
      monitor.send('airway',{settings:{fio2:1,bagging:true}});
      machine.send('therapy',{...dose,id:'unauthorized'});
      observer.send('airway',{settings:{fio2:45}});
      const bad=await until(observer.messages,frame=>frame.t==='airway-rejected');
      assert.deepEqual(bad.data,{reason:'invalid'});
      observer.send('airway',{settings:{fio2:1,oversized:'x'.repeat(2048)}});
      observer.send('airway',{settings:{fio2:0.6,bagging:true}});
      const staged=await stateAfter(observer,cleanSeed.rev,state=>state.airwaySettings?.bagging===true);
      assert.deepEqual(staged.airwaySettings,{fio2:0.6,bagging:true});
      assert.equal(staged.hemoRun??'','');
      await until(observer.messages,frame=>frame.t==='airway-ack');
      assert.equal(observer.messages.filter(frame=>frame.t==='airway-rejected').length,1);

      controller.send('therapy',dose);
      const run=(await until(controller.messages,frame=>frame.t==='hemo-owner')).data;
      const start=await stateAfter(observer,staged.rev,state=>state.metabolism?.version===1);
      assert.equal(start.vent.f,vent.f);
      assert.equal(start.vent.fio2,vent.fio2);
      assert.deepEqual(start.therapy.journal.map(entry=>entry.id),[dose.id]);
      assert.equal(start.metabolism.elapsed,0);
      assert.deepEqual([start.hr,start.sys,start.dia,start.rr,start.spo2,start.etco2],[78,125,78,14,97,36]);
      observer.send('therapy',{...dose,id:'old-rsi-command',run:'stale'});
      assert.equal((await until(observer.messages,frame=>frame.t==='therapy-rejected')).data.reason,'stale');
      observer.send('therapy',{...dose,drug:'midazolam',dose:3,id:'observer-dose',run});
      const concurrent=await stateAfter(observer,start.rev,state=>state.therapy.journal.length===2);
      assert.equal(concurrent.hemoRun,run);
      await delay(515);
      observer.send('hemo-tick',run);
      await delay(50);
      assert.equal(latest(observer).metabolism.elapsed,0);
      controller.send('hemo-tick',run);
      const ticked=await stateAfter(observer,concurrent.rev,state=>state.metabolism.elapsed>0);
      assert.equal(ticked.neurology.ventilationSource,'mechanical');
      assert.equal(ticked.neurology.airwayPatent,true);
      assert.equal(ticked.neurology.consciousness,'awake');
      assert.ok(ticked.neurology.sympatheticReserve>0);
      for(const peer of [monitor,machine]){
        const view=await stateAfter(peer,concurrent.rev);
        for(const field of ['airwaySettings','neurology','therapy','metabolism']) assert.equal(Object.hasOwn(view,field),false);
        assert.equal(view.rr,ticked.rr);
        assert.equal(peer.messages.some(frame=>frame.t==='therapy-ack'||frame.t==='airway-ack'),false);
      }
      for(const [index,peer] of isolated.entries()){
        assert.equal(latest(peer).rev,initialRevisions[index]);
        assert.equal(Object.hasOwn(latest(peer),'airwaySettings'),false);
      }

      controller.ws.close();
      const paused=await stateAfter(observer,ticked.rev,state=>state.hemoReason==='connection');
      const replacement=await open('role=regia',trainer,{code});
      assert.deepEqual(replacement.init.data.therapy,paused.therapy);
      assert.deepEqual(replacement.init.data.metabolism.stores,paused.metabolism.stores);
      assert.deepEqual(replacement.init.data.airwaySettings,staged.airwaySettings);
      replacement.send('hemo-start',{cardiopulmonary:true,metabolism:true});
      const restarted=(await until(replacement.messages,frame=>frame.t==='hemo-owner')).data;
      assert.notEqual(restarted,run);
      await stateAfter(observer,paused.rev,state=>state.hemoRun===restarted);
      observer.send('edit',{spo2:89,airwaySettings:{fio2:0.21},neurology:{airwayPatent:false}});
      const override=await stateAfter(observer,paused.rev,state=>state.spo2===89);
      assert.deepEqual([override.hemoRun,override.neurology,override.cardioPulmonary],['',null,null]);
      assert.deepEqual(override.airwaySettings,staged.airwaySettings);
      assert.deepEqual(override.therapy,paused.therapy);
    }
    {
      const code='5823';
      const controller=await open('role=regia',trainer,{code});
      const observer=await open('role=regia',subdomainTrainer,{code,host:alphaOrigin});
      const monitor=await open('role=monitor',device,{code});
      const vent=await open('role=vent',device,{code});
      const isolated=[await open('role=regia',otherTenant,{code,host:betaOrigin}),
        await open('role=regia',trainer,{code:'5824'})];
      const latest=peer=>peer.messages.filter(frame=>frame.t==='state').at(-1)?.data ?? peer.init.data;
      const stateAfter=(peer,rev,predicate=()=>true)=>until(peer.messages,frame=>frame.t==='state'&&
        frame.data.rev>rev&&predicate(frame.data)).then(frame=>frame.data);
      const config={profile:'hemorrhage',severity:'moderate',progression:true,priorMinutes:2,reserve:75};
      const start={type:'start',config};
      const validReasons=[];
      const reject=async(message,reason)=>{
        observer.send('disease',message);
        const rejection=await until(observer.messages,frame=>frame.t==='disease-rejected'&&!validReasons.includes(frame));
        validReasons.push(rejection);
        assert.deepEqual(rejection.data,{reason});
      };

      controller.send('seed',{...patient,drive:14,rr:14,spo2:97,etco2:36,vlink:true,
        disease:{config},diseaseStatus:{map:1}});
      const seeded=await stateAfter(observer,0);
      assert.equal(Object.hasOwn(seeded,'disease'),false);
      assert.equal(Object.hasOwn(seeded,'diseaseStatus'),false);
      const isolatedRevisions=await Promise.all(isolated.map(async peer=>{
        peer.send('seed',patient);
        return (await stateAfter(peer,0)).rev;
      }));
      monitor.send('disease',start);
      vent.send('disease',start);
      await reject({type:{toString:0}},'invalid');
      await reject({type:'start',config:{...config,reserve:101}},'invalid');
      observer.send('disease',{...start,extra:'x'.repeat(2048)});
      controller.send('disease',start);
      const run=(await until(controller.messages,frame=>frame.t==='hemo-owner')).data;
      await until(controller.messages,frame=>frame.t==='disease-ack');
      const activated=await stateAfter(observer,seeded.rev,state=>state.disease?.config.profile==='hemorrhage');
      assert.equal(activated.hemoRun,run);
      assert.equal(activated.metabolism.modelVersion,2);
      assert.equal(activated.disease.elapsed,0);
      const {generation}=activated.disease;
      assert.match(generation,/^[a-f\d-]{36}$/i);
      assert.deepEqual([activated.hr,activated.sys,activated.dia],[patient.hr,patient.sys,patient.dia]);
      assert.equal(validReasons.length,2);
      assert.equal(observer.messages.filter(frame=>frame.t==='disease-rejected').length,2);
      await reject({type:'intervene',run:'outdated',generation,action:{type:'control'}},'stale');
      await reject({type:'intervene',run,generation:randomUUID(),action:{type:'control'}},'stale');

      await delay(515);
      observer.send('hemo-tick',run);
      await delay(55);
      assert.equal(latest(observer).disease.elapsed,0);
      controller.send('hemo-tick',run);
      const ticked=await stateAfter(observer,activated.rev,state=>state.disease?.elapsed>0);
      assert.ok(ticked.disease.hemorrhage.bloodLoss>activated.disease.hemorrhage.bloodLoss);
      assert.equal(ticked.disease.elapsed,ticked.metabolism.elapsed);
      assert.ok(ticked.diseaseStatus?.co>0);
      observer.send('disease',{type:'intervene',run,generation,action:{type:'control'}});
      const stopped=await stateAfter(controller,ticked.rev,state=>state.disease?.source===0);
      assert.deepEqual(stopped.disease.hemorrhage,ticked.disease.hemorrhage);
      assert.equal(stopped.hemoRun,run);
      assert.equal(observer.messages.some(frame=>frame.t==='hemo-owner'),false);
      for (const peer of [monitor,vent]){
        const view=await stateAfter(peer,ticked.rev);
        for (const key of ['disease','diseaseStatus','diseaseResus','metabolism']) assert.equal(Object.hasOwn(view,key),false);
        assert.equal(view.sys,stopped.sys);
        assert.equal(peer.messages.some(frame=>frame.t.startsWith('disease-')),false);
      }
      for (const [index,peer] of isolated.entries()){
        assert.equal(latest(peer).rev,isolatedRevisions[index]);
        assert.equal(Object.hasOwn(latest(peer),'disease'),false);
      }

      controller.ws.close();
      const paused=await stateAfter(observer,stopped.rev,state=>state.hemoReason==='connection');
      const replacement=await open('role=regia',trainer,{code});
      assert.deepEqual(replacement.init.data.disease,paused.disease);
      assert.deepEqual(replacement.init.data.metabolism.stores,paused.metabolism.stores);
      replacement.send('hemo-start',{cardiopulmonary:true,metabolism:true});
      const renewed=(await until(replacement.messages,frame=>frame.t==='hemo-owner')).data;
      assert.notEqual(renewed,run);
      const resumed=await stateAfter(observer,paused.rev,state=>state.hemoRun===renewed);
      observer.send('edit',{sys:95,dia:54,disease:{config:{profile:'sepsis'}}});
      const overridden=await stateAfter(replacement,resumed.rev,state=>state.sys===95&&state.dia===54);
      assert.equal(overridden.hemoRun,'');
      assert.deepEqual(overridden.disease,paused.disease);
      await reject({type:'clear',run:renewed,generation},'stale');
      observer.send('disease',{type:'clear',generation});
      const cleared=await stateAfter(replacement,overridden.rev,state=>state.disease===null);
      assert.deepEqual([cleared.hemoRun,cleared.sys,cleared.dia],['',95,54]);

      const caseId='synthetic-disease-225';
      const caseHeaders={Cookie:'sm_sess='+trainer,'x-sm':'1','content-type':'application/json'};
      const diseaseScenario={version:1,mode:'hybrid',initial:config};
      const authored={nome:'Synthetic',diseaseScenario,fasi:[{nome:'Initial',hr:78},
        {nome:'Causal action',diseaseAction:{type:'control'}}]};
      const save=body=>mf.dispatchFetch(origin+'/api/casi/'+caseId,{
        method:'PUT',headers:caseHeaders,body:JSON.stringify(body)
      });
      assert.equal((await save(authored)).status,200);
      assert.equal((await save({...authored,diseaseScenario:{...diseaseScenario,mode:'dynamic'}})).status,400);
      const library=await mf.dispatchFetch(origin+'/api/casi',{headers:caseHeaders}).then(response=>response.json());
      assert.deepEqual(library.casi.find(entry=>entry.id===caseId),{...authored,id:caseId});
      const separateLibrary=await mf.dispatchFetch(betaOrigin+'/api/casi',{headers:{Cookie:'sm_sess='+otherTenant}})
        .then(response=>response.json());
      assert.equal(separateLibrary.casi.some(entry=>entry.id===caseId),false);
      observer.send('edit',{caseId,phaseIdx:1,hr:66,sys:101,dia:62});
      const scripted=await stateAfter(replacement,cleared.rev,state=>state.caseId===caseId);
      assert.deepEqual([scripted.hr,scripted.sys,scripted.dia,scripted.hemoRun],[66,101,62,'']);
      await reject(start,'unavailable');
    }
    {
      const code='5825';
      const caseId='synthetic-hybrid-226';
      const legacyId='synthetic-legacy-226';
      const betaOnlyId='synthetic-beta-only-226';
      const caseHeaders=token=>({Cookie:'sm_sess='+token,'x-sm':'1','content-type':'application/json'});
      const save=(id,definition,token=trainer,host=origin)=>mf.dispatchFetch(host+'/api/casi/'+id,{
        method:'PUT',headers:caseHeaders(token),body:JSON.stringify(definition)
      });
      const examResponse=await mf.dispatchFetch(origin+'/api/media/lab',{method:'POST',headers:caseHeaders(trainer),
        body:JSON.stringify({name:'Synthetic admission EGA',data:{sample:'arterial',rows:[
          {test:'pH',value:'7.31',unit:'',ref:'7.35–7.45',flag:'L'}
        ]}})
      });
      assert.equal(examResponse.status,200);
      const {id:examId}=await examResponse.json();
      const initial={profile:'hemorrhage',severity:'moderate',progression:true,priorMinutes:2,reserve:75};
      const firstPhase={nome:'Synthetic baseline',stato:{hr:75,sys:117,dia:75,rhythm:'sinus',pz:'ADULTO',
        rr:14,drive:14,spo2:97,etco2:36}};
      const authored={titolo:'Synthetic hybrid',monitor:'icu',media:[examId],
        diseaseScenario:{version:1,mode:'hybrid',initial,patient:{
          metabolism:{hemoglobin:10,lactate:3,bicarbonate:20,paco2:36},
          respiration:{fio2:0.3},therapies:[{type:'dose',drug:'atropine',dose:1,unit:'mg',route:'iv'}]
        }},
        fasi:[firstPhase,{nome:'Source control',mostra:examId,stato:{hr:42,sys:70,dia:30,spo2:75,rr:8},
          diseaseAction:{type:'control'}},{nome:'Temporary overlay',stato:{},
          physiologyAction:{type:'override',values:{hr:95},seconds:1}}]};
      const legacy={titolo:'Synthetic legacy',monitor:'icu',fasi:[firstPhase,{nome:'Legacy pressure',
        stato:{hr:65,sys:103,dia:61}}]};
      const programmedId='synthetic-programmed-233';
      const programmed={...legacy,media:[examId],fasi:[{...firstPhase,mostra:examId}]};
      assert.equal((await save(caseId,authored)).status,200);
      assert.equal((await save(legacyId,legacy)).status,200);
      assert.equal((await save(betaOnlyId,authored,otherTenant,betaOrigin)).status,200);
      assert.equal((await save(programmedId,programmed)).status,200);
      assert.equal((await save(programmedId,programmed,otherTenant,betaOrigin)).status,200);

      const controller=await open('role=regia',trainer,{code});
      const observer=await open('role=regia',subdomainTrainer,{code,host:alphaOrigin});
      const monitor=await open('role=monitor',device,{code});
      const screen=await open('role=screen',device,{code});
      const localVentilator=await open('role=vent',device,{code});
      const remoteTenant=await open('role=regia',otherTenant,{code,host:betaOrigin});
      const remoteSession=await open('role=regia',trainer,{code:'5826'});
      const latest=peer=>peer.messages.filter(frame=>frame.t==='state').at(-1)?.data ?? peer.init.data;
      const stateAfter=(peer,rev,predicate=()=>true)=>until(peer.messages,frame=>frame.t==='state'&&
        frame.data.rev>rev&&predicate(frame.data)).then(frame=>frame.data);
      const receipt=(peer,id)=>until(peer.messages,frame=>['scenario-ack','scenario-rejected'].includes(frame.t)&&
        frame.data.id===id);
      const request=(peer,type,from,fields={})=>{
        const {generation,phaseRevision}=from?.scenario??{};
        const message={type,id:randomUUID(),...(generation?{generation,phaseRevision}:{}),...fields};
        peer.send('scenario',message);
        return receipt(peer,message.id);
      };
      const ack=async(...parameters)=>assert.equal((await request(...parameters)).t,'scenario-ack');
      const reject=async(...parameters)=>assert.equal((await request(...parameters)).t,'scenario-rejected');
      const realTick=async(peer,run)=>{
        const before=latest(peer).rev;
        await delay(505);
        peer.send('hemo-tick',run);
        return stateAfter(peer,before);
      };

      for (const [tenant,host,source] of [[trainer,alphaOrigin,'programmed'],[otherTenant,betaOrigin,'synthetic']]) {
        const reader=await open('role=regia',tenant,{host,code:'5828'});
        reader.send('seed',{...patient,caseId:programmedId,phaseIdx:0,rr:14,spo2:97,etco2:36});
        const original=await stateAfter(reader,0);
        const id=randomUUID();
        reader.send('ega',{type:'sample',id});
        const sampled=await stateAfter(reader,original.rev,state=>state.egaSamples?.some(sample=>sample.id===id));
        const [result]=sampled.egaSamples;
        assert.equal(result.source,source);
        assert.equal(result.issuedDate,result.sampledDate);
        assert.equal(sampled.metabolism,undefined);
        assert.equal(sampled.show,undefined);
        if(source==='programmed'){
          assert.equal(result.results.ph,7.31);
          assert.equal(result.sources.ph,'programmed');
          assert.equal(result.sources.pao2,'synthetic');
          assert.ok(Math.abs(result.results.ph-(6.1+Math.log10(result.results.hco3/(0.0307*result.results.paco2))))<1e-8);
        }
        reader.ws.close();
      }

      for (const peer of [controller,remoteTenant,remoteSession]) peer.send('seed',patient);
      const seeded=await stateAfter(observer,0);
      const isolated=await Promise.all([stateAfter(remoteTenant,0),stateAfter(remoteSession,0)]);
      monitor.send('scenario',{type:'start',id:randomUUID(),caseId});
      await reject(remoteTenant,'start',null,{caseId});
      await reject(observer,'start',null,{caseId:betaOnlyId});
      await reject(observer,'start',null,{caseId,definition:authored});
      const start={type:'start',id:randomUUID(),caseId};
      controller.send('scenario',start);
      assert.equal((await receipt(controller,start.id)).t,'scenario-ack');
      const firstRun=(await until(controller.messages,frame=>frame.t==='hemo-owner')).data;
      const loaded=await stateAfter(observer,seeded.rev,state=>state.caseId===caseId);
      assert.equal(loaded.scenario.mode,'hybrid');
      assert.equal(loaded.phaseIdx,0);
      assert.equal(loaded.hemoRun,firstRun);
      assert.deepEqual([loaded.hr,loaded.sys,loaded.dia],[75,117,75]);
      assert.equal(loaded.metabolism.settings.lactate,3);
      assert.equal(loaded.metabolism.settings.bicarbonate,20);
      assert.equal(loaded.metabolism.settings.hemoglobin,10);
      assert.equal(loaded.metabolism.settings.paco2,36);
      assert.equal(loaded.airwaySettings.fio2,0.3);
      assert.ok(loaded.therapy.journal.some(entry=>entry.drug==='atropine'));
      observer.send('scenario',start);
      assert.equal((await receipt(observer,start.id)).t,'scenario-ack');
      assert.equal(latest(observer).rev,loaded.rev);

      const observedSnapshot={...snapshot,values:{...snapshot.values,hr:111}};
      monitor.send('telemetry',{seq:1,snapshot:observedSnapshot});
      await until(observer.messages,frame=>frame.t==='telemetry'&&frame.data.seq===1);
      const early=await realTick(controller,firstRun);
      monitor.send('telemetry',{seq:2,snapshot:{...observedSnapshot,alarms:[{code:'FC alta',priority:'hi'}]}});
      await until(observer.messages,frame=>frame.t==='telemetry'&&frame.data.seq===2);
      monitor.send('telemetry',{seq:2,snapshot:observedSnapshot});
      assert.ok(early.disease.elapsed>0);
      const liveDose={type:'dose',id:'scenario-crystalloid',drug:'crystalloid',dose:250,unit:'mL',route:'iv',run:firstRun};
      observer.send('therapy',liveDose);
      const medicated=await stateAfter(observer,early.rev,state=>state.therapy?.journal.some(entry=>entry.id===liveDose.id));
      controller.send('therapy',liveDose);
      await until(controller.messages,frame=>frame.t==='therapy-ack'&&frame.data.id===liveDose.id);
      assert.equal(latest(controller).rev,medicated.rev);
      observer.send('therapy',{...liveDose,id:'scenario-rejected-dose',dose:-25});
      await until(observer.messages,frame=>frame.t==='therapy-rejected'&&frame.data.id==='scenario-rejected-dose');
      const sampleId=randomUUID();
      observer.send('ega',{type:'sample',id:sampleId});
      const sampled=await stateAfter(observer,medicated.rev,state=>state.egaSamples?.some(sample=>sample.id===sampleId));
      const collected=sampled.egaSamples.find(sample=>sample.id===sampleId);
      assert.equal(collected.source,'physiological');
      assert.equal(collected.sampledDate,collected.issuedDate);
      const compareAndSet={generation:sampled.scenario.generation,phaseRevision:sampled.scenario.phaseRevision};
      observer.send('edit',{phaseIdx:2});
      const [left,right]=await Promise.all([
        request(controller,'phase',sampled,{index:1}),request(observer,'phase',sampled,{index:1})
      ]);
      assert.deepEqual([left.t,right.t].sort(),['scenario-ack','scenario-rejected']);
      assert.equal([left,right].find(frame=>frame.t==='scenario-rejected').data.reason,'stale');
      const controlled=await stateAfter(observer,sampled.rev,state=>state.phaseIdx===1);
      assert.equal(controlled.disease.source,0);
      assert.deepEqual(controlled.disease.hemorrhage,sampled.disease.hemorrhage);
      assert.deepEqual(controlled.therapy,sampled.therapy);
      assert.deepEqual(controlled.metabolism,sampled.metabolism);
      assert.equal(controlled.hemoRun,firstRun);
      assert.deepEqual([controlled.hr,controlled.sys,controlled.dia,controlled.spo2,controlled.rr],
        [sampled.hr,sampled.sys,sampled.dia,sampled.spo2,sampled.rr]);
      assert.equal(controlled.show.id,examId);
      const displayed=await stateAfter(monitor,sampled.rev,state=>state.show?.id===examId);
      for (const key of ['scenario','scenarioPlan','scenarioReceipts','egaSamples','therapy'])
        assert.equal(Object.hasOwn(displayed,key),false);
      const media=await mf.dispatchFetch(origin+'/api/media/'+examId+'?room='+code+'&role=monitor',{headers:caseHeaders(device)});
      assert.equal(media.status,200);
      assert.equal((await media.json()).data.rows[0].value,'7.31');
      await reject(observer,'phase',controlled,{...compareAndSet,index:0});

      await ack(observer,'phase',controlled,{index:2});
      const overriddenPhase=await stateAfter(observer,controlled.rev,state=>state.phaseIdx===2);
      assert.equal(overriddenPhase.hr,95);
      assert.equal(overriddenPhase.hemoRun,firstRun);
      const ventilatorSettings={on:true,mode:'PCV+',f:18,fio2:45,dpc:12,peep:5};
      localVentilator.send('evt',{k:'vent',id:'history-vent-start',v:ventilatorSettings,msg:'Synthetic start ventilation'});
      const ventilated=await stateAfter(observer,overriddenPhase.rev,state=>state.vent?.on&&state.vent.fio2===45);
      assert.equal(ventilated.hemoRun,firstRun);
      let advanced=ventilated;
      for(let count=0;count<32;count++){
        advanced=await realTick(controller,firstRun);
        if(!advanced.scenario.override) break;
      }
      assert.equal(advanced.scenario.override,null);
      const issue=advanced.egaSamples.find(sample=>sample.id===sampleId);
      assert.ok(issue.issuedDate!==null);
      assert.deepEqual(issue,collected);
      assert.ok(Number.isFinite(issue.results.ph));
      monitor.send('telemetry',{seq:3,snapshot:{...observedSnapshot,values:{...observedSnapshot.values,hr:112}}});
      await until(observer.messages,frame=>frame.t==='telemetry'&&frame.data.seq===3);
      observer.send('ega',{type:'publish',id:sampleId,to:'schermo',template:'poct',units:'si'});
      const publication=await stateAfter(screen,advanced.rev,state=>state.show?.id===sampleId);
      assert.deepEqual(publication.show.report.results,issue.results);
      assert.equal(publication.show.report.template,'poct');
      await ack(observer,'repeat',latest(observer));
      const repeated=await stateAfter(observer,publication.rev,state=>state.phaseIdx===2);
      assert.equal(repeated.scenario.override,null);
      assert.equal(repeated.hemoRun,firstRun);
      await ack(observer,'pause',repeated);
      const pausedRun=await stateAfter(observer,repeated.rev,state=>!state.hemoRun);
      assert.equal(pausedRun.scenario.status,'paused');
      assert.deepEqual(pausedRun.metabolism.stores,repeated.metabolism.stores);
      await ack(controller,'resume',pausedRun);
      const activeRun=(await until(controller.messages,frame=>frame.t==='hemo-owner'&&frame.data!==firstRun)).data;
      const back=await stateAfter(observer,pausedRun.rev,state=>state.hemoRun===activeRun);
      assert.equal(back.scenario.generation,loaded.scenario.generation);

      const resusCommand=async(type,fields,predicate)=>{
        const before=latest(observer).rev;
        controller.send('resus',{type,run:activeRun,...fields});
        return stateAfter(observer,before,predicate);
      };
      const arrested=await resusCommand('arrest',{rhythm:'pea',hr:55,ventilation:100},state=>state.resus?.phase==='arrest');
      assert.equal(arrested.scenario.generation,loaded.scenario.generation);
      await resusCommand('cpr',{quality:100},state=>state.resus?.phase==='cpr');
      const compressions=await realTick(controller,activeRun);
      assert.ok(compressions.resus.perfusion.compressions>0);
      await resusCommand('stop-cpr',{},state=>state.resus?.phase==='arrest');
      await realTick(controller,activeRun);
      await resusCommand('cpr',{quality:100},state=>state.resus?.phase==='cpr');
      await realTick(controller,activeRun);
      const rosc=await resusCommand('rosc',{rhythm:'sinus',hr:80},state=>state.resus?.phase==='rosc');
      assert.equal(rosc.disease.source,0);
      assert.equal(rosc.therapy.journal.length,medicated.therapy.journal.length);
      assert.deepEqual(rosc.egaSamples.find(sample=>sample.id===sampleId).results,issue.results);

      controller.ws.close();
      const disconnected=await stateAfter(observer,rosc.rev,state=>!state.hemoRun);
      const replacement=await open('role=regia',trainer,{code});
      assert.equal(replacement.init.data.scenario.generation,disconnected.scenario.generation);
      assert.deepEqual(replacement.init.data.metabolism.stores,disconnected.metabolism.stores);
      replacement.send('scenario',start);
      assert.equal((await receipt(replacement,start.id)).t,'scenario-ack');
      assert.equal(latest(replacement).rev,replacement.init.data.rev);
      await ack(replacement,'resume',disconnected);
      const newRun=(await until(replacement.messages,frame=>frame.t==='hemo-owner')).data;
      assert.notEqual(newRun,activeRun);
      const resumed=await stateAfter(observer,disconnected.rev,state=>state.hemoRun===newRun);
      assert.equal(resumed.scenario.generation,loaded.scenario.generation);
      await ack(observer,'manual',resumed);
      const manual=await stateAfter(observer,resumed.rev,state=>!state.hemoRun);
      assert.equal(manual.scenario.status,'manual');
      observer.send('edit',{hr:85,sys:110,dia:70});
      const written=await stateAfter(observer,manual.rev,state=>state.hr===85&&state.sys===110&&state.dia===70);
      assert.deepEqual(written.metabolism.stores,resumed.metabolism.stores);
      await ack(replacement,'resume',written);
      const continued=await stateAfter(observer,written.rev,state=>state.hemoRun);
      assert.ok(continued.therapy.journal.some(entry=>entry.id===liveDose.id));

      monitor.send('history',{type:'get',id:randomUUID(),generation:loaded.scenario.generation});
      monitor.send('ping','history-privacy-barrier');
      await until(monitor.messages,frame=>frame.t==='pong'&&frame.data==='history-privacy-barrier');
      monitor.ws.close();
      await until(observer.messages,frame=>frame.t==='history-recent'&&frame.data.events.some(event=>
        event.category==='devices'&&event.type==='disconnected'&&event.data.deviceId===monitor.init.deviceId));
      await ack(replacement,'restart',continued);
      const restarted=await stateAfter(observer,continued.rev,state=>state.scenario.generation!==loaded.scenario.generation);
      assert.equal(restarted.phaseIdx,0);
      assert.notEqual(restarted.hemoRun,continued.hemoRun);
      assert.equal(restarted.disease.elapsed,0);
      assert.ok(restarted.disease.source>0);
      assert.equal(restarted.metabolism.elapsed,0);
      assert.ok(restarted.therapy.journal.some(entry=>entry.drug==='atropine'));
      assert.ok(!restarted.therapy.journal.some(entry=>entry.id===liveDose.id));
      assert.equal(restarted.egaSamples?.length??0,0);
      await reject(observer,'phase',continued,{index:1});

      const archiveId=loaded.scenario.generation;
      const currentId=restarted.scenario.generation;
      const lists=await history(observer,'list');
      assert.equal(lists.active,currentId);
      const archivedSummary=lists.runs.find(run=>run.generation===archiveId);
      assert.ok(Number.isFinite(archivedSummary?.endedAt));
      const {run:archived}=await history(observer,'get',{generation:archiveId});
      const {run:current}=await history(observer,'get',{generation:currentId});
      assert.notEqual(archived.generation,current.generation);
      assert.ok(archived.events.every(event=>event.session===archived.session&&event.generation===archiveId));
      assert.equal(new Set(archived.events.map(event=>event.id)).size,archived.events.length);
      assert.ok(archived.events.every((event,index,events)=>!index||event.sequence>events[index-1].sequence));
      const inCategory=(category,type)=>archived.events.filter(event=>event.category===category&&event.type===type);
      assert.equal(inCategory('scenario','start').length,1);
      assert.equal(inCategory('scenario','phase').length,2);
      assert.equal(inCategory('scenario','repeat').length,1);
      assert.ok(inCategory('scenario','pause').some(event=>event.kind==='physiology'));
      assert.ok(inCategory('scenario','resume').some(event=>event.kind==='accepted'));
      assert.ok(inCategory('scenario','end').length);
      assert.ok(inCategory('disease','control').some(event=>event.data.remaining===0));
      assert.ok(inCategory('vitals','override-start').some(event=>event.data.values.hr===95));
      assert.ok(inCategory('vitals','override-end').length);
      assert.equal(inCategory('therapy','dose').filter(event=>event.data.drug==='crystalloid').length,1);
      for (const type of ['arrest','cpr','stop-cpr','rosc']) assert.ok(inCategory('resuscitation',type).length);
      for (const type of ['sample','ready','publish']) assert.ok(inCategory('diagnostics',type).length);
      assert.ok(archived.trends.some(trend=>trend.stream==='canonical'));
      assert.ok(archived.trends.some(trend=>trend.stream==='projection'&&trend.values.hr===95));
      const observedTrends=archived.trends.filter(trend=>trend.stream==='device');
      const firstObservedSample=observedTrends.find(trend=>trend.values.hr===111&&trend.deviceId===monitor.init.deviceId);
      assert.ok(firstObservedSample);
      for (const key of ['etco2','sys','dia','map']) assert.equal(firstObservedSample.values[key],null);
      assert.ok(observedTrends.filter(trend=>Number.isFinite(trend.values.hr)).length<3);
      const signalLoss=observedTrends.at(-1);
      assert.equal(signalLoss.deviceId,monitor.init.deviceId);
      assert.ok(Object.values(signalLoss.values).every(value=>value===null));
      const alarms=inCategory('alarms','transition');
      assert.equal(alarms.filter(event=>event.data.entered?.some(alarm=>alarm.code==='FC alta')).length,1);
      assert.equal(alarms.filter(event=>event.data.cleared?.some(alarm=>alarm.code==='FC alta')).length,1);
      assert.ok(inCategory('respiration','ventilator').some(event=>event.kind==='observed'&&event.data.settings.fio2===45));
      assert.equal(current.events.some(event=>event.data.drug==='crystalloid'),false);
      const {resuscitation:metrics}=SimtactEvents.metrics(archived);
      assert.equal(metrics.source,'simulation');
      assert.ok(metrics.noFlow>0);
      assert.ok(metrics.lowFlow>0);
      assert.ok(metrics.compressionFraction>0&&metrics.compressionFraction<=1);
      assert.ok(metrics.interruptions>=1);
      assert.ok(metrics.episodes.some(episode=>episode.roscAt!==null&&episode.timeToRosc>0));

      const retainedNote={id:randomUUID(),generation:archiveId,category:'leadership',tone:'positive',
        text:'Synthetic observation of closed-loop communication',observedAt:archived.startedAt};
      const tooEarly=await history(observer,'note',{...retainedNote,id:randomUUID(),
        observedAt:archived.startedAt-1},'history-rejected');
      assert.equal(tooEarly.reason,'invalid-time');
      await history(observer,'note',retainedNote);
      await history(replacement,'note',retainedNote);
      const {run:annotated}=await history(replacement,'get',{generation:archiveId});
      const notes=annotated.events.filter(event=>event.note?.text===retainedNote.text);
      assert.equal(notes.length,1);
      assert.equal(notes[0].kind,'note');
      assert.equal(notes[0].note.category,retainedNote.category);
      assert.equal(notes[0].note.tone,retainedNote.tone);
      assert.equal(notes[0].note.observedAt,retainedNote.observedAt);
      assert.ok(notes[0].registeredAt>notes[0].note.observedAt);
      await history(observer,'conclusion',{generation:archiveId,text:'Synthetic debrief conclusion'});
      const {run:concluded}=await history(replacement,'get',{generation:archiveId});
      assert.ok(JSON.stringify(concluded).includes('Synthetic debrief conclusion'));
      for (const stranger of [remoteTenant,remoteSession]) {
        await history(stranger,'get',{generation:archiveId},'history-rejected');
        assert.ok(!(await history(stranger,'list')).runs.some(run=>run.generation===archiveId));
      }
      screen.send('history',{type:'note',id:randomUUID(),generation:archiveId,
        category:'leadership',text:'Unauthorized note'});
      await history(observer,'delete',{generation:archiveId});
      await history(observer,'get',{generation:archiveId},'history-rejected');
      assert.ok((await history(observer,'list')).runs.some(run=>run.generation===currentId));
      assert.ok(![...monitor.messages,...screen.messages].some(frame=>frame.t.startsWith('history-')));
      assert.ok(!JSON.stringify([...monitor.messages,...screen.messages]).includes(retainedNote.text));

      await ack(observer,'end',restarted);
      const ended=await stateAfter(observer,restarted.rev,state=>!state.caseId&&!state.hemoRun);
      observer.send('edit',{caseId:legacyId,phaseIdx:1,...legacy.fasi[1].stato});
      const old=await stateAfter(observer,ended.rev,state=>state.caseId===legacyId);
      assert.deepEqual([old.hr,old.sys,old.dia],[65,103,61]);
      assert.ok(!old.scenario);
      assert.ok(!old.hemoRun);
      const {active:legacyGeneration}=await history(observer,'list');
      const {run:legacyHistory}=await history(observer,'get',{generation:legacyGeneration});
      assert.notEqual(legacyGeneration,currentId);
      assert.equal(legacyHistory.scenario.mode,'legacy');
      assert.ok(legacyHistory.events.every(event=>event.simulatedAt===null));
      assert.ok(legacyHistory.events.some(event=>event.category==='scenario'&&event.type==='start'));
      assert.ok(legacyHistory.trends.some(point=>point.values.hr===65));
      for(const [index,peer] of [remoteTenant,remoteSession].entries()){
        assert.equal(latest(peer).rev,isolated[index].rev);
        assert.ok(!latest(peer).scenario);
      }
      assert.ok(!monitor.messages.some(frame=>frame.t.startsWith('scenario-')));

      const liveMonitor=await open('role=monitor',device,{code});
      const examples=['healthy','hemorrhage','sepsis','scape','hf-congestion','lv-shock','pulmonary-edema','cardiogenic-left','cardiogenic-right','pulmonary-embolism','tension-pneumothorax'];
      let before=old;
      for (const profile of examples) {
        const caseId='sim-ex-'+profile;
        await ack(observer,'start',null,{caseId});
        const example=await stateAfter(observer,before.rev,state=>state.caseId===caseId);
        if(profile==='healthy'){
          assert.ok(!example.disease);
          assert.equal(example.spo2,97);
          const id=randomUUID();
          observer.send('ega',{type:'sample',id});
          const sampled=await stateAfter(observer,example.rev,s=>s.egaSamples?.some(x=>x.id===id));
          const sample=sampled.egaSamples.find(x=>x.id===id);
          assert.equal(sample.source,'physiological');
          assert.ok(Math.abs(sample.results.pao2*0.133322368-11.81)<0.02);
          const view=await stateAfter(liveMonitor,before.rev,s=>s.spo2===97);
          assert.ok(!view.metabolism&&!view.renal&&!view.therapy);
        }else assert.equal(example.disease.config.profile,profile);
        assert.ok(example.hemoRun);
        assert.equal(example.metabolism.modelVersion,2);
        let current=example;
        if(profile==='hemorrhage'){
          const run=example.hemoRun,id=randomUUID();
          current=await realTick(observer,run);
          observer.send('therapy',{type:'plr-start',id,reference:null,run});
          current=await stateAfter(observer,current.rev,s=>s.cardioPulmonary?.plr?.id===id);
          current=await realTick(observer,run);
          assert.ok(current.cardioPulmonary.plr.shift>0);
          const view=await stateAfter(liveMonitor,current.rev-1);
          assert.ok(!view.cardioPulmonary&&!view.plr);
          observer.send('therapy',{type:'plr-stop',id:randomUUID(),reference:id,run});
          current=await stateAfter(observer,current.rev,s=>s.cardioPulmonary?.plr?.phase==='return');
          const archive=await history(observer,'get',{generation:example.scenario.generation});
          assert.deepEqual(archive.run.events.filter(e=>e.type.startsWith('plr-')).map(e=>e.type),['plr-start','plr-stop']);
        }
        if(profile==='pulmonary-edema'){
          const run=example.hemoRun;
          observer.send('edit',{drive:0,artOn:true});
          current=await stateAfter(observer,current.rev,s=>s.artOn&&s.cardioPulmonary?.drive===0);
          const settings={on:true,mode:'(S)CMV',h:174,sex:'m',f:20,vt:600,peep:5,plim:45};
          localVentilator.send('evt',{k:'vent',id:'ppv-vent',v:settings,msg:'Controlled ventilation'});
          current=await stateAfter(observer,current.rev,s=>s.vent?.vt===600&&s.vent?.f===20);
          for(let i=0;i<28&&!Number.isFinite(current.cardioPulmonary.variation?.indices?.ppv);i++)
            current=await realTick(observer,run);
          const index=current.cardioPulmonary.variation.indices;
          assert.ok(index.ppv>0&&index.svv>0);
          const view=await stateAfter(liveMonitor,current.rev-1);
          assert.equal(view.ppv,index.ppv);
          assert.ok(!view.svv&&!view.cardioPulmonary);
          localVentilator.send('evt',{k:'vent',id:'ppv-niv',v:{...settings,mode:'NIV-ST'},msg:'Mask'});
          current=await stateAfter(observer,current.rev,s=>s.vent?.mode==='NIV-ST');
          assert.equal((await stateAfter(liveMonitor,current.rev-1)).ppv,undefined);
        }
        if(profile==='hf-congestion'){
          const id=randomUUID(),run=example.hemoRun;
          observer.send('therapy',{type:'dose',id,run,drug:'furosemide',route:'iv',dose:40,unit:'mg'});
          current=await stateAfter(observer,example.rev,s=>s.therapy?.journal.some(x=>x.id===id));
          assert.equal(current.renal.reserve,100);
          const view=await stateAfter(liveMonitor,example.rev,s=>s.urineMl===0);
          assert.ok(!view.renal&&!view.therapy);
          const bag=randomUUID();
          observer.send('therapy',{type:'dose',id:bag,run,drug:'crystalloid',route:'iv',dose:250,unit:'mL'});
          current=await stateAfter(observer,current.rev,s=>s.therapy?.journal.some(x=>x.id===bag));
          assert.equal(current.renal.intake,250);
          assert.ok(current.renal.baseline.sv>0);
          const participant=await stateAfter(liveMonitor,current.rev-1);
          assert.ok(!participant.renal&&!participant.therapy&&!participant.diseaseStatus);
        }
        if(profile==='lv-shock'){
          const run=example.hemoRun;
          for(const drug of ['norepinephrine','dobutamine']){
            const id=randomUUID();
            observer.send('therapy',{type:'start',id,run,drug,route:'iv',dose:1,unit:'mcg/min'});
            current=await stateAfter(observer,current.rev,s=>s.therapy?.infusions.some(x=>x.id===id));
          }
          const [first,second]=current.therapy.infusions;
          observer.send('therapy',{type:'stop',id:randomUUID(),run,infusionId:first.id});
          current=await stateAfter(observer,current.rev,s=>s.therapy?.infusions.length===1);
          assert.equal(current.therapy.infusions[0].id,second.id);
          assert.equal(current.hemoRun,run);
          assert.ok(!(await stateAfter(liveMonitor,current.rev-1)).therapy);
        }
        if(profile==='scape'){
          const id=randomUUID(),run=example.hemoRun;
          observer.send('therapy',{type:'start',id,run,drug:'nitroglycerin',route:'iv',dose:3.6,unit:'mg/h'});
          const started=await stateAfter(observer,example.rev,s=>s.therapy?.infusions.some(x=>x.id===id));
          assert.equal(started.therapy.infusions[0].rate,60);
          observer.send('therapy',{type:'rate',id:randomUUID(),run,infusionId:id,dose:30,unit:'mcg/min'});
          const changed=await stateAfter(observer,started.rev,s=>s.therapy?.infusions[0]?.rate===30);
          observer.send('therapy',{type:'stop',id:randomUUID(),run,infusionId:id});
          current=await stateAfter(observer,changed.rev,s=>s.therapy?.infusions.length===0);
          assert.deepEqual(current.therapy.journal.map(entry=>entry.type),['start','rate','stop']);
          assert.ok(!(await stateAfter(liveMonitor,current.rev-1)).therapy);
        }
        if (profile==='sepsis') {
          const id=randomUUID();
          observer.send('ega',{type:'sample',id});
          current=await stateAfter(observer,example.rev,state=>state.egaSamples?.some(sample=>sample.id===id));
          assert.equal(current.egaSamples[0].source,'physiological');
          assert.equal(current.egaSamples[0].issuedDate,current.egaSamples[0].sampledDate);
        }
        await ack(observer,'end',current);
        before=await stateAfter(observer,current.rev,state=>!state.caseId&&!state.hemoRun);
        if (profile==='sepsis') {
          const {run:dynamicHistory}=await history(observer,'get',{generation:example.scenario.generation});
          assert.equal(dynamicHistory.scenario.mode,'dynamic');
          assert.ok(dynamicHistory.endedAt>=dynamicHistory.startedAt);
          assert.deepEqual(dynamicHistory.events.filter(event=>event.category==='scenario').map(event=>event.type),
            ['start','end']);
          assert.ok(dynamicHistory.trends.some(point=>point.stream==='canonical'&&point.simulatedAt===0));
        }
      }
      const retained=await history(observer,'list');
      assert.ok(retained.runs.length<=SimtactEvents.limits.maxRuns);
      assert.ok(retained.runs.some(run=>run.generation===legacyGeneration));
    }
    {
      const free=await open('role=regia',trainer,{code:'5827'});
      free.send('seed',{...patient,rr:14,spo2:97,temp10:369});
      const seeded=await until(free.messages,frame=>frame.t==='state');
      const {active:generation}=await history(free,'list');
      free.send('edit',{hr:85,spo2:94});
      await until(free.messages,frame=>frame.t==='state'&&frame.data.rev>seeded.data.rev&&frame.data.hr===85);
      assert.equal((await history(free,'delete',{generation},'history-rejected')).reason,'active');
      await history(free,'finish',{generation});
      assert.equal((await history(free,'list')).active,null);
      const {run:manual}=await history(free,'get',{generation});
      assert.ok(manual.endedAt>=manual.startedAt);
      assert.equal(manual.simulatedSeconds,null);
      assert.ok(manual.events.some(event=>event.category==='vitals'&&event.type==='manual'&&event.data.values.hr===85));
      assert.ok(manual.events.every(event=>event.simulatedAt===null));
      assert.ok(manual.trends.filter(point=>point.stream==='canonical').every(point=>point.simulatedAt===null));
    }
  } finally {
    for(const ws of sockets) if(ws.readyState===1) ws.close();
    await mf.dispose();
  }
});
