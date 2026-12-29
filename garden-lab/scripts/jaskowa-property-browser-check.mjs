/** Real-WebGL acceptance for Jaśkowa Dolina 51. Public controls, exports and
 * share links must retain this mapped plot and its explicitly proposed design. */
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdir,readFile,stat,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {captureSceneScreenshot} from './scene-gpu-capture.mjs';

assert.notEqual(process.env.SITES_MANAGED_LINUX_CONTAINER,'1','Run real WebGL acceptance in GitHub Actions.');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const output=path.join(root,'test-results','jaskowa-property');
const version=JSON.parse(await readFile(path.join(root,'package.json'),'utf8')).version;
const site={id:'jaskowa-dolina-51',label:'Jaśkowa Dolina 51',style:'organic-japandi',hedge:3.4};
const reference={id:'orla-1',label:'Orla 1',style:'current',hedge:2.6};
const sopot={id:'kaszubska-2a',label:'Kaszubska 2A'};
for(const property of [site,reference,sopot])property.data=JSON.parse(await readFile(path.join(root,'data',property.id+'.json'),'utf8'));
const sourceCommit=execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
const sourceTree=execFileSync('git',['rev-parse','HEAD^{tree}'],{cwd:root,encoding:'utf8'}).trim();
const started=Date.now(),deadline=started+900000;
const remaining=(cap=120000)=>{assert.ok(Date.now()<deadline,'Jaśkowa property acceptance exceeded fifteen minutes');return Math.max(1,Math.min(cap,deadline-Date.now()));};
const report={version,sourceCommit,sourceTree,status:'running',startedAt:new Date().toISOString(),checks:[],properties:[],screenshots:[],sceneCaptures:[],overviewViews:[],errors:[],consoleErrors:[],failedRequests:[]};
await mkdir(output,{recursive:true});
const save=()=>writeFile(path.join(output,'browser-report.json'),JSON.stringify({...report,elapsedMs:Date.now()-started},null,2)+'\n');
const check=async label=>{report.checks.push(label);console.log('JASKOWA_PROPERTY_CHECK '+label);await save();};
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
async function hedge(value){const input=await reveal('#hedgeRear-value');await input.fill(String(value),{timeout:remaining()});await input.press('Tab');await frames();}
async function exported(name){
  const [download]=await Promise.all([page.waitForEvent('download',{timeout:remaining()}),q('#export').click({timeout:remaining()})]);
  const design=JSON.parse(await readFile(await download.path(),'utf8'));
  if(name)await writeFile(path.join(output,name+'.json'),JSON.stringify(design,null,2)+'\n');return design;
}
async function capture(name){
  await ready();const captureDeadline=Date.now()+remaining();
  const view=JSON.parse((await diagnostics()).cameraView),authored=site.data.site.overviewCamera;
  assert.ok(authored,'Jaśkowa must define its unobstructed overview');
  const [x,y,z]=authored.position,expected=[x,z,y];
  assert.equal(view.mode,'orbit');assert.equal(view.fov,48);assert.equal(view.position.length,3);
  for(let i=0;i<3;i++)assert.ok(Math.abs(view.position[i]-expected[i])<1e-6,'The captured public camera must use the authored overview');
  report.overviewViews.push({name,...view});
  await page.waitForFunction(()=>{const toast=document.getElementById('toast');return !toast.classList.contains('visible')&&Number(getComputedStyle(toast).opacity)===0;},null,{timeout:Math.max(1,captureDeadline-Date.now())});
  const file=name+'.png',buffer=await captureSceneScreenshot(page,'#scene-host canvas',
    {path:path.join(output,file),type:'png',animations:'disabled',scale:'css'},
    {label:name,deadline:captureDeadline,captures:report.sceneCaptures,onFailure:save});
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
function verifyDesign(design,property){
  assert.equal(design.siteId,property.id);assert.equal(design.settings.siteId,property.id);
  assert.deepEqual(design.site.parcels,property.data.site.parcels);
  assert.deepEqual(design.site.coordinates,property.data.coordinates);
  assert.deepEqual(design.site.sources,property.data.sources);
  assert.deepEqual(design.site.limitations,property.data.limitations);
  assert.equal(design.siteContext.note,property.data.site.contextNote||null);
  assert.equal(design.siteContext.watercourseStatus,property.data.site.watercourseStatus||null);
  assert.deepEqual(design.siteContext.contextParcels,(property.data.contextParcels||[]).map(({id,label,boundary,area,sourceUrl,saleScopeVerified})=>
    ({id,label,boundary,area,sourceUrl,includedInSite:false,saleScopeVerified:saleScopeVerified===true})));
  if(property.data.existingVegetation){
    assert.equal(design.existingNature.available,true);
    assert.equal(design.existingNature.count,property.data.existingVegetation.canopies.length);
    assert.deepEqual(design.existingNature.sources,property.data.existingVegetation.sources);
    assert.deepEqual(design.existingNature.limitations,property.data.existingVegetation.limitations);
  }
  assert.match(design.designPresentation.scope,/Exterior renovation concept within the mapped house envelope/);
  assert.match(design.designPresentation.scope,/floor levels and openings remain adjustable assumptions/);
  assert.equal(design.interiors,null);assert.equal(design.seaView,null);
  assert.equal(design.settings.interiorEnabled,false);assert.equal(design.settings.basementGarageEnabled,false);assert.equal(design.settings.pavilionEnabled,false);
  assert.equal(design.settings.gardenProgram,'classic');
  assert.equal(design.costEstimate.spa.scopeId,'pool-and-jacuzzi');
  assert.deepEqual(design.costEstimate.spa.rows.map(row=>row.key),['costSpaPool','costSpaJacuzzi']);
  assert.equal(design.designChecks.conflictCount,0,JSON.stringify(design.designChecks.checks.filter(c=>c.severity==='conflict')));
  const watercourse=design.designChecks.checks.find(check=>check.id==='watercourse-survey');
  if(property.data.site.watercourseStatus==='reported-unlocated'){
    assert.equal(watercourse?.severity,'verify');assert.match(watercourse.detail,/cannot establish clearance/);
    assert.match(watercourse.action,/No bridge or channel alteration is assumed/);
  }else assert.equal(watercourse,undefined,'Unverified Jaśkowa watercourse context must not leak into another property');
  assert.ok(design.dimensions.some(d=>d.id==='plot-area'&&Math.abs(d.value-property.data.site.area)<.01));
  assert.ok(design.dimensions.every(d=>Number.isFinite(d.value)&&d.value>=0));
  assert.equal(design.solar.latitude,property.data.coordinates.latitude);assert.equal(design.solar.longitude,property.data.coordinates.longitude);
  assert.ok(Number.isFinite(design.summary.blockedPercent));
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
  page.on('console',message=>{if(message.type()==='error')report.consoleErrors.push(message.text());});
  page.on('requestfailed',request=>report.failedRequests.push({url:request.url(),error:request.failure()?.errorText}));
  await page.goto(base+'/?site='+site.id,{waitUntil:'domcontentloaded',timeout:remaining()});await ready();
  const available=await q('#site-select option').evaluateAll(options=>options.map(option=>({id:option.value,label:option.textContent})));
  assert.deepEqual(available,[{id:'sternicza-11',label:'Sternicza 11'},{id:'korzeniowskiego-40',label:'Korzeniowskiego 40'},{id:'nadmorska-17',label:'Nadmorska 17'},{id:'orla-1',label:'Orla 1'},{id:'emilii-plater-43',label:'Emilii Plater 43'},{id:site.id,label:site.label},{id:'kaszubska-2a',label:'Kaszubska 2A'}]);
  assert.equal(await q('#property-name').innerText(),site.label.toUpperCase());
  assert.equal(await q('#site-context-note').isVisible(),true);assert.equal(await q('#site-context-note').innerText(),site.data.site.contextNote);
  assert.equal(await q('#compare').isDisabled(),true);
  assert.equal(await q('#interior-open').isVisible(),false);assert.equal(await q('#interior-entry').isVisible(),false);assert.equal(await q('#interior-host').isVisible(),false);
  await check('All seven distinct properties are available and Jaśkowa exposes only its documented exterior scope');

  await select('#renderQuality','eco');await setChecked('#sceneMotion',false);await setChecked('#showDimensions',false);await style('current');
  const date=await reveal('#sun-date');await date.fill('2026-06-21',{timeout:remaining()});await date.press('Tab');
  await q('#preview-day').click({timeout:remaining()});
  assert.equal(await q('#neighborhood-controls').isVisible(),true);
  assert.match(await q('#neighborhood-controls .neighborhood-heading h3').innerText(),/Jaśkowa/);
  const canopySources=q('#neighborhood-controls details');
  if(await canopySources.getAttribute('open')===null)await canopySources.locator('summary').click({timeout:remaining()});
  const sourceLinks=await q('#neighborhood-controls a:visible').evaluateAll(links=>links.map(link=>link.href));
  assert.ok(sourceLinks.some(href=>href.includes('jaskowa-dolina-51.json')),'The visible canopy source belongs to Jaśkowa');
  assert.ok(sourceLinks.every(href=>!href.includes('sternicza')),'Sternicza source evidence must not appear in the Jaśkowa panel');
  assert.doesNotMatch(await q('#neighborhood-controls').innerText(),/Around Sternicza|your reference views/);
  assert.equal(await q('#existingVegetation').isChecked(),true);
  assert.equal(await q('#existingCanopyAnalysis').isChecked(),true);
  const leafOn=await exported(site.id+'-canopy-leaf-on');verifyDesign(leafOn,site);
  assert.equal(leafOn.existingNature.shown,true);assert.equal(leafOn.existingNature.includedInAnalysis,true);
  assert.equal(leafOn.existingNature.leafOnCount,site.data.existingVegetation.canopies.length);
  await select('#existingLeafMode','winter');const leafOff=await exported(site.id+'-canopy-leaf-off');
  assert.equal(leafOff.existingNature.leafOnCount,site.data.existingVegetation.canopies.filter(canopy=>canopy.leafType==='evergreen').length);
  await setChecked('#existingCanopyAnalysis',false);const excluded=await exported();
  assert.equal(excluded.existingNature.shown,true);assert.equal(excluded.existingNature.includedInAnalysis,false);
  await setChecked('#existingVegetation',false);const hidden=await exported();
  assert.equal(hidden.existingNature.shown,false);assert.equal(hidden.existingNature.includedInAnalysis,false);
  assert.equal(await q('#existingCanopyAnalysis').isDisabled(),true);
  for(const comparison of [leafOff,excluded,hidden])assert.deepEqual(comparison.costEstimate,leafOn.costEstimate,'Measured existing canopies never add a planting purchase');
  await setChecked('#existingVegetation',true);await setChecked('#existingCanopyAnalysis',true);await select('#existingLeafMode','auto');
  await check('Measured Jaśkowa canopies expose seasonal and analysis controls without adding planting costs or cross-property evidence');
  await q('[data-studio-inspect="garden"]').click({timeout:remaining()});await ready('current');
  const before=await exported(site.id+'-current'),day=await capture(site.id+'-current-day');verifyDesign(before,site);
  assert.ok(before.solar.elevation>0);
  await q('button[data-mode="plan"]').click({timeout:remaining()});
  await q('#plan-host svg').waitFor({state:'visible',timeout:remaining()});
  assert.ok((await q('#plan-host svg').getAttribute('aria-label')).includes(site.label));
  const plan=await q('#plan-host svg').evaluate(svg=>svg.outerHTML);assert.doesNotMatch(plan,/NaN|undefined/);
  assert.equal(await q('#plan-host [data-context-parcel="226101_1.0041.492/1"]').count(),1);
  await writeFile(path.join(output,site.id+'-plan.svg'),plan+'\n');
  const planDesign=await exported(site.id+'-plan');assert.equal(planDesign.settings.mode,'plan');verifyDesign(planDesign,site);
  await check('The mapped Jaśkowa parcel, native solar coordinates, plan, dimensions and proposed budget survive public export');

  await q('button[data-mode="orbit"]').click({timeout:remaining()});await q('[data-studio-inspect="garden"]').click({timeout:remaining()});await ready('current');
  await style(site.style);const renovated=await exported(site.id+'-renovated');verifyDesign(renovated,site);
  assert.deepEqual(renovated.dimensions,before.dimensions,'Changing style preserves the mapped plot geometry');
  assert.equal(renovated.settings.styleHouseFinish,true);assert.ok(Number((await diagnostics()).houseRenovationParts)>0);
  const styledDay=await capture(site.id+'-'+site.style+'-day'),styleDifference=await changedPixels(day,styledDay);
  assert.ok(styleDifference.changed>100,'The renovation must visibly change the mapped house/garden');
  await q('#preview-night').click({timeout:remaining()});
  await page.waitForFunction(()=>Number(document.querySelector('#viewport')?.dataset.sunElevation)<0,null,{timeout:remaining()});
  await ready(site.style);const nightDesign=await exported(site.id+'-night');verifyDesign(nightDesign,site);assert.ok(nightDesign.solar.elevation<0);
  const night=await capture(site.id+'-'+site.style+'-night'),nightDifference=await changedPixels(styledDay,night);
  assert.ok(nightDifference.changed>100,'Night lighting must visibly change rendered pixels');
  await check('GPU-fenced daytime renovation and night captures show actual pixel changes while source geometry and limitations stay intact');

  await hedge(site.hedge);await q('#save-a').click({timeout:remaining()});await q('#share').click({timeout:remaining()});
  const shared=new URL(page.url()),params=new URLSearchParams(shared.hash.slice(1));assert.equal(params.get('site'),site.id);assert.equal(params.get('v'),String(nightDesign.schemaVersion));
  await page.reload({waitUntil:'domcontentloaded',timeout:remaining()});await ready(site.style);
  const reloaded=await exported(site.id+'-shared');verifyDesign(reloaded,site);assert.equal(reloaded.settings.hedgeRear,site.hedge);
  assert.equal(await q('#compare').isDisabled(),false,'Saved A belongs to Jaśkowa');
  await changeProperty(reference.id);const other=await exported();verifyDesign(other,reference);
  assert.equal(await q('#site-context-note').isVisible(),false,'Jaśkowa stream context must not remain visible on Orla');
  assert.equal(await q('#compare').isDisabled(),true,'Jaśkowa saved A must not become Orla saved A');
  assert.notDeepEqual(other.site.parcels,reloaded.site.parcels);assert.notDeepEqual(other.site.coordinates,reloaded.site.coordinates);
  assert.notEqual(other.settings.hedgeRear,site.hedge);
  await style(reference.style);await hedge(reference.hedge);await q('#save-a').click({timeout:remaining()});
  await changeProperty(site.id);const restored=await exported();verifyDesign(restored,site);
  assert.equal(restored.settings.hedgeRear,site.hedge);assert.equal(restored.settings.designStyle,site.style);
  assert.deepEqual(restored.dimensions,reloaded.dimensions);assert.equal(await q('#compare').isDisabled(),false);
  await changeProperty(reference.id);const referenceRestored=await exported();verifyDesign(referenceRestored,reference);
  assert.equal(referenceRestored.settings.hedgeRear,reference.hedge);assert.equal(referenceRestored.settings.designStyle,reference.style);
  assert.equal(await q('#compare').isDisabled(),false);
  await page.goto(base+'/?site='+reference.id+shared.hash,{waitUntil:'domcontentloaded',timeout:remaining()});await ready(site.style);
  const preferred=await exported();verifyDesign(preferred,site);assert.equal(await q('#site-select').inputValue(),site.id);assert.equal(preferred.settings.hedgeRear,site.hedge);
  await check('Independent Jaśkowa and Orla designs and comparisons restore after switching; the explicit shared property wins over another query');

  await changeProperty(sopot.id);
  const exterior=await exported();verifyDesign(exterior,sopot);
  assert.equal(await q('#location-label').innerText(),'Sopot · Kamienny Potok');
  assert.equal(await q('#compare').isDisabled(),true);
  assert.equal(await q('#interior-open').isVisible(),false);
  assert.equal(await q('#gdansk-planning').getAttribute('hidden')!==null,true);
  assert.deepEqual(exterior.siteContext.gardenTraces,sopot.data.site.gardenTraces);
  assert.equal(exterior.existingNature.count,29);
  await q('[data-mode="plan"]').click({timeout:remaining()});
  await q('[data-garden-trace="pond"]').waitFor({state:'attached',timeout:remaining()});
  assert.equal(await q('[data-garden-trace="gazebo"]').count(),1);
  await check('Kaszubska opens with Sopot geometry, an independent design, plan traces and site-specific planning guidance');

  report.properties.push({id:site.id,label:site.label,parcels:site.data.site.parcels,area:site.data.site.area,style:site.style,styleDifference,nightDifference,sharedURL:shared.href,diagnostics:await diagnostics()});
  assert.deepEqual(report.errors,[],'No browser runtime errors are acceptable');
  assert.deepEqual(report.consoleErrors,[],'No browser console errors are acceptable');
  assert.deepEqual(report.failedRequests,[],'All requested application resources must load');
  report.status='passed';
}catch(error){
  report.status='failed';report.error=error.stack||String(error);process.exitCode=1;console.error(report.error);
  if(page)try{report.failure={url:page.url(),diagnostics:await diagnostics()};await page.screenshot({path:path.join(output,'failure.png'),timeout:20000});report.screenshots.push('failure.png');}catch{}
}finally{
  report.finishedAt=new Date().toISOString();await save();await browser?.close();await new Promise(resolve=>server?server.close(resolve):resolve());
}
