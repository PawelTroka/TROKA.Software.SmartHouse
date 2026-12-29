/** Real-WebGL acceptance for the two added Brzeźno properties. Interact through
 * public controls, share links and exports; retain three actual views per site. */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,readFile,stat,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {captureSceneScreenshot} from './scene-gpu-capture.mjs';

assert.notEqual(process.env.SITES_MANAGED_LINUX_CONTAINER,'1','Run real WebGL acceptance in GitHub Actions.');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const output=path.join(root,'test-results','brzezno-properties');
const version=JSON.parse(await readFile(path.join(root,'package.json'),'utf8')).version;
const sites=[{id:'orla-1',label:'Orla 1',style:'organic-japandi',hedge:3.1},
  {id:'emilii-plater-43',label:'Emilii Plater 43',style:'portuguese-courtyard',hedge:3.7}];
for(const site of sites)site.data=JSON.parse(await readFile(path.join(root,'data',site.id+'.json'),'utf8'));
const started=Date.now(),deadline=started+900000;
const remaining=(cap=120000)=>{assert.ok(Date.now()<deadline,'Brzeźno properties acceptance exceeded fifteen minutes');return Math.max(1,Math.min(cap,deadline-Date.now()));};
const report={version,status:'running',startedAt:new Date().toISOString(),checks:[],properties:[],screenshots:[],sceneCaptures:[],errors:[],failedRequests:[]};
await mkdir(output,{recursive:true});
const save=()=>writeFile(path.join(output,'browser-report.json'),JSON.stringify({...report,elapsedMs:Date.now()-started},null,2)+'\n');
const check=async label=>{report.checks.push(label);console.log('BRZEZNO_PROPERTY_CHECK '+label);await save();};
let server,browser,page,base=process.env.BASE_URL?.replace(/\/$/,'');
const q=selector=>page.locator(selector);
const frames=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
async function diagnostics(){return q('#render-diagnostics').evaluate(node=>({...node.dataset}));}
async function ready(style,after=-1){
  await q('#loading').waitFor({state:'hidden',timeout:remaining()});
  await q('#scene-host').scrollIntoViewIfNeeded({timeout:remaining()});
  await q('#scene-host canvas').waitFor({state:'visible',timeout:remaining()});
  await page.waitForFunction(({style,after})=>{
    const d=document.querySelector('#render-diagnostics')?.dataset;
    return d?.renderer==='webgl'&&d.drawEnabled==='true'&&d.renderPending==='false'&&d.interacting==='false'&&
      Number(d.frames)>after&&Number(d.triangles)>0&&(!style||d.renderedStyle===style)&&
      Number(d.surfaceAssetsLoaded)===Number(d.surfaceAssetsRequested)&&Number(d.surfaceAssetsFailed)===0;
  },{style,after},{timeout:remaining()});
  assert.equal(await q('meta[name="application-version"]').getAttribute('content'),version);
}
async function reveal(selector){
  const field=q(selector);
  for(const detail of await field.locator('xpath=ancestor::details').all())if(await detail.getAttribute('open')===null)await detail.locator('summary').first().click({timeout:remaining()});
  await field.scrollIntoViewIfNeeded({timeout:remaining()});return field;
}
async function setChecked(selector,value){const input=await reveal(selector);await input.setChecked(value,{timeout:remaining()});await frames();assert.equal(await input.isChecked(),value);}
async function select(selector,value){const input=await reveal(selector);await input.selectOption(value,{timeout:remaining()});await frames();assert.equal(await input.inputValue(),value);}
async function style(id){const before=Number((await diagnostics()).frames),changed=await q('#designStyle').inputValue()!==id;await select('#designStyle',id);await ready(id,changed?before:-1);}
async function exported(name){
  const [download]=await Promise.all([page.waitForEvent('download',{timeout:remaining()}),q('#export').click({timeout:remaining()})]);
  const design=JSON.parse(await readFile(await download.path(),'utf8'));
  if(name)await writeFile(path.join(output,name+'.json'),JSON.stringify(design,null,2)+'\n');return design;
}
async function capture(name){
  await ready();const deadline=Date.now()+remaining();
  // Exports and night preview show a transient toast above the scene. Require
  // that overlay to finish before attributing image differences to the design.
  await page.waitForFunction(()=>{const toast=document.getElementById('toast');return !toast.classList.contains('visible')&&Number(getComputedStyle(toast).opacity)===0;},null,{timeout:Math.max(1,deadline-Date.now())});
  const file=name+'.png',buffer=await captureSceneScreenshot(page,'#scene-host canvas',
    {path:path.join(output,file),type:'png',animations:'disabled',scale:'css'},
    {label:name,deadline,captures:report.sceneCaptures,onFailure:save});
  report.screenshots.push(file);await save();return buffer;
}
async function changedPixels(a,b){
  return page.evaluate(async({a,b})=>{
    const decode=async encoded=>{const image=new Image();image.src='data:image/png;base64,'+encoded;await image.decode();const canvas=new OffscreenCanvas(image.width,image.height),context=canvas.getContext('2d');context.drawImage(image,0,0);return {w:image.width,h:image.height,p:context.getImageData(0,0,image.width,image.height).data};};
    const x=await decode(a),y=await decode(b);if(x.w!==y.w||x.h!==y.h)throw new Error('Compared viewport dimensions changed');
    let changed=0;for(let i=0;i<x.p.length;i+=4)if(Math.max(Math.abs(x.p[i]-y.p[i]),Math.abs(x.p[i+1]-y.p[i+1]),Math.abs(x.p[i+2]-y.p[i+2]))>12)changed++;
    return {changed,pixels:x.w*x.h,ratio:changed/(x.w*x.h)};
  },{a:a.toString('base64'),b:b.toString('base64')});
}
function verifyDesign(design,site){
  assert.equal(design.siteId,site.id);assert.equal(design.settings.siteId,site.id);
  assert.deepEqual(design.site.parcels,site.data.site.parcels);
  assert.deepEqual(design.site.coordinates,site.data.coordinates);
  assert.equal(design.interiors,null);assert.equal(design.seaView,null);
  assert.equal(design.settings.interiorEnabled,false);assert.equal(design.settings.basementGarageEnabled,false);assert.equal(design.settings.pavilionEnabled,false);
  assert.equal(design.settings.gardenProgram,'classic');
  assert.equal(design.costEstimate.spa.scopeId,'pool-and-jacuzzi');
  assert.deepEqual(design.costEstimate.spa.rows.map(row=>row.key),['costSpaPool','costSpaJacuzzi']);
  assert.equal(design.designChecks.conflictCount,0,JSON.stringify(design.designChecks.checks.filter(c=>c.severity==='conflict')));
  assert.ok(design.dimensions.some(d=>d.id==='plot-area'&&Math.abs(d.value-site.data.site.area)<.01));
}
async function changeProperty(id){
  await Promise.all([page.waitForURL(url=>url.searchParams.get('site')===id,{timeout:remaining()}),q('#site-select').selectOption(id,{timeout:remaining()})]);
  await ready();assert.equal(await q('#site-select').inputValue(),id);
}

