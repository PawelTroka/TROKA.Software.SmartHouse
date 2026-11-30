import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from '../vendor/three.module.js';
import {DEFAULTS,encodeState,decodeState} from '../src/state.js';
import {applyPlanExterior} from '../src/plan-exterior.js';
import {gardenGroundAt,terrainAt,frontHedgeLayout,spaLevels,spaSurfaceAt,observerForPreset} from '../src/geometry.js';
import {gardenGradingLayout,gardenGradingSummary} from '../src/garden-grading.js';
import {gardenProgram} from '../src/garden-program.js';
import {gardenFurniture,rectCorners} from '../src/layout.js';
import {footprintFit,overlapArea} from '../src/footprint-fit.js';
import {closestFootprints,gardenDimensions} from '../src/dimensions.js';
import {houseAppearanceLayout} from '../src/house-appearance.js';
import {entranceAccessLayout} from '../src/entrance-access.js';
import {garageLayout,garageProfileAt} from '../src/garage-ramp.js';
import {garageTerrainCutouts,createGarageAwarePaving} from '../src/scene-garage.js';
import {sectionalGarageDoorLayout,sectionalDoorAtProgress} from '../src/garage-door.js';
import {createSectionalGarageDoorGroup,setSectionalGarageDoorProgress} from '../src/scene-garage-door.js';
import {spaCoverAtProgress,spaCoverSurfaceAt,poolCoverParkingCheck} from '../src/spa-covers.js';
import {createPoolCoverGroup,setSpaCoverProgress} from '../src/scene-spa-covers.js';
import {createSpaAmenityGroup} from '../src/scene-spa.js';
import {designTerrainCutouts} from '../src/scene.js';
import {createWalkNavigation} from '../src/house-walk.js';
import {estimateSpaCosts} from '../src/costs.js';
import {evaluateDesignChecks} from '../src/design-checks.js';
import {spaPlanMarkup,spaCoverPlanMarkup} from '../src/diagrams.js';

const source=JSON.parse(readFileSync(new URL('../data/site-data.json',import.meta.url)));
const build=extra=>{const settings={...DEFAULTS,...extra};return {settings,data:applyPlanExterior(source,settings)};};
const near=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,`${a} differs from ${b}`);
const material=new THREE.MeshBasicMaterial();
const materials=Object.fromEntries(['deck','stone','stoneLight','wood','woodLight','metal','basin','linen','waterLight','plinth','treeBark','gold','spaGlow','fireGlow','glass'].map(k=>[k,material]));
const dispose=group=>group.traverse(o=>o.geometry?.dispose());
const bounds=o=>{o.updateWorldMatrix(true,true);return new THREE.Box3().setFromObject(o);};

test('new continuous lawn removes the rear fill step and both side routes remain physically walkable at 0.5 and 1 m raise',()=>{
  for(const fill of [.5,1]){
    const {settings:s,data:d}=build({gardenRaise:fill}),g=gardenGradingLayout(s,d),summary=gardenGradingSummary(s,d,terrainAt),walk=createWalkNavigation(d,s);
    assert.equal(g.surface,'grass');assert.equal(g.length,18);assert.equal(g.routeWidth,1.5);
    assert.ok(summary.maximumLongitudinalGrade<.065,'The measured 1.5 m-wide longitudinal grade is below 6.5% even at the highest fill');
    if(fill===.5)assert.ok(summary.maximumLongitudinalGrade<.035,'The default graded lawn stays below 3.5% longitudinal grade');
    for(const route of g.routes){
      for(const x of [route.x-.75,route.x,route.x+.75]){
        for(const y of [g.startY,d.site.rearMidpoint[1],g.endY])assert.ok(Math.abs(gardenGroundAt(x,y+.005,s,d)-gardenGroundAt(x,y-.005,s,d))<.003,'No vertical edge at a lawn transition');
        for(let y=g.startY+.01;y<g.endY-.02;y+=.1)assert.ok(Math.abs(gardenGroundAt(x,y+.01,s,d)-gardenGroundAt(x,y,s,d))/.01<.065);
      }
      let p=walk.locate([route.x,gardenGroundAt(route.x,g.startY+.3,s,d)+1.57,g.startY+.3],{maxDistance:.05});assert.ok(p);
      const finish=g.endY+.25,steps=Math.ceil((finish-p.position[2])/.04),dy=(finish-p.position[2])/steps;
      for(let i=0;i<steps;i++){const old=p;p=walk.move(p.position,[0,0,dy]);assert.ok(p&&!p.blocked);assert.ok(Math.abs(p.position[1]-old.position[1])<.025,'No sudden camera step');}
      near(p.position[2],finish);near(p.position[1],gardenGroundAt(route.x,finish,s,d)+p.eyeHeight);
      const old={...s,gradedSideGarden:false},rear=d.site.rearMidpoint[1];
      assert.ok(gardenGroundAt(route.x,rear+.001,old,d)-gardenGroundAt(route.x,rear-.001,old,d)>.49,'The archived grade is retained literally');
    }
  }
});

