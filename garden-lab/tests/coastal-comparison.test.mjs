import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {relativeLevel,gridHeight} from '../src/rail-scene.js';
import {getSiteProfile} from '../src/sites.js';
import {createStateModel} from '../src/state.js';
import {observerForPreset,analyzeVisibility,pointInPolygon} from '../src/geometry.js';
import {sunForSettings} from '../src/solar.js';
import {analyzeSunlight} from '../src/shade.js';
import {existingCanopyRecords} from '../src/existing-vegetation.js';

const read=key=>JSON.parse(readFileSync(new URL('../data/'+key+'.json',import.meta.url)));
const cases=[
  ['kaszubska-2a',29,{'202':[80.4,94.4],'250':[89.8,103.9]}],
  ['orla-1',21,{tram:[83.3,99.2]}],
  ['emilii-plater-43',28,{tram:[221.6,249.5]}],
];
test('an ideal reference line loses approximately 3 dB for each distance doubling',()=>{
  assert.ok(Math.abs(relativeLevel(25))<1e-8);
  assert.ok(Math.abs(relativeLevel(50)+3.0103)<.001);
  assert.ok(Math.abs(relativeLevel(100)+6.0206)<.001);
});
for(const [id,groups,expected] of cases){
  const d=read(id),rail=read(id+'-rail'),study=read(id+'-comparison');
  test(id+' track centre lines, terrain and source coverage stay registered',()=>{
    assert.equal(rail.siteId,id);assert.equal(study.id,id);
    assert.deepEqual(Object.keys(rail.metrics),Object.keys(expected));
    assert.equal(rail.terrain.z.length,rail.terrain.n*rail.terrain.rows);
    assert.ok(rail.terrain.z.every(v=>Number.isFinite(v)&&v> -100));
    assert.equal(gridHeight(rail,...rail.bounds.slice(0,2)),rail.terrain.z[0]);
    for(const [key,[parcel,garden]] of Object.entries(expected)){
      const metric=rail.metrics[key];
      assert.equal(metric.parcel,parcel);assert.equal(metric.garden,garden);
      const [gx,gy]=d.site.observers.garden;
      assert.deepEqual(metric.profile[0].slice(0,2),[gx,gy]);
      const [x,y]=metric.profile.at(-1);
      assert.ok(Math.abs(Math.hypot(x-gx,y-gy)-metric.garden)<.06);
      assert.ok(rail.tracks.some(t=>t.source===key&&t.xyz.some(([u,v])=>Math.hypot(x-u,y-v)<1.55)));
    }
    if(id==='kaszubska-2a'){
      assert.equal(rail.tracks.length,4);assert.equal(rail.city,undefined);
    }else{
      assert.deepEqual(Object.keys(rail.city).sort(),['DrogiLDWN','DrogiLN','TramwajLDWN','TramwajLN']);
      assert.equal(rail.city.DrogiLDWN.samples.front,id==='orla-1'?'55,0-59,9 dB':null);
      for(const band of Object.values(rail.city)){
        assert.equal(band.samples.garden,null);
        assert.ok(band.spans.every(([a,b,n,v])=>a>=0&&b>=0&&n>0&&v>=1&&v<=band.labels.length));
      }
    }
  });
  test(id+' published scenarios and June results agree with Garden Lab',()=>{
    const profile=getSiteProfile(id,d),model=createStateModel(profile);
    const s=model.sanitizeState({...model.DEFAULTS,hedgeRear:2.5,hedgeLeft:2.5,hedgeRight:2.5,hedgeFront:1.6,sunDate:'2026-06-21',sunMinutes:720});
    assert.equal(s.existingCanopyAnalysis,true);
    assert.equal(existingCanopyRecords(d).length,groups);
    assert.equal(study.canopies,groups);
    const noon=analyzeSunlight(s,d,sunForSettings(s,d));
    assert.equal(Math.round(noon.zones.pool.percent),study.sun['2026-06-21'].when[12][0]);
    const pool=observerForPreset('pool',s,d);
    assert.ok(pointInPolygon([pool.x,pool.y],d.site.boundary));
    const rays=analyzeVisibility(pool,s,d).rays.filter(r=>r.kind==='facade');
    assert.ok(Math.abs(100*rays.filter(r=>!r.visible).length/rays.length-study.privacy.pool.facades)<.006);
    const a=rail.area;
    assert.ok(a.plot>=a.rearGross&&a.rearGross>=a.rearOpen&&a.rearOpen>a.remaining&&a.remaining>a.gentleInside);
    for(const zone of [0,1,2]){
      assert.ok(study.scanSun['2026-06-21'].hours[zone]<=study.sun.works.hours[zone]);
      assert.ok(study.sun.works.hours[zone]<=study.sun.outsideOnly.hours[zone]);
      assert.ok(study.sun.outsideOnly.hours[zone]<=study.sun.noCrowns.hours[zone]);
    }
  });
}
