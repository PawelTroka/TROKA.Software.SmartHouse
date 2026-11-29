/** Bounded three-pine search for the occupied areas requested on 29 Nov 2026.
 * node scripts/analyze-priority-pines.mjs [output.json]
 * Uses production finite crown intersections and public-map registration.
 * This is a design experiment, not a nursery or construction specification.
 */
import fs from 'node:fs';
import {resolve} from 'node:path';
import {ROOT,studyInput} from './garden-study-support.mjs';
import {observerForPreset,analyzeVisibility,floorElevation,pointInPolygon,terraceGroundReference,jacuzziBounds,spaLevels} from '../src/geometry.js';
import {analyzeFacadeVisibility} from '../src/facade-visibility.js';
import {screeningTreeVolumes,treeRayIntersection,createScreeningTree} from '../src/screening-trees.js';
import {gardenProgram,poolBounds} from '../src/garden-program.js';
import {resortTerraceLayout} from '../src/resort-garden.js';
import {terraceStairs,rectCorners} from '../src/layout.js';
import {closestBoundary,closestFootprints} from '../src/dimensions.js';
import {BOUNDARY_PINE_TREE_POSITIONS} from '../src/summer-garden.js';
import {parcelClippedTreeHit} from './priority-pine-study-support.mjs';

const round=(value,digits=3)=>Number(value.toFixed(digits));
const output=process.argv[2]||resolve(ROOT,'data/priority-pine-screening-1.42.json');
const {data,settings,evidence}=studyInput({designStyle:'organic-modern',interiorLayout:'renovation',
  terraceWidth:10.77,canopyWidth:10.77,terraceCoverType:'balcony',terraceLivingLayout:true,supportedTerraceCover:true,terraceAudioEnabled:true,eyeHeight:undefined,screeningTrees:[]});
const targetId='building-9';
const t=data.site.terrace,rear=data.site.rearMidpoint[1],floorZ=floorElevation(settings,data),
  tub=jacuzziBounds(settings,data),pool=poolBounds(settings,data),programme=gardenProgram(settings,data),levels=spaLevels(settings,data);

// Living-room and jacuzzi use take precedence, followed by occupied terrace
// and pool areas. The firepit has unit weight and the optional balcony 0.25.
// More samples do not give a zone more influence. Seats follow model bays.
const views=[];
const add=(id,group,observer,weight=1)=>views.push({id,group,weight,observer});
const point=(x,y,z,label)=>({x,y,z,label});
for(const id of ['sofa','standing'])add(id,'living-room',observerForPreset(id,settings,data));
for(const [i,seat] of [tub.seatCentres[0],tub.seatCentres[3],tub.seatCentres[5]].entries())
  add(`jacuzzi-${i+1}`,'jacuzzi',point(...seat,floorZ+.7,'Jacuzzi · seated'));
const terraceFurniture=resortTerraceLayout(data,settings,tub,null),dining=terraceFurniture.items.find(p=>p.kind==='dining');
if(!dining||terraceFurniture.seating.sunbeds!==2)throw new Error('The study requires the full-width occupied terrace layout.');
for(const [i,[dx,dy]] of [[.6,.4],[dining.width-.6,.4],[.6,dining.length-.4],[dining.width-.6,dining.length-.4]].entries())
  add(`terrace-dining-${i+1}`,'terrace-dining',point(dining.x+dx,dining.y+dy,floorZ+1.2,'Terrace dining · seated'));
for(const [i,dx] of [1,t.width/2,t.width-1].entries())
  add(`terrace-${i+1}`,'terrace',point(t.x+dx,rear+3.2,floorZ+1.65,'Terrace · standing'));
for(const [i,bed] of terraceFurniture.items.filter(p=>p.kind==='lounger').entries())
  add(`terrace-lounger-${i+1}`,'terrace-loungers',point(bed.x+bed.width/2,bed.y+.42,floorZ+.85,'Terrace sunbed · reclined'));
for(const [i,dy] of [1.1,pool.length/2,pool.length-1.1].entries())
  add(`pool-${i+1}`,'pool',point(pool.x+pool.width/2,pool.y+dy,levels.pool.waterZ+.15,'Pool · swimming'));
const fire=observerForPreset('firepit',settings,data);
for(const [i,dx] of [-1,0,1].entries())add(`firepit-${i+1}`,'firepit',{...fire,x:fire.x+dx});
for(const [i,dx] of [1,t.width/2,t.width-1].entries())
  add(`balcony-${i+1}`,'balcony',point(t.x+dx,rear+3.2,floorZ+settings.firstFloorRise+1.65,'First-floor balcony · standing'),.25);
