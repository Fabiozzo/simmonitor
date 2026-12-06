import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const origin=new URL(process.env.SIMTACT_TEST_ORIGIN??'http://127.0.0.1:8787');
const local=origin.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(origin.hostname);
assert.ok(local||origin.origin==='https://simtact-dev-229.fabiolanzi.workers.dev');
const entry=process.env.SIMTACT_PLAYWRIGHT_MODULE;
const {chromium}=await import(entry?pathToFileURL(entry):'playwright');
const executablePath=process.env.SIMTACT_BROWSER_BINARY;
const browser=await chromium.launch(executablePath?{executablePath}:{});
const actions=['therapy','vent','rcp','exams','observe'];
const categories=['ega','lab','ecg','rx','eco','other','history'];
const errors=[];
const redacted=text=>String(text).replace(/[0-9a-f]{64}/gi,'[redacted]');

async function newPage(width,height){
  const phone=width<500;
  const page=await browser.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone,serviceWorkers:'block'});
  await page.addInitScript(()=>localStorage.setItem('simmon-lang','it'));
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//,route=>route.fulfill({body:'',contentType:'text/css'}));
  page.on('pageerror',error=>errors.push(redacted(error)));
  page.setDefaultTimeout(16000);
  return page;
}

async function open(page,key){
  const opener=page.locator('.cc-operations [data-cc-action="'+key+'"]');
  await opener.click();
  await page.locator('#ccActionPanel').waitFor();
  assert.equal(await opener.getAttribute('aria-expanded'),'true');
}

async function close(page,key){
  await page.locator('#ccActionPanel .cc-action-header button').click();
  await page.locator('#ccActionPanel').waitFor({state:'hidden'});
  assert.ok(await page.locator('.cc-operations [data-cc-action="'+key+'"]').evaluate(button=>document.activeElement===button));
}

async function layout(page,phone){
  assert.deepEqual(await page.locator('.cc-operations button').evaluateAll(items=>items.map(item=>item.dataset.ccAction)),actions);
  for(const key of actions){
    await open(page,key);
    if(!phone){
      const {top,bottom,position,vitalsVisible,monitorVisible}=await page.evaluate(()=>{
        const panel=document.getElementById('ccActionPanel');
        return {top:panel.getBoundingClientRect().top,bottom:document.querySelector('.cc-operations').getBoundingClientRect().bottom,
          position:getComputedStyle(panel).position,vitalsVisible:!!document.getElementById('rg-hr-number').getClientRects().length,
          monitorVisible:!!document.getElementById('ccPreviewContent').getClientRects().length};
      });
      assert.ok(top>=bottom&&top-bottom<=32&&position!=='fixed'&&vitalsVisible&&monitorVisible,
        'desktop contextual panel sits directly beneath the actions without obscuring the controls');
    }
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await close(page,key);
  }
}

const vitalSnapshot=page=>page.evaluate(()=>Object.fromEntries(['hr','sys','dia','rr','spo2','etco2','temp10','rhythm','hemoRun']
  .map(key=>[key,Regia.s[key]])));