if(!base){
  const publicRoot=path.join(root,'public'),types={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.woff2':'font/woff2'};
  server=createServer(async(req,res)=>{try{
    const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname),file=path.resolve(publicRoot,'.'+(pathname.endsWith('/')?pathname+'index.html':pathname));
    if(!file.startsWith(publicRoot+path.sep)||!(await stat(file)).isFile()){res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(await readFile(file));
  }catch{res.writeHead(404);res.end();}});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});base='http://127.0.0.1:'+server.address().port;
}

try{
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.GARDEN_BROWSER_EXECUTABLE||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-dev-shm-usage']});
  const context=await browser.newContext({viewport:{width:1430,height:1040},deviceScaleFactor:1,reducedMotion:'reduce'});
  page=await context.newPage();page.setDefaultTimeout(60000);
  page.on('pageerror',error=>report.errors.push(error.message));
  page.on('requestfailed',request=>report.failedRequests.push({url:request.url(),error:request.failure()?.errorText}));
  await page.goto(base+'/?site='+sites[0].id,{waitUntil:'domcontentloaded',timeout:remaining()});await ready();
  const available=await q('#site-select option').evaluateAll(options=>options.map(option=>option.value));
  assert.deepEqual(available,['sternicza-11','korzeniowskiego-40','nadmorska-17',...sites.map(site=>site.id),'jaskowa-dolina-51','kaszubska-2a']);
  await check('Property selector exposes all six independent plots');

  for(const [index,site] of sites.entries()){
    if(index)await changeProperty(site.id);
    assert.equal(await q('#property-name').innerText(),site.label.toUpperCase());
    assert.equal(await q('#compare').isDisabled(),true,'A new property cannot inherit another property\'s saved comparison');
    assert.equal(await q('#interior-open').isVisible(),false);assert.equal(await q('#interior-entry').isVisible(),false);assert.equal(await q('#interior-host').isVisible(),false);
    await select('#renderQuality','eco');await setChecked('#sceneMotion',false);await setChecked('#showDimensions',false);await style('current');
    const date=await reveal('#sun-date');await date.fill('2026-06-21',{timeout:remaining()});await date.press('Tab');
    await q('#preview-day').click({timeout:remaining()});
    await q('[data-studio-inspect="garden"]').click({timeout:remaining()});await ready('current');
    const before=await exported(site.id+'-current'),day=await capture(site.id+'-current-day');verifyDesign(before,site);
    assert.ok(before.solar.elevation>0);
    await q('button[data-mode="plan"]').click({timeout:remaining()});
    await q('#plan-host svg').waitFor({state:'visible',timeout:remaining()});
    assert.ok((await q('#plan-host svg').getAttribute('aria-label')).includes(site.label));
    const plan=await q('#plan-host').innerHTML();assert.doesNotMatch(plan,/NaN|undefined/);
    const planDesign=await exported();assert.equal(planDesign.settings.mode,'plan');verifyDesign(planDesign,site);
    await q('button[data-mode="orbit"]').click({timeout:remaining()});await q('[data-studio-inspect="garden"]').click({timeout:remaining()});await ready('current');
    await style(site.style);const renovated=await exported(site.id+'-renovated');verifyDesign(renovated,site);
    assert.deepEqual(renovated.dimensions,before.dimensions,'Changing style preserves the selected plot geometry');
    assert.equal(renovated.settings.styleHouseFinish,true);assert.ok(Number((await diagnostics()).houseRenovationParts)>0);
    const styledDay=await capture(site.id+'-'+site.style+'-day'),styleDifference=await changedPixels(day,styledDay);
    assert.ok(styleDifference.changed>100,'The renovation must visibly change the mapped house/garden');
    await q('#preview-night').click({timeout:remaining()});
    await page.waitForFunction(()=>Number(document.querySelector('#viewport')?.dataset.sunElevation)<0,null,{timeout:remaining()});
    await ready(site.style);const nightDesign=await exported(site.id+'-night');verifyDesign(nightDesign,site);assert.ok(nightDesign.solar.elevation<0);
    const night=await capture(site.id+'-'+site.style+'-night'),nightDifference=await changedPixels(styledDay,night);
    assert.ok(nightDifference.changed>100,'Night lighting must visibly change rendered pixels');
    const hedge=await reveal('#hedgeRear-value');await hedge.fill(String(site.hedge),{timeout:remaining()});await hedge.press('Tab');await frames();
    await q('#save-a').click({timeout:remaining()});
    await q('#share').click({timeout:remaining()});
    const shared=new URL(page.url()),params=new URLSearchParams(shared.hash.slice(1));assert.equal(params.get('site'),site.id);assert.equal(params.get('v'),String(nightDesign.schemaVersion));
    await page.reload({waitUntil:'domcontentloaded',timeout:remaining()});await ready(site.style);
    const reloaded=await exported(site.id+'-shared');verifyDesign(reloaded,site);assert.equal(reloaded.settings.hedgeRear,site.hedge);
    assert.equal(await q('#compare').isDisabled(),false,'Saved A belongs to this property');
    report.properties.push({id:site.id,label:site.label,parcels:site.data.site.parcels,area:site.data.site.area,style:site.style,styleDifference,nightDifference,sharedURL:shared.href,diagnostics:await diagnostics()});
    await check(site.label+': mapped plan, daytime renovation, night lighting, share reload and hidden unsupported interiors pass');
  }

  await changeProperty(sites[0].id);let restored=await exported();verifyDesign(restored,sites[0]);assert.equal(restored.settings.hedgeRear,sites[0].hedge);assert.equal(restored.settings.designStyle,sites[0].style);
  await changeProperty(sites[1].id);restored=await exported();verifyDesign(restored,sites[1]);assert.equal(restored.settings.hedgeRear,sites[1].hedge);assert.equal(restored.settings.designStyle,sites[1].style);
  await check('Switching properties restores each saved design without leaking dimensions, style or hedge settings');
  assert.deepEqual(report.errors,[],'No browser runtime errors are acceptable');report.status='passed';
}catch(error){
  report.status='failed';report.error=error.stack||String(error);process.exitCode=1;console.error(report.error);
  if(page)try{report.failure={url:page.url(),diagnostics:await diagnostics()};await page.screenshot({path:path.join(output,'failure.png'),timeout:20000});report.screenshots.push('failure.png');}catch{}
}finally{
  report.finishedAt=new Date().toISOString();await save();await browser?.close();await new Promise(resolve=>server?server.close(resolve):resolve());
}
