import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

// This optional browser suite uses a locally installed Playwright and a loopback Worker.
const origin=new URL(process.env.SIMTACT_TEST_ORIGIN??'http://localhost:8787');
assert.ok(origin.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(origin.hostname));
const playwright=process.env.SIMTACT_PLAYWRIGHT_MODULE;
const {chromium,firefox,webkit}=await import(playwright?pathToFileURL(playwright):'playwright');
const target=process.env.SIMTACT_BROWSER??'chromium';
const engines={chromium,chrome:chromium,edge:chromium,firefox,webkit};
const engine=engines[target];
assert.ok(engine);
const executablePath=process.env.SIMTACT_BROWSER_BINARY;
const browser=await engine.launch({
  ...(executablePath?{executablePath}:target==='chrome'?{channel:'chrome'}:target==='edge'?{channel:'msedge'}:{}),
  headless:process.env.SIMTACT_HEADED!=='1',
});
const errors=[];
const frames=new WeakMap();
const expectedOutages=new WeakSet();
const copy=[
  ['it',360,'Controllo manuale','Esecuzione'],
  ['de',390,'Manuelle Steuerung','Durchlauf'],
  ['fr',768,'Contrôle manuel','Exercice'],
  ['en',1440,'Manual control','Run'],
];
const authoredBloodChemistry={cl:113,ica:1.04};
const sampledBloodChemistry={na:140,k:4,cl:113,ica:1.04,glucose:5};
const operations=['therapy','vent','rcp','exams','observe'];
const action=(page,type)=>page.locator(`#ccActionPanel [data-scenario-action="${type}"]`);
const status=(page,state)=>page.waitForFunction(value=>document.getElementById('ccRunStatus')?.dataset.state===value,state);
const elapsed=page=>page.evaluate(()=>Regia.s.scenario?.elapsed??0);
const safeError=error=>String(error?.stack??error).replace(/[0-9a-f]{64}/gi,'[redacted]');

async function openMenu(page){
  if(!await page.locator('#ccActionPanel .cc-menu').isVisible()) await page.locator('#ccUtilities').click();
  await page.locator('#ccActionPanel .cc-menu').waitFor();
}

async function tab(page,type){
  await openMenu(page);
  await page.locator(`#ccActionPanel .cc-menu [data-t="${type}"]`).click();
  await page.locator(`#regia .tab[data-tab="${type}"]`).waitFor();
  await page.locator('#ccActionPanel').waitFor({state:'hidden'});
}

async function openAction(page,type){
  const trigger=page.locator(`.cc-operations [data-cc-action="${type}"]`);
  const panel=page.locator('#ccActionPanel');
  await trigger.click();
  await panel.waitFor();
  assert.equal(await trigger.getAttribute('aria-expanded'),'true');
  assert.ok(await panel.evaluate(element=>element.previousElementSibling.classList.contains('cc-operations')&&
    getComputedStyle(element).position!=='fixed'));
}

async function openCaseControls(page){
  await openMenu(page);
  await page.locator('#ccActionPanel [data-cc-action="case"]').click();
  await page.locator('#ccActionPanel #ccScenario').waitFor();
}

async function openExams(page,group='ega'){
  await openAction(page,'exams');
  await page.locator(`#ccActionPanel [data-exam="${group}"]`).click();
}

async function openDeviceControls(page){
  await openMenu(page);
  await page.locator('#ccActionPanel [data-cc-action="devices"]').click();
  await page.locator('#ccActionPanel #rInviteBox').waitFor();
}

async function closeAction(page){
  await page.locator('#ccActionPanel .cc-action-header button').click();
  await page.locator('#ccActionPanel').waitFor({state:'hidden'});
}

