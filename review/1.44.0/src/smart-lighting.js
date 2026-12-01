import {nightLightingState} from './night-lighting.js?v=1.44.0';

/** Visual lighting proposal. These settings never connect to a real device,
 * microphone, television or Govee account. Intensities are renderer parameters,
 * not a photometric calculation or a supplier installation specification. */
export const SMART_LIGHT_DEFAULTS=Object.freeze({smartLightsEnabled:true,smartLightScene:'warm',smartInteriorIntensity:70,smartExteriorIntensity:60});
export const SMART_LIGHT_SCENES=Object.freeze([
  {id:'warm',name:'Warm everyday',description:'Comfortable warm white, useful kitchen light and a softly outlined garden.',colors:['#ffd8a5','#ffe6c8','#f8bf82'],interior:1,exterior:1},
  {id:'cinema',name:'Cinema',description:'Dim indirect light and a restrained neutral TV surround; kitchen task light remains available.',colors:['#b8cdf2','#e1e7f2','#e4bc83'],interior:.24,exterior:.32},
  {id:'party',name:'Jacuzzi party',description:'Coordinated magenta, cyan and gold accents with a slow colour drift when motion is enabled.',colors:['#f28bbc','#76e5ec','#ffd48a'],interior:.72,exterior:.92},
  {id:'aurora',name:'Aurora',description:'Quiet teal, blue and violet gradients across the interior coves and garden edges.',colors:['#82e0cf','#a6bafa','#c4a0ed'],interior:.58,exterior:.76},
  {id:'festive',name:'Festive',description:'Warm gold with ruby and emerald accents, including on the winter snow.',colors:['#ffe0a2','#ee8194','#7ed7b0'],interior:.8,exterior:.88},
].map(item=>Object.freeze({...item,colors:Object.freeze(item.colors)})));
export const SMART_LIGHT_SOURCES=Object.freeze([
  {role:'Exterior eaves',product:'Govee Permanent Outdoor Lights Pro',model:'H706A',url:'https://eu.govee.com/products/govee-permanent-outdoor-lights-pro',basis:'RGBICWW segmented colours, tunable white and Matter; eaves-mounted wash inspiration.'},
  {role:'Interior coves and cabinets',product:'Govee COB Strip Light 2 Pro',model:'H1AA5',url:'https://eu.govee.com/products/govee-cob-strip-light-2-pro',basis:'Continuous RGBWWIC strip, tunable white and coordinated DreamView scenes.'},
  {role:'Television bias',product:'Govee TV Backlight 3 Pro · 75–85 inch',model:'H66A1',url:'https://eu.govee.com/pl-pl/products/govee-tv-backlight-3-pro?variant=51761592205496',basis:'Camera-based RGBWWIC TV backlighting and DreamView coordination; this preview does not sample the TV image.'},
  {role:'Interior floor accents',product:'Govee Floor Lamp 3',model:'H16B0',url:'https://eu.govee.com/products/govee-floor-lamp-3',basis:'Colour and tunable-white floor lighting with Matter; slim freestanding accent inspiration.'},
  {role:'Terrace perimeter',product:'Govee RGBIC Outdoor Neon Rope Light',model:'H61A8',url:'https://eu.govee.com/products/govee-rgbic-outdoor-neon-rope-light',basis:'Segmented exterior rope inspiration. The rope and controller are IP67; the adapter is indoor-use only. Never used as an underwater pool light.'},
]);

const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const percent=(value,fallback)=>clamp((typeof value==='number'&&Number.isFinite(value)?value:fallback)/100);
export function smartLightScene(id){return SMART_LIGHT_SCENES.find(scene=>scene.id===id)||SMART_LIGHT_SCENES[0];}

export function smartLightingState(solar,settings={},seconds=0,animate=false){
  const scene=smartLightScene(settings.smartLightScene),enabled=settings.smartLightsEnabled===true;
  const activation=nightLightingState(solar,settings).activation;
  const interiorStrength=enabled?activation*percent(settings.smartInteriorIntensity,70)*scene.interior:0;
  const exteriorStrength=enabled?activation*percent(settings.smartExteriorIntensity,60)*scene.exterior:0;
  // No blinking, audio sampling or fast pulse. One cycle takes ninety seconds;
  // colour evaluation is quantised to five updates/second by the renderer.
  const dynamic=animate&&settings.sceneMotion!==false&&['party','aurora','festive'].includes(scene.id);
  const phase=dynamic&&Number.isFinite(seconds)?((Math.max(0,seconds)/90)%1):0;
  return {enabled,scene:scene.id,activation,interiorLevel:percent(settings.smartInteriorIntensity,70),interiorStrength,exteriorStrength,taskStrength:enabled?activation*percent(settings.smartInteriorIntensity,70)*.75:0,colors:scene.colors.slice(),phase,dynamic};
}

