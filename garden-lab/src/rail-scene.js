/** Transport overlay in the same left-handed local metres as the house.
 * Elevations are bare-earth model values. No train timetable or loudness
 * is inferred from a way's track count, speed tag or operator. */
import * as THREE from '../vendor/three.module.js';
import {toWorld} from './orientation.js?v=1.47.0';

export const railNames={'250':'SKM · 250','202':'Main line · 202',tram:'Tram'};
export const bandColors=['#f7df80','#f7b74e','#ef852f','#de5339','#be385c','#954a99','#5b5baa','#344987'];
export const fadeColors=['#bc5336','#dd8b4d','#e3c46e','#abc5a7','#87afa9'];
export const relativeLevel=metres=>-10*Math.log10(Math.max(1,metres)/25);
const xyz=([x,y,z],h=0)=>new THREE.Vector3(...toWorld(x,y,z+h));

export function gridHeight(r,x,y){
  const {step,z,n,rows}=r.terrain;
  const u=Math.min(n-1,Math.max(0,(x-r.bounds[0])/step)),v=Math.min(rows-1,Math.max(0,(y-r.bounds[1])/step));
  const i=Math.min(n-2,Math.floor(u)),j=Math.min(rows-2,Math.floor(v)),a=u-i,b=v-j,k=j*n+i;
  return (1-b)*((1-a)*z[k]+a*z[k+1])+b*((1-a)*z[k+n]+a*z[k+n+1]);
}

function ranges(tracks){
  const lines=tracks.flatMap(({xyz:p})=>p.slice(1).map(([x,y],i)=>{
    const [u,v]=p[i],dx=x-u,dy=y-v;
    return {u,v,dx,dy,ll:dx*dx+dy*dy||1};
  }));
  return (x,y)=>{
    let best=Infinity;
    for(const {u,v,dx,dy,ll} of lines){
      const r=x-u,s=y-v,t=Math.max(0,Math.min(1,(r*dx+s*dy)/ll));
      best=Math.min(best,(r-t*dx)**2+(s-t*dy)**2);
    }
    return Math.sqrt(best);
  };
}

// Merge strips, ties and rails into batches so changing the view does not
// allocate a separate draw call per sleeper or contour cell.
function batch(group,opacity=1,order=0){
  const vertices=[],colors=[],palette=new Map();
  const quad=(a,b,c,d,hex)=>{
    if(!palette.has(hex))palette.set(hex,new THREE.Color(hex).toArray());
    const color=palette.get(hex);
    for(const p of [a,b,c,c,d,a]){vertices.push(...toWorld(...p));colors.push(...color);}
  };
  function strip(a,b,width,lift,hex,side=0){
    const dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
    const at=(p,k)=>[p[0]-(side+k)*dy/len,p[1]+(side+k)*dx/len,p[2]+lift];
    const w=width/2;quad(at(a,-w),at(b,-w),at(b,w),at(a,w),hex);
  }
  function finish(){
    if(!vertices.length)return;
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
    const material=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false,
      fog:false,transparent:opacity<1,opacity,depthWrite:opacity===1});
    const mesh=new THREE.Mesh(g,material);mesh.renderOrder=order;group.add(mesh);
  }
  return {quad,strip,finish};
}
function geometry(r,site,key,layer,group){
  const surface=batch(group),lines=batch(group),tint=batch(group,.62,5);
  const [x0,y0,x1,y1]=r.bounds;
  const get=(x,y,h)=>[x,y,gridHeight(r,x,y)+h];
  const range=ranges(r.tracks.filter(t=>t.source===key));
  const city=r.city?.[layer];
  const cell=(dst,x,y,size,h,c)=>dst.quad(get(x,y,h),get(x+size,y,h),get(x+size,y+size,h),get(x,y+size,h),c);
  for(let y=y0;y<y1;y+=2)for(let x=x0;x<x1;x+=2){
    cell(surface,x,y,2,-.22,'#b8c1b0');
    if(layer==='relative'){
      const d=range(x+1,y+1);
      cell(tint,x,y,2,.17,fadeColors[d<25?0:d<50?1:d<100?2:d<200?3:4]);
    }
  }
  if(city)for(const [i,j,count,band] of city.spans)
    for(let n=0;n<count;n++)cell(tint,x0+2*(i+n),y0+2*j,2,.17,bandColors[band-1]);
  for(const path of r.roads)for(let i=1;i<path.length;i++)lines.strip(path[i-1],path[i],4.6,.05,'#959d9a');
  for(const path of r.platforms)for(let i=1;i<path.length;i++)lines.strip(path[i-1],path[i],1.15,.39,'#f2e7cc');
  for(const {source,xyz:points} of r.tracks){
    const selected=source===key;
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if(!len)continue;
      lines.strip(a,b,3.2,.32,selected?'#273d49':'#6f716d');
      const parts=Math.max(1,Math.round(len/.65));
      const at=t=>a.map((v,i)=>v+(b[i]-v)*t);
      for(let j=0;j<parts;j++)lines.strip(at((j+.32)/parts),at((j+.64)/parts),2.55,.35,'#766a5b');
      for(const side of [-.7175,.7175])lines.strip(a,b,.14,.39,'#eeeadd',side);
      lines.strip(a,b,.33,.41,selected?'#43eeee':'#eff4ef');
    }
  }
  for(let i=1;i<site.boundary.length;i++){
    const a=get(...site.boundary[i-1],1.05),b=get(...site.boundary[i],1.05);
    lines.strip(a,b,.65,.02,'#fcf7bf');
  }
  const profile=r.metrics[key].profile;
  for(let i=1;i<profile.length;i+=2)lines.strip(profile[i-1],profile[i],.52,1.6,'#143439');
  surface.finish();lines.finish();tint.finish();
}

