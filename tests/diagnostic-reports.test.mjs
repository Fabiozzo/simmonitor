import assert from 'node:assert/strict';
import {test} from 'node:test';
import '../public/diagnostic-reports.js';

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