const inside=(p,ring)=>{let hit=false;for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])hit=!hit;}return hit;};
const bounds=ring=>{const x=ring.map(p=>p[0]),z=ring.map(p=>p[1]);return{x0:Math.min(...x),x1:Math.max(...x),z0:Math.min(...z),z1:Math.max(...z)};};
function roomAnchor(room){
  const b=bounds(room.polygon),centre=[(b.x0+b.x1)/2,(b.z0+b.z1)/2];
  if(inside(centre,room.polygon))return centre;
  for(let ix=1;ix<8;ix++)for(let iz=1;iz<8;iz++){const p=[b.x0+(b.x1-b.x0)*ix/8,b.z0+(b.z1-b.z0)*iz/8];if(inside(p,room.polygon))return p;}
  return room.polygon[0].slice();
}
function clearCoveParts(a,b,fixtures,height){
  let intervals=[[0,1]];
  for(const f of fixtures){
    if(!f.ceilingMounted&&(f.baseHeight||0)+(f.height||0)<height-.16)continue;
    // Conservative plan reservation around tilted ceiling speakers, cupboard
    // tops and their brackets; the light cannot pass through their housing.
    const pad=f.ceilingMounted?.10:.045,halfX=(f.width||.2)/2+pad,halfZ=(f.depth||.2)/2+pad;
    let lo=0,hi=1,hit=true;
    for(const [axis,min,max]of [[0,f.x-halfX,f.x+halfX],[1,f.z-halfZ,f.z+halfZ]]){
      const direction=b[axis]-a[axis];if(Math.abs(direction)<1e-10){if(a[axis]<min||a[axis]>max){hit=false;break;}}
      else{const u=(min-a[axis])/direction,v=(max-a[axis])/direction;lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));if(hi<=lo){hit=false;break;}}
    }
    if(!hit)continue;
    intervals=intervals.flatMap(([l,h])=>hi<=l||lo>=h?[[l,h]]:[[l,Math.max(l,lo)],[Math.min(h,hi),h]].filter(([x,y])=>y-x>1e-6));
  }
  return intervals.map(([lo,hi])=>[a.map((v,i)=>v+(b[i]-v)*lo),a.map((v,i)=>v+(b[i]-v)*hi)]);
}

/** All emitters use floor-plan local x / height / z. Cove runs follow actual
 * room boundaries; no light is drawn across a doorway at walking height. */
