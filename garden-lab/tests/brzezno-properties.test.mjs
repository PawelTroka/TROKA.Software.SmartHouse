import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SITE_OPTIONS,getSiteProfile,resolveSiteId} from '../src/sites.js';
import {STATE_VERSION,createStateModel} from '../src/state.js';
import {polygonArea,gardenQuantities,estimateCosts,estimateSpaCosts} from '../src/costs.js';
import {retainedSiteBuildings,footprintCentroid} from '../src/buildings.js';
import {pointInPolygon,terrainAt,observerForPreset,jacuzziBounds,terraceGroundReference,analyzeVisibility} from '../src/geometry.js';
import {poolBounds} from '../src/garden-program.js';
import {gardenFurniture,rectCorners,terraceStairs} from '../src/layout.js';
import {footprintFit,overlapArea,convexFootprintPieces} from '../src/footprint-fit.js';
import {gardenDimensions} from '../src/dimensions.js';
import {evaluateDesignChecks} from '../src/design-checks.js';
import {sunForSettings,localSunDirection} from '../src/solar.js';
import {UPPER_FLOOR_PRESETS} from '../src/viewpoints.js';
import {renderPlan} from '../src/diagrams.js';
import {renderBudget} from '../src/budget-view.js';

// Independent official responses retrieved before either derived dataset was
// generated. ULDK returns EPSG:2180 E,N; UUG returns the exact address point.
// https://uldk.gugik.gov.pl/?request=GetParcelById&id=226101_1.0034.197&result=geom_wkt&srid=2180
// https://uldk.gugik.gov.pl/?request=GetParcelById&id=226101_1.0034.250&result=geom_wkt&srid=2180
const fixtures=[
  {id:'orla-1',label:'Orla 1',parcel:'226101_1.0034.197',addressEN:[476332.65,727070.81],
    houseId:'ID-2261-26BC7443-22B9-FAF6-E053-CA2BA8C0FAE4',baseZ:1.29,rearBearingRange:[250,290],
    parcelEN:[[476335.669506407,727059.300405459],[476335.465362171,727078.013262117],
      [476297.424592329,727080.042400822],[476296.862439368,727078.461232565],
      [476292.604265216,727066.458144833],[476305.025857079,727064.222942031]]},
  {id:'emilii-plater-43',label:'Emilii Plater 43',parcel:'226101_1.0034.250',addressEN:[475993.39,727022.95],
    houseId:'ID-2261-26BC7443-1A3F-FAF6-E053-CA2BA8C0FAE4',baseZ:1.92,rearBearingRange:[190,220],
    houseAnchorEN:[475990.19,727025.25],
    parcelEN:[[476003.732758177,727025.162622061],[475988.680868377,727031.50297756],
      [475977.424745484,727005.29687677],[475992.171467389,726998.58105682]]},
];
const readSite=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
const near=(actual,expected,tolerance=1e-6,label='')=>assert.ok(Math.abs(actual-expected)<=tolerance,`${label}: ${actual} != ${expected} ±${tolerance}`);
const sourceArea=points=>{const origin=points[0],local=points.map(p=>p.map((v,i)=>v-origin[i]));return Math.abs(local.reduce((sum,p,i)=>{const q=local[(i+1)%local.length];return sum+p[0]*q[1]-p[1]*q[0];},0))/2;};
const toEN=(p,data)=>data.coordinates.localOriginEN.map((v,i)=>v+p[0]*data.coordinates.xUnitEN[i]+p[1]*data.coordinates.yUnitEN[i]);
const toLocal=(p,data)=>[data.coordinates.xUnitEN,data.coordinates.yUnitEN].map(axis=>axis.reduce((s,v,i)=>s+v*(p[i]-data.coordinates.localOriginEN[i]),0));
const sources=fixtures.map(fixture=>{
  const data=readSite(fixture.id+'.json'),profile=getSiteProfile(fixture.id,data),model=createStateModel(profile);
  return {...fixture,data,profile,model,settings:model.DEFAULTS};
});