const groups=[...new Set(views.map(v=>v.group))];
const weights={'living-room':3,jacuzzi:3,'terrace-dining':2,terrace:2,'terrace-loungers':2,pool:2,firepit:1,balcony:.25};
const weightTotal=Object.values(weights).reduce((a,b)=>a+b,0);
for(const view of views)view.scoreWeight=weights[view.group]/views.filter(v=>v.group===view.group).length/weightTotal;

function viewRays(view,spacing,state=settings){
  const facade=analyzeFacadeVisibility(view.observer,targetId,state,data,{spacing});
  const roof=analyzeVisibility(view.observer,state,data).rays.filter(r=>r.blockId===targetId&&r.kind==='roof');
  return {facade,roof,rays:[...facade.rays,...roof]};
}
function sourceRays(spacing,state=settings){
  return views.map(view=>{
    const {facade,roof,rays}=viewRays(view,spacing,state);
    return {...view,total:rays.length,blocked:rays.filter(r=>!r.visible).length,
      facadeTotal:facade.total,roofTotal:roof.length,rays:rays.filter(r=>r.visible)};
  });
}
const treesFrom=positions=>positions.map(([x,y],i)=>createScreeningTree('austrian-pine-tall',{id:`pine-${i+1}`,x,y}));
const stairs=terraceStairs(t,settings.terraceDepth,terraceGroundReference(settings,data).drop,settings,data);
const hardscape=[data.site.house.footprint,rectCorners({...t,length:settings.terraceDepth}),rectCorners(stairs),
  rectCorners(pool,pool.coping),programme.sauna.footprint,...programme.sauna.entrySteps.map(s=>s.footprint),
  programme.firepit.outerFootprint,rectCorners(programme.coldPlunge,programme.coldPlunge.pad),
  ...(levels.coldPlunge.cover?[rectCorners(levels.coldPlunge.cover.parkedBounds)]:[]),
  ...(programme.coldPlunge.steps||[]).map(s=>rectCorners(s))];
function placement(tree){
  const p=[[tree.x,tree.y]],volume=screeningTreeVolumes({...settings,screeningTrees:[tree]},data)[0];
  const boundaryDistance=closestBoundary(p,data).distance;
  const fixedDistance=Math.min(...hardscape.map(r=>pointInPolygon(p[0],r)?0:closestFootprints(p,r).distance));
  return {x:tree.x,y:tree.y,boundaryDistance:round(boundaryDistance),fixedDistance:round(fixedDistance),
    plantable:volume.plantable,crownInside:volume.crownInside,nominalCrownOverhang:round(Math.max(0,tree.crownWidth/2-boundaryDistance)),warnings:volume.warnings};
}

// 0.5 m along-edge spacing, 0.75 m normal inset, sampled on the actual mapped
// east and rear line segments. Refinement explores 0.50/0.75/1.00 m normal
// insets and 0.25 m along-edge spacing around the winning coarse positions.
const candidates=[];
const boundary=data.site.boundary;
function addCandidate(x,y){
  x=round(x,2);y=round(y,2);
  if(candidates.some(c=>Math.hypot(c.tree.x-x,c.tree.y-y)<.05))return;
  const tree=createScreeningTree('austrian-pine-tall',{x,y}),p=placement(tree);
  if(!p.plantable||p.boundaryDistance<.501||p.boundaryDistance>1||p.fixedDistance<.5)return;
  if(views.some(v=>Math.hypot(v.observer.x-x,v.observer.y-y)<1))return;
  candidates.push({tree,placement:p});
}
for(let i=0;i<boundary.length-1;i++){
  const a=boundary[i],b=boundary[i+1],side=data.site.boundarySides?.[i]||data.site.boundaryNames?.[i];
  if(!/^(left|rear|east)/.test(side||''))continue;
  const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy),nx=-dy/length,ny=dx/length;
  for(let along=.25;along<length;along+=.5){
    const x=a[0]+dx*along/length+nx*.75,y=a[1]+dy*along/length+ny*.75;
    if(y>=22.25&&x>=10.5)addCandidate(x,y);
  }
}