export function smartInteriorLayout(plan,{focusRoomId=null}={}){
  const segments=[],bodies=[],elevation=Number(plan.elevation)||0,height=Number(plan.clearHeight)||2.7;
  if(plan.floor==='attic')return {segments,bodies,taskSpecs:[]}; // Sloped roof needs a measured fitting detail.
  const rooms=(plan.rooms||[]).filter(r=>r.polygon?.length>=3&&!['garage','sauna','wardrobe','cellar'].includes(r.kind));
  const add=(id,role,a,b,width=.024,slot=0)=>{if(Math.hypot(...a.map((v,i)=>v-b[i]))>.04)segments.push({id,role,a,b,width,slot});};
  for(const [ri,room] of rooms.entries()){
    const ring=room.polygon,area=ring.reduce((sum,p,i)=>{const q=ring[(i+1)%ring.length];return sum+p[0]*q[1]-q[0]*p[1];},0),sign=Math.sign(area)||1;
    for(let i=0;i<ring.length;i++){
      const a=ring[i],b=ring[(i+1)%ring.length],dx=b[0]-a[0],dz=b[1]-a[1],length=Math.hypot(dx,dz);if(length<.7)continue;
      const ux=dx/length,uz=dz/length,nx=-uz*sign,nz=ux*sign;
      const p=[a[0]+ux*.18+nx*.16,a[1]+uz*.18+nz*.16],q=[b[0]-ux*.18+nx*.16,b[1]-uz*.18+nz*.16];
      if(!inside(p,ring)||!inside(q,ring)||!inside([(p[0]+q[0])/2,(p[1]+q[1])/2],ring))continue;
      for(const [part,[a,b]]of clearCoveParts(p,q,plan.fixtures||[],height).entries())add(`${room.id}-cove-${i}-${part}`,'cove',[a[0],elevation+height-.09,a[1]],[b[0],elevation+height-.09,b[1]],.026,(ri+i)%3);
    }
  }
  for(const f of plan.fixtures||[]){
    if(f.kind==='wallCabinet'&&f.front&&/kitchen|technical/.test(f.roomId||'')){
      const sideways=Math.abs(f.front[0])>.5,w=sideways?f.depth:f.width,z=elevation+(f.baseHeight??f.baseY??1.48)-.014;
      const axis=sideways?[0,1]:[1,0],frontOffset=(sideways?f.width:f.depth)/2+.008;
      const x=f.x+f.front[0]*frontOffset,d=f.z+f.front[1]*frontOffset;
      add(f.id+'-task-strip','cabinet',[x-axis[0]*w*.45,z,d-axis[1]*w*.45],[x+axis[0]*w*.45,z,d+axis[1]*w*.45],.018,0);
    }
    if(['tv','wallTv','cinemaScreen','screen','cinemaDisplay'].includes(f.kind)){
      const acrossX=(f.width||0)>(f.depth||0),w=(f.screenWidth||Math.max(f.width||0,f.depth||0))*1.035,centre=elevation+(f.mountHeight??f.screenCenterHeight??f.centerHeight??1.38),h=(f.screenHeight||w*.56)*1.045;
      const normal=f.screenFront||(acrossX?[0,1]:[1,0]),tangent=[normal[1],-normal[0]],x=f.x-normal[0]*.026,z=f.z-normal[1]*.026;
      const a=[x-tangent[0]*w/2,centre-h/2,z-tangent[1]*w/2],b=[x+tangent[0]*w/2,centre-h/2,z+tangent[1]*w/2];
      add(f.id+'-bias-bottom','tv-bias',a,b,.018,1);add(f.id+'-bias-top','tv-bias',[a[0],a[1]+h,a[2]],[b[0],b[1]+h,b[2]],.018,1);
      add(f.id+'-bias-left','tv-bias',a,[a[0],a[1]+h,a[2]],.018,1);add(f.id+'-bias-right','tv-bias',b,[b[0],b[1]+h,b[2]],.018,1);
    }
  }
  const main=rooms.find(r=>r.kind==='living')||rooms.find(r=>r.id==='master');
  if(main){
    const b=bounds(main.polygon),candidates=[[b.x1-.38,b.z1-.4],[b.x0+.38,b.z1-.4],[b.x0+.38,b.z0+.4]];
    const p=candidates.find(p=>inside(p,main.polygon)&&!(plan.fixtures||[]).some(f=>Math.abs(p[0]-f.x)<(f.width||.3)/2+.18&&Math.abs(p[1]-f.z)<(f.depth||.3)/2+.18));
    if(p){add(main.id+'-floor-rgbic','floor-accent',[p[0],elevation+.12,p[1]],[p[0],elevation+1.52,p[1]],.026,2);bodies.push({id:main.id+'-floor-base',centre:[p[0],elevation+.03,p[1]],size:[.27,.06,.27]});}
  }
  const priority=plan.floor==='ground'?['lounge','rear-right','dining','rear-left','front-kitchen']:plan.floor==='first'?['master','office','guest-2']:['basement-gym','basement-technical'];
  const ordered=[...rooms].sort((a,b)=>(priority.indexOf(a.id)<0?99:priority.indexOf(a.id))-(priority.indexOf(b.id)<0?99:priority.indexOf(b.id)));
  // Dedicated floor viewer: at most three. Shared exterior selects two ground
  // and one first-floor source, retaining its original three + two budget.
  const selected=plan.floor==='ground'?[ordered.find(r=>r.kind==='living'),ordered.find(r=>r.kind==='kitchen'),ordered.find(r=>r.kind==='dining')].filter(Boolean):ordered.slice(0,plan.floor==='basement'?2:3);
  let unique=[...new Map(selected.map(r=>[r.id,r])).values()];
  for(const room of ordered)if(unique.length<3&&!unique.some(r=>r.id===room.id))unique.push(room);
  const focus=rooms.find(r=>r.id===focusRoomId);
  if(focus){const anchor=roomAnchor(focus);unique=[focus,...rooms.filter(r=>r!==focus).sort((a,b)=>{const pa=roomAnchor(a),pb=roomAnchor(b);return Math.hypot(pa[0]-anchor[0],pa[1]-anchor[1])-Math.hypot(pb[0]-anchor[0],pb[1]-anchor[1]);})].slice(0,plan.floor==='basement'?2:3);}
  const taskSpecs=unique.slice(0,3).map(room=>{const [x,z]=roomAnchor(room);return{id:'smart-'+room.id,roomId:room.id,x,z,height:height-.23,elevation,intensity:room.kind==='kitchen'?30:24,distance:room.kind==='kitchen'?6.4:7.8,smart:true,task:room.kind==='kitchen'||room.kind==='utility',minStrength:plan.floor==='basement'?.28:0};});
  return {segments,bodies,taskSpecs};
}
