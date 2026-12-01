/** Proposed garden objects, in the mapped local metre frame. No height model. */
import {getRenovationGardenRecipe} from './renovation-garden.js?v=1.44.0';
import {pavilionAlternativeEnabled} from './corner-pavilion.js?v=1.44.0';
import {summerGardenEnabled,summerPoolBounds,SUMMER_FIREPIT,summerGardenFurniture} from './summer-garden.js?v=1.44.0';
const rectRing=r=>[[r.x,r.y],[r.x+r.width,r.y],[r.x+r.width,r.y+r.length],[r.x,r.y+r.length],[r.x,r.y]];
const centre=r=>[r.x+r.width/2,r.y+r.length/2];
export function spaEnabled(settings={},data){
  return (pavilionAlternativeEnabled(settings,data)||['spa','spa-edge','spa-compact','spa-screened','spa-grove','spa-aligned','spa-corner','spa-pool-grove'].includes(settings.gardenProgram))&&(data.site.id||settings.siteId||'sternicza-11')==='sternicza-11';
}

export function poolBounds(settings={},data){
  const poolGrove=settings.gardenProgram==='spa-pool-grove',aligned=['spa-aligned','spa-corner'].includes(settings.gardenProgram),screened=settings.gardenProgram==='spa-screened',grove=settings.gardenProgram==='spa-grove';
  // The corner programme retains v1.13's 6 m pool and all other spa geometry.
  // Tree placement changes independently; neither observers nor buildings move.
  // The screenshot-reference programme moves the full pool beside the nearest
  // eastern trunk and immediately ahead of the two rear pines. The 1 m minimum
  // is a conceptual trunk-centre to finished-coping allowance, not a certified
  // root-ball, excavation or maintenance clearance. Historical pools stay fixed.
  const renovation=getRenovationGardenRecipe(settings,data);
  const pool=summerGardenEnabled(settings,data)?summerPoolBounds(settings):renovation?renovation.pool:pavilionAlternativeEnabled(settings,data)?{x:2,y:25,width:3.5,length:8}:spaEnabled(settings,data)?{x:poolGrove?14.52:['spa-edge','spa-compact','spa-screened','spa-grove','spa-aligned','spa-corner'].includes(settings.gardenProgram)?15.7:14.7,
    y:poolGrove?26.30:aligned||screened?19.5:24.5,width:3.5,length:poolGrove?8:aligned?6:screened||grove?7:8}:data.site.pool;
  if(!pool)return null;
  const copingRise=.075;
  const freeboard=Number.isFinite(settings.poolFreeboard)?Math.max(.02,Math.min(.25,settings.poolFreeboard)):.10;
  return {...pool,waterDepth:1.4,waterOffset:copingRise-freeboard,freeboard,copingRise,coping:.28};

}

