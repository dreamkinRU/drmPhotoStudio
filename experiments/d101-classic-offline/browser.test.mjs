import { chromium } from 'playwright';import fs from 'node:fs/promises';import {pathToFileURL} from 'node:url';import path from 'node:path';
const dir=path.resolve('d101-evidence');await fs.mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true});const reports=[];let failed=false;
try{for(const name of ['alex_lacamoire1','johnsnow_test1','kit_with_rose','obama1']){
const ctx=await browser.newContext({offline:true,viewport:{width:1280,height:850},acceptDownloads:true});const page=await ctx.newPage(),requests=[],errors=[];page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});page.on('pageerror',e=>errors.push(String(e)));
try{await page.goto(pathToFileURL(path.resolve('experiments/d101-classic-offline/index.html')).href);
await page.locator('#photo').setInputFiles('d101-input/originals/'+name+'.jpg');
await page.locator('#cf').check();await page.locator('#lock').uncheck();
await page.locator('#run').click({timeout:20000});await page.waitForFunction(()=>['done','error'].includes(document.querySelector('#status').dataset.state),{},{timeout:90000});
const state=await page.locator('#status').getAttribute('data-state'),metrics=await page.evaluate(()=>window.d9Metrics??null);
await page.screenshot({path:dir+'/'+name+'-ui.png',fullPage:true});
let fullResolution=false;if(state==='done'){const downloadPromise=page.waitForEvent('download');await page.locator('#save').click();const download=await downloadPromise;const target=dir+'/'+name+'-D101.png';await download.saveAs(target);const png=await fs.readFile(target);const input=await page.evaluate(()=>[document.querySelector('#source').width,document.querySelector('#source').height]);fullResolution=png.readUInt32BE(16)===input[0]&&png.readUInt32BE(20)===input[1];}
const ok=state==='done'&&fullResolution&&metrics?.cf?.applied&&metrics?.ml?.applied&&requests.length===0&&errors.length===0&&metrics?.opaque>0&&metrics?.transparent>0;reports.push({name,ok,state,fullResolution,metrics,requests,errors,status:await page.locator('#status').innerText()});if(!ok)failed=true;
}catch(e){failed=true;reports.push({name,error:String(e),requests,errors});}finally{await ctx.close();}
}}finally{await browser.close();await fs.writeFile(dir+'/report.json',JSON.stringify({technicalPass:!failed,visualAcceptance:'PENDING',reports},null,2));}if(failed)process.exitCode=1;