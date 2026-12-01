import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {createPointLightFrustumCuller} from '../src/scene-point-light-culling.js';

const camera=()=>new THREE.PerspectiveCamera(90,1,1,50);
function lamp(position,{distance=2,intensity=3,decay=2}={}){
  const light=new THREE.PointLight('#ffd8b0',intensity,distance,decay);
  light.position.fromArray(position);light.name='test-point-'+light.id;return light;
}
function fixture(view=camera()){
  return {scene:new THREE.Scene(),camera:view,culler:createPointLightFrustumCuller()};
}
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} != ${expected}`);

test('pinned point-light shader has finite support in both physical and positive-decay legacy modes',()=>{
  assert.equal(THREE.REVISION,'160');
  const shader=THREE.ShaderChunk.lights_pars_begin;
  const attenuation=shader.slice(shader.indexOf('float getDistanceAttenuation('),shader.indexOf('float getSpotAttenuation('));
  assert.match(attenuation,/cutoffDistance > 0\.0 && decayExponent > 0\.0/);
  assert.match(attenuation,/pow\( saturate\( - lightDistance \/ cutoffDistance \+ 1\.0 \), decayExponent \)/);
  assert.match(attenuation,/distanceFalloff \*= pow2\( saturate\( 1\.0 - pow4\( lightDistance \/ cutoffDistance \) \) \)/);
  const point=shader.slice(shader.indexOf('void getPointLightInfo('),shader.indexOf('#if NUM_SPOT_LIGHTS'));
  assert.match(point,/vec3 lVector = pointLight\.position - geometryPosition/);
  assert.match(point,/float lightDistance = length\( lVector \)/);
  assert.match(point,/getDistanceAttenuation\( lightDistance, pointLight\.distance, pointLight\.decay \)/);
});

test('every frustum plane retains tangent and padded-edge spheres, culling only strictly separated support',()=>{
  const f=fixture(new THREE.OrthographicCamera(-5,5,5,-5,1,20));
  const contacts=[[[7,0,-10],[1,0,0]],[[-7,0,-10],[-1,0,0]],[[0,7,-10],[0,1,0]],
    [[0,-7,-10],[0,-1,0]],[[0,0,1],[0,0,1]],[[0,0,-22],[0,0,-1]]];
  const retained=[],excluded=[];
  for(const [position,direction] of contacts)for(const offset of [0,5e-5,1e-3]){
    const light=lamp(position.map((value,i)=>value+direction[i]*offset));f.scene.add(light);
    (offset<1e-4?retained:excluded).push(light);
  }
  const result=f.culler.withCulledLights(f.scene,f.camera,()=>{
    for(const light of retained)assert.equal(light.visible,true,'A cutoff touching the frustum or its safety margin must remain');
    for(const light of excluded)assert.equal(light.visible,false);
    assert.equal(f.culler.getDiagnostics().restored,false);return 17;
  },{enabled:true});
  assert.equal(result,17);
  for(const light of f.scene.children)assert.equal(light.visible,true);
  const info=f.culler.getDiagnostics();
  assert.equal(info.eligibleLights,18);assert.equal(info.retainedLights,12);assert.equal(info.culledCount,6);
  assert.equal(info.restored,true);assert.equal(info.completed,true);
  for(const light of info.culledLights){close(light.planeMargin,.0009);assert.equal(light.distance,2);assert.equal(light.padding,1e-4);}
});

test('perspective culling uses complete light support, not whether its center is on screen',()=>{
  const f=fixture(),inside=lamp([0,0,-10]),overlap=lamp([11,0,-10]),tangent=lamp([10+2*Math.SQRT2,0,-10]);
  const outside=lamp([10+2.01*Math.SQRT2,0,-10]);f.scene.add(inside,overlap,tangent,outside);
  f.culler.withCulledLights(f.scene,f.camera,()=>{
    assert.equal(inside.visible,true);assert.equal(overlap.visible,true);assert.equal(tangent.visible,true);assert.equal(outside.visible,false);
  },{enabled:true});
  const info=f.culler.getDiagnostics();assert.equal(info.retainedLights,3);assert.equal(info.culledCount,1);
  close(info.culledLights[0].planeMargin,.0099);
});

test('fresh ancestor transforms determine light centers while cutoff range stays unscaled',()=>{
  const f=fixture(),parent=new THREE.Group(),eyeParent=new THREE.Group(),light=lamp([0,0,-1]);
  parent.position.set(25,1,-10);parent.rotation.y=Math.PI/2;parent.scale.set(2,3,4);
  parent.add(light);f.scene.add(parent);eyeParent.position.set(2,0,0);eyeParent.add(f.camera);
  // Neither hierarchy has had its matrixWorld updated before the scoped pass.
  f.culler.withCulledLights(f.scene,f.camera,()=>assert.equal(light.visible,false),{enabled:true});
  const info=f.culler.getDiagnostics(),culled=info.culledLights[0];
  culled.worldPosition.forEach((value,i)=>close(value,[21,1,-10][i]));
  assert.equal(culled.distance,2);close(culled.planeMargin,9/Math.SQRT2-2.0001);
  // Multiplying radius by the parent's largest scale would incorrectly retain
  // this sphere. The pinned shader applies the original numeric light range.
  assert.ok(culled.planeMargin<light.distance*(4-1));
  parent.position.x=5;
  f.culler.withCulledLights(f.scene,f.camera,()=>assert.equal(light.visible,true),{enabled:true});
  assert.equal(f.culler.getDiagnostics().culledCount,0);
});

test('view-space support remains conservative when a camera ancestor is scaled',()=>{
  const f=fixture(),eyeParent=new THREE.Group(),light=lamp([14,0,-10]);f.scene.add(light);
  eyeParent.scale.set(2,1,1);eyeParent.add(f.camera);
  // Camera space places this light at [7,0,-10], inside the visible volume.
  // A world-space frustum with an unadjusted radius would not model the
  // shader's view-space Euclidean attenuation under a scaled camera.
  f.culler.withCulledLights(f.scene,f.camera,()=>assert.equal(light.visible,true),{enabled:true});
  assert.equal(f.culler.getDiagnostics().retainedLights,1);
});

test('zero, unbounded, shadowed, unsupported and non-visible lights remain untouched',()=>{
  const f=fixture(),unchanged=[];
  for(const changes of [{intensity:0},{intensity:-1},{intensity:Infinity},{distance:0},{distance:-1},{distance:Infinity},{distance:NaN},
    {decay:0},{decay:-1},{decay:Infinity},{decay:NaN},{castShadow:true},{visible:false}]){
    const light=lamp([30,0,-10]);Object.assign(light,changes);unchanged.push(light);
  }
  const black=lamp([30,0,-10]);black.color.setRGB(0,0,0);unchanged.push(black);
  const attached=lamp([30,0,-10]);attached.add(new THREE.Object3D());unchanged.push(attached);
  const layered=lamp([30,0,-10]);layered.layers.set(1);unchanged.push(layered);
  class CustomPoint extends THREE.PointLight{}
  unchanged.push(new CustomPoint('#fff',3,2,2),new THREE.SpotLight('#fff',3,2),new THREE.DirectionalLight('#fff',3),new THREE.AmbientLight('#fff',3));
  const hiddenGroup=new THREE.Group(),hiddenChild=lamp([30,0,-10]);hiddenGroup.visible=false;hiddenGroup.add(hiddenChild);f.scene.add(hiddenGroup);
  f.scene.add(...unchanged);const visibility=unchanged.map(light=>light.visible);
  f.culler.withCulledLights(f.scene,f.camera,()=>{
    assert.deepEqual(unchanged.map(light=>light.visible),visibility);assert.equal(hiddenChild.visible,true);
  },{enabled:true});
  assert.deepEqual(unchanged.map(light=>light.visible),visibility);assert.equal(hiddenChild.visible,true);
  assert.equal(f.culler.getDiagnostics().eligibleLights,0);assert.equal(f.culler.getDiagnostics().culledCount,0);
});

test('restoration survives a render exception without altering any light property or scene membership',()=>{
  const f=fixture(),outside=lamp([30,0,-10]),inside=lamp([0,0,-10]),hidden=lamp([35,0,-10]);hidden.visible=false;
  f.scene.add(outside,inside,hidden);
  const before=f.scene.children.map(light=>({light,intensity:light.intensity,distance:light.distance,decay:light.decay,color:light.color.toArray(),visible:light.visible,shadow:light.shadow}));
  const failure=new Error('main color pass failed');
  assert.throws(()=>f.culler.withCulledLights(f.scene,f.camera,()=>{
    assert.equal(outside.visible,false);assert.equal(inside.visible,true);assert.equal(hidden.visible,false);throw failure;
  },{enabled:true}),error=>error===failure);
  assert.deepEqual(f.scene.children,before.map(record=>record.light));
  for(const record of before){const light=record.light;assert.equal(light.visible,record.visible);assert.equal(light.intensity,record.intensity);
    assert.equal(light.distance,record.distance);assert.equal(light.decay,record.decay);assert.deepEqual(light.color.toArray(),record.color);assert.equal(light.shadow,record.shadow);}
  const info=f.culler.getDiagnostics();assert.equal(info.restored,true);assert.equal(info.completed,false);
  // The next shadow, reflection or idle pass sees the original light set.
  f.culler.withCulledLights(f.scene,f.camera,()=>assert.equal(outside.visible,true));
  assert.equal(f.culler.getDiagnostics().enabled,false);assert.equal(f.culler.getDiagnostics().culledCount,0);
});

test('a light entering the camera view is retained immediately without stale culling state',()=>{
  const f=fixture(),light=lamp([12,0,0]);f.scene.add(light);
  f.culler.withCulledLights(f.scene,f.camera,()=>assert.equal(light.visible,false),{enabled:true});
  f.camera.lookAt(12,0,0);
  f.culler.withCulledLights(f.scene,f.camera,()=>assert.equal(light.visible,true),{enabled:true});
  assert.equal(f.culler.getDiagnostics().retainedLights,1);assert.equal(f.culler.getDiagnostics().culledCount,0);
  f.camera.lookAt(0,0,-12);
  f.culler.withCulledLights(f.scene,f.camera,()=>assert.equal(light.visible,false),{enabled:true});
  assert.equal(light.visible,true);assert.equal(f.culler.getDiagnostics().passes,3);
});

test('unsupported cameras, custom scene hooks and invalid transforms bypass the optimization',()=>{
  for(const view of [new THREE.Camera(),new THREE.ArrayCamera([camera()]),Object.assign(camera(),{coordinateSystem:THREE.WebGPUCoordinateSystem})]){
    const f=fixture(view),light=lamp([30,0,-10]);f.scene.add(light);
    f.culler.withCulledLights(f.scene,f.camera,()=>assert.equal(light.visible,true),{enabled:true});
    assert.equal(f.culler.getDiagnostics().skippedReason,'unsupported-camera');
  }
  const f=fixture(),light=lamp([30,0,-10]);f.scene.add(light);f.scene.onBeforeRender=()=>{};
  f.culler.withCulledLights(f.scene,f.camera,()=>assert.equal(light.visible,true),{enabled:true});
  assert.equal(f.culler.getDiagnostics().skippedReason,'custom-scene-render-hook');
  f.scene.onBeforeRender=THREE.Object3D.prototype.onBeforeRender;f.camera.projectionMatrix.elements[0]=NaN;
  f.culler.withCulledLights(f.scene,f.camera,()=>assert.equal(light.visible,true),{enabled:true});
  assert.equal(f.culler.getDiagnostics().skippedReason,'invalid-camera-transform');
});

test('manually managed world matrices on lights, cameras or ancestors are preserved exactly',()=>{
  for(const manualAncestor of [false,true]){
    const f=fixture(),light=lamp([30,0,-10]),parent=new THREE.Group();parent.add(light);f.scene.add(parent);
    (manualAncestor?parent:light).matrixWorldAutoUpdate=false;
    light.matrixWorld.makeTranslation(0,0,-10);parent.matrixWorld.makeTranslation(11,0,0);
    const lightWorld=light.matrixWorld.clone(),parentWorld=parent.matrixWorld.clone();
    f.culler.withCulledLights(f.scene,f.camera,()=>assert.equal(light.visible,true),{enabled:true});
    assert.deepEqual(light.matrixWorld,lightWorld);assert.deepEqual(parent.matrixWorld,parentWorld);
    assert.equal(f.culler.getDiagnostics().eligibleLights,0);
  }
  for(const manualAncestor of [false,true]){
    const f=fixture(),light=lamp([30,0,-10]),parent=new THREE.Group();parent.add(f.camera);f.scene.add(light);
    (manualAncestor?parent:f.camera).matrixWorldAutoUpdate=false;
    f.camera.matrixWorld.makeTranslation(30,0,0);f.camera.matrixWorldInverse.copy(f.camera.matrixWorld).invert();
    parent.matrixWorld.makeTranslation(11,0,0);
    const cameraWorld=f.camera.matrixWorld.clone(),cameraInverse=f.camera.matrixWorldInverse.clone(),parentWorld=parent.matrixWorld.clone();
    f.culler.withCulledLights(f.scene,f.camera,()=>assert.equal(light.visible,true),{enabled:true});
    assert.deepEqual(f.camera.matrixWorld,cameraWorld);assert.deepEqual(f.camera.matrixWorldInverse,cameraInverse);assert.deepEqual(parent.matrixWorld,parentWorld);
    assert.equal(f.culler.getDiagnostics().skippedReason,'manual-camera-transform');
  }
});

test('diagnostic snapshots cannot change the culler or the lights',()=>{
  const f=fixture(),light=lamp([30,0,-10]);f.scene.add(light);
  f.culler.withCulledLights(f.scene,f.camera,()=>{}, {enabled:true});
  const snapshot=f.culler.getDiagnostics();snapshot.culledLights[0].worldPosition[0]=999;snapshot.culledLights[0].planeMargin=-100;snapshot.culledLights.length=0;
  const info=f.culler.getDiagnostics();assert.equal(info.culledCount,1);assert.deepEqual(info.culledLights[0].worldPosition,[30,0,-10]);assert.ok(info.culledLights[0].planeMargin>0);
  assert.equal(light.visible,true);
});
