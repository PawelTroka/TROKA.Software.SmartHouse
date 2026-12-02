import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {SITE_OPTIONS,getSiteProfile,resolveSiteId} from '../src/sites.js';
import {STATE_VERSION,createStateModel} from '../src/state.js';
import {polygonArea,estimateCosts,estimateSpaCosts} from '../src/costs.js';
import {retainedSiteBuildings} from '../src/buildings.js';
import {pointInPolygon,terrainAt,observerForPreset,jacuzziBounds,terraceGroundReference,analyzeVisibility} from '../src/geometry.js';
import {poolBounds} from '../src/garden-program.js';
import {gardenFurniture,rectCorners,terraceStairs} from '../src/layout.js';
import {footprintFit,overlapArea} from '../src/footprint-fit.js';
import {gardenDimensions} from '../src/dimensions.js';
import {evaluateDesignChecks} from '../src/design-checks.js';
import {sunForSettings,localSunDirection} from '../src/solar.js';
import {UPPER_FLOOR_PRESETS} from '../src/viewpoints.js';
import {renderPlan} from '../src/diagrams.js';
import {existingCanopyRecords,existingCanopyVolumes,existingVegetationSummary} from '../src/existing-vegetation.js';
import {prepareSunGeometry} from '../src/shade.js';
import {treeRayIntersection} from '../src/screening-trees.js';
import {contextParcelOutline,siteContextSummary} from '../src/site-context.js';
import {contextTerrainAt,neighborhoodBounds} from '../src/neighborhood.js';

// Independent official responses acquired before the derived dataset existed.
// ULDK returns native EPSG:2180 E,N and UUG identifies the exact address point.
// https://uldk.gugik.gov.pl/?request=GetParcelById&id=226101_1.0041.492/2&result=geom_wkt&srid=2180
// https://uldk.gugik.gov.pl/?request=GetParcelById&id=226101_1.0041.492/1&result=geom_wkt&srid=2180
const id='jaskowa-dolina-51',label='Jaśkowa Dolina 51',parcel='226101_1.0041.492/2';
const addressEN=[473915.84,723081.22];
const parcelEN=[[473929.019866497,723085.035596346],[473893.503908216,723116.3930283],
  [473882.088208378,723102.882272439],[473895.591442622,723088.118463916],[473912.883018011,723069.153120453]];
const excludedEN=[[473930.617412444,723083.513730576],[473929.019866497,723085.035596346],
  [473912.883018011,723069.153120453],[473913.385555368,723068.646257169],[473917.845049131,723069.48250989]];
const houseId='ID-2261-26BC7443-0B9F-FAF6-E053-CA2BA8C0FAE4';
const houseEN=[[473914.23,723092.39],[473920.96,723086.12],[473912.01,723076.12],
  [473907.28,723080.35],[473909.44,723082.57],[473907.21,723084.57]];
const readSite=file=>JSON.parse(readFileSync(new URL('../data/'+file,import.meta.url)));
const data=readSite(id+'.json'),profile=getSiteProfile(id,data),model=createStateModel(profile),settings=model.DEFAULTS;
const near=(actual,expected,tolerance=1e-6,message='')=>assert.ok(Math.abs(actual-expected)<=tolerance,`${message}: ${actual} != ${expected} ±${tolerance}`);
const sourceArea=points=>{const origin=points[0],local=points.map(p=>p.map((v,i)=>v-origin[i]));return Math.abs(local.reduce((sum,p,i)=>{const q=local[(i+1)%local.length];return sum+p[0]*q[1]-p[1]*q[0];},0))/2;};
const toEN=p=>data.coordinates.localOriginEN.map((v,i)=>v+p[0]*data.coordinates.xUnitEN[i]+p[1]*data.coordinates.yUnitEN[i]);
const toLocal=p=>[data.coordinates.xUnitEN,data.coordinates.yUnitEN].map(axis=>axis.reduce((sum,v,i)=>sum+v*(p[i]-data.coordinates.localOriginEN[i]),0));
function exactNativeRing(local,expected,name){
  const actual=local.slice(0,-1).map(toEN);assert.equal(actual.length,expected.length,name+' vertex count');
  for(const p of expected)assert.ok(actual.some(q=>Math.hypot(p[0]-q[0],p[1]-q[1])<1e-5),name+' missing official vertex '+p);
}