async function newPage(locale,width,{height=868,serviceWorkers='block',touch=width<800}={}){
  const context=await browser.newContext({
    viewport:{width,height},hasTouch:touch,serviceWorkers,acceptDownloads:true,
    ...(target!=='firefox'&&touch?{isMobile:true}:{}),
  });
  const page=await context.newPage();
  page.setDefaultTimeout(13_000);
  // The local verification uses the CSS fallback fonts and avoids external font requests.
  await page.route(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//,route=>route.fulfill({contentType:'text/css',body:''}));
  const received=[];
  frames.set(page,received);
  page.on('pageerror',error=>errors.push(safeError(error)));
  page.on('console',message=>{
    if(message.type()==='error'&&!expectedOutages.has(page)&&
      !/^Failed to preconnect to https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(message.text())){
      errors.push(safeError(message.text()));
    }
  });
  page.on('response',response=>{
    if(response.status()>=400&&!expectedOutages.has(page))errors.push(safeError(`${response.status()} ${response.url()}`));
  });
  page.on('websocket',socket=>socket.on('framereceived',frame=>{
    if(typeof frame.payload==='string')received.push(JSON.parse(frame.payload));
  }));
  await page.addInitScript(lang=>{
    localStorage.setItem('simmon-lang',lang);
    localStorage.setItem('simmon-vent-dev','t1');
  },locale);
  return page;
}

async function open(page,path){
  await page.goto(new URL(path,origin).href);
  await page.waitForFunction(()=>Sync.wsOk);
  return page;
}

async function createOwner(page){
  await page.goto(origin.href);
  const response=page.waitForResponse(item=>new URL(item.url()).pathname==='/api/demo-room');
  await page.locator('#btnNew').click();
  const reservation=await response;
  assert.equal(reservation.status(),201);
  const {code,key}=await reservation.json();
  assert.match(code,/^\d{4}$/);
  assert.ok(/^[a-f0-9]{64}$/.test(key),'the reservation has a private instructor credential');
  await page.waitForFunction(()=>Sync.wsOk&&Regia.code&&APP_VERSION==='2.33-dev');
  await openDeviceControls(page);
  const invite=page.locator('#rInviteBox');
  await invite.locator('summary').click();
  await page.waitForFunction(()=>Boolean(document.getElementById('rInviteUrl')?.value));
  const link=await invite.locator('#rInviteUrl').inputValue();
  assert.ok(new URL(link).hash===`#regia-${code}-${key}`,'the displayed invite addresses this instructor room');
  await fits(page);
  await invite.locator('summary').click();
  await closeAction(page);
  return {code,link};
}

async function checkPrivateJoin(code){
  const page=await newPage('it',360);
  await page.goto(new URL(`/#regia-${code}`,origin).href);
  await page.waitForFunction(()=>document.getElementById('demoRoomStatus')?.textContent?.includes('link privato'));
  assert.ok(await page.locator('#regia').isHidden());
  assert.ok(!await page.evaluate(()=>Sync.wsOk));
  await page.context().close();
}

async function checkManualEga(page){
  const patient=()=>page.evaluate(()=>({
    hr:Regia.s.hr,sys:Regia.s.sys,dia:Regia.s.dia,spo2:Regia.s.spo2,
    rr:Regia.s.rr,etco2:Regia.s.etco2,physiology:Regia.s.hemo?.autonomic??null,
  }));
  const before=await patient();
  const count=await page.evaluate(()=>Regia.s.egaSamples?.length??0);
  await openExams(page);
  assert.equal(await page.evaluate(()=>Regia.s.egaSamples?.length??0),count);
  const draw=page.locator('#ccActionPanel #rmDrawEga');
  assert.ok(await draw.isEnabled());
  await draw.click();
  await page.waitForFunction(size=>Regia.s.egaSamples?.length===size+1,count);
  const sample=await page.evaluate(()=>Regia.s.egaSamples.at(-1));
  assert.equal(sample.source,'synthetic');
  const toggle=page.locator('#rmGasPressure');
  const report=page.locator('#ccActionPanel .dr-report');
  for(const unit of ['kPa','mmHg','kPa']){
    if(unit!=='kPa'||await toggle.locator('[aria-pressed=true]').innerText()!=='kPa')
      await toggle.getByRole('button',{name:unit}).click();
    assert.equal(await toggle.locator('[aria-pressed=true]').innerText(),unit);
    for(const name of ['PaCO₂','PaO₂']){
      const row=report.getByRole('row').filter({hasText:name}).first();
      assert.equal(await row.locator('td').nth(1).innerText(),unit);
    }
    assert.deepEqual(await page.evaluate(()=>Regia.s.egaSamples.at(-1)),sample);
  }
  assert.equal(sample.issuedDate,sample.sampledDate);
  assert.equal(sample.availableAt,sample.sampledAt);
  assert.deepEqual(await patient(),before);
  assert.equal(await page.evaluate(()=>Boolean(Regia.s.show?.report)),false);
  assert.ok(await page.locator('#ccActionPanel #rmPublishEga').isVisible());
  await closeAction(page);
}

async function checkScenarioPicker(page){
  const picker=page.locator('#ccScenarioMenu');
  const confirm=page.locator('dialog.cc-scenario-confirm');
  const {traditional,hybrid}=await page.evaluate(()=>({
    traditional:Regia.allCases().find(item=>!item.diseaseScenario&&item.fasi.length).id,
    hybrid:'sim-ex-hemorrhage',
  }));
  const current=()=>page.evaluate(()=>Regia.s.caseId);
  await picker.focus();
  assert.equal(await current(),'');
  await picker.selectOption(traditional);
  await page.waitForFunction(id=>Regia.s.caseId===id,traditional);
  await picker.selectOption(hybrid);
  await confirm.waitFor();
  assert.equal(await current(),traditional);
  await confirm.locator('button:not(.primary)').click();
  assert.equal(await current(),traditional);
  await picker.selectOption(hybrid);
  await confirm.locator('button.primary').click();
  await page.waitForFunction(id=>Regia.s.scenario?.caseId===id,hybrid);
  await picker.selectOption('');
  await confirm.locator('button.primary').click();
  await page.waitForFunction(()=>!Regia.s.caseId&&!Regia.s.scenario);
  assert.equal(await picker.inputValue(),'');
}

async function fits(page){
  try { await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth+1,null,{timeout:2500}); }
  catch(error) {
    const sizes=await page.evaluate(()=>({
      viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth,
      overflow:[...document.querySelectorAll('#regia *')].filter(el=>el.getBoundingClientRect().right>innerWidth+1)
        .slice(0,10).map(el=>el.id||el.className),
    }));
    throw new Error(`Horizontal page overflow ${JSON.stringify(sizes)}`,{cause:error});
  }
}

async function checkDefaultSurface(page,{inViewport=false,compact=false}={}){
  const buttons=page.locator('.cc-operations button[data-cc-action]');
  assert.deepEqual(await buttons.evaluateAll(items=>items.map(item=>item.dataset.ccAction)),operations);
  for(const button of await buttons.all()){
    assert.ok(await button.isVisible()&&await button.isEnabled());
    const box=await button.boundingBox();
    assert.ok(box.width>=44&&box.height>=44,'each main action has a full touch target');
  }
  for(const name of ['hr','spo2','sys','dia','rr','etco2','temp10']){
    const range=page.locator('#rg-'+name),number=page.locator('#rg-'+name+'-number');
    assert.ok(await range.isVisible()&&await range.isEnabled());
    assert.ok(await number.isVisible()&&await number.isEditable());
  }
  assert.equal(await page.locator('#ccRhythmSelect option:not([disabled])').count(),15);
  assert.ok(await page.locator('#ccRhythmSelect').isVisible()&&await page.locator('#ccRhythmSelect').isEnabled());
  assert.ok(await page.locator('#ccScenarioMenu').isVisible()&&await page.locator('#rStatusTxt').isVisible());
  for(const selector of ['#ccActionPanel','#ccPhysiology','#ccActions','#rInviteBox','#rObserverInvite',
    '#rTabs','#rTrend','#rPaceMode','#rLeads','.cc-console-sensors','#rVtPulseRow','#ccPause',
    '.cc-mode-controls','.cc-calculated-values']){
    assert.ok(await page.locator(selector).isHidden(),`${selector} is hidden in the free manual workspace`);
  }
  if(inViewport||compact){
    const inner=await page.evaluate(()=>({width:innerWidth,height:innerHeight}));
    const controls=page.locator(inViewport?'.cc-operations button, #rParams input, #rParams .cc-measure-switch, #ccRhythmSelect, #rIsch':
      '.cc-operations button, #ccRhythmSelect');
    for (const control of await controls.all()){
      const box=await control.boundingBox();
      assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=inner.width+1&&box.y+box.height<=inner.height+1,
        `${await control.getAttribute('id')??await control.getAttribute('data-cc-action')} fits ${inner.width}×${inner.height}`);
    }
  }
  await fits(page);
}

