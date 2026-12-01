import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {createMeshClusterCuller} from '../src/scene-mesh-clusters.js';
import {createGardenLightBoundary} from '../src/scene-light-boundary.js?v=1.43.0';
import {createScreeningTreeGroup} from '../src/scene-trees.js';

const triangle=(x,y,z)=>[[x-.1,y,z],[x+.1,y,z],[x,y+.15,z]];
const geometryFor=triangles=>{
  const geometry=new THREE.BufferGeometry(),positions=triangles.flat(2);
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(positions.flatMap((_,i)=>i%3===0?[i/100,.25]:[]),2));
  geometry.computeVertexNormals();
  // Deliberately nonsequential per-triangle winding: compaction must retain
  // the original ordered triples, not reconstruct indices from positions.
  geometry.setIndex(triangles.flatMap((_,i)=>[i*3+2,i*3,i*3+1]));
  geometry.computeBoundingSphere();return geometry;
};
function fixture(triangles=[triangle(0,0,-5),triangle(10,0,-5),triangle(0,1,-5),triangle(0,0,3),[[0,0,-.05],[.02,0,-.2],[0,.02,-.2]],triangle(0,0,-100)],options={}){
  const scene=new THREE.Scene(),house=new THREE.Group(),registered=new THREE.Group(),floor=new THREE.Group();
  house.userData.sharedHouse={source:'archived-and-marked-plans'};registered.name='registered-house-floors';
  floor.name='shared-house-floor-ground';floor.userData.houseFloor='ground';scene.add(house);house.add(registered);registered.add(floor);
  const geometry=geometryFor(triangles),material=new THREE.MeshStandardMaterial(),mesh=new THREE.Mesh(geometry,material);floor.add(mesh);
  const camera=new THREE.PerspectiveCamera(60,1,.1,50),culler=createMeshClusterCuller(camera,{clusterTriangles:1,...options});
  culler.setRoots([scene]);return {scene,house,registered,floor,mesh,geometry,material,camera,culler};
}
const originalState=f=>({index:f.geometry.index,array:f.geometry.index.array.slice(),range:{...f.geometry.drawRange},
  attributes:Object.fromEntries(Object.entries(f.geometry.attributes).map(([key,a])=>[key,{attribute:a,array:a.array.slice()}])),sphere:f.geometry.boundingSphere});
function assertRestored(f,original){
  assert.equal(f.geometry.index,original.index);assert.deepEqual(f.geometry.index.array,original.array);
  assert.deepEqual(f.geometry.drawRange,original.range);assert.equal(f.geometry.boundingSphere,original.sphere);
  for(const [key,record] of Object.entries(original.attributes)){
    assert.equal(f.geometry.attributes[key],record.attribute);assert.deepEqual(f.geometry.attributes[key].array,record.array);
  }
  assert.equal(f.culler.getDiagnostics().restored,true);
}

test('only wholly invisible clusters leave the canonical index prefix; all vertex attributes and full geometry return unchanged',()=>{
  const f=fixture(),original=originalState(f),kept=[0,2,4].flatMap(i=>Array.from(original.array.slice(i*3,i*3+3)));
  f.culler.withCompactedIndices(f.camera,()=>{
    assert.deepEqual(Array.from(f.geometry.index.array.slice(0,f.geometry.drawRange.count)),kept);
    const d=f.culler.getDiagnostics();assert.equal(d.sourceTriangles,6);assert.equal(d.visibleTriangles,3);assert.equal(d.culledTriangles,3);
    assert.equal(d.compactedMeshes,1);assert.equal(d.drawCallsAdded,0);assert.equal(d.triangleOrderChanged,false);assert.equal(d.positionsChanged,false);
    assert.equal(f.geometry.index,original.index);
    for(const [key,record] of Object.entries(original.attributes))assert.deepEqual(f.geometry.attributes[key].array,record.array);
  },{enabled:true});
  assertRestored(f,original);
});