test('Jaśkowa selects its exact mapped address, parcel and LoD1 house rather than another property',()=>{
  const option=SITE_OPTIONS.find(site=>site.id===id);assert.equal(option.label,label);assert.equal(option.dataPath,'data/'+id+'.json');
  assert.equal(data.site.id,id);assert.deepEqual(data.site.parcels,[parcel]);
  exactNativeRing(data.site.boundary,parcelEN,'Parcel');exactNativeRing(data.site.house.footprint,houseEN,'House');
  near(polygonArea(data.site.boundary),sourceArea(parcelEN),1e-5,'Mapped parcel area');
  near(data.site.area,sourceArea(parcelEN),.005,'Published parcel area');
  near(polygonArea(data.site.house.footprint),115.33270000005597,1e-5,'Native LoD1 footprint');
  const address=toLocal(addressEN);assert.ok(pointInPolygon(address,data.site.boundary));assert.ok(pointInPolygon(address,data.site.house.footprint));
  assert.equal(data.site.house.officialId,houseId);near(data.site.house.baseZ,36.61,.001,'LoD1 ground datum');
  assert.ok(data.site.house.roofPoints.length>30,'Measured roof returns are retained');
  assert.ok(data.site.house.roofPoints.every(p=>p.length===3&&p.every(Number.isFinite)));
  assert.ok(data.site.house.roofTopZ>=data.site.house.roofZ);
});

test('Jaśkowa excludes the separately mapped frontage strip and does not invent access ownership',()=>{
  const strip=data.site.excludedAdjacentParcels.find(part=>part.id==='226101_1.0041.492/1');assert.ok(strip);
  exactNativeRing(strip.footprint,excludedEN,'Excluded frontage strip');
  const excludedArea=sourceArea(excludedEN);near(excludedArea,59.013988179,1e-6);
  near(strip.areaM2,excludedArea,1e-5,'Excluded parcel area');
  near(overlapArea(strip.footprint,data.site.boundary),0,1e-7,'No excluded area enters the modeled parcel');
  const context=data.contextParcels.find(part=>part.id===strip.id);assert.ok(context);
  near(context.area,excludedArea,1e-5);assert.equal(context.includedInSite,false);assert.equal(context.saleScopeVerified,false);
  assert.deepEqual(context.boundary,strip.footprint,'The drawn context uses the separately mapped polygon');
  const summary=siteContextSummary(data);assert.equal(summary.contextParcels.length,1);
  assert.equal(summary.contextParcels[0].includedInSite,false);assert.equal(summary.contextParcels[0].saleScopeVerified,false);
  const outline=contextParcelOutline(context);assert.deepEqual(outline[0],outline.at(-1));
  const distanceToSegment=(p,a,b)=>{const dx=b[0]-a[0],dy=b[1]-a[1],length2=dx*dx+dy*dy,t=length2?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/length2)):0;return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);};
  for(const p of outline){
    const gap=Math.min(...context.boundary.map((a,i)=>distanceToSegment(p,a,context.boundary[(i+1)%context.boundary.length])));
    assert.ok(gap<1e-8,'The terrain-following context outline remains on the original cadastral segments');
  }
  for(const corner of context.boundary)assert.ok(outline.some(p=>Math.hypot(p[0]-corner[0],p[1]-corner[1])<1e-8));
  assert.deepEqual(estimateCosts(settings,data),estimateCosts(settings,{...data,contextParcels:[]}),"Drawing nearby context cannot enlarge Jaśkowa's budget");
  assert.match(strip.reason,/ownership|access/i);
  assert.match(JSON.stringify(data.limitations),/492\/1/);
  assert.match(JSON.stringify(data.limitations),/access|ownership/i);
  assert.ok(data.sources.some(source=>String(source.url).includes('226101_1.0041.492/1')));
  assert.equal(data.site.parcels.includes(strip.id),false);
  assert.ok(sourceArea(parcelEN)+excludedArea>data.site.area+59,'The combined area cannot replace the selected cadastral parcel');
});

