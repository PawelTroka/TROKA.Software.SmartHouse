import {
  terrainAt,
  gardenGroundAt,
  terraceGroundReference,
  hedgeSegments,
  frontHedgeLayout,
  boundaryAccessLayout,
  canopyBounds,
  terraceCover,
  jacuzziBounds,
  spaLevels,
  saunaOpaqueFaces,
  privacyStructures,
} from './geometry.js?v=1.47.0';
import {neighborhoodBounds} from './neighborhood.js?v=1.47.0';
import {gazeDirection} from './orientation.js?v=1.47.0';
import {localSunDirection} from './solar.js?v=1.47.0';
import {getSiteProfile} from './sites.js?v=1.47.0';
import {screeningTreeVolumes} from './screening-trees.js?v=1.47.0';
import {existingCanopyVolumes} from './existing-vegetation.js?v=1.47.0';
import {treePlanMarkup, treeSectionMarkup, crownSliceInterval} from './tree-drawing.js?v=1.47.0';
import {gardenProgram, poolBounds} from './garden-program.js?v=1.47.0';
import {terraceStairs,gardenFurniture} from './layout.js?v=1.47.0';
import {resortTerraceLayout} from './resort-garden.js?v=1.47.0';
import {getDesignStyle} from './design-styles.js?v=1.47.0';
import {gardenDimensions, dimensionsForScope, nearbyDimensionBuildings, dimensionPlanMarkup, dimensionScheduleMarkup, formatDimension} from './dimensions.js?v=1.47.0';

import {garagePlanFrame} from './garage-ramp.js?v=1.47.0';
import {boundaryFenceLayout,boundaryPlanMarkup} from './boundary-fence.js?v=1.47.0';
import {jacuzziCoverLayout} from './spa-covers.js?v=1.47.0';
import {excludedContextParcels} from './site-context.js?v=1.47.0';

const C = {
  paper: '#f5f3ec', ink: '#24382e', muted: '#6c766c', line: '#d6dbd0',
  land: '#e3e9da', hedge: '#4b7151', hedgeDark: '#31513a', stone: '#e5dac6',
  roof: '#797f78', water: '#6faeae', waterLight: '#b5d5cf', target: '#c8a89a',
  targetStroke: '#a7816f', context: '#deddd5', ray: '#b55d42', clear: '#3b785a',
  observer: '#e3a958', existing: '#91988b', soil: '#c0ae8c',
};
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const number = (v, fallback = 0) => Number.isFinite(Number(v)) ? Number(v) : fallback;
const fmt = (v, digits = 1) => Number.isFinite(v) ? v.toFixed(digits) : '—';
const distance = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Exact continuous route and stone joints, shared with the landscape meshes. */
export function gardenPathPlanMarkup(data,settings,{X,Y,scale,subtle=false}){
  const network=gardenFurniture(data,settings).pathNetwork;if(!network)return '';
  const polygon=ring=>ring.map(p=>`${X(p[0]).toFixed(2)},${Y(p[1]).toFixed(2)}`).join(' ');
  const base=network.segments.map(p=>`<polygon points="${polygon(p.footprint)}" fill="#c3b8a3"/>`).join('');
  const stone=network.pavers.map(p=>`<polygon points="${polygon(p.footprint)}" fill="#e6ddca" stroke="#b1a58e" stroke-width=".3"/>`).join('');
  const planting=network.planting.map(p=>`<rect x="${X(p.x)}" y="${Y(p.y)}" width="${p.width*scale}" height="${p.length*scale}" rx="${.08*scale}" fill="#718363"/>`).join('');
  const lights=network.lights.map(p=>`<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${Math.max(1,.09*scale)}" fill="#9a805b"><title>Shielded warm route light · ${esc(p.destination)}</title></circle>`).join('');
  return `<g data-garden-path-network="${network.id}" opacity="${subtle?.48:1}" pointer-events="none">${base}${stone}${planting}${lights}</g>`;
}

/** Movable pieces use the same positions as the rendered garden. */
export function resortFurniturePlanMarkup(data,settings,{X,Y,scale}){
  const style=getDesignStyle(settings.designStyle);
  if(style.id==='current')return '';
  const terrace=data.site.terrace,depth=number(settings.terraceDepth,terrace.depth);
  const stairs=terraceStairs(terrace,depth,terraceGroundReference(settings,data).drop,settings,data);
  const tub=jacuzziBounds(settings,data),garden=gardenFurniture(data,settings);
  const composition=tub?resortTerraceLayout(data,settings,tub,stairs):{items:[]};
  const pieces=[...(garden.resort?.pads||[]).map(p=>({...p,kind:'deck'})),...(garden.resort?.beds||[]).map(p=>({...p,kind:'planting bed'})),...composition.items,...(garden.resort?.items||[])];
  if(settings.removeGarage!==false&&garden.diningVisible!==false&&garden.dining)pieces.push({...garden.dining,id:'garden-dining',kind:'dining'});
  const p=style.palette;
  const markup=pieces.map(piece=>{
    const {id,kind,x,y,width,length}=piece;
    if(![x,y,width,length].every(Number.isFinite)||width<=0||length<=0)return '';
    const title=`${kind.replaceAll('-',' ')} · ${fmt(width,2)} × ${fmt(length,2)} m`;
    if(kind==='planter')return `<g data-design-furniture="${esc(id)}"><title>${esc(title)}</title><circle cx="${X(x+width/2)}" cy="${Y(y+length/2)}" r="${Math.min(width,length)*scale/2}" fill="#778568" stroke="${p.wood}" stroke-width="1"/></g>`;
    const surface=kind==='planting bed'?'#788565':kind==='deck'?p.surface:kind==='table'||kind==='dining'?p.wood:p.fabric;
    const inner=kind==='dining'?`<rect x="${X(x+width*.18)}" y="${Y(y+length*.25)}" width="${width*scale*.64}" height="${length*scale*.5}" rx="${scale*.12}" fill="${p.surface}" stroke="${p.frame}" stroke-width=".7"/>`:'';
    return `<g data-design-furniture="${esc(id)}"><title>${esc(title)}</title><rect x="${X(x)}" y="${Y(y)}" width="${width*scale}" height="${length*scale}" rx="${scale*.09}" fill="${surface}" fill-opacity=".92" stroke="${p.frame}" stroke-width=".8"/>${inner}</g>`;
  }).join('');
  return `<g data-resort-plan="${style.id}" pointer-events="none">${markup}</g>`;
}

function pointInPolygon(point, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a[1] > point[1]) !== (b[1] > point[1]) &&
        point[0] < (b[0] - a[0]) * (point[1] - a[1]) / (b[1] - a[1]) + a[0]) inside = !inside;
  }
  return inside;
}

function centroid(polygon) {
  const p = polygon.length > 2 && distance(polygon[0], polygon.at(-1)) < 1e-6 ? polygon.slice(0, -1) : polygon;
  return p.reduce((s, v) => [s[0] + v[0] / p.length, s[1] + v[1] / p.length], [0, 0]);
}

/** Shared plan marks for the proposed spa, used by both privacy and shade maps. */
export function spaPlanMarkup(program,{X,Y,scale,labels=true,subtle=false}) {
  if(!program?.active)return '';
  const poly=points=>points.map(p=>`${X(p[0]).toFixed(2)},${Y(p[1]).toFixed(2)}`).join(' ');
  const rect=(r,attrs='')=>`<rect x="${X(r.x)}" y="${Y(r.y)}" width="${r.width*scale}" height="${r.length*scale}" ${attrs}/>`;
  const text=(label,x,y,fill=C.ink,size=9)=>`<text x="${X(x)}" y="${Y(y)}" text-anchor="middle" fill="${fill}" font-size="${size}" font-weight="650" paint-order="stroke" stroke="${C.paper}" stroke-width="2">${esc(label)}</text>`;
  const {sauna:s,firepit:f,coldPlunge:c}=program;
  const sauna=s?`<g data-spa-object="sauna">${(s.entrySteps||[]).map(step=>`<polygon data-spa-object="sauna-step" points="${poly(step.footprint)}" fill="#c9b391" stroke="#9c8769" stroke-width=".7"/>`).join('')}<polygon points="${poly(s.footprint)}" fill="#9d8065" fill-opacity="${subtle ? .4 : .85}" stroke="#634b39" stroke-width="1.4"/>${(s.benches||[]).map(b=>rect(b,'fill="#d2b594" fill-opacity=".8"')).join('')}${(s.glazing||[]).map(({a,b})=>`<line x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}" stroke="#6aa8a4" stroke-width="3"/>`).join('')}${labels?text('SAUNA · 6',s.x+s.width*.43,s.y+s.length*.62):''}</g>`:'';
  const pit=f?`<g data-spa-object="firepit">${rect(f,`rx="${.12*scale}" fill="#c9ba9e" fill-opacity="${subtle ? .15 : .8}" stroke="#968267" stroke-width="1.4"`)}${(f.seats||[]).map(b=>rect(b,'fill="#a99272" stroke="#7f705c" stroke-width=".6"')).join('')}${(f.steps||[]).map(step=>rect(step,'fill="none" stroke="#7f705c" stroke-width=".7"')).join('')}<circle cx="${X(f.x+f.width/2)}" cy="${Y(f.y+f.length*.58)}" r="${.45*scale}" fill="#8c5940" stroke="#d3a36d" stroke-width="1.4"/>${labels?text(`FIREPIT −${fmt(f.depth,2)} m`,f.x+f.width/2,f.y+f.length+.65,C.ink,8.5):''}</g>`:'';
  const rinse=c?.kind==='shower'?`<g data-spa-object="outdoor-shower">${rect(c.surroundBounds,'fill="#d5c8b1" stroke="#a99a80" stroke-width=".7"')}<circle cx="${X(c.shower.x)}" cy="${Y(c.shower.y-.45)}" r="${.115*scale}" fill="#647574"/>${labels?text('RINSE STATION',c.x+c.width/2,c.y+c.length+.6,C.ink,8):''}</g>`:'';
  const plunge=c&&c.kind!=='shower'?`<g data-spa-object="cold-plunge" data-sunken="${c.sunken===true}">${(c.steps||[]).map(step=>rect(step,'data-spa-object="plunge-step" fill="#c9b391" stroke="#9c8769" stroke-width=".7"')).join('')}${c.sunken?rect(c.surroundBounds,'fill="#d5c8b1" stroke="#a99a80" stroke-width=".7"'):''}${rect(c,`rx="${.18*scale}" fill="#6b9a9e" fill-opacity="${subtle ? .2 : .9}" stroke="#48757b" stroke-width="2"`)}${labels?text(c.sunken?'SUNKEN PLUNGE':'COLD PLUNGE',c.x+c.width/2,c.y+c.length+.6,C.ink,8):''}</g>`:'';
  return subtle?`<g pointer-events="none">${sauna+pit+rinse+plunge}</g>`:sauna+pit+rinse+plunge;
}

