import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from '../vendor/three.module.js';
import {DEFAULTS} from '../src/state.js';
import {DESIGN_STYLES,getDesignStyle} from '../src/design-styles.js';
import {boundaryFenceLayout,boundaryProjectedCoverage,firstBoundaryIntersection,BOUNDARY_DESIGN_SOLID_FRACTION} from '../src/boundary-fence.js';
import {createBoundaryFenceGroup} from '../src/scene-boundary-fence.js';
import {pointInPolygon} from '../src/geometry.js';

const data=JSON.parse(readFileSync(new URL('../data/site-data.json',import.meta.url)));
const settings={...DEFAULTS,designStyle:'hidden-bali',perimeterFenceEnabled:true,metalPalisadeFence:true,pedestrianGateOpen:false,garageGateOpen:false};
const layout=(extra={},style=getDesignStyle('hidden-bali'))=>boundaryFenceLayout({...settings,...extra},data,{style});
const close=(a,b,tolerance=1e-8)=>assert.ok(Math.abs(a-b)<=tolerance,`${a} != ${b}`);

test('projected coverage measures unions, includes overlaps once and follows slope and rotation',()=>{
  for(const angle of [0,.71])for(const slope of [0,.12]){
    const rot=([x,y])=>[x*Math.cos(angle)-y*Math.sin(angle),x*Math.sin(angle)+y*Math.cos(angle)];
    const box=(x0,x1,z0,z1)=>({footprint:[[x0,-.03],[x1,-.03],[x1,.03],[x0,.03]].map(rot),
      bottomA:z0+slope*x0,bottomB:z0+slope*x1,topA:z1+slope*x0,topB:z1+slope*x1});
    const a=box(0,1,0,1),b=box(.5,1.5,.5,1.5),span={a:rot([0,0]),b:rot([2,0]),baseA:0,baseB:slope*2,height:2};
    const result=boundaryProjectedCoverage([a,b,a],span);
    close(result.totalArea,4);close(result.solidArea,1.75);close(result.openArea,2.25);close(result.solidFraction,1.75/4);
  }
});

test('new boundary uses only upright metal profiles, remains inside the plot and retains both measured gate openings',()=>{
  const l=layout();
  assert.equal(l.style.metalPalisade,true);assert.equal(l.height,2.2);
  assert.ok(l.members.length>1000);assert.ok(l.members.every(m=>m.material==='metal'));
  assert.ok(!l.members.some(m=>['fence-plinth','infill-brace'].includes(m.part)),'No timber, opaque backing, plinth or climbing braces');
  for(const m of l.members)assert.ok(m.footprint.every(p=>pointInPolygon(p,data.site.boundary)),m.id);
  for(const p of l.posts){close(p.topA-p.bottomA,2.2);close(p.topB-p.bottomB,2.2);}
  assert.deepEqual(l.gates.map(g=>g.open),[false,false]);close(l.gates[0].clearWidth,1.2);close(l.gates[1].clearWidth,6.6);
  assert.equal(l.projectedCoverage.parcelComplianceVerified,false);
});

test('all closed post-axis bays and complete gate spans meet the 35 percent open-area rule with real frames and hardware',()=>{
  for(const gardenRaise of [0,.7]){
    const l=layout({gardenRaise}),coverage=l.projectedCoverage;
    assert.ok(coverage.spans.length>50);
    assert.deepEqual(new Set(coverage.spans.filter(s=>s.kind==='gate-opening').map(s=>s.id)),new Set(l.gates.map(g=>g.id)));
    close(coverage.maximumPermittedSolidFraction,.65);close(coverage.minimumRequiredOpenFraction,.35);
    for(const span of coverage.spans){
      assert.ok(span.openFraction>=.35-1e-8,`${span.id}: ${span.openFraction}`);
      assert.ok(span.solidFraction>.63,`${span.id}: retain maximum-density intent`);
      if(span.kind==='fixed-bay')close(span.solidFraction,BOUNDARY_DESIGN_SOLID_FRACTION);
    }
    for(const gate of l.gates)for(const leaf of gate.leafCoverage)close(leaf.solidFraction,BOUNDARY_DESIGN_SOLID_FRACTION);
  }
});