test('Jaśkowa preserves the reported but unlocated stream as an unresolved design constraint',()=>{
  assert.equal(data.site.watercourseStatus,'reported-unlocated');assert.deepEqual(data.watercourses,[]);
  assert.match(data.site.contextNote,/channel position.*not.*georeferenced/i);
  assert.match(data.site.contextNote,/No stream line or bridge is modelled/);
  assert.match(JSON.stringify(data.limitations),/clearance is unverified/i);
  for(const designStyle of ['current','organic-japandi','portuguese-courtyard']){
    const report=evaluateDesignChecks(model.sanitizeState({...settings,designStyle}),data),check=report.checks.find(item=>item.id==='watercourse-survey');
    assert.equal(check?.severity,'verify');assert.match(check.detail,/cannot establish clearance/);
    assert.match(check.action,/Survey the channel/);assert.match(check.action,/No bridge or channel alteration is assumed/);
  }
  assert.match(JSON.stringify(data.limitations),/Stream survey.*excluded.*budget/);
});

test('Jaśkowa uses native terrain, distinct mapped neighbours and traceable height evidence',()=>{
  assert.equal(data.coordinates.horizontalCRS,'EPSG:2180');
  assert.equal(data.terrain.elevations.length,data.terrain.rows*data.terrain.columns);
  assert.ok(data.terrain.elevations.every(Number.isFinite));
  for(const [e,n] of parcelEN){
    assert.ok(e>=data.terrain.originEN[0]&&e<=data.terrain.originEN[0]+(data.terrain.columns-1)*data.terrain.cellSize);
    assert.ok(n>=data.terrain.originEN[1]&&n<=data.terrain.originEN[1]+(data.terrain.rows-1)*data.terrain.cellSize);
  }
  assert.ok(data.buildings.length>0&&profile.buildingTargets.length>0,'Mapped neighbours support actual sightline analysis');
  const buildings=[data.site.house,...(data.site.garage?[data.site.garage]:[]),...data.buildings];
  assert.equal(new Set(buildings.map(building=>building.officialId)).size,buildings.length,'Each physical source building appears once');
  for(const building of buildings){
    assert.ok(building.footprint.length>=4&&building.footprint.every(p=>p.every(Number.isFinite)));
    assert.ok([building.baseZ,building.roofZ,building.roofTopZ].every(Number.isFinite));
  }
  for(const pattern of [/uldk\.gugik\.gov\.pl/,/Budynki3D\/LOD1\/2024/,/NumDaneWys\/NMT/,/DanePomiaroweLAZ/])
    assert.ok(data.sources.some(source=>pattern.test(source.url)),'Missing primary source '+pattern);
  assert.ok(Number.isFinite(terrainAt(...toLocal(addressEN),data)));
  assert.equal(data.site.garage,null,'No unknown structure is invented as a removable garage');
  assert.deepEqual(retainedSiteBuildings(data),[],'The native footprint query found only the address house on this parcel');
});

test('Jaśkowa renders measured ground beneath every canopy envelope without clamping the context crop',()=>{
  const bounds=neighborhoodBounds(data),grid=data.contextTerrain;
  assert.equal(grid.elevations.length,grid.rows*grid.columns);assert.ok(grid.elevations.every(Number.isFinite));
  for(const canopy of existingCanopyRecords(data)){
    const radians=(canopy.rotation||0)*Math.PI/180,cos=Math.cos(radians),sin=Math.sin(radians);
    const radiusX=Math.hypot(canopy.radiusX*cos,canopy.radiusY*sin),radiusY=Math.hypot(canopy.radiusX*sin,canopy.radiusY*cos);
    assert.ok(canopy.x-radiusX>=bounds.minX-1e-6&&canopy.x+radiusX<=bounds.maxX+1e-6&&
      canopy.y-radiusY>=bounds.minY-1e-6&&canopy.y+radiusY<=bounds.maxY+1e-6,canopy.id+' crown extends beyond the rendered ground');
  }
  const maxE=grid.originEN[0]+(grid.columns-1)*grid.cellSize,maxN=grid.originEN[1]+(grid.rows-1)*grid.cellSize;
  // A local bounding box of a rotated raster does not prove coverage. Check
  // the actual native grid coordinates at all four rendered-ground corners.
  for(const x of [bounds.minX,bounds.maxX])for(const y of [bounds.minY,bounds.maxY]){
    const [e,n]=toEN([x,y]);
    assert.ok(e>=grid.originEN[0]-1e-6&&e<=maxE+1e-6&&n>=grid.originEN[1]-1e-6&&n<=maxN+1e-6,
      `Rendered ground corner ${x}, ${y} requires real context samples, not edge clamping`);
    assert.ok(Number.isFinite(contextTerrainAt(x,y,data)));
  }
});

