import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {getSiteProfile} from '../src/sites.js';
import {createStateModel} from '../src/state.js';
import {polygonArea} from '../src/costs.js';
import {pointInPolygon,observerForPreset,analyzeVisibility} from '../src/geometry.js';
import {UPPER_FLOOR_PRESETS} from '../src/viewpoints.js';
import {sunForSettings,localSunDirection} from '../src/solar.js';
import {evaluateDesignChecks} from '../src/design-checks.js';
import {renderPlan} from '../src/diagrams.js';
import {siteContextSummary} from '../src/site-context.js';

const read=path=>readFileSync(new URL('../data/'+path,import.meta.url));
const data=JSON.parse(read('kaszubska-2a.json')),source=JSON.parse(read('kaszubska-source.json'));
const {site,coordinates}=data,profile=getSiteProfile('kaszubska-2a',data);
const model=createStateModel(profile),settings=model.DEFAULTS;
const raw=name=>read('sources/kaszubska-2a/'+name);
function local([e,n]){
  const [e0,n0]=coordinates.localOriginEN;
  return [coordinates.xUnitEN,coordinates.yUnitEN].map(([x,y])=>(e-e0)*x+(n-n0)*y);
}
test('Kaszubska address and full ULDK ring register on parcel 187 only',()=>{
  for(const [file,digest] of Object.entries(source.sourceFiles)){
    assert.equal(createHash('sha256').update(raw(file)).digest('hex'),digest,file);
  }
  const addr=JSON.parse(raw('addr.txt')).results[1];
  assert.deepEqual([addr.city,addr.street,addr.number],['Sopot','Kaszubska','2a']);
  const addressPoint=local([+addr.x,+addr.y]);
  assert.ok(pointInPolygon(addressPoint,site.boundary));
  assert.ok(pointInPolygon(addressPoint,site.house.footprint));
  const [id,wkt]=raw('187.raw').toString().trim().split('\n').at(-1).split('|');
  assert.equal(id,'226401_1.0006.187');
  assert.deepEqual(site.parcels,[id]);
  const ring=wkt.match(/POLYGON\(\((.*)\)\)/)[1].split(',').map(p=>local(p.trim().split(/\s+/).map(Number)));
  assert.equal(ring.length,site.boundary.length);
  for(const [x,y] of ring)assert.ok(site.boundary.some(([u,v])=>Math.hypot(u-x,v-y)<1e-6));
  assert.equal(+polygonArea(ring).toFixed(2),668.42);
  assert.equal(site.area,668.42);
  assert.equal(site.advertisedArea,821);
  const context=siteContextSummary(data);
  assert.deepEqual(context.contextParcels.map(p=>p.id),['226401_1.0006.26/3']);
  assert.equal(context.contextParcels[0].includedInSite,false);
  assert.equal(context.contextParcels[0].saleScopeVerified,false);
  assert.deepEqual(data.watercourses,[]);
});
test('Sopot uses its local compass, survey, terrain, viewpoint and privacy geometry',()=>{
  assert.equal(profile.rearBearingLabel,'N');
  assert.ok(Math.abs(profile.rearBearing-356.61452)<.00001);
  const [dx,dy]=localSunDirection(profile.rearBearing,0,data);
  assert.ok(Math.abs(dx)<1e-6&&Math.abs(dy-1)<1e-6);
  const sun=sunForSettings({...settings,sunDate:'2026-06-21',sunMinutes:720},data);
  assert.ok(Math.abs(sun.latitude-54.457642)<1e-6&&Math.abs(sun.longitude-18.551865)<1e-6);
  assert.ok(sun.elevation>45&&sun.elevation<65);
  assert.equal(site.house.roofPoints.length,390);
  assert.equal(data.buildings.length,10);
  const targets=data.buildings.filter(b=>b.kind==='target');
  assert.equal(targets.length,5);
  assert.ok(targets.every(b=>b.roofPoints.length>100&&b.samples.length>=b.roofPoints.length));
  assert.equal(data.existingVegetation.canopies.length,29);
  assert.equal(data.existingVegetation.canopies.filter(c=>c.centreOnParcel).length,1);
  assert.equal(data.terrain.cellSize,1);
  for(const grid of [data.terrain,data.contextTerrain]){
    assert.equal(grid.elevations.length,grid.columns*grid.rows);
    assert.ok(grid.elevations.every(Number.isFinite));
  }
  for(const preset of ['sofa','standing','terrace','jacuzzi','garden','front','pool',...UPPER_FLOOR_PRESETS.map(p=>p.id)]){
    const eye=observerForPreset(preset,settings,data);
    assert.ok([eye.x,eye.y,eye.z,eye.groundZ].every(Number.isFinite),preset);
    assert.ok(pointInPolygon([eye.x,eye.y],site.boundary),preset);
    if(['sofa','standing'].includes(preset))assert.ok(pointInPolygon([eye.x,eye.y],site.house.footprint));
  }
  const visibility=analyzeVisibility(observerForPreset('garden',settings,data),settings,data);
  assert.ok(Number.isFinite(visibility.blockedPercent));
});
test('Kaszubska plan distinguishes traces, proposed works, excluded land and canopy risk',()=>{
  assert.deepEqual(model.decodeState(model.encodeState(settings)),settings);
  assert.equal(settings.siteId,'kaszubska-2a');
  assert.deepEqual(evaluateDesignChecks(settings,data).checks.filter(c=>c.severity==='conflict'),[]);
  assert.ok(site.proposalVegetationReview.poolCanopyProjectionOverlapM2>14);
  const frame={dataset:{mapScope:'garden'},clientWidth:1100,clientHeight:780,innerHTML:'',querySelectorAll(){return [];},querySelector(){return {addEventListener(){}};}};
  renderPlan(frame,data,settings,observerForPreset('garden',settings,data),{rays:[]});
  assert.doesNotMatch(frame.innerHTML,/NaN|undefined/);
  assert.match(frame.innerHTML,/data-context-parcel="226401_1\.0006\.26\/3"/);
  for(const key of ['pond','gazebo']){
    assert.ok(frame.innerHTML.includes('data-garden-trace="'+key+'"'));
    const points=siteContextSummary(data).gardenTraces[key];
    assert.ok(points.every(p=>pointInPolygon(p,site.boundary)));
  }
});
