import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {createVegetationInstanceCuller} from '../src/scene-spatial-instances.js';

function fixture(matrices,geometry=new THREE.BoxGeometry(.1,10,.1)){
  const root=new THREE.Group(),material=new THREE.MeshStandardMaterial(),mesh=new THREE.InstancedMesh(geometry,material,matrices.length);
  mesh.name='hedge-sprays-tight-bounds';root.add(mesh);
  matrices.forEach((matrix,index)=>{mesh.setMatrixAt(index,matrix);mesh.setColorAt(index,new THREE.Color().setRGB((index+1)/100,.3,.5));});
  root.updateMatrixWorld(true);
  const camera=new THREE.PerspectiveCamera(60,1,.1,100);camera.updateMatrixWorld(true);
  const culler=createVegetationInstanceCuller();
  const canonical=mesh.instanceMatrix.array.slice(),colors=mesh.instanceColor.array.slice();
  const configure=()=>{root.updateMatrixWorld(true);culler.setRoots([root]);};configure();
  const retained=()=>Array.from({length:mesh.count},(_,i)=>Math.round(mesh.instanceColor.array[i*3]*100)-1).sort((a,b)=>a-b);
  return {root,mesh,geometry,material,camera,culler,configure,canonical,colors,retained,
    dispose(){culler.dispose();mesh.dispose();geometry.dispose();material.dispose();}};
}
const translated=(x,y,z)=>new THREE.Matrix4().makeTranslation(x,y,z);

// Independent homogeneous triangle clipping oracle. It checks actual faces,
// including triangles spanning the view whose vertices all lie outside it.
function visibleTriangle(geometry,mvp){
  const attribute=geometry.attributes.position,index=geometry.index?.array;
  const planes=[p=>p.w+p.x,p=>p.w-p.x,p=>p.w+p.y,p=>p.w-p.y,p=>p.w+p.z,p=>p.w-p.z];
  for(let i=0;i<(index?.length??attribute.count);i+=3){
    let polygon=[0,1,2].map(j=>{const k=index?.[i+j]??i+j;return new THREE.Vector4(attribute.getX(k),attribute.getY(k),attribute.getZ(k),1).applyMatrix4(mvp);});
    for(const distance of planes){
      const clipped=[];
      for(let j=0;j<polygon.length;j++){
        const a=polygon[j],b=polygon[(j+1)%polygon.length],da=distance(a),db=distance(b);
        if(da>=0)clipped.push(a);
        if((da<0)!==(db<0))clipped.push(a.clone().lerp(b,da/(da-db)));
      }
      polygon=clipped;if(!polygon.length)break;
    }
    if(polygon.length>=3)return true;
  }
  return false;
}

test('tight affine bounds remove an offscreen tall stem while preserving its visible neighbour and exact source arrays',()=>{
  const f=fixture([translated(6,0,-6),translated(0,0,-6)]);
  try{
    const index=f.geometry.index.array.slice(),range={...f.geometry.drawRange};
    let d=f.culler.prepare(f.camera,{tightBounds:false});
    assert.deepEqual(f.retained(),[0,1]);assert.equal(d.boundsMode,'sphere');assert.equal(d.boxCulledInstances,0);
    f.culler.restore();
    d=f.culler.prepare(f.camera);
    assert.deepEqual(f.retained(),[1]);assert.equal(d.boundsMode,'affine-box');assert.equal(d.boxCulledInstances,1);assert.equal(d.boxCulledTriangles,12);
    assert.equal(d.culledInstances,1);assert.equal(d.drawCallsAdded,0);assert.equal(d.geometryChanged,false);
    assert.deepEqual(f.geometry.index.array,index);assert.deepEqual(f.geometry.drawRange,range);
    f.culler.restore();assert.equal(f.mesh.count,2);assert.deepEqual(f.mesh.instanceMatrix.array,f.canonical);assert.deepEqual(f.mesh.instanceColor.array,f.colors);
  }finally{f.dispose();}
});

test('tight bounds retain plane-touching geometry, a camera-enclosing box and triangles crossing the entire view',()=>{
  const edge=6*Math.tan(Math.PI/6)+.05;
  const matrices=[translated(edge,0,-6),translated(-edge,0,-6),translated(0,0,-.15),translated(0,0,-99.95)];
  const f=fixture(matrices,new THREE.BoxGeometry(.1,.1,.1));
  const enclosing=fixture([new THREE.Matrix4(),translated(0,0,-20)],new THREE.BoxGeometry(20,20,20));
  const crossing=fixture([translated(0,0,-3),translated(0,0,-6)],new THREE.BoxGeometry(200,200,.1));
  try{
    f.culler.prepare(f.camera);assert.deepEqual(f.retained(),[0,1,2,3]);
    enclosing.culler.prepare(enclosing.camera);assert.deepEqual(enclosing.retained(),[0,1]);
    crossing.culler.prepare(crossing.camera);assert.deepEqual(crossing.retained(),[0,1]);
  }finally{f.dispose();enclosing.dispose();crossing.dispose();}
});

