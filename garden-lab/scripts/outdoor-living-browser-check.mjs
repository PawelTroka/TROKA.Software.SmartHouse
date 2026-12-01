// Bounded, real-WebGL acceptance for the schema-38 owner feedback. Run in CI:
// this deliberately checks one renovation, three cinema layouts and one custom
// finish round trip, rather than repeating the full style catalogue sweep.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

assert.notEqual(process.env.SITES_MANAGED_LINUX_CONTAINER,'1','Run real-WebGL browser acceptance in GitHub Actions.');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const output=path.join(root,'test-results','outdoor-living');
await mkdir(output,{recursive:true});
const started=Date.now(),deadline=started+540000;
const remaining=()=>{assert.ok(Date.now()<deadline,'Outdoor-living acceptance exceeded nine minutes');return Math.max(1,Math.min(90000,deadline-Date.now()));};
const report={version:JSON.parse(await readFile(path.join(root,'package.json'),'utf8')).version,status:'running',checks:[],layouts:[],snapshots:[],screenshots:[],errors:[]};
const save=()=>writeFile(path.join(output,'browser-report.json'),JSON.stringify({...report,elapsedMs:Date.now()-started},null,2));
const check=async message=>{report.checks.push(message);console.log('OUTDOOR_LIVING_CHECK '+message);await save();};
const near=(a,b,message)=>assert.ok(Math.abs(a-b)<1e-5,`${message}: ${a} versus ${b}`);
const overlap=(a,b)=>a.x<b.x+b.width-1e-7&&a.x+a.width>b.x+1e-7&&a.y<b.y+b.length-1e-7&&a.y+a.length>b.y+1e-7;
let browser,page,server;
const q=selector=>page.locator(selector);
const frames=async()=>Number(await q('#render-diagnostics').getAttribute('data-frames')||0);
async function diagnostics(){
  return q('#render-diagnostics').evaluate(el=>{
    const result={...el.dataset};
    for(const key of ['boundaryFence','terraceCover','terraceAudio','terraceLiving','livingCinema','luxuryKitchen'])result[key]=JSON.parse(result[key]||'null');
    return result;
  });
}
async function ready({style='hidden-bali',after=-1,finish=null}={}){
  await q('#scene-host').scrollIntoViewIfNeeded({timeout:remaining()});
  await page.waitForFunction(({style,after,finish})=>{
    const d=document.querySelector('#render-diagnostics')?.dataset;
    if(!(d?.renderer==='webgl'&&d.renderedStyle===style&&d.drawEnabled==='true'&&d.renderPending==='false'&&d.interacting==='false'&&Number(d.frames)>after&&Number(d.triangles)>0&&Number(d.surfaceAssetsRequested)>0&&d.surfaceAssetsLoaded===d.surfaceAssetsRequested&&Number(d.surfaceAssetsFailed)===0))return false;
    if(!finish)return true;
    const fence=JSON.parse(d.boundaryFence||'null');
    return fence?.materials?.some(m=>m.finish?.material===finish.material&&m.finish?.color===finish.color&&m.finish?.texture===finish.texture&&m.color?.toLowerCase()===finish.color);
  },{style,after,finish},{timeout:remaining()});
}
async function exportDesign(name){
  const [download]=await Promise.all([page.waitForEvent('download',{timeout:remaining()}),q('#export').click({timeout:remaining()})]);
  const design=JSON.parse(await readFile(await download.path(),'utf8'));
  if(name)await writeFile(path.join(output,name+'.json'),JSON.stringify(design,null,2));
  return design;
}
async function snapshot(name){const d=await diagnostics();report.snapshots.push({name,diagnostics:d});await save();return d;}
async function screenshot(name,selector='#scene-host'){
  await q(selector).scrollIntoViewIfNeeded({timeout:remaining()});
  await q(selector).screenshot({path:path.join(output,name+'.png'),scale:'css',animations:'disabled',timeout:remaining()});
  report.screenshots.push(name+'.png');await save();
}
async function changeLayout(id){
  const before=await frames();
  if(await q('#home-controls').getAttribute('open')===null)await q('#home-controls > summary').click({timeout:remaining()});
  await q('#livingCinemaLayout').selectOption(id,{timeout:remaining()});
  await q('#home-controls > summary').click({timeout:remaining()});
  await ready({after:before});
}
function checkCinema(design,rendered,id,count){
  const plan=design.interiors.floors.ground,cinema=plan.livingCinema;
  assert.equal(design.settings.livingCinemaLayout,id);assert.equal(cinema.id,id);
  const channels=cinema.fixtures.filter(f=>f.channel),mounted=channels.filter(f=>f.wallId);
  assert.equal(channels.length,13);assert.equal(mounted.length,count);assert.equal(cinema.audio.onWallSurroundCount,count);
  for(const speaker of mounted){
    const wall=plan.walls.find(w=>w.id===speaker.wallId);assert.ok(wall,'The mounting wall exists in the rendered floor plan');
    assert.notEqual(wall.id,'garden-hst');assert.equal(speaker.mounting,'wall');
    const bottom=speaker.mountHeight-speaker.height/2,top=speaker.mountHeight+speaker.height/2;
    for(const opening of wall.openings){
      const intersects=speaker.wallOffset+.15>opening.offset&&speaker.wallOffset-.15<opening.offset+opening.width&&top+.05>(opening.sill||0)&&bottom-.05<(opening.sill||0)+opening.height;
      assert.equal(intersects,false,`${id} ${speaker.channel} must clear ${wall.id} opening`);
    }
  }
  assert.equal(rendered.livingCinema.id,id);assert.equal(rendered.livingCinema.channels.filter(f=>f.wallId).length,count);
  report.layouts.push({id,wallMounted:mounted,rendered:rendered.livingCinema});
}
function checkOutdoor(design,rendered){
  assert.equal(design.schemaVersion,39);
  for(const key of ['terraceLivingLayout','supportedTerraceCover','terraceAudioEnabled','alcoholFreeKitchen','onWallSurrounds','metalPalisadeFence'])assert.equal(design.settings[key],true,key);
  const cover=design.terraceCover,layout=design.gardenLayout.terraceLiving;
  assert.equal(cover.supportSystem,'two-corner-columns');assert.equal(cover.supports.length,2);
  assert.ok(!cover.assumptions.some(s=>/column-free|no freestanding columns/i.test(s)));
  assert.equal(rendered.terraceCover.supports.length,2);assert.equal(rendered.terraceCover.beams,1);
  for(const support of cover.supports){
    near(support.x1-support.x0,.18,'Slim column width');near(support.y1-support.y0,.18,'Slim column depth');
    const mesh=rendered.terraceCover.supports.find(s=>s.id===support.id);assert.ok(mesh,'Actual support mesh '+support.id);
    assert.ok(mesh.dimensions.every(v=>v>0),'Support has physical dimensions');
  }
  const devices=cover.audio.speakers;assert.equal(devices.length,4);assert.equal(rendered.terraceAudio.devices.length,4);
  for(const device of devices){
    const mesh=rendered.terraceAudio.devices.find(s=>s.id===device.id);assert.ok(mesh?.meshes>0,'Actual speaker meshes '+device.id);
    assert.deepEqual(mesh.target,device.target);
    if(device.kind==='post'){
      assert.ok(cover.supports.some(s=>s.id===device.supportId));assert.equal(mesh.supportId,device.supportId);
      assert.ok(mesh.aimDot>.999,'Speaker front aims at the jacuzzi listener');
    }else{
      assert.ok(device.position[0]-device.radius>=cover.bounds.x0&&device.position[0]+device.radius<=cover.bounds.x1);
      assert.ok(device.position[1]-device.radius>=cover.bounds.y0&&device.position[1]+device.radius<=cover.bounds.y1);
      assert.ok(device.position[2]<cover.undersideZ);
    }
  }
  const beds=layout.items.filter(f=>f.kind==='lounger'),dining=layout.items.find(f=>f.kind==='dining');
  assert.equal(beds.length,2);assert.ok(beds.every(f=>f.side==='left'));assert.equal(dining.side,'right');assert.equal(dining.seats,6);
  near(beds[0].y,beds[1].y,'Sunbed heads align');assert.equal(beds[0].back,beds[1].back);
  assert.ok(beds.every(f=>f.x>dining.x+dining.width),'Left is high x when looking from the house');
  for(const item of layout.items)for(const clearance of layout.clearances)assert.equal(overlap(item,clearance),false,item.id+' clears '+clearance.id);
  assert.deepEqual(layout.warnings,[]);
  const actual=rendered.terraceLiving.items;
  assert.equal(actual.filter(f=>f.id.startsWith('terrace-left-sunbed-')).length,2);
  assert.equal(actual.find(f=>f.id==='terrace-right-dining')?.seats,6);
  const plan=design.interiors.floors.ground;
  assert.equal(plan.fixtures.some(f=>f.kind==='wineCooler'||f.id==='kitchen-wine-cooler'),false);
  assert.ok(plan.fixtures.some(f=>f.id==='kitchen-nutrition-drawers'));
  assert.equal(rendered.luxuryKitchen.modules.find(m=>m.id==='nutrition-drawers')?.width,.6);
  assert.equal(Boolean(rendered.luxuryKitchen.equipment.wineCooler),false);
  assert.equal(design.gardenLayout.diningVisible,false,'The exposed right-hand lawn stays unfurnished');
  const bathroom=plan.walls.flatMap(w=>w.openings.filter(o=>o.roomId==='bathroom').map(o=>({wall:w.id,...o})));
  assert.equal(bathroom.length,1);assert.equal(bathroom[0].glazing,'reflective-privacy');assert.equal(bathroom[0].outlook,'side-garden');
  const fence=design.boundaryFence,audit=fence.projectedCoverage;
  near(fence.height,2.2,'Fence height');assert.equal(fence.style.metalPalisade,true);assert.equal(fence.style.material,'metal');assert.equal(fence.style.pattern,'vertical');
  assert.equal(fence.style.plinth,0);assert.equal(fence.gates.length,2);assert.ok(fence.gates.every(g=>g.open===false));
  assert.ok(audit.spans.length>40);assert.equal(audit.spans.filter(s=>s.kind==='gate-opening').length,2);
  for(const span of audit.spans){assert.ok(span.openFraction>=.35-1e-8,span.id);assert.ok(span.solidFraction<=.65+1e-8,span.id);}
  near(rendered.boundaryFence.height,2.2,'Rendered fence height');assert.ok(rendered.boundaryFence.members>1000);assert.ok(rendered.boundaryFence.meshes>0);
  assert.ok(rendered.boundaryFence.projectedCoverage.minimumOpenFraction>=.35-1e-8);
  assert.ok(rendered.boundaryFence.projectedCoverage.maximumSolidFraction<=.65+1e-8);
  assert.ok(rendered.boundaryFence.gates.every(g=>g.open===false));
}
function checkCustom(design,expected){
  assert.equal(design.settings.customStyleEnabled,true);assert.equal(design.settings.designStyle,'hidden-bali');
  assert.deepEqual(design.settings.customMaterials.fence,expected);
  const actual=design.designPresentation.materials.fence;
  for(const key of ['material','color','texture'])assert.equal(actual[key],expected[key]);
  assert.ok(actual.textureKey);assert.equal(design.designPresentation.isCustom,true);
}