console.log(`Preparing ${views.length} occupied viewpoints, ${candidates.length} boundary candidates.`);
const coarse=sourceRays(1),popcount=value=>{let v=value-((value>>>1)&0x55555555);v=(v&0x33333333)+((v>>>2)&0x33333333);return (((v+(v>>>4))&0x0f0f0f0f)*0x01010101)>>>24;};
function candidateMasks(candidate,rays){
  const volume=screeningTreeVolumes({...settings,screeningTrees:[candidate.tree]},data)[0];
  return rays.map(view=>{
    const bits=new Uint32Array(Math.ceil(view.rays.length/32));
    view.rays.forEach((ray,i)=>{if(treeRayIntersection(ray.origin,ray.target,volume))bits[i>>>5]|=1<<(i&31);});
    return bits;
  });
}
for(const candidate of candidates)candidate.masks=candidateMasks(candidate,coarse);
function rankTriplets(list,rays){
  let best=null,bestJacuzzi=null,tested=0;
  const jacuzziCount=rays.filter(v=>v.group==='jacuzzi').length;
  const baseline=rays.reduce((s,v)=>s+v.scoreWeight*v.blocked/v.total,0);
  const pairValid=(a,b)=>Math.hypot(a.tree.x-b.tree.x,a.tree.y-b.tree.y)>=3;
  for(let a=0;a<list.length-2;a++)for(let b=a+1;b<list.length-1;b++){
    if(!pairValid(list[a],list[b]))continue;
    for(let c=b+1;c<list.length;c++){
      if(!pairValid(list[a],list[c])||!pairValid(list[b],list[c]))continue;
      tested++;let score=baseline,worst=1,jacuzzi=0;
      for(let vi=0;vi<rays.length;vi++){
        const view=rays[vi],ab=list[a].masks[vi],bb=list[b].masks[vi],cb=list[c].masks[vi];let blocked=0;
        for(let k=0;k<ab.length;k++)blocked+=popcount(ab[k]|bb[k]|cb[k]);
        const hidden=(view.blocked+blocked)/view.total;
        score+=view.scoreWeight*blocked/view.total;
        if(view.group!=='balcony')worst=Math.min(worst,hidden);
        if(view.group==='jacuzzi')jacuzzi+=hidden/jacuzziCount;
      }
      if(!best||score>best.score+1e-12||Math.abs(score-best.score)<1e-12&&worst>best.worst)best={indices:[a,b,c],score,worst,jacuzzi};
      if(!bestJacuzzi||jacuzzi>bestJacuzzi.jacuzzi+1e-12||Math.abs(jacuzzi-bestJacuzzi.jacuzzi)<1e-12&&score>bestJacuzzi.score)bestJacuzzi={indices:[a,b,c],score,worst,jacuzzi};
    }
  }
  return {best,bestJacuzzi,tested};
}
const generousCandidates=()=>candidates.filter(c=>c.placement.fixedDistance>=1);
const coarseSet=generousCandidates(),coarseSearch=rankTriplets(coarseSet,coarse),coarseCorridor=rankTriplets(candidates,coarse);
if(!coarseSearch.best)throw new Error('No feasible boundary trio.');
const shortlist=coarseSearch.best.indices.map(i=>coarseSet[i]);
const corridorShortlist=coarseCorridor.best.indices.map(i=>candidates[i]);
console.log('Coarse winner',JSON.stringify(shortlist.map(c=>[c.tree.x,c.tree.y])),coarseSearch.best.score);
const coarseCandidateCount=candidates.length;
for(const winner of [...shortlist,...corridorShortlist])for(let dx=-.5;dx<=.5001;dx+=.25)for(let dy=-.5;dy<=.5001;dy+=.25)addCandidate(winner.tree.x+dx,winner.tree.y+dy);
console.log('Preparing the 0.5m verification grid and ranking all shortlisted candidates on it.');
const dense=sourceRays(.5);
for(const candidate of candidates)candidate.masks=candidateMasks(candidate,dense);
const finalSet=generousCandidates(),refined=rankTriplets(finalSet,dense),corridor=rankTriplets(candidates,dense);
const chosen=refined.best.indices.map(i=>finalSet[i]).map(c=>[c.tree.x,c.tree.y]);
const permutations=[[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]];
permutations.sort((a,b)=>{
  const cost=order=>order.reduce((sum,index,i)=>sum+Math.hypot(chosen[index][0]-BOUNDARY_PINE_TREE_POSITIONS[i][0],chosen[index][1]-BOUNDARY_PINE_TREE_POSITIONS[i][1]),0);
  return cost(a)-cost(b);
});
const selected=treesFrom(permutations[0].map(i=>chosen[i]));
console.log('Refined winner',JSON.stringify(selected.map(t=>[t.x,t.y])),refined.best.score);

