import assert from 'node:assert/strict';
import {test} from 'node:test';
import '../public/event-core.js';

const engine=globalThis.SimtactEvents;
const start=1_790_000_000_000;
const fresh=(generation='generation-start')=>engine.createRun({session:'4060',generation,
  scenario:{id:'s-1',title:'Caso sintetico',mode:'hybrid'},startedAt:start});

function record(run,overrides={}){
  return engine.appendEvent(run,{registeredAt:start+1000,simulatedAt:0.5,
    category:'therapy',type:'dose',kind:'accepted',source:'command',role:'regia',
    data:{drug:'synthetic',dose:5,unit:'mg',route:'iv'},...overrides});
}

test('execution sequence is server ordered, scoped, persistable and deduplicated',()=>{
  assert.equal(engine.createRun({session:'invalid session',generation:'first',startedAt:start}),null);
  const first=fresh();
  const state=record(first,{eventKey:'command-receipt:12'});
  const rehydrated=JSON.parse(JSON.stringify(state));
  const repeated=record(rehydrated,{registeredAt:start+3000,eventKey:'command-receipt:12'});
  assert.equal(repeated,rehydrated);
  assert.equal(engine.hasEventKey(repeated,'command-receipt:12'),true);
  assert.equal(engine.hasEventKey(engine.viewRun(repeated),'command-receipt:12'),false);
  assert.equal(first.events.length,0);
  const resumed=record(repeated,{eventKey:'command-receipt:13',simulatedAt:0.5,registeredAt:start+4000});
  assert.deepEqual(resumed.events.map(event=>[event.id,event.session,event.sequence,event.registeredAt,event.simulatedAt]),[
    ['generation-start:1','4060',1,start+1000,0.5],['generation-start:2','4060',2,start+4000,0.5]
  ]);
  assert.notEqual(record(fresh('next')).events[0].id,state.events[0].id);
  assert.equal(record(resumed,{kind:'rejected'}),resumed);
  assert.equal(record(resumed,{category:'patient-private'}),resumed);
  assert.equal(record(resumed,{registeredAt:start-100}),resumed);
  assert.equal(record(resumed,{type:'<script>'}),resumed);
});

test('CRM notes distinguish post-run insertion time from the observation',()=>{
  const closed=engine.endRun(record(fresh()),start+40_000);
  const note={text:'  Compito confermato  ',category:'closed-loop',tone:'positive',observedAt:start+20_000};
  const raw={category:'crm',type:'observation',kind:'note',source:'instructor',simulatedAt:null,
    registeredAt:start+70_000,note};
  const annotated=record(closed,raw);
  assert.equal(record(closed,{registeredAt:start+70_000}),closed);
  assert.deepEqual(annotated.events.at(-1).note,{text:'Compito confermato',category:'closed-loop',tone:'positive',
    observedAt:start+20_000});
  assert.equal(annotated.events.at(-1).registeredAt,start+70_000);
  assert.equal(annotated.events.at(-1).simulatedAt,null);
  assert.equal(engine.summary(annotated).durationSeconds,40);
  assert.equal(engine.summary(annotated).simulatedSeconds,0.5);
  assert.equal(record(annotated,{...raw,note:{...note,observedAt:start+41_000}}),annotated);
  assert.equal(record(annotated,{...raw,note:{...note,tone:'clinical-score'}}),annotated);
  assert.equal(record(annotated,{...raw,note:{...note,text:'   '}}),annotated);
  const conclusion=engine.setConclusion(annotated,'Riepilogo sintetico',start+71_000);
  assert.deepEqual(conclusion.conclusion,{text:'Riepilogo sintetico',registeredAt:start+71_000});
  assert.equal(engine.report(conclusion).observations.length,1);
});

