import * as THREE from '../vendor/three.module.js';
const palettes=new WeakMap();
function products(m){if(!palettes.has(m)){const palette={
  white:new THREE.MeshStandardMaterial({color:'#f4f3ef',roughness:.36,metalness:.03}),
  grille:new THREE.MeshStandardMaterial({color:'#aaa8a1',roughness:.95}),
  black:new THREE.MeshStandardMaterial({color:'#101215',roughness:.43,metalness:.12}),
  cone:new THREE.MeshStandardMaterial({color:'#75473b',roughness:.90}),
  green:new THREE.MeshStandardMaterial({color:'#69b536',emissive:'#315818',emissiveIntensity:.3,roughness:.5}),
};for(const [id,material]of Object.entries(palette))m['ownerProduct_'+id]=material;
palettes.set(m,palette);}return palettes.get(m);}

export function furnishEightPlaceSofa(g,f,{box,rounded,group},m){
  const span=f.seatSpan,run=f.seatRun;g.userData.socialSeating={places:8,forward:4,returns:4};
  const seat=(x,z,yaw,w,index)=>{const s=group(g,x,0,z,yaw);
    rounded(s,m.frame,0,.13,0,w,.17,.82,.025);
    const pad=rounded(s,m.fabric,0,.38,.025,w-.018,.19,.70,.065);pad.name='owner-sofa-seat-'+index;pad.userData.seat=index;
    rounded(s,m.fabric,0,.64,-.34,w-.018,.47,.16,.055);
    box(s,m.wood,0,.06,0,w-.11,.07,.67);
  };
  const rear=(span-.12)/4;
  for(let i=0;i<4;i++)seat(-span/2+.06+(i+.5)*rear,-run/2+.43,0,rear,i+1);
  const returnRun=run-.85,seatW=returnRun/2;
  for(const [sign,start]of [[-1,5],[1,7]])for(let i=0;i<2;i++)seat(sign*(span/2-.425),-run/2+.85+(i+.5)*seatW,-sign*Math.PI/2,seatW,start+i);
  for(const sign of [-1,1])rounded(g,m.accent,sign*(span/2-.50),.56,-run/2+.58,.32,.32,.15,.06);
}

/** Record the actual generated meshes before floor-level material batching.
 * The report survives batching without keeping extra render objects alive. */
export function ownerLivingMeshDiagnostics(...roots){
  const result={sofaSeats:0,diningSeats:0,channels:[],electronics:[]};
  for(const root of roots){root.updateWorldMatrix(true,true);root.traverse(node=>{
    if(node.userData.seat&&node.name.startsWith('owner-sofa-seat-'))result.sofaSeats++;
    if(node.userData.ownerDining)result.diningSeats+=node.userData.ownerDining.renderedSeats;
    if(['cinema-av-receiver','xbox-series-x','nvidia-shield-tv-pro'].includes(node.name))result.electronics.push({id:node.name,color:'#'+node.material.color.getHexString(),model:node.userData.model||node.userData.product});
    if(node.userData.cinema?.channel){
      let meshes=0,cabinet=null;node.traverse(child=>{if(child.isMesh)meshes++;if(child.name.endsWith('-cabinet')||child.name.endsWith('-svs-elevation'))cabinet=child;});
      const bounds=new THREE.Box3().setFromObject(node);
      result.channels.push({...node.userData.cinema,meshes,color:cabinet?'#'+cabinet.material.color.getHexString():null,bounds:{min:bounds.min.toArray(),max:bounds.max.toArray()}});
    }
  });}
  return result;
}

/** Fixed white speaker finishes and black source devices never follow the
 * decorative renovation palette. Shared material instances keep draw cost low. */