async function checkDesktopMatrix(link){
  for(const [width,height] of [[1280,720],[1366,768],[1440,900]]){
    const page=await open(await newPage('it',width,{height}),link);
    await status(page,'manual');
    await checkDefaultSurface(page,{inViewport:true});
    await page.context().close();
  }
  console.log(`${target}: vital controls, measurement switches, rhythm, ischemia and five main actions fit 1280×720, 1366×768 and 1440×900.`);
}

async function openPreview(page,{touch=false,collapsed=false}={}){
  const collapse=page.locator('#ccPreview .cc-preview-collapse');
  const expand=page.locator('#ccPreview .cc-expand');
  if(collapsed){
    assert.equal(await collapse.getAttribute('aria-expanded'),'false');
    assert.ok(await page.locator('#ccPreviewContent').isHidden());
  }
  if(await expand.isHidden()) await collapse.click();
  assert.equal(await collapse.getAttribute('aria-expanded'),'true');
  assert.ok(await page.locator('#ccPreviewContent').isVisible());
  if(touch)await expand.tap();
  else{await expand.focus();await page.keyboard.press('Enter');}
  const dialog=page.locator('dialog.cc-preview-dialog[open]');
  await dialog.waitFor();
  return dialog;
}

async function checkNumericFocus(page){
  const viewport=page.viewportSize();
  const input=page.locator('#rg-temp10-number');
  await input.focus();
  await page.setViewportSize({...viewport,height:410});
  await page.waitForFunction(()=>{
    const active=document.activeElement, viewport=visualViewport;
    return active?.id==='rg-temp10-number'&&active.getBoundingClientRect().bottom<=viewport.height+viewport.offsetTop;
  });
  await fits(page);
  await input.press('Enter');
  await page.setViewportSize(viewport);
}

async function checkDebriefTab(page,locale){
  await openMenu(page);
  const control=page.locator('#ccActionPanel .cc-menu [data-t="debrief"]');
  const fit=await control.evaluate(el=>({
    label:el.textContent.trim(),width:el.clientWidth,scroll:el.scrollWidth,height:el.getBoundingClientRect().height,
  }));
  assert.equal(fit.label,locale==='fr'?'Débriefing':'Debriefing');
  assert.ok(fit.scroll<=fit.width+1&&fit.width>=44&&fit.height>=44,'the entire label fits its touch target');
  await closeAction(page);
}

async function checkControls(page,locale,manual,pickerLabel,width){
  await page.bringToFront();
  await status(page,'manual');
  assert.equal(await page.locator('#ccRunStatus').innerText(),manual);
  await checkDefaultSurface(page,{compact:width<=390});
  if(width<=390&&target!=='webkit')await checkNumericFocus(page);
  assert.equal(await page.locator('#rMini').count(),0);
  if(width<=430)await checkDebriefTab(page,locale);
  await tab(page,'casi');
  await page.locator('#rNewCase').click();
  const mode=page.locator('#edScenarioMode');
  assert.equal(await mode.inputValue(),'legacy');
  await mode.selectOption('hybrid');
  await page.locator('#edScenarioProfile').waitFor();
  assert.equal(await page.locator('#rEditor details[open]').count(),0);
  const advanced=page.locator('#rEditor .cc-scenario-advanced');
  await advanced.locator(':scope > summary').click();
  for(const key of Object.keys(sampledBloodChemistry)){
    const field=advanced.locator('#edScenarioMetabolism-'+key);
    assert.ok(await field.isEditable());
    assert.equal(await field.inputValue(),'');
    assert.ok(await field.getAttribute('placeholder'),'an empty field shows its baseline default');
  }
  await fits(page);
  await advanced.locator(':scope > summary').click();
  await page.locator('#rEditor .cc-scenario-editor').waitFor();
  await tab(page,'comandi');
  const dialog=await openPreview(page,{touch:width<800,collapsed:width<=600});
  // WebKit GTK's mobile emulation can keep the previous visualViewport after resize.
  // Its separately opened short landscape viewport still exercises touch and layout.
  const canResize=target!=='webkit'||width>=800;
  if(canResize)await page.setViewportSize({width:width<800?860:1024,height:width<800?390:770});
  await fits(page);
  if(canResize)await page.keyboard.press('Escape');
  else await dialog.locator('.cc-expand').tap();
  await dialog.waitFor({state:'hidden'});
  if(canResize)await page.waitForFunction(()=>document.activeElement?.classList.contains('cc-expand'));
  if(canResize)await page.setViewportSize({width,height:868});
  await tab(page,'debrief');
  const run=page.locator('.tab[data-tab=debrief] #debRun');
  await run.waitFor();
  assert.equal(await run.evaluate(el=>el.labels[0]?.firstChild.textContent.trim()),pickerLabel);
  await fits(page);
  console.log(`${target} ${locale.toUpperCase()} ${width}px, ${canResize?'resize and keyboard focus, ':''}editor, preview and debrief.`);
}

async function checkLandscape(link){
  const page=await open(await newPage('it',860,{height:390,touch:true}),link);
  await page.bringToFront();
  const dialog=await openPreview(page,{touch:true});
  await dialog.locator('.cc-expand').tap();
  await dialog.waitFor({state:'hidden'});
  await fits(page);
  await page.context().close();
  console.log(`${target}: short landscape with touch preview open/close.`);
}

async function checkNarrowTabs(link){
  for(const [locale] of copy){
    for(const width of [360,390]){
      const page=await open(await newPage(locale,width),link);
      await checkDebriefTab(page,locale);
      await fits(page);
      await page.context().close();
    }
  }
  console.log(`${target}: complete IT/DE/FR/EN tab labels with 44 px touch height at 360 and 390 px.`);
}