test('sampled trends preserve the three streams, nulls and original measurements',()=>{
  const base=fresh();
  const canon=engine.appendTrend(base,{at:start+500,simulatedAt:0,stream:'canonical',values:{
    hr:63,sys:121,dia:78,map:92,spo2:99,rr:14,etco2:35,temp:37,co:5.25,perfusion:5.25,paco2:42,pao2:92,lactate:1.9,ph:7.35}});
  const projected=engine.appendTrend(canon,{at:start+500,simulatedAt:0,stream:'projection',values:{hr:44}});
  const history=engine.appendTrend(projected,{at:start+500,simulatedAt:0,stream:'device',deviceId:'T1',
    values:{hr:62,sys:NaN,spo2:null,etco2:null,untrusted:42}});
  assert.deepEqual(history.trends[2],{at:start+500,simulatedAt:0,stream:'device',deviceId:'T1',
    values:{hr:62,spo2:null,etco2:null}});
  assert.equal(history.trends[1].values.hr,44);
  assert.equal(history.trends[0].values.hr,63);
  assert.equal(history.trends[0].values.paco2,42);
  assert.equal(engine.appendTrend(history,{at:start+500,stream:'device',values:{hr:62}}),history);
  assert.equal(engine.appendTrend(history,{at:start+500,stream:'canonical',values:{img:'waveform'}}),history);
  const closed=engine.endRun(history,start+800);
  assert.equal(engine.appendTrend(closed,{at:start+1000,stream:'canonical',values:{hr:70}}),closed);
});

test('resuscitation metrics use simulated counters and separate observed shocks',()=>{
  let run=fresh();
  function model(phase,at,noFlow,lowFlow,compressions,depth=5){
    return engine.setResuscitation(run,{phase,depth,time:{noFlow,lowFlow,compressions}},
      {registeredAt:start+at,simulatedAt:at/1000});
  }
  run=model('arrest',0,0,0,0);
  run=model('cpr',10_000,10,0,0);
  run=model('arrest',30_000,10,20,20);
  run=model('cpr',40_000,20,20,20);
  run=model('rosc',60_000,20,40,40);
  // The physiological clock commits the pending part of the ROSC tick in a later update.
  run=model('rosc',60_500,20,40.5,40.5);
  run=record(run,{registeredAt:start+32_000,category:'resuscitation',type:'shock',data:{
    electrical:{rhythm:'vf',successful:false},mechanical:{spontaneousFlow:0}}});
  run=record(run,{registeredAt:start+33_000,category:'devices',type:'shock',kind:'observed',role:'monitor'});
  run=record(run,{registeredAt:start+34_000,category:'devices',type:'shock',kind:'observed',role:'monitor'});
  const measured=engine.metrics(engine.viewRun(run)).resuscitation;
  assert.deepEqual([measured.source,measured.acceptedShocks,measured.observedShocks],['simulation',1,2]);
  assert.deepEqual([measured.noFlow,measured.lowFlow,measured.compressions,measured.interruptions,
    measured.arrestSeconds,measured.compressionFraction],[20,40.5,40.5,1,60.5,40.5/60.5]);
  assert.equal(measured.episodes[0].timeToRosc,60.5);
  assert.equal(measured.episodes[0].roscAt,start+60_000);
  assert.deepEqual(run.events[0].data,{electrical:{rhythm:'vf',successful:false},mechanical:{spontaneousFlow:0}});
  run=model('arrest',70_000,20,40.5,40.5);
  run=model('rosc',100_000,35,55.5,55.5);
  const second=engine.metrics(run).resuscitation;
  assert.equal(second.episodes.length,2);
  assert.equal(second.episodes[1].timeToRosc,30);
  assert.equal(second.noFlow,35);
  const handedOff=engine.setResuscitation(run,undefined,{registeredAt:start+105_000});
  assert.equal(handedOff.resuscitation.cursor,null);
  assert.equal(engine.metrics(handedOff).resuscitation.noFlow,35);
  assert.equal(engine.metrics(fresh()).resuscitation.noFlow,null);
});

test('intervals between accepted doses use simulated time with a wall fallback',()=>{
  let run=record(fresh(),{simulatedAt:2,registeredAt:start+2000});
  run=record(run,{simulatedAt:3,registeredAt:start+3000,kind:'observed'});
  run=record(run,{simulatedAt:4,registeredAt:start+9000});
  run=record(run,{simulatedAt:null,registeredAt:start+16_000});
  run=record(run,{simulatedAt:null,registeredAt:start+17_000,type:'start'});
  assert.deepEqual(engine.metrics(run).therapyIntervals,[
    {drug:'synthetic',from:'generation-start:1',to:'generation-start:3',seconds:2,basis:'simulation'},
    {drug:'synthetic',from:'generation-start:3',to:'generation-start:4',seconds:7,basis:'wall'}
  ]);
});

