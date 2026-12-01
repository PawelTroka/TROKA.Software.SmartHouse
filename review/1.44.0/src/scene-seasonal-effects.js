import * as THREE from '../vendor/three.module.js';
import {seasonalSurfaceLayout,SEASONAL_BUDGET} from './seasonal-effects.js?v=1.44.0';
import {toWorldRoofTriangle} from './orientation.js?v=1.44.0';

/** Date-based scene decoration. It deliberately adds no analytical blocker,
 * snow load, measured weather, collision surface or reflective water plane. */
export function createSeasonalEffects(settings,data,{svgMode=false}={}){
  const layout=seasonalSurfaceLayout(settings,data),group=new THREE.Group();group.name='date-based-seasonal-effects';
  const geometries=[],materials=[];
  function surface(triangles,color,name,{opacity=1,vertexColors=false,colors=[]}={}){
    if(!triangles.length)return null;
    const positions=triangles.flatMap(face=>toWorldRoofTriangle(...face)).flat(),g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.computeVertexNormals();if(vertexColors)g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));g.computeBoundingSphere();geometries.push(g);
    const m=new THREE.MeshStandardMaterial({color,roughness:.98,metalness:0,side:THREE.DoubleSide,transparent:opacity<.99,opacity,depthWrite:opacity>=.99,vertexColors});m.userData.transient=true;materials.push(m);
    const mesh=new THREE.Mesh(g,m);mesh.name=name;mesh.receiveShadow=true;mesh.castShadow=false;group.add(mesh);return mesh;
  }
  const ground=[];for(const {ring} of layout.cells)ground.push([ring[0],ring[1],ring[2]],[ring[0],ring[2],ring[3]]);
  surface(ground,'#e7edf1','winter-ground-snow');
  surface(layout.snowRoofFaces,'#edf1f3','winter-roof-dusting',{opacity:Math.min(1,layout.state.snow*1.35)});
  const accents=[],colors=[],palette=layout.state.autumn>.1?['#ad6a30','#cc8b3e','#966c39']:['#e9d8ed','#faf0cb','#b4c694'];
  for(const a of layout.accents){
    const c=Math.cos(a.angle),s=Math.sin(a.angle),local=(x,y,h=0)=>[a.x+(x*c-y*s)*a.size,a.y+(x*s+y*c)*a.size,a.z+h],col=new THREE.Color(palette[a.tone]);
    const shapes=a.kind==='leaf'?[[local(-1,0),local(0,.52,.008),local(1,0)],[local(-1,0),local(1,0),local(0,-.52,.008)]]:
      [[local(-1,-.28),local(1,-.28),local(0,1,.04)],[local(-1,.28),local(0,-1,.04),local(1,.28)]];
    accents.push(...shapes);for(let i=0;i<shapes.length*3;i++)colors.push(col.r,col.g,col.b);
  }
  surface(accents,'#ffffff',layout.state.autumn>.1?'autumn-leaf-scatter':'spring-summer-ground-blossoms',{vertexColors:true,colors});
  let flakes=null,flakePositions=null,lastStep=-1;
  if(!svgMode&&layout.snowflakeColumns.length){
    const g=new THREE.BufferGeometry();flakePositions=new Float32Array(layout.snowflakeColumns.length*3);g.setAttribute('position',new THREE.BufferAttribute(flakePositions,3));g.attributes.position.setUsage(THREE.DynamicDrawUsage);geometries.push(g);
    // The tiny circular sprite is generated once; no network asset or full-screen effect.
    const pixels=new Uint8Array(8*8*4);for(let y=0;y<8;y++)for(let x=0;x<8;x++){const i=(y*8+x)*4,d=Math.hypot(x-3.5,y-3.5);pixels[i]=pixels[i+1]=pixels[i+2]=255;pixels[i+3]=Math.round(Math.max(0,Math.min(1,3.8-d))*210);}
    const map=new THREE.DataTexture(pixels,8,8,THREE.RGBAFormat);map.needsUpdate=true;
    const m=new THREE.PointsMaterial({color:'#eef3fc',size:.052,sizeAttenuation:true,map,transparent:true,opacity:.65,depthWrite:false,toneMapped:true});m.userData.transient=true;materials.push(m);
    flakes=new THREE.Points(g,m);flakes.name='bounded-winter-snowfall';flakes.frustumCulled=false;flakes.visible=false;group.add(flakes);
  }
  function update(seconds=0,animate=false){
    if(!flakes)return false;
    const moving=animate&&settings.sceneMotion!==false;flakes.visible=moving;diagnostics.snowfallActive=moving;
    if(!moving)return false;
    const step=Math.floor(Math.max(0,Number.isFinite(seconds)?seconds:0)*SEASONAL_BUDGET.updateHz);if(step===lastStep)return false;lastStep=step;
    const t=step/SEASONAL_BUDGET.updateHz;
    for(let i=0;i<layout.snowflakeColumns.length;i++){const p=layout.snowflakeColumns[i],height=6;flakePositions[i*3]=p.x+Math.sin(t*.25+p.phase*13)*.11;flakePositions[i*3+1]=p.z+.12+((p.phase*height-t*.48)%height+height)%height;flakePositions[i*3+2]=p.y+Math.cos(t*.20+p.phase*21)*.11;}
    flakes.geometry.attributes.position.needsUpdate=true;return true;
  }
  const diagnostics={enabled:layout.state.enabled,date:layout.state.date,season:layout.state.season,snow:layout.state.snow,groundCells:layout.cells.length,roofTriangles:layout.snowRoofFaces.length,seasonalAccents:layout.accents.length,snowflakes:layout.snowflakeColumns.length,snowfallActive:false,maximumSnowflakes:SEASONAL_BUDGET.maximumSnowflakes,drawCalls:group.children.length,additionalLights:0,shadowMaps:0,weatherSource:'illustrative-selected-date',analysisGeometryChanged:false};
  group.userData.seasonalEffects=diagnostics;
  return {group,layout,diagnostics,update,dispose(){group.removeFromParent();geometries.forEach(g=>g.dispose());materials.forEach(m=>{m.map?.dispose();m.dispose();});group.clear();}};
}