function measure(positions,rays,state=settings){
  const trees=treesFrom(positions),volumes=screeningTreeVolumes({...state,screeningTrees:trees},data);
  const results=rays.map(view=>{
    const hits=view.rays.map(ray=>volumes.map(v=>treeRayIntersection(ray.origin,ray.target,v)).filter(Boolean));
    const blocked=hits.filter(h=>h.length).length;
    const insideOnly=view.rays.filter(ray=>volumes.some(v=>parcelClippedTreeHit(ray.origin,ray.target,v,boundary))).length;
    return {id:view.id,group:view.group,total:view.total,visible:view.rays.length-blocked,hiddenPercent:round((view.blocked+blocked)/view.total*100),
      hiddenWithCrownClippedAtBoundary:round((view.blocked+insideOnly)/view.total*100)};
  });
  const groupResults=Object.fromEntries(groups.map(group=>{
    const rows=results.filter(v=>v.group===group);
    return [group,{meanHiddenPercent:round(rows.reduce((s,r)=>s+r.hiddenPercent,0)/rows.length),
      minimumHiddenPercent:Math.min(...rows.map(r=>r.hiddenPercent)),
      clippedMeanHiddenPercent:round(rows.reduce((s,r)=>s+r.hiddenWithCrownClippedAtBoundary,0)/rows.length)}];
  }));
  const weighted=groups.reduce((s,g)=>s+weights[g]*groupResults[g].meanHiddenPercent,0)/weightTotal;
  return {trees,weightedHiddenPercent:round(weighted),groups:groupResults,views:results,placement:trees.map(placement),
    pairDistances:trees.flatMap((tree,i)=>trees.slice(i+1).map(other=>round(Math.hypot(tree.x-other.x,tree.y-other.y))))};
}
const positions=selected.map(t=>[t.x,t.y]);
const cases=[{id:'previous-1.41',...measure(BOUNDARY_PINE_TREE_POSITIONS,dense)},
  {id:'selected-boundary-trio',...measure(positions,dense)},
  {id:'maximum-jacuzzi-with-one-metre-hardscape',...measure(refined.bestJacuzzi.indices.map(i=>finalSet[i]).map(c=>[c.tree.x,c.tree.y]),dense)},
  {id:'pool-corridor-unvalidated-alternative',...measure(corridor.best.indices.map(i=>candidates[i]).map(c=>[c.tree.x,c.tree.y]),dense)}];
const sensitivitySettings={...settings,existingVegetation:false,existingCanopyAnalysis:false};
const sensitivity=sourceRays(.5,sensitivitySettings);
cases.push({id:'previous-no-existing-foliage',...measure(BOUNDARY_PINE_TREE_POSITIONS,sensitivity,sensitivitySettings)},
  {id:'selected-no-existing-foliage',...measure(positions,sensitivity,sensitivitySettings)});
const report={observedAt:'2026-11-29',targetId,source:evidence,settings,
  method:{purpose:'Three same-sized pines near parcel boundaries, ranked across user-requested occupied areas.',
    coarseGridMetres:.5,coarseInsetMetres:.75,refinementGridMetres:.25,
    allowedBoundaryCentreDistance:[.5,1],minimumFixedHardscapeCentreDistance:1,unvalidatedPoolCorridorAlternativeClearance:.5,minimumTrunkSeparation:3,
    coarseCandidateCount,coarseDefaultCandidateCount:coarseSet.length,candidateCount:candidates.length,defaultCandidateCount:finalSet.length,corridorAlternativeTriplets:corridor.tested,coarseTriplets:coarseSearch.tested,refinedTriplets:refined.tested,
    initialSearchFacadeSpacing:1,finalSearchAndVerificationFacadeSpacing:.5,roof:'Original measured source roof returns; separately sampled from synthetic walls.',
    groupWeights:weights,ranking:'Maximum weighted mean of hidden finite wall/roof sample fractions; worst priority viewpoint breaks exact ties.',
    geometry:'Production finite crown/trunk intersections; actual mapped ground; registered neighbour roof envelopes; original and new pines evaluated with identical furniture, full-width balcony, 4m hedges and garden fill.',
    limitations:['Finite boundary-grid search and local refinement, not a continuous/global optimum.',
      'Percentages count sampled target rays, not facade area. One modeled eye position does not guarantee a whole occupied zone.',
      'Dense opaque 9.5m-high / 5m-wide crown envelopes are optimistic; real pines have gaps and seasonal/individual variation.',
      'Tree crowns cross the boundary. The separate boundary-clipped sensitivity limits every tree-intersection ray to its first exit from the parcel. No outside crown segment receives credit; an ideal clipped opaque crown still does not describe actual pruning or growth.',
      '0.5–1m trunk offset is the requested design constraint, not an approved planting clearance. Actual root balls, utilities, pool excavation, fence foundations, neighbouring ownership and pruning rights need project-specific checks.',
      'The pool-corridor alternative relaxes the illustrative fixed-hardscape centre allowance from 1.0 to 0.5m. It is not the default and needs explicit pool/root-ball/utility/foundation feasibility checks.',
      'No extra trees, larger crowns or changed pool positions are used. Boundary placement can reduce protection from individual views; all previous/new figures remain visible.']},
  views:views.map(({id,group,observer,scoreWeight})=>({id,group,observer,scoreWeight})),
  candidates:candidates.map(({tree,placement})=>({x:tree.x,y:tree.y,placement})),cases};
fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(cases.map(({id,weightedHiddenPercent,groups,trees,placement})=>({id,weightedHiddenPercent,groups,trees:trees.map(t=>[t.x,t.y]),placement})),null,2));
