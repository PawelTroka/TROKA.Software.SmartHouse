// Real WebGL acceptance for the owner-selected cinema, hosting and storage.
// Only public controls, share URLs, downloads and rendered diagnostics are read.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {houseModelFrame} from '../src/house-model.js';
import {WALK_COMFORT} from '../src/walk-motion.js';

assert.notEqual(process.env.SITES_MANAGED_LINUX_CONTAINER,'1','Run real WebGL acceptance in GitHub Actions.');
const group=process.env.OWNER_LIVING_GROUP||'all';
assert.ok(['all','right-media','left-media','crosswall-media','storage'].includes(group),'Unknown owner-living acceptance group: '+group);
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),output=path.join(root,'test-results','owner-living',...(group==='all'?[]:[group]));
await mkdir(output,{recursive:true});
const version=JSON.parse(await readFile(path.join(root,'package.json'),'utf8')).version;
const data=JSON.parse(await readFile(path.join(root,'data/site-data.json'),'utf8'));
const started=Date.now(),deadline=started+720000,remaining=()=>{assert.ok(Date.now()<deadline,'Owner-living acceptance exceeded twelve minutes');return Math.max(1,Math.min(120000,deadline-Date.now()));};
const report={version,group,status:'running',checks:[],layouts:[],screenshots:[],errors:[]};
const save=()=>writeFile(path.join(output,'browser-report.json'),JSON.stringify({...report,elapsedMs:Date.now()-started},null,2));
const check=async text=>{report.checks.push(text);console.log('OWNER_LIVING_CHECK '+text);await save();};
let browser,page,server,base;
const q=selector=>page.locator(selector),frameCount=async()=>Number(await q('#render-diagnostics').getAttribute('data-frames'));
async function diagnostics(){return q('#render-diagnostics').evaluate(el=>{
  const d={...el.dataset};for(const key of ['livingCinema','socialSeating','ownerLivingRender','roomStorage','roomStorageRender','cameraView'])d[key]=JSON.parse(d[key]||'null');return d;
});}
async function ready(after=-1){
  await q('#scene-host').scrollIntoViewIfNeeded({timeout:remaining()});
  await page.waitForFunction(after=>{const d=document.querySelector('#render-diagnostics')?.dataset;
    return d?.renderer==='webgl'&&d.renderedStyle==='hidden-bali'&&d.drawEnabled==='true'&&d.renderPending==='false'&&d.interacting==='false'&&Number(d.frames)>after&&Number(d.triangles)>0&&Number(d.surfaceAssetsRequested)>0&&d.surfaceAssetsLoaded===d.surfaceAssetsRequested&&Number(d.surfaceAssetsFailed)===0;
  },after,{timeout:remaining()});
}
async function exported(name){const [download]=await Promise.all([page.waitForEvent('download',{timeout:remaining()}),q('#export').click({timeout:remaining()})]);const d=JSON.parse(await readFile(await download.path(),'utf8'));if(name)await writeFile(path.join(output,name+'.json'),JSON.stringify(d,null,2));return d;}
async function home(open){if((await q('#home-controls').getAttribute('open')!==null)!==open)await q('#home-controls > summary').click({timeout:remaining()});}
async function layout(id){const before=await frameCount();await home(true);await q('#livingCinemaLayout').selectOption(id,{timeout:remaining()});await home(false);await ready(before);}
async function extended(value){const before=await frameCount();await home(true);await q('#diningTableExtended').setChecked(value,{timeout:remaining()});await home(false);await ready(before);}
async function share(){await q('#share').click({timeout:remaining()});const url=new URL(page.url());assert.equal(new URLSearchParams(url.hash.slice(1)).get('v'),'39');return url;}
async function screenshot(name){await ready();await q('#scene-host').screenshot({path:path.join(output,name+'.png'),scale:'css',animations:'disabled',timeout:remaining()});report.screenshots.push(name+'.png');await save();}
async function view(design,local,aim,eye=1.20){
  const frame=houseModelFrame(data,design.settings),p=frame.toSite(...local),t=frame.toSite(...aim);
  const url=await share(),params=new URLSearchParams(url.hash.slice(1)),before=await frameCount();
  for(const [key,value]of Object.entries({mode:'eye',preset:'custom',observerX:p[0],observerY:p[1],eyeHeight:eye,lookYaw:Math.atan2(-(t[0]-p[0]),t[1]-p[1])*180/Math.PI,lookPitch:-5,interiorEnabled:false,interiorView:'plan'}))params.set(key,String(value));
  url.hash=params.toString();await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:remaining()});await ready(before);
  assert.equal(await q('#viewport').getAttribute('data-mode'),'eye');
  // Static eye views retain the 65-degree inspection lens. The 70-degree
  // walking lens is selected by room entry below; fov is not a share field.
  const pose=(await diagnostics()).cameraView;assert.equal(pose.mode,'eye');assert.equal(pose.fov,65);
  assert.ok(Math.hypot(pose.position[0]-p[0],pose.position[2]-p[1])<.02);assert.ok(Math.abs(pose.position[1]-(frame.floorZ+eye))<.02,'Capture uses the requested seated/standing eye level');
}
function verifyCinema(design,rendered,id,counts){
  const c=design.interiors.floors.ground.livingCinema,channels=c.fixtures.filter(f=>f.channel),surrounds=channels.filter(f=>['SL','SR','SBL','SBR'].includes(f.channel));
  assert.equal(design.schemaVersion,39);assert.equal(c.id,id);assert.equal(design.settings.ownerLivingUpgrade,true);
  assert.equal(channels.length,13);assert.equal(channels.filter(f=>f.layer==='overhead').length,4);assert.equal(c.audio.voiceOfGod,false);assert.equal(c.audio.amplifiedChannels,11);
  assert.deepEqual([surrounds.filter(f=>f.wallId).length,surrounds.filter(f=>f.mounting==='joinery').length,surrounds.filter(f=>f.mounting==='backed-stand').length],counts);
  for(const f of channels){assert.equal(f.product.finish,'white');assert.ok(/DALI|SVS/.test(f.product.name));}
  for(const f of channels.filter(f=>f.layer==='overhead')){assert.equal(f.ceilingMounted,true);assert.equal(f.mounting,'ceiling-bracket');assert.match(f.product.name,/Prime Elevation/);}
  const av=c.fixtures.find(f=>f.kind==='cinemaConsole');assert.match(av.receiver.name,/X6500H/);assert.equal(av.receiver.finish,'black');assert.deepEqual(av.sources.map(f=>f.name),['Xbox Series X · black','NVIDIA SHIELD TV Pro · black']);
  for(const [sub,front,sign]of [['SW1','FL',-1],['SW2','FR',1]]){
    const a=channels.find(f=>f.channel===sub),b=channels.find(f=>f.channel===front),[fx,fz]=c.listener.forward;
    assert.ok(sign*((a.z-b.z)*fx-(a.x-b.x)*fz)>.25);assert.ok(Math.abs((a.x-b.x)*fx+(a.z-b.z)*fz)<1e-5);assert.equal(a.adjacentTo,front);
  }
  const actual=rendered.ownerLivingRender;assert.equal(actual.channels.length,13);assert.equal(actual.sofaSeats,8);assert.equal(actual.diningSeats,8);
  assert.equal(actual.electronics.length,3);assert.ok(actual.electronics.every(f=>f.color==='#101215'));
  for(const f of actual.channels){assert.equal(f.color,'#f4f3ef');assert.ok(f.meshes>=3);assert.ok(f.bounds.max[1]<=design.interiors.floors.ground.clearHeight+.001);}
  assert.deepEqual(actual.channels.map(f=>f.channel).sort(),channels.map(f=>f.channel).sort());
  assert.equal(rendered.livingCinema.id,id);assert.equal(rendered.socialSeating.sofaPlaces,8);assert.equal(rendered.socialSeating.screenFacingPlaces,4);
  report.layouts.push({id,mounts:counts,cinema:rendered.livingCinema,built:actual});
}
async function openRoom(floor,room){
  await q('#interior-open').click({timeout:remaining()});await q('#interior-host').waitFor({state:'visible',timeout:remaining()});
  await q('#interior-host [data-view="plan"]').click({timeout:remaining()});
  await q('#interior-host [data-iw="floor"]').selectOption(floor,{timeout:remaining()});
  await q('#interior-host [data-iw="room"]').selectOption(room,{timeout:remaining()});
  await q('#interior-host [data-view="room"]').click({timeout:remaining()});
  await q('#interior-host').waitFor({state:'hidden',timeout:remaining()});await ready();
  await page.waitForFunction(floor=>document.querySelector('#scene-host canvas')?.dataset.walkFloor===floor,floor,{timeout:remaining()});
  assert.equal(Number(await q('#scene-host canvas').getAttribute('data-walk-fov')),WALK_COMFORT.fov,'Room walking retains its 70-degree lens');
}
async function turnTo(target){
  const canvas=q('#scene-host canvas');
  for(let i=0;i<8;i++){
    const pose=await canvas.evaluate(c=>({p:c.dataset.walkPosition.split(',').map(Number),yaw:Number(c.dataset.walkYaw),pitch:Number(c.dataset.walkPitch)}));
    const yaw=Math.atan2(-(target[0]-pose.p[0]),target[1]-pose.p[2])*180/Math.PI,pitch=Math.atan2(target[2]-pose.p[1],Math.hypot(target[0]-pose.p[0],target[1]-pose.p[2]))*180/Math.PI;
    const dyaw=((yaw-pose.yaw+540)%360)-180,dpitch=Math.max(-65,Math.min(65,pitch))-pose.pitch;if(Math.abs(dyaw)<.08&&Math.abs(dpitch)<.08)return;
    const b=await canvas.boundingBox(),gain=WALK_COMFORT.lookGain*180/Math.PI,dx=Math.max(-b.width*.55,Math.min(b.width*.55,dyaw/gain)),dy=Math.max(-b.height*.35,Math.min(b.height*.35,-dpitch/gain));
    await page.mouse.move(b.x+b.width/2-dx/2,b.y+b.height/2-dy/2);await page.mouse.down();try{await page.mouse.move(b.x+b.width/2+dx/2,b.y+b.height/2+dy/2,{steps:1});}finally{await page.mouse.up();}
  }
  assert.fail('Public drag did not reach the storage view');
}