test('clusters touching any frustum plane or crossing the near plane are retained, including a numerical boundary margin',()=>{
  const side=5*Math.tan(Math.PI/6),touch=(x,y,z)=>[[x,y,z],[x,y,z],[x,y,z]];
  const touching=[touch(-side,0,-5),touch(side,0,-5),touch(0,-side,-5),touch(0,side,-5),touch(0,0,-.1),touch(0,0,-50),
    touch(side+1e-6,0,-5),[[0,0,-.02],[.01,0,-.2],[0,.01,-.2]]];
  const f=fixture([...touching,triangle(10,0,-5)]),original=originalState(f);
  f.culler.prepare(f.camera,{enabled:true});
  assert.equal(f.geometry.drawRange.count,touching.length*3);
  assert.deepEqual(Array.from(f.geometry.index.array.slice(0,touching.length*3)),Array.from(original.array.slice(0,touching.length*3)));
  f.culler.restore();assertRestored(f,original);
});

test('retained triangle order survives nonuniform, reflected, sheared and moving parent transforms',()=>{
  const transforms=[new THREE.Matrix4().makeRotationY(.27),new THREE.Matrix4().makeScale(-1.5,.7,1.3),
    new THREE.Matrix4().set(1,.25,.12,0,.15,1,0,0,0,.2,1,-1,0,0,0,1)];
  for(const matrix of transforms){
    const f=fixture(),original=originalState(f);f.floor.matrixAutoUpdate=false;f.floor.matrix.copy(matrix);f.floor.position.set(0,0,0);
    f.scene.updateMatrixWorld(true);f.camera.updateMatrixWorld(true);
    const clip=new THREE.Matrix4().multiplyMatrices(f.camera.projectionMatrix,f.camera.matrixWorldInverse).multiply(f.mesh.matrixWorld);
    f.culler.prepare(f.camera,{enabled:true});
    const prefix=Array.from(f.geometry.index.array.slice(0,f.geometry.drawRange.count)),ordinals=[];
    for(let i=0;i<prefix.length;i+=3){
      const source=Array.from(original.array).findIndex((value,j)=>j%3===0&&value===prefix[i]);ordinals.push(source/3);
      assert.deepEqual(prefix.slice(i,i+3),Array.from(original.array.slice(source,source+3)));
    }
    assert.deepEqual(ordinals,[...ordinals].sort((a,b)=>a-b));assert.ok(ordinals.length<original.array.length/3);
    // Independent homogeneous clip-space oracle. Every removed triangle must
    // have all three original vertices outside the same clipping plane.
    for(let i=0;i<original.array.length/3;i++)if(!ordinals.includes(i)){
      const points=Array.from(original.array.slice(i*3,i*3+3),id=>new THREE.Vector4(
        f.geometry.attributes.position.getX(id),f.geometry.attributes.position.getY(id),f.geometry.attributes.position.getZ(id),1).applyMatrix4(clip));
      assert.ok([p=>p.x+p.w,p=>p.w-p.x,p=>p.y+p.w,p=>p.w-p.y,p=>p.z+p.w,p=>p.w-p.z].some(distance=>points.every(p=>distance(p)<-1e-5)));
    }
    f.culler.restore();assertRestored(f,original);
    f.floor.matrix.identity();f.culler.prepare(f.camera,{enabled:true});assert.equal(f.geometry.drawRange.count,9);f.culler.restore();
  }
});

test('geometry and aliased index-buffer consumers disable compaction even when hidden or outside the eligible builders',()=>{
  for(const aliasBuffer of [false,true]){
    const f=fixture(),original=originalState(f),other=aliasBuffer?f.geometry.clone():f.geometry;
    if(aliasBuffer)other.setIndex(new THREE.BufferAttribute(new Uint16Array(f.geometry.index.array.buffer),1));
    const consumer=new THREE.Mesh(other,new THREE.MeshBasicMaterial());consumer.visible=false;f.scene.add(consumer);
    // Added after setRoots: the live complete-scene registry still sees it.
    f.culler.prepare(f.camera,{enabled:true});assert.equal(f.culler.getDiagnostics().sharedGeometryMeshes,1);assertRestored(f,original);
    consumer.removeFromParent();f.culler.prepare(f.camera,{enabled:true});assert.equal(f.geometry.drawRange.count,9);f.culler.restore();
  }
});