test('front entry uses equal metric slabs on one line and actual rotated meshes clear the first stair and garage excavation',()=>{
  const {settings:s,data:d}=build(),garage=garageLayout(s,d,{terrainAt}),house=houseAppearanceLayout(d,s,{garageLayout:garage}),gate=frontHedgeLayout(s,d).openings.find(g=>g.id==='front-pedestrian-opening');
  const a=entranceAccessLayout(house,{gate,straight:true,groundAt:(x,y)=>gardenGroundAt(x,y,s,d)}),[from,to]=a.route;
  assert.equal(a.straight,true);assert.equal(a.route.length,2);assert.ok(a.paving.length>=8);
  for(const p of a.paving){
    near(p.width,a.pathWidth);near(p.length,a.unitLength);near(p.thickness,.035);
    near((p.centre[0]-from[0])*(to[1]-from[1])-(p.centre[1]-from[1])*(to[0]-from[0]),0);
    for(const cut of garageTerrainCutouts(garage))near(overlapArea(p.footprint,cut.polygon),0);
    for(const step of a.stairs.steps)near(overlapArea(p.footprint,step.footprint),0);
    const mesh=createGarageAwarePaving(p,p.z,p.thickness,material,garage),b=bounds(mesh);
    near(b.min.x,Math.min(...p.footprint.map(v=>v[0])));near(b.max.z,Math.max(...p.footprint.map(v=>v[1])));near(b.max.y,p.z+p.thickness);dispose(mesh);
  }
  assert.ok(closestFootprints(a.paving.at(-1).footprint,a.stairs.steps[0].footprint).distance<.04,'The common-size end slab reaches the first riser with a narrow joint');
});

test('two, three and four garden loungers align feet toward the pool with all five clear routes and six route fixtures',()=>{
  for(const sides of [1,2,3]){
    const {settings:s,data:d}=build({poolSunbedSides:sides}),f=gardenFurniture(d,s),p=gardenProgram(s,d);
    assert.equal(f.sunbeds.length,sides+1);assert.equal(f.diningVisible,false);assert.deepEqual(f.pathNetwork.blocked,[]);assert.ok(f.pathNetwork.connections.every(c=>c.connected));assert.equal(f.pathNetwork.fixtureCount,6);
    for(const [i,bed]of f.sunbeds.entries()){
      assert.equal(bed.back,'west');near(bed.x,f.sunbeds[0].x);near(bed.width,2);near(bed.length,.78);assert.ok(bed.x+bed.width<p.pool.x-p.pool.coping);
      if(i)near(bed.y-f.sunbeds[i-1].y,1.1);
      for(const segment of f.pathNetwork.segments)near(overlapArea(rectCorners(bed,.08),segment.footprint),0);
    }
    const check=evaluateDesignChecks(s,d).poolCover;assert.equal(check.clear,true);assert.deepEqual(check.conflicts,[]);
  }
});