try{
  const publicDir=path.join(root,'public'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg'};
  server=createServer(async(req,res)=>{try{
    const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(publicDir,'.'+(pathname.endsWith('/')?pathname+'index.html':pathname));
    if(!file.startsWith(publicDir+path.sep))throw new Error('Invalid path');
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(await readFile(file));
  }catch{res.writeHead(404);res.end();}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-dev-shm-usage']});
  const context=await browser.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:1,reducedMotion:'reduce',acceptDownloads:true});
  page=await context.newPage();page.setDefaultTimeout(90000);page.on('pageerror',error=>report.errors.push(error.message));
  const baseURL=`http://127.0.0.1:${server.address().port}/?site=sternicza-11`;
  const initialHash=new URLSearchParams({v:'38',site:'sternicza-11',designStyle:'hidden-bali',styleHouseFinish:'true',interiorLayout:'renovation',planExteriorApplied:'true',canopyEnabled:'true',terraceCoverType:'balcony',canopyWidth:'10.77',canopyDepth:'4',terraceWidth:'10.77',terraceDepth:'4',livingCinemaLayout:'right-media',showDimensions:'false',sceneMotion:'false',renderQuality:'eco'});
  await page.goto(baseURL+'#'+initialHash,{waitUntil:'domcontentloaded',timeout:remaining()});
  await q('#loading').waitFor({state:'hidden',timeout:remaining()});await ready();
  const initial=await exportDesign('initial-scenario');await ready();const initialRendered=await snapshot('initial');
  checkOutdoor(initial,initialRendered);checkCinema(initial,initialRendered,'right-media',1);
  await check('Schema 38 renders two real 180 mm columns, four aimed/overhead speakers, two aligned left sunbeds, six right dining chairs, nutrition drawers and an audited 2.20 m metal fence');
  const beforeView=await frames();await q('[data-studio-inspect="house"]').click({timeout:remaining()});await ready({after:beforeView});
  // A public orbit drag lowers the architectural view enough to reveal the
  // supported terrace beneath the balcony; no private camera hook is used.
  const canvas=await q('#scene-host canvas').boundingBox();assert.ok(canvas);
  await page.mouse.move(canvas.x+canvas.width*.5,canvas.y+canvas.height*.5);await page.mouse.down();
  try{await page.mouse.move(canvas.x+canvas.width*.5,canvas.y+canvas.height*.5-35,{steps:1});}finally{await page.mouse.up();}
  await ready();await screenshot('terrace-columns-audio-and-seating');
  await q('[data-preset="front"]').click({timeout:remaining()});await ready();await screenshot('front-metal-fence-and-gates');

  for(const [id,count]of [['left-media',0],['crosswall-media',1]]){
    await changeLayout(id);const design=await exportDesign();await ready();checkCinema(design,await diagnostics(),id,count);
  }
  await check('Cinema A / B / D mount 1 / 0 / 1 surrounds on actual solid walls; no on-wall device crosses HST glazing, a window or a passage');

  const finish={material:'painted-steel',color:'#274951',texture:'hammered'},beforeCustom=await frames();
  await q('#designStyle').selectOption('custom',{timeout:remaining()});await q('#custom-style-editor').waitFor({state:'visible',timeout:remaining()});
  await q('#custom-fence-material').selectOption(finish.material,{timeout:remaining()});
  // Chromium's native colour picker has no text field; set the public form
  // control and dispatch its normal change event, never the app's state.
  await q('#custom-fence-color').evaluate((input,value)=>{input.value=value;input.dispatchEvent(new Event('change',{bubbles:true}));},finish.color);
  await q('#custom-fence-texture').selectOption(finish.texture,{timeout:remaining()});
  await ready({after:beforeCustom,finish});
  const custom=await exportDesign('custom-scenario');checkCustom(custom,finish);await ready({finish});
  const customRendered=await snapshot('custom');
  const material=customRendered.boundaryFence.materials.find(m=>m.finish?.color===finish.color);assert.ok(material.hasMap&&material.hasNormalMap&&material.hasRoughnessMap);
  await screenshot('custom-metal-fence');await screenshot('custom-finish-controls','#custom-style-editor');
  await check('Custom metal material, colour and texture update both exported finish data and the actual fence material with colour, normal and roughness maps');

  await q('#save-a').click({timeout:remaining()});
  const beforePreset=await frames();await q('#designStyle').selectOption('scandinavian',{timeout:remaining()});await ready({style:'scandinavian',after:beforePreset});
  const preset=await exportDesign();assert.equal(preset.settings.customStyleEnabled,false);assert.equal(preset.designPresentation.isCustom===true,false);
  const beforeRestore=await frames();await q('#compare').click({timeout:remaining()});await ready({after:beforeRestore,finish});
  checkCustom(await exportDesign(),finish);assert.equal(await q('#designStyle').inputValue(),'custom');
  await q('#share').click({timeout:remaining()});const sharedURL=page.url(),shared=new URLSearchParams(new URL(sharedURL).hash.slice(1));
  assert.equal(shared.get('v'),'39');assert.equal(shared.get('customStyleEnabled'),'true');assert.deepEqual(JSON.parse(shared.get('customMaterials')).fence,finish);
  report.sharedHash=new URL(sharedURL).hash;
  await page.reload({waitUntil:'domcontentloaded',timeout:remaining()});await q('#loading').waitFor({state:'hidden',timeout:remaining()});await ready({finish});
  const restored=await exportDesign('restored-scenario');checkCustom(restored,finish);
  assert.equal(restored.settings.livingCinemaLayout,'crosswall-media');assert.deepEqual(restored.settings.screeningTrees,initial.settings.screeningTrees);
  assert.equal(await q('#custom-fence-material').inputValue(),finish.material);assert.equal(await q('#custom-fence-color').inputValue(),finish.color);assert.equal(await q('#custom-fence-texture').inputValue(),finish.texture);
  await ready({finish});const restoredRendered=await snapshot('restored');checkOutdoor(restored,restoredRendered);
  await check('Save A restores Custom after a preset switch, and Share + reload preserves its three finish choices, cinema layout, planting and rendered outdoor geometry');

  // Inspect the existing public editor at phone width without another scene
  // sweep. Opening both finish groups covers every category, including those
  // initially hidden in the Interior disclosure, within the same deadline.
  const formValues=()=>q('#custom-style-editor select, #custom-style-editor input').evaluateAll(nodes=>Object.fromEntries(nodes.map(node=>[node.id,node.value])));
  const beforeMobile=await formValues();
  await page.setViewportSize({width:390,height:844});
  await q('#custom-style-editor').waitFor({state:'visible',timeout:remaining()});
  await q('#custom-style-editor').scrollIntoViewIfNeeded({timeout:remaining()});
  for(const group of await q('#custom-style-editor .custom-finish-group').all()){
    if(await group.getAttribute('open')===null)await group.locator('summary').click({timeout:remaining()});
  }
  report.mobile=await q('#custom-style-editor').evaluate(editor=>{
    const box=editor.getBoundingClientRect();
    return {viewport:{width:innerWidth,height:innerHeight},page:{width:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth},
      editor:{left:box.left,right:box.right,width:editor.clientWidth,scrollWidth:editor.scrollWidth},categories:editor.querySelectorAll('[data-finish-category]').length,
      controls:[...editor.querySelectorAll('select,input,button,summary')].map(node=>{
        const r=node.getBoundingClientRect();return {id:node.id||node.getAttribute('aria-label')||node.textContent.trim(),left:r.left,right:r.right,width:r.width,height:r.height};
      })};
  });
  const mobile=report.mobile;assert.equal(mobile.viewport.width,390);assert.equal(mobile.viewport.height,844);
  assert.ok(mobile.categories>=19);assert.ok(mobile.controls.length>=mobile.categories*4);
  assert.ok(mobile.page.scrollWidth<=mobile.page.width+1,'The phone page has no horizontal overflow');
  assert.ok(mobile.editor.scrollWidth<=mobile.editor.width+1,'The Custom editor has no horizontal overflow');
  assert.ok(mobile.editor.left>=-1&&mobile.editor.right<=390+1,'The Custom editor fits the phone viewport');
  for(const control of mobile.controls){
    assert.ok(control.width>0&&control.height>=44-.01,control.id+' has a visible target at least 44 px high');
    assert.ok(control.left>=Math.max(0,mobile.editor.left)-1&&control.right<=Math.min(390,mobile.editor.right)+1,control.id+' fits within the editor and phone viewport');
  }
  await screenshot('custom-finish-controls-mobile','#custom-style-editor');
  assert.deepEqual(await formValues(),beforeMobile,'Opening and scrolling the mobile editor preserves every selected finish');
  assert.equal(await q('#custom-fence-material').inputValue(),finish.material);assert.equal(await q('#custom-fence-color').inputValue(),finish.color);assert.equal(await q('#custom-fence-texture').inputValue(),finish.texture);
  await check('The 390 × 844 Custom editor exposes all 19 categories without horizontal overflow, provides controls at least 44 px high, and preserves every selected finish');
  assert.deepEqual(report.errors,[]);report.status='passed';
}catch(error){
  report.status='failed';report.error=error.stack||String(error);process.exitCode=1;console.error(report.error);
  if(page){try{report.failure={url:page.url(),diagnostics:await diagnostics()};await page.screenshot({path:path.join(output,'failure.png'),timeout:15000});report.screenshots.push('failure.png');}catch{}}
}finally{
  await save();await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));
  console.log('OUTDOOR_LIVING_RESULT '+report.status);
}
