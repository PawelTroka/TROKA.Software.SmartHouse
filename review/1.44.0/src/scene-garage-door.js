import * as THREE from '../vendor/three.module.js';
import {sectionalDoorAtProgress} from './garage-door.js?v=1.44.0';
import {toWorld} from './orientation.js?v=1.44.0';

export function createSectionalGarageDoorGroup(layout,materials){
  const group=new THREE.Group();group.name='garage-sectional-door';if(!layout)return group;
  const steel=materials.metal||materials.plinth,face=materials.houseFrame||materials.metal||materials.stone;
  const normal=layout.axis.normal,direction=layout.axis.direction,origin=layout.portal.center;
  const world=(along,side,z)=>new THREE.Vector3(...toWorld(origin[0]+direction[0]*along-normal[0]*side,origin[1]+direction[1]*along-normal[1]*side,z));
  const basis=new THREE.Matrix4().makeBasis(new THREE.Vector3(-normal[0],0,-normal[1]),new THREE.Vector3(0,1,0),new THREE.Vector3(direction[0],0,direction[1]));
  group.userData.sectionalDoor={layout,progress:layout.progress,open:layout.open};
  for(const panel of layout.panels){
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(panel.width,panel.height,panel.thickness),face);mesh.name=panel.id;
    mesh.userData.sectionalDoorPanel=true;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
  }
  for(const side of [-1,1]){
    const points=[world(layout.offset,side*(layout.width/2+.045),layout.portal.bottomZ+.04),world(layout.offset,side*(layout.width/2+.045),layout.bendZ)];
    for(let i=1;i<=16;i++){
      const a=i/16*Math.PI/2;points.push(world(layout.offset+layout.radius*(1-Math.cos(a)),side*(layout.width/2+.045),layout.bendZ+layout.radius*Math.sin(a)));
    }
    points.push(world(layout.offset+layout.radius+layout.panelHeight*layout.count+.38,side*(layout.width/2+.045),layout.overheadZ));
    const track=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points,false,'centripetal'),36,.012,6,false),steel);
    track.name=`garage-door-track-${side}`;track.castShadow=true;group.add(track);
  }
  const motor=new THREE.Mesh(new THREE.BoxGeometry(.23,.075,.34),steel);motor.name='garage-door-operator';
  motor.position.copy(world(layout.offset+layout.radius+layout.panelHeight*layout.count+.28,0,layout.portal.ceilingZ-.05));
  motor.quaternion.setFromRotationMatrix(basis);group.add(motor);
  setSectionalGarageDoorProgress(group,layout.progress);return group;
}

export function setSectionalGarageDoorProgress(group,progress){
  const previous=group?.userData?.sectionalDoor;if(!previous)return null;
  const layout=sectionalDoorAtProgress(previous.layout,progress),n=layout.axis.normal,d=layout.axis.direction;
  const basis=new THREE.Matrix4().makeBasis(new THREE.Vector3(-n[0],0,-n[1]),new THREE.Vector3(0,1,0),new THREE.Vector3(d[0],0,d[1])),q=new THREE.Quaternion().setFromRotationMatrix(basis);
  for(const panel of layout.panels){
    const mesh=group.getObjectByName(panel.id);if(!mesh)continue;
    mesh.position.set(...toWorld(...panel.centre));mesh.quaternion.copy(q).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),panel.angle));
  }
  group.userData.sectionalDoor={layout,progress:layout.progress,open:layout.open};return layout;
}
