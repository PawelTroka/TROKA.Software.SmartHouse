import * as THREE from '../vendor/three.module.js';
import {isGardenLightBoundaryOrderSafe} from './scene-light-boundary.js?v=1.43.0';

const FLOOR_NAMES=new Set(['basement','ground','first','attic']);
const BOTANICAL_NAMES=new Set(['pine-needle-pads','pine-branches','conifer-foliage-fans','conifer-branches']);
const finiteMatrix=matrix=>matrix.elements.every(Number.isFinite);
const affine=matrix=>finiteMatrix(matrix)&&matrix.elements[3]===0&&matrix.elements[7]===0&&matrix.elements[11]===0&&matrix.elements[15]===1;
const visible=object=>{for(let node=object;node;node=node.parent)if(!node.visible)return false;return true;};

function knownStaticBatch(mesh){
  const parent=mesh.parent,floor=parent?.userData.houseFloor;
  if(FLOOR_NAMES.has(floor)&&parent.name==='shared-house-floor-'+floor&&
    parent.parent?.name==='registered-house-floors'&&
    parent.parent.parent?.userData.sharedHouse?.source==='archived-and-marked-plans')return true;
  return BOTANICAL_NAMES.has(mesh.name)&&mesh.userData.withinCrownEnvelope===true&&
    /^(pine|fir|spruce|thuja)-botanical-crown$/.test(parent?.name||'')&&
    parent.parent?.name==='screening-tree-'+parent.parent?.userData.treeId;
}

function supportedMaterial(mesh){
  const material=mesh.material,defines=material?.defines;
  return material?.constructor===THREE.MeshStandardMaterial&&!Array.isArray(material)&&
    !material.transparent&&material.opacity===1&&material.depthWrite&&material.depthTest&&material.colorWrite&&
    !material.wireframe&&!material.displacementMap&&!material.stencilWrite&&!material.polygonOffset&&!material.alphaHash&&
    [THREE.LessDepth,THREE.LessEqualDepth].includes(material.depthFunc)&&
    [THREE.NormalBlending,THREE.NoBlending].includes(material.blending)&&
    !material.clippingPlanes?.length&&defines?.STANDARD===''&&Reflect.ownKeys(defines).length===1&&
    (material.onBeforeCompile===THREE.Material.prototype.onBeforeCompile&&
      material.customProgramCacheKey===THREE.Material.prototype.customProgramCacheKey||isGardenLightBoundaryOrderSafe(material))&&
    material.onBeforeRender===THREE.Material.prototype.onBeforeRender&&
    mesh.onBeforeRender===THREE.Object3D.prototype.onBeforeRender&&mesh.onAfterRender===THREE.Object3D.prototype.onAfterRender&&
    mesh.onBeforeShadow===THREE.Object3D.prototype.onBeforeShadow&&mesh.onAfterShadow===THREE.Object3D.prototype.onAfterShadow;
}

function supportedGeometry(mesh){
  const geometry=mesh.geometry,index=geometry?.index,position=geometry?.attributes.position;
  return mesh.isMesh&&!mesh.isInstancedMesh&&!mesh.isSkinnedMesh&&!mesh.isBatchedMesh&&mesh.frustumCulled!==false&&
    knownStaticBatch(mesh)&&supportedMaterial(mesh)&&geometry?.isBufferGeometry&&geometry.groups.length===0&&
    !Object.values(geometry.morphAttributes).some(list=>list.length)&&!mesh.morphTargetInfluences?.length&&
    index?.isBufferAttribute&&!index.isInterleavedBufferAttribute&&index.itemSize===1&&!index.normalized&&
    (index.array instanceof Uint16Array||index.array instanceof Uint32Array)&&index.count>0&&index.count%3===0&&
    position?.isBufferAttribute&&!position.isInterleavedBufferAttribute&&position.itemSize===3&&!position.normalized&&
    position.array instanceof Float32Array&&position.count>0&&
    !Object.values(geometry.attributes).some(attribute=>attribute.isInstancedBufferAttribute||attribute.isInterleavedBufferAttribute)&&
    geometry.drawRange.start===0&&(geometry.drawRange.count===Infinity||geometry.drawRange.count===index.count);
}