test('inactive, alternate-camera, shadow and post-shadow passes always keep the full index stream',()=>{
  const f=fixture(),original=originalState(f),other=f.camera.clone();
  f.culler.prepare(f.camera);assertRestored(f,original);
  f.culler.prepare(other,{enabled:true});assert.equal(f.culler.getDiagnostics().cameraGuard,'alternate-camera');assertRestored(f,original);
  f.culler.prepare(f.camera,{enabled:true,shadowPassPending:true});assert.equal(f.culler.getDiagnostics().shadowUploadGuard,'shadow-pass');assertRestored(f,original);
  f.culler.prepare(f.camera,{enabled:true});assert.equal(f.culler.getDiagnostics().shadowUploadGuard,'post-shadow-full-pass');assertRestored(f,original);
  f.culler.prepare(f.camera,{enabled:true,shadowUploadGuard:'parent-shadow-guard'});assertRestored(f,original);
  f.culler.prepare(f.camera,{enabled:true});assert.equal(f.geometry.drawRange.count,9);f.culler.restore();assertRestored(f,original);
  f.floor.visible=false;f.culler.prepare(f.camera,{enabled:true});assertRestored(f,original);f.floor.visible=true;
  f.mesh.layers.set(2);f.culler.prepare(f.camera,{enabled:true});assertRestored(f,original);
});

test('exceptions, repeated changing views, root replacement and disposal restore original finite draw ranges and index buffers',()=>{
  const f=fixture();f.geometry.setDrawRange(0,f.geometry.index.count);f.culler.setRoots([f.scene]);const original=originalState(f);
  assert.throws(()=>f.culler.withCompactedIndices(f.camera,()=>{assert.equal(f.geometry.drawRange.count,9);throw Error('render failed');},{enabled:true}),/render failed/);
  assertRestored(f,original);
  f.culler.prepare(f.camera,{enabled:true});f.camera.lookAt(10,0,-5);f.culler.prepare(f.camera,{enabled:true});f.culler.restore();assertRestored(f,original);
  f.camera.rotation.set(0,0,0);f.culler.prepare(f.camera,{enabled:true});f.culler.setRoots([]);assertRestored(f,original);
  f.culler.setRoots([f.scene]);f.culler.prepare(f.camera,{enabled:true});f.culler.dispose();assertRestored(f,original);
});

test('custom shaders, deformations, material groups and changed source buffers fail open',()=>{
  const cases={
    'custom material compile':f=>{f.material.onBeforeCompile=()=>{};},
    'custom material render':f=>{f.material.onBeforeRender=()=>{};},
    'custom object render':f=>{f.mesh.onBeforeRender=()=>{};},
    'custom object shadow':f=>{f.mesh.onBeforeShadow=()=>{};},
    'vertex displacement':f=>{f.material.displacementMap=new THREE.Texture();},
    'shader material':f=>{f.mesh.material=new THREE.ShaderMaterial();},
    'physical material':f=>{f.mesh.material=new THREE.MeshPhysicalMaterial();},
    'material array':f=>{f.mesh.material=[f.material];},
    'transparent material':f=>{f.material.transparent=true;},
    'custom defines':f=>{f.material.defines.EXTRA=1;},
    'geometry groups':f=>{f.geometry.addGroup(0,f.geometry.index.count,0);},
    'partial draw range':f=>{f.geometry.setDrawRange(3,3);},
    'morph positions':f=>{f.geometry.morphAttributes.position=[f.geometry.attributes.position.clone()];},
    'skinned mesh':f=>{f.mesh.isSkinnedMesh=true;},
    'changed positions':f=>{f.geometry.attributes.position.needsUpdate=true;},
    'changed source index':f=>{f.geometry.index.needsUpdate=true;},
    'replacement index':f=>{f.geometry.setIndex(f.geometry.index.clone());},
    'disabled frustum culling':f=>{f.mesh.frustumCulled=false;},
    'nonaffine transform':f=>{f.mesh.matrixAutoUpdate=false;f.mesh.matrix.elements[3]=.1;},
    'invalid transform':f=>{f.mesh.matrixAutoUpdate=false;f.mesh.matrix.elements[0]=NaN;},
  };
  for(const [label,change] of Object.entries(cases)){
    const f=fixture();change(f);const index=f.geometry.index,array=index.array.slice(),range={...f.geometry.drawRange};
    f.culler.prepare(f.camera,{enabled:true});
    assert.equal(f.geometry.index,index,label);assert.deepEqual(index.array,array,label);assert.deepEqual(f.geometry.drawRange,range,label);
    assert.equal(f.culler.getDiagnostics().compactedMeshes,0,label);f.culler.restore();
  }
});

