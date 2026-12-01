import * as THREE from '../vendor/three.module.js';
import {smartInteriorLayout,SMART_LIGHT_SOURCES} from './smart-lighting.js?v=1.43.0';
import {terraceCover,terraceGroundReference} from './geometry.js?v=1.43.0';
import {terraceStairs} from './layout.js?v=1.43.0';
import {sterniczaRoofEnvelope} from './house-roof.js?v=1.43.0';
import {toWorld} from './orientation.js?v=1.43.0';

const clamp=v=>Math.max(0,Math.min(1,Number.isFinite(v)?v:0));

// Every emitter of a colour channel shares one merged mesh. There is no
// per-LED light, texture, shader, shadow, interval or animation allocation.
function batchedFixtures(layout,{name='smart-lighting',svgMode=false}={}){
  const group=new THREE.Group();group.name=name;
  const emissions=new THREE.Group();emissions.name=name+'-emitters';group.add(emissions);
  const geometry=[],materials=[],meshes=[],channels=[[],[],[],[]],body=[];
  const unit=new THREE.BoxGeometry(1,1,1).toNonIndexed(),v=new THREE.Vector3(),normal=new THREE.Vector3(),quaternion=new THREE.Quaternion(),matrix=new THREE.Matrix4();
  const up=new THREE.Vector3(0,1,0),scale=new THREE.Vector3(),mid=new THREE.Vector3(),direction=new THREE.Vector3();
  function append(out,a,b,width,size){
    if(size){mid.fromArray(a);quaternion.identity();scale.fromArray(size);}
    else{direction.fromArray(b).sub(v.fromArray(a));const length=direction.length();if(length<1e-6)return;quaternion.setFromUnitVectors(up,direction.divideScalar(length));mid.fromArray(a).add(v.fromArray(b)).multiplyScalar(.5);scale.set(width,length,width);}
    matrix.compose(mid,quaternion,scale);
    for(let i=0;i<unit.attributes.position.count;i++){v.fromBufferAttribute(unit.attributes.position,i).applyMatrix4(matrix);normal.fromBufferAttribute(unit.attributes.normal,i).applyQuaternion(quaternion);out.push(v.x,v.y,v.z,normal.x,normal.y,normal.z);}
  }
  for(const s of layout.segments)append(channels[s.role==='cabinet'?3:s.slot%3],s.a,s.b,s.width);
  for(const b of layout.bodies||[])append(body,b.centre,null,0,b.size);
  function mesh(values,material,label){
    if(!values.length)return;
    const p=[],n=[];for(let i=0;i<values.length;i+=6){p.push(values[i],values[i+1],values[i+2]);n.push(values[i+3],values[i+4],values[i+5]);}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(n,3));g.computeBoundingSphere();geometry.push(g);
    const m=new THREE.Mesh(g,material);m.name=label;m.castShadow=false;m.receiveShadow=false;return m;
  }
  for(let i=0;i<4;i++){const m=new THREE.MeshBasicMaterial({color:'#fff1d2',toneMapped:false});m.userData.transient=true;materials.push(m);const object=mesh(channels[i],m,`${name}-channel-${i}`);if(object){emissions.add(object);meshes.push(object);}}
  if(body.length){const m=new THREE.MeshStandardMaterial({color:'#3e4543',roughness:.65,metalness:.25});m.userData.transient=true;materials.push(m);group.add(mesh(body,m,name+'-housings'));}
  unit.dispose();
  const a=new THREE.Color(),b=new THREE.Color();let signature='';
  function apply(state,strength){
    strength=clamp(strength);const key=[state?.scene,strength,Math.floor((state?.phase||0)*450)].join(':');if(key===signature)return false;signature=key;
    emissions.visible=strength>.001;
    for(let i=0;i<4;i++){
      if(i===3)materials[i].color.set('#ffe3b9');
      else{const colors=state?.colors||['#ffd8a5','#ffe6c8','#f8bf82'],shift=(state?.phase||0)*3,base=Math.floor(shift),t=shift-base;a.set(colors[(i+base)%3]);b.set(colors[(i+base+1)%3]);materials[i].color.copy(a).lerp(b,t);}
      materials[i].color.multiplyScalar(.18+strength*2.7);
    }
    return true;
  }
  group.userData.smartLighting={source:'Govee-inspired visual proposal',fixtures:layout.segments.length,drawCalls:meshes.length+(body.length?1:0),shadowMaps:0,deviceIntegration:false,svgMode};
  return {group,apply,dispose(){group.removeFromParent();geometry.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());group.clear();}};
}

export function createSmartInteriorLighting(plan,settings={},options={}){
  const enabled=settings.smartLightsEnabled===true,layout=enabled?smartInteriorLayout(plan):{segments:[],bodies:[],taskSpecs:[]};
  const render=batchedFixtures(layout,{name:'smart-interior-'+plan.floor,...options});
  const diagnostics={enabled,fixtureCount:layout.segments.length,coveRuns:layout.segments.filter(s=>s.role==='cove').length,cabinetRuns:layout.segments.filter(s=>s.role==='cabinet').length,tvBiasRuns:layout.segments.filter(s=>s.role==='tv-bias').length,floorAccents:layout.segments.filter(s=>s.role==='floor-accent').length,additionalLights:0,shadowMaps:0};
  return {group:render.group,taskSpecs:layout.taskSpecs,layout,diagnostics,apply(state){return render.apply(state,enabled&&state?.enabled?state.interiorStrength:0);},dispose:render.dispose};
}

