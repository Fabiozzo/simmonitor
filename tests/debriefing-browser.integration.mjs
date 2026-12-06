import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const origin=new URL(process.env.SIMTACT_TEST_ORIGIN??'http://127.0.0.1:8787');
const loopback=origin.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(origin.hostname);
assert.ok(loopback||origin.origin==='https://simtact-dev-229.fabiolanzi.workers.dev');
const playwright=process.env.SIMTACT_PLAYWRIGHT_MODULE;
const {chromium}=await import(playwright?pathToFileURL(playwright):'playwright');
const binary=process.env.SIMTACT_BROWSER_BINARY;
const browser=await chromium.launch(binary?{executablePath:binary}:{});
const errors=[];
const redact=value=>String(value).replace(/[0-9a-f]{64}/gi,'[redacted]');

async function newPage(width,height,language='it'){
  const phone=width<500;
  const context=await browser.newContext({viewport:{width,height},hasTouch:phone,isMobile:phone,serviceWorkers:'block'});
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(redact(error)));
  page.setDefaultTimeout(15000);
  await page.addInitScript(lang=>localStorage.setItem('simmon-lang',lang),language);
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//,route=>route.fulfill({body:'',contentType:'text/css'}));
  return page;
}

function history(page,type,fields={}){
  return page.evaluate(({type,fields})=>new Promise((resolve,reject)=>{
    const id=crypto.randomUUID(),socket=Sync.ws;
    const timer=setTimeout(()=>{socket.removeEventListener('message',receive);reject(new Error('History timeout: '+type));},8000);
    function receive({data}){
      const frame=JSON.parse(data);
      if(!frame.t.startsWith('history-')||frame.data?.id!==id)return;
      clearTimeout(timer);
      socket.removeEventListener('message',receive);
      if(frame.t==='history-rejected')reject(new Error(frame.data.reason));
      else resolve(frame.data);
    }
    socket.addEventListener('message',receive);
    if(!Sync.command('history',{type,id,...fields})){
      clearTimeout(timer);socket.removeEventListener('message',receive);reject(new Error('Disconnected'));
    }
  }),{type,fields});
}

async function debrief(page){
  await page.locator('.cc-config > summary').click();
  await page.locator('#rTabDebrief').click();
  await page.locator('.cc-config > summary').click();
  await page.locator('#debTimeline .deb-event').first().waitFor();
}

try {
  const owner=await newPage(390,844);
  await owner.goto(origin.href);
  await owner.locator('#btnNew').click();
  await owner.waitForFunction(()=>Sync.wsOk&&Sync.wsState&&APP_VERSION==='2.31-dev');
  const code=await owner.evaluate(()=>Regia.code);
  const {active:generation}=await history(owner,'list');
  assert.ok(generation);
  await history(owner,'note',{generation,category:'safety',tone:'positive',text:'Conferma vocale sintetica'});
  await history(owner,'log-add',{generation,event:{category:'crm',action:'note',crmCategory:'leadership',tone:'discussion',text:'Distribuzione ruoli da discutere'}});

  const monitor=await newPage(1280,720);
  await monitor.goto(new URL('/#monitor-'+code,origin).href);
  await monitor.waitForFunction(()=>Sync.wsOk);
  await monitor.evaluate(()=>Sync.command('evt',{k:'shock',id:crypto.randomUUID(),j:200,sync:false}));
  await owner.locator('#rSheetCancel').click();
  const {events}=await history(owner,'log-add',{generation,event:{category:'defibrillation',action:'shock',text:'Osservazione da verificare'}});
  const observation=events.find(event=>event.source==='logbook'&&event.event.category==='defibrillation');
  assert.equal(observation.candidates.length,1);
  await debrief(owner);
  assert.ok(await owner.locator('#debCprMetrics').isHidden(),'an isolated defibrillation does not imply CPR');
  assert.ok(!await owner.locator('#debTrends').evaluate(element=>element.open));
  const rows=owner.locator('#debTimeline .deb-event');
  assert.equal(await rows.filter({hasText:'Possibile duplicato'}).count(),2);
  const feedback=owner.locator('.deb-feedback');
  await feedback.getByText('Conferma vocale sintetica',{exact:true}).waitFor();
  assert.ok(await feedback.getByText('Punti positivi',{exact:true}).isVisible());
  assert.ok(await feedback.getByText('Aspetti da discutere',{exact:true}).isVisible());
  await rows.filter({hasText:'Defibrillazione · Scarica'}).click();
  assert.ok(await owner.locator('#debDetails').getByText('Momento osservato',{exact:true}).isVisible());
  assert.ok(await owner.locator('#debDetails').getByText('Registrato',{exact:true}).isVisible());

  await history(owner,'log-link',{generation,target:observation.id,expected:observation.revision,related:observation.candidates[0]});
  await rows.filter({hasText:'Osservazione collegata'}).waitFor();
  assert.equal(await rows.filter({hasText:'Possibile duplicato'}).count(),0);
  await owner.locator('#debFinish').click();
  await owner.locator('#debFinish').waitFor({state:'hidden'});

  await owner.locator('.deb-conclusion summary').click();
  await owner.locator('#debConclusion').fill('Confrontare le strategie di comunicazione.');
  await owner.locator('#debConclusionSave').click();
  await owner.locator('.deb-learning').getByText('Confrontare le strategie di comunicazione.').waitFor();
  await owner.locator('#debObjectives').fill('Esplicitare i ruoli.\nConfermare le richieste.');
  await owner.locator('#debObjectivesSave').click();
  const objectives=await history(owner,'get',{generation});
  assert.equal(objectives.run.objectives.text,'Esplicitare i ruoli.\nConfermare le richieste.');
  await owner.locator('.deb-learning').getByText('Esplicitare i ruoli.',{exact:false}).waitFor();
  assert.ok(await owner.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));

  await owner.locator('#debPresent').click();
  const presentation=owner.locator('.deb-presentation-dialog');
  await presentation.getByText('Esplicitare i ruoli.',{exact:false}).waitFor();
  assert.equal(await presentation.locator('textarea,input,select').count(),0);
  assert.ok(await presentation.locator('h1').isVisible());
  await owner.keyboard.press('Escape');
  await presentation.waitFor({state:'hidden'});

  await owner.evaluate(()=>{window.print=()=>window.dispatchEvent(new Event('beforeprint'));});
  await owner.locator('#debReportOptions > summary').click();
  await owner.locator('#debPrint').click();
  await owner.emulateMedia({media:'print'});
  const report=owner.locator('.deb-print');
  await report.waitFor();
  assert.match(await report.innerText(),/Conferma vocale sintetica/);
  assert.match(await report.innerText(),/Osservazione collegata/);
  assert.match(await report.innerText(),/Distribuzione ruoli da discutere/);
  assert.match(await report.innerText(),/Esplicitare i ruoli/);
  assert.equal(await report.locator('textarea,button').count(),0);
  const pdf=await owner.pdf({format:'A4'});
  assert.ok(pdf.length>4000&&pdf.subarray(0,4).toString()==='%PDF');
  assert.deepEqual(errors,[]);
  console.log('Debriefing: timeline synthesis, unresolved duplicate, confirmed match, feedback, persistent learning, presentation and A4 PDF.');
} catch(error){
  console.error(redact(error.stack??error));process.exitCode=1;
} finally {
  await browser.close();
}
