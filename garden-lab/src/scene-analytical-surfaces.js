import * as THREE from '../vendor/three.module.js';
import {isGardenLightBoundaryOrderSafe} from './scene-light-boundary.js?v=1.44.0';

function noOutputSurface(mesh){
  if(mesh.constructor!==THREE.Mesh||mesh.userData.analyticalEnvelope!==true||mesh.children.length||
    mesh.onBeforeRender!==THREE.Object3D.prototype.onBeforeRender||
    mesh.onAfterRender!==THREE.Object3D.prototype.onAfterRender)return false;
  const material=mesh.material;
  if(![THREE.MeshBasicMaterial,THREE.MeshStandardMaterial].includes(material?.constructor)||
    material.colorWrite!==false||material.depthWrite!==false||material.stencilWrite!==false||
    material.onBeforeRender!==THREE.Material.prototype.onBeforeRender)return false;
  return (material.onBeforeCompile===THREE.Material.prototype.onBeforeCompile&&
    material.customProgramCacheKey===THREE.Material.prototype.customProgramCacheKey)||
    isGardenLightBoundaryOrderSafe(material);
}

function triangleCount(mesh){
  if(mesh.material.wireframe)return 0;
  const geometry=mesh.geometry,count=geometry?.index?.count??geometry?.attributes?.position?.count??0;
  const start=Math.max(0,geometry?.drawRange?.start??0),end=Math.min(count,start+(geometry?.drawRange?.count??Infinity));
  return Math.max(0,Math.floor((end-start)/3));
}

/** The tagged hedge/tree envelopes exist to cast analytical shadows. In the
 * pinned WebGL color pass their materials write neither color nor depth, and
 * stencil writes are disabled. Omitting these draws leaves that framebuffer
 * unchanged, while avoiding invisible geometry and fragment-shader work.
 *
 * Call only around the synchronous moving main color pass, after reflection
 * captures and with shadow updates excluded. Idle AO, depth overrides and all
 * shadow/capture passes must see the complete scene. No material, geometry,
 * shadow flag or child visibility is changed; finally restores every hidden
 * leaf before control returns to another pass.
 */
export function createAnalyticalSurfaceCuller(){
  let roots=new Set(),surfaces=[];
  let diagnostics={method:'no-output-analytical-surfaces',enabled:false,registeredSurfaces:0,
    eligibleSurfaces:0,culledCount:0,culledTriangles:0,culledSurfaces:[],
    restored:true,completed:false,skippedReason:null,passes:0};

  function setRoots(nextRoots=[]){
    roots=new Set(nextRoots.filter(root=>root?.isObject3D));
    const seen=new Set();surfaces=[];
    for(const root of roots)root.traverse(mesh=>{
      if(seen.has(mesh)||!noOutputSurface(mesh))return;
      seen.add(mesh);surfaces.push(mesh);
    });
    diagnostics={...diagnostics,registeredSurfaces:surfaces.length};
  }

  function sceneGuard(){
    // A material override may turn an otherwise invisible envelope into a
    // depth/normal/color producer. A scene hook can install one during render.
    const scenes=new Set();
    for(const root of roots)for(let node=root;node;node=node.parent)if(node.isScene)scenes.add(node);
    for(const scene of scenes){
      if(scene.overrideMaterial!=null)return 'override-material';
      if(scene.onBeforeRender!==THREE.Object3D.prototype.onBeforeRender)return 'custom-scene-render-hook';
    }
    return null;
  }

  function withinVisibleRoot(mesh){
    let contained=false;
    for(let node=mesh;node;node=node.parent){
      if(node.visible===false)return false;
      if(roots.has(node))contained=true;
      if(node.isScene&&(node.overrideMaterial!=null||node.onBeforeRender!==THREE.Object3D.prototype.onBeforeRender))return false;
    }
    return contained;
  }

  function withCulledSurfaces(render,{enabled=false,shadowPassPending=false}={}){
    const info={...diagnostics,enabled:enabled===true,eligibleSurfaces:0,culledCount:0,culledTriangles:0,
      culledSurfaces:[],restored:true,completed:false,skippedReason:null,passes:diagnostics.passes+1};
    diagnostics=info;
    const changed=[];
    try{
      if(enabled===true){
        info.skippedReason=shadowPassPending?'shadow-pass-pending':sceneGuard();
        if(!info.skippedReason)for(const mesh of surfaces){
          // Materials and scene membership can change between rebuilds. Fail
          // open immediately rather than relying on the registration snapshot.
          if(mesh.visible!==true||mesh.material?.visible!==true||!noOutputSurface(mesh)||!withinVisibleRoot(mesh))continue;
          info.eligibleSurfaces++;
          changed.push([mesh,mesh.visible]);mesh.visible=false;info.restored=false;
          const triangles=triangleCount(mesh);
          info.culledSurfaces.push({id:mesh.id,name:mesh.name,triangles});
          info.culledCount++;info.culledTriangles+=triangles;
        }
      }
      const result=render();info.completed=true;return result;
    }finally{
      for(const [mesh,visible] of changed)mesh.visible=visible;
      info.restored=true;
    }
  }

  function dispose(){
    roots.clear();surfaces=[];
    diagnostics={...diagnostics,enabled:false,registeredSurfaces:0,eligibleSurfaces:0,
      culledCount:0,culledTriangles:0,culledSurfaces:[],restored:true,completed:false,skippedReason:null};
  }
  return {setRoots,withCulledSurfaces,dispose,
    getDiagnostics:()=>({...diagnostics,culledSurfaces:diagnostics.culledSurfaces.map(surface=>({...surface}))})};
}