export function smartExteriorLayout(settings,data){
  const segments=[],bodies=[],lights=[];
  if(settings.smartLightsEnabled!==true)return {segments,bodies,lights};
  const add=(id,role,a,b,width=.026,slot=0)=>segments.push({id,role,a:toWorld(...a),b:toWorld(...b),width,slot});
  const supported=(data.site.id||settings.siteId||'sternicza-11')==='sternicza-11'||data.site.house.architecturalModel;
  const roof=supported?sterniczaRoofEnvelope(data.site.house):null;let nodes=0;
  for(const [ei,edge] of (roof?.edges||[]).entries()){
    const a=roof.ring[ei],b=roof.ring[(ei+1)%roof.ring.length],length=Math.hypot(b[0]-a[0],b[1]-a[1]),count=Math.min(18,Math.max(1,Math.floor(length/.8)));
    for(let i=0;i<count&&nodes<72;i++){
      const t=(i+.5)/count,x=a[0]+(b[0]-a[0])*t,y=a[1]+(b[1]-a[1])*t,z=roof.heightAt(x,y)-.075;
      add('eaves-node-'+nodes,'eaves',[x,y,z],[x,y,z+.035],.065,nodes%3);bodies.push({centre:toWorld(x,y,z+.04),size:[.082,.026,.082]});nodes++;
    }
  }
  const cover=terraceCover(settings,data),t=data.site.terrace,depth=Number.isFinite(settings.terraceDepth)?settings.terraceDepth:t.depth,width=Number.isFinite(settings.terraceWidth)?settings.terraceWidth:t.width;
  const x0=t.x+(t.width-width)/2,x1=x0+width,y0=t.y??data.site.rearMidpoint[1],y1=y0+depth,level=terraceGroundReference(settings,data);
  const edge=(id,a,b,z,role='terrace-neon')=>{for(let i=0;i<3;i++){const f=i/3,g=(i+1)/3;add(id+'-'+i,role,[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,z],[a[0]+(b[0]-a[0])*g,a[1]+(b[1]-a[1])*g,z],.025,i);}};
  edge('terrace-left',[x1-.06,y0+.15],[x1-.06,y1-.10],level.floorZ+.013);
  edge('terrace-right',[x0+.06,y0+.15],[x0+.06,y1-.10],level.floorZ+.013);
  const stair=terraceStairs({...t,x:x0,y:y0},depth,level.drop,settings,data),sx=Math.max(x0,stair.x-.08),ex=Math.min(x1,stair.x+stair.width+.08);
  if(sx>x0+.15)edge('terrace-front-a',[x0+.06,y1-.08],[sx,y1-.08],level.floorZ+.013);
  if(ex<x1-.15)edge('terrace-front-b',[ex,y1-.08],[x1-.06,y1-.08],level.floorZ+.013);
  if(cover.enabled){
    const b=cover.bounds,z=Math.min(cover.undersideZ,b.fasciaBottomZ)-.037;
    edge('soffit-front',[b.x0+.24,b.y1-.18],[b.x1-.24,b.y1-.18],z,'soffit');
    edge('soffit-left',[b.x1-.18,b.y0+.24],[b.x1-.18,b.y1-.24],z,'soffit');
    edge('soffit-right',[b.x0+.18,b.y0+.24],[b.x0+.18,b.y1-.24],z,'soffit');
    // Two broad, unshadowed area-proxy sources; never a source per LED node.
    for(const f of [.22,.78])lights.push({position:toWorld(b.x0+(b.x1-b.x0)*f,b.y0+(b.y1-b.y0)*.58,z-.06),intensity:19,distance:6.5,slot:f<.5?0:2});
  }
  return {segments,bodies,lights,eavesNodes:nodes};
}

export function createSmartExteriorLighting(settings,data,{svgMode=false}={}){
  const layout=smartExteriorLayout(settings,data),render=batchedFixtures(layout,{name:'smart-exterior-lighting',svgMode}),lights=[];
  if(!svgMode)for(const spec of layout.lights){const lamp=new THREE.PointLight('#ffd8a5',0,spec.distance,2);lamp.position.fromArray(spec.position);lamp.castShadow=false;lamp.userData.smartExterior=true;render.group.add(lamp);lights.push({lamp,spec});}
  let state=null,lastStep=-1;const a=new THREE.Color(),b=new THREE.Color();
  function apply(next){state=next;const strength=next?.enabled?clamp(next.exteriorStrength):0,changed=render.apply(next,strength);
    if(changed)for(const {lamp,spec} of lights){const colors=next?.colors||['#ffd8a5','#ffe6c8','#f8bf82'],shift=(next?.phase||0)*3,base=Math.floor(shift);a.set(colors[(spec.slot+base)%3]);b.set(colors[(spec.slot+base+1)%3]);lamp.color.copy(a).lerp(b,shift-base);lamp.intensity=spec.intensity*strength;lamp.visible=lamp.intensity>.001;}
    return changed;
  }
  const diagnostics={enabled:settings.smartLightsEnabled===true,eavesNodes:layout.eavesNodes||0,fixtureCount:layout.segments.length,additionalLights:lights.length,maximumAdditionalLights:2,shadowMaps:0,drawCalls:render.group.userData.smartLighting.drawCalls,deviceIntegration:false,sources:SMART_LIGHT_SOURCES};
  render.group.userData.smartLighting=diagnostics;
  return {group:render.group,diagnostics,layout,apply,update(seconds,next=state,animate=false){const step=Math.floor(Math.max(0,seconds)*5);if(step===lastStep)return false;lastStep=step;return apply(animate?next:{...next,phase:0,dynamic:false});},dispose(){for(const {lamp}of lights)lamp.removeFromParent();render.dispose();}};
}
