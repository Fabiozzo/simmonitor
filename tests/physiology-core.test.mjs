import test from 'node:test';
import assert from 'node:assert/strict';
import '../public/physiology-core.js';
const {hemodynamics:h, pressureHeadroom:p, mandatoryInspiratoryTime:t}=globalThis.SimtactPhysiology;
test('baseline finite, physiological teaching range',()=>{
 const x=h(); assert.ok(x.co>4&&x.co<7); assert.ok(x.map>70&&x.map<110); assert.ok(x.sys>x.dia);
});
test('haemodynamic causal directions',()=>{
 const x=h(); assert.ok(h({volume:50}).co<x.co); assert.ok(h({contractility:40}).co<x.co);
 assert.ok(h({svr:50}).map<x.map); assert.ok(h({obstruction:50}).co<x.co);
 assert.ok(h({hr:180}).sv<x.sv);
});
test('bounded and finite for extreme input',()=>{
 for(const value of [-1e8,0,1e8,NaN,Infinity]){
 const x=h({volume:value,contractility:value,svr:value,hr:value,obstruction:value,compliance:value});
 assert.ok(Object.values(x).every(Number.isFinite));assert.ok(x.sys>=x.dia&&x.dia>=0);
 }
});
test('pressure ceiling never invents headroom',()=>{
 assert.equal(p(20,20),0); assert.equal(p(15,20),0);assert.equal(p(25,10),15);
});
test('APRV and DuoPAP retain configured high time rather than I:E',()=>{
 for(const mode of ['APRV','DuoPAP'])assert.equal(t({mode,frequency:12,totalFrequency:12,spontaneousFrequency:0,ie:2,highTime:3}),3);
 assert.equal(t({mode:'PCV+',frequency:12,totalFrequency:12,spontaneousFrequency:0,ie:2,highTime:3}),5/3);
});