for(const fixture of sources){
  const {id,label,data,profile,model,settings}=fixture;
  test(label+' uses the independently retrieved parcel and its actual address building',()=>{
    assert.equal(SITE_OPTIONS.find(site=>site.id===id)?.dataPath,'data/'+id+'.json');
    assert.equal(data.site.id,id);assert.deepEqual(data.site.parcels,[fixture.parcel]);
    const actual=data.site.boundary.slice(0,-1).map(p=>toEN(p,data));
    assert.equal(actual.length,fixture.parcelEN.length);
    for(const p of fixture.parcelEN)assert.ok(actual.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<1e-5),'Missing official boundary vertex '+p);
    const area=sourceArea(fixture.parcelEN);
    near(polygonArea(data.site.boundary),area,1e-5,'Mapped polygon area');near(data.site.area,area,.005,'Rounded published area');
    const address=toLocal(fixture.addressEN,data);
    assert.ok(pointInPolygon(address,data.site.boundary),'Exact UUG address point belongs to the selected parcel');
    assert.ok(pointInPolygon(address,data.site.house.footprint),'The mapped house contains the exact address point');
    assert.equal(data.site.house.officialId,fixture.houseId);near(data.site.house.baseZ,fixture.baseZ,.001);
    if(fixture.houseAnchorEN)assert.ok(data.site.house.footprint.map(p=>toEN(p,data)).some(p=>Math.hypot(p[0]-fixture.houseAnchorEN[0],p[1]-fixture.houseAnchorEN[1])<1e-5));
    assert.ok(data.site.house.roofPoints.length>30,'Own house retains measured LiDAR roof evidence');
    assert.ok(data.site.house.roofPoints.every(p=>p.length===3&&p.every(Number.isFinite)));
    assert.ok(data.site.house.roofTopZ>=data.site.house.roofZ);
  });

  test(label+' includes native terrain, unique surrounding volumes and traceable mapping sources',()=>{
    assert.equal(data.coordinates.horizontalCRS,'EPSG:2180');
    assert.equal(data.terrain.elevations.length,data.terrain.rows*data.terrain.columns);
    assert.ok(data.terrain.elevations.every(Number.isFinite));
    for(const [e,n] of fixture.parcelEN){
      assert.ok(e>=data.terrain.originEN[0]&&e<=data.terrain.originEN[0]+(data.terrain.columns-1)*data.terrain.cellSize);
      assert.ok(n>=data.terrain.originEN[1]&&n<=data.terrain.originEN[1]+(data.terrain.rows-1)*data.terrain.cellSize);
    }
    assert.ok(data.buildings.length>=20,'Property includes a measured neighbourhood, not only its own house');
    const all=[data.site.house,...(data.site.garage?[data.site.garage]:[]),...data.buildings];
    assert.equal(new Set(all.map(b=>b.officialId)).size,all.length,'A physical source building is included once');
    assert.ok(profile.buildingTargets.length>0,'Selected surroundings can be inspected');
    for(const b of all){assert.ok(b.footprint.length>=4);assert.ok(b.footprint.every(p=>p.every(Number.isFinite)));assert.ok([b.baseZ,b.roofZ,b.roofTopZ].every(Number.isFinite));}
    for(const pattern of [/uldk\.gugik\.gov\.pl/,/Budynki3D\/LOD1\/2024/,/NumDaneWys\/NMT/,/DanePomiaroweLAZ/])
      assert.ok(data.sources.some(source=>pattern.test(source.url)),'Missing primary source '+pattern);
    assert.ok(data.limitations.length>0,'Unknown openings, proposed layouts and data ages remain disclosed');
    assert.ok(Number.isFinite(terrainAt(...toLocal(fixture.addressEN,data),data)));
  });

  test(label+' has its own compass, solar coordinates and usable viewpoints',()=>{
    const {xUnitEN:x,yUnitEN:y,latitude,longitude}=data.coordinates;
    near(Math.hypot(...x),1);near(Math.hypot(...y),1);near(x[0]*y[0]+x[1]*y[1],0);near(x[0]*y[1]-x[1]*y[0],-1);
    assert.ok(latitude>54.4&&latitude<54.42&&longitude>18.62&&longitude<18.65);
    assert.ok(profile.rearBearing>fixture.rearBearingRange[0]&&profile.rearBearing<fixture.rearBearingRange[1],label+' garden faces its actual compass direction');
    const sun=sunForSettings({...settings,sunDate:'2026-06-21',sunMinutes:720},data);
    near(sun.latitude,latitude);near(sun.longitude,longitude);
    const rear=localSunDirection(profile.rearBearing,0,data);near(rear[0],0);near(rear[1],1);
    assert.ok(sun.elevation>45&&sun.elevation<65);
    for(const preset of ['sofa','standing','terrace','jacuzzi','garden','front','pool',...UPPER_FLOOR_PRESETS.map(p=>p.id)]){
      const eye=observerForPreset(preset,settings,data);
      assert.ok([eye.x,eye.y,eye.z,eye.groundZ].every(Number.isFinite),preset);
      assert.ok(pointInPolygon([eye.x,eye.y],data.site.boundary),preset+' stays on the selected parcel');
      if(['sofa','standing'].includes(preset))assert.ok(pointInPolygon([eye.x,eye.y],data.site.house.footprint));
    }
    const result=analyzeVisibility(observerForPreset('garden',settings,data),settings,data);
    assert.ok(Number.isFinite(result.blockedPercent));
  });

  test(label+' proposals fit the measured parcel and preserve retained buildings',()=>{
    assert.ok(data.site.furniture,'New properties need explicit furniture, never the Sternicza fallback');
    const retained=(data.site.retainedBuildingIds||[]).map(id=>{const building=data.buildings.find(b=>b.id===id);assert.ok(building,'Retained structure exists in mapped data');return building;});
    if(id==='orla-1'){assert.ok(retained.length>0,'The mapped Orla outbuilding is retained');assert.equal(data.site.garage,null,'Unknown outbuilding use is not invented as a removable garage');}
    const inside=(ring,name)=>{assert.equal(footprintFit(ring,data.site.boundary).location,'inside',name);assert.ok(overlapArea(ring,data.site.house.footprint)<1e-5,name+' avoids the mapped house');for(const b of retained)assert.ok(overlapArea(ring,b.footprint)<1e-5,name+' avoids retained '+b.id);};
    for(const pad of data.site.approachPads||[])inside(rectCorners(pad),'Front entrance proposal');
    for(const depth of [model.FIELDS.terraceDepth.min,settings.terraceDepth,model.FIELDS.terraceDepth.max]){
      const s={...settings,terraceDepth:depth,canopyDepth:depth},t=data.site.terrace,deck={...t,length:depth};
      inside(rectCorners(deck),'Terrace at '+depth+' m');
      const stairs=terraceStairs(t,depth,terraceGroundReference(s,data).drop,s,data);if(stairs.count)inside(rectCorners(stairs),'Terrace steps');
      const tub=jacuzziBounds(s,data);inside([[tub.x0,tub.y0],[tub.x1,tub.y0],[tub.x1,tub.y1],[tub.x0,tub.y1]],'Jacuzzi');
      const pool=poolBounds(s,data);assert.ok(pool);inside(rectCorners(pool,pool.coping),'Pool coping');
      assert.ok(overlapArea(rectCorners(pool,pool.coping),data.site.house.footprint)<1e-5);
      assert.ok(overlapArea(rectCorners(pool,pool.coping),rectCorners(deck))<1e-5);
      if(stairs.count)assert.ok(overlapArea(rectCorners(pool,pool.coping),rectCorners(stairs))<1e-5);
    }
    for(const designStyle of ['current','organic-japandi','portuguese-courtyard']){
      const s=model.sanitizeState({...settings,designStyle,styleHouseFinish:designStyle!=='current'}),f=gardenFurniture(data,s);
      const beds=f.resort?.items||f.sunbeds||f.loungers.map(([x,y])=>({x,y,width:.78,length:2}));
      for(const bed of beds)inside(rectCorners(bed),'Styled garden furniture');
      for(const [x,y] of f.path||[])inside(rectCorners({x,y,width:1.15,length:.9}),'Garden path');
      if(f.dining&&f.diningVisible!==false)inside(rectCorners(f.dining),'Dining');
      const review=evaluateDesignChecks(s,data);
      assert.equal(review.conflictCount,0,JSON.stringify(review.checks.filter(c=>c.severity==='conflict')));
    }
  });

  test(label+' plan, dimensions and budget describe only its own proposed scope',()=>{
    const dimensions=gardenDimensions(settings,data);assert.ok(dimensions.length>0);
    near(dimensions.find(d=>d.id==='plot-area').value,sourceArea(fixture.parcelEN),1e-5);
    for(const dimension of dimensions)assert.ok(Number.isFinite(dimension.value)&&dimension.value>=0,dimension.id);
    const frame={dataset:{mapScope:'garden'},clientWidth:1100,clientHeight:780,innerHTML:'',querySelectorAll(){return [];},querySelector(){return {addEventListener(){}};}};
    renderPlan(frame,data,settings,observerForPreset('garden',settings,data),{rays:[]});
    assert.ok(frame.innerHTML.includes(label));assert.doesNotMatch(frame.innerHTML,/NaN|undefined/);
    const noQuotes={...settings,costUsePlanningAllowances:false},cost=estimateCosts(noQuotes,data),spa=estimateSpaCosts(noQuotes,data);
    assert.equal(data.site.gardenBudgetScope,'pool-and-jacuzzi');assert.equal(spa.scopeId,'pool-and-jacuzzi');
    assert.deepEqual(spa.rows.map(row=>row.key),['costSpaPool','costSpaJacuzzi']);
    assert.equal(spa.status,'quote-required');assert.equal(cost.total,null,'Unquoted installations cannot produce a complete cost');
    assert.match(spa.rows[0].basis,new RegExp((data.site.pool.width*data.site.pool.length).toFixed(1).replace('.','\\.')+' m²'));
    assert.doesNotMatch(JSON.stringify(spa),/ks200|sewer through|seven-seat|six-person|fire lounge/i);
    assert.doesNotMatch(JSON.stringify(cost.notes),/Nadmorska|ks200/i);
    assert.doesNotMatch(JSON.stringify(cost.garden),/fire.lounge/i);
    const nodes=new Map(),element=()=>({textContent:'',innerHTML:'',dataset:{},classList:{toggle(){}}});
    const getElementById=id=>{if(!nodes.has(id))nodes.set(id,element());return nodes.get(id);};
    const panel=element(),previous=globalThis.document;
    globalThis.document={getElementById,querySelector:()=>panel};
    try{
      renderBudget(cost,noQuotes,data);
      assert.doesNotMatch(nodes.get('spa-cost-detail').innerHTML,/Nadmorska|ks200|sewer through/i);
      assert.doesNotMatch(nodes.get('garden-cost-detail').innerHTML,/fire.lounge/i);
      assert.equal(nodes.get('garden-cost-card').hidden,false);
    }finally{if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
    const unused=estimateCosts({...noQuotes,costSpaSauna:999999,costSpaColdPlunge:999999,costSpaFirepit:999999},data);
    assert.deepEqual(unused.spa,cost.spa,'Absent sauna, plunge and firepit quotes do not enter this property');
  });
}

