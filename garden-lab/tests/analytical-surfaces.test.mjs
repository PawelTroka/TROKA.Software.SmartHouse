import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {createAnalyticalSurfaceCuller} from '../src/scene-analytical-surfaces.js';
import {createGardenLightBoundary} from '../src/scene-light-boundary.js?v=1.43.0';

function envelope(Material=THREE.MeshBasicMaterial){
  const mesh=new THREE.Mesh(new THREE.BoxGeometry(1,1,1),new Material({colorWrite:false,depthWrite:false}));
  mesh.name='analytical-envelope-'+mesh.id;mesh.userData.analyticalEnvelope=true;mesh.castShadow=true;return mesh;
}
function fixture(...meshes){
  const scene=new THREE.Scene(),culler=createAnalyticalSurfaceCuller();scene.add(...meshes);culler.setRoots([scene]);return {scene,culler};
}

test('only tagged no-output leaf envelopes are hidden, with exact scene and material restoration',()=>{
  const basic=envelope(),standard=envelope(THREE.MeshStandardMaterial),wrapped=envelope(THREE.MeshStandardMaterial);
  const boundary=createGardenLightBoundary([[0,0],[20,0],[20,20],[0,20]]);boundary.install(wrapped);
  standard.geometry.setDrawRange(3,9);
  const f=fixture(basic,standard,wrapped),objects=[basic,standard,wrapped];
  const before=objects.map(mesh=>({material:mesh.material,index:mesh.geometry.index.array.slice(),range:{...mesh.geometry.drawRange},
    castShadow:mesh.castShadow,receiveShadow:mesh.receiveShadow,children:[...mesh.children],visible:mesh.visible}));
  const result=f.culler.withCulledSurfaces(()=>{
    assert.ok(objects.every(mesh=>mesh.visible===false));assert.equal(f.culler.getDiagnostics().restored,false);return 17;
  },{enabled:true});
  assert.equal(result,17);assert.deepEqual(f.scene.children,objects);
  objects.forEach((mesh,i)=>{
    assert.equal(mesh.visible,before[i].visible);assert.equal(mesh.material,before[i].material);
    assert.equal(mesh.material.colorWrite,false);assert.equal(mesh.material.depthWrite,false);assert.equal(mesh.material.stencilWrite,false);
    assert.equal(mesh.castShadow,before[i].castShadow);assert.equal(mesh.receiveShadow,before[i].receiveShadow);
    assert.deepEqual(mesh.children,before[i].children);assert.deepEqual(mesh.geometry.index.array,before[i].index);
    assert.deepEqual(mesh.geometry.drawRange,before[i].range);
  });
  const info=f.culler.getDiagnostics();assert.equal(info.registeredSurfaces,3);assert.equal(info.eligibleSurfaces,3);
  assert.equal(info.culledCount,3);assert.equal(info.culledTriangles,27);assert.equal(info.restored,true);assert.equal(info.completed,true);
  info.culledSurfaces[0].name='changed-copy';assert.notEqual(f.culler.getDiagnostics().culledSurfaces[0].name,'changed-copy');
});

test('render exceptions restore visibility before a later idle, reflection or shadow pass',()=>{
  const visible=envelope(),hidden=envelope();hidden.visible=false;
  const f=fixture(visible,hidden),error=new Error('color pass failed');
  assert.throws(()=>f.culler.withCulledSurfaces(()=>{
    assert.equal(visible.visible,false);assert.equal(hidden.visible,false);throw error;
  },{enabled:true}),thrown=>thrown===error);
  assert.equal(visible.visible,true);assert.equal(hidden.visible,false);assert.equal(f.culler.getDiagnostics().restored,true);
  assert.equal(f.culler.getDiagnostics().completed,false);
  f.culler.withCulledSurfaces(()=>assert.equal(visible.visible,true));
  assert.equal(f.culler.getDiagnostics().culledCount,0);assert.equal(f.culler.getDiagnostics().enabled,false);
  f.culler.withCulledSurfaces(()=>assert.equal(visible.visible,true),{enabled:true,shadowPassPending:true});
  assert.equal(f.culler.getDiagnostics().skippedReason,'shadow-pass-pending');assert.equal(visible.castShadow,true);
});

