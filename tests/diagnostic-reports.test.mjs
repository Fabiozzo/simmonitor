import assert from 'node:assert/strict';
import {test} from 'node:test';
import '../public/diagnostic-reports.js';
import {deviceState,liveEdit} from '../src/session-access.js';

const reports=globalThis.SimtactDiagnosticReports;
const id='2278c990-56fa-4c31-a62d-b72351cc8617';
const sampledDate=1796349600000;
const sample=Object.freeze({
  id,sampleType:'arterial',sampledAt:24,availableAt:39,sampledDate,issuedDate:sampledDate+15220,fio2:0.21,
  snapshot:Object.freeze({oxygenDebt:12}),
  results:Object.freeze({ph:7.31,paco2:56,pao2:80,hco3:27,baseExcess:-1,sao2:96,lactate:2.5,hb:11.8}),
  manual:Object.freeze({na:139,k:5.8})
});
const share=(report=sample)=>({id,to:'tutti',n:sample.issuedDate,report});
const keyed=rows=>Object.fromEntries(rows.map(row=>[row.key,row]));

test('public reports retain authored, synthetic and derived provenance per analyte',()=>{
  const {report}=reports.cleanPublication(share({...sample,source:'programmed',
    baseline:{na:138,k:4},sources:{paco2:'programmed',pao2:'synthetic',ph:'derived',k:'programmed',unknown:'programmed'}}));
  assert.equal(report.source,'programmed');
  assert.deepEqual(report.sources,{ph:'derived',paco2:'programmed',pao2:'synthetic',k:'programmed'});
  const rows=keyed(reports.modelRows(report));
  assert.equal(rows.paco2.source,'programmed');
  assert.equal(rows.pao2.source,'synthetic');
  assert.equal(rows.ph.source,'derived');
  assert.equal(rows.k.source,'manual');
});

test('published ECG contains only the acquired waveform inputs and reaches only its recipient',()=>{
  const ecg={rhythm:'sinus',hr:82,isch:'inf',pacerSpikes:false,sampledDate};
  const expected={id,to:'schermo',n:sampledDate+1000,ecg};
  const {show}=liveEdit({show:{...expected,notes:'private',ecg:{...ecg,notes:'private'}}});
  assert.deepEqual(show,expected);
  assert.equal(deviceState({show},'monitor').show,null);
  assert.deepEqual(deviceState({show},'screen').show,expected);
  assert.equal(liveEdit({show:{...expected,to:'regia'}}).show,undefined);
  assert.equal(liveEdit({show:{...expected,ecg:{...ecg,isch:'unknown'}}}).show,undefined);
  assert.equal(liveEdit({show:{...expected,report:sample}}).show,undefined);
});

test('templates, units and recipients do not change the stored sample',()=>{
  const canonical=reports.cleanPublication(share());
  assert.equal(canonical.report.template,'simtact');
  assert.equal(canonical.report.units,'conventional');
  assert.equal(canonical.report.snapshot,undefined);
  assert.deepEqual(canonical.report.results,sample.results);
  assert.deepEqual(canonical.report.manual,sample.manual);
  assert.notEqual(canonical.report.results,sample.results);

  const alternative=reports.cleanPublication(share({...sample,template:'poct',units:'si'}));
  assert.equal(alternative.report.template,'poct');
  assert.equal(alternative.report.units,'si');
  assert.deepEqual(alternative.report.results,sample.results);
  alternative.report.results.paco2=0;
  assert.equal(sample.results.paco2,56);
});

test('conversion changes canonical values and references together and keeps flags',()=>{
  const conventional=keyed(reports.modelRows(sample,'conventional'));
  const si=keyed(reports.modelRows(sample,'si'));
  assert.equal(conventional.paco2.value,56);
  assert.equal(conventional.paco2.unit,'mmHg');
  assert.equal(si.paco2.unit,'kPa');
  assert.ok(Math.abs(si.paco2.value-7.466)<0.001);
  assert.ok(Math.abs(si.paco2.high-5.9995)<0.001);
  assert.equal(conventional.hb.value,11.8);
  assert.deepEqual([si.hb.value,si.hb.low,si.hb.high,si.hb.unit],[118,120,170,'g/L']);
  assert.equal(si.paco2.flag,'high');
  assert.equal(si.pao2.flag,'');
  assert.equal(si.hb.flag,'low');
  assert.equal(si.ph.flag,'low');
  assert.equal(si.na.source,'manual');
  assert.equal(si.k.flag,'high');
  assert.equal(si.paco2.source,'generated');
  assert.equal(si.glucose,undefined);
  assert.equal(si.sao2.value,96);
});

test('awaiting and malformed reports cannot be displayed as publications',()=>{
  assert.equal(reports.cleanPublication(share({...sample,issuedDate:null})),null);
  assert.equal(reports.cleanPublication(share({...sample,sampleType:'venous'})),null);
  assert.equal(reports.cleanPublication(share({...sample,availableAt:0})),null);
  assert.equal(reports.cleanPublication({...share(),id:'unrelated'}),null);
  assert.equal(reports.cleanPublication({...share(),to:'regia'}),null);
  const clean=reports.cleanPublication(share({...sample,template:'unknown',results:{ph:7.2,glucose:5,paco2:NaN},
    manual:{na:137,ph:9}}));
  assert.equal(clean.report.template,'simtact');
  assert.deepEqual(clean.report.results,{ph:7.2});
  assert.deepEqual(clean.report.manual,{na:137});
});