/** Top-down projections of actual opaque members, shared by both plan maps. */
export function spaCoverPlanMarkup(settings,data,{X,Y,scale,subtle=false}){
  const levels=spaLevels(settings,data),covers=[jacuzziCoverLayout(jacuzziBounds(settings,data),settings),levels.coldPlunge?.cover,levels.pool?.cover].filter(Boolean);
  const color=getDesignStyle(settings.designStyle).palette.surface||C.stone;
  return covers.map(cover=>`<g data-spa-cover="${esc(cover.id)}" data-cover-closed="${cover.closed}" data-cover-storage="concealed" pointer-events="none">${cover.panels.filter(panel=>panel.visible).sort((a,b)=>a.topZ-b.topZ).map(panel=>{const r=panel.exposedBounds;return `<rect x="${X(r.x)}" y="${Y(r.y)}" width="${r.width*scale}" height="${r.length*scale}" fill="${color}" fill-opacity="${subtle?.7:1}" stroke="#827964" stroke-width=".7"><title>${esc(cover.id==='jacuzzi-cover'?'Jacuzzi sliding cover':cover.id==='pool-cover'?'Pool sliding cover':'Cold plunge sliding cover')} · closed</title></rect>`;}).join('')}</g>`).join('');
}

/** Top-down projections of actual opaque members, shared by both plan maps. */
export function privacyPlanMarkup(structures,{X,Y,scale,labels=true,subtle=false}) {
  if(!structures?.boxes?.length)return '';
  const palette={post:'#34453d',beam:'#937251',lattice:'#ab8964',foliage:'#4b7151',screen:'#c8b894'};
  const members=[...structures.boxes].sort((a,b)=>a.z1-b.z1).map(b=>
    `<rect data-privacy-part="${esc(b.part)}" x="${X(b.x0)}" y="${Y(b.y0)}" width="${(b.x1-b.x0)*scale}" height="${(b.y1-b.y0)*scale}" fill="${palette[b.part]||palette.beam}" fill-opacity="${subtle?.55:.92}"><title>${esc(b.label||b.id)}</title></rect>`
  ).join('');
  const outlines=(structures.footprints||[]).map(f=>
    `<rect data-privacy-footprint="${esc(f.id)}" x="${X(f.x)}" y="${Y(f.y)}" width="${f.width*scale}" height="${f.length*scale}" fill="none" stroke="#7d694e" stroke-width="1" stroke-dasharray="3 3"/>${labels?`<text x="${X(f.x+f.width/2)}" y="${Y(f.y+f.length/2)}" text-anchor="middle" fill="${C.ink}" font-size="9" font-weight="650" paint-order="stroke" stroke="${C.paper}" stroke-width="2.5">${esc(f.label)}</text>`:''}`
  ).join('');
  return `<g data-privacy-plan="true" pointer-events="none">${members}${outlines}</g>`;
}

/** Balcony plan keeps the terrace below legible, with actual support positions. */
export function terraceCoverPlanMarkup(cover,{X,Y,scale,labels=true,subtle=false}) {
  if(!cover?.enabled)return '';
  const b=cover.bounds,rect=(box,attributes)=>`<rect data-cover-id="${esc(box.id)}" data-terrace-cover-part="${esc(box.part)}" x="${X(box.x0)}" y="${Y(box.y0)}" width="${(box.x1-box.x0)*scale}" height="${(box.y1-box.y0)*scale}" ${attributes}><title>${esc(box.label)}</title></rect>`;
  if(cover.type==='canopy')return cover.boxes.filter(box=>box.part==='outrigger'||box.part==='post').map(box=>rect(box,
    box.part==='post'?'fill="#3d4c42" stroke="#fffdf5" stroke-width=".4"':'fill="#876c4b" fill-opacity=".55"')).join('');
  const slab=cover.boxes.find(box=>box.part==='slab');
  const structure=cover.boxes.filter(box=>box.part==='beam'||box.part==='post').map(box=>rect(box,
    box.part==='post'?'fill="#3d4c42" stroke="#fffdf5" stroke-width=".5"':'fill="none" stroke="#8a7559" stroke-width=".8" stroke-dasharray="3 2"')).join('');
  const guards=cover.boxes.filter(box=>['rail','rail-post','glass'].includes(box.part)).map(box=>rect(box,
    box.part==='glass'?'fill="#6ca4a5" fill-opacity=".22" stroke="#6ca4a5" stroke-width=".5"':'fill="#506257"')).join('');
  const access=(cover.accesses??(cover.access?[cover.access]:[])).map(door=>{
    const a=door.a??[door.x-door.width/2,door.y],b=door.b??[door.x+door.width/2,door.y];
    const label=door.label?door.label+' balcony door':'Proposed first-floor access door';
    return `<line data-terrace-cover-access="proposed" data-door="${esc(door.id??'centre')}" x1="${X(a[0])}" y1="${Y(a[1])}" x2="${X(b[0])}" y2="${Y(b[1])}" stroke="${door.fitsDeck===false?'#bb4b39':'#8bb7b3'}" stroke-width="3"><title>${esc(label)}${door.fitsDeck===false?' · incomplete deck landing':''}</title></line>`;
  }).join('');
  const label=labels?`<text x="${X((b.x0+b.x1)/2)}" y="${Y((b.y0+b.y1)/2)}" text-anchor="middle" fill="${C.ink}" font-size="9" font-weight="650" paint-order="stroke" stroke="${C.paper}" stroke-width="2.5">BALCONY · FIRST FLOOR</text>`:'';
  return `<g data-terrace-cover-plan="balcony" pointer-events="none">${slab?rect(slab,`fill="#a5b6a9" fill-opacity="${subtle?.07:.16}" stroke="#536e5d" stroke-width="1.3"`):''}${structure}${guards}${access}${label}</g>`;
}

function footprintBounds(polygon) {
  return {
    minX: Math.min(...polygon.map(p => p[0])), maxX: Math.max(...polygon.map(p => p[0])),
    minY: Math.min(...polygon.map(p => p[1])), maxY: Math.max(...polygon.map(p => p[1])),
  };
}

/** Proposed basement outline is legible through the house in the site plan. */
export function basementGaragePlanMarkup(frame,{X,Y,scale,labels=true}) {
  if(!frame?.enabled)return '';
  const points=ring=>ring.map(p=>`${X(p[0]).toFixed(2)},${Y(p[1]).toFixed(2)}`).join(' ');
  const entry=[(frame.gate.a[0]+frame.gate.b[0])/2,(frame.gate.a[1]+frame.gate.b[1])/2];
  const room=centroid(frame.roomFootprint),ramp=centroid(frame.clearFootprint);
  return `<g data-basement-garage-plan="true" pointer-events="none">
    <polygon points="${points(frame.outerFootprint)}" fill="#a69f90" stroke="#625f55" stroke-width="1"/>
    <polygon points="${points(frame.clearFootprint)}" fill="#c7c9c0" stroke="#8c9387" stroke-width=".8"/>
    <polygon data-basement-room="true" points="${points(frame.roomFootprint)}" fill="#d9dfd3" fill-opacity=".35" stroke="#e9eee3" stroke-width="1.4" stroke-dasharray="4 3"/>
    <path d="M${X(entry[0])} ${Y(entry[1]+.7)} L${X(ramp[0])} ${Y(ramp[1])}" fill="none" stroke="#36554b" stroke-width="1.4"/>
    <path d="M${X(ramp[0]-.25)} ${Y(ramp[1]-.45)} L${X(ramp[0])} ${Y(ramp[1])} L${X(ramp[0]+.25)} ${Y(ramp[1]-.45)}" fill="none" stroke="#36554b" stroke-width="1.4"/>
    ${labels?`<text x="${X(ramp[0])}" y="${Y(ramp[1]+.8)}" text-anchor="middle" font-size="8.5" fill="#30483d" font-weight="650" paint-order="stroke" stroke="#e7e9df" stroke-width="2">RAMP · ${fmt(frame.clearWidth,1)} m clear</text><text x="${X(room[0])}" y="${Y(room[1])}" text-anchor="middle" font-size="8" fill="#fffdf5" font-weight="650" paint-order="stroke" stroke="#5d6961" stroke-width="2">BASEMENT BAY</text>`:''}
    <title>${fmt(frame.frontRun,2)} m outside approach; ${fmt(frame.insideRun,2)} m continuation inside the house. Proposed basement conversion.</title>
  </g>`;
}

function criticalRay(data, analysis) {
  const rays = analysis?.rays || [];
  const legacySite = !data.site.id || data.site.id === 'sternicza-11';
  const nearest = legacySite ? data.buildings.find(b => /PCK\s*3/i.test(b.label)) : null;
  const candidates = rays.filter(r => r.screen && (!nearest || r.blockId === nearest.id) && r.kind !== 'facade');
  if (candidates.length) {
    const meaningful = candidates.filter(r => r.blockedBy !== 'building');
    return (meaningful.length ? meaningful : candidates).reduce((best, r) =>
      !best || r.screen.requiredHeight > best.screen.requiredHeight ? r : best, null);
  }
  return analysis?.criticalRay || rays.filter(r => r.screen).reduce((best, r) =>
    !best || r.screen.requiredHeight > best.screen.requiredHeight ? r : best, null);
}

