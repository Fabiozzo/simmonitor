import assert from 'node:assert/strict';
import {test} from 'node:test';
import '../public/diagnostic-reports.js';
import '../public/debriefing-data.js';

const review=globalThis.SimtactDebriefingData;
const startedAt=1796349600000;
const gasId='2278c990-56fa-4c31-a62d-b72351cc8617';
const newerId='2278c990-56fa-4c31-a62d-b72351cc8618';
const diagnostics=(type,seconds,data)=>({
  category:'diagnostics',type,registeredAt:startedAt+seconds*1000,data
});
const sampleFields=(sampled,issued)=>({
  sampledAt:sampled,availableAt:issued,sampledDate:startedAt+sampled*1000,
  issuedDate:startedAt+issued*1000,fio2:0.21
});

test('the comparison retains the published EGA snapshot and orders successive samples by collection',()=>{
  const ready=diagnostics('ready',18,{
    sampleId:gasId,...sampleFields(6,18), results:{ph:7.31,paco2:56,hb:12,lactate:2},
    baseline:{na:138,k:4,cl:106,ica:1.21,glucose:5}
  });
  const corrected=diagnostics('supplement',21,{sampleId:gasId,manual:{na:132}});
  const report=Object.freeze({
    id:gasId,sampleType:'arterial',...sampleFields(6,18),
    results:ready.data.results,baseline:ready.data.baseline,manual:{na:133},template:'poct',units:'si'
  });
  const second=diagnostics('ready',23,{
    sampleId:newerId,...sampleFields(22,23),results:{ph:7.32,paco2:54,hct:37.5,anionGap:12},
    baseline:{na:139,ica:1.18}
  });
  const events=[ready,corrected,second,diagnostics('publish',24,{sampleId:gasId,audience:'tutti',report}),
    diagnostics('supplement',25,{sampleId:gasId,manual:{na:148}}),diagnostics('hide',26,{})];
  const before=JSON.stringify(events);
  const dataset=review.collectDiagnostics(events);
  assert.deepEqual(dataset.bloodGases.map(item=>item.sampleId),[gasId,newerId]);
  assert.equal(dataset.bloodGases[0].report,report);
  assert.equal(dataset.bloodGases[0].published,true);
  assert.equal(dataset.bloodGases[0].audience,'tutti');
  assert.equal(dataset.bloodGases[0].publishedAt,startedAt+24_000);
  assert.equal(dataset.bloodGases[1].published,false);
  const [first,later]=review.bloodGasRows(dataset.bloodGases,'si').map(
    sample=>Object.fromEntries(sample.analyses.map(analysis=>[analysis.key,analysis]))
  );
  assert.equal(first.paco2.unit,'kPa');
  assert.equal(first.paco2.source,'generated');
  assert.ok(Math.abs(first.paco2.value-7.466)<0.001);
  assert.equal(first.hb.value,120);
  assert.equal(first.na.value,133);
  assert.equal(first.na.source,'manual');
  assert.equal(first.k.source,'baseline');
  assert.equal(first.hct,undefined);
  assert.equal(first.anionGap,undefined);
  assert.equal(later.hct.value,0.375);
  assert.equal(later.hct.source,'estimated');
  assert.equal(later.anionGap.source,'derived');
  assert.equal(later.ica.value,1.18);
  assert.equal(later.k,undefined);
  assert.equal(JSON.stringify(events),before);
});

test('available legacy values stay available without recreating pending results or historical findings',()=>{
  const dataset=review.collectDiagnostics([
    diagnostics('sample',3,{sampleId:gasId}),
    diagnostics('ready',6,{sampleId:gasId,results:{bicarbonate:25,ph:7.44}}),
    diagnostics('sample',10,{sampleId:newerId}),
    diagnostics('show',11,{mediaId:'finding',audience:'schermo',authored:true}),
    diagnostics('hide',12,{}),
    diagnostics('show',13,{mediaId:'finding',audience:'tutti'}),
    diagnostics('hide',14,{mediaId:'private-finding'})
  ]);
  assert.equal(dataset.bloodGases[0].collectedAt,startedAt+3000);
  assert.equal(dataset.bloodGases[0].report,undefined);
  const [legacy]=review.bloodGasRows(dataset.bloodGases,'conventional');
  assert.equal(legacy.analyses.find(item=>item.key==='hco3').value,25);
  assert.equal(legacy.analyses.find(item=>item.key==='ph').source,'recorded');
  assert.equal(review.bloodGasRows(dataset.bloodGases,'conventional').length,1);
  assert.deepEqual(dataset.findings.map(item=>[item.mediaId,item.audience,item.registeredAt]),
    [['finding','tutti',startedAt+13_000]]);
});

