import {gardenGroundAt,pointInPolygon,terraceGroundReference,terraceCover,spaLevels} from './geometry.js?v=1.44.0';
import {gardenProgram,poolBounds} from './garden-program.js?v=1.44.0';
import {terraceStairs,gardenFurniture} from './layout.js?v=1.44.0';
import {overlapArea} from './footprint-fit.js?v=1.44.0';
import {sterniczaRoofEnvelope} from './house-roof.js?v=1.44.0';

export const SEASONAL_DEFAULTS=Object.freeze({seasonalEffects:true,winterSnow:true});
export const SEASONAL_BUDGET=Object.freeze({maximumGroundCells:4096,maximumAccents:144,maximumSnowflakes:128,updateHz:10});
const clamp=v=>Math.max(0,Math.min(1,v));
const smooth=v=>{v=clamp(v);return v*v*(3-2*v);};
const number=(v,f)=>typeof v==='number'&&Number.isFinite(v)?v:f;
const rect=(x,y,w,l)=>[[x,y],[x+w,y],[x+w,y+l],[x,y+l]];
const rectOf=(r,pad=0)=>rect(r.x-pad,r.y-pad,r.width+2*pad,(r.length??r.depth)+2*pad);
export const seasonalHash=(x,y=0)=>{const n=Math.sin(x*127.1+y*311.7+73.91)*43758.5453;return n-Math.floor(n);};

/** A deterministic northern-European design preview, not a local weather
 * forecast. The selected solar date drives the visuals, including leap years.
 * Explicit foliage-analysis overrides remain owned by existing-vegetation.js. */
export function seasonalState(settings={}){
  const raw=typeof settings.sunDate==='string'?settings.sunDate.slice(0,10):'2026-06-21';
  const match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(raw),date=match?new Date(raw+'T12:00:00Z'):new Date(NaN);
  const valid=Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===raw;
  const month=valid?date.getUTCMonth()+1:6,day=valid?date.getUTCDate():21;
  const dayOfYear=(Date.UTC(2025,month-1,day)-Date.UTC(2025,0,1))/86400000;
  const enabled=settings.seasonalEffects===true;
  const snowCurve=[[0,1],[31,1],[59,.25],[74,0],[319,0],[344,.4],[355,1],[365,1]];
  let snow=0;for(let i=1;i<snowCurve.length;i++){const a=snowCurve[i-1],b=snowCurve[i];if(dayOfYear>=a[0]&&dayOfYear<=b[0]){snow=a[1]+(b[1]-a[1])*smooth((dayOfYear-a[0])/(b[0]-a[0]));break;}}
  const spring=smooth((dayOfYear-59)/28)*(1-smooth((dayOfYear-137)/25));
  const autumn=smooth((dayOfYear-245)/25)*(1-smooth((dayOfYear-308)/24));
  const summer=smooth((dayOfYear-137)/25)*(1-smooth((dayOfYear-245)/25));
  const season=month<=2||month===12?'winter':month<=5?'spring':month<=8?'summer':'autumn';
  return {enabled,date:valid?raw:'2026-06-21',season,dayOfYear,
    snow:enabled&&settings.winterSnow!==false?snow:0,spring:enabled?spring:0,summer:enabled?summer:0,autumn:enabled?autumn:0,
    foliageTint:enabled&&autumn>.04?'#bc8b43':enabled&&spring>.04?'#89a65c':null,
    foliageMix:enabled?autumn*.72+spring*.2:0,
    description:'Date-based seasonal illustration; snow cover and falling flakes are a design scenario, not recorded or forecast weather.'};
}

/** Conservative clearance polygons keep seasonal decoration out of the house,
 * pools, plunge/shower, sunken fire lounge, sauna and terrace access. */
export function seasonalExclusions(settings,data){
  const t=data.site.terrace,depth=number(settings.terraceDepth,t.depth),width=number(settings.terraceWidth,t.width),x=t.x+(t.width-width)/2;
  const exclusions=[data.site.house.footprint,rect(x-.12,t.y??data.site.rearMidpoint[1],width+.24,depth+.2)];
  const reference=terraceGroundReference(settings,data),stairs=terraceStairs({...t,x,y:t.y??data.site.rearMidpoint[1]},depth,reference.drop,settings,data);
  if(stairs.length>0)exclusions.push(rectOf(stairs,.18));
  const program=gardenProgram(settings,data),pool=poolBounds(settings,data);
  if(pool)exclusions.push(rectOf(pool,(pool.coping??.28)+.15));
  if(settings.removeGarage===false&&data.site.garage?.footprint)exclusions.push(data.site.garage.footprint);
  for(const item of [program.sauna,program.firepit,program.coldPlunge])if(item){
    exclusions.push(item.outerFootprint||item.footprint||rectOf(item,.2));
    if(item.surroundBounds)exclusions.push(rectOf(item.surroundBounds,.08));
    for(const step of item.entrySteps||item.steps||[])if(step.footprint)exclusions.push(step.footprint);else if(step.width&&step.length)exclusions.push(rectOf(step,.08));
  }
  const furniture=gardenFurniture(data,settings);
  for(const segment of furniture.pathNetwork?.segments||[])exclusions.push(segment.footprint);
  if(!furniture.pathNetwork?.segments?.length)for(const p of furniture.path||[])exclusions.push(rect(p[0]-.08,p[1]-.08,1.31,1.06));
  return exclusions.filter(p=>p?.length>=3);
}