export function planLayout(scope, data, container, drawingFrame=false) {
  const plot = getSiteProfile(data.site.id || 'sternicza-11', data).bounds;
  let bounds = {minX: plot.minX - 3.5, maxX: plot.maxX + 4.2, minY: plot.minY - 4.2, maxY: plot.maxY + 4.2};
  if(scope==='detail')bounds={minX:plot.minX-1.3,maxX:plot.maxX+1.3,minY:data.site.rearMidpoint[1]-1.1,maxY:plot.maxY+1.5};
  if (scope === 'context' && data.neighborhood?.bounds) bounds=neighborhoodBounds(data);
  else if (scope === 'context') {
    const points = [...data.site.boundary, ...nearbyDimensionBuildings(data).flatMap(b => b.footprint)];
    bounds = {
      minX: Math.min(...points.map(p => p[0])) - 6,
      maxX: Math.max(...points.map(p => p[0])) + 6,
      minY: Math.min(...points.map(p => p[1])) - 8,
      maxY: Math.max(...points.map(p => p[1])) + 8,
    };
  }
  // Match the available panel instead of shrinking a thousand-pixel drawing.
  // Coordinates still share one metres-to-pixels factor in both directions.
  const W = Math.max(280, Math.min(960, container.clientWidth || 720));
  const H = Math.max(230, (container.clientHeight || 480) - (drawingFrame?0:(W < 500 ? 96 : 78)));
  const padding = scope==='detail'?18:W < 500 ? 28 : 34;
  const scale = Math.min((W - padding * 2) / (bounds.maxX - bounds.minX), (H - padding * 2) / (bounds.maxY - bounds.minY));
  const left = (W - scale * (bounds.maxX - bounds.minX)) / 2;
  const top = (H - scale * (bounds.maxY - bounds.minY)) / 2;
  return {
    W, H, scale, bounds,
    X: x => left + (x - bounds.minX) * scale,
    Y: y => top + (y - bounds.minY) * scale,
    world: (x, y) => [bounds.minX + (x - left) / scale, bounds.minY + (y - top) / scale],
  };
}