test('context uses retained samples from each series and preserves gaps and a distinct same-time point',()=>{
  const at=startedAt+60_000;
  const point=(stream,delta,values,deviceId)=>({stream,at:at+delta,values,...(deviceId&&{deviceId})});
  const old=point('canonical',-5000,{hr:81});
  const concurrent=point('canonical',0,{hr:90});
  const newer=point('canonical',5000,{hr:103});
  const boundary=point('projection',600,{hr:null});
  const notSelected=point('device',-250,{hr:123},'monitor-b');
  const latestDeviceBefore=point('device',-950,{hr:null},'monitor-a');
  const deviceAfter=point('device',30_000,{hr:109},'monitor-a');
  const run={
    trends:[old,concurrent,newer,boundary,notSelected,latestDeviceBefore,deviceAfter],
    trendBuckets:[{stream:'device',deviceId:'monitor-a',at:at-60_000,firstAt:at-19_000,lastAt:at-15_000,resolutionMs:60_000,
      ranges:{hr:[75,at-19_000,82,at-15_000,0]}}]
  };
  const [simulated,projection,device]=review.sampleContext(run,at,'monitor-a');
  assert.equal(simulated.before,old);
  assert.equal(simulated.simultaneous,concurrent);
  assert.equal(simulated.after,newer);
  assert.equal(projection.before,null);
  assert.equal(projection.after,boundary);
  assert.equal(projection.after.values.hr,null);
  assert.equal(device.before,latestDeviceBefore);
  assert.equal(device.after,null);
  assert.equal(device.archived,true);
  assert.equal(review.sampleContext(run,at).length,2);
  assert.deepEqual(review.sampleContext(run,null,'monitor-a'),[]);
});

test('the review separates accepted, observed and device events and exposes actual dose, route and time',()=>{
  const event=(category,kind,type,seconds,data={})=>({category,kind,type,data,registeredAt:startedAt+seconds*1000});
  const linked={confirmed:true,observedAt:startedAt+10_000,role:'observer',event:{category:'medication',text:'Dose observed'}};
  const acceptance={...event('therapy','accepted','dose',9,{drug:'synthetic',dose:2,unit:'mg',route:'iv'}),observation:linked};
  const input=[
    event('devices','observed','connected',1),
    event('logbook','observed','observation',20,{observedAt:startedAt+4_000,event:{category:'infusion',medication:'Synthetic A',dose:10,unit:'mL',route:'io'}}),
    acceptance,
    event('logbook','observed','correction',22,{observedAt:startedAt+12_000,event:{category:'medication'}}),
    event('logbook','observed','observation',30,{observedAt:startedAt+6500,event:{category:'vascular',route:'io',text:'Access observed'}}),
    {...event('devices','observed','shock',35),source:'device'},
    event('respiration','physiology','source',40),
    event('resuscitation','accepted','manual',41)
  ];
  const rows=review.interventions(input);
  assert.deepEqual(rows.map(row=>[row.section,row.source,row.at-startedAt]),
    [['therapies','observed',4000],['procedures','observed',6500],['therapies','applied',9000],['procedures','deviceEvent',35000]]);
  assert.deepEqual(rows.map(row=>[row.drug,row.dose,row.unit,row.route]),
    [['Synthetic A',10,'mL','io'],[undefined,undefined,undefined,'io'],['synthetic',2,'mg','iv'],[undefined,undefined,undefined,undefined]]);
  assert.equal(rows[2].linked,linked);
  assert.equal(rows[1].note,'Access observed');
  assert.equal(rows[2].event,acceptance);
});