async function startScenario(page,{duplicate=false}={}){
  await tab(page,'casi');
  const title=await page.evaluate(()=>Regia.allCases().find(item=>item.id==='sim-ex-hemorrhage').titolo);
  const card=page.locator('#rBuiltin .ccard').filter({has:page.getByRole('heading',{name:title,exact:true})});
  if(duplicate){
    await card.getByRole('button',{name:'Duplica e modifica'}).click();
    const copyTitle='Caso fittizio — pilot 2.28';
    await page.locator('#edTitle').fill(copyTitle);
    await page.locator('#edF1n').fill('Rivalutazione fittizia');
    assert.equal(await page.locator('#rEditor details[open]').count(),0);
    await page.locator('#rEditor .cc-scenario-advanced > summary').click();
    for(const [key,value] of Object.entries(authoredBloodChemistry)){
      await page.locator('#edScenarioMetabolism-'+key).fill(String(value));
    }
    await page.locator('#edScenarioRenal').fill('100');
    await page.getByRole('button',{name:'Salva caso',exact:true}).click();
    const saved=page.locator('#rMyCases .ccard').filter({has:page.getByRole('heading',{name:copyTitle,exact:true})});
    await saved.getByRole('button',{name:'Modifica',exact:true}).click();
    assert.equal(await page.locator('#edF1n').inputValue(),'Rivalutazione fittizia');
    await page.locator('#rEditor .cc-scenario-advanced > summary').click();
    for(const [key,value] of Object.entries(authoredBloodChemistry)){
      assert.equal(await page.locator('#edScenarioMetabolism-'+key).inputValue(),String(value));
    }
    await page.getByRole('button',{name:'Annulla',exact:true}).click();
    const id=await page.evaluate(title=>Regia.myCases.find(item=>item.titolo===title)?.id,copyTitle);
    assert.ok(id);
    const picker=page.locator('#ccScenarioMenu');
    assert.equal(await picker.locator('optgroup').last().locator('option[value="'+id+'"]').count(),1);
    await picker.selectOption(id);
  }else await card.locator('button.primary').click();
  await status(page,'running');
  await page.waitForFunction(()=>Regia.s.scenario?.elapsed>0&&Sync.hemoOwner);
  await checkAutomaticSurface(page,{hybridRunning:true});
}

async function checkAutomaticSurface(page,{hybridRunning=false}={}){
  const calculated=page.locator('.cc-calculated-values');
  await calculated.waitFor();
  assert.equal(await calculated.locator('dd').count(),8,'calculated vital signs and ECG rhythm');
  assert.ok(await page.locator('.cc-vital-editor').isHidden());
  assert.ok(await page.locator('#rg-hr-number').isHidden()&&await page.locator('#ccRhythmSelect').isHidden());
  const mode=page.locator('.cc-mode-controls');
  assert.ok(await mode.isVisible());
  assert.equal(await mode.locator('[data-cc-action="temporary"]').isVisible(),hybridRunning);
}

async function checkTemporaryOverride(page){
  const mode=page.locator('.cc-mode-controls');
  const temporary=mode.locator('[data-cc-action="temporary"]');
  await temporary.click();
  const form=page.locator('#ccActionPanel .cc-override-form');
  await form.getByRole('spinbutton',{name:'Durata (s)'}).fill('20');
  await form.getByRole('checkbox',{name:'Frequenza cardiaca (bpm)'}).check();
  await form.getByRole('spinbutton',{name:'Frequenza cardiaca (bpm)'}).fill('64');
  await form.getByRole('button',{name:'Applica modifica'}).click();
  await page.waitForFunction(()=>Regia.s.scenario?.override?.values.hr===64&&Regia.s.hr===64);
  await page.locator('#ccActionPanel').waitFor({state:'hidden'});
  const feedback=page.locator('.cc-override-summary');
  assert.match(await feedback.innerText(),/FC 64 bpm.*rimanenti/);
  assert.ok(await temporary.isHidden()&&await page.locator('.cc-vital-editor').isHidden());
  await mode.getByRole('button',{name:'Termina modifica'}).click();
  await page.waitForFunction(()=>!Regia.s.scenario?.override);
  await feedback.filter({hasText:'Modifica temporanea conclusa.'}).waitFor();
}
async function watchConnection(page) {
  const gate={interrupted:false,socket:null};
  await page.routeWebSocket(/\/ws\/\d{4}(?:\?|$)/,socket=>{
    if(gate.interrupted)return socket.close({code:1001,reason:'synthetic outage'});
    socket.connectToServer();
    gate.socket=socket;
  });
  return gate;
}

async function loseFollower(follower,owner,gate){
  const before=await elapsed(owner);
  expectedOutages.add(follower);
  gate.interrupted=true;
  await gate.socket.close({code:1001,reason:'synthetic outage'});
  await status(follower,'offline');
  assert.ok(await follower.locator('#ccPause').isDisabled());
  await owner.waitForFunction(value=>Regia.s.scenario?.elapsed>value,before);
  await status(owner,'running');
  gate.interrupted=false;
  await status(follower,'running');
  expectedOutages.delete(follower);
}

async function pauseWithoutOwnerTicks(owner,follower){
  const before=await elapsed(follower);
  await owner.evaluate(()=>{
    window.originalInstructorCommand=Sync.command;
    Sync.command=function(type,data){
      return type==='hemo-tick'?false:window.originalInstructorCommand.call(this,type,data);
    };
  });
  try{
    try { await status(follower,'paused'); }
    catch(error) {
      console.error('Observation during owner silence',await follower.evaluate(()=>({
        status:Regia.s.scenario?.status,elapsed:Regia.s.scenario?.elapsed,connected:Sync.wsOk,display:document.getElementById('ccRunStatus')?.dataset.state,
      })));
      throw error;
    }
    const pausedAt=await elapsed(follower);
    assert.ok(pausedAt>=before&&pausedAt-before<4.2,'no uncontrolled catch-up before timeout');
    await delay(800);
    assert.equal(await elapsed(follower),pausedAt);
    await follower.locator('#ccPause').click();
    await status(follower,'running');
    await follower.waitForFunction(()=>Sync.hemoOwner);
  } finally{
    await owner.evaluate(()=>{Sync.command=window.originalInstructorCommand;});
  }
  await owner.waitForFunction(()=>Sync.wsOk&&!Sync.hemoOwner&&Regia.s.scenario?.status==='running');
}