/** A full proposal is explicit; older states retain their previous geometry. */
export function gardenProgram(settings={},data){
  const active=spaEnabled(settings,data),pool=poolBounds(settings,data);
  if(!active)return {active:false,id:'classic',pool,sauna:null,firepit:null,coldPlunge:null,furniture:null};
  const renovation=getRenovationGardenRecipe(settings,data);
  const pavilion=pavilionAlternativeEnabled(settings,data),poolGrove=settings.gardenProgram==='spa-pool-grove',corner=settings.gardenProgram==='spa-corner',aligned=poolGrove||corner||settings.gardenProgram==='spa-aligned',grove=settings.gardenProgram==='spa-grove',screened=settings.gardenProgram==='spa-screened',compact=Boolean(renovation)||pavilion||aligned||grove||screened||settings.gardenProgram==='spa-compact',edge=compact||settings.gardenProgram==='spa-edge';
  // These are geometric maintenance gaps to the mapped parcel, not certified
  // planning setbacks. The rear band east of the plunge remains available for
  // screening trees; pool coping retains a narrow east-side maintenance route.
  const sauna={id:'sauna',label:'Six-person corner sauna',x:edge?1.35:3.3,y:compact?34.65:edge?32.95:30.5,width:compact?3:4.2,length:compact?2.4:4.1,
    height:compact?2.3:2.65,floorOffset:.12,chamfer:compact?.9:1.8,seats:6};
  const {x,y,width:w,length:l,chamfer:c}=sauna;
  const glassTop=compact?2.05:2.25,wallTop=compact?2.2:2.55,sideGlass=compact?.9:1.3;
  sauna.anchor=centre(sauna);
  sauna.footprint=[[x,y],[x+w-c,y],[x+w,y+c],[x+w,y+l],[x,y+l],[x,y]];
  // The front and diagonal corner face the house and the garden centre. Glass
  // is visible in the drawing but receives no opaque sightline/shade credit.
  sauna.glazing=[
    {a:[x,y],b:[x+w-c,y],bottom:.45,top:glassTop},
    {a:[x+w-c,y],b:[x+w,y+c],bottom:.12,top:glassTop},
    {a:[x+w,y+c],b:[x+w,y+c+sideGlass],bottom:.45,top:glassTop},
  ];
  sauna.walls=[
    {a:[x,y],b:[x+w-c,y],bottom:0,top:.45},
    {a:[x,y],b:[x+w-c,y],bottom:glassTop,top:wallTop},
    {a:[x+w-c,y],b:[x+w,y+c],bottom:0,top:.12},
    {a:[x+w-c,y],b:[x+w,y+c],bottom:glassTop,top:wallTop},
    {a:[x+w,y+c],b:[x+w,y+c+sideGlass],bottom:0,top:.45},
    {a:[x+w,y+c],b:[x+w,y+c+sideGlass],bottom:glassTop,top:wallTop},
    {a:[x+w,y+c+sideGlass],b:[x+w,y+l],bottom:0,top:wallTop},
    {a:[x+w,y+l],b:[x,y+l],bottom:0,top:wallTop},
    {a:[x,y+l],b:[x,y],bottom:0,top:wallTop},
  ];
  sauna.benches=compact?[{x:x+.15,y:y+.35,width:.6,length:1.3,height:.85},
    {x:x+.15,y:y+1.65,width:2.7,length:.6,height:.85}]:[{x:x+.25,y:y+1.05,width:.65,length:2.8,height:.85},
    {x:x+.9,y:y+l-.9,width:2.85,length:.65,height:.85}];
  sauna.lowerBenches=compact?[{x:x+.75,y:y+.35,width:.35,length:1.3,height:.43},
    {x:x+1.1,y:y+1.3,width:1.75,length:.35,height:.43}]:[{x:x+.9,y:y+1.05,width:.45,length:2.35,height:.43},
    {x:x+1.35,y:y+l-1.35,width:2.4,length:.45,height:.43}];
  sauna.door=compact?{a:[x+w-c+.15,y+.15],b:[x+w-c+.75,y+.75],bottom:.12,top:2.05}:
    {a:[x+w-c+.8,y+.8],b:[x+w-c+1.45,y+1.45],bottom:.12,top:2.15};
  if(compact){
    // Six separate seated places, without counting the L corner twice. This
    // is a spatial concept, not the supplier's proprietary bench construction.
    sauna.seatCentres=[[.45,.65],[.45,1.3],[.45,1.95],[1.1,1.95],[1.75,1.95],[2.4,1.95]].map(([sx,sy])=>[x+sx,y+sy]);
    sauna.capacityBasis='Six seated places; no separate changing room. 3.0 × 2.4 m supplier-size reference, custom corner glazing.';
  }
  if(edge){
    // The corner pad sits above the falling approach grade. Two diagonal
    // treads share the door alignment; their heights are derived in spaLevels.
    const q=[(sauna.door.a[0]+sauna.door.b[0])/2,(sauna.door.a[1]+sauna.door.b[1])/2],s=Math.SQRT1_2;
    const point=(along,outward)=>[q[0]+s*(along+outward),q[1]+s*(along-outward)];
    sauna.entrySteps=Array.from({length:2},(_,i)=>{
      const near=(1-i)*.3,far=(2-i)*.3;
      return {footprint:[point(-.55,far),point(.55,far),point(.55,near),point(-.55,near),point(-.55,far)]};
    });
  }
  sauna.heater=compact?{x:x+1.4,y:y+.3,width:.55,length:.55,height:.85}:{x:x+1.1,y:y+.65,width:.65,length:.65,height:.85};
  sauna.viewpoint={x:x+(compact?1.75:2.2),y:y+(compact?1.95:3.45),eyeHeight:1.6,lookAt:[10.2,24.3]};

  const summer=summerGardenEnabled(settings,data);
  const firepit={id:'firepit',label:'Sunken fire lounge',x:summer?SUMMER_FIREPIT[0]:renovation?renovation.firepit[0]:pavilion?6.8:8.4,y:summer?SUMMER_FIREPIT[1]:renovation?renovation.firepit[1]:pavilion?29.4:26.8,width:4.4,length:4.4,
    depth:.6,floorDepth:.6,wallThickness:.18,seatHeight:.43,copingOverhang:.08};
  firepit.anchor=centre(firepit);firepit.footprint=rectRing(firepit);
  // Union envelope of the excavated room and the rendered U-shaped coping.
  // The side strips project 0.08m; the rear strip projects 0.12m.
  const fx=firepit.x,fy=firepit.y,fw=firepit.width,fl=firepit.length;
  firepit.outerBounds={x:fx-.08,y:fy-.08,width:fw+.16,length:fl+.20};
  firepit.outerFootprint=[[fx-.08,fy-.08],[fx+.12,fy-.08],[fx+.12,fy],
    [fx+fw-.12,fy],[fx+fw-.12,fy-.08],[fx+fw+.08,fy-.08],
    [fx+fw+.08,fy+fl+.12],[fx-.08,fy+fl+.12],[fx-.08,fy-.08]];
  firepit.steps=Array.from({length:4},(_,i)=>({x:firepit.x+1.6,y:firepit.y+i*.3,width:1.2,length:.3,depth:(i+1)*.15}));
  firepit.seats=[{x:firepit.x+.18,y:firepit.y+1.25,width:.67,length:2.97},
    {x:firepit.x+3.55,y:firepit.y+1.25,width:.67,length:2.97},
    {x:firepit.x+.85,y:firepit.y+3.55,width:2.7,length:.67}];
  firepit.table={x:firepit.x+1.6,y:firepit.y+2.05,width:1.2,length:.7,height:.38};
  firepit.viewpoint={x:firepit.x+2.2,y:firepit.y+3.88,eyeHeight:1.1,lookAt:[10.5,21]};

  const coldPlunge={id:'coldPlunge',label:'Cold plunge',x:edge?6.6:8.3,y:edge?35.55:33.2,width:2.2,length:1.3,
    sunken:summer,height:summer?0:.75,waterOffset:summer?-.08:.68,waterDepth:1.1,rim:.12,pad:.18};
  coldPlunge.anchor=centre(coldPlunge);coldPlunge.footprint=rectRing(coldPlunge);
  coldPlunge.waterBounds={x:coldPlunge.x+coldPlunge.rim,y:coldPlunge.y+coldPlunge.rim,
    width:coldPlunge.width-2*coldPlunge.rim,length:coldPlunge.length-2*coldPlunge.rim};
  coldPlunge.surroundBounds={x:coldPlunge.x-coldPlunge.pad,y:coldPlunge.y-coldPlunge.pad,
    width:coldPlunge.width+2*coldPlunge.pad,length:coldPlunge.length+2*coldPlunge.pad};
  coldPlunge.steps=summer?[]:edge?Array.from({length:5},(_,i)=>({x:coldPlunge.x,y:coldPlunge.y-(5-i)*.3,width:1,length:.3})):
    [{x:8.3,y:32.6,width:1,length:.3,height:.25},
      {x:8.3,y:32.9,width:1,length:.3,height:.5}];
  // Retain this footprint and its path connection when replacing the rarely
  // used chilled basin. Existing states keep the literal plunge proposal.
  coldPlunge.kind=settings.coldPlungeUse==='shower'?'shower':'plunge';
  if(coldPlunge.kind==='shower')Object.assign(coldPlunge,{label:'Outdoor rinse station',sunken:false,height:2.18,
    waterDepth:0,waterOffset:0,steps:[],waterBounds:null,
    shower:{x:coldPlunge.x+coldPlunge.width-.32,y:coldPlunge.y+coldPlunge.length-.24,height:2.18},
    maintenance:'On-demand rinse water; no continuously chilled or filtered basin. Drain and winterise the supply before frost.'});
  const furniture=summer?summerGardenFurniture(settings):{loungers:renovation?renovation.loungers.map(p=>[...p]):pavilion?[[9.7,35],[10.8,35]]:[[12.3,22.7],[13.4,22.7]],
    dining:renovation?{...renovation.dining}:{x:pavilion?6.5:3.6,y:pavilion?24.2:24.4,width:3.8,length:3.4},
    path:renovation?renovation.path.map(p=>[...p]):pavilion?[]:edge?[[6.7,29.5],[6.4,31.2],[5.8,32.8]]:
      [[7.1,29.5],[8.1,31.5],[11.3,32.6],[11.5,34.3]]};
  return {active:true,renovation, id:pavilion?'spa-pavilion':poolGrove?'spa-pool-grove':corner?'spa-corner':aligned?'spa-aligned':grove?'spa-grove':screened?'spa-screened':compact?'spa-compact':edge?'spa-edge':'spa',pool,sauna,firepit,coldPlunge,furniture};
}