try{
  const publicDir=path.join(root,'public'),mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml'};
  server=createServer(async(req,res)=>{try{const url=new URL(req.url,'http://localhost'),file=path.resolve(publicDir,'.'+(url.pathname.endsWith('/')?url.pathname+'index.html':decodeURIComponent(url.pathname)));if(!file.startsWith(publicDir+path.sep))throw new Error('Invalid path');res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(await readFile(file));}catch{res.writeHead(404);res.end();}});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));base=`http://127.0.0.1:${server.address().port}/?site=sternicza-11`;
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--disable-dev-shm-usage']});
  const context=await browser.newContext({viewport:{width:1440,height:1000},deviceScaleFactor:1,reducedMotion:'reduce',acceptDownloads:true});page=await context.newPage();page.setDefaultTimeout(120000);page.on('pageerror',e=>report.errors.push(e.message));
  const hash=new URLSearchParams({v:'39',site:'sternicza-11',designStyle:'hidden-bali',styleHouseFinish:'true',interiorLayout:'renovation',planExteriorApplied:'true',terraceCoverType:'balcony',canopyEnabled:'true',canopyWidth:'10.77',terraceWidth:'10.77',showDimensions:'false',showEquipmentLabels:'false',sceneMotion:'false',renderQuality:'eco'});
  await page.goto(base+'#'+hash,{waitUntil:'domcontentloaded',timeout:remaining()});await q('#loading').waitFor({state:'hidden',timeout:remaining()});await ready();
  assert.equal(await q('meta[name="application-version"]').getAttribute('content'),version);
  for(const [id,counts]of [['right-media',[3,0,1]],['left-media',[2,1,1]],['crosswall-media',[0,0,4]]]){
    if(group!=='all'&&group!==id)continue;
    if((await q('#livingCinemaLayout').inputValue())!==id)await layout(id);
    const design=await exported(id),c=design.interiors.floors.ground.livingCinema;await ready();verifyCinema(design,await diagnostics(),id,counts);
    await view(design,[c.listener.x,c.listener.z],[c.screen.x,c.screen.z],c.listener.earHeight);await screenshot(id+'-front-equipment');
    await view(design,[c.listener.x,c.listener.z],[c.listener.x-c.listener.forward[0]*4,c.listener.z-c.listener.forward[1]*4],c.listener.earHeight);await screenshot(id+'-surround-placement');
    await extended(true);const hosting=await exported(id+'-hosting'),actual=await diagnostics(),table=hosting.interiors.floors.ground.fixtures.find(f=>f.id==='table');
    assert.equal(table.seats,14);assert.equal(table.width,3.60);assert.equal(table.extension.leaves,2);assert.equal(actual.ownerLivingRender.diningSeats,14);assert.equal(actual.ownerLivingRender.sofaSeats,8);
    await view(hosting,[5.4,1.9],[table.x,table.z],1.57);await screenshot(id+'-fourteen-dining');
    await extended(false);
    await check(id+' renders the selected13 speakers, black source devices, eight sofa places and both eight/14-place dining modes');
  }
  if(group==='all'||group==='storage'){
    // A standalone storage group already starts in A. Avoid waiting for a new
    // frame from a select control whose value has not changed.
    if((await q('#livingCinemaLayout').inputValue())!=='right-media')await layout('right-media');
    await extended(true);await q('#save-a').click({timeout:remaining()});await extended(false);await q('#compare').click({timeout:remaining()});await ready();assert.equal((await diagnostics()).ownerLivingRender.diningSeats,14);await q('#compare').click({timeout:remaining()});await ready();assert.equal((await diagnostics()).ownerLivingRender.diningSeats,8);
    await extended(true);const shared=await share();await page.reload({waitUntil:'domcontentloaded',timeout:remaining()});await ready();assert.equal((await diagnostics()).ownerLivingRender.diningSeats,14);assert.equal((await exported()).settings.ownerLivingUpgrade,true);
    await check('Save A, compare and reloaded schema39 sharing preserve actual eight/14-chair geometry');
    const design=await exported('storage-and-hosting'),first=design.interiors.floors.first,frame=houseModelFrame(data,design.settings),storages=first.fixtures.filter(f=>['guestStorage','clothesStorage','windowStorage'].includes(f.kind));
    assert.equal(storages.filter(f=>f.kind==='guestStorage').length,3);assert.equal(storages.filter(f=>f.kind==='clothesStorage').length,2);assert.ok(storages.some(f=>f.kind==='windowStorage'));
    const builtStorage=(await diagnostics()).roomStorageRender;assert.equal(builtStorage.length,storages.length);assert.ok(builtStorage.every(f=>f.shelves+f.drawers>0));assert.ok(builtStorage.filter(f=>f.kind==='clothesStorage').every(f=>f.garments>0));report.builtStorage=builtStorage;
    const openings=first.walls.flatMap(w=>w.openings.map(o=>({wall:w.id,...o}))).filter(o=>o.roomId==='wardrobe');assert.ok(!openings.some(o=>o.outlook==='side-garden'));report.storage={fixtures:storages,openings};
    for(const room of ['guest-1','guest-2','guest-3','wardrobe']){
      await openRoom('first',room);const item=storages.find(f=>f.roomId===room&&(room!=='wardrobe'||f.kind==='clothesStorage'));assert.ok(item);
      await turnTo(frame.toSite(item.x,item.z,first.elevation+1.1));await screenshot(room+'-storage');
    }
    await check('All three guest closets and the wardrobe side-wall banks appear in room views with the corrected apertures');
    report.shareUrl=shared.href.replace(/^http:\/\/127\.0\.0\.1:\d+/,'.');
  }
  report.status='passed';assert.deepEqual(report.errors,[]);
}catch(error){report.status='failed';report.error=error.stack||String(error);process.exitCode=1;console.error(report.error);if(page){try{report.failure=await diagnostics();await page.screenshot({path:path.join(output,'failure.png'),timeout:10000});}catch{}}}
finally{await save();await browser?.close();if(server)await new Promise(resolve=>server.close(resolve));console.log('OWNER_LIVING_RESULT '+report.status);}
