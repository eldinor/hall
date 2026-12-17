import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs';

const browser=await chromium.launch({channel:'chromium',headless:true,args:['--enable-unsafe-webgpu','--use-angle=d3d11','--ignore-gpu-blocklist']});
const url=process.env.HALL_URL||'http://127.0.0.1:5173/';
const results=[];
try{
 for(const backend of ['webgpu','webgl'])for(const failFrame of [false,true]){
  // Every run has empty HTTP cache, shader cache, cookies and saved preferences.
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  const page=await context.newPage(),errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(backend=>{if(backend==='webgl')localStorage.setItem('exalted-renderer-v1','webgl')},backend);
  await page.route('https://discord.com/api/**',route=>route.fulfill({json:{id:'1563369754108895284',name:'Exalted',channels:[],members:[],presence_count:0}}));
  let releaseTexture;
  const textureGate=new Promise(resolve=>releaseTexture=resolve);
  await page.route('**/materials/limestone/2048/albedo.webp',async route=>{await textureGate;await route.continue()});
  let delayedShaders=0;
  await page.route(/(?:geometry|pbr|ssao|kernelBlur|bloom|imageProcessing)[^/]*\.js(?:\?.*)?$/,async route=>{
   delayedShaders++;
   await new Promise(resolve=>setTimeout(resolve,300));
   await route.continue();
  });
  try{
   await page.goto(url,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>window.hall,null,{timeout:120000});
   assert.equal(await page.evaluate(()=>hall.rendererInfo.activeBackend),backend);
   await page.waitForTimeout(500);
   assert.equal(await page.evaluate(()=>hall.scene.getFrameId()),0,'Must not render incomplete startup resources');
   assert.equal(await page.evaluate(()=>document.documentElement.dataset.appState),'loading');
   if(failFrame)await page.evaluate(()=>{hall.scene.render=()=>{throw Error('Injected first-frame failure')}});
   releaseTexture();
   await page.waitForFunction(()=>['ready','error'].includes(document.documentElement.dataset.appState),null,{timeout:120000});
   assert.equal(await page.evaluate(()=>document.documentElement.dataset.appState),failFrame?'error':'ready');
   if(failFrame){
    assert.equal(await page.locator('#error').isVisible(),true);
    assert.equal(await page.evaluate(()=>hall.engine._activeRenderLoops.length),0);
   }else{
    assert.ok(await page.evaluate(()=>hall.scene.getFrameId())>0);
    const first=await page.evaluate(()=>hall.scene.getFrameId());
    await page.waitForFunction(first=>hall.scene.getFrameId()>first,first);
    assert.deepEqual(errors,[]);
    assert.ok(delayedShaders>0,'Shader-loading delay must be exercised');
   }
   results.push({backend,failFrame,delayedShaders,state:await page.evaluate(()=>document.documentElement.dataset.appState)});
  }finally{releaseTexture();await context.close()}
 }
 console.log(JSON.stringify(results,null,2));
}finally{
 fs.mkdirSync('outputs/visual/loading',{recursive:true});
 fs.writeFileSync('outputs/visual/loading/cold-start.json',JSON.stringify(results,null,2));
 await browser.close();
}