try {
  const owner=await newPage(1280,720);
  await owner.goto(origin.href);
  await owner.locator('#btnNew').click();
  await owner.waitForFunction(()=>Sync.wsOk&&Sync.wsState&&APP_VERSION==='2.33-dev');
  const {code,key}=await owner.evaluate(()=>({code:Regia.code,key:demoKey(Regia.code)}));
  const phone=await newPage(390,844);
  await phone.goto(new URL('/#regia-'+code+'-'+key,origin).href);
  await phone.waitForFunction(()=>Sync.wsOk&&Sync.wsState);
  await layout(owner,false);
  await layout(phone,true);

  const monitor=await newPage(1280,720),screen=await newPage(1280,720);
  await monitor.goto(new URL('/#monitor-'+code,origin).href);
  await screen.goto(new URL('/#schermo-'+code,origin).href);
  await monitor.waitForFunction(()=>Sync.wsOk&&Sync.wsState);
  await screen.waitForFunction(()=>Sync.wsOk);

  const saved=await vitalSnapshot(owner);
  await owner.locator('[data-measure-channel=spo2]:visible').click();
  await monitor.waitForFunction(()=>Monitor.s.probeOff);
  await owner.waitForFunction(()=>document.querySelector('#rg-spo2').closest('.param').dataset.measureActive==='false');
  assert.deepEqual(await vitalSnapshot(owner),saved);
  await owner.locator('[data-measure-channel=spo2]:visible').click();
  await monitor.waitForFunction(()=>!Monitor.s.probeOff);

  await open(owner,'exams');
  const exam=owner.locator('#rmExams');
  assert.deepEqual(await exam.locator('[data-exam]').evaluateAll(items=>items.map(item=>item.dataset.exam)),categories);
  const collect=exam.locator('#rmDrawEga');
  assert.equal(await owner.evaluate(()=>Regia.s.egaSamples?.length??0),0,'opening Exams does not collect a sample');
  await collect.click();
  await owner.waitForFunction(()=>Regia.s.egaSamples?.[0]?.issuedDate!==null&&Regia.s.egaSamples?.[0]?.source==='synthetic');
  const sample=await owner.evaluate(()=>Regia.s.egaSamples[0]);
  assert.equal(sample.issuedDate,sample.sampledDate);
  assert.equal(sample.availableAt,sample.sampledAt);
  assert.equal(sample.results.hct,3*sample.results.hb);
  assert.equal(sample.results.anionGap,sample.baseline.na-(sample.baseline.cl+sample.results.hco3));
  assert.deepEqual(await vitalSnapshot(owner),saved);
  assert.ok(!await monitor.evaluate(()=>Monitor.s.show?.report));
  await exam.locator('.dr-report').first().waitFor();
  assert.match(await exam.locator('.dr-report').first().innerText(),/Risultato sintetico didattico/);
  await exam.locator('.dr-options').filter({has:owner.locator('#rmEgaTemplate')}).locator('summary').click();
  await exam.locator('#rmEgaTemplate').selectOption('poct');
  await exam.locator('#rmEgaUnits').selectOption('si');
  await exam.locator('#rmEgaTarget').selectOption('monitor');
  await exam.locator('#rmPublishEga').click();
  await monitor.locator('#mvBody .dr-report--poct').waitFor();
  assert.ok(!await screen.locator('#mvBody .dr-report').count());
  assert.equal(await monitor.evaluate(()=>Monitor.s.show.report.source),'synthetic');

  await close(owner,'exams');
  await owner.locator('#rIsch').selectOption('inf');
  await monitor.waitForFunction(()=>Monitor.s.isch==='inf');
  await open(owner,'exams');
  await exam.locator('[data-exam=ecg]').click();
  await exam.locator('#rmDrawEcg').click();
  const ecg=exam.locator('.dr-ecg-report[data-ischemia=inf]');
  await ecg.waitFor();
  const tracing=await ecg.locator('canvas').evaluate(canvas=>canvas.toDataURL());
  assert.equal(await screen.locator('#mvBody .dr-ecg-report').count(),0);
  await exam.locator('#rmExamPreview select').selectOption('schermo');
  await exam.locator('#rmExamPreview button').filter({hasText:'Mostra ai partecipanti'}).click();
  const displayed=screen.locator('#mvBody .dr-ecg-report[data-ischemia=inf] canvas');
  await displayed.waitFor();
  assert.equal(await displayed.evaluate(canvas=>canvas.toDataURL())===tracing,true,'published ECG reuses the acquired tracing');
  assert.ok(!await monitor.evaluate(()=>Monitor.s.show?.ecg));
  await exam.locator('[data-exam=history]').click();
  await exam.locator('.dr-exam-history button').filter({hasText:'ECG a 12 derivazioni'}).first().click();
  await exam.locator('#rmExamHistory .dr-ecg-report[data-ischemia=inf]').waitFor();
  await owner.locator('#rIsch').selectOption('post');
  await exam.locator('[data-exam=ecg]').click();
  await exam.locator('#rmDrawEcg').click();
  await exam.locator('#rmExamPreview .dr-ecg-report[data-ischemia=post]').waitFor();
  await owner.reload();
  await owner.waitForFunction(()=>Sync.wsOk&&Sync.wsState);
  await open(owner,'exams');
  await exam.locator('[data-exam=history]').click();
  await exam.locator('.dr-exam-history button').filter({hasText:'ECG a 12 derivazioni'}).filter({hasText:'Acquisito'}).click();
  await exam.locator('#rmExamHistory .dr-ecg-report[data-ischemia=post]').waitFor();
  assert.equal(await screen.locator('#mvBody .dr-ecg-report[data-ischemia=post]').count(),0);
  assert.deepEqual(errors,[]);
  console.log('Regia and Exams: all five panels, two devices, SpO₂ isolation, immediate synthetic EGA, POCT SI publication, ischemia, ECG preview and scoped publication, history.');
}catch(error){
  console.error(redacted(error.stack??error));process.exitCode=1;
}finally{
  await browser.close();
}
