import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const origin=new URL(process.env.SIMTACT_TEST_ORIGIN??'http://127.0.0.1:8787');
const local=origin.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(origin.hostname);
assert.ok(local||origin.origin==='https://simtact-dev-229.fabiolanzi.workers.dev');
const playwright=process.env.SIMTACT_PLAYWRIGHT_MODULE;
const {chromium}=await import(playwright?pathToFileURL(playwright):'playwright');
const executablePath=process.env.SIMTACT_BROWSER_BINARY;
const browser=await chromium.launch(executablePath?{executablePath}:{});
const errors=[];
const redacted=text=>String(text).replace(/[0-9a-f]{64}/gi,'[redacted]');
const category=(page,name)=>page.locator('.lb-category[data-category="'+name+'"]');
const second=value=>value.split(':').reduce((total,part)=>total*60+Number(part),0);

async function pageAt(width,height,language='it'){
  const phone=width<500;
  const context=await browser.newContext({viewport:{width,height},isMobile:phone,hasTouch:phone,serviceWorkers:'block'});
  const page=await context.newPage();
  await page.addInitScript(lang=>localStorage.setItem('simmon-lang',lang),language);
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//,route=>route.fulfill({body:'',contentType:'text/css'}));
  page.setDefaultTimeout(15000);
  page.on('pageerror',error=>errors.push(redacted(error)));
  return page;
}

async function checkGrid(page){
  await page.locator('.lb-connection[data-online=true]').waitFor();
  await page.waitForFunction(()=>Number.isFinite(Number(document.querySelector('.lb-clock')?.textContent?.split(':').at(-1))));
  assert.equal(await page.locator('.lb-category:visible').count(),15);
  assert.ok(await page.locator('.lb-category').evaluateAll(items=>items.every(item=>item.getBoundingClientRect().height>=44)));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
}

async function openInvites(page){
  await page.locator('#ccUtilities').click();
  await page.locator('#ccActionPanel [data-cc-action="devices"]').click();
  const invite=page.locator('#ccActionPanel #rObserverInvite');
  if(!await invite.evaluate(details=>details.open))await invite.locator(':scope > summary').click();
}

