import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {seasonalState,seasonalSurfaceLayout,SEASONAL_BUDGET} from '../src/seasonal-effects.js';
import {createSeasonalEffects} from '../src/scene-seasonal-effects.js';
import {SMART_LIGHT_SCENES,smartLightingState,smartInteriorLayout} from '../src/smart-lighting.js';
import {createSmartExteriorLighting,createSmartInteriorLighting} from '../src/scene-smart-lighting.js';
import {createInteriorTaskLights} from '../src/interior-lighting.js';
import {getHouseFloorPlan} from '../src/house-model.js';
import {createStateModel} from '../src/state.js';
import {getSiteProfile} from '../src/sites.js';
import {pointInPolygon} from '../src/geometry.js';
import {overlapArea} from '../src/footprint-fit.js';
import {existingFoliageActive} from '../src/existing-vegetation.js';
import {sterniczaRoofEnvelope} from '../src/house-roof.js';
import {createSharedHouseModel} from '../src/scene-house-model.js';
import {applyPlanExterior} from '../src/plan-exterior.js';
import {terrainAt} from '../src/geometry.js';
import {createExistingVegetationGroup} from '../src/scene-existing-vegetation.js';

const data=JSON.parse(readFileSync(new URL('../data/site-data.json',import.meta.url)));
const defaults=createStateModel(getSiteProfile('sternicza-11',data)).DEFAULTS;
const settings={...defaults,seasonalEffects:true,winterSnow:true,smartLightsEnabled:true,smartLightScene:'warm',smartInteriorIntensity:70,smartExteriorIntensity:60,sceneMotion:true,
  designStyle:'hidden-bali',interiorLayout:'renovation',sunEnabled:true,sunDate:'2026-12-21',terraceCoverType:'balcony',canopyWidth:10.77,canopyDepth:4};
const night={enabled:true,elevation:-18};
const finiteGeometry=root=>root.traverse(o=>{if(o.geometry?.attributes.position)for(const value of o.geometry.attributes.position.array)assert.ok(Number.isFinite(value),o.name);});

test('season dates give a snowy winter, spring flowers and autumn colour without claiming current weather',()=>{
  assert.ok(seasonalState(settings).snow>.98);
  assert.equal(seasonalState({...settings,sunDate:'2027-01-15'}).snow,1);
  assert.equal(seasonalState({...settings,sunDate:'2026-06-21'}).snow,0);
  assert.ok(seasonalState({...settings,sunDate:'2026-04-20'}).spring>.95);
  assert.ok(seasonalState({...settings,sunDate:'2026-10-10'}).autumn>.95);
  assert.equal(seasonalState({...settings,winterSnow:false}).snow,0);
  assert.equal(seasonalState({...settings,seasonalEffects:false}).snow,0);
  assert.equal(seasonalState({sunDate:'2026-12-21'}).enabled,false,'Historical states do not acquire a new effect implicitly');
  for(const date of ['bad','2026-02-31','2026-13-01','']){const result=seasonalState({...settings,sunDate:date});assert.equal(result.date,'2026-06-21');assert.equal(result.snow,0);}
  assert.equal(seasonalState({...settings,sunDate:'2028-02-29'}).season,'winter');
});

test('snow stays on open plot ground and exact roof planes, clear of water, interiors and access',()=>{
  const layout=seasonalSurfaceLayout(settings,data),roof=sterniczaRoofEnvelope(data.site.house);
  assert.ok(layout.cells.length>200);assert.ok(layout.cells.length<=SEASONAL_BUDGET.maximumGroundCells);
  for(const cell of layout.cells){
    const ring=cell.ring.map(p=>p.slice(0,2));assert.ok(ring.every(p=>pointInPolygon(p,data.site.boundary)));
    for(const obstacle of layout.exclusions)assert.ok(overlapArea(ring,obstacle)<1e-8,'Snow cells do not span a basin, house or access clearance');
  }
  assert.ok(layout.snowRoofFaces.length>=roof.surfaceFaces.length);
  for(let i=0;i<roof.surfaceFaces.length;i++)for(let j=0;j<3;j++){
    const before=roof.surfaceFaces[i][j],after=layout.snowRoofFaces[i][j];assert.equal(after[0],before[0]);assert.equal(after[1],before[1]);assert.ok(Math.abs(after[2]-before[2]-.035)<1e-10);
  }
  assert.equal(seasonalSurfaceLayout({...settings,seasonalEffects:false},data).cells.length,0);
});

