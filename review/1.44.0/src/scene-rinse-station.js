import * as THREE from '../vendor/three.module.js';
import {toWorld} from './orientation.js?v=1.44.0';

/** An on-demand rinse point, using the existing plunge's small path/pad site.
 * It adds no refrigerated water, filtration plant or garden sitting area. */
export function createOutdoorRinseGroup(feature,levels,materials){
  const group=new THREE.Group();group.name='outdoor-rinse-station';
  if(feature?.kind!=='shower'||!levels)return group;
  const top=levels.padTopZ,pad=feature.surroundBounds,metal=materials.metal||materials.stone,
    floor=materials.stoneLight||materials.stone,drain=materials.plinth||metal;
  const box=(name,x,y,z,w,l,h,material)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,l),material);mesh.name=name;
    mesh.position.set(...toWorld(x+w/2,y+l/2,z+h/2));mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
  };
  box('rinse-station-flush-pad',pad.x,pad.y,levels.padBaseZ,pad.width,pad.length,top-levels.padBaseZ,floor);
  const {x,y,height}=feature.shower;
  const pipe=(name,a,b,r=.018)=>{
    const start=new THREE.Vector3(...toWorld(...a)),end=new THREE.Vector3(...toWorld(...b)),axis=end.clone().sub(start);
    const mesh=new THREE.Mesh(new THREE.CylinderGeometry(r,r,axis.length(),12),metal);mesh.name=name;
    mesh.position.copy(start.add(end).multiplyScalar(.5));mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
    mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;
  };
  pipe('rinse-station-column',[x,y,top+.035],[x,y,top+height-.04]);
  pipe('rinse-station-rain-arm',[x,y,top+height-.04],[x,y-.45,top+height-.04]);
  const head=new THREE.Mesh(new THREE.CylinderGeometry(.115,.115,.025,24),metal);head.name='rinse-station-rain-head';
  head.position.set(...toWorld(x,y-.45,top+height-.065));head.castShadow=true;group.add(head);
  box('rinse-station-mixer',x-.065,y-.045,top+1.02,.13,.09,.08,metal);
  pipe('rinse-station-hand-rinse',[x-.15,y-.035,top+.75],[x-.15,y-.035,top+.97],.022);
  const hose=new THREE.CatmullRomCurve3([[x-.07,y,top+1.04],[x-.26,y-.04,top+.51],[x-.30,y-.02,top+.50],[x-.15,y-.035,top+.76]].map(p=>new THREE.Vector3(...toWorld(...p))));
  const hoseMesh=new THREE.Mesh(new THREE.TubeGeometry(hose,18,.008,6,false),metal);hoseMesh.name='rinse-station-hose';group.add(hoseMesh);
  box('rinse-station-linear-drain',feature.x+.10,feature.y+feature.length-.12,top+.001,feature.width-.20,.055,.006,drain);
  // A small standing shelf holds soap or a towel; it is not a bench or seat.
  box('rinse-station-shelf',feature.x+.20,feature.y+feature.length-.23,top+.93,.50,.20,.035,materials.woodLight||floor);
  for(const px of [feature.x+.24,feature.x+.66])pipe('rinse-station-shelf-leg',[px,feature.y+feature.length-.12,top],[px,feature.y+feature.length-.12,top+.93],.012);
  group.userData.wellnessCorner={kind:'shower',label:feature.label,footprint:pad,finishedLevels:{...levels},
    continuouslyChilled:false,basin:false,maintenance:feature.maintenance};
  group.userData.finishedLevels={...levels};return group;
}