test('the verified garden-light wrapper is supported, while any subsequent override invalidates that allowance',()=>{
  const f=fixture(),original=originalState(f),boundary=createGardenLightBoundary([[-20,-20],[20,-20],[20,20],[-20,20]]);
  boundary.install(f.scene);f.culler.prepare(f.camera,{enabled:true});assert.equal(f.geometry.drawRange.count,9);f.culler.restore();assertRestored(f,original);
  f.material.customProgramCacheKey=()=> 'unverified';f.culler.prepare(f.camera,{enabled:true});assertRestored(f,original);
});

test('untagged generic meshes and malformed or nonstandard geometry are never enrolled',()=>{
  for(const change of [f=>{delete f.house.userData.sharedHouse;},f=>{f.floor.name='unrecognized-floor';},
    f=>{f.geometry.setIndex(new THREE.BufferAttribute(new Float32Array(f.geometry.index.array),1));},
    f=>{f.geometry.index.array[0]=65000;},f=>{f.geometry.attributes.position.array[0]=NaN;},
    f=>{f.geometry.setAttribute('position',new THREE.BufferAttribute(new Float64Array(f.geometry.attributes.position.array),3));}]){
    const f=fixture();change(f);f.culler.setRoots([f.scene]);assert.equal(f.culler.getDiagnostics().registeredMeshes,0);
  }
});

test('actual botanical builders use bounded cluster compaction without moving, recolouring or reordering any retained triangle',()=>{
  const material=new THREE.MeshStandardMaterial(),materials={bark:material,pine:material,spruce:material,deciduous:material,ghost:material};
  const tree=createScreeningTreeGroup({id:'cluster-proof-pine',x:12,y:31,groundZ:3.4,crownBottomZ:5.9,crownTopZ:12.9,
    crownWidth:5,crownDepth:5,trunkTopZ:10.05,trunkRadius:.2375,rotation:37,form:'ellipsoid',evergreen:true,foliageActive:true,plantable:true,enabled:true},materials);
  const scene=new THREE.Scene();scene.add(tree);const camera=new THREE.PerspectiveCamera(50,1,.1,100);camera.position.set(12,4,24);camera.lookAt(12,7,31);
  const culler=createMeshClusterCuller(camera);culler.setRoots([scene]);assert.equal(culler.getDiagnostics().registeredMeshes,2);
  const records=[];tree.traverse(mesh=>{if(BOTANICAL(mesh))records.push({mesh,index:mesh.geometry.index.array.slice(),position:mesh.geometry.attributes.position.array.slice(),range:{...mesh.geometry.drawRange}});});
  culler.prepare(camera,{enabled:true});const stats=culler.getDiagnostics();assert.ok(stats.culledTriangles>1000);assert.ok(stats.visibleTriangles>1000);assert.equal(stats.drawCallsAdded,0);
  for(const {mesh,index,position} of records){
    assert.deepEqual(mesh.geometry.attributes.position.array,position);
    const prefix=mesh.geometry.index.array.slice(0,Math.min(mesh.geometry.drawRange.count,index.length));let previous=-1;
    const order=new Map();for(let i=0;i<index.length;i+=3)order.set(`${index[i]},${index[i+1]},${index[i+2]}`,i);
    for(let i=0;i<prefix.length;i+=3){const source=order.get(`${prefix[i]},${prefix[i+1]},${prefix[i+2]}`);assert.ok(source>previous);previous=source;}
  }
  culler.restore();for(const {mesh,index,position,range} of records){assert.deepEqual(mesh.geometry.index.array,index);assert.deepEqual(mesh.geometry.attributes.position.array,position);assert.deepEqual(mesh.geometry.drawRange,range);}
  culler.dispose();
});
const BOTANICAL=mesh=>mesh.isMesh&&['pine-needle-pads','pine-branches'].includes(mesh.name);