test('bounded snowfall reuses a single buffer, stops with motion off and adds no lights or shadow passes',()=>{
  const effect=createSeasonalEffects(settings,data);try{
    assert.ok(effect.diagnostics.snowflakes>0&&effect.diagnostics.snowflakes<=128);assert.ok(effect.diagnostics.drawCalls<=4);
    assert.equal(effect.diagnostics.additionalLights,0);assert.equal(effect.diagnostics.shadowMaps,0);
    assert.equal(effect.diagnostics.analysisGeometryChanged,false);assert.equal(effect.diagnostics.weatherSource,'illustrative-selected-date');
    const flakes=effect.group.getObjectByName('bounded-winter-snowfall'),buffer=flakes.geometry.attributes.position.array;
    assert.equal(effect.update(2,true),true);const before=buffer.slice();assert.equal(effect.update(2.01,true),false);
    assert.equal(effect.update(3,true),true);assert.equal(flakes.geometry.attributes.position.array,buffer);assert.notDeepEqual(buffer,before);
    const frozen=buffer.slice();effect.update(5,false);assert.equal(flakes.visible,false);assert.deepEqual(buffer,frozen);
    effect.update(6,true);assert.equal(flakes.visible,true);finiteGeometry(effect.group);
  }finally{effect.dispose();}
  const svg=createSeasonalEffects(settings,data,{svgMode:true});try{assert.equal(svg.group.getObjectByName('bounded-winter-snowfall'),undefined);}finally{svg.dispose();}
});

test('spring and autumn accents are deterministic and never change the foliage-analysis override',()=>{
  for(const date of ['2026-04-20','2026-06-21','2026-10-10']){
    const options={...settings,sunDate:date},a=seasonalSurfaceLayout(options,data),b=seasonalSurfaceLayout(options,data);
    assert.deepEqual(a.accents,b.accents);assert.ok(a.accents.length>0&&a.accents.length<=144);
    for(const leafType of ['deciduous','evergreen'])for(const existingLeafMode of ['auto','summer','winter'])
      assert.equal(existingFoliageActive({...options,existingLeafMode},{leafType}),existingFoliageActive({...options,seasonalEffects:false,existingLeafMode},{leafType}));
  }
});

test('historical vegetation renders identical colours and geometry, while only enabled deciduous foliage gets an autumn tint',()=>{
  const record={x:22,y:27,baseZ:2,topZ:9,crownBaseZ:4,radiusX:2,radiusY:2,rotation:0};
  const sample={site:{id:'sternicza-11'},buildings:[],existingVegetation:{siteId:'sternicza-11',canopies:[{...record,id:'deciduous',leafType:'deciduous'},{...record,x:27,id:'evergreen',leafType:'evergreen'}]}};
  const base={sunDate:'2026-10-10',existingLeafMode:'auto'},old=createExistingVegetationGroup(sample,base),off=createExistingVegetationGroup(sample,{...base,seasonalEffects:false}),on=createExistingVegetationGroup(sample,{...base,seasonalEffects:true});
  const crowns=g=>g.children.filter(m=>m.name.startsWith('existing-canopies-'));
  try{
    const a=crowns(old),b=crowns(off),c=crowns(on);assert.equal(a.length,2);
    for(let i=0;i<2;i++){
      assert.deepEqual(a[i].instanceColor.array,b[i].instanceColor.array);
      assert.deepEqual(a[i].geometry.attributes.position.array,b[i].geometry.attributes.position.array);
      assert.deepEqual(a[i].instanceMatrix.array,c[i].instanceMatrix.array);
      assert.deepEqual(a[i].geometry.attributes.position.array,c[i].geometry.attributes.position.array);
    }
    assert.notDeepEqual(a[0].instanceColor.array,c[0].instanceColor.array);assert.deepEqual(a[1].instanceColor.array,c[1].instanceColor.array);
  }finally{for(const root of [old,off,on]){const geometries=new Set(),materials=new Set();root.traverse(o=>{if(o.geometry)geometries.add(o.geometry);if(o.material)materials.add(o.material);if(o.isInstancedMesh)o.dispose();});geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());}}
});