/** Render an interactive, metrically scaled plan. Source coordinates remain unmodified. */
export function renderPlan(container, data, settings, observer, analysis, onPick, options = {}, measuredFrame=null) {
  const scope = ['detail','garden','context'].includes(container.dataset.mapScope)?container.dataset.mapScope:settings.showDimensions!==false?'detail':'garden';
  const measured=settings.showDimensions!==false,stacked=(container.clientWidth||760)<720;
  const frame=measuredFrame||{clientWidth:(container.clientWidth||760)-(measured&&!stacked?292:26),clientHeight:measured&&stacked?360:Math.max(300,(container.clientHeight||480)-100)};
  const l = planLayout(scope, data, frame,true), {X, Y, scale, W, H} = l;
  const treeVolumes = screeningTreeVolumes(settings, data);
  const trees = treePlanMarkup(existingCanopyVolumes({...settings,existingCanopyAnalysis:true},data),{X,Y,scale,labels:false,subtle:true})+treePlanMarkup(treeVolumes, {X, Y, scale, selectedTreeId: options.selectedTreeId, interactive: true,labels:!measured});
  const site = data.site;
  const profile = getSiteProfile(site.id || 'sternicza-11', data), plot = profile.bounds;
  const middleX = (plot.minX + plot.maxX) / 2;
  const frontage = number(site.frontage, plot.maxX - plot.minX);
  const depth = number(site.depth, plot.maxY - plot.minY);
  const house = footprintBounds(site.house.footprint);
  const setback = number(site.frontSetback, house.minY - plot.minY);
  const rearY = site.rearMidpoint[1];
  const terrace = {...site.terrace, depth: number(settings.terraceDepth, site.terrace.depth)};
  const pool = poolBounds(settings,data);
  const program = gardenProgram(settings,data);
  const privacy = privacyStructures(settings,data);
  const cover = terraceCover(settings,data);
  const basement = garagePlanFrame(settings,data);
  const ray = criticalRay(data, analysis);
  const polys = points => points.map(p => `${X(p[0]).toFixed(2)},${Y(p[1]).toFixed(2)}`).join(' ');
  const rect = (x, y, w, h, attributes = '') => `<rect x="${X(x)}" y="${Y(y)}" width="${w * scale}" height="${h * scale}" ${attributes}/>`;
  const label = (text, x, y, opts = '') => `<text x="${X(x)}" y="${Y(y)}" text-anchor="middle" ${opts}>${esc(text)}</text>`;
  const mapped = data.buildings.filter(b => b.footprint?.length && b.kind !== 'house' && b.kind !== 'garage');
  const nearby = mapped.map(b => {
    if (b.id === site.house.id || b.id === site.garage?.id) return '';
    const c = centroid(b.footprint), isTarget = b.kind === 'target';
    return `<polygon points="${polys(b.footprint)}" fill="${isTarget ? C.target : C.context}" stroke="${isTarget ? C.targetStroke : '#c3c7be'}" stroke-width="1.2"/>` +
      (scope === 'context' && isTarget && !measured ? label(b.label.replace(' apartment block',' block').replace(' continuation',' cont.'), c[0], c[1], `font-size="${W < 500 ? 10 : 12}" fill="${C.ink}" font-weight="600"`) : '');
  }).join('');

  const hedges = hedgeSegments(settings, data).filter(h => h.height > 0 && (h.topA > h.baseA || h.topB > h.baseB)).map(h =>
    `<line data-hedge-side="${h.side}" x1="${X(h.a[0])}" y1="${Y(h.a[1])}" x2="${X(h.b[0])}" y2="${Y(h.b[1])}" stroke="${C.hedge}" stroke-width="${Math.max(scope === 'garden' ? 4 : 2, scale * .65)}" stroke-linecap="${h.side==='front'?'butt':'square'}"/>`
  ).join('');
  const front=frontHedgeLayout(settings,data);
  const access=[...front.openings,...boundaryAccessLayout(settings,data)];
  const frontOpenings=access.map(g=>`<line data-front-opening="${g.id}" x1="${X(g.a[0])}" y1="${Y(g.a[1])}" x2="${X(g.b[0])}" y2="${Y(g.b[1])}" stroke="#a58d6a" stroke-width="1.2" stroke-dasharray="3 3"><title>${esc(g.label)}: ${fmt(g.width,2)} m · no opaque gate in this model</title></line>`).join('');
  const mappedRoads=data.neighborhood?.roads?.filter(r=>r.footprint?.length>=3)||[];
  const contextParcels=excludedContextParcels(data).map(parcel=>`<polygon data-context-parcel="${esc(parcel.id)}" points="${polys(parcel.boundary)}" fill="#d5b78f" fill-opacity=".3" stroke="#9b7955" stroke-width="1.2" stroke-dasharray="3 3"><title>${esc(parcel.label||parcel.id)} · separate parcel, excluded from plot area and budget; sale inclusion and access rights unverified</title></polygon>`).join('');
  const roadMarkup=mappedRoads.map(road=>`<polygon points="${polys(road.footprint)}" fill="#dfdfd6" stroke="#caccc3" stroke-width=".6"/>${road.labelPosition?label(road.label,...road.labelPosition,'font-size="9" fill="#5f685e"'):''}`).join('');
  const detail = scope !== 'context';
  const compact = scale < 10;
  const {drop:terraceDrop} = terraceGroundReference(settings,data);
  const steps = terraceStairs(terrace,terrace.depth,terraceDrop,settings,data);
  const jacuzzi = jacuzziBounds(settings, data);
  const jacuzziX = jacuzzi?.x0, jacuzziY = jacuzzi?.y0;
  const canopy = settings.canopyEnabled&&cover.type!=='balcony' ? canopyBounds(settings, data) : null;
  const yaw = number(settings.lookYaw);
  const coneRadius = detail ? 4.5 : 7;
  const coneHalf = 32;
  const cone = [
    [observer.x, observer.y],
    ...[yaw - coneHalf, yaw + coneHalf].map(angle => {
      const direction = gazeDirection(angle);
      return [observer.x + direction[0] * coneRadius, observer.y + direction[1] * coneRadius];
    }),
  ];
  const north = localSunDirection(0, 0, data), compassX = W - 34, compassY = 48;
  const compass = `<g aria-label="True north"><circle cx="${compassX}" cy="${compassY}" r="23" fill="#fffdf5" fill-opacity=".94" stroke="${C.line}"/><line x1="${compassX}" y1="${compassY}" x2="${compassX + north[0] * 18}" y2="${compassY + north[1] * 18}" stroke="${C.ink}" stroke-width="2"/><text x="${compassX + north[0] * 31}" y="${compassY + north[1] * 31 + 3}" text-anchor="middle" font-size="11" font-weight="700">N</text></g>`;
  const roofDetail = detail ? `
    <path d="M${X((house.minX + house.maxX) / 2)} ${Y(house.minY)} L${X((house.minX + house.maxX) / 2)} ${Y(house.maxY)}" stroke="#f2eee5" stroke-width="1.2" opacity=".65"/>
    ${!measured?label(compact ? 'House' : 'MAIN HOUSE', (house.minX + house.maxX) / 2, house.minY + 3.1, `font-size="${compact ? 11 : 14}" font-weight="650" fill="#fffdf6"`):''}
    ${!compact&&!measured ? label('mapped footprint', (house.minX + house.maxX) / 2, house.minY + 4.4, 'font-size="11" fill="#e7ede6"') : ''}` : !measured?label('House', ...centroid(site.house.footprint), 'font-size="10" fill="#fffdf6"'):'';
  const garage = site.garage && !settings.removeGarage ? `<polygon points="${polys(site.garage.footprint)}" fill="#a7a393" stroke="#8b8a7b"/>${detail ? label(compact ? 'Garage' : 'EXISTING GARAGE', ...centroid(site.garage.footprint), 'font-size="10" fill="#fffdf6"') : ''}` : '';
  const rays = ray ? `<line x1="${X(observer.x)}" y1="${Y(observer.y)}" x2="${X(ray.target[0])}" y2="${Y(ray.target[1])}" stroke="${ray.visible ? C.ray : C.clear}" stroke-width="2" stroke-dasharray="6 5" opacity=".9"/>` +
    (ray.screen ? `<circle cx="${X(ray.screen.x)}" cy="${Y(ray.screen.y)}" r="5" fill="${C.paper}" stroke="${ray.visible ? C.ray : C.clear}" stroke-width="2"/>` : '') : '';
  const sideY = scope==='detail'?rearY-.65:rearY + Math.max(1.5, (plot.maxY - rearY) * .3);
  const scalebar = detail ? 5 : 20;
  const dimensionRecords=measured?dimensionsForScope(gardenDimensions(settings,data),scope):[];
  // Orthophoto traces are reference marks only. They have no surveyed height.
  const traces=site.gardenTraces;
  const gardenTraces=traces?[['pond','Pond','#45858c'],['gazebo','Gazebo','#956a3d']].map(([key,name,color])=>{
    const points=traces[key];
    if(!points?.length)return '';
    const center=points.slice(1).reduce(([x,y],[u,v])=>[x+u,y+v],[0,0]).map(v=>v/(points.length-1));
    return `<g data-garden-trace="${key}"><title>${name} · ${esc(traces.source)}</title>
      <polygon points="${polys(points)}" fill="${color}" fill-opacity=".18" stroke="${color}" stroke-width="1.4" stroke-dasharray="4 3"/>
      ${detail&&!measured?label('≈ '+name,...center,'font-size="10"'):''}</g>`;
  }).join(''):'';
  const objectDimensions=dimensionPlanMarkup(dimensionRecords,{X,Y,scale,keyed:true,numericKeys:true,viewport:{width:W,height:H}});
  const xScale = 38, yScale = H - 32;
  const svg = `
    <svg class="diagram-plan-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" style="width:100%;height:100%;min-height:0;display:block;touch-action:manipulation;${options.placingTree ? 'cursor:crosshair;' : ''}" tabindex="0" role="group" aria-roledescription="interactive site plan" aria-label="${esc(`Mapped site plan for ${profile.label}. Click the plot to place ${options.placingTree ? 'the selected tree' : 'a viewpoint'}. Arrow keys move ${options.placingTree ? 'the selected tree' : 'the viewpoint'} by half a metre. Top is ${site.planTopLabel||'the street side'}, bottom is the rear garden toward ${profile.rearBearingLabel}.`)}">
      <title>${esc(profile.label)} — mapped plot and proposed garden</title>
      <desc>Plot approximately ${fmt(frontage, 2)} by ${fmt(depth, 2)} metres. House begins approximately ${fmt(setback)} metres from the ${esc(site.planTopLabel||'street-side parcel boundary')}. Proposed terrace, jacuzzi, pool${program.active?', six-person sauna, sunken firepit and cold plunge':''} are design assumptions. Green lines show hedge screen planes. Dashed line is one sampled sightline.</desc>
      <defs><clipPath id="plan-clip"><rect width="${W}" height="${H}"/></clipPath><marker id="plan-tick" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto"><path d="M4 0V8" stroke="${C.muted}"/></marker></defs>
      <rect width="${W}" height="${H}" fill="${C.paper}"/>
      <g clip-path="url(#plan-clip)" font-family="Inter,system-ui,sans-serif" font-size="14" fill="${C.ink}">
        ${mappedRoads.length?roadMarkup:rect(l.bounds.minX - 5, plot.minY - 6, l.bounds.maxX - l.bounds.minX + 10, 5.8, `fill="#dfdfd6"`)}
        ${nearby}
        ${contextParcels}
        <polygon points="${polys(site.boundary)}" fill="${C.land}" stroke="${C.muted}" stroke-width="1.4" stroke-dasharray="4 3"/>
        <polygon points="${polys(site.house.footprint)}" fill="${C.roof}" stroke="#696f69"/>
        ${roofDetail}
        ${basementGaragePlanMarkup(basement,{X,Y,scale,labels:detail})}
        ${rect(terrace.x, rearY, terrace.width, terrace.depth, `fill="${C.stone}" stroke="#c9bda5" stroke-width="1.2"`)}
        ${program.active?Array.from({length:steps.count},(_,i)=>rect(steps.x,steps.y+i*.29,steps.width,.29,'fill="#d2c5ad" stroke="#b4a78e" stroke-width=".6"')).join(''):rect(terrace.x, rearY + terrace.depth, terrace.width, .42, 'fill="#d2c5ad"')}
        ${jacuzzi ? rect(jacuzziX, jacuzziY, jacuzzi.x1 - jacuzzi.x0, jacuzzi.y1 - jacuzzi.y0, `rx="2" fill="${C.waterLight}" stroke="#f8f4e9" stroke-width="${detail ? 2 : 1}"`) : ''}
        ${program.active&&jacuzzi?`<line x1="${X(jacuzzi.x0)}" y1="${Y(jacuzzi.y1)}" x2="${X(jacuzzi.x1)}" y2="${Y(jacuzzi.y1)}" stroke="#46898b" stroke-width="2.4"/>${detail&&!measured?label('EDGE SPA',jacuzzi.x0+jacuzzi.width/2,jacuzzi.y0+jacuzzi.length/2,'font-size="8" fill="#3b7778"'):''}`:''}
        ${detail&&!measured ? label(compact ? 'Terrace' : 'TERRACE', terrace.x + terrace.width - 2.7, rearY + 2.45, `font-size="${compact ? 9 : 12}" fill="#746c59"`) : ''}
        ${pool ? rect(pool.x, pool.y, pool.width, pool.length, `rx="2" fill="${C.water}" stroke="#eae5d7" stroke-width="${detail ? 3 : 1.5}"`) : ''}
        ${detail && pool ? `<line x1="${X(pool.x + .35)}" y1="${Y(pool.y + .6)}" x2="${X(pool.x + pool.width - .35)}" y2="${Y(pool.y + .6)}" stroke="#c7dfd9" stroke-width="2"/>` : ''}
        ${detail && pool&&!measured ? `<text transform="translate(${X(pool.x + pool.width / 2)} ${Y(pool.y + pool.length / 2)}) rotate(-90)" text-anchor="middle" font-size="${compact ? 10 : 12}" fill="#f5fffb">POOL</text>` : ''}
        ${gardenTraces}
        ${gardenPathPlanMarkup(data,settings,{X,Y,scale})}
        ${spaPlanMarkup(program,{X,Y,scale,labels:detail&&!measured})}
        ${spaCoverPlanMarkup(settings,data,{X,Y,scale})}
        ${garage}
        ${hedges}
        ${frontOpenings}
        ${boundaryPlanMarkup(boundaryFenceLayout(settings,data),{X,Y,scale,labels:!detail})}
        ${canopy ? rect(canopy.x0, canopy.y0, canopy.x1 - canopy.x0, canopy.y1 - canopy.y0, 'fill="none" stroke="#967a52" stroke-width="2" stroke-dasharray="6 4"') : ''}
        ${terraceCoverPlanMarkup(cover,{X,Y,scale,labels:detail&&!measured})}
        ${detail?resortFurniturePlanMarkup(data,settings,{X,Y,scale}):''}
        ${privacyPlanMarkup(privacy,{X,Y,scale,labels:detail&&!measured})}
        <polygon points="${polys(cone)}" fill="${C.observer}" opacity=".18"/>
        ${rays}
        ${trees}
        ${objectDimensions}
        <circle cx="${X(observer.x)}" cy="${Y(observer.y)}" r="${detail ? 6 : 4}" fill="${C.observer}" stroke="#fffdf5" stroke-width="2"/>
        <circle cx="${X(observer.x)}" cy="${Y(observer.y)}" r="2" fill="${C.ink}"/>
        ${detail ? compact ? `<text x="${X(observer.x) + 9}" y="${Y(observer.y) + 3}" font-size="9" fill="${C.ink}">View</text>` : `<rect x="${X(observer.x) - 58}" y="${Y(observer.y) - 30}" width="116" height="19" rx="9" fill="#fffdf5" fill-opacity=".94"/><text x="${X(observer.x)}" y="${Y(observer.y) - 17}" text-anchor="middle" font-size="10" fill="${C.ink}">${esc(observer.label || 'Viewpoint')}</text>` : ''}
        ${label(`${site.planTopLabel||profile.streetLabel} · ${profile.frontBearingLabel}`, middleX, plot.minY - 3.4, `font-size="${compact ? 9 : 11}" fill="#5f685e"`)}
        ${detail ? label(`REAR GARDEN / ${profile.rearBearingLabel} ↓`, middleX, plot.maxY + (scope==='detail'?.95:2.3), `font-size="${compact ? 9 : 11}" fill="#5f685e"`) : ''}
        ${detail ? label(`RIGHT · ${profile.sideLabels.right.toUpperCase()}`, plot.minX + 2.6, sideY, 'font-size="9" fill="#31513a"') + label(`LEFT · ${profile.sideLabels.left.toUpperCase()}`, plot.maxX - 2.6, sideY, 'font-size="9" fill="#31513a"') : ''}
        ${compass}
        <path d="M${xScale} ${yScale - 6}v6h${scalebar * scale}v-6" fill="none" stroke="${C.ink}" stroke-width="2"/>
        <text x="${xScale + scalebar * scale / 2}" y="${yScale - 10}" text-anchor="middle" font-size="11">${scalebar} m</text>
      </g>
    </svg>`;

  container.innerHTML = `
    <div class="diagram-toolbar" style="display:flex;flex:0 0 auto;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:7px">
      <p style="margin:0;font-size:11px;color:${options.placingTree ? '#9b6922' : C.muted}">${options.placingTree ? 'Tap bare garden ground to place the selected tree.' : detail ? `Tap the plot to move your viewpoint.${treeVolumes.length ? ' Tap a tree to select it.' : ''}` : 'Mapped footprints and sampled roof heights.'}</p>
      <div style="display:flex;gap:5px" aria-label="Plan extent">
        <button type="button" data-map-scope="detail" aria-pressed="${scope === 'detail'}" class="diagram-scope-button" style="border:1px solid ${C.line};border-radius:999px;padding:8px 12px;background:${scope === 'detail' ? C.ink : 'transparent'};color:${scope === 'detail' ? '#fff' : C.ink};font:inherit;font-size:12px;cursor:pointer">Garden detail</button>
        <button type="button" data-map-scope="garden" aria-pressed="${scope === 'garden'}" class="diagram-scope-button" style="border:1px solid ${C.line};border-radius:999px;padding:8px 12px;background:${scope === 'garden' ? C.ink : 'transparent'};color:${scope === 'garden' ? '#fff' : C.ink};font:inherit;font-size:12px;cursor:pointer">Whole plot</button>
        <button type="button" data-map-scope="context" aria-pressed="${scope === 'context'}" class="diagram-scope-button" style="border:1px solid ${C.line};border-radius:999px;padding:8px 12px;background:${scope === 'context' ? C.ink : 'transparent'};color:${scope === 'context' ? '#fff' : C.ink};font:inherit;font-size:12px;cursor:pointer">Neighbourhood</button>
      </div>
    </div>
    ${measured?`<p class="plan-site-note">Mapped ${esc(site.frontageLabel||'street frontage')} ${fmt(frontage,2)} m · depth ${fmt(depth,2)} m · house setback ${fmt(setback,1)} m · ${scope==='detail'?'rear garden enlarged below':scope==='context'?(data.neighborhood?`${data.neighborhood.totalBuildingCount} mapped buildings within ${data.neighborhood.radius??200} m`:'nearest buildings and privacy targets'):'whole plot'}</p>`:''}
    ${access.length&&scope!=='detail'?`<p class="plan-site-note">Proposed access openings: ${access.map(g=>`${esc(g.label.replace(' · proposed',''))} ${fmt(g.width,2)} m`).join(' · ')}. Positions need confirmation; gaps receive no screening credit.</p>`:''}
    <div class="plan-workspace ${measured?'plan-workspace--measured':''} ${measured&&stacked?'plan-workspace--stacked':''}"><div class="plan-drawing" data-plan-drawing>${svg}</div>${measured?dimensionScheduleMarkup(dimensionRecords):''}</div>
    <div style="display:flex;flex:0 0 auto;gap:9px;flex-wrap:wrap;margin-top:6px;color:${C.muted};font-size:10px;line-height:1.4">
      <span><b style="color:${C.hedge}">━</b> Hedge</span><span><b style="color:${C.ray}">┄</b> Sightline</span><span><b style="color:${C.targetStroke}">■</b> Privacy targets</span><span>Left / right: from house toward rear garden ↓</span>
      ${treeVolumes.length ? '<span><b style="color:#41694d">◯</b> Tree crowns · dashed = no foliage credit / invalid</span>' : ''}
      ${detail ? `<span title="Ground on terrace centreline, 0.6 m beyond the outer edge.">${terraceDrop>=0?'Terrace drop':'Garden above terrace'} <b>${fmt(Math.abs(terraceDrop), 2)} m</b> · centreline, 0.6 m beyond edge</span>` : ''}
      ${cover.enabled&&cover.type==='balcony'?`<span>Balcony proposal · first-floor deck +${fmt(cover.deckTopZ-cover.floorZ,2)} m above terrace · clear glass guards · supports shown below.</span>`:''}
      ${measured?'<span>Numbers and keys link the fine lines to the full schedule; crowded labels stay in the schedule.</span>':''}
    </div>`;

  const drawing=container.querySelector('[data-plan-drawing]');
  if(!measuredFrame&&drawing?.clientWidth>0&&drawing?.clientHeight>0)return renderPlan(container,data,settings,observer,analysis,onPick,options,{clientWidth:drawing.clientWidth,clientHeight:drawing.clientHeight});
  for (const button of container.querySelectorAll('[data-map-scope]')) button.onclick = () => {
    container.dataset.mapScope = button.dataset.mapScope;
    renderPlan(container, data, settings, observer, analysis, onPick, options);
  };
  const node = container.querySelector('svg');
  for (const tree of container.querySelectorAll('[data-screening-tree]')) {
    const select = event => {
      if (options.placingTree || typeof options.onTreePick !== 'function') return;
      event.preventDefault(); event.stopPropagation();
      options.onTreePick(tree.dataset.screeningTree);
    };
    tree.addEventListener('click', select);
    tree.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') select(event); });
  }
  node.addEventListener('click', event => {
    const callback = options.placingTree ? options.onTreePlace : onPick;
    if (typeof callback !== 'function') return;
    const matrix = node.getScreenCTM();
    if (!matrix) return;
    const p = node.createSVGPoint(); p.x = event.clientX; p.y = event.clientY;
    const q = p.matrixTransform(matrix.inverse());
    const xy = l.world(q.x, q.y);
    if (pointInPolygon(xy, site.boundary)) callback({x: Math.round(xy[0] * 100) / 100, y: Math.round(xy[1] * 100) / 100});
  });
  node.addEventListener('keydown', event => {
    const offsets = {ArrowLeft: [-.5, 0], ArrowRight: [.5, 0], ArrowUp: [0, -.5], ArrowDown: [0, .5]};
    const offset = offsets[event.key];
    const callback = options.placingTree ? options.onTreePlace : onPick;
    if (!offset || typeof callback !== 'function') return;
    event.preventDefault();
    const moving = options.placingTree ? treeVolumes.find(v => v.id === options.selectedTreeId) : observer;
    if (!moving) return;
    const xy = [moving.x + offset[0], moving.y + offset[1]];
    if (pointInPolygon(xy, site.boundary)) callback({x: xy[0], y: xy[1]});
  });
  return {ray, svg: node};
}