async function checkReconnection(owner,follower,gate){
  await loseFollower(follower,owner,gate);
  await pauseWithoutOwnerTicks(owner,follower);
  const generation=await follower.evaluate(()=>Regia.s.scenario.generation);
  await Promise.all([
    follower.waitForNavigation(),
    follower.evaluate(()=>{void AppShell.update();}),
  ]);
  await status(follower,'paused');
  await status(owner,'paused');
  assert.equal(await follower.evaluate(()=>Regia.s.scenario.generation),generation);
  const pause=owner.locator('#ccPause');
  assert.equal(await pause.getAttribute('aria-pressed'),'true');
  await pause.click();
  await status(follower,'running');
  await pause.click();
  await status(follower,'paused');
  await checkAutomaticSurface(owner);
  const mode=owner.locator('.cc-mode-controls');
  await mode.getByRole('button',{name:'Controllo manuale',exact:true}).click();
  await status(follower,'manual');
  const formerRate=await follower.evaluate(()=>Regia.s.hr);
  const rate=owner.locator('#rg-hr');
  await rate.focus();
  await rate.press('ArrowUp');
  await follower.waitForFunction(value=>Regia.s.hr>value,formerRate);
  const number=owner.locator('#rg-hr-number');
  await number.fill('80');
  await number.press('Enter');
  await follower.waitForFunction(()=>Regia.s.hr===80);
  await owner.waitForFunction(()=>Regia.s.hr===80&&document.getElementById('rg-hr').value==='80');
  assert.equal(await rate.inputValue(),'80','numeric entry and slider use the same setting');
  assert.ok(await mode.isHidden());
  await openCaseControls(owner);
  await action(owner,'resume').click();
  await status(follower,'running');
  await checkAutomaticSurface(owner,{hybridRunning:true});
  await action(owner,'restart').click();
  assert.equal(await owner.evaluate(()=>Regia.s.scenario.generation),generation);
  await action(owner,'restart').click();
  await follower.waitForFunction(value=>Regia.s.scenario?.generation!==value,generation);
  await closeAction(owner);
  console.log(`${target}: follower offline while owner progresses, owner tick interruption, timeout, handoff, app update action, pause, slider and numeric manual edits, resume, restart.`);
}

async function checkDevices(owner,code){
  const monitor=await open(await newPage('en',1024),`/#monitor-${code}-icu`);
  const vent=await open(await newPage('fr',1440),`/#vent-${code}`);
  if(await vent.locator('#vStartBtn').isVisible())await vent.locator('#vStartBtn').click();
  await vent.locator('#vGo').click();
  await owner.bringToFront();
  try { await owner.waitForFunction(()=>Regia.s.cardioPulmonary?.mechanics?.source==='mechanical'); }
  catch(error) {
    console.error('Observation at ventilator connection',await owner.evaluate(()=>({
      scenario:Regia.s.scenario?.status,source:Regia.s.cardioPulmonary?.mechanics?.source,
      ownsClock:!!Sync.hemoOwner,connected:Sync.wsOk,ventilators:Sync.status().vents,
    })));
    throw error;
  }
  await owner.waitForFunction(()=>document.getElementById('ccPreviewDevice')?.options.length>1);
  assert.ok(await owner.locator('#ccPreviewDevice').isHidden());
  const dialog=await openPreview(owner);
  const device=dialog.locator('#ccPreviewDevice');
  await device.selectOption({index:1});
  await dialog.locator('.cc-telemetry-status').filter({hasText:'LIVE'}).waitFor();
  await dialog.locator('.cc-remote-details').waitFor();
  await dialog.locator('.cc-expand').click();
  await dialog.waitFor({state:'hidden'});
  assert.ok(await owner.locator('#ccPreviewDevice').isHidden()&&await owner.locator('#ccPreview .cc-remote-details').isHidden());
  return monitor;
}

async function checkResuscitation(owner,monitor){
  await tab(owner,'comandi');
  await openAction(owner,'rcp');
  const section=owner.locator('#ccResuscitation');
  if(!await section.evaluate(el=>el.open))await section.locator(':scope > summary').click();
  const command=type=>section.locator(`[data-resus-action="${type}"]`);
  const phase=value=>owner.waitForFunction(current=>Regia.s.resus?.phase===current,value);
  await command('arrest').click();
  await phase('arrest');
  await command('cpr').click();
  await phase('cpr');
  await section.locator('[data-resus-quality="100"]').click();
  await monitor.waitForFunction(()=>monitorCirculation(Monitor.s)?.source==='compressions');
  await command('stop-cpr').click();
  await phase('arrest');
  await owner.locator('#ccResusRhythm').selectOption('sinus');
  await command('rhythm').click();
  await owner.waitForFunction(()=>Regia.s.rhythm==='sinus');
  assert.equal(await owner.evaluate(()=>Regia.s.resus.phase),'arrest');
  await command('rosc').click();
  await phase('rosc');
  await monitor.waitForFunction(()=>monitorCirculation(Monitor.s)?.source==='spontaneous');
  assert.ok(!frames.get(monitor).some(frame=>frame.data?.resus));
  console.log(`${target}: CPR controls and circulation on monitor, rhythm application followed by separate ROSC.`);
}