test('long synthetic exercises stay within count and encoded byte budgets with stable ids',()=>{
  let run=fresh();
  const Unicode='🙂'.repeat(160);
  for(let i=0;i<650;i++){
    const when=start+i*1000;
    run=record(run,{registeredAt:when,eventKey:String(i),data:{drug:'synthetic',longA:Unicode,longB:Unicode},
      note:{category:'communication',text:Unicode,observedAt:when}});
    run=engine.appendTrend(run,{at:when,simulatedAt:i/2,stream:'canonical',values:{hr:i%300,etco2:42}});
  }
  assert.equal(run.nextSequence,651);
  assert.equal(run.events.at(-1).sequence,650);
  assert.equal(run.trends.at(-1).at,start+649_000);
  assert.equal(run.events.length+run.dropped.events,650);
  assert.equal(run.trends.length+run.trendBuckets.reduce((sum,bucket)=>sum+bucket.count,0)+run.dropped.trends,650);
  assert.equal(run.dropped.events,run.dropped.priorityEvents);
  assert.ok(run.events.length<=engine.limits.maxEvents);
  assert.ok(run.trends.length<=engine.limits.maxTrends);
  assert.ok(run.trendBuckets.length<=engine.limits.maxBuckets);
  assert.ok(run.accounting.eventBytes<=engine.limits.maxEventBytes);
  assert.ok(run.accounting.rawBytes+run.accounting.bucketBytes<=engine.limits.maxTrendBytes);
  assert.ok(run.receipts.length<=engine.limits.maxReceipts);
  assert.ok(Buffer.byteLength(JSON.stringify(run))<=engine.limits.maxBytes);
  assert.equal(engine.hasEventKey(run,'649'),true);
  assert.equal(engine.hasEventKey(run,'0'),false);
});

test('repetitive observations are counted while early important events and their trend context survive',()=>{
  let run=fresh();
  const alarm={category:'alarms',type:'transition',kind:'observed',source:'device',role:'monitor',
    data:{deviceId:'T1',entered:[{code:'spo2',priority:'hi'}],cleared:[]}};
  run=record(run,{eventKey:'dose-early',registeredAt:start+500});
  for(let i=0;i<12;i++)run=record(run,{...alarm,registeredAt:start+1000+i*1000,eventKey:'alarm:'+i});
  const aggregated=run.events.at(-1);
  assert.deepEqual(aggregated.aggregate,{count:12,firstAt:start+1000,firstSequence:2});
  assert.equal(aggregated.registeredAt,start+12000);
  assert.equal(aggregated.sequence,13);
  assert.equal(record(run,{...alarm,registeredAt:start+15000,eventKey:'alarm:11'}),run);
  for(let i=0;i<420;i++){
    run=record(run,{...alarm,registeredAt:start+16_000+i*60_000,eventKey:'next-alarm:'+i});
  }
  assert.ok(run.dropped.events>0);
  assert.equal(run.dropped.priorityEvents,0);
  assert.equal(run.events[0].data.drug,'synthetic');
  assert.equal(run.trends.length,0);
  assert.match(engine.eventsCsv(run),/aggregate_count,aggregate_first_at_utc,aggregate_first_sequence/);
  assert.match(engine.eventsCsv(run),/"retention","coverage","report"/);
  const report=engine.report(run);
  assert.equal(report.retention.losses.events,run.dropped.events);
  assert.equal(report.retention.losses.priorityEvents,0);
});