test('Jaśkowa sun, compass and viewpoints use its north-west garden and local elevations',()=>{
  const {xUnitEN:x,yUnitEN:y,latitude,longitude}=data.coordinates;
  near(Math.hypot(...x),1);near(Math.hypot(...y),1);near(x[0]*y[0]+x[1]*y[1],0);near(x[0]*y[1]-x[1]*y[0],-1);
  near(latitude,54.37123334283457,1e-10);near(longitude,18.598201884562393,1e-10);
  near(profile.rearBearing,315.1285812152692,1e-7);assert.equal(profile.rearBearingLabel,'NW');
  const sun=sunForSettings({...settings,sunDate:'2026-06-21',sunMinutes:720},data);
  near(sun.latitude,latitude);near(sun.longitude,longitude);assert.ok(sun.elevation>45&&sun.elevation<65);
  const rear=localSunDirection(profile.rearBearing,0,data);near(rear[0],0);near(rear[1],1);
  for(const preset of ['sofa','standing','terrace','jacuzzi','garden','front','pool',...UPPER_FLOOR_PRESETS.map(p=>p.id)]){
    const eye=observerForPreset(preset,settings,data);
    assert.ok([eye.x,eye.y,eye.z,eye.groundZ].every(Number.isFinite),preset);
    assert.ok(pointInPolygon([eye.x,eye.y],data.site.boundary),preset+' stays on the selected parcel');
    if(['sofa','standing'].includes(preset))assert.ok(pointInPolygon([eye.x,eye.y],data.site.house.footprint));
  }
  const visibility=analyzeVisibility(observerForPreset('garden',settings,data),settings,data);
  assert.ok(Number.isFinite(visibility.blockedPercent));
});

test('Jaśkowa terrace, spa, paths and furnishings fit the mapped parcel for every permitted terrace depth',()=>{
  assert.ok(data.site.furniture,'The proposal has explicit Jaśkowa furniture');
  assert.equal(model.FIELDS.terraceDepth.max,3.6);
  const tooDeep=model.decodeState('v=23&site='+id+'&terraceDepth=6&canopyDepth=6');
  assert.equal(tooDeep.terraceDepth,3.6);assert.equal(tooDeep.canopyDepth,3.6,'Old links cannot enlarge the proposed envelope beyond the measured fit');
  const inside=(ring,name)=>{
    assert.equal(footprintFit(ring,data.site.boundary).location,'inside',name);
    assert.ok(overlapArea(ring,data.site.house.footprint)<1e-5,name+' avoids the mapped house');
  };
  for(const pad of data.site.approachPads||[])inside(rectCorners(pad),'Entrance proposal');
  for(const depth of [model.FIELDS.terraceDepth.min,settings.terraceDepth,model.FIELDS.terraceDepth.max]){
    const state={...settings,terraceDepth:depth,canopyDepth:depth},terrace=data.site.terrace,deck={...terrace,length:depth};
    inside(rectCorners(deck),'Terrace at '+depth+' m');
    const stairs=terraceStairs(terrace,depth,terraceGroundReference(state,data).drop,state,data);if(stairs.count)inside(rectCorners(stairs),'Terrace steps');
    const tub=jacuzziBounds(state,data);inside([[tub.x0,tub.y0],[tub.x1,tub.y0],[tub.x1,tub.y1],[tub.x0,tub.y1]],'Jacuzzi');
    const pool=poolBounds(state,data);assert.ok(pool);inside(rectCorners(pool,pool.coping),'Pool coping');
    assert.ok(overlapArea(rectCorners(pool,pool.coping),rectCorners(deck))<1e-5);
    if(stairs.count)assert.ok(overlapArea(rectCorners(pool,pool.coping),rectCorners(stairs))<1e-5);
  }
  for(const designStyle of ['current','organic-japandi','portuguese-courtyard']){
    const state=model.sanitizeState({...settings,designStyle,styleHouseFinish:designStyle!=='current'}),furniture=gardenFurniture(data,state);
    const beds=furniture.resort?.items||furniture.sunbeds||furniture.loungers.map(([x,y])=>({x,y,width:.78,length:2}));
    for(const bed of beds)inside(rectCorners(bed),'Styled garden furniture');
    for(const [x,y] of furniture.path||[])inside(rectCorners({x,y,width:1.15,length:.9}),'Garden path');
    if(furniture.dining&&furniture.diningVisible!==false)inside(rectCorners(furniture.dining),'Dining');
    const review=evaluateDesignChecks(state,data);assert.equal(review.conflictCount,0,JSON.stringify(review.checks.filter(check=>check.severity==='conflict')));
  }
});