async function checkEducationalWorkflow(owner,monitor){
  await owner.locator('#rNext').click();
  await owner.waitForFunction(()=>Regia.s.phaseIdx===1&&Regia.s.disease?.source===0);
  assert.ok(await owner.locator('#rNext').isHidden());
  await openAction(owner,'observe');
  const quick=owner.locator('#ccCrmQuick');
  if(await quick.evaluate(el=>el.tagName==='DETAILS'&&!el.open))await quick.locator('summary').click();
  await owner.locator('#debQuickCategory').selectOption('leadership');
  await owner.locator('#debQuickText').fill('Osservazione CRM fittizia 2.28');
  await owner.locator('#debQuickSave').click();
  await owner.waitForFunction(()=>!document.getElementById('debQuickText')?.value);
  await closeAction(owner);
  await openAction(owner,'therapy');
  if(!await owner.locator('#ccTherapies').evaluate(el=>el.open))await owner.locator('#ccTherapies>summary').click();
  await owner.locator('#ccPlr').click();
  await owner.waitForFunction(()=>Regia.s.cardioPulmonary?.plr?.peak?.co>0);
  assert.match(await owner.locator('#ccPlrStatus').innerText(),/CO.*SV.*Picco/);
  await owner.locator('#ccPlr').click();
  await owner.waitForFunction(()=>Regia.s.cardioPulmonary?.plr?.phase==='return');
  await owner.locator('#ccTherapyDrug').selectOption('nitroglycerin');
  for(const [field,values] of [['Mode',['start']],['Route',['iv']],['Unit',['mcg/min','mg/h']]]){
    assert.deepEqual(await owner.locator('#ccTherapy'+field).evaluate(el=>Array.from(el.options,o=>o.value)),values);
  }
  await owner.locator('#ccTherapyDrug').selectOption('crystalloid');
  assert.equal(await owner.locator('#ccTherapyMode').inputValue(),'dose');
  await owner.locator('#ccTherapyAmount').fill('250');
  await owner.locator('#ccTherapyUnit').selectOption('mL');
  await owner.locator('#ccTherapies form button[type=submit]').first().click();
  await owner.waitForFunction(()=>Regia.s.therapy?.journal?.some(item=>item.drug==='crystalloid'));
  const fluidComparison=owner.locator('#ccTherapies .cc-fluid-comparison');
  await fluidComparison.locator('..').locator('summary').click();
  await fluidComparison.waitFor({state:'visible'});
  assert.match(await fluidComparison.innerText(),/250 mL.*SV.*→.*CO.*mmHg/);
  await closeAction(owner);
  await owner.locator('#ccPause').click();
  await status(owner,'paused');
  await openExams(owner);
  await owner.locator('#ccActionPanel #rmDrawEga').click();
  await owner.waitForFunction(()=>Regia.s.egaSamples?.some(sample=>sample.issuedDate!==null));
  const sample=await owner.evaluate(()=>Regia.s.egaSamples.at(-1));
  assert.equal(sample.source,'physiological');
  assert.equal(sample.issuedDate,sample.sampledDate,'sample is ready at collection');
  assert.equal(sample.availableAt,sample.sampledAt,'sample has no simulated processing time');
  assert.deepEqual(sample.baseline,sampledBloodChemistry);
  assert.deepEqual(sample.manual,{});
  assert.equal(sample.results.hct,3*sample.results.hb);
  assert.equal(sample.results.anionGap,sample.baseline.na-(sample.baseline.cl+sample.results.hco3));
  assert.ok(await owner.locator('[data-tab=comandi]').isVisible(),'collection keeps the Regia context');
  assert.ok(await owner.locator('#ccActionPanel #rmPublishEga').isVisible());
  assert.ok(!await monitor.evaluate(()=>Monitor.s.show?.report),'sampling does not publish to participants');
  const report=owner.locator('#ccActionPanel .dr-report');
  await report.waitFor();
  assert.ok(await report.evaluate(article=>article.classList.contains('dr-report--simtact')));
  const labels=await report.locator('tbody th').allTextContents();
  for(const label of ['Na⁺','K⁺','Cl⁻','Ca²⁺ ionizzato','Glucosio','Emoglobina','Ematocrito (Hct)','Anion gap']){
    assert.ok(labels.some(value=>value.startsWith(label)),label+' is present in the report');
  }
  const hct=report.getByRole('row').filter({has:owner.getByRole('rowheader',{name:/^Ematocrito/})});
  assert.equal(await hct.locator('td').nth(1).innerText(),'L/L'); // kPa session defaults to SI
  assert.match(await report.innerText(),/Anion gap = Na⁺ − \(Cl⁻ \+ HCO₃⁻\)/);
  const template=owner.locator('#rmEgaTemplate');
  const settings=template.locator('xpath=ancestor::details[1]');
  if(!await settings.evaluate(element=>element.open)) await settings.locator(':scope > summary').click();
  await owner.locator('#rmEgaUnits').selectOption('conventional');
  assert.equal(await hct.locator('td').nth(1).innerText(),'%');
  await template.selectOption('poct');
  await owner.locator('#rmEgaUnits').selectOption('si');
  await owner.locator('#ccActionPanel .dr-report--poct').waitFor();
  assert.equal(await hct.locator('td').nth(1).innerText(),'L/L');
  await owner.locator('#rmEgaTarget').selectOption('monitor');
  await owner.locator('#rmPublishEga').click();
  await monitor.waitForFunction(()=>Monitor.s.show?.to==='monitor'&&Monitor.s.show?.report?.results?.ph);
  const published=await monitor.evaluate(()=>Monitor.s.show.report);
  assert.deepEqual(published.baseline,sample.baseline);
  assert.equal(published.results.anionGap,sample.results.anionGap);
  assert.equal(published.template,'poct');
  assert.equal(published.units,'si');
  const monitorReport=monitor.locator('.dr-report--poct');
  await monitorReport.waitFor();
  assert.match(await monitorReport.innerText(),/Anion gap = Na⁺ − \(Cl⁻ \+ HCO₃⁻\)/);
  assert.ok(await monitorReport.getByRole('cell',{name:'L/L',exact:true}).isVisible());
  const baselineSettings=owner.locator('#rmBloodChemistry');
  await baselineSettings.locator(':scope > summary').click();
  const liveChloride=baselineSettings.locator('#rmMetabolic-cl');
  assert.equal(await liveChloride.inputValue(),String(authoredBloodChemistry.cl));
  const newChloride=107;
  await liveChloride.fill(String(newChloride));
  await baselineSettings.locator('#rmSaveBloodChemistry').click();
  await owner.waitForFunction(value=>Regia.s.metabolismSettings?.cl===value,newChloride);
  assert.deepEqual(await owner.evaluate(()=>Regia.s.egaSamples.at(-1).baseline),sample.baseline);
  await owner.locator('#ccActionPanel #rmDrawEga').click();
  await owner.waitForFunction(id=>Regia.s.egaSamples.at(-1)?.id!==id,sample.id);
  const later=await owner.evaluate(()=>Regia.s.egaSamples.at(-1));
  assert.deepEqual(later.baseline,{...sample.baseline,cl:newChloride});
  assert.equal(later.results.anionGap,later.baseline.na-(newChloride+later.results.hco3));
  assert.deepEqual(await monitor.evaluate(()=>Monitor.s.show.report),published);
  assert.ok(!frames.get(monitor).some(frame=>frame.t.startsWith('history')||frame.data?.therapy||frame.data?.disease));
  await closeAction(owner);
  await openExams(owner);
  await owner.locator('#ccActionPanel #rmEgaHistory').waitFor();
  assert.equal(await owner.evaluate(()=>Regia.s.egaSamples.at(-1)?.id),later.id,'reviewing a result does not draw a sample');
  await closeAction(owner);
  await openCaseControls(owner);
  await action(owner,'end').click();
  await status(owner,'manual');
  await tab(owner,'debrief');
  await owner.locator('#debTimeline').getByText('Osservazione CRM fittizia 2.28',{exact:false}).first().waitFor();
  await owner.locator('#debInterventions > summary').click();
  const crystalloid=owner.locator('#debInterventions .dbr-intervention').filter({hasText:'Cristalloidi'});
  assert.match(await crystalloid.innerText(),/250 mL/);
  await crystalloid.locator('button').click();
  const beforeAfter=owner.locator('#debDetails .deb-before-after');
  await beforeAfter.locator('summary').click();
  await beforeAfter.locator('.dbr-sample-context').waitFor();
  assert.ok(!await owner.locator('#debTrends').evaluate(element=>element.open));
  await owner.locator('#debDetails').getByRole('button',{name:'Vedi nei trend'}).click();
  assert.ok(await owner.locator('#debTrends canvas').isVisible());
  await owner.locator('#debDiagnostics > summary').click();
  const comparison=owner.locator('#debDiagnostics .dbr-comparison');
  await comparison.locator('summary').click();
  assert.ok((await comparison.locator('thead th').count())>=3);
  assert.match(await comparison.innerText(),/Cl/);
  await owner.locator('#debReportOptions > summary').click();
  for(const id of ['debJson','debCsv']){
    const [download]=await Promise.all([owner.waitForEvent('download'),owner.locator('#'+id).click()]);
    assert.equal(await download.failure(),null);
    const contents=await readFile(await download.path(),'utf8');
    assert.match(contents,/Osservazione CRM fittizia 2\.28/);
  }
  console.log(`${target}: synthetic case edit, two linked devices, phase, CRM, therapy, published EGA, archives, JSON/CSV and participant privacy.`);
}

