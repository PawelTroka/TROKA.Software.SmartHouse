import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from '../vendor/three.module.js';
import {DESIGN_STYLES,getDesignStyle} from '../src/design-styles.js';
import {createStateModel,OUTDOOR_LIVING_KEYS} from '../src/state.js';
import {getSiteProfile} from '../src/sites.js';
import {changePresentationSettings} from '../src/studio-state.js';
import {applyPlanExterior} from '../src/plan-exterior.js';
import {getHouseFloorPlan} from '../src/house-model.js';
import {jacuzziBounds,terraceCover} from '../src/geometry.js';
import {terraceCoverIntersection} from '../src/terrace-cover.js';
import {resortTerraceLayout} from '../src/resort-garden.js';
import {terraceAudioLayout} from '../src/terrace-living.js';
import {createTerraceAudioGroup} from '../src/scene-terrace-audio.js';
import {createTerraceCoverGroup} from '../src/scene-terrace-cover.js';
import {terraceRenderDiagnostics} from '../src/terrace-render-diagnostics.js';
import {createStyledResortPiece} from '../src/scene-style-details.js';
import {BOUNDARY_PINE_TREE_POSITIONS} from '../src/summer-garden.js';
import {toWorld} from '../src/orientation.js';

const source=JSON.parse(readFileSync(new URL('../data/site-data.json',import.meta.url))),model=createStateModel(getSiteProfile('sternicza-11',source));
const design=(patch={})=>model.sanitizeState({...changePresentationSettings(model.DEFAULTS,{designStyle:'hidden-bali'}),...patch});
const overlap=(a,b)=>a.x<b.x+b.width-1e-7&&a.x+a.width>b.x+1e-7&&a.y<b.y+b.length-1e-7&&a.y+a.length>b.y+1e-7;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} versus ${b}`);

test('every full-width renovation has two left chaises and six dining chairs at the far right with spa and circulation clear',()=>{
  for(const style of DESIGN_STYLES.filter(s=>s.id!=='current')){
    const s=design({designStyle:style.id}),d=applyPlanExterior(source,s),t=jacuzziBounds(s,d),layout=resortTerraceLayout(d,s,t,null);
    const beds=layout.items.filter(f=>f.kind==='lounger'),dining=layout.items.find(f=>f.kind==='dining');
    assert.equal(beds.length,2,style.id);assert.equal(dining.seats,6);near(beds[0].y,beds[1].y);assert.equal(beds[0].back,beds[1].back);
    assert.ok(beds.every(b=>b.x>t.x1));assert.ok(dining.x+dining.width<t.x0);
    for(const piece of layout.items){
      assert.ok(piece.x>=d.site.terrace.x&&piece.x+piece.width<=d.site.terrace.x+d.site.terrace.width+1e-6);
      assert.ok(piece.y>=d.site.rearMidpoint[1]&&piece.y+piece.length<=d.site.rearMidpoint[1]+s.terraceDepth+1e-6);
      for(const clear of layout.clearances)assert.ok(!overlap(piece,clear),piece.id+' intersects '+clear.id);
    }
    assert.deepEqual(layout.warnings,[]);
  }
});

test('two actual corner columns and balcony beam intersect rays without entering the jacuzzi service area',()=>{
  const s=design(),d=applyPlanExterior(source,s),t=jacuzziBounds(s,d),cover=terraceCover(s,d);
  assert.equal(cover.supports.length,2);assert.equal(cover.boxes.filter(b=>b.part==='beam').length,1);assert.equal(cover.supportSystem,'two-corner-columns');
  for(const p of cover.supports){
    near(p.x1-p.x0,.18);near(p.y1-p.y0,.18);
    const box={x:p.x0,y:p.y0,width:p.x1-p.x0,length:p.y1-p.y0},access={x:t.x0-.6,y:t.y0-.6,width:t.width+1.2,length:t.length+1.2};
    assert.ok(!overlap(box,access));
    const x=(p.x0+p.x1)/2,z=p.z0+1.2;
    assert.equal(terraceCoverIntersection([x,p.y0-.4,z],[x,p.y1+.4,z],cover)?.part,'post');
  }
  assert.ok(cover.assumptions.some(s=>s.includes('not engineered')));
  assert.equal(terraceCover({...s,supportedTerraceCover:false},d).supports.length,0,'archived cantilever is retained explicitly');
});

test('outdoor speakers have real geometry aimed at jacuzzi listeners and independent overhead devices',()=>{
  const s=design(),d=applyPlanExterior(source,s),t=jacuzziBounds(s,d),cover=terraceCover(s,d),audio=terraceAudioLayout(cover,t);
  assert.equal(audio.speakers.length,4);assert.equal(new Set(audio.speakers.map(s=>s.id)).size,4);
  const metal=new THREE.MeshStandardMaterial(),dark=new THREE.MeshStandardMaterial(),group=createTerraceAudioGroup(audio,{metal,dark});group.updateMatrixWorld(true);
  for(const speaker of audio.speakers){
    const object=group.getObjectByName(speaker.id);assert.ok(object?.children.length);
    assert.ok(new THREE.Box3().setFromObject(object).getSize(new THREE.Vector3()).length()>.20);
    if(speaker.kind==='post'){
      assert.ok(cover.supports.some(p=>p.id===speaker.supportId));
      const aim=new THREE.Vector3(...toWorld(...speaker.target)).sub(object.position).normalize(),front=new THREE.Vector3(0,0,1).applyQuaternion(object.quaternion);
      assert.ok(aim.dot(front)>.999);
    }else assert.ok(speaker.position[2]<cover.undersideZ);
  }
  assert.equal(terraceAudioLayout(cover,t,false).enabled,false);
  group.traverse(n=>n.geometry?.dispose());metal.dispose();dark.dispose();
});

test('terrace dining renders six separate chairs inside the declared seating envelope',()=>{
  const s=design(),d=applyPlanExterior(source,s),f=resortTerraceLayout(d,s,jacuzziBounds(s,d),null).items.find(f=>f.kind==='dining');
  const m=Object.fromEntries('linen metal dark wood woodLight stone stoneLight styleAccent fabricAccent'.split(' ').map(k=>[k,new THREE.MeshStandardMaterial()]));
  const g=createStyledResortPiece(getDesignStyle(s),m,{...f,z:0},{});g.updateMatrixWorld(true);const box=new THREE.Box3().setFromObject(g);
  assert.equal(g.userData.seats,6);assert.equal(g.userData.composition,'terrace-six');
  assert.ok(box.min.x>=f.x-.01&&box.max.x<=f.x+f.width+.01);assert.ok(box.min.z>=f.y-.01&&box.max.z<=f.y+f.length+.01);
  g.traverse(n=>n.geometry?.dispose());Object.values(m).forEach(m=>m.dispose());
});

test('overhead speakers clear actual roof beams and fascias without moving the default pair',()=>{
  const m=Object.fromEntries('linen metal dark wood woodLight stone stoneLight styleAccent fabricAccent'.split(' ').map(k=>[k,new THREE.MeshStandardMaterial()]));
  for(const type of ['canopy','balcony'])for(const canopyDepth of [1,4]){
    const s=design({terraceCoverType:type,canopyDepth}),d=applyPlanExterior(source,s),t=jacuzziBounds(s,d),cover=terraceCover(s,d),audio=terraceAudioLayout(cover,t);
    assert.equal(audio.speakers.length,4);if(canopyDepth===1)assert.ok(audio.warnings.length);
    assert.ok(!cover.assumptions.some(s=>/column-free|no freestanding columns/i.test(s)));
    for(const f of audio.speakers.filter(s=>s.kind==='overhead')){
      assert.ok(f.position[0]-f.radius>=cover.bounds.x0&&f.position[0]+f.radius<=cover.bounds.x1);
      assert.ok(f.position[1]-f.radius>=cover.bounds.y0&&f.position[1]+f.radius<=cover.bounds.y1);
      if(canopyDepth===4)assert.deepEqual(f.position,[(t.x0+t.x1)/2+(f.id.endsWith('right')?-1:1)*.66,(t.y0+t.y1)/2,cover.undersideZ-.028],'The original full-depth speaker position is unchanged');
    }
    const root=new THREE.Group();root.add(createTerraceCoverGroup(cover,m,false,getDesignStyle(s)),createTerraceAudioGroup(audio,m));
    const actual=terraceRenderDiagnostics(root);
    const roofMembers=[];root.traverse(object=>{if(object.isMesh&&['beam','fascia'].includes(object.userData.terraceCover?.part))roofMembers.push(object);});
    assert.ok(roofMembers.length,'The cover contains actual underside members');
    for(const device of audio.speakers.filter(s=>s.kind==='overhead')){
      const envelope=new THREE.Box3().setFromObject(root.getObjectByName(device.id));
      for(const member of roofMembers)assert.equal(envelope.intersectsBox(new THREE.Box3().setFromObject(member)),false,`${type} ${canopyDepth} m ${device.id} clears ${member.name}`);
    }
    assert.equal(actual.terraceCover.supports.length,2);assert.equal(actual.terraceCover.beams,type==='balcony'?1:0);
    assert.equal(actual.terraceAudio.devices.length,4);assert.ok(actual.terraceAudio.devices.every(d=>d.meshes>=2&&d.aimDot>.999));
    root.traverse(n=>n.geometry?.dispose());
  }
  Object.values(m).forEach(m=>m.dispose());
});

test('surround wall mounts use real solid sections and never the giant HST or a window',()=>{
  const counts={'right-media':1,'left-media':0,'crosswall-media':1};
  for(const [livingCinemaLayout,count]of Object.entries(counts)){
    const p=getHouseFloorPlan({settings:design({livingCinemaLayout,ownerLivingUpgrade:false})}),c=p.livingCinema,wallSpeakers=c.fixtures.filter(f=>f.wallId);
    assert.equal(wallSpeakers.length,count);assert.equal(c.fixtures.filter(f=>f.channel).length,13);
    for(const f of wallSpeakers){
      const wall=p.walls.find(w=>w.id===f.wallId);assert.ok(wall&&wall.id!=='garden-hst');
      for(const o of wall.openings)assert.ok(f.wallOffset+.1<=o.offset||f.wallOffset-.1>=o.offset+o.width||f.mountHeight+.17<=o.sill||f.mountHeight-.17>=o.sill+o.height);
      assert.ok(Math.abs(f.azimuthDegrees)>=90&&Math.abs(f.azimuthDegrees)<=150);
    }
    assert.ok(c.fixtures.filter(f=>['SL','SR','SBL','SBR'].includes(f.channel)&&!f.wallId).every(f=>f.mounting==='slim-stand'));
  }
});

test('current kitchen replaces the wine appliance with closed drawers while archived designs retain it',()=>{
  const fresh=getHouseFloorPlan({settings:design()}),legacy=getHouseFloorPlan({settings:design({alcoholFreeKitchen:false})});
  assert.ok(!fresh.fixtures.some(f=>f.kind==='wineCooler'));assert.ok(fresh.fixtures.find(f=>f.id==='kitchen-nutrition-drawers'));
  assert.equal(fresh.kitchenFitOut.modules.find(m=>m.id==='nutrition-drawers').width,.60);
  assert.ok(!fresh.kitchenFitOut.equipment.wineCooler);assert.ok(legacy.fixtures.some(f=>f.kind==='wineCooler'));
  assert.equal(fresh.fixtures.filter(f=>f.kind==='dishwasher').length,2);
});

test('schema 38 opts active sessions into refinements and preserves archived geometry and custom tree edits',()=>{
  const old=model.decodeState('#v=37&site=sternicza-11&designStyle=hidden-bali');
  for(const key of OUTDOOR_LIVING_KEYS)assert.equal(old[key],false,key);
  assert.deepEqual(old.screeningTrees.map(t=>[t.x,t.y]),BOUNDARY_PINE_TREE_POSITIONS.map(p=>[...p]));
  const adopted=model.migrateSavedState(old,37,{adoptOutdoorLiving:true});
  for(const key of OUTDOOR_LIVING_KEYS)assert.equal(adopted[key],true,key);
  const edited={...old,screeningTrees:old.screeningTrees.map((t,i)=>({...t,x:t.x+(i===0?.15:0)}))};
  assert.deepEqual(model.migrateSavedState(edited,37,{adoptOutdoorLiving:true}).screeningTrees,edited.screeningTrees);
  assert.deepEqual(model.decodeState(model.encodeState(adopted)),model.sanitizeState(adopted));
});