test('Jaśkowa plan and budget retain the measured parcel and explicitly limited proposed scope',()=>{
  const dimensions=gardenDimensions(settings,data);near(dimensions.find(dimension=>dimension.id==='plot-area').value,sourceArea(parcelEN),1e-5);
  assert.ok(dimensions.every(dimension=>Number.isFinite(dimension.value)&&dimension.value>=0));
  const frame={dataset:{mapScope:'garden'},clientWidth:1100,clientHeight:780,innerHTML:'',querySelectorAll(){return [];},querySelector(){return {addEventListener(){}};}};
  renderPlan(frame,data,settings,observerForPreset('garden',settings,data),{rays:[]});
  assert.ok(frame.innerHTML.includes(label));assert.doesNotMatch(frame.innerHTML,/NaN|undefined/);
  assert.match(frame.innerHTML,/data-context-parcel="226101_1\.0041\.492\/1"/);
  const unquoted={...settings,costUsePlanningAllowances:false},cost=estimateCosts(unquoted,data),spa=estimateSpaCosts(unquoted,data);
  assert.equal(data.site.gardenBudgetScope,'pool-and-jacuzzi');assert.equal(spa.scopeId,'pool-and-jacuzzi');
  assert.deepEqual(spa.rows.map(row=>row.key),['costSpaPool','costSpaJacuzzi']);
  assert.equal(spa.status,'quote-required');assert.equal(cost.total,null,'Missing installation quotes cannot produce a complete cost');
  assert.doesNotMatch(JSON.stringify(cost.notes),/Nadmorska|ks200/i);assert.doesNotMatch(JSON.stringify(cost.garden),/fire.lounge/i);
  const unrelated=estimateCosts({...unquoted,costSpaSauna:999999,costSpaColdPlunge:999999,costSpaFirepit:999999},data);
  assert.deepEqual(unrelated.spa,cost.spa,'Absent sauna, cold plunge and firepit quotes do not enter Jaśkowa');
  assert.match(JSON.stringify(data.limitations),/opening|window|facade|façade/i);
  assert.match(JSON.stringify(data.limitations),/assum|propos|not.*survey|unmeasured/i);
});

test('Jaśkowa measured canopy records retain their own source identity without invented species or stems',()=>{
  const nature=data.existingVegetation,records=existingCanopyRecords(data);
  assert.equal(nature.siteId,id);assert.equal(records.length,206);assert.equal(records.length,nature.canopies.length);
  assert.equal(new Set(records.map(record=>record.id)).size,records.length);
  assert.ok(nature.sources.some(source=>/DanePomiaroweLAZ/.test(JSON.stringify(source))));
  assert.ok(nature.limitations.length>0);
  assert.equal(existingVegetationSummary(data,settings).available,true);
  assert.equal(existingVegetationSummary(data,settings).acquisition,'2024-09-30');
  assert.equal(settings.existingVegetation,true);assert.equal(settings.existingCanopyAnalysis,true);
  assert.deepEqual(records.filter(record=>pointInPolygon([record.x,record.y],data.site.boundary)).map(record=>record.id).sort(),[
    'als-canopy-4738818-7231038','als-canopy-4738918-7231136','als-canopy-4739036-7230845','als-canopy-4739037-7230973','als-canopy-4739107-7230972',
  ],'Five measured on-plot canopy groups remain; the proposal does not remove existing observations');
  for(const record of records){
    assert.ok(record.pointCount>0,record.id+' is based on measured classified returns');
    assert.equal(record.species,null,'Unknown scan groups do not acquire a botanical identity');
  }
  assert.deepEqual(existingCanopyRecords({...data,existingVegetation:{...nature,siteId:'sternicza-11'}}),[],'Another property cannot lend its canopy coordinates');
  const summer=existingCanopyVolumes({...settings,existingLeafMode:'summer'},data);
  assert.equal(summer.length,records.length);
  for(const volume of summer){assert.equal(volume.sourceKind,'existing-canopy');assert.equal(volume.trunkRadius,0);assert.equal(volume.trunkTopZ,volume.groundZ);}
  const first=summer[0],z=first.crownCenter[2],extent=Math.max(first.crownWidth,first.crownDepth)+1;
  assert.ok(treeRayIntersection([first.x-extent,first.y,z],[first.x+extent,first.y,z],first),'A leaf-on measured crown can screen its finite envelope');
});