test('smart scenes use independent interior and exterior dimmers with the existing solar fade',()=>{
  const warm=smartLightingState(night,settings);assert.equal(warm.interiorStrength,.7);assert.equal(warm.exteriorStrength,.6);
  assert.equal(smartLightingState(night,{...settings,nightGardenLights:false}).interiorStrength,.7);
  assert.equal(smartLightingState(night,{...settings,smartExteriorIntensity:0}).exteriorStrength,0);
  assert.equal(smartLightingState(night,{...settings,smartInteriorIntensity:0}).interiorStrength,0);
  assert.equal(smartLightingState({enabled:true,elevation:15},settings).interiorStrength,0);
  assert.equal(smartLightingState(night,{...settings,sunEnabled:false}).exteriorStrength,0);
  assert.equal(smartLightingState(night,{...settings,smartLightsEnabled:false}).interiorStrength,0);
  assert.equal(smartLightingState(night,{...settings,smartLightsEnabled:undefined}).enabled,false);
  for(const mode of SMART_LIGHT_SCENES){const v=smartLightingState(night,{...settings,smartLightScene:mode.id});assert.ok(v.interiorStrength>0&&v.interiorStrength<=1);assert.ok(v.exteriorStrength>0&&v.exteriorStrength<=1);assert.equal(v.colors.length,3);}
  assert.ok(smartLightingState(night,{...settings,smartLightScene:'cinema'}).interiorStrength<warm.interiorStrength*.3);
  assert.equal(smartLightingState(night,{...settings,smartLightScene:'unknown'}).scene,'warm');
  for(const bad of [NaN,Infinity,-20,150,'bright',null]){const value=smartLightingState(night,{...settings,smartInteriorIntensity:bad,smartExteriorIntensity:bad});assert.ok(value.interiorStrength>=0&&value.interiorStrength<=1);assert.ok(value.exteriorStrength>=0&&value.exteriorStrength<=1);}
});

test('slow colour drift needs both scene motion and a motion-capable viewer',()=>{
  const options={...settings,smartLightScene:'party'};
  assert.ok(smartLightingState(night,options,21,true).phase>0);
  assert.equal(smartLightingState(night,options,21,false).phase,0);
  assert.equal(smartLightingState(night,{...options,sceneMotion:false},21,true).phase,0);
  assert.equal(smartLightingState(night,settings,21,true).phase,0,'Warm everyday remains steady');
});

test('interior fixtures use real ceiling, cabinet and display dimensions with a fixed task-light pool',()=>{
  const plan=getHouseFloorPlan({floor:'ground',settings,data}),layout=smartInteriorLayout(plan),fixture=createSmartInteriorLighting(plan,settings);
  const lamps=createInteriorTaskLights(layout.taskSpecs,'#ffd8a5');try{
    assert.ok(layout.segments.some(s=>s.role==='cove'));assert.ok(layout.segments.some(s=>s.role==='cabinet'));
    for(const segment of layout.segments.filter(s=>s.role==='cove'))assert.equal(segment.a[1],plan.elevation+plan.clearHeight-.09);
    assert.ok(lamps.count>=2&&lamps.count<=3);assert.ok(lamps.root.children.every(l=>!l.castShadow&&l.distance<=7.8));
    const bright=smartLightingState(night,settings);lamps.update(0,bright);assert.ok(lamps.root.children.every(l=>l.intensity>5));
    const cinema=smartLightingState(night,{...settings,smartLightScene:'cinema'});lamps.update(0,cinema);
    const kitchen=lamps.root.children.find(l=>l.userData.task),living=lamps.root.children.find(l=>!l.userData.task);assert.ok(kitchen.intensity>living.intensity*2,'A dim cinema scene retains useful kitchen task light');
    lamps.update(0,smartLightingState(night,{...settings,smartInteriorIntensity:0}));assert.ok(lamps.root.children.every(l=>l.intensity===0));
    fixture.apply(bright);finiteGeometry(fixture.group);assert.equal(fixture.diagnostics.additionalLights,0);
  }finally{fixture.dispose();lamps.dispose();}
  const testDisplay={...plan,fixtures:[{id:'tv',kind:'wallTv',x:8.35,z:4.79,screenFront:[0,-1],screenWidth:1.881732,screenHeight:1.058474,mountHeight:1.28}]};
  const bias=smartInteriorLayout(testDisplay).segments.filter(s=>s.role==='tv-bias');assert.equal(bias.length,4);
  const positions=bias.flatMap(s=>[s.a,s.b]);assert.ok(positions.every(p=>Math.abs(p[2]-(4.79+.026))<1e-10));
  assert.ok(Math.abs((Math.min(...positions.map(p=>p[0]))+Math.max(...positions.map(p=>p[0])))/2-8.35)<1e-10);
});