test('independent crossing rays confirm measured solid coverage of a sloping bay and both whole closed gates',()=>{
  const l=layout(),fixed=l.projectedCoverage.spans.find(s=>s.kind==='fixed-bay'&&Math.abs(s.baseA-s.baseB)>.001);
  for(const span of [fixed,...l.projectedCoverage.spans.filter(s=>s.kind==='gate-opening')]){
    assert.ok(span);const dx=span.b[0]-span.a[0],dy=span.b[1]-span.a[1],length=Math.hypot(dx,dy),normal=[-dy/length,dx/length];
    const nx=401,nz=97;let blocked=0;
    for(let x=0;x<nx;x++)for(let z=0;z<nz;z++){
      const t=(x+.5)/nx,p=[span.a[0]+dx*t,span.a[1]+dy*t],height=span.baseA+(span.baseB-span.baseA)*t+span.height*(z+.5)/nz;
      const a=[p[0]-normal[0]*.3,p[1]-normal[1]*.3,height],b=[p[0]+normal[0]*.3,p[1]+normal[1]*.3,height];
      if(firstBoundaryIntersection(a,b,l))blocked++;
    }
    close(blocked/(nx*nz),span.solidFraction,.008);
  }
});

test('all preset finishes retain the same legal metal envelope and gates open independently without opaque visual proxies',()=>{
  const finishes=new Set();
  for(const style of DESIGN_STYLES.filter(s=>s.id!=='current')){
    const l=layout({},style);assert.equal(l.style.id,style.id);assert.equal(l.style.material,'metal');assert.ok(l.projectedCoverage.minimumOpenFraction>=.35-1e-8);
    assert.ok(l.style.finish,`${style.id} has a dedicated fence finish`);finishes.add(l.style.finish.color+'|'+l.style.finish.textureKey);
  }
  // Unique material variants are supplied by the shared style catalogue.
  assert.equal(finishes.size,DESIGN_STYLES.filter(s=>s.id!=='current').length);
  for(const key of ['pedestrianGateOpen','garageGateOpen']){
    const l=layout({[key]:true}),gate=l.gates.find(g=>g.kind===(key==='pedestrianGateOpen'?'pedestrian':'garage'));
    assert.equal(gate.open,true);assert.equal(l.gates.find(g=>g!==gate).open,false);
    assert.ok(gate.coverage.openFraction>.85);
    const centre=[(gate.a[0]+gate.b[0])/2,(gate.a[1]+gate.b[1])/2],span=l.projectedCoverage.spans.find(s=>s.id===gate.id),z=(span.baseA+span.baseB)/2+1.2;
    assert.equal(firstBoundaryIntersection([centre[0],centre[1]-.4,z],[centre[0],centre[1]+.4,z],l),null);
  }
});

test('the complete new metal boundary renders as one merged finish and exports its real coverage audit',()=>{
  const l=layout(),shared=new THREE.MeshStandardMaterial({color:'#777777'}),group=createBoundaryFenceGroup(l,{metal:shared});
  try{
    assert.equal(group.children.length,1);const mesh=group.children[0];
    assert.equal(mesh.name,'boundary-fence-metal');assert.notEqual(mesh.material,shared);
    assert.equal(mesh.geometry.attributes.position.count/3,l.members.length*12);
    assert.equal(mesh.material.userData.exteriorRole,'fence');
    assert.equal(mesh.geometry.userData.architecturalMetricUVs,true);
    assert.deepEqual(group.userData.projectedCoverage,l.projectedCoverage);
  }finally{for(const mesh of group.children){mesh.geometry.dispose();mesh.material.dispose();}shared.dispose();}
});