test('color, depth or stencil writers, children, arrays and custom render/shader hooks remain untouched',()=>{
  const unchanged=[];
  for(const [property,value] of [['colorWrite',true],['depthWrite',true],['stencilWrite',true],['visible',false]]){
    const mesh=envelope();mesh.material[property]=value;unchanged.push(mesh);
  }
  const untagged=envelope();delete untagged.userData.analyticalEnvelope;unchanged.push(untagged);
  const attached=envelope(),child=new THREE.Mesh(new THREE.BoxGeometry(),new THREE.MeshBasicMaterial());attached.add(child);unchanged.push(attached);
  const array=envelope();array.material=[array.material];unchanged.push(array);
  const physical=envelope(THREE.MeshPhysicalMaterial);unchanged.push(physical);
  const shader=envelope();shader.material=new THREE.ShaderMaterial({colorWrite:false,depthWrite:false});unchanged.push(shader);
  class CustomMesh extends THREE.Mesh{}
  const custom=new CustomMesh(new THREE.BoxGeometry(),envelope().material);custom.userData.analyticalEnvelope=true;unchanged.push(custom);
  const instanced=new THREE.InstancedMesh(new THREE.BoxGeometry(),envelope().material,1);instanced.userData.analyticalEnvelope=true;unchanged.push(instanced);
  for(const property of ['onBeforeRender','onAfterRender']){const mesh=envelope();mesh[property]=()=>{};unchanged.push(mesh);}
  for(const property of ['onBeforeRender','onBeforeCompile','customProgramCacheKey']){const mesh=envelope();mesh.material[property]=()=>{};unchanged.push(mesh);}
  const wrapped=envelope(THREE.MeshStandardMaterial);createGardenLightBoundary([[0,0],[2,0],[2,2],[0,2]]).install(wrapped);
  wrapped.material.onBeforeCompile=()=>{};unchanged.push(wrapped);
  const f=fixture(...unchanged);
  f.culler.withCulledSurfaces(()=>{
    assert.ok(unchanged.every(mesh=>mesh.visible===true));assert.equal(child.visible,true);
  },{enabled:true});
  assert.equal(f.culler.getDiagnostics().culledCount,0);
});

test('scene material overrides and render hooks bypass culling, including when registered through a group',()=>{
  for(const nested of [false,true])for(const override of [true,false]){
    const mesh=envelope(),f=fixture(mesh),group=new THREE.Group();
    if(nested){f.scene.add(group);group.add(mesh);f.culler.setRoots([group]);}
    if(override)f.scene.overrideMaterial=new THREE.MeshDepthMaterial();else f.scene.onBeforeRender=()=>{};
    f.culler.withCulledSurfaces(()=>assert.equal(mesh.visible,true),{enabled:true});
    assert.equal(f.culler.getDiagnostics().culledCount,0);
    assert.equal(f.culler.getDiagnostics().skippedReason,override?'override-material':'custom-scene-render-hook');
  }
});

test('revalidate material writes, visibility and membership without stale state after registration',()=>{
  const changed=envelope(),detached=envelope(),hiddenChild=envelope(),f=fixture(changed,detached,hiddenChild);
  changed.material.depthWrite=true;f.scene.remove(detached);
  const hiddenGroup=new THREE.Group();hiddenGroup.visible=false;f.scene.add(hiddenGroup);hiddenGroup.add(hiddenChild);
  f.culler.withCulledSurfaces(()=>{
    assert.equal(changed.visible,true);assert.equal(detached.visible,true);assert.equal(hiddenChild.visible,true);
  },{enabled:true});
  assert.equal(f.culler.getDiagnostics().culledCount,0);
  changed.material.depthWrite=false;f.scene.add(detached);hiddenGroup.visible=true;
  f.culler.setRoots([f.scene,hiddenGroup,f.scene]);
  f.culler.withCulledSurfaces(()=>{
    assert.equal(changed.visible,false);assert.equal(detached.visible,false);assert.equal(hiddenChild.visible,false);
  },{enabled:true});
  assert.equal(f.culler.getDiagnostics().culledCount,3);assert.equal(f.culler.getDiagnostics().registeredSurfaces,3);
  f.culler.dispose();f.culler.withCulledSurfaces(()=>assert.equal(changed.visible,true),{enabled:true});
  assert.equal(f.culler.getDiagnostics().registeredSurfaces,0);assert.equal(f.culler.getDiagnostics().culledCount,0);
});