test('legacy serialized runs preserve known losses without assigning an invented priority',()=>{
  const prior=record(fresh(),{eventKey:'before-2.28'});
  const {accounting,trendBuckets,dropped,...v1}=prior;
  const old=JSON.parse(JSON.stringify({...v1,dropped:{events:11,trends:23}}));
  const view=engine.viewRun(old);
  assert.equal(Object.hasOwn(view,'accounting'),false);
  assert.equal(view.dropped.legacyEvents,11);
  assert.equal(view.dropped.priorityEvents,0);
  const written=record(old,{eventKey:'after-2.28',registeredAt:start+2000});
  assert.equal(written.nextSequence,3);
  assert.deepEqual(written.events[0],prior.events[0]);
  assert.equal(engine.hasEventKey(written,'before-2.28'),true);
  assert.equal(engine.report(written).retention.losses.legacyTrends,23);
});

test('budget pressure coarsens old windows to 15 minutes while preserving extrema and explicit gaps',()=>{
  let run=fresh();
  let total=0;
  for(let second=0;second<=10_800;second+=5){
    const at=start+second*1000;
    const variation=Number((second/1234567).toPrecision(16));
    const clinical={hr:80+variation,sys:121+variation,dia:78+variation,map:92+variation,spo2:99-variation,
      rr:14+variation,etco2:35+variation,temp:37+variation,co:5.25+variation,perfusion:5.25+variation,
      paco2:42+variation,pao2:92+variation,lactate:1.9+variation,ph:7.35+variation};
    run=engine.appendTrend(run,{at,stream:'canonical',values:{...clinical,
      hr:second===40?190:clinical.hr,spo2:second===35?35:clinical.spo2}});
    run=engine.appendTrend(run,{at,stream:'projection',values:{hr:60+variation,sys:130+variation,dia:80+variation,
      map:90+variation,spo2:80-variation,rr:35+variation,etco2:50+variation}});
    total+=2;
    if(second%10===0){
      for(let index=0;index<3;index++){
        run=engine.appendTrend(run,{at,stream:'device',deviceId:'T'+index,values:{
          hr:second===20?null:67+index+variation,sys:110+index+variation,dia:80+variation,map:95+variation,
          spo2:98-variation,rr:12+variation,etco2:30+variation,temp:37.5+variation}});
        total++;
      }
    }
    if(second%25===0)run=record(run,{registeredAt:at,eventKey:'dense-'+second});
  }
  const {trendBuckets,retention}=engine.report(run);
  assert.ok(retention.trendResolutionsMs.includes(900_000));
  assert.ok(trendBuckets.some(bucket=>bucket.resolutionMs===900_000&&bucket.ranges.hr?.[2]===190&&
    bucket.ranges.hr?.[3]===start+40_000));
  assert.ok(trendBuckets.some(bucket=>bucket.resolutionMs===900_000&&bucket.ranges.spo2?.[0]===35&&
    bucket.ranges.spo2?.[1]===start+35_000));
  for(const deviceId of ['T0','T1','T2']){
    assert.ok(run.trends.some(point=>point.deviceId===deviceId&&point.at===start+20_000&&point.values.hr===null)||
      trendBuckets.some(bucket=>bucket.deviceId===deviceId&&bucket.ranges.hr?.[4]>0));
  }
  assert.ok(run.accounting.rawBytes+run.accounting.bucketBytes<=engine.limits.maxTrendBytes);
  assert.equal(retention.rawTrendPoints+retention.compactedTrendPoints+retention.losses.trends,total);
});

test('structured report is simulation-marked and CSV protects quotes, newlines and formulas',()=>{
  const event=record(fresh(),{category:'crm',type:'observation',kind:'note',source:'instructor',
    note:{category:'leadership',observedAt:start+300,text:'=1+2, "note"\nSecond line'},
    data:JSON.parse('{"sampleId":"synthetic-sample","__proto__":{"unsafe":true},"a":{"constructor":"ignored"}}')});
  const exported=engine.report(event);
  assert.equal(exported.version,1);
  assert.equal(exported.simulation,true);
  assert.equal(exported.purpose,'simulation');
  assert.deepEqual(exported.events[0].data,{sampleId:'synthetic-sample',a:{}});
  assert.equal(exported.receipts,undefined);
  const csv=engine.eventsCsv(event);
  assert.match(csv,/^document,version,session,generation,event_id,sequence,registered_at_utc,/);
  assert.match(csv,/"SIMTACT simulation"/);
  assert.ok(csv.includes("\"'=1+2, \"\"note\"\"\nSecond line\""));
});
