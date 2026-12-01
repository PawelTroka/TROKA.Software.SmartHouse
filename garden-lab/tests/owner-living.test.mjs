import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../vendor/three.module.js';
import {getHouseFloorPlan,houseModelKey} from '../src/house-model.js';
import {OWNER_CINEMA_EQUIPMENT,ownerMountIsSolid} from '../src/owner-living.js';
import {furnishOwnerCinemaFixture,furnishEightPlaceSofa} from '../src/owner-living-furniture.js';
import {modelTools} from '../src/interior-geometry.js';
import {buildArchitecture} from '../src/interior-architecture.js';
import {interiorMaterials} from '../src/interior-materials.js';
import {walkGeometry} from '../src/interior-navigation.js';
import {DEFAULTS,STATE_VERSION,encodeState,decodeState,migrateSavedState,LIVING_SEASONS_KEYS} from '../src/state.js';
const plan=(id,extra={})=>getHouseFloorPlan({settings:{designStyle:'hidden-bali',livingCinemaLayout:id,onWallSurrounds:true,ownerLivingUpgrade:true,...extra}});
const ids=['right-media','left-media','crosswall-media'];
const overlaps=(a,b)=>Math.abs(a.x-b.x)<(a.width+b.width)/2-1e-6&&Math.abs(a.z-b.z)<(a.depth+b.depth)/2-1e-6;
test('selected hardware gives exact 7.2.4 channel inventory, no Voice of God, and outboard paired subs in every cinema',()=>{
  for(const id of ids){const p=plan(id),c=p.livingCinema,fs=c.fixtures;
    assert.equal(fs.filter(f=>f.layer==='ear-level').length,7);assert.equal(fs.filter(f=>f.layer==='overhead').length,4);assert.equal(fs.filter(f=>f.layer==='subwoofer').length,2);
    assert.equal(c.audio.voiceOfGod,false);assert.equal(c.audio.amplifiedChannels,11);
    assert.ok(fs.filter(f=>f.product).every(f=>f.product.finish==='white'));
    assert.equal(fs.find(f=>f.kind==='cinemaConsole').receiver.name,'Denon AVR-X6500H · black');
    for(const [sub,front,sign]of [['SW1','FL',-1],['SW2','FR',1]]){const a=fs.find(f=>f.channel===sub),b=fs.find(f=>f.channel===front),[fx,fz]=c.listener.forward;
      assert.equal(a.adjacentTo,front);assert.ok((-fz*(a.x-b.x)+fx*(a.z-b.z))*sign>.30);assert.ok(Math.abs((a.x-b.x)*fx+(a.z-b.z)*fz)<1e-6);
    }
    for(const f of fs.filter(f=>f.productKey==='height'))assert.equal(f.mounting,'ceiling-bracket');
  }
});
test('A uses three solid walls and one stand; B two walls, one actual joinery support and one stand; D four stands',()=>{
  for(const [id,w,j,s]of [['right-media',3,0,1],['left-media',2,1,1],['crosswall-media',0,0,4]]){const p=plan(id),sur=p.fixtures.filter(f=>['SL','SR','SBL','SBR'].includes(f.channel));
    assert.equal(sur.filter(f=>f.wallId).length,w);assert.equal(sur.filter(f=>f.mounting==='joinery').length,j);assert.equal(sur.filter(f=>f.mounting==='backed-stand').length,s);
    for(const f of sur.filter(f=>f.mounting==='backed-stand')){
      const {listener}=p.livingCinema,dx=listener.x-f.x,dz=listener.z-f.z,length=Math.hypot(dx,dz);
      assert.ok((f.front[0]*dx+f.front[1]*dz)/length>1-1e-10,id+' '+f.channel+' stand cabinet must face the listener');
    }
    for(const f of sur.filter(f=>f.wallId))assert.ok(ownerMountIsSolid(p,f),id+' '+f.channel);
    for(const f of sur.filter(f=>f.mounting==='joinery'))assert.ok(p.fixtures.some(s=>s.id===f.supportFixtureId&&s.kind==='cinemaJoineryPanel'));
    if(id!=='crosswall-media')for(const f of sur.filter(f=>f.channel.startsWith('SB')))assert.ok(Math.abs(f.azimuthDegrees)>150,'Dining-wall compromise must remain explicit');
    else for(const f of sur){const a=Math.abs(f.azimuthDegrees);assert.ok(f.channel.startsWith('SB')?a>=135&&a<=150:a>=90&&a<=110,id+' '+f.channel+' '+a);}
  }
});
test('large social sofa and fourteen actual dining positions fit the room without intersecting speakers or AV console',()=>{
  for(const id of [...ids,'garden-salon'])for(const extended of [false,true]){const p=plan(id,{diningTableExtended:extended}),fs=p.livingCinema.fixtures,sofa=fs.find(f=>f.id==='sofa'),t=fs.find(f=>f.id==='table');
    assert.equal(sofa.seats,8);assert.equal(sofa.collisionBoxes.length,3);assert.equal(t.seats,extended?14:8);assert.equal(t.extension.sideSeats*2+t.extension.endSeats,t.seats);
    assert.equal(t.width,extended?3.6:2.7);const chairEnd=extended?.49:0;
    assert.ok(t.x-t.width/2-chairEnd>=.35);assert.ok(t.x+t.width/2+chairEnd<=10.42);
    const solids=fs.filter(f=>!f.wallMounted&&!f.nonBlocking).flatMap(f=>f.collisionBoxes?f.collisionBoxes.map(b=>({...b,id:f.id})):f.kind==='diningTable'?[{...f,width:f.width+2*chairEnd,depth:f.depth+.98}]:[f]);
    for(let i=0;i<solids.length;i++)for(let j=i+1;j<solids.length;j++){if(solids[i].id===solids[j].id)continue;assert.ok(!overlaps(solids[i],solids[j]),id+' '+solids[i].id+' / '+solids[j].id);}
    const clear=walkGeometry(p);for(let z=.65;z<5.7;z+=.15)assert.ok(clear(id==='left-media'?4.90:5.8,z,true,.23),id+' central walking route '+z);
  }
});
test('real product meshes preserve white speaker cabinets, black receiver/source devices, four brackets and eight sofa cushions',()=>{
  const keys='frame dark blackGlass steel bronze cabinet wood stone fabric accent',m=Object.fromEntries(keys.split(' ').map(k=>[k,new THREE.MeshStandardMaterial({color:'#663322'})])),tools=modelTools();
  for(const id of ids){const p=plan(id);for(const f of p.livingCinema.fixtures.filter(f=>f.productKey||f.ownerEquipment)){
    const g=new THREE.Group();assert.equal(furnishOwnerCinemaFixture(g,f,tools,m),true);g.updateMatrixWorld(true);
    const b=new THREE.Box3().setFromObject(g);assert.ok(b.max.y<=p.clearHeight+.001,f.id+' touches ceiling');
    if(f.productKey){const body=g.getObjectByName(f.id+(f.ceilingMounted?'-svs-elevation':'-cabinet'));assert.ok(body);assert.equal(body.material.color.getHexString(),'f4f3ef');}
    if(f.kind==='cinemaConsole'){assert.ok(g.getObjectByName('xbox-series-x'));assert.ok(g.getObjectByName('nvidia-shield-tv-pro'));assert.equal(g.getObjectByName('cinema-av-receiver').material.color.getHexString(),'101215');}
  }
    const g=new THREE.Group(),f=p.fixtures.find(f=>f.id==='sofa');furnishEightPlaceSofa(g,f,tools,m);for(let i=1;i<=8;i++)assert.ok(g.getObjectByName('owner-sofa-seat-'+i));
  }
});
test('schema39 upgrades only the active older session and preserves choices through sharing',()=>{
  assert.equal(STATE_VERSION,39);for(const key of LIVING_SEASONS_KEYS){assert.equal(DEFAULTS[key],true,key);assert.equal(decodeState('v=38&site=sternicza-11')[key],false,key);}
  const old=decodeState('v=38&site=sternicza-11&designStyle=hidden-bali');assert.equal(old.coldPlungeUse,'plunge');
  const adopted=migrateSavedState(old,38,{adoptLivingSeasons:true});assert.equal(adopted.ownerLivingUpgrade,true);assert.equal(adopted.coldPlungeUse,'shower');
  const state={...adopted,diningTableExtended:true,poolCoverClosed:true,garageDoorOpen:true,coldPlungeUse:'plunge',smartLightScene:'party',smartInteriorIntensity:38,winterSnow:false};
  const restored=decodeState(encodeState(state));for(const key of ['diningTableExtended','poolCoverClosed','garageDoorOpen','coldPlungeUse','smartLightScene','smartInteriorIntensity','winterSnow'])assert.equal(restored[key],state[key],key);
  assert.notEqual(houseModelKey(state),houseModelKey({...state,diningTableExtended:false}));
});
test('assembled floor preserves evidence of thirteen actual product models, eight sofa cushions and fourteen built dining chairs through batching',()=>{
  const previous=globalThis.document,ctx=new Proxy({},{get:()=>()=>{}});globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>ctx})};
  let model,finishes;const tools=modelTools();try{
  const p=plan('right-media',{diningTableExtended:true});finishes=interiorMaterials('hidden-bali',{svgMode:true});
  model=buildArchitecture(p,{showFurniture:true,showCeiling:true},tools,finishes);const d=model.root.userData.ownerLivingRender;
  assert.equal(d.sofaSeats,8);assert.equal(d.diningSeats,14);assert.equal(d.channels.length,13);
  for(const f of d.channels){assert.ok(f.meshes>=3,f.channel);assert.equal(f.color,'#f4f3ef');}
  assert.equal(d.electronics.length,3);assert.ok(d.electronics.every(f=>f.color==='#101215'));
  }finally{model?.dispose();finishes?.dispose();tools.dispose();if(previous===undefined)delete globalThis.document;else globalThis.document=previous;}
});
