import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const origin=new URL(process.env.SIMTACT_TEST_ORIGIN??'http://127.0.0.1:8787');
const local=origin.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(origin.hostname);
assert.ok(local||origin.origin==='https://simtact-dev-229.fabiolanzi.workers.dev');
const modulePath=process.env.SIMTACT_PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath?pathToFileURL(modulePath):'playwright');
const browser=await chromium.launch();
const redact=text=>String(text).replace(/[0-9a-f]{64}/g,'[redacted]');
const errors=[];
const vitalKeys=['hr','spo2','sys','dia','rr','etco2','temp10'];

async function pageAt(width,height,language='it'){
  const phone=width<500;
  const context=await browser.newContext({viewport:{width,height},isMobile:phone,hasTouch:phone,serviceWorkers:'block'});
  const page=await context.newPage();
  await page.addInitScript(lang=>localStorage.setItem('simmon-lang',lang),language);
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//,route=>route.fulfill({body:'',contentType:'text/css'}));
  page.setDefaultTimeout(15000);
  page.on('pageerror',error=>errors.push(redact(error)));
  return page;
}

try{
  const regia=await pageAt(390,844);
  await regia.goto(origin.origin);
  await regia.locator('#btnNew').click();
  await regia.waitForFunction(()=>Sync.wsOk&&Sync.wsState&&document.querySelector('.cc-measure-switch'));
  const source=await regia.evaluate(keys=>({code:Regia.code,values:keys.map(key=>Regia.s[key])}),vitalKeys);
  const monitor=await pageAt(1280,720);
  await monitor.goto(new URL('/#monitor-'+source.code+'-defib',origin).href);
  await monitor.waitForFunction(()=>Sync.wsOk&&Monitor.gotFirst);
  await monitor.locator('#mStartBtn').click();
  const button=channel=>regia.locator('[data-measure-channel='+channel+']');
  const flag=(key,expected)=>monitor.waitForFunction(({key,expected})=>Monitor.s[key]===expected,{key,expected});
  const row=key=>regia.locator('#rg-'+key).locator('xpath=..');
  const preview=(reading,expected)=>regia.waitForFunction(({reading,expected})=>
    document.querySelector('#ccPreview [data-reading='+reading+']').textContent===expected,{reading,expected});
  const toggle=async(channel,key,expected)=>{
    await button(channel).click();
    await flag(key,expected);
  };
  assert.equal(await regia.locator('.cc-measure-switch:visible').count(),7);
  assert.equal(await regia.locator('.cc-rhythms + .cc-ischemia #rIsch').count(),1);
  assert.equal(await regia.locator('#rIsch option').count(),13);
  assert.equal(await regia.locator('#rIsch').inputValue(),'');

  await monitor.locator('#k12').click();
  const ecg=monitor.locator('#m12 canvas');
  await ecg.waitFor();
  const before=await ecg.evaluate(canvas=>canvas.toDataURL());
  await regia.locator('#rIsch').selectOption('inf');
  await flag('isch','inf');
  assert.notEqual(await ecg.evaluate(canvas=>canvas.toDataURL()),before);
  await regia.waitForFunction(()=>Sync.telemetryDevices().some(device=>device.snapshot.config.isch==='inf'));

  await toggle('ecg','leadsOff',true);
  assert.ok(await monitor.locator('#m12').isHidden());
  assert.equal(await monitor.evaluate(()=>Monitor.derived().hr),null);
  assert.equal(await monitor.evaluate(()=>Monitor.derived().rr),null);
  assert.equal(await row('hr').getAttribute('data-measure-active'),'false');
  await preview('hr','—');
  await preview('rr','—');
  await toggle('co2','co2On',true);
  await monitor.waitForFunction(()=>Monitor.derived().rr!==null&&Monitor.derived().etco2!==null);
  await preview('rr',String(source.values[4]));
  await toggle('rr','respOff',true);
  assert.equal(await monitor.evaluate(()=>Monitor.derived().rr),null);
  assert.equal(await monitor.evaluate(()=>Monitor.derived().etco2),source.values[5]);
  await regia.waitForFunction(()=>Sync.telemetryDevices().some(device=>
    device.snapshot.values.rr===null&&device.snapshot.config.capnographyRate>0));
  await toggle('ecg','leadsOff',false);
  await toggle('rr','respOff',false);
  await toggle('co2','co2On',false);

  await toggle('spo2','probeOff',true);
  assert.equal(await monitor.evaluate(()=>Monitor.derived().spo2),null);
  await toggle('spo2','probeOff',false);
  assert.equal(await monitor.evaluate(()=>Monitor.derived().spo2),source.values[1]);
  await toggle('temp','tempOff',true);
  assert.equal(await monitor.evaluate(()=>Monitor.derived().temp),null);
  await preview('temp','—');
  await toggle('temp','tempOff',false);
  assert.notEqual(await monitor.evaluate(()=>Monitor.derived().temp),null);

  await monitor.evaluate(()=>Monitor.finishNibp());
  const pressure=await monitor.evaluate(()=>Monitor.telemetrySnapshot().nibp);
  assert.notEqual(pressure.s,null);
  await toggle('nibp','nibpOff',true);
  assert.equal(await row('sys').getAttribute('data-measure-active'),'false');
  assert.equal(await row('dia').getAttribute('data-measure-active'),'false');
  assert.equal(await monitor.evaluate(()=>Monitor.telemetrySnapshot().nibp.s),null);
  await toggle('art','artOn',true);
  assert.equal(await row('dia').getAttribute('data-measure-active'),'true');
  const invasive=await monitor.evaluate(()=>Monitor.telemetrySnapshot().art);
  assert.deepEqual([invasive.s,invasive.d],source.values.slice(2,4));
  await preview('pa',source.values.slice(2,4).join('/'));
  assert.ok(await monitor.locator('#hNbp').isDisabled());
  await toggle('nibp','nibpOff',false);
  assert.deepEqual(await monitor.evaluate(()=>Monitor.telemetrySnapshot().nibp),pressure);
  await toggle('art','artOn',false);
  const stored=await regia.evaluate(keys=>keys.map(key=>Regia.s[key]),vitalKeys);
  assert.deepEqual(stored,source.values);

  await regia.evaluate(()=>{
    const select=document.getElementById('ccPreviewDevice');
    select.value='';
    select.dispatchEvent(new Event('change'));
  });
  await preview('pa',source.values.slice(2,4).join('/'));
  await toggle('temp','tempOff',true);
  await preview('temp','—');
  await monitor.reload();
  await monitor.waitForFunction(()=>Sync.wsOk&&Monitor.gotFirst);
  await flag('tempOff',true);
  await flag('isch','inf');
  await toggle('temp','tempOff',false);
  await regia.evaluate(()=>Sync.command('hemo-start',{cardiopulmonary:true,metabolism:true}));
  await regia.waitForFunction(()=>Regia.s.hemo?.autonomic);
  assert.ok(await regia.locator('.cc-vital-editor').isHidden());
  assert.equal(await regia.locator('.cc-calculated-values .cc-measure-switch:visible').count(),7);
  const run=await regia.evaluate(()=>Regia.s.hemoRun);
  await toggle('temp','tempOff',true);
  assert.equal(await regia.evaluate(()=>Regia.s.hemoRun),run);
  assert.ok(await regia.locator('#rIsch').isEnabled());
  assert.equal(await regia.locator('.cc-calculated-values + .cc-ischemia #rIsch').count(),1);
  assert.ok(await regia.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  assert.deepEqual(errors,[]);
  console.log('Measurement toggles, pressure pairing, live preview telemetry, ECG/ischemia, reconnect and automatic control passed in Chromium.');
}catch(error){
  throw new Error(redact(error.stack??error));
}finally{
  await browser.close();
}