export function furnishOwnerCinemaFixture(parent,f,tools,m){
  if(!f.productKey&&!f.ownerEquipment)return false;
  const {box,rounded,cyl,rod,group}=tools,p=products(m),front=f.front||f.mountNormal||[0,1],yaw=Math.atan2(front[0],front[1]);
  parent.userData.cinema={channel:f.channel||null,product:f.product?.name||f.receiver?.name,mounting:f.mounting||null,aimAt:f.aimAt||null};
  const g=group(parent,0,0,0,yaw);
  if(f.kind==='cinemaJoineryPanel'){box(g,m.cabinet||m.wood,0,f.height/2,0,f.width,f.height,f.depth);return true;}
  if(f.kind==='cinemaConsole'){
    const span=Math.abs(front[0])>.5?f.depth:f.width,depth=Math.abs(front[0])>.5?f.width:f.depth,h=f.height||.54,bay=.66,side=(span-bay)/2;
    box(g,m.dark,0,.08,0,span-.14,.08,depth-.10);box(g,m.wood,0,.12,0,span,.028,depth);rounded(g,m.stone,0,h-.018,0,span,.036,depth,.009);
    rounded(g,m.cabinet||m.wood,bay/2+side/2,(h+.12)/2,0,side-.007,h-.16,depth-.014,.010);
    for(const x of [-span/2+.012,-bay/2-.012])box(g,m.wood,x,(h+.12)/2,0,.024,h-.14,depth-.014);
    const r=f.receiver,ry=.135+r.height/2,rz=.025;
    const av=rounded(g,p.black,0,ry,rz,r.width,r.height,r.depth,.008);av.name='cinema-av-receiver';av.userData={role:'ventilated-av-receiver',model:r.name,requiredAmplifiedChannels:11,referenceAmplifiedChannels:11};
    box(g,m.blackGlass,0,ry+.012,rz+r.depth/2+.002,r.width*.43,.051,.003);
    for(const sign of [-1,1]){const knob=cyl(g,p.black,sign*r.width*.37,ry,rz+r.depth/2+.007,.023,.023,.012,16);knob.rotation.x=Math.PI/2;}
    for(let i=0;i<5;i++)box(g,m.dark,0,ry+r.height/2+.001,rz-.12+i*.045,r.width*.70,.002,.009);
    const xbox=f.sources[0],xx=-(bay/2+side/2),xy=.135+xbox.width/2,xb=rounded(g,p.black,xx,xy,.045,xbox.height,xbox.width,xbox.depth,.006);xb.name='xbox-series-x';xb.userData.product=xbox.name;
    box(g,p.green,xx-xbox.height/2-.001,xy,.045,.002,.12,.12);box(g,m.dark,xx+.04,xy,xbox.depth/2+.046,.12,.005,.003);
    const sh=f.sources[1],shield=rounded(g,p.black,.66,h+sh.height/2,.12,sh.width,sh.height,sh.depth,.003);shield.name='nvidia-shield-tv-pro';shield.userData.product=sh.name;
    box(g,p.green,.66,h+sh.height+.001,.12,.10,.002,.003);
    return true;
  }
  const d=f.product,w=d.width,h=d.height,dep=d.depth;
  const driver=(host,x,y,z,r,mat)=>{const ring=cyl(host,mat,x,y,z,r,r,.006,24);ring.rotation.x=Math.PI/2;return ring;};
  if(f.productKey==='height'){
    const distance=Math.hypot(f.aimAt[0]-f.x,f.aimAt[2]-f.z),tilt=Math.atan2(f.mountHeight-f.aimAt[1],distance),body=group(g,0,f.mountHeight,0);
    body.rotation.x=tilt;
    const cabinet=rounded(body,p.white,0,0,0,w,h,dep-.032,.008);cabinet.name=f.id+'-svs-elevation';
    rounded(body,p.grille,0,-.013,(dep-.032)/2+.002,w-.014,h-.024,.005,.005);
    driver(body,0,-.037,(dep-.032)/2+.007,.043,p.black);driver(body,0,.071,(dep-.032)/2+.007,.013,p.black);
    box(g,p.white,0,f.mountHeight+.175,0,.07,.025,.10);rod(g,p.white,[0,f.mountHeight+.11,-.03],[0,f.mountHeight+.18,0],.014);
    cabinet.userData.role='ceiling-bracket-height-speaker';cabinet.userData.model=d.name;return true;
  }
  if(f.mounting==='backed-stand'){
    rounded(g,p.white,0,.022,0,.34,.044,.32,.030);box(g,p.white,0,.43,-.048,.038,.82,.045);
    rounded(g,p.white,0,f.mountHeight,-dep/2-.023,.30,.49,.024,.022);
    box(g,p.black,0,.47,-.074,.008,.76,.006); // concealed rear cable channel
  }
  const y=f.productKey==='sub'?h/2:f.mountHeight;
  const cabinet=rounded(g,p.white,0,y,0,w,h,dep,.009);cabinet.name=f.id+'-cabinet';cabinet.userData.product=d.name;
  if(f.productKey==='front'){
    box(g,p.black,0,.017,0,w,.034,dep);for(const yy of [.40,.65]){driver(g,0,yy,dep/2+.003,.078,p.black);driver(g,0,yy,dep/2+.007,.068,p.cone);}
    driver(g,0,.86,dep/2+.004,.028,p.black);
  }else if(f.productKey==='sub'){
    driver(g,0,.205,dep/2+.004,.140,p.black);driver(g,0,.205,dep/2+.008,.122,m.steel);
    for(const side of [-1,1])box(g,p.black,side*w*.35,.015,0,.035,.03,dep*.75);
  }else if(f.productKey==='center'){
    for(const side of [-1,1]){driver(g,side*.139,y,dep/2+.004,.059,p.black);driver(g,side*.139,y,dep/2+.008,.050,p.cone);}driver(g,0,y+.016,dep/2+.004,.024,p.black);
  }else{
    driver(g,0,y-.065,dep/2+.004,.064,p.black);driver(g,0,y-.065,dep/2+.008,.055,p.cone);driver(g,0,y+.102,dep/2+.004,.024,p.black);
  }
  return true;
}