async function checkWorkflow(owner,reservation) {
  await checkDesktopMatrix(reservation.link);
  for(const [locale,width,manual,picker] of copy){
    const height=width===360?720:width===390?844:868;
    const page=await open(await newPage(locale,width,{height}),reservation.link);
    assert.ok(!new URL(page.url()).hash.includes('-'+reservation.link.slice(-64)),'the invite is removed from the location after use');
    await checkControls(page,locale,manual,picker,width);
    await page.context().close();
  }
  await checkLandscape(reservation.link);
  const follower=await newPage('en',1440,{serviceWorkers:target==='chrome'?'allow':'block'});
  const gate=await watchConnection(follower);
  await open(follower,reservation.link);
  const full=process.env.SIMTACT_BROWSER_PILOT==='1';
  await startScenario(owner,{duplicate:full});
  await checkReconnection(owner,follower,gate);
  await checkTemporaryOverride(owner);
  const monitor=await checkDevices(owner,reservation.code);
  if(full){
    await checkEducationalWorkflow(owner,monitor);
    await checkResuscitation(owner,monitor);
  }
}

async function checkTraditionalPatients(device){
  const owner=await newPage('it',1280);
  const {code}=await createOwner(owner);
  const monitor=await open(await newPage('it',1024),'/#monitor-'+code+'-icu');
  const vent=await open(await newPage('it',1440),'/#'+device+'-'+code);
  const start=async(id,revision)=>{
    await owner.evaluate(key=>Regia.startCase(CASES.find(c=>c.id===key)),id);
    await monitor.waitForFunction(n=>Monitor.s.patientRevision===n,revision);
  };
  const settings=(on,fio2)=>vent.evaluate(([device,on,fio2])=>{
    const client=device==='vent'?Vent:VentEM;
    client.commit({...client.v,on,fio2,mode:'NIV',peep:5,dps:10},'test');
  },[device,on,fio2]);
  await start('f-pnx',1);
  await settings(true,21);
  await owner.waitForFunction(()=>Regia.s.vent?.on);
  await start('b-resp',2);
  await vent.waitForFunction(device=>{
    const v=device==='vent'?Vent:VentEM;
    return v.v.on&&v.v.fio2===21&&v.s.lung==='normale'&&v.s.vevt===''&&v.s.spo2===86;
  },device);
  const check=async()=>assert.deepEqual(await monitor.evaluate(()=>[Monitor.s.spo2,Monitor.s.etco2,Monitor.derived().spo2]),[86,54,86]);
  await monitor.waitForFunction(()=>Monitor.s.egaOnlyCO2===true);
  assert.deepEqual(await monitor.evaluate(()=>[Monitor.derived().etco2,Monitor.s.co2On,
    document.getElementById('kCo2').disabled,document.getElementById('vEtco2').textContent]),[null,false,true,'---']);
  await owner.waitForFunction(()=>Regia.pEls.etco2.w.hidden);
  await checkManualEga(owner);
  const pa=await owner.evaluate(()=>Regia.s.egaSamples.at(-1).results.paco2);
  assert.ok(Number.isFinite(pa));
  await openExams(owner);
  await owner.locator('#rmGasPressure').getByRole('button',{name:'mmHg'}).click();
  await owner.locator('#rmEgaTarget').selectOption('monitor');
  await owner.locator('#rmPublishEga').click();
  await monitor.waitForFunction(pa=>Monitor.s.show?.report?.results?.paco2===pa,pa);
  assert.equal(await monitor.evaluate(()=>Monitor.derived().etco2),null);
  assert.equal(await monitor.evaluate(()=>Monitor.s.show.report.units),'si-mmHg');
  const publishedGas=monitor.locator('#mvBody .dr-report').getByRole('row').filter({hasText:'PaCO₂'}).first();
  assert.equal(await publishedGas.locator('td').nth(1).innerText(),'mmHg');
  await closeAction(owner);
  await settings(true,40);
  await monitor.waitForFunction(()=>Monitor.s.spo2!==86);
  await settings(false,40);
  await owner.waitForFunction(()=>Regia.s.vent?.on===false);
  await monitor.evaluate(()=>Object.assign(Monitor.nibp,{sys:165,dia:99,map:121}));
  await start('b-resp',3);
  await owner.waitForFunction(()=>!Regia.pEls.etco2.w.hidden);
  assert.equal(await monitor.evaluate(()=>Monitor.nibp.sys),null);
  await check();
  await start('f-anafilassi',4);
  for(const [i,lung] of [[3,'asma'],[0,'normale']]){
    await owner.evaluate(i=>Regia.applyPhase(CASES.find(c=>c.id==='f-anafilassi'),i),i);
    await vent.waitForFunction(([device,lung])=>(device==='vent'?Vent:VentEM).s.lung===lung,[device,lung]);
    assert.equal(await monitor.evaluate(()=>Monitor.s.patientRevision),4);
  }
  await settings(true,30);
  await owner.waitForFunction(()=>Regia.s.vent?.on);
  let caseId='sim-ex-copd';
  if(device==='vent'){
    await tab(owner,'casi');
    const title=await owner.evaluate(()=>Regia.allCases().find(item=>item.id==='sim-ex-copd').titolo);
    const card=owner.locator('#rBuiltin .ccard').filter({has:owner.getByRole('heading',{name:title,exact:true})});
    await card.getByRole('button',{name:'Duplica e modifica'}).click();
    assert.ok(await owner.locator('#edScenarioResp-variability').isChecked());
    const choice=owner.locator('#edScenarioAutoPea');
    assert.equal(await choice.inputValue(),'manual');
    await choice.selectOption('automatic');
    await owner.locator('#edTitle').fill('BPCO test PEA');
    await owner.getByRole('button',{name:'Salva caso',exact:true}).click();
    await owner.waitForFunction(()=>Regia.myCases.some(item=>item.titolo==='BPCO test PEA'));
    caseId=await owner.evaluate(()=>Regia.myCases.find(item=>item.titolo==='BPCO test PEA').id);
    await tab(owner,'comandi');
  }
  await owner.locator('#ccScenarioMenu').selectOption(caseId);
  await owner.locator('dialog.cc-scenario-confirm button.primary').click();
  await owner.waitForFunction(()=>Regia.s.disease?.config.profile==='copd'&&Regia.s.cardioPulmonary?.muscles?.reserve>0);
  await owner.waitForFunction(()=>Number.isFinite(Regia.s.variationTime));
  await monitor.waitForFunction(()=>Number.isFinite(Monitor.s.variationTime));
  assert.equal(await owner.evaluate(()=>!!Regia.s.disease.config.autoPea),device==='vent');
  await monitor.waitForFunction(()=>Monitor.s.egaOnlyCO2===true);
  assert.equal(await monitor.evaluate(()=>Monitor.derived().etco2),null);
  await vent.waitForFunction(device=>{
    const v=device==='vent'?Vent:VentEM;
    return Number.isFinite(v.s.variationTime)&&v.s.cardioPulmonary?.mechanics?.lungInputs?.lR===22&&v.v.on;
  },device);
  await openExams(owner);
  await owner.locator('#rmDrawEga').click();
  await owner.waitForFunction(()=>Regia.s.egaSamples?.at(-1)?.source==='physiological');
  const gas=await owner.evaluate(()=>Regia.s.egaSamples.at(-1).results);
  assert.ok(gas.paco2>50&&gas.paco2<80);
  await closeAction(owner);
  assert.deepEqual(await owner.evaluate(()=>{
    const original=Regia.s.metabolism.gas.sao2;
    try{
      return [69,85].map(value=>{
        Regia.s.metabolism.gas.sao2=value;
        Regia.ccRefresh();
        return !!document.querySelector('#ccModelLimit').getClientRects().length;
      });
    }finally{Regia.s.metabolism.gas.sao2=original;Regia.ccRefresh();}
  }),[true,false]);
  for(const page of [vent,monitor,owner])await page.context().close();
  console.log(device+' traditional patients and dynamic COPD PASS');
}

try{
  if(process.env.SIMTACT_BROWSER_A1==='1'){
    for(const device of ['vent','ventem'])await checkTraditionalPatients(device);
  }else await instructorWorkflow();
  assert.deepEqual(errors,[]);
  console.log(`${target} ${browser.version()} PASS.`);
}catch(error){
  console.error(safeError(error),...errors);
  process.exitCode=1;
}finally{
  await browser.close();
}

async function instructorWorkflow(){
  const owner=await newPage('it',360);
  const reservation=await createOwner(owner);
  await checkPrivateJoin(reservation.code);
  const tabsOnly=process.env.SIMTACT_BROWSER_TABS_ONLY==='1';
  if(tabsOnly||process.env.SIMTACT_BROWSER_NARROW_MATRIX==='1')await checkNarrowTabs(reservation.link);
  if(!tabsOnly){
    await checkManualEga(owner);
    await checkScenarioPicker(owner);
    await checkWorkflow(owner,reservation);
  }
}