export function seasonalSurfaceLayout(settings,data){
  const state=seasonalState(settings),empty={state,cells:[],snowRoofFaces:[],accents:[],snowflakeColumns:[],exclusions:[]};
  if(!state.enabled||!data?.site?.boundary?.length)return empty;
  const boundary=data.site.boundary,xs=boundary.map(p=>p[0]),ys=boundary.map(p=>p[1]);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.max(Math.min(...ys),data.site.rearMidpoint[1]),y1=Math.max(...ys);
  const step=Math.max(.68,Math.sqrt(Math.max(0,(x1-x0)*(y1-y0))/SEASONAL_BUDGET.maximumGroundCells));
  const nx=Math.min(64,Math.ceil((x1-x0)/step)),ny=Math.min(64,Math.ceil((y1-y0)/step)),dx=(x1-x0)/nx,dy=(y1-y0)/ny;
  const exclusions=seasonalExclusions(settings,data),eligible=[],cells=[];
  for(let ix=0;ix<nx;ix++)for(let iy=0;iy<ny;iy++){
    const ring=rect(x0+ix*dx,y0+iy*dy,dx,dy);
    if(!ring.every(p=>pointInPolygon(p,boundary))||exclusions.some(p=>overlapArea(ring,p)>1e-8))continue;
    const centre=[x0+(ix+.5)*dx,y0+(iy+.5)*dy],hash=seasonalHash(ix,iy);
    const base=ring.map(p=>[p[0],p[1],gardenGroundAt(...p,settings,data)]);
    eligible.push({centre,base,hash});
    if(state.snow>.02&&hash<state.snow)cells.push({ring:base.map(p=>[p[0],p[1],p[2]+.018+state.snow*.035]),centre,hash});
  }
  const snowRoofFaces=[];
  if(state.snow>.08){
    const supported=(data.site.id||settings.siteId||'sternicza-11')==='sternicza-11'||data.site.house.architecturalModel;
    const roof=supported?sterniczaRoofEnvelope(data.site.house):null;
    for(const face of roof?.surfaceFaces||[])snowRoofFaces.push(face.map(p=>[p[0],p[1],p[2]+.035]));
    const cover=terraceCover(settings,data);
    // An occupied balcony remains clear; the canopy roof receives a dusting.
    if(cover.enabled&&cover.type==='canopy'){
      const b=cover.bounds,z=cover.boxes.find(b=>b.part==='roof')?.z1??cover.topZ;
      const ring=rect(b.x0,b.y0,b.x1-b.x0,b.y1-b.y0).map(p=>[...p,z+.027]);
      snowRoofFaces.push([ring[0],ring[1],ring[2]],[ring[0],ring[2],ring[3]]);
    }
    const p=gardenProgram(settings,data);if(p.sauna){const z=spaLevels(settings,data).sauna.roofZ+.03,ring=p.sauna.footprint.slice(0,-1).map(p=>[...p,z]);for(let i=1;i<ring.length-1;i++)snowRoofFaces.push([ring[0],ring[i],ring[i+1]]);}
  }
  const accents=[],strength=Math.max(state.spring,state.summer*.35,state.autumn);
  if(strength>.04){
    const want=Math.round(SEASONAL_BUDGET.maximumAccents*strength),candidates=eligible.filter(cell=>cell.hash<.50).sort((a,b)=>a.hash-b.hash);
    for(let i=0;i<Math.min(want,candidates.length);i++){
      const cell=candidates[i],[x,y]=cell.centre;accents.push({x,y,z:gardenGroundAt(x,y,settings,data)+.018,angle:cell.hash*Math.PI*22,size:state.autumn>.1?.08+cell.hash*.09:.045+cell.hash*.06,kind:state.autumn>.1?'leaf':'flower',tone:i%3});
    }
  }
  // Snow falls only through eligible open garden columns. Its wrapping floor
  // never puts particles in the building, water or a walkable terrace opening.
  const snowflakeColumns=state.snow>.3?eligible.filter(c=>c.hash<.45).slice(0,SEASONAL_BUDGET.maximumSnowflakes).map(c=>({x:c.centre[0],y:c.centre[1],z:gardenGroundAt(...c.centre,settings,data),phase:c.hash})):[];
  return {state,cells,snowRoofFaces,accents,snowflakeColumns,exclusions,bounds:{x0,x1,y0,y1},budget:SEASONAL_BUDGET};
}
