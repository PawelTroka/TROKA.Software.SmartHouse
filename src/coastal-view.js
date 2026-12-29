import {railNames,fadeColors,bandColors,relativeLevel} from './rail-scene.js?v=1.47.0';

const sites=[['kaszubska-2a','Kaszubska 2A'],['orla-1','Orla 1'],['emilii-plater-43','Emilii Plater 43']];
const $=id=>document.getElementById(id);
const load=async name=>{
  const res=await fetch(new URL('../data/'+name+'.json?v=1.47.0',import.meta.url));
  if(!res.ok)throw Error('Dataset unavailable');
  return res.json();
};
const choice=(key,label)=>`<option value="${key}">${label}</option>`;
const link=(id,name)=>`<a href="?site=${id}&amp;v=1.47.0&amp;rail=1">${name}</a>`;
const swatch=(c,text)=>`<span><i style="background:${c}"></i>${text}</span>`;

export function renderComparison(host,entries,id){
  host.innerHTML=`<details id="coastal-details">
    <summary>Compare three gardens <small>Sun · privacy · usable space · pools</small></summary>
    <p>Fixed study of the starting layouts, independent of your edits. All three use 2.5 m side and rear hedges, a 1.6 m front hedge and original ground levels. Times are local to Poland.</p>
    <div class="coastal-options">
      <label>Day<select id="coast-date">${[['06-21','21 June'],['05-01','1 May'],['08-15','15 August'],['09-21','21 September'],['12-21','21 December']].map(a=>choice(...a)).join('')}</select></label>
      <label>Sunlight on<select id="coast-zone">${['Pool','Terrace','Garden'].map((z,i)=>choice(i,z)).join('')}</select></label>
      <label>Vegetation test<select id="coast-trees">${choice('envelope','Garden Lab crowns')}${choice('scan','0.5 m laser cells')}${choice('works','Clear above pool and terrace · June')}${choice('outside','Keep outside cells only · June')}${choice('bare','All crowns off · June')}</select></label>
    </div>
    <p id="coast-context"></p><div id="coast-results" aria-live="polite"></div>
    <p>Sun hours average the lit fraction across the indicated area. Two hours with half the pool lit equal one full-sun hour. No weather correction. The laser cell test treats occupied half-metre cubes as opaque. The clearance test omits only cells vertically above the terrace and pool including its edging. Outside-only keeps cells beyond the parcel boundary. These are sensitivity tests. Tree rights, root zones and feasibility require a site survey. December uses seasonal leaf-off assumptions.</p>
    <p>Privacy is the percentage of sampled façade rays blocked from each viewpoint. Each house has five selected target buildings. Actual windows, views from other positions and foliage gaps vary. A high percentage can still leave a direct view.</p>
    <p>Crown overlap uses the original projected crowns and includes pool edging. Remaining ground deducts the terrace, pool and edging, plus the approximate pond and gazebo at Kaszubska. The gentler subset is at least 1 m inside the boundary with up to 10% local slope. Paths, planting and roots can further reduce that space.</p>
    <a href="./docs/coastal-1.47.md" target="_blank" rel="noopener">Calculation details and sources ↗</a>
  </details>`;
  function update(){
    const date=$('coast-date'),trees=$('coast-trees'),zone=+$('coast-zone').value;
    const bare=trees.value==='bare',works=trees.value==='works',outside=trees.value==='outside';
    date.disabled=bare||works||outside;
    if(date.disabled)date.value='06-21';
    const winter=date.value==='12-21';
    if(winter&&trees.value==='scan')trees.value='envelope';
    trees.querySelector('[value="scan"]').disabled=winter;
    const scan=trees.value==='scan';
    $('coast-context').textContent=works?'What if the two proposed footprints were open to the sky? The rest of the scan stays in place.':outside?'All vegetation cells inside the parcel are omitted, including overhanging branches from outside.':bare?'All scanned vegetation is omitted. The proposed screening hedges remain.':scan?'This cross-check uses the laser returns directly. Compare these results with the larger crown envelopes used in the 3D view.':winter?'Winter test with unknown species treated as leafless.':'The 3D simulator uses dense crown envelopes. Try the laser cell test to see what changes when gaps are resolved.';
    const rows=entries.map(({report:r,rail})=>{
      const daily=works?r.sun.works:outside?r.sun.outsideOnly:bare?r.sun.noCrowns:(scan?r.scanSun:r.sun)['2026-'+date.value];
      const privacy=works?r.worksPrivacy:outside?r.outsidePrivacy:bare||winter?r.withoutCrowns:scan?r.scanPrivacy:r.privacy;
      return {daily,privacy,area:rail.area,report:r,metrics:rail.metrics};
    });
    const row=(label,fn)=>`<tr><th scope="row">${label}</th>${rows.map(r=>`<td>${fn(r)}</td>`).join('')}</tr>`;
    const heading=title=>`<tr class="coast-sub"><th colspan="4">${title}</th></tr>`;
    const hours=[6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21];
    const format=v=>v.toFixed(1);
    $('coast-results').innerHTML=`<div class="coast-table"><table>
      <thead><tr><th>Starting designs</th>${sites.map(([s,label])=>`<th scope="col" ${s===id?'aria-current="true"':''}>${link(s,label)}</th>`).join('')}</tr></thead>
      <tbody>${heading('Direct sun · '+['pool','terrace','garden'][zone])}
      ${row('Equivalent hours',r=>format(r.daily.hours[zone])+' h')}
      ${row('After 16:00',r=>format(r.daily.after16[zone])+' h')}
      ${hours.map(h=>row(String(h).padStart(2,'0')+':00',r=>{
        const v=r.daily.when[h][zone];
        return `<span class="sun-fraction" style="--lit:${v}%">${v}%</span>`;
      })).join('')}
      ${heading('Façade rays screened')}
      ${['terrace','garden','pool','jacuzzi','sofa'].map((k,i)=>row(['Terrace','Garden','Pool','Jacuzzi','Living room'][i],r=>format(r.privacy[k].facades)+'%')).join('')}
      ${heading('Garden and pool · fixed geometry')}
      ${[['Plot','plot'],['Rear less buildings','rearOpen'],['Remaining','remaining'],['Gentler subset','gentleInside'],['Water','water']].map(([k,v])=>row(k,r=>format(r.area[v])+' m²')).join('')}
      ${row('Pool edge to plot',r=>r.report.coping.toFixed(2)+' m')}
      ${row('Pool grade change',r=>r.area.poolRelief.toFixed(2)+' m')}
      ${row('Crown overlap · pool',r=>Math.round(100*r.area.crownOverlap/r.area.copingArea)+'%')}
      ${row('Nearest rail to plot',r=>Math.min(...Object.values(r.metrics).map(m=>m.parcel)).toFixed(1)+' m')}
      </tbody></table></div>`;
  }
  host.addEventListener('change',update);update();host.hidden=false;
}