test('concave retained footprints decompose without filling their missing corner, for either winding',()=>{
  const shape=[[0,0],[4,0],[4,1],[1,1],[1,4],[0,4]],missingCorner=[[2,2],[3,2],[3,3],[2,3]];
  for(const ring of [shape,[...shape].reverse(),[...shape,shape[0]]]){
    const pieces=convexFootprintPieces(ring);
    near(pieces.reduce((sum,piece)=>sum+polygonArea(piece),0),7);
    for(const [index,piece] of pieces.entries()){
      assert.equal(footprintFit(piece,shape).location,'inside');near(overlapArea(piece,missingCorner),0);
      for(const other of pieces.slice(index+1))near(overlapArea(piece,other),0);
    }
  }
});

test('Orla retains its unknown-use outbuilding in fit checks and excludes its footprint from fill and lawn',()=>{
  const {data,model}=sources.find(site=>site.id==='orla-1'),retained=retainedSiteBuildings(data);
  assert.ok(retained.length>0);assert.ok(retained.every(building=>building.kind!=='target'));
  const settings=model.sanitizeState({...model.DEFAULTS,designStyle:'current',styleGardenLayout:false});
  const withoutRetention={...data,site:{...data.site,retainedBuildingIds:[]}};
  const kept=gardenQuantities(settings,data),omitted=gardenQuantities(settings,withoutRetention);
  const xs=data.site.boundary.map(p=>p[0]),ys=data.site.boundary.map(p=>p[1]),rear=[[Math.min(...xs),data.site.rearMidpoint[1]],[Math.max(...xs),data.site.rearMidpoint[1]],[Math.max(...xs),Math.max(...ys)],[Math.min(...xs),Math.max(...ys)]];
  const occupiedRear=retained.reduce((sum,building)=>sum+overlapArea(building.footprint,rear),0);
  assert.ok(occupiedRear>30,'Independent mapped outbuilding occupies a meaningful rear-garden area');
  near(omitted.automaticArea-kept.automaticArea,occupiedRear,1e-5,'No fill beneath the retained structure');
  const keptGarden=estimateCosts(settings,data).garden.quantities,omittedGarden=estimateCosts(settings,withoutRetention).garden.quantities;
  assert.ok(keptGarden.lawnArea<omittedGarden.lawnArea,'No lawn finish is budgeted over the retained structure');
  const centre=footprintCentroid(retained[0].footprint),pool=data.site.pool;
  const clash={...data,site:{...data.site,pool:{...pool,x:centre[0]-pool.width/2,y:centre[1]-pool.length/2}}};
  const review=evaluateDesignChecks(settings,clash);
  assert.ok(review.checks.some(check=>check.severity==='conflict'&&check.id==='pool-retained-'+retained[0].id),'Pool collision with retained building must be reported');
  for(const file of ['site-data.json','korzeniowskiego-40.json','nadmorska-17.json'])assert.deepEqual(retainedSiteBuildings(readSite(file)),[]);
});

