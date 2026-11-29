import * as THREE from '../vendor/three.module.js';
import {toWorld} from './orientation.js?v=1.42.0';

/** Snapshot actual scene assemblies once after a geometry rebuild, never in
 * the walking loop. Positions are site [x, depth, elevation] in metres. */
export function terraceRenderDiagnostics(root){
  root.updateMatrixWorld(true);
  const site=v=>[v.x,v.z,v.y],bounds=object=>{
    const box=new THREE.Box3().setFromObject(object),size=box.getSize(new THREE.Vector3());
    return {position:site(box.getCenter(new THREE.Vector3())),dimensions:site(size)};
  };
  const supports=[],beams=[];
  root.traverse(object=>{
    const part=object.userData.terraceCover?.part;
    if(object.isMesh&&['post','beam'].includes(part)){
      (part==='post'?supports:beams).push({id:object.name,...bounds(object)});
    }
  });
  const audio=root.getObjectByName('terrace-jacuzzi-audio'),devices=[];
  for(const object of audio?.children||[]){
    const speaker=object.userData.speaker;if(!speaker)continue;
    const position=object.getWorldPosition(new THREE.Vector3()),q=object.getWorldQuaternion(new THREE.Quaternion());
    const direction=new THREE.Vector3(...toWorld(...speaker.target)).sub(position).normalize();
    const front=new THREE.Vector3(...(speaker.kind==='post'?[0,0,1]:[0,-1,0])).applyQuaternion(q);
    let meshes=0;object.traverse(n=>{if(n.isMesh&&n.visible)meshes++;});
    devices.push({id:object.name,kind:speaker.kind,supportId:speaker.supportId||null,
      position:site(position),target:speaker.target,aimDot:direction.dot(front),meshes});
  }
  const terrace=root.getObjectByName('shared-ground-terrace'),items=[];
  for(const object of terrace?.children||[]){
    const piece=object.userData.terraceLivingPiece;if(!piece)continue;
    let meshes=0;object.traverse(n=>{if(n.isMesh&&n.visible)meshes++;});
    items.push({...piece,...bounds(object),meshes});
  }
  return {terraceCover:{supports,beams:beams.length},
    terraceAudio:{enabled:devices.length>0,devices},
    terraceLiving:{items,recipe:terrace?.userData.resortLayout?.recipe||null}};
}