function rayRectangleInterval(origin, direction, box) {
  let entry = -Infinity, exit = Infinity;
  for (const [o, d, min, max] of [
    [origin[0], direction[0], box.x0, box.x1],
    [origin[1], direction[1], box.y0, box.y1],
  ]) {
    if (Math.abs(d) < 1e-10) { if (o < min || o > max) return null; }
    else {
      const a = (min - o) / d, b = (max - o) / d;
      entry = Math.max(entry, Math.min(a, b)); exit = Math.min(exit, Math.max(a, b));
      if (entry > exit) return null;
    }
  }
  return [entry, exit];
}

function firstPolygonExit(origin, direction, polygon) {
  const intersections = [];
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    const sx = b[0] - a[0], sy = b[1] - a[1];
    const den = direction[0] * sy - direction[1] * sx;
    if (Math.abs(den) < 1e-9) continue;
    const ax = a[0] - origin[0], ay = a[1] - origin[1];
    const t = (ax * sy - ay * sx) / den;
    const u = (ax * direction[1] - ay * direction[0]) / den;
    if (t > 1e-8 && u >= 0 && u <= 1) intersections.push(t);
  }
  return intersections.length ? Math.min(...intersections) : null;
}

function lineEdgeDistance(origin,direction,a,b){
  const sx=b[0]-a[0],sy=b[1]-a[1],den=direction[0]*sy-direction[1]*sx;
  if(Math.abs(den)<1e-9)return null;
  const ax=a[0]-origin[0],ay=a[1]-origin[1],s=(ax*sy-ay*sx)/den,u=(ax*direction[1]-ay*direction[0])/den;
  return u>=-1e-8&&u<=1+1e-8?s:null;
}
function linePolygonInterval(origin,direction,polygon){
  const distances=polygon.map((p,i)=>lineEdgeDistance(origin,direction,p,polygon[(i+1)%polygon.length])).filter(Number.isFinite);
  return distances.length>1?[Math.min(...distances),Math.max(...distances)]:null;
}
const sectionRect=(origin,direction,r)=>rayRectangleInterval(origin,direction,{x0:r.x,x1:r.x+r.width,y0:r.y,y1:r.y+r.length});

/** Exact vertical slices through shared finite timber, foliage and spa panels. */
export function privacySectionCuts(structures,origin,direction) {
  return (structures?.boxes||[]).map(b=>({...b,interval:rayRectangleInterval(origin,direction,b)}))
    .filter(b=>b.interval&&Number.isFinite(b.interval[0])&&Number.isFinite(b.interval[1])&&b.interval[1]-b.interval[0]>1e-8);
}

export function privacySectionMarkup(cuts,{X,Y,scale,minS=-Infinity,maxS=Infinity}) {
  const palette={post:'#34453d',beam:'#937251',lattice:'#ab8964',foliage:'#4b7151',screen:'#c8b894'};
  const visible=cuts.filter(c=>c.interval[1]>minS&&c.interval[0]<maxS);
  if(!visible.length)return '';
  return `<g data-privacy-section="true">${visible.map(c=>{
    const a=Math.max(minS,c.interval[0]),b=Math.min(maxS,c.interval[1]);
    return `<rect data-privacy-part="${esc(c.part)}" x="${X(a)}" y="${Y(c.z1)}" width="${(b-a)*scale}" height="${(c.z1-c.z0)*scale}" fill="${palette[c.part]||palette.beam}"><title>${esc(c.label||c.id)}</title></rect>`;
  }).join('')}</g>`;
}

/** Exact section cuts through the balcony, including transparent guard panels. */
export function terraceCoverSectionCuts(cover,origin,direction) {
  return cover?.enabled&&cover.type==='balcony'?privacySectionCuts(cover,origin,direction):[];
}

