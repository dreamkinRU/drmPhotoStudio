import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
const dir=path.resolve('d9-evidence');await fs.mkdir(dir,{recursive:true});await fs.mkdir(dir+'/originals',{recursive:true});
const browser=await chromium.launch({headless:true});
let reports=[],failed=false;
try{
 for(const name of ['alex_lacamoire1','johnsnow_test1','kit_with_rose','obama1']){
 await fs.copyFile('d9-fixtures/'+name+'.jpg',dir+'/originals/'+name+'.jpg');
 const ctx=await browser.newContext({viewport:{width:1280,height:850},acceptDownloads:true,offline:true});
 const page=await ctx.newPage();const network=[];page.on('request',req=>{if(/^https?:/.test(req.url()))network.push(req.url());});
 const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 try{await page.goto(pathToFileURL(path.resolve('v4/index.html')).href);
 await page.locator('#photo').setInputFiles('d9-fixtures/'+name+'.jpg');
 await page.locator('#run').click({timeout:20000});
 await page.waitForFunction(()=>['done','error'].includes(document.querySelector('#status').dataset.state),{},{timeout:90000});
 const state=await page.locator('#status').getAttribute('data-state');
 const metrics=await page.evaluate(()=>window.d9Metrics??null);
 await page.screenshot({path:dir+'/'+name+'-ui.png',fullPage:true});
 if(state==='done'){const downloadPromise=page.waitForEvent('download');await page.locator('#save').click();const download=await downloadPromise;await download.saveAs(dir+'/'+name+'-D9.png');}
 const png=state==='done'?await fs.readFile(dir+'/'+name+'-D9.png'):null; const fullResolution=!!png&&png.readUInt32BE(16)===metrics?.width&&png.readUInt32BE(20)===metrics?.height; const ok=fullResolution&&state==='done'&&metrics?.transparent>0&&metrics?.opaque>0&&network.length===0&&errors.length===0;
 reports.push({name,ok,state,fullResolution,metrics,network,errors,status:await page.locator('#status').innerText()});if(!ok)failed=true;
 }catch(e){failed=true;reports.push({name,error:String(e),network,errors});}finally{await ctx.close();}
 }
}finally{await browser.close();await fs.writeFile(dir+'/report.json',JSON.stringify({technicalPass:!failed,visualAcceptance:'PENDING',reports},null,2));}
if(failed)process.exitCode=1;