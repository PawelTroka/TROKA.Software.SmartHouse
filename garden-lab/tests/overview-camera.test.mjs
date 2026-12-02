import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {overviewCamera} from '../src/overview-camera.js';
import {getSiteProfile} from '../src/sites.js';
import {createStateModel} from '../src/state.js';
import {footprintCentroid} from '../src/buildings.js';
import {poolBounds} from '../src/garden-program.js';
import {spaLevels,terraceGroundReference} from '../src/geometry.js';

const read=file=>JSON.parse(readFileSync(new URL('../data/'+file+'.json',import.meta.url)));
// Captured from the committed opening-orbit formula at 4ed0da751cac92d3,
// before the optional authored camera existed. Preserve the five exact poses.
const previous=[
  {file:'site-data',id:'sternicza-11',position:[29.267515283721934,47.00327450523863,33.00886195143969],target:[10.160450628506025,24.074796918979537,3.9375585030942295]},
  {file:'korzeniowskiego-40',id:'korzeniowskiego-40',position:[23.58921804,38.862364811,26.488192836660385],target:[8.63590742,20.918392067,4.062895844660386]},
  {file:'nadmorska-17',id:'nadmorska-17',position:[29.15093236,34.479887136,24.416892445929623],target:[15.49234675,18.089584404,4.063155469929622]},
  {file:'orla-1',id:'orla-1',position:[29.62728801,47.772348496,36.406515545685814],target:[8.134989285,21.981590026,3.518837585685811]},
  {file:'emilii-plater-43',id:'emilii-plater-43',position:[22.55878485,37.404762082,25.66310053833509],target:[8.066283604999999,20.013760588,3.97509854633509]},
];
for(const fixture of previous)test(fixture.id+' keeps its exact published overview position, target and field of view',()=>{
  const data=read(fixture.file),before=JSON.stringify(data);
  assert.deepEqual(overviewCamera(data),{position:fixture.position,target:fixture.target,fov:48,source:'default'});
  assert.equal(JSON.stringify(data),before);
});

// Independent finite-segment check: transform a measured ellipsoid to a unit
// sphere and find the closest point on the segment. This avoids the runtime's
// quadratic ray-intersection implementation and its broad-phase shortcuts.
function normalizedPoint(point,canopy){
  const angle=(canopy.rotation||0)*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
  const dx=point[0]-canopy.x,dy=point[1]-canopy.y,centreZ=(canopy.crownBaseZ+canopy.topZ)/2;
  return [(dx*cos+dy*sin)/canopy.radiusX,(-dx*sin+dy*cos)/canopy.radiusY,
    (point[2]-centreZ)/((canopy.topZ-canopy.crownBaseZ)/2)];
}
function squaredCrownClearance(start,end,canopy){
  const a=normalizedPoint(start,canopy),b=normalizedPoint(end,canopy),delta=b.map((value,i)=>value-a[i]);
  const length2=delta.reduce((sum,value)=>sum+value*value,0);
  const along=length2?Math.max(0,Math.min(1,-a.reduce((sum,value,i)=>sum+value*delta[i],0)/length2)):0;
  return a.reduce((sum,value,i)=>sum+(value+along*delta[i])**2,0);
}

test('Jaśkowa overview reveals the house, terrace and pool without changing measured nature or design settings',()=>{
  const data=read('jaskowa-dolina-51'),before=JSON.stringify(data),camera=overviewCamera(data);
  const settings=createStateModel(getSiteProfile(data.site.id,data)).DEFAULTS;
  assert.equal(camera.source,'property');assert.equal(camera.fov,48);
  const canopies=data.existingVegetation.canopies;assert.equal(canopies.length,206);
  for(const canopy of canopies)assert.ok(squaredCrownClearance(camera.position,camera.position,canopy)>1,
    'The authored camera is inside measured crown '+canopy.id);
  const house=footprintCentroid(data.site.house.footprint),terrace=data.site.terrace,pool=poolBounds(settings,data);
  const anchors=[
    {name:'mapped house roof',point:[...house,data.site.house.roofZ]},
    {name:'terrace deck',point:[terrace.x+terrace.width/2,terrace.y+settings.terraceDepth/2,terraceGroundReference(settings,data).floorZ]},
    {name:'pool water',point:[pool.x+pool.width/2,pool.y+pool.length/2,spaLevels(settings,data).pool.waterZ]},
  ];
  const direction=camera.target.map((value,i)=>value-camera.position[i]),directionLength=Math.hypot(...direction);
  for(const anchor of anchors){
    assert.ok(anchor.point.every(Number.isFinite),anchor.name+' uses an actual finite model elevation');
    for(const canopy of canopies)assert.ok(squaredCrownClearance(camera.position,anchor.point,canopy)>1,
      anchor.name+' is obscured by measured crown '+canopy.id);
    const ray=anchor.point.map((value,i)=>value-camera.position[i]);
    const angle=Math.acos(Math.max(-1,Math.min(1,ray.reduce((sum,value,i)=>sum+value*direction[i],0)/(Math.hypot(...ray)*directionLength))));
    assert.ok(angle<camera.fov*Math.PI/360,anchor.name+' remains inside the overview field of view');
  }
  assert.equal(JSON.stringify(data),before,'Choosing a useful camera cannot alter or remove mapped geometry or canopies');
  const original={...data,site:{...data.site}};delete original.site.overviewCamera;
  assert.deepEqual(createStateModel(getSiteProfile(data.site.id,original)).DEFAULTS,settings,
    'Presentation metadata cannot move the analysis observer or alter a proposed design');
  const old=overviewCamera(original);
  assert.ok(anchors.some(anchor=>canopies.some(canopy=>squaredCrownClearance(old.position,anchor.point,canopy)<1)),
    'The fixture must retain the foreground canopy obstruction that made the generic camera unusable');
});