try {
  const owner=await pageAt(1366,768);
  await owner.goto(origin.href);
  await owner.locator('#btnNew').click();
  await owner.waitForFunction(()=>Sync.wsOk&&Sync.wsState&&APP_VERSION==='2.33-dev');
  const code=await owner.evaluate(()=>Regia.code);
  await openInvites(owner);
  await owner.locator('#rObserverCreate').click();
  const invite=owner.locator('#rObserverUrl');
  await invite.waitFor();
  const link=await invite.inputValue();
  assert.ok(new URL(link).hash.startsWith('#observer-'+code+'-'));
  await owner.locator('#ccActionPanel .cc-action-header button').click();
  await owner.locator('.cc-operations [data-cc-action=observe]').click();
  await checkGrid(owner);

  const observer=await pageAt(360,720);
  const frames=[];
  observer.on('websocket',socket=>socket.on('framereceived',({payload})=>{
    if(typeof payload==='string')frames.push(JSON.parse(payload));
  }));
  await observer.goto(link);
  await checkGrid(observer);
  assert.equal(new URL(observer.url()).hash,'#observer-'+code);
  assert.ok(await observer.locator('#regia').isHidden());
  const left=await observer.locator('.lb-clock').innerText();
  const right=await owner.locator('.lb-clock').innerText();
  assert.ok(Math.abs(second(left)-second(right))<=2);
  assert.ok(await observer.locator('.lb-contextual-timer').isHidden());
  await category(observer,'cpr').click();
  await observer.locator('.lb-quick-actions button').filter({hasText:'Inizio'}).click();
  await observer.locator('.lb-contextual-timer').waitFor();
  await owner.locator('.lb-recent .lb-row').filter({hasText:'RCP · Inizio'}).waitFor();
  assert.equal(await owner.evaluate(()=>Regia.s.resus?.phase??null),null);
  await category(observer,'cpr').click();
  await observer.locator('.lb-quick-actions button').filter({hasText:'Fine'}).click();
  await observer.locator('.lb-contextual-timer').waitFor({state:'hidden'});

  await observer.locator('.lb-preferences > summary').click();
  const favorite=observer.locator('.lb-favorite-form');
  await favorite.locator('input[name$=medication]').fill('Farmaco sintetico');
  await favorite.locator('input[name$=dose]').fill('2');
  await favorite.locator('input[name$=unit]').fill('mg');
  await favorite.locator('select[name$=route]').selectOption('io');
  await favorite.locator('button[type=submit]').click();
  await observer.locator('.lb-preferences > summary').click();
  await category(observer,'medication').click();
  const compose=observer.locator('.lb-compose');
  await compose.locator('select[name=favorite]').selectOption('0');
  assert.equal(await compose.locator('[name=event-dose]').inputValue(),'2');
  assert.equal(await compose.locator('[name=event-unit]').inputValue(),'mg');
  assert.equal(await compose.locator('[name=event-route]').inputValue(),'io');
  await compose.locator('.lb-retrospective > summary').click();
  await compose.locator('textarea').fill('Osservazione iniziale');
  await compose.locator('button[type=submit]').click();
  const medicine=observer.locator('.lb-row').filter({hasText:'Farmaco sintetico'});
  await medicine.waitFor();
  assert.equal(await medicine.locator('time').innerText(),'00:00');
  await medicine.locator('.lb-edit').click();
  await compose.locator('textarea').fill('Osservazione corretta');
  await compose.locator('button[type=submit]').click();
  await medicine.getByText('Osservazione corretta',{exact:false}).first().waitFor();
  await medicine.locator('.lb-trail > summary').click();
  assert.match(await medicine.locator('.lb-trail').innerText(),/Osservazione iniziale/);

  const monitor=await pageAt(1280,720);
  await monitor.goto(new URL('/#monitor-'+code,origin).href);
  await monitor.waitForFunction(()=>Sync.wsOk);
  await monitor.evaluate(()=>Sync.command('evt',{k:'shock',id:crypto.randomUUID(),j:200,sync:false}));
  await category(observer,'defibrillation').click();
  await observer.locator('.lb-quick-actions button').click();
  const duplicate=observer.locator('.lb-candidates > summary');
  await duplicate.click();
  await observer.locator('.lb-candidates .lb-link').click();
  await observer.locator('.lb-related .lb-match').waitFor();
  assert.equal(await observer.locator('.lb-row').filter({hasText:'Defibrillazione · Scarica'}).count(),1);
  await owner.locator('#rSheetCancel').click();

  await category(owner,'help').click();
  await owner.locator('.lb-quick-actions button').click();
  await observer.locator('.lb-row').filter({hasText:'Chiamata di aiuto · Chiamata'}).waitFor();
  await observer.reload();
  await checkGrid(observer);
  await medicine.waitFor();

  await owner.locator('#ccActionPanel .cc-action-header button').click();
  await owner.locator('#ccUtilities').click();
  await owner.locator('#ccActionPanel .cc-menu [data-t="debrief"]').click();
  const entries=owner.locator('.deb-event');
  await entries.filter({hasText:'Farmaci · Somministrazione'}).click();
  await owner.locator('#debDetails').getByText('Osservazione corretta',{exact:true}).waitFor();
  assert.equal(await entries.filter({hasText:'Osservazione collegata'}).count(),1);
  assert.ok(!JSON.stringify(frames).includes('"actorId"'));
  assert.ok(frames.every(frame=>['init','history-logbook','logbook-changed','history-rejected'].includes(frame.t)));
  assert.ok(frames.filter(frame=>frame.t==='init').every(frame=>frame.data===null));

  for(const [width,height,language] of [[390,844,'de'],[768,1024,'fr'],[1366,768,'en']]){
    const additional=await pageAt(width,height,language);
    await additional.goto(link);
    await checkGrid(additional);
    await additional.context().close();
  }
  await openInvites(owner);
  await owner.locator('#rObserverRevoke').click();
  await observer.getByText('Invito revocato.',{exact:true}).waitFor();
  assert.ok(await category(observer,'medication').isDisabled());
  assert.deepEqual(errors,[]);
  console.log('Observer: invite, private WebSocket, four languages, exercise clock, rapid input, favourites, retrospective and correction audit, device correlation, Debriefing, reconnect and revocation.');
} catch(error) {
  console.error(redacted(error.stack??error));
  process.exitCode=1;
} finally {
  await browser.close();
}
