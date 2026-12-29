/** Rebuild the fixed comparison from Garden Lab's own geometry, rays and sun engine.
 * Usage: node scripts/coastal-comparison.mjs [site-id ...]
 */
import {readFileSync,writeFileSync} from 'node:fs';
import {getSiteProfile} from '../src/sites.js';
import {createStateModel} from '../src/state.js';
import {observerForPreset,analyzeVisibility,pointInPolygon} from '../src/geometry.js';
import {sunForSettings} from '../src/solar.js';
import {prepareSunGeometry,sunlightAtPoint} from '../src/shade.js';
import {evaluateDesignChecks} from '../src/design-checks.js';
import {retainedSiteBuildings} from '../src/buildings.js';

const sites=['kaszubska-2a','orla-1','emilii-plater-43'];
const round=x=>Math.round(x*100)/100;
const root=new URL('../data/',import.meta.url);
const areas=['pool','terrace','garden'];
// A second geometry test resolves gaps that disappear when one ellipsoid
// represents several trees. A cell containing a classified hit is opaque.
// Exact grid traversal in site coordinates, using absolute heights in metres.
function loadCells(id,omit){
  const path=process.env.COASTAL_CELLS;
  if(!path)throw Error('Set COASTAL_CELLS to the output of coastal-returns.py');
  const raw=readFileSync(path+'/'+id+'.cells');
  const occupied=new Set(),key=(x,y,z)=>(x*512+y)*512+z;
  let maxZ=-Infinity;
  for(let i=0;i<raw.length;i+=6){
    if(omit&&omit((raw.readInt16LE(i)+.5)/2,(raw.readInt16LE(i+2)+.5)/2))continue;
    const z=raw.readInt16LE(i+4);maxZ=Math.max(z,maxZ);
    occupied.add(key(raw.readInt16LE(i),raw.readInt16LE(i+2),z));
  }
  return (origin,dir,limit=120)=>{
    const [x,y,z]=origin.map(v=>v*2),[a,b,c]=dir.map(v=>v*2);
    let i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
    const di=Math.sign(a),dj=Math.sign(b),dk=Math.sign(c);
    const stepX=Math.abs(1/a),stepY=Math.abs(1/b),stepZ=Math.abs(1/c);
    let tx=a?(i+(a>0?1:0)-x)/a:Infinity,ty=b?(j+(b>0?1:0)-y)/b:Infinity,tz=c?(k+(c>0?1:0)-z)/c:Infinity;
    for(let t=0;t<limit;){
      if((k>maxZ&&c>=0)||i>200||i< -200||j>200||j< -200||k< -100)return false;
      if(occupied.has(key(i,j,k)))return true;
      t=Math.min(tx,ty,tz);
      if(t===tx){i+=di;tx+=stepX;}
      if(t===ty){j+=dj;ty+=stepY;}
      if(t===tz){k+=dk;tz+=stepZ;}
    }
    return false;
  };
}