export function terraceCoverSectionMarkup(cuts,{X,Y,scale,minS=-Infinity,maxS=Infinity,label='Balcony · first floor'}) {
  const visible=cuts.filter(c=>c.interval[1]>minS&&c.interval[0]<maxS);
  if(!visible.length)return '';
  const palette={slab:'#b8b5a9',beam:'#937251',post:'#435448',rail:'#435448','rail-post':'#435448',glass:'#8fb7b4'};
  const members=visible.map(c=>{
    const a=Math.max(minS,c.interval[0]),b=Math.min(maxS,c.interval[1]),glass=c.opaque===false;
    return `<rect data-terrace-cover-part="${esc(c.part)}" data-opaque="${!glass}" x="${X(a)}" y="${Y(c.z1)}" width="${(b-a)*scale}" height="${(c.z1-c.z0)*scale}" fill="${palette[c.part]||palette.slab}"${glass?' fill-opacity=".18" stroke="#679a9d" stroke-width=".7" stroke-dasharray="2 2"':''}><title>${esc(c.label)}${glass?' · transparent':''}</title></rect>`;
  }).join('');
  const slab=visible.find(c=>c.part==='slab'),top=Math.max(...visible.map(c=>c.z1));
  const caption=slab?`<text x="${X((Math.max(minS,slab.interval[0])+Math.min(maxS,slab.interval[1]))/2)}" y="${Y(top+.45)}" text-anchor="middle" font-size="10" fill="#536e5d">${esc(label)}</text>`:'';
  return `<g data-terrace-cover-section="balcony">${members}${caption}</g>`;
}

/** Only objects intersected by this vertical section are shown, at shared levels. */
export function spaSectionCuts(settings,data,origin,direction){
  const program=gardenProgram(settings,data);
  if(!program.active)return [];
  const levels=spaLevels(settings,data),tub=jacuzziBounds(settings,data);
  return [
    {kind:'pool',label:'pool · 1.40 m water',interval:sectionRect(origin,direction,program.pool),...levels.pool},
    {kind:'firepit',label:`sunken lounge · −${fmt(program.firepit.depth,2)} m`,interval:sectionRect(origin,direction,program.firepit),...levels.firepit},
    {kind:program.coldPlunge.kind==='shower'?'outdoorShower':'coldPlunge',label:program.coldPlunge.kind==='shower'?'outdoor rinse station':'cold plunge · 1.10 m water',interval:sectionRect(origin,direction,program.coldPlunge),...levels.coldPlunge},
    {kind:'jacuzzi',label:'terrace-edge jacuzzi',interval:rayRectangleInterval(origin,direction,tub),groundZ:tub.z,bottomZ:tub.z-.68,waterZ:tub.waterZ},
    {kind:'sauna',label:'six-person sauna',interval:linePolygonInterval(origin,direction,program.sauna.footprint),...levels.sauna},
  ].filter(c=>c.interval&&c.interval[1]-c.interval[0]>1e-7);
}

/** Vertical dimensions belong only to objects actually cut by this section. */
export function spaSectionDimensionMarkup(cuts,{X,Y,minS=-Infinity,maxS=Infinity}){
  return `<g class="section-dimensions" pointer-events="none">${cuts.map(c=>{
    const a=Math.max(minS,c.interval[0]),b=Math.min(maxS,c.interval[1]);
    if(b<=a)return '';
    const bottom=c.kind==='outdoorShower'?c.padTopZ:c.kind==='sauna'?c.floorZ:c.kind==='firepit'?c.floorZ:c.bottomZ;
    const top=c.kind==='outdoorShower'?c.showerHeadZ:c.kind==='sauna'?c.roofZ:c.kind==='firepit'?c.rimZ:c.waterZ;
    if(!Number.isFinite(bottom)||!Number.isFinite(top))return '';
    const x=X(b)+5,y0=Y(bottom),y1=Y(top),prefix=['sauna','outdoorShower'].includes(c.kind)?'h ':c.kind==='firepit'?'drop ':'water ';
    return `<g data-section-dimension="${c.kind}"><path d="M${x},${y0}V${y1}M${x-3},${y0}h6M${x-3},${y1}h6"/><text x="${x+5}" y="${(y0+y1)/2+2.5}">${prefix}${formatDimension(top-bottom)}</text></g>`;
  }).join('')}</g>`;
}

