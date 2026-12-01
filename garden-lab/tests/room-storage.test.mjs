import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {getInteriorPlan} from '../src/interior-plan.js';
import {getHouseFloorPlan,houseModelKey} from '../src/house-model.js';
import {getDesignStyle} from '../src/design-styles.js';
import {getInteriorStyleRecipe} from '../src/interior-style-recipes.js';
import {furnishInterior} from '../src/interior-furniture.js';
import {modelTools} from '../src/interior-geometry.js';

const byId=(plan,id)=>plan.fixtures.find(f=>f.id===id);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,`${a} differs from ${b}`);
const kinds=new Set(['guestStorage','clothesStorage','windowStorage']);
const plan=()=>getInteriorPlan({floor:'first',styleId:'warm-minimal',roomStorageUpgrade:true});

test('all three guest cupboards have folded-clothes shelves and bag storage without claiming shallow hanging capacity',()=>{
  const p=plan();
  for(const n of [1,2,3]){
    const cupboard=byId(p,`guest${n}-storage`),bed=byId(p,`guest${n}-bed`),desk=byId(p,`guest${n}-desk`);
    assert.equal(cupboard.kind,'guestStorage');assert.equal(cupboard.storage.shelves,4);
    assert.equal(cupboard.storage.foldedStacks,3);assert.equal(cupboard.storage.bagCubbies,1);assert.equal(cupboard.storage.hanging,false);
    assert.ok(cupboard.height>=1.8&&cupboard.width*cupboard.depth<=.18);
    near(bed.mattressWidth,1.4);near(bed.mattressLength,2);assert.equal(bed.storageAccess,'lift-up');
    assert.ok(Math.max(desk.width,desk.depth)>=.76&&Math.min(desk.width,desk.depth)>=.43,'Each retained laptop desk has a usable top');
  }
});

test('the owner-confirmed wardrobe side walls hold two full hanging runs, with low drawers below the retained front window',()=>{
  const p=plan(),west=byId(p,'bay-storage-west'),east=byId(p,'bay-storage-east'),low=byId(p,'bay-window-storage');
  for(const id of ['bay-left','bay-right'])assert.deepEqual(p.walls.find(w=>w.id===id).openings,[]);
  const front=p.walls.find(w=>w.id==='bay-front'),window=front.openings.find(o=>o.type==='window');
  assert.ok(window);assert.ok(low.height<window.sill);
  near(east.x-east.width/2-west.x-west.width/2,1.87);
  assert.equal(west.storage.hangingRails,2);assert.equal(east.storage.hangingRails,1);
  assert.equal(west.storage.garments+east.storage.garments,18);
  assert.equal(west.storage.drawers+east.storage.drawers+low.storage.drawers,7);
  assert.equal(west.storage.shoePairs+east.storage.shoePairs,5);
  for(const f of [west,east]){near(f.width,.58);near(f.depth,1.48);assert.ok(f.height>=2.4);}
  const settings={designStyle:'warm-minimal',roomStorageUpgrade:true};
  assert.deepEqual(getHouseFloorPlan({floor:'first',settings}).fixtures.filter(f=>kinds.has(f.kind)),p.fixtures.filter(f=>kinds.has(f.kind)));
  assert.notEqual(houseModelKey(settings),houseModelKey({...settings,roomStorageUpgrade:false}));
});

test('modeled shelves, garments and drawers stay inside the storage collision footprints after orientation and batching',()=>{
  const p=plan(),fixtures=p.fixtures.filter(f=>kinds.has(f.kind)),tools=modelTools(),root=new THREE.Group();
  const materials=Object.fromEntries('wood cabinet linen fabric accent frame bronze glow'.split(' ').map(key=>[key,new THREE.MeshStandardMaterial()]));
  try{
    furnishInterior(root,{...p,fixtures},tools,{m:materials,style:getDesignStyle('warm-minimal'),interiorRecipe:getInteriorStyleRecipe('warm-minimal')});
    root.updateMatrixWorld(true);
    for(const f of fixtures){
      const object=root.children.find(n=>n.userData.fixtureId===f.id),bounds=new THREE.Box3().setFromObject(object),summary=object.userData.storageSummary;
      assert.ok(bounds.min.x>=f.x-f.width/2-1e-5&&bounds.max.x<=f.x+f.width/2+1e-5,f.id+' width exceeds its walking footprint');
      assert.ok(bounds.min.z>=f.z-f.depth/2-1e-5&&bounds.max.z<=f.z+f.depth/2+1e-5,f.id+' depth exceeds its walking footprint');
      assert.ok(bounds.min.y>=-1e-5&&bounds.max.y<=f.height+1e-5);
      for(const field of ['shelves','drawers','garments','foldedStacks','shoePairs'])if(f.storage[field]!==undefined)assert.equal(summary[field],f.storage[field],f.id+' '+field);
      let meshes=0,lights=0;object.traverse(n=>{if(n.isMesh)meshes++;if(n.isLight)lights++;});
      assert.ok(meshes<=8,'Contents remain batched by the existing finish materials');assert.equal(lights,0);
    }
  }finally{
    root.traverse(n=>{if(n.geometry&&!n.geometry.userData.sharedPrimitive)n.geometry.dispose();});tools.dispose();Object.values(materials).forEach(m=>m.dispose());
  }
});

test('the moved guest III door clears the desk and chair throughout its full-width swing',()=>{
  const p=plan(),wall=p.walls.find(w=>w.id==='guest-corridor'),door=wall.openings[1];
  near(wall.a[1]+door.offset,7.75);assert.equal(door.hinge,'end');
  const hinge=[wall.a[0],wall.a[1]+door.offset+door.width],fixtures=p.fixtures.filter(f=>f.roomId==='guest-3'&&!f.wallMounted);
  for(let i=0;i<=90;i++)for(let j=1;j<=40;j++){
    const angle=i*Math.PI/180,r=door.width*j/40,x=hinge[0]-Math.sin(angle)*r,z=hinge[1]-Math.cos(angle)*r;
    for(const f of fixtures){
      const distance=Math.hypot(Math.max(f.x-f.width/2-x,0,x-f.x-f.width/2),Math.max(f.z-f.depth/2-z,0,z-f.z-f.depth/2));
      assert.ok(distance>=.018,`Full door leaf strikes ${f.id}`);
    }
  }
});

test('archived room-storage state retains the original two wardrobe banks, side apertures, desks and doorway',()=>{
  const p=getInteriorPlan({floor:'first',styleId:'warm-minimal',roomStorageUpgrade:false});
  assert.ok(!p.fixtures.some(f=>kinds.has(f.kind)));
  assert.deepEqual(p.fixtures.filter(f=>f.roomId==='wardrobe').map(f=>f.id),['bay-storage','bay-storage-east']);
  for(const id of ['bay-left','bay-right'])assert.equal(p.walls.find(w=>w.id===id).openings.filter(o=>o.type==='window').length,1);
  near(byId(p,'guest3-desk').x,3.22);near(byId(p,'guest3-desk').width,1);
  const wall=p.walls.find(w=>w.id==='guest-corridor');near(wall.a[1]+wall.openings[1].offset,7.53);assert.equal(wall.openings[1].hinge,'start');
  for(const upgraded of [false,true]){
    const current=getInteriorPlan({floor:'first',layout:'existing',roomStorageUpgrade:upgraded});
    assert.equal(current.walls.find(w=>w.id==='bay-left').openings.length,upgraded?0:1);
  }
});
