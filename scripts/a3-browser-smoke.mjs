// Real Chromium, isolated local DEV Worker. No production credentials or data.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
const origin=process.env.SIMTACT_SMOKE_ORIGIN??'http://127.0.0.1:8787';
const browser=await chromium.launch({headless:true});
const report=[],errors=[];
mkdirSync('a3-browser',{recursive:true});
try{
  for(const width of [360,768,1440]){
    const context=await browser.newContext({viewport:{width,height:width===1440?900:800}});
    const page=await context.newPage();
    const watch=(p,role)=>p.on('pageerror',e=>errors.push({width,role,message:e.message}));
    watch(page,'regia');
    await page.goto(origin);
    await page.locator('#btnNew').waitFor({state:'visible'});
    await page.locator('#btnNew').click();
    await page.waitForURL(/#regia-\d{4}$/);
    await page.locator('#regia').waitFor({state:'visible'});
    const code=page.url().match(/#regia-(\d{4})$/)[1];
    await page.waitForFunction(()=>Sync.wsOk&&Regia.s);
    const frames=[];
    const devices=[];
    for(const [route,selector] of [['monitor-'+code+'-icu','#monitor'],['vent-'+code,'#vent'],['ventem-'+code,'#vent']]){
      const device=await context.newPage();watch(device,route.split('-')[0]);devices.push(device);
      device.on('websocket',ws=>ws.on('framereceived',f=>{try{const data=JSON.parse(f.payload.toString());if(data.t==='init'||data.t==='state')frames.push({route,type:data.t,hr:data.data?.hr});}catch{}}));
      await device.goto(origin+'/#'+route);
      await device.locator(selector).waitFor({state:'visible'});
      // Device overlays require a genuine browser gesture.
      for(const id of ['#mStartBtn','#vStartBtn','#eStartBtn']){
        const button=device.locator(id);if(await button.isVisible())await button.click();
      }
      await device.screenshot({path:'a3-browser/'+width+'-'+route.split('-')[0]+'.png'});
    }
    await page.screenshot({path:'a3-browser/'+width+'-regia.png'});
    const deadline=Date.now()+15000;
    while(Date.now()<deadline&&!devices.every((_,i)=>frames.some(f=>f.route.startsWith(['monitor-','vent-','ventem-'][i]))))await page.waitForTimeout(200);
    assert.ok(devices.every((_,i)=>frames.some(f=>f.route.startsWith(['monitor-','vent-','ventem-'][i]))),'Missing device initial/state frame');
    // Drive the same instructor edit path as the vital control, then verify
    // the authoritative server update reached each independent device.
    const edited=frames.length;
    await page.evaluate(()=>Regia.set({hr:89}));
    const editDeadline=Date.now()+15000;
    while(Date.now()<editDeadline&&!devices.every((_,i)=>frames.slice(edited).some(f=>f.route.startsWith(['monitor-','vent-','ventem-'][i])&&f.hr===89)))await page.waitForTimeout(200);
    assert.ok(devices.every((_,i)=>frames.slice(edited).some(f=>f.route.startsWith(['monitor-','vent-','ventem-'][i])&&f.hr===89)),'Instructor edit did not reach all devices');
    // Reload the ICU client and confirm reconnect to the same room.
    const before=frames.length;
    await devices[0].reload();
    const reconnect=Date.now()+15000;
    while(Date.now()<reconnect&&!frames.slice(before).some(f=>f.route.startsWith('monitor-')))await page.waitForTimeout(200);
    assert.ok(frames.slice(before).some(f=>f.route.startsWith('monitor-')),'Monitor reconnect failed');
    report.push({width,roles:4,initialFrames:frames.length,monitorReconnect:true,manualHRPropagation:true});
    await context.close();
  }
  assert.deepEqual(errors,[]);
}finally{
  writeFileSync('a3-browser/report.json',JSON.stringify({report,errors},null,2));
  await browser.close();
}
