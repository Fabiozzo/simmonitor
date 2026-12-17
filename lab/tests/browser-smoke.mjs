import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
const root=resolve('lab/dist');
const server=createServer(async(req,res)=>{try{const p=resolve(root,'.'+(req.url==='/'?'/index.html':new URL(req.url,'http://localhost').pathname));if(!p.startsWith(root+sep))throw Error();const b=await readFile(p);res.setHeader('Content-Type',({'.mjs':'text/javascript','.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json'})[extname(p)]??'application/octet-stream');res.end(b)}catch{res.statusCode=404;res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true});
try{
 for(const width of [1440,768,390]){
  const page=await browser.newPage({viewport:{width,height:900},acceptDownloads:true});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+server.address().port);await page.locator('#version').filter({hasText:'engine SHA-256'}).waitFor();
  await page.selectOption('#patient','sim-ex-copd');await page.selectOption('#revision','A4');await page.fill('#duration','0.5');await page.fill('#interval','5');await page.fill('#eventTime','0');await page.selectOption('#eventKind','niv');await page.click('#addEvent');await page.click('#run');
  await page.locator('#status').filter({hasText:'Complete · 7 samples'}).waitFor({timeout:60000});
  await page.fill('#filter','obs.etco2');await page.locator('#variables tr').filter({hasText:'Projected EtCO2'}).filter({hasText:'suppressed'}).waitFor();
  await page.selectOption('#units','mmHg');await page.fill('#filter','paco2');await page.locator('#variables tr').filter({hasText:'PACO2 internal'}).filter({hasText:'mmHg'}).waitFor();
  const download=page.waitForEvent('download');await page.click('#json');assert.equal((await download).suggestedFilename(),'simtact-experiment.json');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.deepEqual(errors,[]);
  await page.click('#reset');assert.equal(await page.locator('#status').innerText(),'Ready');await page.close();
 }
 console.log('Lab Chromium smoke passed: 1440, 768, 390');
}finally{await browser.close();await new Promise(r=>server.close(r))}
