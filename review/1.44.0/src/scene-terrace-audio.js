import * as THREE from '../vendor/three.module.js';
import {toWorld} from './orientation.js?v=1.44.0';

export function createTerraceAudioGroup(layout,materials){
  const group=new THREE.Group();group.name='terrace-jacuzzi-audio';group.userData.audio=layout;
  if(!layout.enabled)return group;
  const body=materials.metal,grille=materials.dark||materials.metal;
  const cube=(parent,w,h,d,material,z=0)=>{const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);mesh.position.z=z;mesh.castShadow=true;parent.add(mesh);return mesh;};
  for(const speaker of layout.speakers){
    const device=new THREE.Group();device.name=speaker.id;device.position.set(...toWorld(...speaker.position));device.userData.speaker=speaker;
    if(speaker.kind==='overhead'){
      const rim=new THREE.Mesh(new THREE.CylinderGeometry(speaker.radius,speaker.radius,.028,20),body);device.add(rim);
      const face=new THREE.Mesh(new THREE.CylinderGeometry(speaker.radius-.012,speaker.radius-.012,.006,20),grille);face.position.y=-.016;device.add(face);
    }else{
      device.lookAt(new THREE.Vector3(...toWorld(...speaker.target)));
      cube(device,speaker.width,speaker.height,speaker.depth,body);
      cube(device,speaker.width-.018,speaker.height-.018,.007,grille,speaker.depth/2+.003);
      // Short concealed cable/bracket path meets the actual column.
      const a=new THREE.Vector3(...toWorld(...speaker.anchor)),b=new THREE.Vector3(...toWorld(...speaker.position)),v=b.clone().sub(a);
      const bracket=new THREE.Mesh(new THREE.CylinderGeometry(.018,.018,v.length(),8),body);
      bracket.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());bracket.position.copy(a.add(b).multiplyScalar(.5));
      bracket.name=speaker.id+'-bracket';group.add(bracket);
    }
    group.add(device);
  }
  return group;
}