test('six real pool-cover leaves clear every water sample when closed and park below a clear near-end apron when open',()=>{
  const {settings:s,data:d}=build(),pool=gardenProgram(s,d).pool,cover=spaLevels(s,d).pool.cover,group=createPoolCoverGroup(cover,materials);
  assert.equal(cover.panels.length,6);assert.equal(cover.storage,'concealed-near-end-cassette');assert.equal(footprintFit(rectCorners(cover.apron),d.site.boundary).location,'inside');
  assert.ok(group.getObjectByName('pool-cover-fixed-apron'));
  for(const [x,y]of rectCorners(cover.apron))assert.ok(cover.apron.baseZ<gardenGroundAt(x,y,s,d),'The cassette has a skirt down to the actual ground, not a floating slab');
  try{
    for(const progress of [0,.25,.5,.75,1,0]){
      const current=setSpaCoverProgress(group,progress);
      assert.equal(current.panels.length,6);
      for(const panel of current.panels){
        const node=group.getObjectByName(panel.id);assert.ok(node);assert.equal(node.visible,panel.visible);
        if(!panel.visible){assert.ok(panel.topZ<current.surroundZ-.10);continue;}
        const b=bounds(node);near(b.min.x,panel.exposedBounds.x);near(b.max.x,panel.exposedBounds.x+panel.exposedBounds.width);near(b.min.z,panel.exposedBounds.y);near(b.max.z,panel.exposedBounds.y+panel.exposedBounds.length);near(b.min.y,panel.baseZ);near(b.max.y,panel.topZ);
      }
      if(progress===0)assert.ok(current.panels.every(p=>!p.visible));
      if(progress===1)for(let x=pool.x+.02;x<pool.x+pool.width;x+=.17)for(let y=pool.y+.02;y<pool.y+pool.length;y+=.19)assert.ok(spaCoverSurfaceAt(x,y,current),'Full water area is covered without panel seams');
    }
  }finally{dispose(group);}
  const obstacle={id:'custom-path',...cover.apron};assert.equal(poolCoverParkingCheck(cover,{boundary:d.site.boundary,features:[obstacle]}).clear,false,'The real cassette check detects a later conflicting layout');
  const closed={...s,poolCoverClosed:true},walk=createWalkNavigation(d,closed),position=[pool.x+pool.width/2,cover.rimZ+1.57,pool.y+pool.length/2];
  const dry=walk.locateFree(position,{floorHint:'garden'});assert.equal(dry.swimming,false);assert.equal(dry.surface,'pool-cover-panel-3');
  assert.ok(walk.locate(position,{maxDistance:.01}),'Closed cover is a support in physical navigation');
  walk.updateCovers(s,{pool:0});const wet=walk.locateFree(position,{floorHint:'garden'});assert.equal(wet.swimming,true);assert.equal(wet.surface,'pool-water');
  assert.equal(observerForPreset('pool',closed,d).surface,'pool-cover');assert.equal(spaSurfaceAt(position[0],position[2],closed,d).surface,'pool-cover');
  const plan=spaCoverPlanMarkup(closed,d,{X:x=>x,Y:y=>y,scale:1});assert.match(plan,/data-spa-cover="pool-cover"/);
});

test('sectional garage panels follow a real overhead path, clear the actual ceiling and stop only physical navigation while closed',()=>{
  const {settings:s,data:d}=build(),g=garageLayout(s,d,{terrainAt}),layout=sectionalGarageDoorLayout(g,s),group=createSectionalGarageDoorGroup(layout,materials);
  assert.equal(layout.supported,true);assert.equal(layout.panels.length,8);assert.ok(layout.panels.every(p=>p.angle===0));
  try{
    for(let i=0;i<=100;i++){
      const l=setSectionalGarageDoorProgress(group,i/100);assert.ok(l.maximumPanelTop<g.portal.ceilingZ);
      for(const p of l.panels){const b=bounds(group.getObjectByName(p.id));near(b.min.y,p.bottomZ);near(b.max.y,p.topZ);}
      assert.ok(bounds(group).max.y<g.portal.ceilingZ,'Sections, tracks and operator remain below the modeled slab');
    }
    const open=sectionalDoorAtProgress(layout,1);assert.ok(open.panels.every(p=>p.angle===Math.PI/2));assert.ok(open.minimumPanelUnderside>g.portal.topZ);assert.ok(open.panels.every(p=>p.along>.3));
  }finally{dispose(group);}
  const walk=createWalkNavigation(d,s),station=g.axis.frontRun-.5,[x,y]=g.at(station),z=garageProfileAt(g,station).z,start=[x,z+1.57,y],delta=[g.axis.direction[0]*1.3,0,g.axis.direction[1]*1.3];
  assert.ok(walk.locate(start,{maxDistance:.05}));const closed=walk.move(start,delta);assert.ok(Math.hypot(closed.position[0]-start[0],closed.position[2]-start[2])<.6);assert.match(walk.getDiagnostics().lastBlocking,/garage-door-section/);
  walk.updateGarageDoor({...s,garageDoorOpen:true},1);const open=walk.move(start,delta);near(open.position[0],start[0]+delta[0]);near(open.position[2],start[2]+delta[2]);
  walk.updateGarageDoor(s,0);const free=walk.moveFree(start,delta,{floorHint:'basement'});near(free.position[2],start[2]+delta[2]);
  assert.equal(sectionalGarageDoorLayout(g,{...s,sectionalGarageDoor:false}),null);
});