function privacy(settings,d,hit){
  const out={};
  for(const view of ['sofa','terrace','garden','pool','jacuzzi']){
    const observer=observerForPreset(view,settings,d),a=analyzeVisibility(observer,settings,d);
    if(hit){
      for(const ray of a.rays)if(ray.visible&&hit(ray.origin,ray.target.map((x,i)=>x-ray.origin[i]),1))ray.visible=false;
      a.visible=a.rays.filter(r=>r.visible).length;
      a.blockedPercent=100*(1-a.visible/a.total);
    }
    const facades=a.rays.filter(r=>r.kind==='facade');
    const byBuilding=a.byBlock.map(b=>{
      const receivers=facades.filter(r=>r.blockId===b.id);
      return {label:b.label,total:receivers.length,visible:receivers.filter(r=>r.visible).length};
    });
    out[view]={blocked:round(a.blockedPercent),count:a.total,visible:a.visible,facades:round(100*facades.filter(r=>!r.visible).length/facades.length),byBuilding};
  }
  return out;
}
function daily(settings,d,hit){
  const geom=prepareSunGeometry(settings,d),objects=retainedSiteBuildings(d);
  const cells=areas.map(zone=>geom.cells.filter(c=>c.zone===zone&&!objects.some(b=>pointInPolygon([c.x,c.y],b.footprint))));
  const totals=areas.map(()=>0),after=areas.map(()=>0),half=areas.map(()=>0);
  const when={};
  // Simpson's composite rule at ten-minute resolution, local midnight to midnight.
  for(let t=0;t<=1440;t+=10){
    const sun=sunForSettings({...settings,sunMinutes:Math.min(1439,t)},d);
    const frac=cells.map(group=>sun.isDaylight?group.filter(c=>sunlightAtPoint(c,settings,d,sun,geom).sunlit&&(!hit||!hit([c.sampleX??c.x,c.sampleY??c.y,c.z],sun.direction))).length/group.length:0);
    if(t%60===0&&t>=300&&t<=1260)when[t/60]=frac.map(r=>Math.round(100*r));
    const weight=(t===0||t===1440?1:t%20===0?2:4)/18;
    for(const [i,f] of frac.entries()){
      totals[i]+=f*weight;
      if(t>=960)after[i]+=f*(t===960?1/18:weight);
      if(f>=.5&&t%20===10)half[i]+=1/3;
    }
  }
  return {counts:cells.map(g=>g.length),hours:totals.map(round),after16:after.map(round),atLeastHalf:half.map(round),when};
}
for(const id of sites){
  if(process.argv.length>2&&!process.argv.slice(2).includes(id))continue;
  const d=JSON.parse(readFileSync(new URL(id+'.json',root)));
  const profile=getSiteProfile(id,d),model=createStateModel(profile);
  const base=model.sanitizeState({...model.DEFAULTS,hedgeRear:2.5,hedgeLeft:2.5,hedgeRight:2.5,hedgeFront:1.6,canopyEnabled:false,screeningTrees:[],existingVegetation:true,existingCanopyAnalysis:true,sunEnabled:true,sunDate:'2026-06-21'});
  const check=evaluateDesignChecks(base,d);
  const bare={...base,existingCanopyAnalysis:false};
  const result={id,bearing:round(profile.rearBearing),coping:round(check.closestBoundary.distanceM),targets:d.buildings.filter(b=>b.kind==='target').length,canopies:d.existingVegetation?.canopies.length||0,
    privacy:privacy(base,d),withoutCrowns:privacy(bare,d),lowHedge:privacy({...base,hedgeLeft:1,hedgeRight:1,hedgeRear:1},d),
    zones:areas,sun:{}};
  const hit=loadCells(id);result.scanPrivacy=privacy(bare,d,hit); result.scanSun={};
  for(const date of ['2026-06-21','2026-05-01','2026-08-15','2026-09-21','2026-12-21']){
    result.sun[date]=daily({...base,sunDate:date},d);
    if(!date.includes('-12-'))result.scanSun[date]=daily({...bare,sunDate:date},d,hit);
    console.log(id,date,result.sun[date].hours,result.scanSun[date]?.hours);
  }
  const outside=loadCells(id,(x,y)=>pointInPolygon([x,y],d.site.boundary));
  const inside=(x,y,r,margin=0)=>x>=r.x-margin&&x<=r.x+r.width+margin&&y>=r.y-margin&&y<=r.y+(r.depth??r.length)+margin;
  const works=loadCells(id,(x,y)=>inside(x,y,d.site.pool,.28)||inside(x,y,d.site.terrace));
  result.worksPrivacy=privacy(bare,d,works);
  result.sun.works=daily(bare,d,works);
  result.outsidePrivacy=privacy(bare,d,outside);
  result.sun.outsideOnly=daily(bare,d,outside);
  result.sun.noCrowns=daily(bare,d);
  writeFileSync(new URL(id+'-comparison.json',root),JSON.stringify(result)+'\n');
}