test('history uses simulated collection time and preserves pending metadata',()=>{
  const pending={id:'2278c990-56fa-4c31-a62d-b72351cc8618',sampleType:'arterial',sampledAt:11,
    availableAt:26,sampledDate:sampledDate+2000,issuedDate:null,fio2:0.64};
  const records=reports.orderSamples([sample,pending,null]);
  assert.deepEqual(records.map(record=>record.id),[pending.id,sample.id]);
  assert.equal(records[0].issuedDate,null);
  assert.deepEqual(records[0].results,{});
  assert.equal(records[0].fio2,0.64);
  assert.equal(records[0].availableAt,26);
  assert.equal(records[1].snapshot,undefined);
});

test('diagnostic reports preserve recognized sample quality without changing results',()=>{
  const [collected]=reports.orderSamples([{...sample,samplingQuality:'stagnant'}]);
  assert.equal(collected.samplingQuality,'stagnant');
  for(const samplingQuality of ['stagnant','low-flow','perfused']){
    const {report}=reports.cleanPublication(share({...sample,samplingQuality}));
    assert.equal(report.samplingQuality,samplingQuality);
    assert.deepEqual(report.results,sample.results);
  }
  assert.equal(reports.cleanPublication(share({...sample,samplingQuality:'unknown'})).report.samplingQuality,undefined);
  assert.equal(reports.cleanPublication(share()).report.samplingQuality,undefined);
});

test('both templates preserve saved EGA chemistry and distinct analyte sources',()=>{
  const baseline=Object.freeze({na:140,k:4,cl:104,ica:1.2,glucose:5});
  const complete={...sample,baseline,manual:{na:137,k:5.8},results:{...sample.results,anionGap:6,hct:35.4}};
  for(const [template,units] of [['simtact','conventional'],['poct','si']]){
    const {report}=reports.cleanPublication(share({...complete,template,units}));
    assert.equal(report.template,template);
    assert.deepEqual(report.baseline,baseline);
    assert.notEqual(report.baseline,baseline);
    const rows=keyed(reports.modelRows(report,report.units));
    assert.deepEqual([rows.na.value,rows.na.source],[137,'manual']);
    assert.deepEqual([rows.k.value,rows.k.source],[5.8,'manual']);
    assert.deepEqual([rows.cl.value,rows.cl.unit,rows.cl.source],[104,'mmol/L','baseline']);
    assert.deepEqual([rows.ica.value,rows.ica.unit,rows.ica.source],[1.2,'mmol/L','baseline']);
    assert.deepEqual([rows.glucose.value,rows.glucose.unit,rows.glucose.source],[5,'mmol/L','baseline']);
    assert.deepEqual([rows.anionGap.value,rows.anionGap.source],[6,'derived']);
    assert.equal(rows.hct.source,'derived');
    assert.equal(rows.hct.unit,units==='si'?'L/L':'%');
    assert.ok(Math.abs(rows.hct.value-(units==='si'?0.354:35.4))<1e-12);
    assert.equal(rows.hb.source,'generated');
  }
});

test('historical reports keep missing analytes absent and discard invalid chemistry fields',()=>{
  const legacy=reports.cleanPublication(share()).report;
  assert.equal(legacy.baseline,undefined);
  const legacyRows=keyed(reports.modelRows(legacy));
  for(const key of ['cl','ica','glucose','anionGap','hct'])assert.equal(legacyRows[key],undefined);
  const {report}=reports.cleanPublication(share({...sample,baseline:{na:140,glucose:0,cl:NaN,ph:8},
    manual:{cl:102,ica:1.05,hct:55,anionGap:99},results:{...sample.results,na:149}}));
  assert.deepEqual(report.baseline,{na:140,glucose:0});
  assert.deepEqual(report.manual,{cl:102,ica:1.05});
  const rows=keyed(reports.modelRows(report));
  assert.deepEqual([rows.na.value,rows.na.source],[140,'baseline']);
  assert.deepEqual([rows.glucose.value,rows.glucose.source],[0,'baseline']);
  assert.equal(rows.anionGap,undefined);
  assert.equal(rows.hct,undefined);
});

test('pressure selector leaves Hb, Hct, flags and stored results unchanged',()=>{
  assert.equal(reports.pressureUnit(),'kPa');
  for(const base of ['si','conventional']){
    const mm=reports.pressureSystem(base,false),kpa=reports.pressureSystem(base,true);
    const data={...sample,results:{...sample.results,hct:35.4}};
    const a=keyed(reports.modelRows(data,mm)),b=keyed(reports.modelRows(data,kpa));
    for(const key of ['pao2','paco2']){
      assert.equal(b[key].unit,'kPa');
      assert.equal(a[key].unit,'mmHg');
      assert.equal(b[key].flag,a[key].flag);
      assert.ok(Math.abs(b[key].value-a[key].value*0.133322368)<1e-8);
    }
    for(const key of ['ph','hct','hb'])assert.deepEqual(a[key],b[key]);
    for(const units of [mm,kpa])assert.equal(reports.cleanPublication(share({...data,units})).report.units,units);
    assert.equal(data.results.paco2,56);
  }
});
