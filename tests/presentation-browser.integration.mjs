import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const origin=new URL(process.env.SIMTACT_TEST_ORIGIN??'http://127.0.0.1:8787');
const local=origin.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(origin.hostname);
assert.ok(local||origin.origin==='https://simtact-dev-229.fabiolanzi.workers.dev');
const playwright=process.env.SIMTACT_PLAYWRIGHT_MODULE;
const {chromium}=await import(playwright?pathToFileURL(playwright):'playwright');
const binary=process.env.SIMTACT_BROWSER_BINARY;
const browser=await chromium.launch(binary?{executablePath:binary}:{});
const errors=[];
const redact=text=>String(text).replace(/[0-9a-f]{64}/g,'[redacted]');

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
  const owner=await pageAt(1366,768);
  await owner.goto(origin.href);
  await owner.locator('#btnNew').click();
  await owner.waitForFunction(()=>Sync.wsOk&&Sync.wsState&&APP_VERSION==='2.33-dev');
  const {code,generation}=await owner.evaluate(async()=>{
    const request=(type,fields)=>new Promise((resolve,reject)=>{
      const id=crypto.randomUUID();
      const receive=({data})=>{
        const reply=JSON.parse(data);
        if(reply.data?.id!==id)return;
        Sync.ws.removeEventListener('message',receive);
        if(reply.t==='history-rejected')reject(new Error(reply.data.reason));
        else resolve(reply.data);
      };
      Sync.ws.addEventListener('message',receive);
      Sync.command('history',{id,type,...fields});
    });
    const {active:generation}=await request('list');
    await request('objectives',{generation,text:'Confrontare le informazioni disponibili.'});
    await request('conclusion',{generation,text:'Conclusione sintetica per la presentazione.'});
    await request('log-add',{generation,event:{category:'help',action:'call',text:'Chiamata osservata.'}});
    await request('finish',{generation});
    return {code:Regia.code,generation};
  });
  await owner.locator('#ccUtilities').click();
  await owner.locator('#ccActionPanel .cc-menu [data-t="debrief"]').click();
  await owner.locator('#debReportOptions > summary').click();
  const invite=owner.locator('.deb-invite-host details');
  await invite.locator('summary').click();
  await invite.getByRole('button',{name:'Genera invito',exact:true}).click();
  const field=invite.locator('input[type=url]');
  await field.waitFor();
  let url=await field.inputValue();
  const stripped='#presentation-'+code+'-'+generation;
  assert.ok(new URL(url).hash.startsWith(stripped+'-'));
  assert.ok(!new URL(url).search);

  const unauthenticated=await pageAt(360,720);
  await unauthenticated.goto(new URL('/'+stripped,origin).href);
  await unauthenticated.getByText('Apri un invito valido alla presentazione.').waitFor();
  assert.equal(await unauthenticated.locator('#presentation .deb-public').count(),0);
  await unauthenticated.context().close();

  for(const [width,height,language] of [[360,720,'it'],[1366,768,'en']]){
    const guest=await pageAt(width,height,language);
    const sockets=[];
    guest.on('websocket',socket=>sockets.push(new URL(socket.url())));
    await guest.goto(url);
    const report=guest.locator('#presentation .deb-public');
    await report.getByText('Conclusione sintetica per la presentazione.').waitFor();
    assert.ok(await report.getByText('Confrontare le informazioni disponibili.').isVisible());
    assert.equal(new URL(guest.url()).hash,stripped);
    assert.ok(sockets.length===1&&sockets[0].searchParams.get('role')==='presentation');
    assert.ok(!/[0-9a-f]{64}/.test(sockets[0].href));
    assert.equal(await report.locator('input,textarea,select').count(),0);
    assert.ok(await guest.locator('#regia').isHidden());
    assert.ok(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await guest.reload();
    await report.waitFor();
    if(language==='en'){
      await guest.locator('#presentationExit').click();
      await guest.waitForURL(link=>link.hash==='');
      await guest.goBack();
      await guest.getByText('Open a valid presentation invitation.').waitFor();
      await guest.context().close();
    }else{
      await invite.getByRole('button',{name:'Revoca invito',exact:true}).click();
      await guest.getByText('Invito revocato.',{exact:true}).waitFor();
      await report.waitFor({state:'hidden'});
      assert.equal(await guest.evaluate(()=>Object.keys(sessionStorage).filter(key=>key.startsWith('simtact-presentation:')).length),0);
      await guest.context().close();
      await invite.getByRole('button',{name:'Genera invito',exact:true}).click();
      await field.waitFor();
      url=await field.inputValue();
    }
  }
  assert.deepEqual(errors,[]);
  console.log('Private presentation verified in Chromium at 360 and 1366 px, including reload, exit, revocation and no-code access.');
}catch(error){
  throw new Error(redact(error.stack??error));
}finally{
  await browser.close();
}