test('the low-maintenance rinse alternative has actual shower hardware and a dry flush pad, with plunge as an independent retained choice',()=>{
  const {settings:s,data:d}=build(),p=gardenProgram(s,d),levels=spaLevels(s,d),group=createSpaAmenityGroup(p,levels,materials),c=p.coldPlunge,z=levels.coldPlunge;
  assert.equal(c.kind,'shower');assert.equal(c.waterBounds,null);assert.equal(z.waterZ,null);assert.equal(z.cover,null);assert.equal(c.sunken,false);
  assert.equal(designTerrainCutouts(s,d).some(h=>h.x0===c.x&&h.x1===c.x+c.width&&h.y0===c.y&&h.y1===c.y+c.length),false,'The shower pad does not retain the old plunge excavation');
  try{
    const rinse=group.getObjectByName('outdoor-rinse-station');assert.ok(rinse);assert.equal(rinse.userData.wellnessCorner.continuouslyChilled,false);assert.equal(rinse.userData.wellnessCorner.basin,false);
    for(const id of ['rinse-station-column','rinse-station-rain-head','rinse-station-hand-rinse','rinse-station-linear-drain','rinse-station-flush-pad'])assert.ok(rinse.getObjectByName(id),id);
    assert.equal(group.getObjectByName('cold-plunge-water'),undefined);assert.equal(group.getObjectByName('cold-plunge'),undefined);near(bounds(rinse.getObjectByName('rinse-station-flush-pad')).max.y,z.padTopZ);
  }finally{dispose(group);}
  const walk=createWalkNavigation(d,s),pose=walk.locateFree([c.anchor[0],z.padTopZ+1.57,c.anchor[1]],{floorHint:'garden'});assert.equal(pose.swimming,false);assert.equal(pose.surface,'outdoor-shower');near(pose.position[1],z.padTopZ+pose.eyeHeight);
  const dimensions=gardenDimensions({...s,showDimensions:true},d);assert.ok(dimensions.some(r=>r.id==='outdoor-shower-height'));assert.equal(dimensions.some(r=>r.id==='cold-plunge-water-depth'),false);
  const cost=estimateSpaCosts({...s,costSpaColdPlunge:87000,costSpaRinseStation:12345},d),row=cost.rows.find(r=>r.key==='costSpaRinseStation');assert.equal(row.amount,12345);assert.equal(cost.rows.some(r=>r.key==='costSpaColdPlunge'),false);
  const old={...s,coldPlungeUse:'plunge'},oldProgramme=gardenProgram(old,d),oldLevels=spaLevels(old,d);assert.equal(oldProgramme.coldPlunge.kind,'plunge');assert.ok(oldLevels.coldPlunge.cover);near(oldLevels.coldPlunge.waterZ-oldLevels.coldPlunge.bottomZ,1.1);assert.equal(estimateSpaCosts({...old,costSpaColdPlunge:87000,costSpaRinseStation:12345},d).rows.find(r=>r.key==='costSpaColdPlunge').amount,87000);
  const plan=spaPlanMarkup(p,{X:x=>x,Y:y=>y,scale:1});assert.match(plan,/outdoor-shower/);assert.doesNotMatch(plan,/data-spa-object="cold-plunge"/);
});

test('outdoor switches and alternative preserve the exact selected state in current share links',()=>{
  const {settings:s}=build({poolCoverClosed:true,garageDoorOpen:true,coldPlungeUse:'plunge'}),roundtrip=decodeState(encodeState(s));
  for(const key of ['gradedSideGarden','straightFrontPath','poolFacingSunbeds','sectionalGarageDoor','poolCoverEnabled','poolCoverClosed','garageDoorOpen','coldPlungeUse'])assert.equal(roundtrip[key],s[key],key);
});
