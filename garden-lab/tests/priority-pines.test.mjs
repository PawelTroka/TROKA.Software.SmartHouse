import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createScreeningTree,screeningTreeVolumes,treeRayIntersection} from '../src/screening-trees.js';
import {BOUNDARY_PINE_TREE_POSITIONS,CURRENT_SUMMER_TREE_POSITIONS,optimizedScreeningTrees,restorePriorityBoundaryPinePreset} from '../src/summer-garden.js';
import {closestBoundary,closestFootprints} from '../src/dimensions.js';
import {poolBounds} from '../src/garden-program.js';
import {rectCorners} from '../src/layout.js';
import {studyInput} from '../scripts/garden-study-support.mjs';
import {parcelClippedTreeHit} from '../scripts/priority-pine-study-support.mjs';

const oldTrees=()=>BOUNDARY_PINE_TREE_POSITIONS.map(([x,y],i)=>({...createScreeningTree('austrian-pine-tall',{id:`owned-${i+1}`,x,y}),
  unitPrice:60000+i,height:9.2+i*.1,rotation:i*10,enabled:i!==1}));

test('priority boundary adoption is explicit, exact and preserves reordered owned specimens',()=>{
  const source=oldTrees().reverse(),snapshot=structuredClone(source),result=restorePriorityBoundaryPinePreset(source);
  assert.deepEqual(result.map(t=>[t.x,t.y]),[...CURRENT_SUMMER_TREE_POSITIONS['austrian-pine-tall']].reverse());
  for(let i=0;i<source.length;i++){
    const {x:ox,y:oy,...before}=source[i],{x:nx,y:ny,...after}=result[i];
    assert.deepEqual(after,before);
  }
  assert.deepEqual(source,snapshot);
  const moved=oldTrees();moved[0].x+=.01;
  const mixed=oldTrees();mixed[0].typeId='white-fir-9m';
  for(const other of [[],oldTrees().slice(0,2),moved,mixed])assert.equal(restorePriorityBoundaryPinePreset(other),null);
});

test('boundary-clipped crown analysis removes only volume outside the parcel',()=>{
  const boundary=[[0,0],[10,0],[10,10],[0,10]],origin=[5,5,6],target=[20,5,6];
  const crown=x=>({id:'test',enabled:true,plantable:true,foliageActive:true,form:'ellipsoid',
    crownCenter:[x,5,6],crownRadii:[2.5,2.5,3.5],rotationCos:1,rotationSin:0,trunkRadius:0});
  const outside=crown(13),straddling=crown(10.5);
  assert.ok(treeRayIntersection(origin,target,outside),'The unrestricted line hits outside crown volume.');
  assert.equal(parcelClippedTreeHit(origin,target,outside,boundary),null,'No crown outside the parcel receives credit.');
  const hit=parcelClippedTreeHit(origin,target,straddling,boundary);
  assert.ok(hit&&hit.x<10,'The part of a straddling crown inside the boundary still counts.');
  assert.equal(parcelClippedTreeHit(origin,[9,5,6],outside,boundary),null,'A target before the crown is not screened.');
});

test('three default pines sit near the mapped boundary while retaining pool clearance and individual stock',()=>{
  const {data,settings}=studyInput({designStyle:'organic-modern',interiorLayout:'renovation',terraceWidth:10.77,canopyWidth:10.77,
    terraceLivingLayout:true,supportedTerraceCover:true,terraceCoverType:'balcony'});
  const trees=optimizedScreeningTrees(),pool=poolBounds(settings,data);
  assert.equal(trees.length,3);
  for(const tree of trees){
    const distance=closestBoundary([[tree.x,tree.y]],data).distance;
    assert.ok(distance>=.5&&distance<=1.001,`${tree.id}: ${distance}m boundary offset`);
    assert.ok(closestFootprints([[tree.x,tree.y]],rectCorners(pool,pool.coping)).distance>=.999,'Pool coping keeps the illustrative one-metre centre allowance.');
    assert.deepEqual([tree.height,tree.crownBase,tree.crownWidth,tree.crownDepth],[9.5,2.5,5,5]);
  }
  for(let i=0;i<3;i++)for(let j=i+1;j<3;j++)assert.ok(Math.hypot(trees[i].x-trees[j].x,trees[i].y-trees[j].y)>=3);
  const volumes=screeningTreeVolumes({...settings,screeningTrees:trees},data);
  assert.ok(volumes.every(v=>v.plantable),'Model trunks clear fixed objects. This is not root-ball approval.');
  assert.ok(volumes.every(v=>v.warnings.some(w=>w.includes('beyond the property'))),'Every crossing crown retains its warning.');
});

test('the published study identifies its actual preset and discloses every priority-view tradeoff',()=>{
  const report=JSON.parse(readFileSync(new URL('../data/priority-pine-screening-1.42.json',import.meta.url)));
  const previous=report.cases.find(c=>c.id==='previous-1.41'),selected=report.cases.find(c=>c.id==='selected-boundary-trio');
  assert.deepEqual(previous.trees.map(t=>[t.x,t.y]),BOUNDARY_PINE_TREE_POSITIONS);
  assert.deepEqual(selected.trees.map(t=>[t.x,t.y]),CURRENT_SUMMER_TREE_POSITIONS['austrian-pine-tall']);
  assert.ok(report.method.groupWeights.jacuzzi>report.method.groupWeights.firepit);
  assert.ok(report.method.groupWeights['living-room']>report.method.groupWeights.firepit);
  assert.ok(report.method.groupWeights.balcony<report.method.groupWeights.firepit);
  assert.ok(report.method.refinedTriplets>1000);
  for(const group of ['living-room','jacuzzi','terrace-dining','terrace','terrace-loungers','pool','firepit','balcony']){
    assert.ok(previous.groups[group]);assert.ok(selected.groups[group]);
  }
  for(const c of report.cases)for(const v of c.views){
    assert.ok(v.hiddenWithCrownClippedAtBoundary<=v.hiddenPercent+.001,'Boundary clipping cannot improve screening.');
    assert.ok(v.visible>=0&&v.visible<=v.total);
  }
});

test('the reported jacuzzi tradeoff reproduces through the production visibility engine',async()=>{
  const {analyzeFacadeVisibility}=await import('../src/facade-visibility.js');
  const {analyzeVisibility}=await import('../src/geometry.js');
  const report=JSON.parse(readFileSync(new URL('../data/priority-pine-screening-1.42.json',import.meta.url)));
  const {data,settings}=studyInput(report.settings),view=report.views.find(v=>v.id==='jacuzzi-1');
  for(const id of ['previous-1.41','selected-boundary-trio']){
    const c=report.cases.find(c=>c.id===id),s={...settings,screeningTrees:c.trees},expected=c.views.find(v=>v.id===view.id);
    const facade=analyzeFacadeVisibility(view.observer,report.targetId,s,data,{spacing:.5});
    const roof=analyzeVisibility(view.observer,s,data).rays.filter(r=>r.blockId===report.targetId&&r.kind==='roof');
    assert.equal(facade.total+roof.length,expected.total,id);
    assert.equal(facade.visible+roof.filter(r=>r.visible).length,expected.visible,id);
  }
});
