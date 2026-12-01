// Bounded schema-39 outdoor acceptance, executed by the real-WebGL CI runner.
// Public form controls, public export and renderer diagnostics only; no private
// state or camera mutation, and no claim of construction/safety certification.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {WALK_COMFORT} from '../src/walk-motion.js';

assert.notEqual(process.env.SITES_MANAGED_LINUX_CONTAINER,'1','Run real-WebGL acceptance in GitHub Actions.');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),output=path.join(root,'test-results','outdoor-usability');
await mkdir(output,{recursive:true});
const started=Date.now(),deadline=started+540000,version=JSON.parse(await readFile(path.join(root,'package.json'),'utf8')).version;
const remaining=()=>{assert.ok(Date.now()<deadline,'Outdoor usability acceptance exceeded nine minutes');return Math.max(1,Math.min(90000,deadline-Date.now()));};
const report={version,status:'running',checks:[],snapshots:[],screenshots:[],errors:[]};
let browser,page,server;
const save=()=>writeFile(path.join(output,'browser-report.json'),JSON.stringify({...report,elapsedMs:Date.now()-started},null,2));
const check=async message=>{report.checks.push(message);console.log('OUTDOOR_USABILITY_CHECK '+message);await save();};
const near=(a,b,message='',tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,`${message}: ${a} versus ${b}`);
const q=s=>page.locator(s);
async function reveal(selector){
  const field=q(selector),details=await field.locator('xpath=ancestor::details').all();
  for(const detail of details.reverse())if(await detail.getAttribute('open')===null)await detail.locator(':scope > summary').click({timeout:remaining()});
  await field.scrollIntoViewIfNeeded({timeout:remaining()});return field;
}
async function ready(after=-1){
  await q('#scene-host').scrollIntoViewIfNeeded({timeout:remaining()});
  await page.waitForFunction(after=>{
    const d=document.querySelector('#render-diagnostics')?.dataset,covers=JSON.parse(d?.spaCovers||'null'),door=JSON.parse(d?.garageDoor||'null');
    return d?.renderer==='webgl'&&d.renderedStyle==='hidden-bali'&&d.drawEnabled==='true'&&d.renderPending==='false'&&d.interacting==='false'&&Number(d.frames)>after&&Number(d.triangles)>0&&Number(d.surfaceAssetsRequested)>0&&d.surfaceAssetsLoaded===d.surfaceAssetsRequested&&Number(d.surfaceAssetsFailed)===0&&!covers?.moving&&!door?.moving;
  },after,{timeout:remaining()});
}
async function diagnostics(){return q('#render-diagnostics').evaluate(el=>{const d={...el.dataset};for(const key of ['gardenGrading','gardenPaths','wellnessCorner','garageDoor','spaCovers','coldPlunge','entrance','gardenLoungers','cameraView'])d[key]=JSON.parse(d[key]||'null');return d;});}
async function record(name){const d=await diagnostics();report.snapshots.push({name,diagnostics:d});await save();return d;}
async function exported(name){const [download]=await Promise.all([page.waitForEvent('download',{timeout:remaining()}),q('#export').click({timeout:remaining()})]);const data=JSON.parse(await readFile(await download.path(),'utf8'));if(name)await writeFile(path.join(output,name+'.json'),JSON.stringify(data,null,2));await ready();return data;}
async function capture(name){await q('#scene-host').scrollIntoViewIfNeeded({timeout:remaining()});await q('#scene-host').screenshot({path:path.join(output,name+'.png'),scale:'css',animations:'disabled',timeout:remaining()});report.screenshots.push(name+'.png');await save();}
async function toggle(id,checked){const before=Number(await q('#render-diagnostics').getAttribute('data-frames'));await (await reveal('#'+id)).setChecked(checked,{timeout:remaining()});await ready(before);}
async function select(id,value){const before=Number(await q('#render-diagnostics').getAttribute('data-frames'));await (await reveal('#'+id)).selectOption(value,{timeout:remaining()});await ready(before);}
async function siteView(position,aim,{eye=1.65,pitch=-10}={}){
  // Use the ordinary shared-view fields so captures look from inside the
  // garden, below the retained pine crowns. No scene objects are hidden.
  await q('#share').click({timeout:remaining()});
  const url=new URL(page.url()),params=new URLSearchParams(url.hash.slice(1)),before=Number(await q('#render-diagnostics').getAttribute('data-frames'));
  const yaw=Math.atan2(-(aim[0]-position[0]),aim[1]-position[1])*180/Math.PI;
  for(const [key,value]of Object.entries({mode:'eye',preset:'custom',observerX:position[0],observerY:position[1],eyeHeight:eye,lookYaw:yaw,lookPitch:pitch,interiorEnabled:false,interiorView:'plan'}))params.set(key,String(value));
  url.hash=params.toString();await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:remaining()});await ready(before);
  const pose=(await diagnostics()).cameraView;assert.equal(pose.mode,'eye');
  assert.ok(Math.hypot(pose.position[0]-position[0],pose.position[2]-position[1])<.02,'The public eye view reaches the requested outdoor position');
  near(pose.lookYaw,yaw,'Shared eye heading',.02);near(pose.lookPitch,pitch,'Shared eye pitch',.02);
}
async function turnWalkTo(target){
  const canvas=q('#scene-host canvas');
  for(let i=0;i<8;i++){
    const pose=await canvas.evaluate(c=>({p:c.dataset.walkPosition.split(',').map(Number),yaw:Number(c.dataset.walkYaw),pitch:Number(c.dataset.walkPitch)}));
    const yaw=Math.atan2(-(target[0]-pose.p[0]),target[1]-pose.p[2])*180/Math.PI,pitch=Math.atan2(target[2]-pose.p[1],Math.hypot(target[0]-pose.p[0],target[1]-pose.p[2]))*180/Math.PI;
    const dyaw=((yaw-pose.yaw+540)%360)-180,dpitch=Math.max(-65,Math.min(65,pitch))-pose.pitch;if(Math.abs(dyaw)<.08&&Math.abs(dpitch)<.08)return;
    const b=await canvas.boundingBox(),gain=WALK_COMFORT.lookGain*180/Math.PI,dx=Math.max(-b.width*.55,Math.min(b.width*.55,dyaw/gain)),dy=Math.max(-b.height*.35,Math.min(b.height*.35,-dpitch/gain));
    await page.mouse.move(b.x+b.width/2-dx/2,b.y+b.height/2-dy/2);await page.mouse.down();try{await page.mouse.move(b.x+b.width/2+dx/2,b.y+b.height/2+dy/2,{steps:1});}finally{await page.mouse.up();}
  }
  assert.fail('Public drag did not reach the garage-door view');
}
async function garageInteriorView(portal){
  await q('#interior-open').click({timeout:remaining()});await q('#interior-host').waitFor({state:'visible',timeout:remaining()});
  await q('#interior-host [data-view="plan"]').click({timeout:remaining()});
  await q('#interior-host [data-iw="floor"]').selectOption('basement',{timeout:remaining()});
  await q('#interior-host [data-iw="room"]').selectOption('garage',{timeout:remaining()});
  await q('#interior-host [data-view="room"]').click({timeout:remaining()});
  await q('#interior-host').waitFor({state:'hidden',timeout:remaining()});await ready();
  await page.waitForFunction(()=>document.querySelector('#scene-host canvas')?.dataset.walkFloor==='basement',null,{timeout:remaining()});
  const eye=Number((await q('#scene-host canvas').getAttribute('data-walk-position')).split(',')[1]);
  // The garage's normal spawn is just inside the left jamb. Walk farther in
  // through the existing accessible step button, then face the whole door.
  await turnWalkTo([portal.center[0],portal.center[1]+4,eye]);
  for(let i=0;i<12;i++)await q('#scene-host .walk-pad [aria-label="Walk forward"]').press('Enter',{timeout:remaining()});
  await turnWalkTo([portal.center[0],portal.center[1],portal.topZ-.35]);await ready();
  assert.equal(await q('#scene-host canvas').getAttribute('data-walk-floor'),'basement');
  assert.equal(Number(await q('#scene-host canvas').getAttribute('data-walk-fov')),WALK_COMFORT.fov);
}
function cover(d){const c=d.spaCovers?.covers.find(c=>c.id==='pool-cover');assert.ok(c,'An actual pool-cover group exists');assert.equal(c.storage,'concealed-near-end-cassette');assert.equal(c.exposedPanels+c.hiddenPanels,6);return c;}
function door(d,open){const v=d.garageDoor;assert.ok(v?.enabled&&v.supported,'Actual supported sectional door exists');assert.equal(v.panelCount,8);assert.equal(v.panels.length,8);near(v.progress,open?1:0,'Door target progress');assert.equal(v.open,open);assert.ok(v.maximumPanelTop<v.ceilingZ);for(const p of v.panels)near(p.angle,open?Math.PI/2:0,p.id+' rotation');if(open)assert.ok(v.panels.every(p=>p.bottomZ>=v.overheadZ-.019));return v;}
function initialDesign(design,rendered){
  assert.equal(design.schemaVersion,39);
  for(const key of ['gradedSideGarden','straightFrontPath','poolFacingSunbeds','sectionalGarageDoor','poolCoverEnabled'])assert.equal(design.settings[key],true,key);
  assert.equal(design.settings.coldPlungeUse,'shower');assert.equal(design.gardenLayout.coldPlunge.kind,'shower');assert.equal(design.gardenLayout.coldPlunge.waterBounds,null);assert.equal(design.gardenLayout.levels.coldPlunge.waterZ,null);
  const g=design.gardenLayout.grading;assert.equal(g.length,18);assert.equal(g.routeWidth,1.5);assert.equal(g.routes.length,2);assert.ok(g.maximumLongitudinalGrade<.035);near(rendered.gardenGrading.maximumLongitudinalGrade,g.maximumLongitudinalGrade);
  const entrance=design.gardenLayout.entrance,[a,b]=entrance.route;assert.equal(entrance.straight,true);assert.equal(entrance.route.length,2);assert.ok(entrance.paving.length>=8);
  for(const p of entrance.paving){near(p.width,entrance.pathWidth);near(p.length,entrance.unitLength);near((p.centre[0]-a[0])*(b[1]-a[1])-(p.centre[1]-a[1])*(b[0]-a[0]),0,'Collinear slab centre');assert.equal(p.footprint.length,4);}
  assert.equal(rendered.entrance.straight,true);assert.equal(rendered.entrance.paverCount,entrance.paving.length);assert.deepEqual(rendered.entrance.paverNames,entrance.paving.map(p=>p.id));assert.deepEqual(rendered.entrance.route,entrance.route);
  const f=design.gardenLayout,p=f.pool;assert.equal(f.diningVisible,false);assert.equal(f.sunbeds.length,3);for(const [i,bed]of f.sunbeds.entries()){assert.equal(bed.back,'west');near(bed.x,f.sunbeds[0].x);assert.ok(bed.x+bed.width<p.x-p.coping);if(i)near(bed.y-f.sunbeds[i-1].y,1.1);}
  assert.equal(rendered.gardenLoungers.length,f.sunbeds.length);for(const bed of f.sunbeds){const mesh=rendered.gardenLoungers.find(m=>m.id===bed.id);assert.ok(mesh?.meshes>0,bed.id+' has real rendered furniture');assert.equal(mesh.back,'west');assert.ok(mesh.dimensions.every(v=>v>0));assert.ok(mesh.dimensions[0]>mesh.dimensions[2],'The lounger long axis faces across to the pool');}
  assert.deepEqual(f.pathNetwork.blocked,[]);assert.ok(f.pathNetwork.connections.every(c=>c.connected));assert.equal(f.pathNetwork.fixtureCount,6);assert.equal(rendered.gardenPaths.fixtures,6);assert.equal(design.designChecks.poolCover.clear,true);assert.deepEqual(design.designChecks.poolCover.conflicts,[]);
  assert.equal(rendered.wellnessCorner.kind,'shower');assert.equal(rendered.wellnessCorner.continuouslyChilled,false);assert.equal(rendered.wellnessCorner.basin,false);assert.equal(rendered.coldPlunge,null);
  assert.equal(cover(rendered).exposedPanels,0);door(rendered,false);
  const rows=design.costEstimate.spa.rows;assert.ok(rows.some(r=>r.key==='costSpaRinseStation'));assert.ok(!rows.some(r=>r.key==='costSpaColdPlunge'));
}