export async function mountCoastal({id,scene,resetOrbit}){
  const entries=await Promise.all(sites.map(async([key])=>({rail:await load(key+'-rail'),report:await load(key+'-comparison')})));
  const rail=entries.find(e=>e.rail.siteId===id).rail;
  const panel=$('rail-panel'),study=$('coastal-study'),params=new URLSearchParams(location.search);
  renderComparison(study,entries,id);
  const preset=params.get('trees');
  if(['works','scan','outside','bare'].includes(preset)){
    $('coast-trees').value=preset;$('coast-trees').dispatchEvent(new Event('change',{bubbles:true}));
  }
  const sources=rail.city?['tram']:['250','202'];
  const layers=[['relative','Relative rail level'],['none','Tracks only']];
  if(rail.city)layers.push(['TramwajLDWN','Tram · day/evening/night'],['TramwajLN','Tram · night'],['DrogiLDWN','Road · day/evening/night'],['DrogiLN','Road · night']);
  panel.innerHTML=`<div class="rail-heading"><button type="button" class="button" id="rail-open" aria-pressed="false">Rail &amp; noise · 3D</button>
    <span>${sources.map(k=>railNames[k]+' · '+rail.metrics[k].parcel.toFixed(1)+' m').join(' &nbsp; / &nbsp; ')} from plot</span></div>
    <div id="rail-tools" hidden><div class="coastal-options">
      <label>Track<select id="rail-track">${sources.map(k=>choice(k,railNames[k])).join('')}</select></label>
      <label>Map<select id="rail-layer">${layers.map(a=>choice(...a)).join('')}</select></label>
      <button class="button subtle" id="rail-fit">Recenter</button>
    </div>
    <div id="rail-metrics"></div><div class="rail-key" id="rail-key"></div>
    <p id="rail-note"></p>
    <details><summary>Ground profile to tracks</summary><div id="rail-terrain"></div><p>Elevation follows the bare ground between the garden viewpoint and selected track. Vertical scale is exaggerated. Track beds, intervening walls and sound transmission are unverified.</p></details>
    <details><summary>Sources and limits</summary><p>Track and street alignments from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors · ODbL</a>. Elevations from <a href="${rail.terrainUrl}" target="_blank" rel="noopener">GUGiK</a>. The dotted line runs from the fixed garden viewpoint to the nearest point on the selected track. Outer terrain is schematic and buildings beyond survey coverage are omitted.</p>
    <p>The relative map assumes an ideal long line source and 3 dB loss per distance doubling. Train length, speed, horns, braking, service frequency, wind, ground, buildings and barriers can change actual exposure. This view cannot estimate bedroom noise or peak levels.</p>
    <p>${rail.city?'<a href="https://arcg.is/0HSuW4" target="_blank" rel="noopener">GeoGdańsk strategic noise maps 2022–27 ↗</a> · Maps show long-term source-specific bands. Blank areas have no returned band.':'<a href="https://bip.skm.pkp.pl/c102/strategiczne-mapy-halasu" target="_blank" rel="noopener">PKP SKM mapping information ↗</a> · Detailed Sopot sheets are available by request. No official dB contour is assigned here.'}</p></details></div>`;
  panel.hidden=false;
  const btn=$('rail-open'),tools=$('rail-tools'),source=$('rail-track'),layer=$('rail-layer');
  if(sources.length===1)source.parentElement.hidden=true;
  if(sources.includes(params.get('track')))source.value=params.get('track');
  if(layers.some(([k])=>k===params.get('layer')))layer.value=params.get('layer');
  let active=false;
  function render(){
    const k=source.value,m=rail.metrics[k],l=layer.value,city=rail.city?.[l];
    const url=new URL(location.href);
    url.searchParams.delete('compare');url.searchParams.delete('trees');
    url.searchParams.set('rail','1');url.searchParams.set('track',k);url.searchParams.set('layer',l);
    history.replaceState(null,'',url);
    $('rail-metrics').innerHTML=['house','terrace','pool','garden'].map(x=>`<span>${x} <b>${m[x].toFixed(1)} m</b></span>`).join('');
    $('rail-key').innerHTML=city?city.labels.map((v,i)=>swatch(bandColors[i],v)).join(''):l==='relative'?
      ['<25 m','25–50 m','50–100 m','100–200 m','≥200 m'].map((v,i)=>swatch(fadeColors[i],v)).join(''):'';
    const sample=k=>city.samples[k]||'no mapped band';
    $('rail-note').textContent=city?`City noise map · garden ${sample('garden')} · front ${sample('front')} · pool ${sample('pool')}. Blank areas do not establish silence. Distances above refer to the tram.`:
      l==='relative'?`Garden ≈ ${relativeLevel(m.garden).toFixed(1)} dB relative to the same source at 25 m. Distance only, without barriers or traffic frequency. Actual sound level unknown.`:
      'Cyan marks the selected alignment. Distances use the fixed starting layout and track centrelines.';
    const heights=m.profile.map(p=>p[2]),lo=Math.floor(Math.min(...heights)),hi=Math.ceil(Math.max(...heights));
    const profile=heights.map((z,i)=>[12+(i/(heights.length-1))*476,62-48*(z-lo)/(hi-lo||1)].join(',')).join(' ');
    $('rail-terrain').innerHTML=`<svg viewBox="0 0 500 92" role="img" aria-label="Bare ground from garden to rail, elevation ${lo} to ${hi} metres"><polygon points="12,63 ${profile} 488,63" fill="#c9d7bb"/><polyline points="${profile}" stroke="#2a5b50" stroke-width="1.7" fill="none"/><g fill="#305548" font-size="11"><text x="12" y="80">Garden · ${heights[0].toFixed(1)} m</text><text x="250" text-anchor="middle" y="80">${m.garden.toFixed(1)} m across</text><text x="488" y="80" text-anchor="end">Track · ${heights.at(-1).toFixed(1)} m</text></g></svg>`;
    if(scene?.showRail)scene.showRail(rail,k,l);
    else $('rail-note').textContent+=' 3D is unavailable in this browser.';
  }
  function leave(){
    if(!active)return;
    const url=new URL(location.href);
    for(const key of ['rail','track','layer'])url.searchParams.delete(key);
    history.replaceState(null,'',url);
    active=false;tools.hidden=true;btn.setAttribute('aria-pressed','false');btn.textContent='Rail & noise · 3D';
    scene?.showRail?.(null);
  }
  function open(){
    resetOrbit();active=true;tools.hidden=false;btn.setAttribute('aria-pressed','true');btn.textContent='Return to garden';
    render();panel.scrollIntoView({block:'start',behavior:'instant'});
  }
  btn.onclick=()=>active?resetOrbit():open();
  source.onchange=layer.onchange=$('rail-fit').onclick=render;
  return {leave,openLink(){
    if(params.get('compare')==='coast'){$('coastal-details').open=true;study.scrollIntoView({block:'start'});}
    else if(params.get('rail')==='1')open();
  }};
}
