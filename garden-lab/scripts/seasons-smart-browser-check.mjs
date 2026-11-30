/** Visible-control acceptance for selected-date seasons and coordinated smart
 * lighting. Run on CI with Chromium WebGL; no app-private state is mutated. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,readFile,stat,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {captureSceneScreenshot} from './scene-gpu-capture.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),output=path.join(root,'test-results','seasons-smart');
const version=JSON.parse(await readFile(path.join(root,'package.json'),'utf8')).version;
const report={version,status:'running',startedAt:new Date().toISOString(),checks:[],scenarios:[],screenshots:[],sceneCaptures:[]};
const errors=[];let server,browser,page,baseURL=process.env.BASE_URL?.replace(/\/$/,'');
await mkdir(output,{recursive:true});
const save=()=>writeFile(path.join(output,'browser-report.json'),JSON.stringify({...report,pageErrors:errors},null,2)+'\n');
const check=async label=>{report.checks.push(label);console.log('SEASONS_SMART_CHECK '+label);await save();};
if(!baseURL){
  const publicRoot=path.join(root,'public'),types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.woff2':'font/woff2'};
  server=createServer(async(req,res)=>{try{const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname),file=path.resolve(publicRoot,'.'+(pathname.endsWith('/')?pathname+'index.html':pathname));
    if(!file.startsWith(publicRoot+path.sep)||!(await stat(file)).isFile()){res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(await readFile(file));
  }catch{res.writeHead(404);res.end();}});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});baseURL='http://127.0.0.1:'+server.address().port;
}
const frames=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
async function reveal(selector){const field=page.locator(selector);for(const detail of await field.locator('xpath=ancestor::details').all())if(await detail.getAttribute('open')===null)await detail.locator('summary').first().click();await field.scrollIntoViewIfNeeded();return field;}
async function checked(id,value){const input=await reveal('#'+id);await input.setChecked(value);await frames();assert.equal(await input.isChecked(),value);}
async function select(id,value){const input=await reveal('#'+id);await input.selectOption(value);await frames();assert.equal(await input.inputValue(),value);}
async function number(id,value){const input=await reveal('#'+id+'-value');await input.fill(String(value));await input.press('Tab');await frames();assert.equal(Number(await input.inputValue()),value);}
async function diagnostics(){return page.locator('#render-diagnostics').evaluate(node=>({season:JSON.parse(node.dataset.seasonalEffects||'null'),smart:JSON.parse(node.dataset.smartLighting||'null'),motion:node.dataset.motionActive==='true',frames:Number(node.dataset.frames)}));}
async function awaitState(predicate,arg){
  const deadline=Date.now()+60000,remaining=()=>Math.max(1,deadline-Date.now());
  // Revealing the lighting controls scrolls the scene offscreen, where drawing
  // deliberately pauses. Return to the public viewport before waiting for its
  // rendered diagnostics; scrolling and the state wait share the same deadline.
  await page.locator('#scene-host').scrollIntoViewIfNeeded({timeout:remaining()});
  await page.waitForFunction(({source,arg})=>{const d=document.querySelector('#render-diagnostics')?.dataset;if(!d)return false;const value={season:JSON.parse(d.seasonalEffects||'null'),smart:JSON.parse(d.smartLighting||'null'),motion:d.motionActive==='true'};return Function('value','arg','return ('+source+')(value,arg)')(value,arg);},{source:predicate.toString(),arg},{timeout:remaining()});return diagnostics();
}
async function capture(name,selector='#scene-host'){
  const file=name+'.png';await page.locator(selector).scrollIntoViewIfNeeded({timeout:120000});await frames();
  const options={path:path.join(output,file),type:'png',animations:'disabled',scale:'css'};
  // The shared capture helper fences #scene-host specifically. The dedicated
  // interior has a separate context and its own completed-frame readout.
  const buffer=selector==='#scene-host'?await captureSceneScreenshot(page,selector,options,{label:name,deadline:Date.now()+120000,captures:report.sceneCaptures,onFailure:save}):await page.locator(selector).screenshot({...options,timeout:120000});
  report.screenshots.push(file);await save();return buffer;
}
async function changedPixels(a,b){return page.evaluate(async({a,b})=>{
  const decode=async encoded=>{const image=new Image();image.src='data:image/png;base64,'+encoded;await image.decode();const canvas=new OffscreenCanvas(image.width,image.height),ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);return {w:image.width,h:image.height,p:ctx.getImageData(0,0,image.width,image.height).data};};
  const x=await decode(a),y=await decode(b);if(x.w!==y.w||x.h!==y.h)throw new Error('Compared viewport dimensions changed');let changed=0;for(let i=0;i<x.p.length;i+=4)if(Math.max(Math.abs(x.p[i]-y.p[i]),Math.abs(x.p[i+1]-y.p[i+1]),Math.abs(x.p[i+2]-y.p[i+2]))>12)changed++;return {changed,pixels:x.w*x.h,ratio:changed/(x.w*x.h)};
},{a:a.toString('base64'),b:b.toString('base64')});}
async function date(value){const field=await reveal('#sun-date');await field.fill(value);await field.press('Tab');await frames();}
async function time(value){const field=await reveal('#sun-time');await field.fill(value);await field.press('Tab');await frames();}

try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.GARDEN_BROWSER_EXECUTABLE||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-dev-shm-usage']});
  const context=await browser.newContext({viewport:{width:1430,height:1040},deviceScaleFactor:1,reducedMotion:'reduce'});page=await context.newPage();page.setDefaultTimeout(60000);page.on('pageerror',error=>errors.push(error.message));
  await page.goto(baseURL+'/?site=sternicza-11',{waitUntil:'domcontentloaded',timeout:60000});await page.locator('#loading').waitFor({state:'hidden',timeout:90000});await page.locator('#scene-host canvas').waitFor({state:'visible',timeout:90000});
  assert.equal(await page.locator('meta[name="application-version"]').getAttribute('content'),version);
  await select('renderQuality','eco');await checked('sceneMotion',false);await checked('showDimensions',false);
  await page.locator('#style-open').click();await page.locator('#style-dialog').waitFor({state:'visible'});
  await page.locator('[data-style-id="hidden-bali"]').click();await page.locator('#style-dialog').waitFor({state:'hidden'});
  assert.equal(await page.locator('#designStyle').inputValue(),'hidden-bali');
  await page.locator('[data-studio-inspect="garden"]').click();
  await page.waitForFunction(()=>{const d=document.querySelector('#render-diagnostics')?.dataset;return d?.renderer==='webgl'&&Number(d.frames)>0&&Number(d.surfaceAssetsLoaded)+Number(d.surfaceAssetsFailed)===Number(d.surfaceAssetsRequested);},null,{timeout:90000});
  assert.equal(await page.locator('#render-diagnostics').getAttribute('data-surface-assets-failed'),'0');
  await checked('seasonalEffects',true);await checked('winterSnow',true);await checked('smartLightsEnabled',true);
  const peak=await reveal('[data-sun-season="01-15"]');await peak.click();await time('12:00');
  let state=await awaitState(v=>v.season?.season==='winter'&&v.season.snow===1&&v.season.groundCells>0&&v.season.roofTriangles>0&&!v.motion);
  assert.ok(state.season.snowflakes<=128);assert.equal(state.season.snowfallActive,false);assert.equal(state.season.analysisGeometryChanged,false);
  const winter=await capture('peak-winter-noon');report.scenarios.push({id:'winter',diagnostics:state});
  await checked('winterSnow',false);await awaitState(v=>v.season?.snow===0&&v.season.groundCells===0&&v.season.roofTriangles===0);
  const bare=await capture('winter-snow-disabled'),snowPixels=await changedPixels(winter,bare);assert.ok(snowPixels.changed>500,'Snow must visibly change the rendered ground/roof');report.scenarios.push({id:'snow-toggle',pixels:snowPixels});
  await check('Peak-winter snow changes real pixels, follows the selected date, respects the bounded budget and stops falling with motion off');
  const year=(await page.locator('#sun-date').inputValue()).slice(0,4);await date(year+'-10-10');state=await awaitState(v=>v.season?.season==='autumn'&&v.season.seasonalAccents>0&&v.season.snow===0);await capture('autumn-day');report.scenarios.push({id:'autumn',diagnostics:state});
  await date(year+'-04-20');state=await awaitState(v=>v.season?.season==='spring'&&v.season.seasonalAccents>0);await capture('spring-day');report.scenarios.push({id:'spring',diagnostics:state});
  await check('Spring and autumn expose their own rendered seasonal accents without enabling snow');
  await date(year+'-06-21');await time('23:30');await select('smartLightScene','warm');await number('smartInteriorIntensity',70);await number('smartExteriorIntensity',60);
  state=await awaitState(v=>v.smart?.state?.scene==='warm'&&v.smart.state.activation===1&&Math.abs(v.smart.state.interiorStrength-.7)<1e-8&&Math.abs(v.smart.state.exteriorStrength-.6)<1e-8);
  assert.ok(state.smart.exterior.eavesNodes>20);assert.ok(state.smart.exterior.additionalLights<=2);assert.equal(state.smart.exterior.shadowMaps,0);assert.ok(state.smart.interior.interiorFixtures>20);assert.ok(state.smart.interior.pointLights<=5);
  const warm=await capture('warm-summer-night');report.scenarios.push({id:'warm',diagnostics:state});
  await select('smartLightScene','cinema');state=await awaitState(v=>v.smart?.state?.scene==='cinema'&&v.smart.state.interiorStrength<.2);const cinema=await capture('cinema-summer-night'),cinemaPixels=await changedPixels(warm,cinema);assert.ok(cinemaPixels.changed>150,'Cinema must alter the actual light output');report.scenarios.push({id:'cinema',diagnostics:state,pixels:cinemaPixels});
  await select('smartLightScene','party');state=await awaitState(v=>v.smart?.state?.scene==='party'&&v.smart.state.phase===0&&!v.smart.state.dynamic&&!v.motion);const party=await capture('jacuzzi-party-night'),partyPixels=await changedPixels(cinema,party);assert.ok(partyPixels.changed>150,'Party colours must change the actual rendered scene');report.scenarios.push({id:'party',diagnostics:state,pixels:partyPixels});
  await check('Warm, cinema and party modes produce distinct rendered night scenes; reduced motion and scene-motion off keep the party phase fixed');
  await select('smartLightScene','warm');await number('smartInteriorIntensity',0);state=await awaitState(v=>v.smart?.state?.interiorStrength===0&&Math.abs(v.smart.state.exteriorStrength-.6)<1e-8);report.scenarios.push({id:'interior-off-exterior-on',diagnostics:state});
  await number('smartInteriorIntensity',70);await number('smartExteriorIntensity',0);state=await awaitState(v=>v.smart?.state?.exteriorStrength===0&&Math.abs(v.smart.state.interiorStrength-.7)<1e-8);report.scenarios.push({id:'exterior-off-interior-on',diagnostics:state});
  await number('smartExteriorIntensity',60);await checked('nightGardenLights',false);state=await awaitState(v=>v.smart?.state?.enabled&&Math.abs(v.smart.state.interiorStrength-.7)<1e-8);report.scenarios.push({id:'legacy-garden-off',diagnostics:state});await checked('nightGardenLights',true);
  await check('Interior and exterior smart dimmers are independent, including when legacy garden lights are disabled');
  await page.locator('#interior-open').click();await page.locator('#interior-host').waitFor({state:'visible'});await page.locator('#interior-host [data-iw="floor"]').selectOption('ground');await page.locator('#interior-host [data-view="dollhouse"]').click();
  await page.waitForFunction(()=>{const scene=document.querySelector('#interior-host')?.getInteriorDiagnostics?.().scene;return scene?.available&&scene.frames>0&&scene.smartLighting?.enabled;},null,{timeout:90000});
  const interior=await page.locator('#interior-host').evaluate(h=>h.getInteriorDiagnostics().scene);assert.ok(interior.smartLighting.coveRuns>0&&interior.smartLighting.cabinetRuns>0);assert.ok(interior.smartLighting.pointLights<=3);await capture('interior-warm-night','#interior-host [data-iw="canvas"]');report.scenarios.push({id:'interior-warm',diagnostics:interior});
  await check('The dedicated interior renderer includes the cove and kitchen fixtures and a bounded three-source task-light pool');
  assert.deepEqual(errors,[],'No browser runtime errors are acceptable');report.status='passed';
}catch(error){report.status='failed';report.error=error.stack||String(error);process.exitCode=1;console.error(report.error);try{report.failure=await diagnostics();await page.screenshot({path:path.join(output,'failure.png'),timeout:20000});report.screenshots.push('failure.png');}catch{}}
finally{report.finishedAt=new Date().toISOString();await save();await browser?.close();await new Promise(resolve=>server?server.close(resolve):resolve());}