test('rotated, reflected and sheared bounds never reject an actual clipped face kept by the spherical broad phase',()=>{
  const matrices=[];
  for(let i=0;i<36;i++){
    const m=new THREE.Matrix4().compose(new THREE.Vector3((i%6-2.5)*2,(Math.floor(i/6)-2.5)*1.5,-4-i%5),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(i*.07,i*.13,i*.19)),
      new THREE.Vector3(i%2?-1:1,.3+i%4,1));
    if(i%3===0)m.multiply(new THREE.Matrix4().makeShear(.2,-.1,.15,.1,0,-.1));
    matrices.push(m);
  }
  const f=fixture(matrices,new THREE.BoxGeometry(.2,3,.3));
  try{
    f.root.position.set(.5,.2,-1);f.root.rotation.set(.05,.2,-.12);f.root.scale.set(1.3,.8,1.1);f.configure();
    for(const position of [[0,0,0],[1,.7,1],[-1,-.4,.5]]){
      f.camera.position.fromArray(position);f.camera.lookAt(0,0,-6);f.camera.updateMatrixWorld(true);
      f.culler.prepare(f.camera,{tightBounds:false});const broad=new Set(f.retained());f.culler.restore();
      f.culler.prepare(f.camera);const tight=new Set(f.retained());
      const vp=new THREE.Matrix4().multiplyMatrices(f.camera.projectionMatrix,f.camera.matrixWorldInverse);
      let actualVisible=0;
      matrices.forEach((instance,i)=>{
        const mvp=vp.clone().multiply(f.mesh.matrixWorld).multiply(instance);
        if(broad.has(i)&&visibleTriangle(f.geometry,mvp)){actualVisible++;assert.ok(tight.has(i),`Visible transformed instance ${i} at ${position} must remain`);}
      });
      assert.ok(actualVisible>3);f.culler.restore();
    }
  }finally{f.dispose();}
});

test('tight mode also keeps visible sheared geometry beyond the old max-column sphere bound',()=>{
  const shear=translated(4/Math.cos(Math.PI/6),0,-5);shear.elements[8]=1;
  const f=fixture([shear,translated(0,0,-6)],new THREE.SphereGeometry(1,32,16));
  try{
    const vp=new THREE.Matrix4().multiplyMatrices(f.camera.projectionMatrix,f.camera.matrixWorldInverse);
    assert.ok(visibleTriangle(f.geometry,vp.clone().multiply(shear)),'The sheared surface actually crosses the visible side plane');
    f.culler.prepare(f.camera,{tightBounds:false});assert.deepEqual(f.retained(),[1],'Retain the exact old sphere control');f.culler.restore();
    f.culler.prepare(f.camera);assert.deepEqual(f.retained(),[0,1],'The conservative affine stretch must precede box rejection');
    f.culler.restore();assert.deepEqual(f.mesh.instanceMatrix.array,f.canonical);
  }finally{f.dispose();}
});

test('shadow guards and disabling tight bounds retain the canonical model without carrying prior box rejections forward',()=>{
  const f=fixture([translated(6,0,-6),translated(0,0,-6)]);
  try{
    assert.equal(f.culler.prepare(f.camera).boxCulledInstances,1);
    let d=f.culler.prepare(f.camera,{shadowPassPending:true});assert.equal(d.boxCulledInstances,0);assert.equal(d.compacted,false);assert.equal(f.mesh.count,2);
    d=f.culler.prepare(f.camera);assert.equal(d.shadowUploadGuard,'post-shadow-full-pass');assert.equal(d.boxCulledInstances,0);assert.equal(f.mesh.count,2);
    d=f.culler.prepare(f.camera);assert.equal(d.boxCulledInstances,1);
    d=f.culler.prepare(f.camera,{tightBounds:false});assert.equal(d.boxCulledInstances,0);assert.deepEqual(f.retained(),[0,1]);
    f.culler.restore();assert.deepEqual(f.mesh.instanceMatrix.array,f.canonical);assert.deepEqual(f.mesh.instanceColor.array,f.colors);
  }finally{f.dispose();}
});

test('unsupported non-affine transforms fail open and box triangle diagnostics respect the original draw range',()=>{
  const nonAffine=translated(6,0,-6);nonAffine.elements[15]=2;
  const f=fixture([nonAffine,translated(0,0,-6)]),ranged=fixture([translated(6,0,-6),translated(0,0,-6)]);
  try{
    f.culler.prepare(f.camera,{tightBounds:false});const broad=f.retained();f.culler.restore();
    f.culler.prepare(f.camera);assert.deepEqual(f.retained(),broad);assert.equal(f.culler.getDiagnostics().boxCulledInstances,0);
    ranged.culler.setRoots([]);ranged.geometry.setDrawRange(6,12);ranged.configure();
    assert.equal(ranged.culler.prepare(ranged.camera).boxCulledTriangles,4);assert.deepEqual(ranged.geometry.drawRange,{start:6,count:12});
  }finally{f.dispose();ranged.dispose();}
});