test('Brzeźno shares and saved comparisons stay isolated across all registered properties',()=>{
  for(const {id,model,settings} of sources){
    const customized=model.sanitizeState({...settings,hedgeRear:3.1,designStyle:'organic-japandi'}),share=model.encodeState(customized);
    assert.equal(resolveSiteId('?site=sternicza-11','#'+share),id);assert.deepEqual(model.decodeState(share),customized);
    assert.equal(resolveSiteId('?site='+id,'#v=5&hedgeRear=10'),'sternicza-11');
    for(const other of SITE_OPTIONS.filter(option=>option.id!==id)){
      const otherData=readSite(other.dataPath.replace(/^data\//,'')),otherModel=createStateModel(getSiteProfile(other.id,otherData));
      assert.deepEqual(otherModel.decodeState(share),otherModel.DEFAULTS);
      assert.deepEqual(otherModel.migrateSavedState(customized,STATE_VERSION),otherModel.DEFAULTS);
    }
    const forced=model.sanitizeState({...settings,interiorEnabled:true,planExteriorApplied:true,basementGarageEnabled:true,pavilionEnabled:true,ownerLivingUpgrade:true,gardenProgram:'spa-pool-grove'});
    assert.equal(forced.interiorEnabled,false);assert.equal(forced.planExteriorApplied,false);assert.equal(forced.basementGarageEnabled,false);assert.equal(forced.pavilionEnabled,false);assert.equal(forced.ownerLivingUpgrade,false);assert.equal(forced.gardenProgram,'classic');
  }
});
