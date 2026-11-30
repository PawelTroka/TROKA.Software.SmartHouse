import * as THREE from '../vendor/three.module.js';

// Keep a fixed, small light budget in both renderers. These nearby emitters
// have a bounded falloff; no extra shadow-map passes are required.
export function createInteriorTaskLights(specs,color,{limit=3}={}){
  const root=new THREE.Group();root.name='interior-task-lighting';
  function configure(light,spec){
    light.name='task-light-'+spec.id;light.position.set(spec.x,spec.height+(spec.elevation||0),spec.z);light.distance=spec.distance;
    light.userData.taskIntensity=spec.intensity;light.userData.smart=spec.smart===true;light.userData.task=spec.task===true;
    light.userData.minStrength=Math.max(0,Math.min(1,Number(spec.minStrength)||0));
  }
  const lamps=specs.slice(0,Math.max(0,Math.min(3,limit))).map(spec=>{
    const light=new THREE.PointLight(color,0,spec.distance,2);configure(light,spec);light.castShadow=false;
    light.userData.originalColor=light.color.clone();
    root.add(light);return light;
  });
  return {root,update(strength,smart){const factor=Math.max(0,Math.min(1,Number.isFinite(strength)?strength:0));
    for(const [index,light] of lamps.entries()){
      const active=light.userData.smart&&smart?.enabled;
      const value=active?(light.userData.task?Math.max(smart.interiorStrength,smart.taskStrength):smart.interiorStrength):light.userData.smart?0:factor;
      const minimum=light.userData.minStrength*(light.userData.smart?(active?smart.interiorLevel:0):1);
      light.intensity=light.userData.taskIntensity*Math.max(Number.isFinite(value)?value:0,Number.isFinite(minimum)?minimum:0);
      if(active)light.color.set(light.userData.task?'#ffe3bd':smart.colors?.[index%3]||'#ffd8a5');else light.color.copy(light.userData.originalColor);
    }
    root.visible=lamps.some(light=>light.intensity>.001);
  },setSources(sources){for(let i=0;i<lamps.length&&i<sources.length;i++)configure(lamps[i],sources[i]);},get count(){return lamps.length;},dispose(){root.removeFromParent();root.clear();}};
}

export function setInteriorLampMaterials(finishes,strength){
  if(finishes.style?.id==='current')return;
  const factor=Math.max(0,Math.min(1,Number.isFinite(strength)?strength:0));
  if(finishes.m.glow)finishes.m.glow.emissiveIntensity=.025+factor*.90;
  if(finishes.m.lampShade)finishes.m.lampShade.emissiveIntensity=.01+factor*.20;
  if(finishes.m.spaGlow)finishes.m.spaGlow.emissiveIntensity=factor*.70;
}