/** Index-only compaction of static, owned material batches. Every retained
 * triangle keeps its original indices and order; positions, normals, UVs,
 * materials, whole-object bounds and draw-call topology are never changed.
 *
 * Register the complete scene so any shared geometry/index-buffer consumer
 * disables compaction. Call only for the moving main-camera colour pass and
 * restore in finally (or use withCompactedIndices). Shadow, idle and alternate
 * camera passes always use the complete original geometry. There is no LOD.
 */
export function createMeshClusterCuller(mainCamera,{clusterTriangles=64}={}){
  if(!mainCamera?.isCamera)throw new TypeError('Mesh cluster culling requires its owning main camera');
  if(!Number.isInteger(clusterTriangles)||clusterTriangles<1||clusterTriangles>256)throw new RangeError('Cluster size must be 1–256 triangles');
  const entries=new Map(),projection=new THREE.Matrix4(),localProjection=new THREE.Matrix4(),frustum=new THREE.Frustum(),worldFrustum=new THREE.Frustum();
  let roots=[],postShadowFullPass=false;
  let diagnostics={method:'static-mesh-cluster-frustum-compaction',clusterTriangles,registeredMeshes:0,sourceTriangles:0,
    visibleTriangles:0,culledTriangles:0,clusters:0,visibleClusters:0,culledClusters:0,compactedMeshes:0,
    sharedGeometryMeshes:0,unsupportedMeshes:0,active:false,restored:true,cameraGuard:null,shadowUploadGuard:null,
    drawCallsAdded:0,positionsChanged:false,triangleOrderChanged:false,passes:0};

  function consumers(){
    const geometries=new Map(),indexBuffers=new Map(),objects=new Set();
    for(const root of roots)root.traverse(object=>{
      if(objects.has(object))return;objects.add(object);
      const geometry=object.geometry;if(!geometry)return;
      geometries.set(geometry,(geometries.get(geometry)||0)+1);
      const buffer=geometry.index?.array?.buffer;
      if(buffer)indexBuffers.set(buffer,(indexBuffers.get(buffer)||0)+1);
    });
    return {geometries,indexBuffers,objects};
  }
  function restore(){
    for(const entry of entries.values())if(entry.compacted){
      entry.index.array.set(entry.original);entry.index.needsUpdate=true;entry.indexVersion=entry.index.version;
      entry.geometry.setDrawRange(entry.start,entry.count);entry.compacted=false;
    }
    diagnostics.restored=true;
  }
  function setRoots(next=[]){
    restore();entries.clear();roots=[...new Set(next.filter(Boolean))];
    const seen=new Set();
    for(const root of roots)root.traverse(mesh=>{
      if(seen.has(mesh))return;seen.add(mesh);if(!supportedGeometry(mesh))return;
      const geometry=mesh.geometry,index=geometry.index,position=geometry.attributes.position,original=index.array.slice(),clusters=[];
      let valid=true;
      for(let start=0;valid&&start<original.length;start+=clusterTriangles*3){
        const count=Math.min(clusterTriangles*3,original.length-start),bounds=[Infinity,Infinity,Infinity,-Infinity,-Infinity,-Infinity];
        for(let i=start;i<start+count;i++){
          const vertex=original[i];if(vertex>=position.count){valid=false;break;}
          for(let axis=0;axis<3;axis++){
            const value=position.array[vertex*3+axis];if(!Number.isFinite(value)){valid=false;break;}
            bounds[axis]=Math.min(bounds[axis],value);bounds[axis+3]=Math.max(bounds[axis+3],value);
          }
          if(!valid)break;
        }
        if(valid)clusters.push({start,count,bounds});
      }
      if(!valid)return;
      entries.set(mesh,{mesh,geometry,index,position,original,indexArray:index.array,positionArray:position.array,
        indexVersion:index.version,positionVersion:position.version,positionCount:position.count,
        start:geometry.drawRange.start,count:geometry.drawRange.count,clusters,compacted:false});
    });
    diagnostics.registeredMeshes=entries.size;
  }
  function unchanged(entry){
    const {mesh,geometry,index,position}=entry;
    return supportedGeometry(mesh)&&mesh.geometry===geometry&&geometry.index===index&&index.array===entry.indexArray&&
      index.version===entry.indexVersion&&index.count===entry.original.length&&geometry.attributes.position===position&&
      position.array===entry.positionArray&&position.version===entry.positionVersion&&position.count===entry.positionCount&&
      geometry.drawRange.start===entry.start&&geometry.drawRange.count===entry.count;
  }
  function outside(bounds){
    for(const plane of frustum.planes){
      const n=plane.normal,x=n.x>=0?bounds[3]:bounds[0],y=n.y>=0?bounds[4]:bounds[1],z=n.z>=0?bounds[5]:bounds[2];
      const a=n.x*x,b=n.y*y,c=n.z*z,distance=a+b+c+plane.constant;
      // Include touching clusters and numerical uncertainty. A whole box is
      // rejected only if even its farthest point is safely outside one plane.
      const padding=Math.max(1e-4,(Math.abs(a)+Math.abs(b)+Math.abs(c)+Math.abs(plane.constant))*1e-5);
      if(distance < -padding)return true;
    }
    return false;
  }
  function prepare(camera,{enabled=false,shadowPassPending=false,shadowUploadGuard=null}={}){
    restore();
    // Keep the same full pass after a shadow upload as the instance culler.
    // Three's per-render-frame upload caches must never mix a restored model
    // with an earlier shortened buffer. Restoring also bumps the index version
    // so the next ordinary binding uploads the complete canonical stream.
    const guard=shadowPassPending?'shadow-pass':postShadowFullPass?'post-shadow-full-pass':shadowUploadGuard;
    postShadowFullPass=Boolean(shadowPassPending);
    const cameraGuard=camera!==mainCamera?'alternate-camera':camera.coordinateSystem!==THREE.WebGLCoordinateSystem?'unsupported-camera':null;
    const active=Boolean(enabled&&!guard&&!cameraGuard);
    diagnostics={...diagnostics,sourceTriangles:0,visibleTriangles:0,culledTriangles:0,clusters:0,visibleClusters:0,culledClusters:0,
      compactedMeshes:0,sharedGeometryMeshes:0,unsupportedMeshes:0,active,restored:true,cameraGuard,shadowUploadGuard:guard,passes:diagnostics.passes+1};
    if(!active)return diagnostics;
    camera.updateMatrixWorld(true);
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    if(!finiteMatrix(projection)){diagnostics.active=false;diagnostics.cameraGuard='invalid-camera-matrix';return diagnostics;}
    worldFrustum.setFromProjectionMatrix(projection);
    const usage=consumers();
    for(const entry of entries.values()){
      const {mesh,geometry,index,original,clusters}=entry;
      if(!usage.objects.has(mesh)||!visible(mesh)||!mesh.material?.visible||!mesh.layers.test(camera.layers))continue;
      if(usage.geometries.get(geometry)!==1||usage.indexBuffers.get(entry.indexArray.buffer)!==1){diagnostics.sharedGeometryMeshes++;continue;}
      if(!unchanged(entry)){diagnostics.unsupportedMeshes++;continue;}
      mesh.updateWorldMatrix(true,false);
      if(!affine(mesh.matrixWorld)){diagnostics.unsupportedMeshes++;continue;}
      if(!worldFrustum.intersectsObject(mesh))continue;
      localProjection.multiplyMatrices(projection,mesh.matrixWorld);frustum.setFromProjectionMatrix(localProjection);
      if(frustum.planes.some(plane=>![plane.normal.x,plane.normal.y,plane.normal.z,plane.constant].every(Number.isFinite))){diagnostics.unsupportedMeshes++;continue;}
      diagnostics.sourceTriangles+=original.length/3;diagnostics.clusters+=clusters.length;
      let destination=0;
      for(const cluster of clusters){
        if(outside(cluster.bounds)){diagnostics.culledClusters++;continue;}
        diagnostics.visibleClusters++;
        if(destination!==cluster.start)index.array.set(original.subarray(cluster.start,cluster.start+cluster.count),destination);
        destination+=cluster.count;
      }
      diagnostics.visibleTriangles+=destination/3;diagnostics.culledTriangles+=(original.length-destination)/3;
      if(destination!==original.length){
        entry.compacted=true;index.needsUpdate=true;entry.indexVersion=index.version;geometry.setDrawRange(0,destination);
        diagnostics.compactedMeshes++;diagnostics.restored=false;
      }
    }
    return diagnostics;
  }
  function withCompactedIndices(camera,render,options){
    try{prepare(camera,options);return render();}finally{restore();}
  }
  return {setRoots,prepare,restore,withCompactedIndices,getDiagnostics:()=>({...diagnostics}),dispose(){restore();entries.clear();roots=[];}};
}