try{
  const publicDir=path.join(root,'public'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
  server=createServer(async(req,res)=>{try{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(publicDir,'.'+(pathname.endsWith('/')?pathname+'index.html':pathname));if(!file.startsWith(publicDir+path.sep))throw new Error('Invalid path');res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(await readFile(file));}catch{res.writeHead(404);res.end();}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-dev-shm-usage']});
  const context=await browser.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:1,reducedMotion:'reduce',acceptDownloads:true});page=await context.newPage();page.setDefaultTimeout(90000);page.on('pageerror',error=>report.errors.push(error.message));
  const params=new URLSearchParams({v:'39',site:'sternicza-11',designStyle:'hidden-bali',showDimensions:'false',renderQuality:'eco',sceneMotion:'false',sunDate:'2026-06-21',sunMinutes:'720'}),url=`http://127.0.0.1:${server.address().port}/?site=sternicza-11#${params}`;
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:remaining()});await q('#loading').waitFor({state:'hidden',timeout:remaining()});await ready();assert.equal(await q('meta[name="application-version"]').getAttribute('content'),version);
  const initial=await exported('initial-scenario'),initialRendered=await record('initial');initialDesign(initial,initialRendered);
  await q('[data-studio-inspect="garden"]').click({timeout:remaining()});await ready();await capture('graded-garden-overview');
  const pool=initial.gardenLayout.pool;
  await siteView([pool.x-4.9,pool.y-1.5],[pool.x+pool.width*.3,pool.y+2.5],{eye:2,pitch:-12});await capture('pool-open-facing-loungers');
  await check('Continuous 18 m grass grade, equal collinear front slabs, three aligned pool-facing loungers, five connected destinations and six route fixtures match exported design and public rendering diagnostics');

  await toggle('poolCoverClosed',true);let d=await record('pool-closed');assert.equal(cover(d).exposedPanels,6);near(cover(d).progress,1);await capture('pool-covered');
  const covered=await exported('pool-covered-scenario');assert.equal(covered.settings.poolCoverClosed,true);assert.equal(covered.gardenLayout.levels.pool.cover.panels.length,6);assert.ok(covered.gardenLayout.levels.pool.cover.panels.every(p=>p.visible));
  await toggle('poolCoverClosed',false);d=await record('pool-open');assert.equal(cover(d).exposedPanels,0);near(cover(d).progress,0);
  await check('The public pool switch moves all six real leaves between complete coverage and hidden storage; the near-end apron clears paths, loungers and trees');

  const entry=initial.gardenLayout.entrance;
  await siteView([entry.paving[0].centre[0],Math.max(.5,entry.route[0][1]+.35)],entry.paving.at(-2).centre,{eye:1.8,pitch:-12});await capture('straight-front-entry');
  await (await reveal('#garage-view')).click({timeout:remaining()});await ready();door(await diagnostics(),false);
  await garageInteriorView(initial.garageDoor.portal);await capture('garage-door-closed-interior');
  await toggle('garageDoorOpen',true);d=await record('garage-open');const open=door(d,true);assert.ok(open.minimumPanelUnderside>initial.garageDoor.portal.topZ);await capture('garage-door-overhead');
  await toggle('garageDoorOpen',false);door(await record('garage-closed-again'),false);
  await check('Eight sectional garage panels move onto their ceiling tracks and return to the closed portal using the public switch; the rendered envelope stays below the modeled slab');

  await select('coldPlungeUse','plunge');d=await record('plunge-alternative');assert.equal(d.wellnessCorner,null);assert.equal(d.coldPlunge.sunken,true);assert.ok(Number.isFinite(d.coldPlunge.waterZ));assert.ok(d.spaCovers.covers.some(c=>c.id==='cold-plunge-cover'));
  const plunge=await exported('plunge-alternative-scenario');assert.equal(plunge.gardenLayout.coldPlunge.kind,'plunge');assert.ok(plunge.costEstimate.spa.rows.some(r=>r.key==='costSpaColdPlunge'));assert.ok(!plunge.costEstimate.spa.rows.some(r=>r.key==='costSpaRinseStation'));
  await select('coldPlungeUse','shower');d=await record('rinse-restored');assert.equal(d.wellnessCorner.kind,'shower');assert.equal(d.coldPlunge,null);assert.ok(!d.spaCovers.covers.some(c=>c.id==='cold-plunge-cover'));
  const rinse=initial.gardenLayout.coldPlunge;
  await siteView([rinse.anchor[0],rinse.y-3.05],[rinse.shower.x-.3,rinse.anchor[1]],{pitch:-6});await capture('rinse-station-garden');
  await check('The selector swaps the actual dry rinse station for a refrigerated plunge with its own water and cover, and restores the shower without carrying over the plunge quote');

  await toggle('poolCoverClosed',true);await toggle('garageDoorOpen',true);await q('#save-a').click({timeout:remaining()});await select('coldPlungeUse','plunge');await q('#compare').click({timeout:remaining()});await ready();assert.equal(await q('#coldPlungeUse').inputValue(),'shower');assert.equal((await diagnostics()).wellnessCorner.kind,'shower');
  await q('#share').click({timeout:remaining()});report.sharedHash=new URL(page.url()).hash;assert.equal(new URLSearchParams(report.sharedHash.slice(1)).get('v'),'39');await page.reload({waitUntil:'domcontentloaded',timeout:remaining()});await q('#loading').waitFor({state:'hidden',timeout:remaining()});await ready();
  const restored=await exported('restored-scenario');d=await record('shared-restored');assert.equal(restored.settings.coldPlungeUse,'shower');assert.equal(restored.settings.poolCoverClosed,true);assert.equal(restored.settings.garageDoorOpen,true);assert.deepEqual(restored.settings.screeningTrees,initial.settings.screeningTrees);assert.equal(d.wellnessCorner.kind,'shower');assert.equal(cover(d).exposedPanels,6);door(d,true);
  await check('Save A, Compare, Share and reload retain the outdoor alternative, pool cover and garage door while preserving the original planting');
  assert.deepEqual(report.errors,[],'No runtime errors');report.status='passed';
}catch(error){report.status='failed';report.error=error.stack||String(error);process.exitCode=1;console.error(report.error);try{report.failure=await diagnostics();await page.screenshot({path:path.join(output,'failure.png'),timeout:20000});report.screenshots.push('failure.png');}catch{}}
finally{await save();await browser?.close();await new Promise(resolve=>server?server.close(resolve):resolve());}