export function createRailScene({scene,controls,camera,container,site,requestRender}){
  let group,labels=[],saved=null;
  const project=()=>{
    if(!group)return;
    for(const {el,at} of labels){
      const v=at.clone().project(camera);
      el.hidden=v.z>1||v.z< -1||Math.abs(v.x)>.99||Math.abs(v.y)>.99;
      el.style.left=(v.x+1)*50+'%';el.style.top=(1-v.y)*50+'%';
    }
  };
  function clear(){
    if(!group)return;
    scene.remove(group);group.traverse(o=>{o.geometry?.dispose();o.material?.dispose();});group=null;
    labels.forEach(l=>l.el.remove());labels=[];delete container.dataset.corridor;
    Object.assign(scene.fog,{near:saved.near,far:saved.far});controls.maxDistance=saved.max;
  }
  function show(r,key,layer){
    clear();
    if(!r){requestRender();return;}
    saved={near:scene.fog.near,far:scene.fog.far,max:controls.maxDistance};
    scene.fog.near=600;scene.fog.far=1400;controls.maxDistance=900;
    group=new THREE.Group();group.name='rail-and-noise';geometry(r,site,key,layer,group);scene.add(group);
    container.dataset.corridor=key;
    const metric=r.metrics[key],a=xyz(metric.profile[0]),b=xyz(metric.profile.at(-1));
    const mark=(at,text)=>{
      const el=document.createElement('span');el.className='rail-marker';el.textContent=text;
      container.append(el);labels.push({el,at});
    };
    mark(a.clone().add(new THREE.Vector3(0,8,0)),site.address.split(',')[0]);
    mark(b.clone().add(new THREE.Vector3(0,6,0)),railNames[key]);
    mark(a.clone().lerp(b,.5).add(new THREE.Vector3(0,4,0)),metric.garden.toFixed(1)+' m');
    const axis=a.clone().sub(b);axis.y=0;axis.normalize();
    const dir=new THREE.Vector3(-axis.z,.0,axis.x).applyAxisAngle(new THREE.Vector3(0,1,0),.24);
    const target=a.clone().lerp(b,.47);
    camera.fov=43;camera.near=.3;
    const distance=(metric.garden+64)/(.78*Math.min(1.6,Math.max(.55,camera.aspect)));
    camera.position.copy(target).addScaledVector(dir,.61*distance);camera.position.y+=.795*distance;
    controls.target.copy(target);camera.lookAt(target);camera.updateProjectionMatrix();controls.update();project();requestRender();
  }
  return {show,project,clear};
}
