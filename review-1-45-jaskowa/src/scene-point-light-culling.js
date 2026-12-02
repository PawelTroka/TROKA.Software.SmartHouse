import * as THREE from '../vendor/three.module.js';

const finitePositive=value=>Number.isFinite(value)&&value>0;
const finiteVector=vector=>Number.isFinite(vector.x)&&Number.isFinite(vector.y)&&Number.isFinite(vector.z);
const automaticWorldTransform=object=>{for(let node=object;node;node=node.parent)if(node.matrixWorldAutoUpdate===false)return false;return true;};
function eligible(light,camera){
  // Keep unsupported light types, custom subclasses, attached geometry and
  // shadow producers unchanged. Positive decay also proves finite support in
  // the pinned renderer's optional LEGACY_LIGHTS shader branch.
  return light.constructor===THREE.PointLight&&light.visible===true&&!light.castShadow&&!light.children.length&&
    light.layers.test(camera.layers)&&automaticWorldTransform(light)&&finitePositive(light.intensity)&&finitePositive(light.distance)&&finitePositive(light.decay)&&
    [light.color.r,light.color.g,light.color.b].every(value=>Number.isFinite(value)&&value>=0)&&
    (light.color.r>0||light.color.g>0||light.color.b>0);
}

/** Pinned Three r160 gives a finite point light exactly zero incident color at
 * and beyond its distance cutoff. A sphere wholly outside the main camera's
 * frustum therefore cannot light any rasterized surface in that color pass.
 *
 * Scope this synchronous wrapper to the moving main pass, after reflection
 * captures and with shadow updates excluded. It never changes light strength
 * or range, and finally restores visibility before any other camera/pass.
 */
export function createPointLightFrustumCuller(){
  const frustum=new THREE.Frustum(),sphere=new THREE.Sphere(),worldPosition=new THREE.Vector3();
  let diagnostics={method:'finite-point-light-frustum',enabled:false,eligibleLights:0,retainedLights:0,
    culledCount:0,culledLights:[],restored:true,completed:false,skippedReason:null,passes:0};
  function withCulledLights(scene,camera,render,{enabled=false}={}){
    diagnostics={...diagnostics,enabled:enabled===true,eligibleLights:0,retainedLights:0,culledCount:0,
      culledLights:[],restored:true,completed:false,skippedReason:null,passes:diagnostics.passes+1};
    const changed=[];
    try{
      let supported=enabled===true;
      if(supported&&(![THREE.PerspectiveCamera,THREE.OrthographicCamera].includes(camera?.constructor)||camera.coordinateSystem!==THREE.WebGLCoordinateSystem)){
        supported=false;diagnostics.skippedReason='unsupported-camera';
      }
      if(supported&&scene.onBeforeRender!==THREE.Object3D.prototype.onBeforeRender){
        supported=false;diagnostics.skippedReason='custom-scene-render-hook';
      }
      // updateWorldMatrix must not replace a manually supplied world matrix,
      // including one owned by an ancestor. Those transforms stay untouched.
      if(supported&&!automaticWorldTransform(camera)){
        supported=false;diagnostics.skippedReason='manual-camera-transform';
      }
      if(supported){
        camera.updateWorldMatrix(true,false);
        frustum.setFromProjectionMatrix(camera.projectionMatrix);
        if(!camera.matrixWorldInverse.elements.every(Number.isFinite)||
          !frustum.planes.every(plane=>finiteVector(plane.normal)&&Number.isFinite(plane.constant))){
          supported=false;diagnostics.skippedReason='invalid-camera-transform';
        }
      }
      if(supported)scene.traverseVisible(light=>{
        if(!eligible(light,camera))return;
        light.updateWorldMatrix(true,false);
        worldPosition.setFromMatrixPosition(light.matrixWorld);
        // WebGLLights.setupView and getPointLightInfo both use view space.
        // Using that same space handles translated/rotated/scaled ancestors
        // without incorrectly multiplying light.distance by a parent scale.
        sphere.center.copy(worldPosition).applyMatrix4(camera.matrixWorldInverse);
        const padding=Math.max(1e-4,light.distance*1e-5);
        sphere.radius=light.distance+padding;
        if(!finiteVector(sphere.center)||!Number.isFinite(sphere.radius))return;
        diagnostics.eligibleLights++;
        if(frustum.intersectsSphere(sphere)){diagnostics.retainedLights++;return;}
        const planeMargin=Math.max(...frustum.planes.map(plane=>-plane.distanceToPoint(sphere.center)-sphere.radius));
        changed.push([light,light.visible]);light.visible=false;diagnostics.restored=false;
        diagnostics.culledLights.push({id:light.id,name:light.name,distance:light.distance,
          worldPosition:worldPosition.toArray(),planeMargin,padding});
        diagnostics.culledCount++;
      });
      const result=render();diagnostics.completed=true;return result;
    }finally{
      for(const [light,visible] of changed)light.visible=visible;
      diagnostics.restored=true;
    }
  }
  return {withCulledLights,getDiagnostics:()=>({...diagnostics,culledLights:diagnostics.culledLights.map(light=>({...light,worldPosition:[...light.worldPosition]}))})};
}