test('smart exterior fixtures are batched, have at most two new lights and no underwater Govee emitters',()=>{
  const fixture=createSmartExteriorLighting(settings,data);try{
    assert.ok(fixture.diagnostics.eavesNodes>20&&fixture.diagnostics.eavesNodes<=72);assert.ok(fixture.diagnostics.drawCalls<=5);
    assert.equal(fixture.diagnostics.additionalLights,2);assert.equal(fixture.diagnostics.shadowMaps,0);assert.equal(fixture.diagnostics.deviceIntegration,false);
    assert.ok(fixture.layout.segments.every(s=>['eaves','soffit','terrace-neon'].includes(s.role)));
    fixture.apply(smartLightingState(night,settings));const lights=[];fixture.group.traverse(o=>{if(o.isLight)lights.push(o);});assert.equal(lights.length,2);assert.ok(lights.every(l=>l.intensity>0&&!l.castShadow));finiteGeometry(fixture.group);
    fixture.apply(smartLightingState(night,{...settings,smartExteriorIntensity:0}));assert.ok(lights.every(l=>l.intensity===0));
  }finally{fixture.dispose();}
  const off=createSmartExteriorLighting({...settings,smartLightsEnabled:false},data);try{assert.equal(off.diagnostics.fixtureCount,0);assert.equal(off.diagnostics.additionalLights,0);}finally{off.dispose();}
});

test('cove runs reserve physical space for ceiling speakers and tall cupboards',()=>{
  const plan={floor:'ground',clearHeight:2.7,elevation:0,rooms:[{id:'lounge',kind:'living',polygon:[[0,0],[4,0],[4,3],[0,3]]}],fixtures:[
    {id:'height-speaker',kind:'speaker',ceilingMounted:true,x:2,z:.16,width:.14,depth:.23,height:.235,mountHeight:2.51},
    {id:'cupboard',kind:'wardrobe',x:3,z:2.70,width:1,depth:.6,height:2.7},
  ]};
  const cove=smartInteriorLayout(plan).segments.filter(s=>s.role==='cove');assert.ok(cove.length>4,'The interrupted runs split around the housings');
  for(const s of cove){
    if(Math.abs(s.a[2]-.16)<1e-8&&Math.abs(s.b[2]-.16)<1e-8)assert.ok(Math.max(s.a[0],s.b[0])<=1.83+1e-8||Math.min(s.a[0],s.b[0])>=2.17-1e-8);
    if(Math.abs(s.a[2]-2.84)<1e-8&&Math.abs(s.b[2]-2.84)<1e-8)assert.ok(Math.max(s.a[0],s.b[0])<=2.455+1e-8||Math.min(s.a[0],s.b[0])>=3.545-1e-8);
  }
  const first=getHouseFloorPlan({floor:'first',settings,data}),focused=smartInteriorLayout(first,{focusRoomId:'spa-bath'});
  assert.equal(focused.taskSpecs[0].roomId,'spa-bath');assert.equal(focused.taskSpecs.length,3);
});

test('the assembled smart house keeps the three-plus-two source budget and actual interior illumination',()=>{
  const previous=globalThis.document,ctx=new Proxy({},{get:()=>()=>{}});globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};let model;
  try{
    const mapped=applyPlanExterior(data,settings);model=createSharedHouseModel(mapped,settings,{terrainAt});
    const main=model.root.getObjectByName('interior-task-lighting'),basement=model.root.getObjectByName('basement-task-lighting');
    assert.equal(main.children.length,3);assert.equal(basement.children.length,2);assert.ok(basement.children.every(l=>l.intensity>0),'Useful basement task minimum survives construction');
    model.updateLighting(0,smartLightingState(night,settings));assert.ok(main.children.every(l=>l.intensity>5&&!l.castShadow));
    assert.ok(model.root.userData.smartLighting.interiorFixtures>50);assert.equal(model.root.userData.smartLighting.pointLights,5);
    model.updateLighting(0,smartLightingState(night,{...settings,smartInteriorIntensity:0}));assert.ok([...main.children,...basement.children].every(l=>l.intensity===0));
  }finally{model?.dispose();if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});