/** Equal-scale section along one actual sampled ray, not a whole-garden promise. */
export function renderSection(container, data, settings, observer, analysis, measuredFrame = null) {
  const ray = criticalRay(data, analysis);
  if (!ray) {
    container.innerHTML = `<p style="padding:24px;line-height:1.6;color:${C.muted}">No sampled roof ray crosses a modeled hedge from this point. Choose a viewpoint within the garden to inspect a section.</p>`;
    return {ray: null};
  }
  const target = ray.target;
  const D = Math.hypot(target[0] - observer.x, target[1] - observer.y);
  if (!(D > 0)) return {ray: null};
  const direction = [(target[0] - observer.x) / D, (target[1] - observer.y) / D];
  const origin = [observer.x, observer.y];
  const treeVolumes = [...screeningTreeVolumes(settings, data),...existingCanopyVolumes(settings,data)];
  const xy = s => [observer.x + s * direction[0], observer.y + s * direction[1]];
  const reference = data.site.floorReference.z;
  const screen = ray.screen;
  const floorZ = reference + number(settings.floorHeight, 1.2);
  const minS = -2.5, maxS = D + 3.2;
  const sectionTrees=treeVolumes.filter(v=>{
    const widestZ=v.form==='cone'?v.crownBottomZ:(v.crownBottomZ+v.crownTopZ)/2;
    const span=crownSliceInterval(v,origin,direction,widestZ);
    return span&&span[1]>=minS&&span[0]<=maxS;
  });
  const program=gardenProgram(settings,data),levels=spaLevels(settings,data);
  const spaCuts=spaSectionCuts(settings,data,origin,direction).filter(c=>c.interval[1]>minS&&c.interval[0]<maxS);
  const privacyCuts=privacySectionCuts(privacyStructures(settings,data),origin,direction).filter(c=>c.interval[1]>minS&&c.interval[0]<maxS);
  const cover=terraceCover(settings,data),coverCuts=terraceCoverSectionCuts(cover,origin,direction).filter(c=>c.interval[1]>minS&&c.interval[0]<maxS);
  const sampleCount = Math.max(50, Math.ceil((maxS - minS) * 2));
  const positions=Array.from({length:sampleCount+1},(_,i)=>minS+i/sampleCount*(maxS-minS));
  const stepCuts=program.active?levels.firepit.steps.map(step=>({step,interval:sectionRect(origin,direction,step)})).filter(c=>c.interval):[];
  for(const cut of [...spaCuts,...stepCuts])for(const s of cut.interval)for(const d of [-.0001,.0001])if(s+d>minS&&s+d<maxS)positions.push(s+d);
  const samples=[...new Set(positions)].sort((a,b)=>a-b).map(s=>{
    const p=xy(s),cut=spaCuts.find(c=>c.kind!=='sauna'&&s>c.interval[0]&&s<c.interval[1]);
    const step=stepCuts.find(c=>s>c.interval[0]&&s<c.interval[1])?.step;
    const proposed=cut?(cut.kind==='firepit'?(step?.topZ??cut.floorZ):cut.bottomZ):gardenGroundAt(p[0],p[1],settings,data);
    return {s,existing:terrainAt(p[0],p[1],data),proposed};
  });
  const roof = settings.canopyEnabled&&cover.type!=='balcony' ? canopyBounds(settings, data) : null;
  const minimumZ = Math.min(...samples.map(p => Math.min(p.existing, p.proposed)), screen?.groundZ ?? Infinity) - 1;
  const maximumZ = Math.max(target[2], observer.z, screen?.topZ ?? -Infinity, roof?.z ?? -Infinity, ...coverCuts.map(c=>c.z1), ...spaCuts.map(c=>c.roofZ??c.rimZ??c.waterZ??c.floorZ), ...privacyCuts.map(c=>c.z1), ...sectionTrees.filter(v => v.enabled !== false).map(v => v.crownTopZ)) + 3.4;
  // Use the flex panel's actual pixel frame, not the world's aspect ratio, for
  // the viewBox. A second layout pass below measures it after the short header
  // and readouts are laid out. World metres still use one scale in both axes,
  // but a 12px label now remains 12px on screen even on a wide, shallow panel.
  const W = measuredFrame?.width || Math.max(300, (container.clientWidth || 960) - 32);
  const H = measuredFrame?.height || Math.max(180, (container.clientHeight || 480) - 150);
  const compact = W < 560;
  const left = compact ? 28 : 48, right = compact ? 18 : 30, top = compact ? 20 : 26, bottom = compact ? 52 : 62;
  const plotWidth = Math.max(1, W - left - right), plotHeight = Math.max(1, H - top - bottom);
  const scale = Math.min(plotWidth / (maxS - minS), plotHeight / (maximumZ - minimumZ));
  const xOffset = left + (plotWidth - (maxS - minS) * scale) / 2;
  const yOffset = top + (plotHeight - (maximumZ - minimumZ) * scale) / 2;
  const X = s => xOffset + (s - minS) * scale;
  const Y = z => yOffset + (maximumZ - z) * scale;
  const baseline = Y(minimumZ);
  const profilePath = key => samples.map((p, i) => `${i ? 'L' : 'M'}${X(p.s).toFixed(2)},${Y(p[key]).toFixed(2)}`).join(' ');
  const fillPath = `${profilePath('proposed')} L${X(maxS)},${baseline} L${X(minS)},${baseline} Z`;
  const existingPath = profilePath('existing');
  const block = data.buildings.find(b => b.id === ray.blockId);
  const sampleType = ray.kind === 'high-feature' ? 'high-feature return' : 'roof point';
  const blockerLabel = ray.blockedBy === 'existing-canopy' ? 'existing canopy' : ray.blockedBy === 'screening-tree' ? 'screening tree' : ray.blockedBy === 'canopy' ? cover.type==='balcony'?'balcony':'canopy' : ray.blockedBy === 'sauna' ? 'sauna construction' : ray.blockedBy === 'privacy-structure' ? ray.privacyStructure?.label||'privacy structure' : ray.blockedBy === 'pool-rim' ? 'pool coping or wall' : ray.blockedBy === 'building' ? 'mapped building' : ray.blockedBy === 'boundary-fence' ? 'perimeter fence or gate' : 'hedge';
  const outcome = `This sampled ${sampleType} is ${ray.visible ? 'exposed' : `hidden by the ${blockerLabel}`}`;
  const treesSvg = treeSectionMarkup(sectionTrees, {origin, direction, minS, maxS, X, Y, scale});
  const privacySvg = privacySectionMarkup(privacyCuts,{X,Y,scale,minS,maxS});
  const coverSvg=terraceCoverSectionMarkup(coverCuts,{X,Y,scale,minS,maxS,label:`Balcony · first floor +${fmt(cover.deckTopZ-cover.floorZ,2)} m`});
  const clipped=interval=>[Math.max(minS,interval[0]),Math.min(maxS,interval[1])];
  const spaSvg=spaCuts.map(c=>{
    const [a,b]=clipped(c.interval),middle=(a+b)/2;
    const caption=`<text x="${X(middle)}" y="${Y((c.roofZ??c.rimZ??c.groundZ)+.5)}" text-anchor="middle" font-size="${compact?8:10}" fill="${C.muted}">${esc(c.label)}</text>`;
    if(c.kind==='sauna'){
      const faces=saunaOpaqueFaces(settings,data).map(face=>{
        const z0=Math.min(...face.vertices.map(p=>p[2])),z1=Math.max(...face.vertices.map(p=>p[2]));
        if(z1-z0>1e-6){
          const s=lineEdgeDistance(origin,direction,face.vertices[0],face.vertices[1]);
          return Number.isFinite(s)&&s>=minS&&s<=maxS?`<line x1="${X(s)}" x2="${X(s)}" y1="${Y(z0)}" y2="${Y(z1)}" stroke="#8a7156" stroke-width="2.5"/>`:'';
        }
        const interval=linePolygonInterval(origin,direction,face.vertices);
        if(!interval||interval[1]<minS||interval[0]>maxS)return '';
        const [start,end]=clipped(interval);
        return `<line x1="${X(start)}" x2="${X(end)}" y1="${Y(z0)}" y2="${Y(z0)}" stroke="#8a7156" stroke-width="2"/>`;
      }).join('');
      const glass=program.sauna.glazing.map(edge=>{
        const s=lineEdgeDistance(origin,direction,edge.a,edge.b);
        return Number.isFinite(s)&&s>=minS&&s<=maxS?`<line x1="${X(s)}" x2="${X(s)}" y1="${Y(c.floorZ+edge.bottom)}" y2="${Y(c.floorZ+edge.top)}" stroke="#65a3a5" stroke-width="1.3" stroke-dasharray="2 3"/>`:'';
      }).join('');
      return `<g data-spa-section="sauna">${faces}${glass}${caption}</g>`;
    }
    if(c.kind==='outdoorShower'){
      const shower=program.coldPlunge.shower,interval=sectionRect(origin,direction,{x:shower.x-.018,y:shower.y-.018,width:.036,length:.036});
      const column=interval?`<line x1="${X((interval[0]+interval[1])/2)}" x2="${X((interval[0]+interval[1])/2)}" y1="${Y(c.padTopZ)}" y2="${Y(c.showerHeadZ)}" stroke="#647574" stroke-width="2"/>`:'';
      return `<g data-spa-section="outdoor-shower"><rect x="${X(a)}" y="${Y(c.padTopZ)}" width="${(b-a)*scale}" height="${(c.padTopZ-c.padBaseZ)*scale}" fill="#c9b99c"/>${column}${caption}</g>`;
    }
    if(c.kind==='firepit'){
      const seats=program.firepit.seats.map(seat=>{
        const interval=sectionRect(origin,direction,seat);
        if(!interval||interval[1]<minS||interval[0]>maxS)return '';
        const [start,end]=clipped(interval);
        return `<rect x="${X(start)}" y="${Y(c.seatZ)}" width="${(end-start)*scale}" height="${(c.seatZ-c.floorZ)*scale}" fill="#ad9678"/>`;
      }).join('');
      return `<g data-spa-section="firepit"><line x1="${X(a)}" x2="${X(b)}" y1="${Y(c.floorZ)}" y2="${Y(c.floorZ)}" stroke="#968267" stroke-width="2.5"/>${seats}${caption}</g>`;
    }
    const lid=(c.cover?.panels||[]).filter(p=>p.visible).map(p=>{const interval=sectionRect(origin,direction,p.exposedBounds);if(!interval||interval[1]<minS||interval[0]>maxS)return '';const [a,b]=clipped(interval);return `<rect data-spa-cover-section="${c.cover.id}" x="${X(a)}" y="${Y(p.topZ)}" width="${(b-a)*scale}" height="${Math.max(1,(p.topZ-p.baseZ)*scale)}" fill="#9c8b71"/>`;}).join('');
    return `<g data-spa-section="${c.kind}"><rect x="${X(a)}" y="${Y(c.waterZ)}" width="${(b-a)*scale}" height="${(c.waterZ-c.bottomZ)*scale}" fill="${C.waterLight}" fill-opacity=".65"/><path d="M${X(a)} ${Y(c.groundZ)}V${Y(c.bottomZ)}H${X(b)}V${Y(c.groundZ)}" stroke="#8e9b94" stroke-width="1.5" fill="none"/><line x1="${X(a)}" x2="${X(b)}" y1="${Y(c.waterZ)}" y2="${Y(c.waterZ)}" stroke="#4f9496" stroke-width="2"/>${lid}${caption}</g>`;
  }).join('');
  const spaDimensions=settings.showDimensions!==false?spaSectionDimensionMarkup(spaCuts,{X,Y,minS,maxS}):'';
  const entryStairsSvg=program.active?[
    ...(levels.sauna.entrySteps||[]).map(step=>({step,kind:'sauna-step',interval:linePolygonInterval(origin,direction,step.footprint)})),
    ...levels.coldPlunge.steps.map(step=>({step,kind:'plunge-step',interval:sectionRect(origin,direction,step)})),
  ].filter(c=>c.interval&&c.interval[1]>minS&&c.interval[0]<maxS).map(({step,kind,interval})=>{
    const [a,b]=clipped(interval),base=step.baseZ??gardenGroundAt(...xy((a+b)/2),settings,data);
    return `<rect data-spa-section="${kind}" x="${X(a)}" y="${Y(step.topZ)}" width="${(b-a)*scale}" height="${Math.max(0,step.topZ-base)*scale}" fill="#c2ac89" stroke="#98866b" stroke-width=".5"/>`;
  }).join(''):'';
  const statusColor = ray.visible ? C.ray : C.clear;
  const topOfScreen = screen ? (screen.topZ ?? screen.groundZ + screen.height) : null;
  // Both displayed heights share today's planting base. For retained foliage,
  // the control and solver additionally track the original-ground reference.
  const need = screen ? screen.requiredExposedHeight ?? Math.max(0, screen.z - screen.groundZ) : null;
  let canopySvg = '';
  if (roof) {
    const interval = rayRectangleInterval(origin, direction, roof);
    if (interval && interval[1] > minS && interval[0] < maxS) {
      const start = Math.max(minS, interval[0]), end = Math.min(maxS, interval[1]);
      const fascia = [interval[0], interval[1]].filter(s => s >= minS && s <= maxS).map(s => {
        const p = xy(s);
        if (Math.abs(p[1] - roof.y0) < 1e-5) return ''; // no front-house fascia
        return `<line x1="${X(s)}" y1="${Y(roof.z)}" x2="${X(s)}" y2="${Y(roof.fasciaBottomZ)}" stroke="#987e58" stroke-width="5"/>`;
      }).join('');
      canopySvg = `<rect x="${X(start)}" y="${Y(roof.z + .14)}" width="${(end - start) * scale}" height="${.14 * scale}" fill="#987e58"/>${fascia}
        <text x="${X((start + end) / 2)}" y="${Y(roof.z + .55)}" text-anchor="middle" font-size="${compact ? 10 : 12}" fill="#7b664b">${compact ? 'canopy' : 'canopy on this ray'}</text>`;
    }
  }
  const insideHouse = pointInPolygon(origin, data.site.house.footprint);
  const houseExit = insideHouse ? firstPolygonExit(origin, direction, data.site.house.footprint) : null;
  const houseFloor = insideHouse && houseExit !== null ? `<rect x="${X(minS)}" y="${Y(floorZ)}" width="${(houseExit - minS) * scale}" height="${.18 * scale}" fill="#bdab8d"/>
    <line x1="${X(houseExit)}" y1="${Y(floorZ)}" x2="${X(houseExit)}" y2="${Y(terrainAt(...xy(houseExit), data))}" stroke="#bdab8d" stroke-width="2"/>` : '';
  const t = data.site.terrace;
  const terraceInterval = rayRectangleInterval(origin, direction, {x0:t.x,x1:t.x+t.width,y0:t.y,y1:t.y+number(settings.terraceDepth,t.depth)});
  let terraceFloor = '';
  if (terraceInterval && terraceInterval[1] > minS && terraceInterval[0] < maxS) {
    const a = Math.max(minS, terraceInterval[0]), b = Math.min(maxS, terraceInterval[1]);
    const ground = gardenGroundAt(...xy(b), settings, data);
    const hole=spaCuts.find(c=>c.kind==='jacuzzi')?.interval;
    const deckSpans=hole?[[a,Math.min(b,hole[0])],[Math.max(a,hole[1]),b]].filter(([start,end])=>end>start):[[a,b]];
    terraceFloor = `${deckSpans.map(([start,end])=>`<rect x="${X(start)}" y="${Y(floorZ)}" width="${(end-start)*scale}" height="${.18*scale}" fill="#bdab8d"/>`).join('')}
      <line x1="${X(b)}" y1="${Y(floorZ)}" x2="${X(b)}" y2="${Y(ground)}" stroke="#bdab8d" stroke-width="2"/>`;
  }
  if(program.active){
    const stairs=terraceStairs(t,number(settings.terraceDepth,t.depth),terraceGroundReference(settings,data).drop,settings,data);
    for(let i=0;i<stairs.count;i++){
      const interval=sectionRect(origin,direction,{x:stairs.x,y:stairs.y+i*.29,width:stairs.width,length:.29});
      if(!interval||interval[1]<=minS||interval[0]>=maxS)continue;
      const [a,b]=clipped(interval),z=floorZ-stairs.drop*i/stairs.count;
      terraceFloor+=`<rect data-spa-section="terrace-step" x="${X(a)}" y="${Y(z)}" width="${(b-a)*scale}" height="${(z-floorZ+stairs.drop)*scale}" fill="#b6a486" stroke="#8b7e67" stroke-width=".5"/>`;
    }
  }
  const eyeGround = observer.z - number(observer.eyeHeight, settings.eyeHeight || 1.65);
  const person = `<line x1="${X(0)}" y1="${Y(eyeGround + .12)}" x2="${X(0)}" y2="${Y(observer.z - .2)}" stroke="${C.ink}" stroke-width="3"/>
    <circle cx="${X(0)}" cy="${Y(observer.z)}" r="5" fill="${C.observer}" stroke="${C.ink}" stroke-width="1.5"/>
    <text x="${X(0)}" y="${Y(observer.z + (compact ? 1.15 : .7))}" font-size="${compact ? 11 : 12}" text-anchor="middle" fill="${C.ink}">eye ${fmt(observer.z - reference, 2)} m</text>`;
  const targetGround = terrainAt(target[0], target[1], data);
  const buildingMark = `<line x1="${X(D)}" y1="${Y(targetGround)}" x2="${X(D)}" y2="${Y(target[2])}" stroke="${C.targetStroke}" stroke-width="3"/>
    <circle cx="${X(D)}" cy="${Y(target[2])}" r="5" fill="${statusColor}" stroke="#fffdf5" stroke-width="2"/>
    <text x="${X(D) - 8}" y="${Y(target[2]) - 21}" text-anchor="end" font-size="14" font-weight="650" fill="${C.ink}">${esc(block?.label || 'Apartment block')}</text>
    <text x="${X(D) - 8}" y="${Y(target[2]) - 5}" text-anchor="end" font-size="11" fill="${C.muted}">${ray.kind === 'high-feature' ? 'unverified high object' : 'sampled roof'} +${fmt(target[2] - reference, 2)} m</text>`;
  const screenSvg = screen ? `
    <rect x="${X(screen.distance) - .32 * scale}" y="${Y(topOfScreen)}" width="${.64 * scale}" height="${Math.max(0, topOfScreen - screen.groundZ) * scale}" fill="${C.hedge}" rx="${Math.min(4, .15 * scale)}"/>
    <line x1="${X(screen.distance)}" y1="${Y(screen.groundZ)}" x2="${X(screen.distance)}" y2="${Y(topOfScreen)}" stroke="${C.hedgeDark}" stroke-width="1"/>
    ${need > screen.height + .02 ? `<line x1="${X(screen.distance)}" y1="${Y(topOfScreen)}" x2="${X(screen.distance)}" y2="${Y(screen.z)}" stroke="${C.hedge}" stroke-width="2" stroke-dasharray="5 4"/>` : ''}
    <circle cx="${X(screen.distance)}" cy="${Y(screen.z)}" r="4.5" fill="${C.paper}" stroke="${statusColor}" stroke-width="2"/>
    <text x="${X(screen.distance) - 7}" y="${Y(topOfScreen) - 12}" font-size="13" text-anchor="end" fill="${C.hedgeDark}" font-weight="650">${esc(screen.side)} hedge ${fmt(screen.height, 2)} m</text>
    ${need > screen.height + .5 ? `<text x="${X(screen.distance) - 7}" y="${Y(screen.z) - 13}" text-anchor="end" font-size="12" fill="${C.ray}">${fmt(need, 2)} m ${compact ? 'needed' : 'hedge-only height'}</text>` : ''}
  ` : '';
  const step = D > 70 ? 20 : D > 40 ? 10 : 5;
  const grid = [];
  for (let s = 0; s <= D; s += step) {
    grid.push(`<line x1="${X(s)}" y1="${yOffset + 12}" x2="${X(s)}" y2="${baseline}" stroke="${C.line}" stroke-width=".7" opacity=".7"/>
      <text x="${X(s)}" y="${baseline + 18}" text-anchor="middle" font-size="${compact ? 10 : 11}" fill="${C.muted}">${s} m</text>`);
  }
  const dimY = baseline + (compact ? 36 : 42);
  const dimension = screen ? `<path d="M${X(0)} ${dimY - 4}v8m0-4H${X(screen.distance)}m0-4v8" fill="none" stroke="${C.muted}"/>
    <rect x="${(X(0) + X(screen.distance)) / 2 - 69}" y="${dimY - 10}" width="138" height="20" rx="10" fill="${C.paper}"/>
    <text x="${(X(0) + X(screen.distance)) / 2}" y="${dimY + 4}" text-anchor="middle" font-size="${compact ? 10 : 11}" fill="${C.muted}">eye → hedge ${fmt(screen.distance, 2)} m</text>` : '';

  container.innerHTML = `
    <div style="display:flex;flex:0 0 auto;flex-direction:column;gap:3px;margin:0 0 7px">
      <span style="display:inline-flex;align-items:center;gap:6px;color:${statusColor};font-size:12px;font-weight:650"><span style="width:6px;height:6px;border-radius:50%;background:${statusColor}"></span>${ray.visible ? 'Sample exposed' : 'Sample hidden by ' + blockerLabel} · ${esc(block?.label || 'apartment')}</span>
      <span style="font-size:10px;color:${C.muted}">One sightline · equal horizontal and vertical scale</span>
    </div>
    <div data-section-frame style="flex:1;min-height:0;display:flex;border:1px solid ${C.line};border-radius:12px;overflow:hidden;background:${C.paper}">
      <svg class="diagram-section-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" style="width:100%;height:100%;min-height:0;display:block" role="img" aria-label="Sightline section from ${esc(observer.label || 'viewpoint')} to a roof point of ${esc(block?.label || 'an apartment block')}. ${esc(outcome)}.">
        <title>One roof sightline — true distance and height scale</title>
        <desc>The existing terrain comes from the 2024 terrain model. Raised garden levels and planting beds follow the current settings. Dotted green extension shows the hedge-only height needed for this sampled ray, even if another object already blocks it. Heights are relative to the original ground reference beside the house.</desc>
        <rect width="${W}" height="${H}" fill="${C.paper}"/>
        <g font-family="Inter,system-ui,sans-serif">
          ${grid.join('')}
          <path d="${fillPath}" fill="${C.land}"/>
          <path d="${profilePath('proposed')}" fill="none" stroke="${C.hedgeDark}" stroke-width="1.5"/>
          <path d="${existingPath}" fill="none" stroke="${C.existing}" stroke-width="1.2" stroke-dasharray="3 4"/>
          ${screen && screen.groundZ > gardenGroundAt(screen.x, screen.y, settings, data) + .01 ? `<rect x="${X(screen.distance) - .48 * scale}" y="${Y(screen.groundZ)}" width="${.96 * scale}" height="${(screen.groundZ - gardenGroundAt(screen.x, screen.y, settings, data)) * scale}" fill="${C.soil}"/>` : ''}
          ${houseFloor}${terraceFloor}${spaSvg}${entryStairsSvg}
          ${canopySvg}${coverSvg}${privacySvg}
          ${treesSvg}
          ${screenSvg}
          ${buildingMark}
          <line x1="${X(0)}" y1="${Y(observer.z)}" x2="${X(D)}" y2="${Y(target[2])}" stroke="${statusColor}" stroke-width="2" stroke-dasharray="${ray.visible ? 'none' : '6 4'}"/>
          ${person}
          ${spaDimensions}
          ${dimension}
        </g>
      </svg>
    </div>
    <div style="display:grid;flex:0 0 auto;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:8px;font-size:10px;color:${C.muted}">
      <div>Screen above soil<strong style="display:block;color:${C.ink};font-size:${compact ? 17 : 20}px;margin-top:3px">${screen ? fmt(screen.height, 2) + ' m' : '—'}</strong></div>
      <div>Hedge-only target<strong style="display:block;color:${C.ink};font-size:${compact ? 17 : 20}px;margin-top:3px">${need !== null ? fmt(need, 2) + ' m' : '—'}</strong></div>
      <div>Eye to sample<strong style="display:block;color:${C.ink};font-size:${compact ? 17 : 20}px;margin-top:3px">${fmt(D, 2)} m</strong></div>
    </div>
    <p style="flex:0 0 auto;margin:7px 0 0;font-size:10.5px;color:${C.muted};line-height:1.35">Solid/dotted ground: proposed/existing. Crown${program.active?' and spa':''} shapes are cuts through this section.${privacyCuts.length?' Timber, dense planting and spa screens appear only where this section cuts their actual geometry.':''}${coverCuts.length?' The balcony slab, beam, posts and guards appear only where cut; pale dotted guard panels are clear glass and give no opaque screening credit.':''}${program.active?' Blue dotted sauna edges are transparent glass; pool, plunge and lounge excavation uses the shared design levels.':''} The hedge-only target excludes other screening and applies to this ray.</p>`;
  const frame = container.querySelector('[data-section-frame]');
  if (!measuredFrame && frame?.clientWidth > 0 && frame?.clientHeight > 0) {
    return renderSection(container, data, settings, observer, analysis, {
      width: frame.clientWidth,
      height: frame.clientHeight,
    });
  }
  return {ray, svg: container.querySelector('svg')};
}