test('Jaśkowa existing-canopy season and inclusion affect rays and shade while planting costs stay unchanged',()=>{
  const summer={...settings,existingLeafMode:'auto',sunDate:'2026-06-21'},winter={...summer,sunDate:'2026-12-21'};
  const records=existingCanopyRecords(data),summerVolumes=existingCanopyVolumes(summer,data),winterVolumes=existingCanopyVolumes(winter,data);
  assert.equal(summerVolumes.filter(volume=>volume.foliageActive).length,records.length);
  assert.equal(winterVolumes.filter(volume=>volume.foliageActive).length,records.filter(record=>record.leafType==='evergreen').length);
  for(const volume of winterVolumes.filter(volume=>!volume.foliageActive)){
    const z=volume.crownCenter[2],extent=Math.max(volume.crownWidth,volume.crownDepth)+1;
    assert.equal(treeRayIntersection([volume.x-extent,volume.y,z],[volume.x+extent,volume.y,z],volume),null,'Leaf-off reconstructed trees receive no opaque screening credit');
  }
  const disabled={...summer,existingVegetation:false},excluded={...summer,existingCanopyAnalysis:false};
  for(const state of [disabled,excluded]){
    assert.deepEqual(existingCanopyVolumes(state,data),[]);
    assert.equal(prepareSunGeometry(state,data).trees.filter(tree=>tree.sourceKind==='existing-canopy').length,0);
  }
  assert.equal(prepareSunGeometry(summer,data).trees.filter(tree=>tree.sourceKind==='existing-canopy').length,records.length);
  const baseline=estimateCosts(summer,data);
  for(const state of [winter,disabled,excluded])assert.deepEqual(estimateCosts(state,data),baseline,'Existing crowns are observations, not planting purchases');
  const withoutNature={...data};delete withoutNature.existingVegetation;
  assert.deepEqual(estimateCosts(summer,withoutNature),baseline);
  const eye=observerForPreset('garden',disabled,data),without=analyzeVisibility(eye,disabled,data),original=analyzeVisibility(eye,disabled,withoutNature);
  assert.equal(without.visible,original.visible);assert.equal(without.total,original.total);
});

test('Jaśkowa shared and saved settings remain independent of all five established properties',()=>{
  const customized=model.sanitizeState({...settings,hedgeRear:3.4,designStyle:'organic-japandi',existingCanopyAnalysis:false,existingLeafMode:'winter'}),share=model.encodeState(customized);
  assert.equal(resolveSiteId('?site=sternicza-11','#'+share),id);assert.deepEqual(model.decodeState(share),customized);
  assert.equal(resolveSiteId('?site='+id,'#v=5&hedgeRear=10'),'sternicza-11');
  for(const other of SITE_OPTIONS.filter(option=>option.id!==id)){
    const otherData=readSite(other.dataPath.replace(/^data\//,'')),otherModel=createStateModel(getSiteProfile(other.id,otherData));
    assert.deepEqual(otherModel.decodeState(share),otherModel.DEFAULTS);
    assert.deepEqual(otherModel.migrateSavedState(customized,STATE_VERSION),otherModel.DEFAULTS);
    assert.deepEqual(model.decodeState(otherModel.encodeState({...otherModel.DEFAULTS,hedgeRear:6.7})),model.DEFAULTS);
  }
  const unsupported=model.sanitizeState({...settings,interiorEnabled:true,planExteriorApplied:true,basementGarageEnabled:true,pavilionEnabled:true,ownerLivingUpgrade:true,gardenProgram:'spa-pool-grove'});
  for(const key of ['interiorEnabled','planExteriorApplied','basementGarageEnabled','pavilionEnabled','ownerLivingUpgrade'])assert.equal(unsupported[key],false,key);
  assert.equal(unsupported.gardenProgram,'classic');
});
