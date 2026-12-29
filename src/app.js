import {createStateModel,STATE_VERSION} from './state.js?v=1.47.0';
import {createModelFullscreen} from './model-fullscreen.js?v=1.47.0';
import {SITE_OPTIONS,DEFAULT_SITE_ID,resolveSiteId,getSiteProfile} from './sites.js?v=1.47.0';
import {COST_FIELDS,COST_DEFAULTS,estimateCosts} from './costs.js?v=1.47.0';
import {buildingFields,getBuildingTargets,buildingAssumptions,applyBuildingOverrides} from './buildings.js?v=1.47.0';
import {renderBudget,renderPriceSources,renderTreePriceSources,renderGardenPriceSources} from './budget-view.js?v=1.47.0';
import {createTreeControls} from './tree-controls.js?v=1.47.0';
import {createPrivacyControls} from './privacy-controls.js?v=1.47.0';
import {createPavilionControls} from './pavilion-controls.js?v=1.47.0';
import {createGarageControls} from './garage-controls.js?v=1.47.0';
import {observerForPreset,analyzeVisibility,terraceGroundReference,spaLayoutWarnings,jacuzziBounds,frontHedgeLayout,boundaryAccessLayout,hedgeSegments,privacyStructures,terraceCover,spaLevels,terrainAt,gardenGroundAt} from './geometry.js?v=1.47.0';
import {gardenGradingSummary} from './garden-grading.js?v=1.47.0';
import {entranceAccessLayout} from './entrance-access.js?v=1.47.0';
import {garageLayout} from './garage-ramp.js?v=1.47.0';
import {sectionalGarageDoorLayout} from './garage-door.js?v=1.47.0';
import {seasonalState} from './seasonal-effects.js?v=1.47.0';
import {smartLightingState,SMART_LIGHT_SOURCES} from './smart-lighting.js?v=1.47.0';
import {renderPlan,renderSection} from './diagrams.js?v=1.47.0';
import {sunForSettings,sanitizeSolarDate} from './solar.js?v=1.47.0';
import {analyzeSunlight} from './shade.js?v=1.47.0';
import {renderSunReadouts,renderSunMap} from './sun-view.js?v=1.47.0';
import {gardenProgram,poolBounds} from './garden-program.js?v=1.47.0';
import {gardenFurniture,terraceStairs} from './layout.js?v=1.47.0';
import {renderGardenLayoutWarning} from './garden-warnings.js?v=1.47.0';
import {boundaryFenceLayout} from './boundary-fence.js?v=1.47.0';
import {getScreeningLayouts} from './screening-layouts.js?v=1.47.0';
import {PICTURED_TREES,matchesPicturedTrees,applyPicturedTrees,matchesExcelsaTrees,applyExcelsaTrees} from './reference-planting.js?v=1.47.0';
import {gardenDimensions} from './dimensions.js?v=1.47.0';
import {interiorDimensions} from './interior-dimensions.js?v=1.47.0';
import {UPPER_FLOOR_PRESETS,upperFloorPreset} from './viewpoints.js?v=1.47.0';
import {houseAppearanceLayout} from './house-appearance.js?v=1.47.0';
import {houseRenovationSummary} from './house-renovation.js?v=1.47.0';
import {renderNightReadouts} from './night-view.js?v=1.47.0';
import {getDesignStyle} from './design-styles.js?v=1.47.0';
import {createStudioControls} from './studio-controls.js?v=1.47.0';
import {getRenovationArchitecture} from './renovation-architecture.js?v=1.47.0';
import {createDesignHistory} from './design-history.js?v=1.47.0';
import {evaluateDesignChecks} from './design-checks.js?v=1.47.0';
import {renderDesignReview} from './design-review.js?v=1.47.0';
import {changePresentationSettings} from './studio-state.js?v=1.47.0';
import {applyPlanExterior,planRegistrationSummary} from './plan-exterior.js?v=1.47.0';
import {getInteriorPlan,INTERIOR_SOURCES,INTERIOR_DIMENSIONS,INTERIOR_CHANGES} from './interior-plan.js?v=1.47.0';
import {getHouseFloorPlan} from './house-model.js?v=1.47.0';
import {existingVegetationSummary} from './existing-vegetation.js?v=1.47.0';
import {siteContextSummary} from './site-context.js?v=1.47.0';
import {mountSeaView} from './sea-view.js?v=1.47.0';
import {resortTerraceLayout} from './resort-garden.js?v=1.47.0';
import {terraceAudioLayout} from './terrace-living.js?v=1.47.0';
import {fillCinemaOptions,syncCinemaControls,renderKitchenSchedule} from './home-fitout-controls.js?v=1.47.0';

const $=id=>document.getElementById(id);
const terraceLivingSummary=(s,d)=>resortTerraceLayout(d,s,jacuzziBounds(s,d),terraceStairs({...d.site.terrace,y:d.site.rearMidpoint[1]},s.terraceDepth,terraceGroundReference(s,d).drop,s,d));
fillCinemaOptions($('livingCinemaLayout'));
renderKitchenSchedule($('kitchen-equipment-schedule'));
const selectedSiteId=resolveSiteId(location.search,location.hash);
const siteOption=getSiteProfile(selectedSiteId);
let ready=false;
for(const option of SITE_OPTIONS){const node=document.createElement('option');node.value=option.id;node.textContent=option.label;$('site-select').append(node);}
$('site-select').value=selectedSiteId;
$('site-select').addEventListener('change',event=>{
  if(ready)persist();
  const url=new URL(location.href);url.searchParams.set('site',event.target.value);url.hash='';
  location.assign(url.href);
});
let coastalPanel;
let baseData,natureLoadError='';
try{
  const dataURL=new URL(`../${siteOption.dataPath}`,import.meta.url);
  if(['orla-1','emilii-plater-43'].includes(selectedSiteId))dataURL.searchParams.set('v','1.47.0');
  const response=await fetch(dataURL);
  if(!response.ok)throw new Error(`Site data could not be loaded (${response.status})`);
  baseData=await response.json();
}catch(error){
  console.error(error);$('loading').replaceChildren();
  const heading=document.createElement('strong');heading.textContent=`${siteOption.label} could not load.`;
  const note=document.createElement('span');note.textContent='Refresh to retry, or choose another property above.';
  $('loading').append(heading,note);throw error;
}
if(selectedSiteId==='sternicza-11'){
  const datasets=await Promise.allSettled(['sternicza-surrounding-nature.json','sternicza-neighbor-roofs.json','sternicza-ground-colour.json'].map(async file=>{
    const response=await fetch(new URL(`../data/${file}`,import.meta.url));
    if(!response.ok)throw new Error(`${file}: ${response.status}`);
    return response.json();
  }));
  if(datasets[0].status==='fulfilled')baseData.existingVegetation=datasets[0].value;
  else natureLoadError='Existing tree data could not load. Refresh to retry; the current results exclude those canopies.';
  if(datasets[1].status==='fulfilled')baseData.neighborRoofObservations=datasets[1].value;
  if(datasets[2].status==='fulfilled')baseData.contextGroundColour=datasets[2].value;
}
const profile=getSiteProfile(selectedSiteId,baseData);
const canonicalURL=new URL(location.href);
if(canonicalURL.searchParams.get('site')!==profile.id){canonicalURL.searchParams.set('site',profile.id);history.replaceState(null,'',canonicalURL);}
const {FIELDS,DEFAULTS,sanitizeState,encodeState,decodeState,scenarioState,matchesScenario,migrateSavedState,changeHedgeHeight}=createStateModel(profile);
const hedgeScenarios=[
  {id:'starter',label:'2.5 m hedges · original ground'},
  {id:'raised',label:'4 m hedges + 0.5 m planting beds'},
  {id:'tall',label:'6 m hedges · open above'},
  {id:'canopy',label:'6 m hedges + terrace canopy'},
];
const BUILDING_TARGETS=getBuildingTargets(baseData),BUILDING_FIELDS=buildingFields(baseData);
// Review deployments share the Pages origin. Keep their experiments out of the
// user's production scenarios, including legacy migration and saved scenario A.
const previewScope=location.pathname.split('/').find(segment=>/^review-[a-z0-9-]+$/i.test(segment));
const storageKey=`garden-lab-${profile.id}-v${STATE_VERSION}${previewScope?`-${previewScope}`:''}`;
const safeRead=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
let openedDesign='Latest defaults';
function readSaved(suffix=''){
  const current=safeRead(`${storageKey}${suffix}`,null);
  if(current&&typeof current==='object'&&!Array.isArray(current)&&current.siteId===profile.id){if(!suffix)openedDesign='Opened saved design';return migrateSavedState(current,STATE_VERSION);}
  if(previewScope)return suffix?null:sanitizeState(DEFAULTS);
  for(const version of Array.from({length:STATE_VERSION-6},(_,index)=>STATE_VERSION-1-index)){
    const previousSite=safeRead(`garden-lab-${profile.id}-v${version}${suffix}`,null);
    if(previousSite&&typeof previousSite==='object'&&!Array.isArray(previousSite)&&previousSite.siteId===profile.id){
      const restored=migrateSavedState(previousSite,version,{restoreCurrentGarageProposal:!suffix,adoptResortUpdate:!suffix,adoptGardenRefinement:!suffix,adoptInteractiveLiving:!suffix,adoptCleanLiving:!suffix,adoptCinemaKitchen:!suffix,adoptPrivacyFeedback:!suffix,adoptOutdoorLiving:!suffix,adoptLivingSeasons:!suffix});
      if(!suffix)openedDesign=previousSite.basementGarageEnabled!==true&&restored.basementGarageEnabled
        ?'Opened saved design · two-car garage restored':'Opened earlier saved design';
      return restored;
    }
  }
  if(profile.id===DEFAULT_SITE_ID)for(const version of [5,4,3,2,1]){
    const saved=safeRead(`sternicza-garden-lab-v${version}${suffix}`,null);
    if(saved&&typeof saved==='object'&&!Array.isArray(saved)){if(!suffix)openedDesign='Opened earlier saved design';return migrateSavedState(saved,version,{adoptPrivacyFeedback:!suffix,adoptOutdoorLiving:!suffix,adoptLivingSeasons:!suffix});}
  }
  return suffix?null:sanitizeState(DEFAULTS);
}
function hasSharedDesign(hash){
  const match=/^#v=(\d+)(?:&|$)/.exec(hash);
  return Boolean(match&&Number(match[1])>=1&&Number(match[1])<=STATE_VERSION);
}
const openedSharedDesign=hasSharedDesign(location.hash);
let settings=openedSharedDesign?decodeState(location.hash):readSaved();
if(openedSharedDesign)openedDesign='Opened linked design';
if(!profile.hasGarage)settings.removeGarage=true;
let data,scene,observer,analysis,costEstimate,updateTimer,toastTimer,lastSceneMode,sun,shade,sunPlayback,treeControls,privacyControls,pavilionControls,garageControls,studioControls,designChecks,seaView,seaCorridor,seaSettingsSignature;
const designHistory=createDesignHistory(settings);
let garageViewActive=false;
let interiorWorkspace,interiorWorkspacePromise;
let comparisonA=readSaved('-A'),comparisonB=null,showingA=false;
if(comparisonA)comparisonA=sanitizeState(comparisonA);
const fmt=(v,d=1)=>Number.isFinite(v)?v.toFixed(d):'—';
function toast(message){$('toast').textContent=message;$('toast').classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('visible'),3500);}
const modelFullscreen=createModelFullscreen({onResize:()=>{
  scene?.resize();interiorWorkspace?.resize();
  if(data&&!settings.interiorEnabled&&['plan','section','sun'].includes(settings.mode))showMode();
}});
modelFullscreen.register($('viewer'),{button:$('viewer-fullscreen'),focusTarget:()=>
  settings.mode==='walk'?$('scene-host').querySelector('canvas')||$('viewer-fullscreen'):$('viewer-fullscreen')});
modelFullscreen.register($('interior-host'));

function syncNeighborhoodControls(){
  const summary=existingVegetationSummary(baseData,settings),section=$('neighborhood-controls');
  section.hidden=profile.id!=='sternicza-11'&&!baseData.existingVegetation;
  if(section.hidden)return;
  const legacy=profile.id===DEFAULT_SITE_ID;
  $('neighborhood-title').textContent=legacy?'Around Sternicza':`Around ${profile.label}`;
  $('neighborhood-intro').textContent=legacy?'Existing trees from the 2024 laser scan, with nearby façades reconstructed from your reference views.':`Existing canopy groups from the ${summary.acquisition} laser scan. Crown positions and extents follow the measurements; stems and species are not surveyed.`;
  $('neighborhood-source-links').innerHTML=legacy?'<a href="./data/sternicza-surrounding-nature.json" target="_blank" rel="noopener noreferrer">Canopy sources &amp; acquisition dates ↗</a> · <a href="./data/sternicza-appearance-observations.json" target="_blank" rel="noopener noreferrer">Façade observations ↗</a>':`<a href="./${escapeHTML(siteOption.dataPath)}" target="_blank" rel="noopener noreferrer">Canopy measurements &amp; acquisition dates ↗</a>${baseData.provenance?.sourceSnapshot?` · <a href="./${escapeHTML(baseData.provenance.sourceSnapshot)}" target="_blank" rel="noopener noreferrer">Property source evidence ↗</a>`:''}`;
  for(const key of ['existingVegetation','existingCanopyAnalysis'])$(key).checked=settings[key];
  $('existingLeafMode').value=settings.existingLeafMode;
  $('existingCanopyAnalysis').disabled=!summary.available||!settings.existingVegetation;
  $('neighborhood-tree-count').textContent=summary.available?`${summary.count} measured canopy groups`:'Canopy data unavailable';
  $('existing-nature-status').textContent=natureLoadError||(summary.shown
    ?`${summary.leafOnCount} leafy crowns shown. ${summary.includedInAnalysis?'Dense crown envelopes are included in privacy and shade.':'Canopies are excluded from numerical privacy and shade.'}`
    :'Existing canopies hidden and excluded from privacy and shade.');
}
function persist(){
  if(ready){if(!showingA)designHistory.record(settings);studioControls?.history(designHistory);}
  try{localStorage.setItem(storageKey,JSON.stringify(settings));}catch{}
  // An opened comparison link must track edits as well as local storage;
  // otherwise its old hash wins on reload and silently undoes a species swap.
  if(ready&&hasSharedDesign(location.hash)){
    const url=new URL(location.href);url.hash=encodeState(settings);history.replaceState(null,'',url);
  }
}

const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function syncScenarioOptions(){
  const layouts=getScreeningLayouts(profile.id,settings.gardenProgram,settings);
  const signature=JSON.stringify(layouts.map(({id,label})=>[id,label]));
  if($('scenario').dataset.options===signature)return;
  const scenarioSelect=$('scenario');scenarioSelect.replaceChildren();
  const addOption=(host,id,label)=>{const option=document.createElement('option');option.value=id;option.textContent=label;host.append(option);};
  if(layouts.length){
    const plantingGroup=document.createElement('optgroup');plantingGroup.label='Complete planting layouts';
    for(const layout of layouts)addOption(plantingGroup,layout.id,layout.label);
    scenarioSelect.append(plantingGroup);
  }else addOption(scenarioSelect,'default',`${fmt(DEFAULTS.hedgeRear,1)} m hedges · ${DEFAULTS.gardenRaise>0?`+${fmt(DEFAULTS.gardenRaise,1)} m garden`:'original ground'} · default`);
  const hedgeGroup=document.createElement('optgroup');hedgeGroup.label='Hedge settings · keep current trees';
  for(const scenario of hedgeScenarios)addOption(hedgeGroup,scenario.id,scenario.label);
  scenarioSelect.append(hedgeGroup);addOption(scenarioSelect,'custom','Custom configuration');
  $('scenario').dataset.options=signature;
}

function renderSiteDetails(){
  const site=baseData.site,t=site.terrace,pool=poolBounds(settings,baseData),esc=escapeHTML;
  const width=site.frontage??profile.bounds.maxX-profile.bounds.minX,depth=site.depth??profile.bounds.maxY-profile.bounds.minY;
  document.title=`${profile.label} · Garden Lab`;
  document.querySelector('meta[name="description"]').content=`Explore privacy, garden levels, seasonal sunlight and costs at ${profile.address}.`;
  document.documentElement.dataset.site=profile.id;
  $('property-name').textContent=profile.label.toUpperCase();
  $('sopot-planning').hidden=site.city!=='Sopot';
  $('gdansk-planning').hidden=site.city==='Sopot';
  $('location-label').textContent=site.district?`${site.city||"Gdańsk"} · ${site.district}`:profile.id==='nadmorska-17'?'Gdańsk · Jelitkowo':'Gdańsk · Brzeźno';
  const areaNote=site.areaNote||(site.advertisedArea&&Math.abs(site.advertisedArea-site.area)>.01
    ?`Mapped parcel ${fmt(site.area,2)} m²; advertised ${fmt(site.advertisedArea,0)} m². Confirm the parcels and boundary included in the sale.`:'');
  $('site-evidence-note').hidden=!areaNote;
  $('site-evidence-note').textContent=areaNote;
  $('site-context-note').hidden=!site.contextNote;
  $('site-context-note').textContent=site.contextNote||'';
  document.querySelector('.night-model-note').textContent=`Lighting follows the selected date and local time, fading in at dusk. Window activity is illustrative.${profile.id==='sternicza-11'?' Selected façade layouts follow your reference views; concealed elevations remain approximate. Building 4h’s garden-facing walls stay blank.':' Window locations are illustrative.'} Brightness is a visual comparison, not a lux calculation. Lighting does not change the geometric screening percentages.`;
  if(site.streetView){
    const frontButton=document.querySelector('[data-preset="front"]');frontButton.replaceChildren();
    const icon=document.createElement('span');icon.textContent='♧';
    const detail=document.createElement('small');detail.textContent='Street view';
    frontButton.append(icon,document.createTextNode(`${site.streetView.label} entry`),detail);
  }
  $('neighborhood-status').textContent=baseData.neighborhood?`${baseData.neighborhood.totalBuildingCount} mapped buildings · ${baseData.neighborhood.radius??200} m neighbourhood · ${baseData.neighborhood.acrossStreetCount} on the far side of the street`:`${baseData.buildings.length} mapped surrounding buildings`;
  for(const [yaw,label,compass] of [[0,site.viewLabels?.garden||'Rear garden',profile.rearBearingLabel],[-90,site.viewLabels?.left||'Left boundary',profile.leftBearingLabel],[90,site.viewLabels?.right||'Right boundary',profile.rightBearingLabel],[180,site.viewLabels?.opposite||'Street',profile.frontBearingLabel]])document.querySelector(`[data-look-yaw="${yaw}"]`).textContent=`${label} · ${compass}`;
  syncScenarioOptions();
  $('plot-dimensions').textContent=`${fmt(width,1)} × ${fmt(depth,1)} m · ${fmt(site.area,0)} m² mapped plot`;
  $('hedge-orientation').textContent=`Looking from the house into the rear garden: left is ${profile.sideLabels.left}, right is ${profile.sideLabels.right}.`;
  $('site-orientation').innerHTML=`Looking from house to garden (${esc(profile.rearBearingLabel)}): <strong>left = ${esc(profile.sideLabels.left)}</strong> · <strong>right = ${esc(profile.sideLabels.right)}</strong>. Plans keep ${esc(site.planTopLabel||'the street')} at the top.`;
  $('terrace-proposal').textContent=profile.id==='sternicza-11'?`Proposed ${fmt(t.width,1)} m wide terrace. The latest compact layout includes a 2.3 × 2.3 m seven-seat spa on the right when looking out.`:`Proposed ${fmt(t.width,1)} m wide terrace, with a compact jacuzzi and steps to the garden. Dimensions and siting are design assumptions.`;
  $('floor-assumption-note').textContent=site.floorHeightNote||`The initial living floor is assumed ${fmt(DEFAULTS.floorHeight,1)} m above the original garden reference. Adjust it to a measured level. Garden levels come from the terrain grid.`;
  $('removeGarage').closest('label').hidden=!profile.hasGarage;$('removeGarage').disabled=!profile.hasGarage;
  const highCount=(baseData.buildings||[]).reduce((n,b)=>n+(b.highFeatures?.length||0),0);
  const roofCount=[site.house,site.garage,...baseData.buildings].filter(Boolean).reduce((n,b)=>n+(b.roofPoints?.length||0),0);
  const formatSource=source=>{
    try{const url=new URL(source.url);if(!['https:','http:'].includes(url.protocol))return '';return `<li><a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${esc(source.title)} ↗</a>${source.details?`<small>${esc(source.details)}</small>`:''}</li>`;}catch{return '';}
  };
  $('about-content').innerHTML=`<h2>${esc(profile.label)}.<br>Measured context. Adjustable design.</h2>
    <p>A planning simulator for ${esc(profile.address)}. The site and surrounding buildings come from public mapping and elevation data; the renovation and planting are proposals.</p>
    <h3>What the model knows</h3><ul>
      <li>Mapped parcel area ${fmt(site.area,2)} m²; ${esc(site.frontageLabel||'frontage')} ${fmt(width,2)} m; local depth ${fmt(depth,2)} m.</li>
      <li>Parcel${(site.parcels?.length||0)>1?'s':''}: ${esc((site.parcels||[]).join(', '))}. A cadastral outline does not verify ownership or a sale boundary.</li>
      ${Number.isFinite(site.frontSetback)?`<li>The mapped house starts approximately ${fmt(site.frontSetback,2)} m from the ${esc(site.planTopLabel||'street-side parcel boundary')}. This is a mapped footprint distance.</li>`:''}
      <li>Main house${profile.hasGarage?' and detached garage':''}, ${baseData.buildings.length} surrounding building volumes and a ${fmt(baseData.terrain.cellSize,0)} m terrain grid. ${roofCount?`${roofCount.toLocaleString()} reduced roof points provide selected roof detail.`:'Roofs use the available building model heights.'}</li></ul>
    ${site.contextNote?`<h3>Site context to verify</h3><p>${esc(site.contextNote)}</p><p>${esc(site.areaNote||'')}</p>`:''}
    ${site.gardenTraces?`<h3>How to read this proposal</h3><p>${esc(site.gardenTraces.source)}. The dashed blue and brown shapes on the plan mark the pond and gazebo. Their heights and depths are unknown.</p><ul>${site.designNotes.map(note=>`<li>${esc(note)}</li>`).join('')}</ul>`:''}
    <h3>Design assumptions</h3><p>${esc(site.floorHeightNote||`The initial living floor is assumed +${fmt(DEFAULTS.floorHeight,1)} m above the original near-house garden reference. It is editable and is not a measured floor survey.`)} The ${fmt(t.width,1)} m terrace, ${fmt(pool.width,1)} × ${fmt(pool.length,1)} m pool, jacuzzi, glazing, furniture and finishes illustrate a renovation proposal.</p>
    <p>The house and terrace floor stay fixed when the garden rises. Hedges in the rear garden move with added soil only when that option is enabled; front and front-side thujas stay on existing ground. The fresh starting design uses ${fmt(DEFAULTS.hedgeRear,1)} m hedges and ${DEFAULTS.gardenRaise>0?`+${fmt(DEFAULTS.gardenRaise,1)} m garden fill`:'the original mapped garden ground'}${profile.screeningLayouts.length?', with the selected screening-tree layout. This is a design starting point; compare each viewpoint. Named planting layouts restore compatible hedge, fill, terrace and garage settings while retaining your floor level, viewpoint, date, supplier quotes and building adjustments':''}. Saved designs and older shared links retain their own trees. Terrain retains its mapped slope under a uniform addition; fill does not create a level slab. Available terrace and canopy controls are fitted to this property's proposal.</p>
    <h3>How screening is calculated</h3><p>Rays run from the selected eye position to sampled facade and roof points on ${BUILDING_TARGETS.length} target buildings. Finite hedge spans with clear front access openings, added screening-tree crowns, enabled existing canopy envelopes, the terrace canopy, finite pergola members and spa screens, and approximate surrounding building volumes can intercept them. Bare pergola lattice gaps stay open. Its optional dense foliage is an ideal established-planting comparison on two faces, not immediate screening or a seasonal growth prediction. The same finite structures are used in the plan, 3D view and sun calculations. Tree crowns have a finite width, depth and clear stem below them; they are not full-height walls. The percentage is the share of sampled points blocked from one observer, not visual-field area or a whole-garden guarantee. Target buildings are considered regardless of camera direction. The separate building inspector checks a dense façade grid for any mapped surrounding building, including those across the street, without moving the eye.</p>
    <p>Pine models use layered branch whorls, bark and irregular needle pads. ${profile.id==='sternicza-11'?'Twelve neighbouring buildings have reference-informed façade colours, window arrangements and selected balcony details. These are estimates from the supplied views; hidden elevations and other buildings remain illustrative. Building 4h’s two garden-facing wall sections stay blank following your observation':'Façade windows and material finishes are illustrative'}. Wall-exposure counts are not window counts. These details do not change source building footprints or heights. Added trees use a dense crown-envelope approximation; real branches, gaps and growth can change coverage. Evergreen crowns remain active all year. Deciduous crowns use a simple May–October leaf-on assumption when tied to the date; summer and winter overrides let you compare both conditions. Leaf-off crowns receive no opaque-foliage credit. Trunks placed outside a planting area do not improve the score. Position suggestions compare sampled rays from the current observer, not all views around the garden.</p>
    <p>From an outdoor viewpoint, the mapped house volume also blocks rays passing through it. Indoor presets assume an open sightline through glazing; individual house walls and window openings are not surveyed. Decorative planting is excluded from numerical screening. ${highCount?'Optional unverified high roof returns are excluded by default and can be included as a sensitivity comparison.':''} Building height and distance adjustments are what-if scenarios; Reset restores the mapped source geometry.</p>
    ${profile.id==='sternicza-11'?`<h3>Existing neighbourhood and sea views</h3><p>${baseData.existingVegetation?`${baseData.existingVegetation.canopies.length} canopy and shrub groups outside the plot are derived from classified GUGiK laser returns acquired on 1 October 2024. Their centres, elevations and crown extents are measured; stems, branches, leaves and unknown-species seasonality are reconstructed. Groups may contain several trees. Separate municipal inventory records are retained as supporting evidence. These trees are not purchases and do not increase the planting budget.`:'The optional existing-canopy dataset is unavailable; the current analysis excludes it.'} Ground colour comes from the scan’s ground returns, with transparent gaps where measurements are missing. Nine neighbouring roof shapes use additional building returns for visual detail; local numerical building blockers retain their documented source geometry.</p><p>The separate sea-height tool follows measured terrain and surface heights all the way to the mapped shore. It compares distant sea with a chosen patch of water, includes earth curvature and an adjustable clearance allowance, and reports uncovered directions as unknown. The 2024 surface includes buildings and vegetation together; garden leaf settings and renovation scenarios do not change that historical sea corridor. Heights are eye heights above local ground, not approved building heights. <a href="./docs/sternicza-realism-1-30.md" target="_blank" rel="noopener noreferrer">Neighbourhood evidence ↗</a> · <a href="./docs/sea-visibility-1.30.md" target="_blank" rel="noopener noreferrer">Sea-view method and sources ↗</a></p>`:''}
    ${profile.id!==DEFAULT_SITE_ID&&baseData.existingVegetation?`<h3>Existing trees and wooded outlook</h3><p>${existingVegetationSummary(baseData,settings).count} canopy groups derive from classified GUGiK laser returns acquired on ${esc(existingVegetationSummary(baseData,settings).acquisition)}. Crown centres, sampled elevations and extents follow the scan; trunks, branches, leaves and unknown-species seasonality are reconstructed. Groups may contain several trees. Existing observations on and around the plot are retained and do not increase the planting budget. Leaf-on envelopes provide an approximate shade and screening comparison; leaf-off crowns receive no opaque-foliage credit. Crown centres do not locate trunks or root protection areas.</p>${profile.id==='jaskowa-dolina-51'?'<p>The measured terrain rises into the forest behind the rear boundary. The pool, terrace and jacuzzi are provisional until the reported stream, tree stems and roots are surveyed. No channel, banks or bridge are modelled. <a href="./docs/jaskowa-dolina-1.45.md" target="_blank" rel="noopener noreferrer">Property evidence and proposal limits ↗</a></p>':''}`:''}
    <h3>Orientation</h3><p>The rear garden axis is ${fmt(profile.rearBearing,2)}° true (${esc(profile.rearBearingLabel)}). Looking from the house into the garden, left is ${esc(profile.sideLabels.left)} (${esc(profile.leftBearingLabel)}) and right is ${esc(profile.sideLabels.right)} (${esc(profile.rightBearingLabel)}). Plans keep ${esc(site.planTopLabel||'the street')} at the top and show true north.</p>
    <h3>Upper-floor views</h3><p>Eight views compare first-floor bedroom/office and ${profile.id==='nadmorska-17'?'tower-level concept':'second-floor (strych)'} outlooks toward the garden and street, seated or standing. First-floor and strych levels initially use +3.00 m and +6.00 m above the living floor. Both are editable assumptions, not surveyed storey heights. Eye offsets are 1.20 m seated and 1.65 m standing. ${profile.id==='sternicza-11'?'First-floor cameras sit just outside the rendered photo-informed front windows or proposed rear openings. Attic viewpoints remain conceptual. Other conceptual window positions sit 0.25 m outside the façade centre':'The conceptual window positions sit 0.25 m outside the centre of the mapped garden-facing or street-facing façade'}${site.streetView?.facade==='right'?' (the right/NE side on this corner property)':''}, so the camera and sightline calculations use the same unblocked point. Actual room positions, window frames, dormers and roof openings are not known; those may restrict the available view.</p>
    <h3>Garden after dark</h3><p>Preview night moves the local clock to 23:30 on the selected date. Warm tree, path and terrace accents, small hanging lanterns on the inner hedge sides, soft pool/spa light and selected neighbouring window panes fade in with the calculated solar elevation. Selected layouts can also include dining or path pendants. Pendants and hedge lanterns have separate switches and dimmers under the garden master switch; the independent supports and hanging shades are visible in daylight. Pendants follow their selected seating or path locations; hedge lanterns follow the planted spans, leaving access gaps clear. Neighbouring windows have their own switch and brightness controls; window activity selects a repeatable subset of illustrative openings, including across the street. ${profile.id==='sternicza-11'?'Building 4h’s observed blank garden walls stay blank.':''} The pattern is a scenario, not evidence of actual occupancy or surveyed lighting. These visual brightness controls do not represent lux or an electrical design, and do not change geometric screening percentages.</p>
    ${profile.id==='sternicza-11'?'<h3>Photo-informed house and terrace cover</h3><p>The supplied street photograph informs cream plaster, the brick basement plinth, white window frames, the raised entrance and roof finishes. The mapped footprint stays fixed. Reference roof planes fit the mapped height samples. The photographed street-right cross-gable overrides conflicting samples locally; its dimensions remain estimated, and the same adjusted roof drives shadows. Windows and concealed elevations are approximate. Rear living-room glazing, the balcony access door and the widened garage with side-return entrance stairs are proposed alterations. <a href="./data/house-appearance.json" target="_blank" rel="noopener noreferrer">House evidence and assumptions ↗</a></p><p>The optional balcony replaces the canopy. Its finished deck follows the first-floor height, with two minimal outer metal columns, an illustrative edge beam, 0.25 m slab and 1.10 m clear-glass guards. Member sizes, connections, bracing and foundations need structural design. Opaque members enter the privacy and shade calculations; clear guard glazing does not. A separate installed quote is required. Pool eye level is measured above the actual modeled water surface.</p>':''}
    <h3>Sun and shade</h3><p>The sun uses ${fmt(profile.latitude,6)}° N, ${fmt(profile.longitude,6)}° E with NOAA/Meeus equations and Europe/Warsaw local time, including daylight saving. Grid north is corrected to true north. Date, time and sun path are saved with each scenario.</p>
    <p>The shade map traces rays from outdoor samples on a 1 m grid. It includes modeled house roofs, neighbouring buildings, opaque hedges, added screening trees, enabled existing canopy envelopes, selected canopy or opaque balcony members, active sauna walls and roof, and local terrain. Sauna glazing is transparent to the rays. Pool and jacuzzi water use their rendered elevations. Percentages describe direct-sun sample points at the selected moment; they are not daily sunlight hours or irradiance. Unmapped vegetation, decorative planting, clouds, diffuse light and reflections are excluded. Existing canopy envelopes use the selected season and can be excluded with their analysis switch; reconstructed stems receive no numerical screening credit. Night is distinguished from architectural shade.</p>
    <h3>Dimensions</h3><p>Turn on Dimensions for subtle measurement lines in the model, plan and sightline views, plus interior room sizes, areas, headroom, furniture footprints and window/door openings. Interior labels follow the current room and floor, and hide behind opaque walls. Boundary gaps are the shortest horizontal distances to the mapped parcel edges; pool gaps include its coping. Heights and drops follow the current design and terrain levels. These are model dimensions, not a construction survey or approved building setbacks.</p><h3>Costs and saved designs</h3><p>Thuja counts follow each selected hedge length and planting spacing. Added screening trees use referenced nursery purchase sizes and plant prices; edited larger specimens require a custom quote. Delivery, lifting, planting and establishment are separate editable amounts. Soil quantities exclude the proposed terrace, pool, active spa footprints and any retained garage. Custom balconies, pergolas and local privacy screens require separate installed quotes; zero remains unquoted even when planning allowances are enabled. Whole-garden planning allowances cover spa installations and garden finishes where enabled; entering a positive installed quote replaces the corresponding estimate. Published product prices are benchmarks, not received site quotations. Rates, supplier quotes, transport, drainage and retaining allowances are editable. This is a planning budget, not an engineered earthwork design. Each property keeps its own trees, settings and scenario A. Shared links and exports include the property identity. Existing Sternicza links remain readable.</p>
    <h3>Dataset limitations</h3><ul>${(baseData.limitations||[]).map(note=>`<li>${esc(note)}</li>`).join('')}</ul>
    <h3>Primary data sources</h3><ul class="source-links">${[...(baseData.sources||[]),...(baseData.existingVegetation?.sources||[]).map(source=>({...source,title:source.title||'Gdańsk municipal tree inventory',details:source.acquired?`Acquired ${source.acquired}; crown groups derived from classified vegetation returns.`:'Separate inventory evidence; individual species are not automatically assigned to scan groups.'}))].map(formatSource).join('')}<li><a href="https://gml.noaa.gov/grad/solcalc/calcdetails.html" target="_blank" rel="noopener noreferrer">NOAA · solar calculation method ↗</a></li></ul>
    <p class="field-note">Horizontal source: ${esc(baseData.coordinates.horizontalCRS)}. Height datum: ${esc(baseData.coordinates.verticalDatum)}. Mapped geometry and floor/design assumptions should be checked against measurements before a construction decision.</p>`;
}

function buildFields(){
  const costHeadings={costSpacing:'Thujas & planting',costAreaOverride:'Soil quantities',costFillRate:'Materials & transport',costRetainingAllowance:'Site allowances'};
  for(const [key,f] of Object.entries(FIELDS)){
    if(['look','solar','garage-preview','manual'].includes(f.group))continue;
    const host=$(`${f.group}-controls`),field=document.createElement('div');
    const isCost=f.group.startsWith('cost');
    field.className=isCost?'field cost-field':'field';field.dataset.field=key;
    if(f.group==='building')field.dataset.building=key.match(/^b(\d+)/)[1];
    const unit=f.unit||'m',spokenUnit=unit==='m'?'metres':unit;
    if(costHeadings[key]){const h=document.createElement('h4');h.textContent=costHeadings[key];host.append(h);}
    if(isCost){
      field.innerHTML=`<label for="${key}">${f.label}</label><div class="cost-input"><input id="${key}" type="number" min="${f.min}" max="${f.max}" step="${f.step}" aria-label="${f.label} in ${spokenUnit}"><span>${unit}</span></div>${f.help?`<p class="field-note">${f.help}</p>`:''}`;
    }else if(f.min===f.max){
      field.innerHTML=`<div class="field-top"><label for="${key}-value">${f.label}</label><span class="value-input"><input id="${key}-value" type="number" value="${f.value}" readonly aria-label="${f.label} in ${spokenUnit}"><span>${unit}</span></span></div>`;
    }else{
      field.innerHTML=`<div class="field-top"><label for="${key}">${f.label}</label><span class="value-input"><input id="${key}-value" type="number" min="${f.min}" max="${f.max}" step="${f.step}" aria-label="${f.label} in ${spokenUnit}"><span>${unit}</span></span></div><input id="${key}" type="range" min="${f.min}" max="${f.max}" step="${f.step}"><div class="range-labels"><span>${f.min} ${unit}</span><span>${f.max} ${unit}</span></div>`;
    }
    if(!isCost&&f.help){
      const help=document.createElement('p');help.id=key+'-help';help.className='field-note';help.textContent=f.help;field.append(help);
      for(const input of field.querySelectorAll('input'))input.setAttribute('aria-describedby',help.id);
    }
    host.append(field);
    if(f.min===f.max)continue;
    const change=value=>{
      if(value==='')return;
      const n=Number(value);if(!Number.isFinite(n))return;
      settings[key]=Math.max(f.min,Math.min(f.max,n));
      if(key==='garageSpaces')settings[key]=Math.round(settings[key]);
      if(f.group==='upperfloor')settings=sanitizeState(settings);
      if(['hedgeRear','hedgeLeft','hedgeRight','hedgeFront'].includes(key))settings=changeHedgeHeight(settings,key,settings[key]);
      if(key==='observerX'||key==='observerY')settings.preset='custom';
      if(showingA){showingA=false;comparisonB=null;}
      if(f.group==='night'){stopSunPlayback();syncControls();updateSun();return;}
      $('scenario').value='custom';syncControls();scheduleUpdate();
    };
    $(key).addEventListener('input',e=>change(e.target.value));
    if(isCost)$(key).addEventListener('change',()=>{syncControls();});
    if($(`${key}-value`)){
      $(`${key}-value`).addEventListener('input',e=>change(e.target.value));
      $(`${key}-value`).addEventListener('change',e=>change(e.target.value));
      $(`${key}-value`).addEventListener('keydown',e=>{if(e.key==='Enter')e.target.blur();});
    }
  }
  for(const b of BUILDING_TARGETS){const option=document.createElement('option');option.value=b.index;option.textContent=b.label;$('building-select').append(option);}
  const high=document.createElement('label');high.className='switch-row';
  const hasHighFeatures=baseData.buildings.some(b=>(b.highFeatures?.length||0)>0);
  high.innerHTML='<span>Include tall unverified roof returns<small>Sensitivity check for uncertain rooftop features.</small></span><input id="includeHighFeatures" type="checkbox" role="switch">';
  high.hidden=!hasHighFeatures;
  $('assumption-controls').append(high);
  $('includeHighFeatures').disabled=!hasHighFeatures;
  $('building-select').closest('.building-assumptions').hidden=BUILDING_TARGETS.length===0;
}

function buildUpperFloorViewpoints(){
  const host=$('upper-floor-viewpoints');
  for(const [level,title,subtitle] of [['first','First floor · bedroom / office','Views from the upper rooms'],['attic',profile.id==='nadmorska-17'?'Tower level · concept':'Second floor · strych',profile.id==='nadmorska-17'?'Small tower; window positions assumed':'Views from the attic']]){
    const heading=document.createElement('h4');heading.textContent=title;
    const note=document.createElement('small');note.textContent=subtitle;heading.append(note);
    const grid=document.createElement('div');grid.className='viewpoints';grid.setAttribute('role','group');grid.setAttribute('aria-label',title);
    for(const basePreset of UPPER_FLOOR_PRESETS.filter(p=>p.level===level)){
      const preset=upperFloorPreset(basePreset.id,baseData);
      const button=document.createElement('button');button.type='button';button.dataset.preset=preset.id;
      button.setAttribute('aria-label',preset.label);button.setAttribute('aria-pressed','false');
      button.append(document.createTextNode(preset.facing==='garden'?'Rear garden':'Street'));
      const small=document.createElement('small');small.textContent=preset.posture==='seated'?'Seated':'Standing';button.append(small);grid.append(button);
    }
    host.append(heading,grid);
  }
}

function syncBuildingControls(){
  const selected=Number($('building-select').value);
  document.querySelectorAll('[data-building]').forEach(f=>f.hidden=Number(f.dataset.building)!==selected);
  if(!baseData)return;
  const assumptions=buildingAssumptions(baseData,settings),b=assumptions.find(x=>x.index===selected);
  if(b)$('building-baseline').innerHTML=`<div><span>Roof height above base</span><strong>${fmt(b.baselineHeight,2)} <small>→</small> ${fmt(b.height,2)} m</strong></div><div><span>House → building centre</span><strong>${fmt(b.baselineDistance,2)} <small>→</small> ${fmt(b.distance,2)} m</strong></div><small>Mapped baseline → current comparison</small>`;
  const active=assumptions.filter(x=>x.active);
  $('building-overrides-note').textContent=active.length?`${active.length} building${active.length===1?'':'s'} adjusted for this comparison. Reset restores the mapped data.`:'Using mapped buildings. No geometry overrides.';
  $('geometry-status').textContent=active.length?`What-if geometry · ${active.length} building${active.length===1?'':'s'} adjusted`:'Mapped terrain + building data';
  $('geometry-status').classList.toggle('what-if',active.length>0);
  $('reset-building').disabled=!b?.active;
  $('reset-buildings').disabled=!active.length;
}

function syncControls(){
  syncNeighborhoodControls();
  studioControls?.sync();
  const fence=boundaryFenceLayout(settings,data||baseData);
  $('boundary-fence-controls').hidden=profile.id!==DEFAULT_SITE_ID;
  $('boundary-gate-settings').hidden=!fence.enabled;
  for(const key of ['perimeterFenceEnabled','pedestrianGateOpen','garageGateOpen','jacuzziCoverClosed','coldPlungeCoverClosed','officeCoworking','officeGuestBedOpen','gymBenchParked','showEquipmentLabels','diningTableExtended','poolCoverClosed','garageDoorOpen','seasonalEffects','winterSnow','smartLightsEnabled'])$(key).checked=settings[key]===true;
  document.querySelectorAll('[data-home-setting]').forEach(input=>input.checked=settings[input.dataset.homeSetting]===true);
  $('home-controls').hidden=profile.id!==DEFAULT_SITE_ID;
  $('home-gates').hidden=!fence.enabled;
  $('home-office').hidden=settings.designStyle==='current';
  $('home-cinema').hidden=settings.designStyle==='current';
  $('home-kitchen').hidden=settings.designStyle==='current';
  syncCinemaControls($('livingCinemaLayout'),$('living-cinema-note'),settings);
  const scheduleKey=String(settings.alcoholFreeKitchen)+':'+String(settings.secondaryDishwasherWidth),scheduleHost=$('kitchen-equipment-schedule');
  if(scheduleHost.dataset.schedule!==scheduleKey){renderKitchenSchedule(scheduleHost,settings);scheduleHost.dataset.schedule=scheduleKey;}
  $('terraceAudioEnabled').checked=settings.terraceAudioEnabled===true;
  $('terrace-audio-control').hidden=profile.id!==DEFAULT_SITE_ID||settings.designStyle==='current';
  $('home-gym').hidden=profile.id!==DEFAULT_SITE_ID||!settings.basementGarageEnabled||!getHouseFloorPlan({floor:'basement',settings,data:data||baseData}).fixtures.some(f=>f.id==='gym-bench');
  $('boundary-fence-summary').textContent=fence.enabled
    ?`${fence.style.infillName} · ${fmt(fence.height,2)} m above local ground.${settings.metalPalisadeFence?' At least 35% open area, counting posts and rails.':''} Pedestrian opening ${fmt(fence.quantities.pedestrianGateWidth,2)} m · garage opening ${fmt(fence.quantities.garageGateWidth,2)} m.`
    :'Perimeter fence hidden.';
  const styleQuoteField=document.querySelector('[data-field="costStyleUpgradeQuote"]');
  if(styleQuoteField)styleQuoteField.hidden=settings.designStyle==='current';
  const fenceQuoteField=document.querySelector('[data-field="costBoundaryFenceQuote"]');
  if(fenceQuoteField)fenceQuoteField.hidden=!fence.enabled;
  const program=gardenProgram(settings,baseData),spa=program.active;
  const pavilion=program.id==='spa-pavilion';
  const privateSeating=settings.privateGardenSeating!==false;
  const sunbedLabels=privateSeating
    ?['2 sunbeds · side by side','3 sunbeds · side by side','4 sunbeds · side by side']
    :['Garden side · 2 parallel loungers','Garden side + front end · 3 loungers','Garden side + both ends · 4 loungers'];
  Array.from($('poolSunbedSides').options).forEach((option,index)=>{option.textContent=sunbedLabels[index];});
  $('summer-layout-description').textContent=privateSeating
    ?'Side-by-side sunbeds face the same direction. The right garden edge stays free of seating; lit paths connect the pool and central fire lounge.'
    :'Compact loungers around the pool edges and lit garden paths; the fire lounge lines up with the terrace jacuzzi.';
  const poolGrove=settings.gardenProgram==='spa-pool-grove',corner=settings.gardenProgram==='spa-corner',aligned=settings.gardenProgram==='spa-aligned',grove=settings.gardenProgram==='spa-grove',screened=settings.gardenProgram==='spa-screened';
  const compact=pavilion||poolGrove||corner||aligned||grove||screened||settings.gardenProgram==='spa-compact',tub=jacuzziBounds(settings,baseData),pool=poolBounds(settings,baseData);
  const edge=settings.gardenProgram==='spa-edge';
  $('garden-program-wrap').hidden=profile.id!=='sternicza-11';
  $('pavilion-program-option').hidden=!pavilion;
  $('garden-program').value=pavilion?'spa-pavilion':settings.gardenProgram;
  $('pictured-tree-controls').hidden=profile.id!=='sternicza-11';
  const pictureMatched=matchesPicturedTrees(settings),excelsaMatched=matchesExcelsaTrees(settings);
  $('pictured-tree-status').textContent=excelsaMatched?'Earlier planting · three 9 m Excelsa at the reference positions.':pictureMatched?'Original pine reference · three 10 m pines at the pictured positions.':settings.summerPoolLayout?'Retained planting · Garden changes keep your current tree positions. Use tree controls to change planting.':`${openedDesign} · ${(settings.screeningTrees||[]).length} trees in your current comparison.`;
  $('pictured-tree-status').dataset.matches=String(pictureMatched);
  $('pictured-tree-status').dataset.planting=excelsaMatched?'excelsa':pictureMatched?'reference-pines':'custom';
  $('pictured-tree-status').classList.remove('different');
  $('pictured-tree-coordinates').innerHTML=PICTURED_TREES.map((tree,index)=>`<tr><th scope="row">T${index+1}</th><td>${fmt(tree.x,2)}</td><td>${fmt(tree.y,2)}</td><td>${fmt(tree.height,1)}</td></tr>`).join('');
  $('garden-program-note').textContent=settings.summerPoolLayout&&!pavilion&&spa
    ?`Left-edge layout · ${fmt(pool.width,1)} × ${fmt(pool.length,1)} m pool along the left/east boundary, with ${settings.poolSunbedSides+1} sunbeds ${privateSeating?'side by side, facing the same direction. The right-side dining spot is removed to keep seating away from the exposed PCK view':'parallel to the pool edges'}. The fire lounge is centred on the house and terrace jacuzzi. Illuminated paths connect the garden destinations, with ${settings.coldPlungeUse==='shower'?'a rinse shower and dry deck beside the sauna':'the cold plunge recessed into its surround'}. The pool fits around the retained pine positions. This layout follows your spatial preference; compare Sun & shade for seasonal sunlight.`
    :program.renovation
    ?`${program.renovation.name}: ${program.renovation.description} Pool ${fmt(pool.width,1)} × ${fmt(pool.length,1)} m. The style coordinates the pool, central fire lounge, dining, paths and planting. Existing screening trees stay at their selected positions. Switch off Style garden layout to restore your selected garden programme.`
    :pavilion
    ?'Pavilion alternative: 3.5 × 8 m pool on the west side, dining near the terrace, fire lounge in the central garden and resting places beside the rear plunge. The selected planting is retained. Open Corner pavilion alternative to change its location and height; switching it off restores the previous garden programme. Choosing another programme here also leaves the pavilion alternative.'
    :poolGrove
    ?`${fmt(pool.width,1)} × ${fmt(pool.length,1)} m pool beside the rear-left/east planting in the earlier garden layout. Enable the left-edge layout for the central fire lounge, parallel sunbeds and retained boundary planting. Current tree heights: ${(settings.screeningTrees||[]).filter(tree=>tree.enabled).map(tree=>`${fmt(tree.height,1)} m`).join(' · ')||'none'}. Crown overhang and trunk-to-coping distances remain visible in Plan. Compare the PCK3 result at each viewpoint.`
    :corner
    ?`Previous starting layout: three pines in a 2.8 × 3.9 m rear-left/east group, with the nearest pair 2.50 m apart. Its default uses 10 m height and 6 m crowns inside the plot; actual specimens need confirmation. Custom tree positions and sizes are shown in Plan. PCK3 remains partly visible, especially from the jacuzzi. Full-perimeter thujas screen all four edges with the front access openings clear.`
    :aligned
    ?`${fmt(pool.width,1)} × ${fmt(pool.length,1)} m pool toward the house; three overlapping 9.5 m pine crowns spread across PCK3. The nearest and centre trunks are about 3.05 m apart. The living-room and jacuzzi views improve substantially, with small gaps and roof-edge slivers remaining. The rear garden viewpoint and sunken lounge remain exposed. Full-perimeter thujas cover front, left, right and rear, apart from the access openings.`
    :grove
    ?`${fmt(pool.width,1)} × ${fmt(pool.length,1)} m pool beside the close rear-left/east grove. The default nearest pine is just 2.00 m from the centre pine, 1.00 m beyond the far water edge. All three crowns overlap. Front thujas screen the street with access openings. Compare PCK3 from each viewpoint; the compact group leaves more of the building visible from the living room.`
    :screened
    ?`${fmt(pool.width,1)} × ${fmt(pool.length,1)} m pool moved toward the house, with the nearest tall pine at its far end. The other two pines complete the left/east screening group. Front thujas add a street screen with access openings. Compare the living-room, jacuzzi and garden views.`
    :compact
    ?'Pool along the left/east boundary; compact six-person sauna tucked into the far right/west corner; cold plunge beside the rear boundary. The outer pine moves farther left toward PCK3. Compare all viewpoints and the crown overhang shown in the dimensions.'
    :edge
    ?'Pool near the left/east edge; sauna in the far right/west rear corner; cold plunge by the rear boundary. The narrow pool-to-boundary strip is planting space; pool access is from the inner garden. The default groups three tall pines at the far-left end of the pool. This favors the jacuzzi and garden views; use Balanced views or Living-room priority to compare the more exposed house sightlines.'
    :spa
    ?'East-side pool; rear-right sauna facing the garden; edge jacuzzi, sunken lounge and cold plunge. New planting presets fit this layout. The previous screening figures apply only to the previous layout.'
    :'Original west-pool layout. Choose Excelsa + longer pool for the latest arrangement. Custom tree positions are retained and checked for conflicts.';
  const hasFront=profile.hasFrontHedge,front=frontHedgeLayout(settings,baseData);
  const sideAccess=boundaryAccessLayout(settings,baseData),access=[...front.openings,...sideAccess];
  const accessText=access.map(g=>`${g.label.replace(' · proposed','')} ${fmt(g.width,2)} m`).join(' · ');
  const streetSide=baseData.site.streetView?.facade,streetHedge=streetSide==='right'?settings.hedgeRight:streetSide==='left'?settings.hedgeLeft:settings.hedgeFront;
  $('full-perimeter-wrap').hidden=!profile.hasFullPerimeterHedges;
  $('perimeter-hedge-note').hidden=!hasFront;
  const planted=hedgeSegments(settings,baseData).filter(h=>h.height>0);
  const sideLength=side=>planted.filter(h=>h.side===side).reduce((sum,h)=>sum+Math.hypot(h.b[0]-h.a[0],h.b[1]-h.a[1]),0);
  $('perimeter-hedge-note').textContent=settings.hedgeFullPerimeter
    ?`Full plot: front ${fmt(sideLength('front'),2)} m · left ${fmt(sideLength('left'),2)} m · right ${fmt(sideLength('right'),2)} m · rear ${fmt(sideLength('rear'),2)} m. Side hedges continue beside the house. Design access openings remain clear.`
    :'Side hedges start at the rear garden. Turn on Hedge the whole plot to continue them beside the house and along the front garden.';
  document.querySelector('[data-field="hedgeFront"]').hidden=!hasFront;
  document.querySelector('[data-field="terraceWidth"]').hidden=profile.id!==DEFAULT_SITE_ID;
  document.querySelector('[data-field="costTreePriceFront"]').hidden=!hasFront;
  document.querySelector('[data-preset="front"]').hidden=!hasFront;
  $('front-hedge-note').hidden=!hasFront;
  $('front-hedge-note').textContent=settings.hedgeFront>0
    ?`${baseData.site.edgeLabels?.front||'Front hedge'}: ${fmt(front.length,2)} m of ${fmt(settings.hedgeFront,1)} m thujas on the original ground. ${accessText?`Clear access: ${accessText}. `:''}Opening positions are design assumptions, not surveyed gates. Use the street viewpoint to inspect the entrance side.`
    :'This boundary hedge is off. Set a height to add screening; proposed access openings remain clear.';
  const streetView=settings.preset==='front'||upperFloorPreset(settings.preset,baseData)?.facing==='street';
  $('sightline-results').hidden=streetView;
  $('building-details').hidden=streetView;
  $('street-screening-card').hidden=!streetView;
  $('street-screening-result').textContent=`${upperFloorPreset(settings.preset,baseData)?'Upper-floor':'Ground-level'} street view toward ${baseData.site.streetView?.label||profile.streetLabel}. The ${streetSide||'front'} hedge is ${fmt(streetHedge,1)} m high. ${accessText?`Proposed access stays clear: ${accessText}. `:''}Inspect a surrounding building below to calculate screening from this eye height. Windows and roofs can remain visible above the hedges.`;
  const layoutData=applyPlanExterior(baseData,settings);
  renderGardenLayoutWarning($('garden-layout-warning'),spaLayoutWarnings(settings,layoutData),gardenFurniture(layoutData,settings).pathNetwork);
  $('terrace-proposal').textContent=compact
    ?`${fmt(settings.terraceWidth??baseData.site.terrace.width,1)} m wide terrace with a ${fmt(tub.width,2)} × ${fmt(tub.length,2)} m spa for seven seated people at its outer-right edge. ${tub.infinity?'Custom overflow concept with a separate installed planning allowance.':'Sealed factory-style spa, recessed flush with the deck.'}`
    :spa
    ?`Proposed ${fmt(settings.terraceWidth??baseData.site.terrace.width,1)} m wide terrace, with a 2.2 × 2.2 m jacuzzi built into the outer-right edge and an overflow-style garden-facing lip.`
    :`Proposed ${fmt(settings.terraceWidth??baseData.site.terrace.width,1)} m wide terrace, with a 2.2 × 2.2 m built-in jacuzzi on the right when looking out.`;
  if(tub.centered)$('terrace-proposal').textContent=`${fmt(settings.terraceWidth??baseData.site.terrace.width,2)} m terrace with a ${fmt(tub.width,2)} × ${fmt(tub.length,2)} m centered spa. Clear paths on both sides connect the house, seating and garden.${settings.terraceLivingLayout?' Sunbeds occupy the far left; dining and chairs the far right, looking out from the house.':''}`;
  $('summer-layout-controls').hidden=profile.id!==DEFAULT_SITE_ID;
  $('hst-controls').hidden=profile.id!==DEFAULT_SITE_ID||settings.designStyle==='current';
  $('balcony-controls').hidden=$('hst-controls').hidden;
  $('home-plunge-control').hidden=!program.coldPlunge?.sunken||settings.coldPlungeUse==='shower';
  $('coldPlungeUse').value=settings.coldPlungeUse;
  $('smartLightScene').value=settings.smartLightScene;
  $('home-pool-cover-control').hidden=!settings.poolCoverEnabled||!program.pool;
  $('home-garage-door-control').hidden=!settings.sectionalGarageDoor||!settings.basementGarageEnabled;
  $('home-social').hidden=!settings.ownerLivingUpgrade||settings.designStyle==='current';
  $('home-spa-use').hidden=!program.coldPlunge||profile.id!==DEFAULT_SITE_ID;
  document.querySelector('.seasonal-options').hidden=profile.id!==DEFAULT_SITE_ID;
  document.querySelector('.smart-light-controls').hidden=profile.id!==DEFAULT_SITE_ID;
  $('jacuzziCoverClosed').closest('label').hidden=!settings.summerPoolLayout;
  $('home-covers').hidden=!settings.summerPoolLayout&&!program.coldPlunge?.sunken;
  syncDoorControls();
  $('jacuzziMood').value=settings.jacuzziMood;
  $('walkNavigation').value=settings.walkNavigation;
  $('summerPoolLayout').checked=settings.summerPoolLayout;
  $('jacuzziCentered').checked=settings.jacuzziCentered;
  $('jacuzzi-design-options').hidden=!compact;
  $('jacuzzi-capacity-note').textContent='Seven seated places, using a 2.30 m supplier-size reference. Reserve 0.60 m technical access on every side through removable decking and garden-side access; the outline is shown in Plan. Seating is illustrative, not a manufacturer shell drawing.';
  document.querySelectorAll('[data-spa-preset]').forEach(button=>button.hidden=!spa);
  $('removeGarage').disabled=spa||!profile.hasGarage;
  const spaBudget=spa||profile.id==='nadmorska-17'||baseData.site.gardenBudgetScope==='pool-and-jacuzzi';
  $('spa-budget-assumptions').hidden=!spaBudget;
  $('spa-cost-card').hidden=!spaBudget;
  for(const key of ['costSpaSauna','costSpaColdPlunge','costSpaFirepit'])document.querySelector(`[data-field="${key}"]`).hidden=!spa;
  $('spa-sun-note').hidden=!spa;
  for(const [key,f] of Object.entries(FIELDS)){
    if($(key)){
      if(!f.group.startsWith('cost')||document.activeElement!==$(key))$(key).value=settings[key];
      if(f.max>f.min)$(key).style.setProperty('--progress',`${100*(settings[key]-f.min)/(f.max-f.min)}%`);
    }
    if($(`${key}-value`)&&document.activeElement!==$(`${key}-value`))$(`${key}-value`).value=fmt(settings[key],key==='garageSpaces'?0:f.step<.1?2:1);
  }
  for(const key of ['hedgeFullPerimeter','raiseNewHedges','canopyEnabled','removeGarage','showRays','showDimensions','includeHighFeatures','buyNewThujas','costUsePlanningAllowances','jacuzziOverflow'])$(key).checked=settings[key];
  const balcony=settings.terraceCoverType==='balcony'&&profile.id==='sternicza-11';
  $('canopy-controls').hidden=!settings.canopyEnabled;
  $('terrace-cover-settings').hidden=!settings.canopyEnabled||profile.id!=='sternicza-11';
  $('terraceCoverType').value=balcony?'balcony':'canopy';
  $('terrace-cover-summary').hidden=!settings.canopyEnabled;
  document.querySelector('[data-preset="balcony"]').hidden=!settings.canopyEnabled||!balcony;
  document.querySelector('[data-preset="pool"]').hidden=!poolBounds(settings,data||baseData);
  for(const key of ['canopyHeight','fasciaDepth'])document.querySelector(`[data-field="${key}"]`).hidden=balcony;
  for(const [key,suffix]of [['canopyDepth','projection'],['canopyWidth','width']]){
    const label=`${balcony?'Balcony':'Canopy'} ${suffix}`;
    document.querySelector(`label[for="${key}"]`).textContent=label;
    $(`${key}-value`).setAttribute('aria-label',`${label} in metres`);
  }
  const swimming=settings.preset==='pool';
  $('eyeHeight').disabled=swimming;$('eyeHeight-value').disabled=swimming;
  document.querySelector('[data-field="poolEyeAboveWater"]').hidden=!swimming;
  document.querySelectorAll('[data-preset]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.preset===settings.preset)));
  document.querySelectorAll('button[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===settings.mode)));
  $('link-hedges').checked=settings.linkedHedges;
  $('nightGardenLights').checked=settings.nightGardenLights;
  $('nightWindowLights').checked=settings.nightWindowLights;
  $('nightPendantLights').checked=settings.nightPendantLights;
  $('nightHedgeLights').checked=settings.nightHedgeLights;
  syncBuildingControls();
  treeControls?.sync();
  privacyControls?.sync();
  pavilionControls?.sync();
  garageControls?.sync();
  $('compare').disabled=!comparisonA;
  $('compare-mobile').disabled=!comparisonA;
  $('compare').textContent=showingA?'Return to B':'Compare A/B';
  $('compare-mobile').textContent=showingA?'Return to B':'Compare A/B';
  $('comparison-status').textContent=showingA?'Viewing saved A':'Live configuration';
  syncScenarioOptions();
  const layouts=getScreeningLayouts(profile.id,settings.gardenProgram,settings);
  const scenarioNames=[...(layouts.length?layouts.map(layout=>layout.id):['default']),...hedgeScenarios.map(scenario=>scenario.id)];
  const scenarioName=scenarioNames.find(name=>matchesScenario(name,settings))||'custom';
  $('scenario').value=scenarioName;
  const layout=getScreeningLayouts(profile.id,settings.gardenProgram,settings).find(item=>item.id===scenarioName);
  $('scenario-note').textContent=layout?layout.note:scenarioName==='custom'
    ?(profile.screeningLayouts.length?'Your current design is kept. Choose a planting layout to apply the new defaults, or change only the hedge settings.':'Your current design is kept. Hedge presets retain any trees you added.')
    :'Hedge settings retain your specimen trees, viewpoint, floor level, date and supplier quotes.';
}

function syncLookDirections(){
  for(const button of document.querySelectorAll('[data-look-yaw]')){
    const difference=Math.abs(((settings.lookYaw-Number(button.dataset.lookYaw)+540)%360)-180);
    button.setAttribute('aria-pressed',String(settings.mode==='eye'&&difference<8));
  }
}

function moveObserver({x,y}){
  settings=sanitizeState({...settings,observerX:x,observerY:y,preset:'custom',eyeHeight:1.65});
  showingA=false;syncControls();update();
}

function syncViewBadge(){
  if(settings.mode==='walk'&&scene?.getWalkState?.()){updateWalkStatus(scene.getWalkState());return;}
  if(observer)$('view-badge-text').textContent=garageViewActive&&settings.mode==='orbit'?'Basement garage · ramp overview':observer.label;
}

function focusGarageCamera(){
  garageViewActive=scene?.setGarageView?.()===true;
  syncViewBadge();
}

function showMode(reset=false){
  if(reset||settings.mode!=='orbit')coastalPanel?.leave();
  if(!data)return;
  const mode=settings.mode;
  if(garageViewActive&&(reset||mode!=='orbit'||!settings.basementGarageEnabled)){garageViewActive=false;lastSceneMode=null;}
  const diagram=['plan','section','sun'].includes(mode);
  scene?.setPresentationVisible?.(!diagram&&!settings.interiorEnabled);
  syncInteriorWorkspace();
  $('viewport').dataset.mode=mode;
  syncLookDirections();
  $('scene-host').hidden=diagram;
  $('plan-host').hidden=mode!=='plan';
  $('section-host').hidden=mode!=='section';
  $('sun-host').hidden=mode!=='sun';
  $('view-badge').hidden=diagram;
  $('reset-camera').hidden=diagram;
  const instructions={orbit:'Drag to orbit · scroll or pinch to zoom',eye:'Drag to look around · scroll or pinch to change field of view',plan:'Tap inside the plot to move your viewpoint',section:'One sampled line of sight · exact distances, exaggerated height if labeled',sun:'Gold = direct sun · green = modeled shade · 1 m sample grid'};
  instructions.walk=settings.walkNavigation==='free'
    ?'WASD / arrows · drag to look · E/Q up/down · R follow ground'
    :'WASD / arrows · drag to look · Shift to move faster';
  $('view-instructions').textContent=instructions[mode];
  $('walk-location-controls').hidden=mode!=='walk';
  document.querySelector('[data-mode="walk"]').hidden=profile.id!==DEFAULT_SITE_ID;
  if(mode==='plan')renderPlan($('plan-host'),data,settings,observer,analysis,moveObserver,treeControls?.planOptions());
  else if(mode==='section')renderSection($('section-host'),data,settings,observer,analysis);
  else if(mode==='sun'){if(sun&&shade)renderSunMap($('sun-host'),data,settings,sun,shade);}
  else if(scene){if(reset||lastSceneMode!==mode){garageViewActive=false;scene.setView(mode,observer,settings);lastSceneMode=mode;}scene.resize();}
  syncViewBadge();
}

function updateSun(refreshMap=true){
  if(!data)return;
  sun=sunForSettings(settings,data);
  shade=analyzeSunlight(settings,data,sun);
  scene?.updateSun(sun,settings);
  renderSunReadouts(sun,shade,settings,baseData.site.city);
  renderNightReadouts(sun,settings);
  if(refreshMap&&settings.mode==='sun')renderSunMap($('sun-host'),data,settings,sun,shade);
  $('viewport').dataset.sunElevation=String(sun.elevation);
  $('viewport').dataset.sunAzimuth=String(sun.azimuth);
  $('viewport').dataset.sunStatus=shade.status;
  persist();
}
function stopSunPlayback(){
  clearInterval(sunPlayback);sunPlayback=null;
  $('sun-play').textContent='▶ Play';$('sun-play').setAttribute('aria-pressed','false');$('sun-play').setAttribute('aria-label','Play through the day');
}
function changeSun(values){
  stopSunPlayback();const dateChanged=values.sunDate&&values.sunDate!==settings.sunDate;
  settings=sanitizeState({...settings,...values});
  showingA=false;comparisonB=null;syncControls();
  // A new date can change deciduous foliage in the privacy and 3D models too.
  if(dateChanged&&(settings.screeningTrees.length||baseData.existingVegetation||settings.seasonalEffects))update();else updateSun();
}

function update(){
  if(!data)return;
  clearTimeout(updateTimer);updateTimer=null;
  const started=performance.now();
  data=applyPlanExterior(applyBuildingOverrides(baseData,settings),settings);
  syncBuildingControls();
  observer=observerForPreset(settings.preset,settings,data);
  analysis=analyzeVisibility(observer,settings,data);
  syncNeighborhoodControls();
  const nextSeaSettingsSignature=JSON.stringify([settings.floorHeight,settings.firstFloorRise]);
  if(seaView&&nextSeaSettingsSignature!==seaSettingsSignature){seaView.update({data:baseData,settings});seaSettingsSignature=nextSeaSettingsSignature;}
  treeControls?.sync();
  scene?.setPresentation?.({quality:settings.renderQuality,motion:settings.sceneMotion});
  scene?.update(settings,observer,analysis,data);
  designChecks=evaluateDesignChecks(settings,data);
  renderDesignReview(designChecks);
  costEstimate=estimateCosts(settings,data);
  renderBudget(costEstimate,settings,data);
  privacyControls?.render();
  pavilionControls?.render();
  garageControls?.render();
  const cover=terraceCover(settings,data);
  const registeredHouse=Boolean(data.site.house?.architecturalModel);
  const balconyAccess=cover.type!=='balcony'||(cover.accessFits??Boolean(houseAppearanceLayout(data,settings).balconyDoor));
  if(cover.enabled&&!balconyAccess&&!registeredHouse&&!settings.planExteriorApplied)cover.warnings.push('The selected first-floor height leaves no modelled balcony door below the roof. Adjust the floor assumption or design a different roof/access opening before treating this balcony as usable.');
  const balconyAccessText=registeredHouse&&settings.designStyle==='current'&&!cover.accesses.length
    ?'Current retains the original first-floor windows; choose a renovation style to add balcony access'
    :balconyAccess?(cover.accesses.length===3?'three new rear room doors connect to the deck':'a new rear access door is proposed'):'rear access does not fit the selected deck or roof';
  $('terrace-cover-summary').textContent=cover.type==='balcony'
    ?`${fmt(cover.width,1)} × ${fmt(cover.depth,1)} m · ${fmt(cover.deckArea,1)} m² ${cover.supports.length===2?'first-floor balcony with two slim outer columns':'first-floor cantilever balcony concept'}. Finished deck +${fmt(settings.firstFloorRise,2)} m above the terrace, with ${fmt(cover.clearBelow,2)} m clear below the slab. 1.10 m clear-glass guard; ${balconyAccessText}. Column sections, the edge beam, foundations, waterproofing and drainage require structural design and a separate quote.`
    :`${fmt(cover.width,1)} × ${fmt(cover.depth,1)} m ${cover.supports.length===2?'canopy with two slim outer columns':'cantilever canopy concept'}; roof underside +${fmt(settings.canopyHeight,2)} m above the terrace. The fascia extends ${fmt(settings.fasciaDepth,2)} m below it. Supports, connections and foundations require project design.`;
  const terraceLiving=terraceLivingSummary(settings,data);
  if(settings.terraceLivingLayout&&settings.designStyle!=='current')cover.warnings.push(...(terraceLiving.warnings||[]));
  $('viewport').dataset.terraceLiving=JSON.stringify(terraceLiving);
  const terraceAudio=terraceAudioLayout(cover,jacuzziBounds(settings,data),settings.terraceAudioEnabled&&settings.designStyle!=='current');
  cover.warnings.push(...(terraceAudio.warnings||[]));
  $('viewport').dataset.terraceAudio=JSON.stringify(terraceAudio);
  $('terrace-cover-warning').hidden=!cover.enabled||!cover.warnings.length;
  $('terrace-cover-warning').textContent=cover.warnings.join(' ');
  $('viewport').dataset.terraceCover=cover.enabled?cover.type:'none';
  updateSun(false);
  showMode();
  syncViewBadge();
  const upper=upperFloorPreset(settings.preset,baseData),support=upper?(upper.level==='first'?'first-floor level':profile.id==='nadmorska-17'?'tower concept level':'strych floor'):({floor:'floor',sauna:'sauna floor',firepit:'sunken lounge floor','pool-water':'pool water',balcony:'balcony deck'})[observer.surface]||'local ground';
  $('observer-readout').textContent=`Eye ${fmt(observer.z-data.site.floorReference.z,2)} m above original garden reference · ${fmt(observer.eyeHeight,2)} m above ${support}`;
  $('upper-view-note').hidden=!upper;
  $('upper-view-note').textContent=upper?`${profile.id===DEFAULT_SITE_ID?'Drawing-based, editable':'Assumed'} ${upper.level==='first'?'first':profile.id==='nadmorska-17'?'tower concept':'strych'} floor: +${fmt(observer.floorRise,2)} m above the living floor. This is a view just outside the ${upper.facing==='garden'?'garden':'street'} façade${observer.windowId?' at the rendered window position':''}, before any window-frame or roof-opening restrictions. ${profile.id===DEFAULT_SITE_ID?'The archived section records first floor +3.05 m and attic +5.75 m; compare with the present house.':'Calibrate the heights below.'}`:'';
  const pct=analysis.blockedPercent;
  $('blocked-percent').textContent=fmt(pct,1);
  $('coverage-bar').style.width=`${pct}%`;
  const complete=analysis.total>0&&analysis.visible===0;
  $('blocked-pill').textContent=!analysis.total?'No target samples':complete?'All sampled points':'Some views remain';
  $('blocked-pill').classList.toggle('complete',complete);
  $('sample-count').textContent=`${analysis.blocked.toLocaleString()} of ${analysis.total.toLocaleString()} sampled points blocked from this viewpoint.`;
  $('required-height').textContent=fmt(analysis.worstRequiredHedge.rear,1);
  $('required-caption').textContent=`${settings.raiseNewHedges?'Above new planting ground':'Above original ground'}. Hedge-only comparison: excludes canopy and added trees; mapped buildings still screen some rays.`;
  $('hedge-basis').textContent=settings.raiseNewHedges?'Hedges in the rear garden start above garden fill and extra hedge beds. Front and front-side thujas stay on their original ground. Planted spans are ideal opaque screens; access openings stay clear.':'Heights refer to original ground. Existing foliage stays fixed; added rear-garden soil reduces its exposed height. Planted spans are ideal opaque screens; front access openings stay clear.';
  const {drop}=terraceGroundReference(settings,data);
  $('terrace-drop').textContent=fmt(Math.abs(drop),2);
  $('drop-caption').textContent=drop>=0?'To ground on terrace centreline, 0.6 m beyond the edge.':'Garden is above terrace on its centreline, 0.6 m beyond the edge.';
  const rows=$('building-rows');rows.replaceChildren();
  for(const block of analysis.byBlock){
    const row=document.createElement('div');row.className='building-row';
    const dot=document.createElement('i');dot.className=`dot ${block.visible===0?'blocked':''}`;
    const label=document.createElement('span');label.textContent=block.label;
    const count=document.createElement('span');count.textContent=`${block.visible} / ${block.total}`;
    row.append(dot,label,count);rows.append(row);
  }
  if(!settings.raiseNewHedges)$('fill-insight').textContent='Existing hedge tops stay at their original elevation. Raising the garden lifts a standing observer, but does not lift the foliage.';
  else if(settings.gardenRaise>0)$('fill-insight').textContent=`The rear garden rises ${fmt(settings.gardenRaise,2)} m; hedge tops within the rear garden rise ${fmt(settings.gardenRaise+settings.bedRaise,2)} m including extra beds. The house, terrace and front-zone hedges stay fixed. A rear-garden observer rises with the ground.`;
  else if(settings.bedRaise>0)$('fill-insight').textContent=`Only planting beds within the rear garden rise ${fmt(settings.bedRaise,2)} m. Those hedges reach ${fmt(settings.bedRaise,2)} m higher while your viewpoint and front planting stay fixed.`;
  else $('fill-insight').textContent='Try +0.50 m of garden fill, then compare it with +0.50 m under just the hedges. The floor of the house stays fixed.';
  $('viewport').dataset.calculationMs=String(Math.round(performance.now()-started));
  $('viewport').dataset.visible=String(analysis.visible);
  $('viewport').dataset.samples=String(analysis.total);
  persist();
}
function scheduleUpdate(){clearTimeout(updateTimer);updateTimer=setTimeout(()=>{updateTimer=null;update();},65);}

async function syncInteriorWorkspace(){
  const enabled=profile.id===DEFAULT_SITE_ID&&settings.interiorEnabled;
  modelFullscreen.setTarget($(enabled?'interior-host':'viewer'));
  $('interior-host').hidden=!enabled;
  $('workspace').inert=enabled;
  document.querySelector('.context-bar').inert=enabled;
  document.querySelector('.skip-link').setAttribute('href',enabled?'#interior-host':'#workspace');
  $('interior-open').setAttribute('aria-expanded',String(enabled));
  if(!enabled){interiorWorkspace?.setVisible(false);return;}
  if(!interiorWorkspace){
    if(!interiorWorkspacePromise)interiorWorkspacePromise=import('./interior-workspace.js?v=1.47.0').then(({createInteriorWorkspace})=>{
      interiorWorkspace=createInteriorWorkspace($('interior-host'),{settings,onChange:changeInterior,onWalk:beginWalk,onClose:()=>changeInterior({interiorEnabled:false}),onStatus:toast,getData:()=>data,getExteriorContext:(floor,view)=>scene?.createInteriorContext?.(floor,view),getContextKey:()=>scene?.getInteriorContextKey?.()||''});
      modelFullscreen.register($('interior-host'),{button:$('interior-host').querySelector('[data-iw="fullscreen"]')});
      return interiorWorkspace;
    }).catch(error=>{console.error('Interior workspace unavailable',error);interiorWorkspacePromise=null;changeInterior({interiorEnabled:false});toast('Interiors could not load. Please refresh and try again.');});
    await interiorWorkspacePromise;
  }
  if(interiorWorkspace){interiorWorkspace.update(settings);interiorWorkspace.setVisible(settings.interiorEnabled);}
}
function beginWalk({floor='garden',roomId}={}){
  if(!scene?.available)return;
  stopSunPlayback();
  settings=sanitizeState({...settings,mode:'walk',interiorEnabled:false,
    interiorView:settings.interiorView==='room'?'dollhouse':settings.interiorView,
    interiorFloor:floor==='garden'?settings.interiorFloor:floor});
  syncControls();showMode();
  if(scene.startWalk({floor,roomId})){
    lastSceneMode='walk';
    $('viewer').scrollIntoView({behavior:'auto',block:'start'});persist();
  }else toast('No clear walking position is available in that room. Choose another starting point.');
}
function updateWalkStatus(pose){
  const levels={garden:'Garden',ground:'Living floor',first:'First floor',basement:'Basement',attic:'Attic'};
  const label=(pose.roomName||levels[pose.floor]||'Exploring')+(pose.swimming?' · water':pose.stair?' · stairs':'');
  $('walk-status').textContent=label+(pose.floating?' · free height':pose.navigation==='physical'?' · walls & steps':' · free exploration');
  if(settings.mode==='walk')$('view-badge-text').textContent=label;
  if(levels[pose.floor])$('walk-location').value=pose.floor;
}
function changeInterior(patch){
  stopSunPlayback();
  const before=settings;
  settings=sanitizeState(changePresentationSettings(settings,patch));showingA=false;comparisonB=null;
  const exteriorChanged=Object.keys(settings).some(key=>!key.startsWith('interior')&&before[key]!==settings[key]);
  if(exteriorChanged){syncControls();update();}
  else {showMode();persist();}
  if(before.interiorEnabled&&!settings.interiorEnabled)$('interior-open').focus({preventScroll:true});
}

function changePresentation(patch){
  if(updateTimer)update();
  const previousQuote=settings.costStyleUpgradeQuote;
  settings=sanitizeState(changePresentationSettings(settings,patch));showingA=false;comparisonB=null;
  if(previousQuote>0&&settings.costStyleUpgradeQuote===0)toast('The renovation scope changed. Its previous upgrade quote was cleared; Undo restores it.');
  syncControls();
  scene?.setPresentation?.({quality:settings.renderQuality,motion:settings.sceneMotion});
  update();
}
function restoreDesign(direction){
  stopSunPlayback();clearTimeout(updateTimer);updateTimer=null;
  designHistory.record(showingA&&comparisonB?comparisonB:settings);
  const restored=designHistory[direction](settings);
  if(!restored)return;
  settings=sanitizeState(restored);showingA=false;comparisonB=null;
  treeControls?.cancelPlacement();syncControls();update();
  studioControls.history(designHistory);
  toast(direction==='undo'?'Design change undone':'Design change restored');
}
function chooseLightMoment(moment){
  if(!sun)return;
  const minutes={morning:sun.sunriseMinutes+45,noon:sun.noonMinutes,golden:sun.sunsetMinutes-45,blue:sun.sunsetMinutes+20,evening:sun.sunsetMinutes+70}[moment];
  if(!Number.isFinite(minutes))return;
  changeSun({sunEnabled:true,sunMinutes:Math.round(Math.max(0,Math.min(1439,minutes)))});
  const explanation={morning:'45 minutes after sunrise',noon:'Local solar noon',golden:'45 minutes before sunset',blue:'20 minutes after sunset',evening:'Garden evening · 70 minutes after sunset'};
  toast(explanation[moment]);
}
function inspectDesign(kind){
  if(!scene||!data)return;
  settings=sanitizeState({...settings,mode:'orbit',interiorEnabled:false});
  syncControls();showMode(true);scene.setDesignInspection(kind);persist();
  $('viewer').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
}

renderSiteDetails();
$('interior-open').hidden=profile.id!==DEFAULT_SITE_ID;
$('interior-entry').hidden=profile.id!==DEFAULT_SITE_ID;
for(const id of ['interior-open','interior-enter'])$(id).addEventListener('click',()=>changeInterior({interiorEnabled:true}));
buildUpperFloorViewpoints();
buildFields();
studioControls=createStudioControls({getSettings:()=>settings,onChange:changePresentation,onMoment:chooseLightMoment,
  onInspect:inspectDesign,
  onUndo:()=>restoreDesign('undo'),onRedo:()=>restoreDesign('redo')});
studioControls.history(designHistory);
document.addEventListener('keydown',event=>{
  if(!(event.ctrlKey||event.metaKey)||event.altKey||event.target.closest?.('input,select,textarea,[contenteditable="true"]')||document.querySelector('dialog[open]'))return;
  const key=event.key.toLowerCase();
  if(key==='z'||key==='y'){event.preventDefault();restoreDesign(key==='y'||event.shiftKey?'redo':'undo');}
});
for(const link of document.querySelectorAll('.workspace-jumps a'))link.addEventListener('click',event=>{
  event.preventDefault();const target=$(link.getAttribute('href').slice(1));
  if(target.matches('details'))target.open=true;
  target.tabIndex=-1;target.focus({preventScroll:true});
  target.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});
});
treeControls=createTreeControls({
  getSettings:()=>settings,getData:()=>data||baseData,
  getObserver:()=>observerForPreset(settings.preset,settings,data||baseData),getAnalysis:()=>analysis,
  bounds:profile.bounds,notify:toast,
  onChange:patch=>{stopSunPlayback();settings=sanitizeState({...settings,...patch});showingA=false;comparisonB=null;syncControls();update();},
  onViewChange:()=>showMode(),
});
privacyControls=createPrivacyControls({
  getSettings:()=>settings,getData:()=>data||baseData,
  getObserver:()=>observerForPreset(settings.preset,settings,data||baseData),getAnalysis:()=>analysis,
  notify:toast,
  onChange:patch=>{stopSunPlayback();settings=sanitizeState({...settings,...patch});showingA=false;comparisonB=null;syncControls();update();},
  onView:preset=>{
    const initial=observerForPreset(preset,{...settings,eyeHeight:undefined},data||baseData);
    settings=sanitizeState({...settings,preset,eyeHeight:initial.eyeHeight,lookYaw:initial.defaultLookYaw??0,lookPitch:initial.defaultLookPitch??0,mode:'eye'});
    showingA=false;comparisonB=null;syncControls();update();
  },
});

pavilionControls=createPavilionControls({
  getSettings:()=>settings,getData:()=>data||baseData,
  getObserver:()=>observerForPreset(settings.preset,settings,data||baseData),getAnalysis:()=>analysis,
  notify:toast,
  onChange:patch=>{
    stopSunPlayback();settings=sanitizeState({...settings,...patch});showingA=false;comparisonB=null;
    // The garden alternative should be visible when enabled from the default
    // front-garage overview. Preserve any other camera chosen by the user.
    if(patch.pavilionEnabled&&garageViewActive&&settings.mode==='orbit'){garageViewActive=false;lastSceneMode=null;}
    syncControls();update();
  },
  onView:preset=>{
    const initial=observerForPreset(preset,{...settings,eyeHeight:undefined},data||baseData);
    settings=sanitizeState({...settings,preset,eyeHeight:initial.eyeHeight,lookYaw:initial.defaultLookYaw??0,lookPitch:initial.defaultLookPitch??0,mode:'eye'});
    showingA=false;comparisonB=null;syncControls();update();
  },
});

function showGarageView(){
  settings.mode=scene?.available===false?'plan':'orbit';
  syncControls();showMode();
  if(settings.mode==='orbit')focusGarageCamera();
  else toast('The garage ramp is shown in Plan; 3D is unavailable in this browser.');
  persist();
}
garageControls=createGarageControls({
  getSettings:()=>settings,getData:()=>baseData,notify:toast,onView:showGarageView,
  onChange:(patch,{focus=false}={})=>{
    stopSunPlayback();clearTimeout(updateTimer);
    settings=sanitizeState({...settings,...patch});showingA=false;comparisonB=null;
    syncControls();update();if(focus&&settings.basementGarageEnabled)showGarageView();
  },
  onPreview:patch=>{
    settings=sanitizeState({...settings,...patch});showingA=false;comparisonB=null;
    syncControls();garageControls?.render();scene?.updateGaragePreview?.(settings);
    if(settings.interiorEnabled)syncInteriorWorkspace();
    if(settings.mode==='plan')showMode();
    persist();
  },
});
ready=true;
if(window.matchMedia('(max-width:760px)').matches)$('building-details').open=false;
syncControls();
$('sun-date').addEventListener('change',e=>{if(e.target.validity.valid&&e.target.value)changeSun({sunDate:sanitizeSolarDate(e.target.value,settings.sunDate)});else e.target.value=settings.sunDate;});
$('sun-time').addEventListener('change',e=>{if(!/^\d\d:\d\d$/.test(e.target.value))return;const [h,m]=e.target.value.split(':').map(Number);changeSun({sunMinutes:h*60+m});});
$('sun-minutes').addEventListener('input',e=>changeSun({sunMinutes:Number(e.target.value)}));
$('sun-enabled').addEventListener('change',e=>changeSun({sunEnabled:e.target.checked}));
$('sun-path-visible').addEventListener('change',e=>changeSun({sunPathVisible:e.target.checked}));
document.querySelectorAll('[data-sun-season]').forEach(button=>button.addEventListener('click',()=>changeSun({sunDate:`${settings.sunDate.slice(0,4)}-${button.dataset.sunSeason}`})));
$('jump-solar-noon').addEventListener('click',()=>{if(sun)changeSun({sunMinutes:Math.round(sun.noonMinutes)});});
$('preview-night').addEventListener('click',()=>{
  if(!['orbit','eye'].includes(settings.mode))settings.mode='eye';
  changeSun({sunEnabled:true,sunMinutes:23*60+30});showMode();
  toast(`Night preview · 23:30 ${baseData.site.city||'Gdańsk'} time on the selected date`);
});
$('preview-day').addEventListener('click',()=>{changeSun({sunEnabled:true,sunMinutes:sun?Math.round(sun.noonMinutes):12*60});});
for(const key of ['nightGardenLights','nightWindowLights','nightPendantLights','nightHedgeLights'])$(key).addEventListener('change',e=>changeSun({[key]:e.target.checked}));
$('sun-play').addEventListener('click',()=>{
  if(sunPlayback){stopSunPlayback();return;}
  if(!data)return;
  settings.sunEnabled=true;if(settings.sunMinutes>=1439)settings.sunMinutes=0;
  showingA=false;comparisonB=null;syncControls();updateSun();
  $('sun-play').textContent='Ⅱ Pause';$('sun-play').setAttribute('aria-pressed','true');$('sun-play').setAttribute('aria-label','Pause time animation');
  sunPlayback=setInterval(()=>{settings.sunMinutes=Math.min(1439,settings.sunMinutes+15);updateSun();if(settings.sunMinutes>=1439)stopSunPlayback();},400);
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopSunPlayback();});
$('save-a-mobile').addEventListener('click',()=>$('save-a').click());
$('compare-mobile').addEventListener('click',()=>$('compare').click());
document.querySelectorAll('[data-preset]').forEach(b=>b.addEventListener('click',()=>{
  if(garageViewActive){garageViewActive=false;lastSceneMode=null;}
  settings.preset=b.dataset.preset;
  const initial=observerForPreset(settings.preset,{...settings,eyeHeight:undefined},data||baseData);
  if(settings.preset!=='pool')settings.eyeHeight=initial.eyeHeight;
  settings.lookYaw=initial.defaultLookYaw??0;settings.lookPitch=initial.defaultLookPitch??0;showingA=false;
  if(['sauna','firepit','front','pool','balcony'].includes(settings.preset)||upperFloorPreset(settings.preset,baseData))settings.mode='eye';
  if(settings.preset==='front'){$('plan-host').dataset.mapScope='garden';$('sun-host').dataset.sunScope='garden';}
  if(settings.preset==='custom')settings.mode='plan';
  syncControls();update();
}));
document.querySelectorAll('[data-look-yaw]').forEach(button=>button.addEventListener('click',()=>{
  settings.lookYaw=Number(button.dataset.lookYaw);settings.lookPitch=0;settings.mode='eye';
  scene?.update(settings,observer,analysis,data);syncControls();showMode();persist();
}));
document.querySelectorAll('button[data-mode]').forEach(b=>b.addEventListener('click',()=>{settings.mode=b.dataset.mode;syncControls();showMode(true);persist();}));
for(const key of ['hedgeFullPerimeter','raiseNewHedges','canopyEnabled','removeGarage','showRays','showDimensions','includeHighFeatures','buyNewThujas','costUsePlanningAllowances','jacuzziOverflow','summerPoolLayout','jacuzziCentered','terraceAudioEnabled','perimeterFenceEnabled','pedestrianGateOpen','garageGateOpen'])$(key).addEventListener('change',e=>{settings=sanitizeState({...settings,[key]:e.target.checked});showingA=false;$('scenario').value='custom';syncControls();update();});
for(const key of ['existingVegetation','existingCanopyAnalysis'])$(key).addEventListener('change',e=>{settings=sanitizeState({...settings,[key]:e.target.checked});showingA=false;syncControls();update();});
$('existingLeafMode').addEventListener('change',e=>{settings=sanitizeState({...settings,existingLeafMode:e.target.value});showingA=false;syncControls();update();});
$('walk-start').addEventListener('click',()=>beginWalk({floor:$('walk-location').value}));
$('walkNavigation').addEventListener('change',e=>{
  settings=sanitizeState({...settings,walkNavigation:e.target.value});
  showingA=false;comparisonB=null;syncControls();
  scene?.setWalkNavigation?.(settings.walkNavigation);showMode();persist();
});
function syncDoorControls(){
  for(const [key,output]of [['hstOpen','hst-opening-value'],['balconyOpen','balcony-opening-value']]){
    $(key).value=settings[key];$(output).textContent=`${Math.round(settings[key]*100)}%`;
    $(key).setAttribute('aria-valuetext',`${Math.round(settings[key]*100)} percent of the available two-thirds opening`);
    document.querySelectorAll(`[data-door-control="${key}"]`).forEach(button=>button.setAttribute('aria-pressed',String(settings[key]===Number(button.dataset.doorValue))));
  }
}
function changeDoorPosition(key,value){
  settings=sanitizeState({...settings,[key]:Number(value)});showingA=false;comparisonB=null;
  syncDoorControls();scene?.updateHstPreview?.(settings);interiorWorkspace?.update(settings);persist();
}
for(const key of ['hstOpen','balconyOpen'])$(key).addEventListener('input',e=>changeDoorPosition(key,e.target.value));
document.querySelectorAll('[data-door-control]').forEach(button=>button.addEventListener('click',()=>changeDoorPosition(button.dataset.doorControl,button.dataset.doorValue)));
document.querySelectorAll('[data-home-setting]').forEach(input=>input.addEventListener('change',()=>{
  settings=sanitizeState({...settings,[input.dataset.homeSetting]:input.checked});showingA=false;comparisonB=null;syncControls();update();
}));
for(const key of ['jacuzziCoverClosed','coldPlungeCoverClosed','officeCoworking','officeGuestBedOpen','gymBenchParked','showEquipmentLabels','diningTableExtended','poolCoverClosed','garageDoorOpen','seasonalEffects','winterSnow','smartLightsEnabled'])$(key).addEventListener('change',e=>{
  settings=sanitizeState({...settings,[key]:e.target.checked});showingA=false;comparisonB=null;syncControls();update();
});
$('livingCinemaLayout').addEventListener('change',e=>{
  settings=sanitizeState({...settings,livingCinemaLayout:e.target.value});showingA=false;comparisonB=null;syncControls();update();
});
for(const key of ['coldPlungeUse','smartLightScene'])$(key).addEventListener('change',e=>{settings=sanitizeState({...settings,[key]:e.target.value});showingA=false;comparisonB=null;syncControls();update();});
$('home-controls').addEventListener('toggle',()=>scene?.resize());
$('poolSunbedSides').addEventListener('change',e=>{settings=sanitizeState({...settings,poolSunbedSides:Number(e.target.value)});showingA=false;syncControls();update();});
$('jacuzziMood').addEventListener('change',e=>{settings=sanitizeState({...settings,jacuzziMood:e.target.value});showingA=false;syncControls();update();});
$('terraceCoverType').addEventListener('change',e=>{settings=sanitizeState({...settings,terraceCoverType:e.target.value});showingA=false;$('scenario').value='custom';syncControls();update();});
$('link-hedges').addEventListener('change',e=>{settings.linkedHedges=e.target.checked;showingA=false;syncControls();persist();toast(settings.linkedHedges?'Linked: the next hedge edit will move all hedge heights.':'Hedge sliders now move independently.');});
$('building-select').addEventListener('change',syncBuildingControls);
$('reset-building').addEventListener('click',()=>{const b=BUILDING_TARGETS.find(x=>x.index===Number($('building-select').value));if(b){settings[b.heightKey]=0;settings[b.distanceKey]=0;showingA=false;syncControls();update();}});
$('reset-buildings').addEventListener('click',()=>{for(const key of Object.keys(BUILDING_FIELDS))settings[key]=0;showingA=false;syncControls();update();});
$('reset-costs').addEventListener('click',()=>{Object.assign(settings,COST_DEFAULTS,{costUsePlanningAllowances:DEFAULTS.costUsePlanningAllowances});showingA=false;syncControls();update();toast('Cost assumptions restored; garden design unchanged.');});
$('edit-budget').addEventListener('click',e=>{e.preventDefault();$('budget-assumptions').open=true;$('budget-assumptions').scrollIntoView({behavior:'smooth',block:'start'});});
$('scenario').addEventListener('change',e=>{if(e.target.value!=='custom'){settings=scenarioState(e.target.value,settings);showingA=false;syncControls();update();}});
function applyReferencePlanting(useExcelsa){
  if(profile.id!=='sternicza-11')return;
  stopSunPlayback();
  settings=sanitizeState({... (useExcelsa?applyExcelsaTrees(settings):applyPicturedTrees(settings)),mode:'plan',showDimensions:true});
  openedDesign=useExcelsa?'Excelsa planting applied':'Original pine reference applied';showingA=false;comparisonB=null;
  $('plan-host').dataset.mapScope='garden';
  treeControls?.cancelPlacement();syncControls();update();
  // Replace a stale shared hash as well as local storage, so reloading this
  // corrected view cannot silently restore the earlier tree coordinates.
  const url=new URL(location.href);url.hash=encodeState(settings);history.replaceState(null,'',url);
  toast(useExcelsa?'Three 9 m Excelsa applied at the pictured positions. Plant reference: 28,500 PLN; VAT to confirm.':'Original pictured planting restored: three 10 m pines.');
}
$('apply-excelsa-trees').addEventListener('click',()=>applyReferencePlanting(true));
$('apply-pictured-trees').addEventListener('click',()=>applyReferencePlanting(false));
$('garden-program').addEventListener('change',e=>{
  stopSunPlayback();
  const planting=getScreeningLayouts(profile.id,settings.gardenProgram,settings).find(item=>matchesScenario(item.id,settings));
  settings=sanitizeState({...settings,gardenProgram:e.target.value,pavilionEnabled:false,styleGardenLayout:false});
  if(planting){
    const layouts=getScreeningLayouts(profile.id,settings.gardenProgram,settings);
    settings=scenarioState(layouts.some(item=>item.id===planting.id)?planting.id:'default',settings);
  }
  showingA=false;comparisonB=null;treeControls?.cancelPlacement();syncControls();update();
  toast(settings.gardenProgram==='spa-pool-grove'?(planting?'Tree comparison, longer pool and full-perimeter hedges selected.':'Longer pool selected; your custom trees are retained. Use Apply 9 m Excelsa to restore the latest planting.'):settings.gardenProgram==='spa-corner'?'Previous rear-left corner grove selected.':settings.gardenProgram==='spa-aligned'?'PCK3-aligned pines and full-perimeter hedges selected.':settings.gardenProgram==='spa-grove'?'Close pine grove and front street hedge selected.':settings.gardenProgram==='spa-screened'?'Previous spaced pine screen selected.':settings.gardenProgram==='spa-compact'?'Previous compact spa and rear-left grove selected.':settings.gardenProgram==='spa-edge'?'Previous large-sauna layout restored.':settings.gardenProgram==='spa'?'Previous spa courtyard restored.':'Original garden layout restored.');
});
$('reset').addEventListener('click',()=>{stopSunPlayback();garageViewActive=false;settings=sanitizeState(DEFAULTS);openedDesign='Latest defaults';showingA=false;comparisonB=null;treeControls?.cancelPlacement();$('scenario').value='default';history.replaceState(null,'',location.pathname+location.search);syncControls();update();scene?.setView(settings.mode,observer,settings);toast('Default site and design settings restored');});
$('reset-camera').addEventListener('click',()=>{coastalPanel?.leave();garageViewActive=false;const initial=observerForPreset(settings.preset,settings,data);settings.lookYaw=initial.defaultLookYaw??0;settings.lookPitch=initial.defaultLookPitch??0;scene?.setView('orbit',observer,settings);scene?.setView(settings.mode,observer,settings);syncViewBadge();toast('View reset');});
$('save-a').addEventListener('click',()=>{stopSunPlayback();comparisonA=sanitizeState(settings);comparisonB=null;showingA=false;try{localStorage.setItem(`${storageKey}-A`,JSON.stringify(comparisonA));}catch{}syncControls();toast('Scenario A saved. Change a setting, then compare.');});
$('compare').addEventListener('click',()=>{stopSunPlayback();if(!comparisonA)return;if(!showingA){comparisonB=sanitizeState(settings);settings=sanitizeState({...comparisonA,mode:settings.mode,walkNavigation:settings.walkNavigation});showingA=true;}else{settings=sanitizeState({...comparisonB,mode:settings.mode,walkNavigation:settings.walkNavigation});showingA=false;}treeControls?.cancelPlacement();syncControls();update();toast(showingA?'Showing saved scenario A':'Back to scenario B');});
$('share').addEventListener('click',async()=>{
  stopSunPlayback();
  const url=new URL(location.href);url.searchParams.set('site',profile.id);url.hash=encodeState(settings);history.replaceState(null,'',url);
  try{await navigator.clipboard.writeText(url.href);toast('Link copied with your current settings');}
  catch{toast('Your settings are in the address bar. Copy the page URL to share.');}
});
$('export').addEventListener('click',()=>{
  stopSunPlayback();
  // A range input can still have a scheduled geometry/budget update. Export one
  // coherent snapshot of the latest settings and their derived calculations.
  clearTimeout(updateTimer);update();
  const content={schemaVersion:STATE_VERSION,project:`${profile.label} · Garden Lab`,siteId:profile.id,site:{address:profile.address,parcels:baseData.site.parcels,coordinates:baseData.coordinates,sources:baseData.sources,limitations:baseData.limitations},exportedAt:new Date().toISOString(),settings,existingNature:(profile.id===DEFAULT_SITE_ID||baseData.existingVegetation)?{...existingVegetationSummary(baseData,settings),sources:baseData.existingVegetation?.sources||[],limitations:baseData.existingVegetation?.limitations||[]}:null,seaView:seaView?.exportSummary?.()??null,designPresentation:{...getDesignStyle(settings),houseFinishPreview:settings.styleHouseFinish,houseRenovation:houseRenovationSummary(data,settings,getDesignStyle(settings)),architecturalOpenings:profile.id===DEFAULT_SITE_ID?{styleRecipe:getRenovationArchitecture(settings.designStyle),livingCinemaLayout:settings.livingCinemaLayout,source:'Actual shared floor plans',floors:Object.fromEntries(['ground','first'].map(floor=>[floor,getHouseFloorPlan({floor,settings,data}).walls.filter(w=>w.exterior).map(w=>({id:w.id,a:w.a,b:w.b,openings:w.openings}))]))}:getRenovationArchitecture(settings.designStyle),gardenArrangement:gardenProgram(settings,data).renovation||null,scope:profile.id===DEFAULT_SITE_ID?'Complete coordinated renovation within the retained house envelope: replacement and repositioned windows, furniture layouts, interior joinery, photographic surface materials, facade assemblies, and coordinated garden arrangements. Current restores the original drawing layout. Both viewers share the same house, openings, decks and actual garden context. Structural feasibility and installed costs still require project-specific verification.':'Exterior renovation concept within the mapped house envelope: illustrative facade openings, surface materials, terrace and garden features. Current restores the mapped exterior massing. Interior rooms and structural alterations are not documented for this property; floor levels and openings remain adjustable assumptions.'},designChecks,dimensions:gardenDimensions({...settings,showDimensions:true},data),interiors:profile.id===DEFAULT_SITE_ID?{sources:INTERIOR_SOURCES,dimensions:INTERIOR_DIMENSIONS,measurements:Object.fromEntries(['basement','ground','first','attic'].map(floor=>[floor,interiorDimensions(getHouseFloorPlan({floor,settings,data})).map(({id,kind,title,text,metrics,datum})=>({id,kind,title,text,metrics,datum}))])),changes:INTERIOR_CHANGES,registration:planRegistrationSummary(data),selected:getHouseFloorPlan({floor:settings.interiorFloor,settings,data}),floors:Object.fromEntries(['basement','ground','first','attic'].map(floor=>[floor,getHouseFloorPlan({floor,settings,data})])),style:settings.designStyle,note:'Drawing reconstruction and annotated renovation proposal. The photographs may predate the current house; geometry, structural removals and equipment loads require verification.'}:null,gardenLayout:(()=>{const p=gardenProgram(settings,data),f=gardenFurniture(data,settings);return {pool:p.pool,coldPlunge:p.coldPlunge,firepit:p.firepit,levels:spaLevels(settings,data),sunbeds:f.sunbeds||f.loungers,dining:f.diningVisible===false?null:f.dining||null,diningVisible:Boolean(f.dining)&&f.diningVisible!==false,furniture:f.resort?.items||f.sunbeds||[],restingPads:f.resort?.pads||[],pathNetwork:f.pathNetwork||null,terraceLiving:terraceLivingSummary(settings,data)};})(),boundaryFence:(()=>{const b=boundaryFenceLayout(settings,data);return {enabled:b.enabled,height:b.height,style:b.style,quantities:b.quantities,gates:b.gates,segments:b.segments,projectedCoverage:b.projectedCoverage||null};})(),cornerPavilion:pavilionControls?.exportSummary()??null,privacyStructures:(()=>{const layout=privacyStructures(settings,data);return {footprints:layout.footprints,warnings:layout.warnings,foliageAssumption:settings.privacyPergolaEnabled&&settings.privacyPergolaFoliage?'Ideal dense established planting on two pergola sides':'No opaque pergola foliage'};})(),basementGarage:garageControls?.exportSummary()??null,terraceCover:(()=>{const c=terraceCover(settings,data);return {type:c.type,enabled:c.enabled,bounds:c.bounds,area:c.deckArea,deckTopZ:c.deckTopZ,undersideZ:c.undersideZ,minimumCoveredHeight:c.minimumCoveredHeight,guardHeight:c.guardHeight,access:c.access,accesses:c.accesses||[],accessFits:c.type!=='balcony'||(c.accessFits??Boolean(houseAppearanceLayout(data,settings).balconyDoor)),supports:c.supports,supportSystem:c.supportSystem,warnings:c.warnings,assumptions:c.assumptions,audio:terraceAudioLayout(c,jacuzziBounds(settings,data),settings.terraceAudioEnabled&&settings.designStyle!=='current')};})(),costEstimate,solar:sun?{date:sun.date,requestedMinutes:sun.minutes,resolvedMinutes:sun.resolvedMinutes,utcISO:sun.utcISO,timeZone:sun.timeZone,latitude:sun.latitude,longitude:sun.longitude,timeNote:sun.timeNote,azimuth:sun.azimuth,elevation:sun.elevation,sunriseMinutes:sun.sunriseMinutes,sunsetMinutes:sun.sunsetMinutes}:null,sunlight:shade?{status:shade.status,cellSize:shade.cellSize,zones:shade.zones,method:shade.method,limitations:shade.limitations}:null,buildingAdjustments:baseData?buildingAssumptions(baseData,settings).filter(b=>b.active):[],summary:analysis?{observer,visible:analysis.visible,total:analysis.total,blockedPercent:analysis.blockedPercent,worstRequiredHedge:analysis.worstRequiredHedge}:null,note:'A sampled planning model, not a survey, sunlight-hours study or whole-property privacy guarantee.'};
  content.siteContext=siteContextSummary(baseData);
  content.gardenLayout.grading=gardenGradingSummary(settings,data,terrainAt);
  if(profile.id===DEFAULT_SITE_ID){
    const garage=garageLayout(settings,data,{terrainAt}),house=houseAppearanceLayout(data,settings,{garageLayout:garage});
    const gate=frontHedgeLayout({...settings,hedgeFront:Math.max(1,settings.hedgeFront)},data).openings.find(g=>g.id==='front-pedestrian-opening');
    content.gardenLayout.entrance=entranceAccessLayout(house,{groundAt:(x,y)=>gardenGroundAt(x,y,settings,data),gate,straight:settings.straightFrontPath===true});
    const door=sectionalGarageDoorLayout(garage,settings);
    if(door){const {garage:sourceGarage,...exportedDoor}=door;content.garageDoor=exportedDoor;}
  }
  content.seasonalEffects=seasonalState(settings);
  content.smartLighting={...smartLightingState(sun,settings),sources:SMART_LIGHT_SOURCES,deviceIntegration:false};
  const url=URL.createObjectURL(new Blob([JSON.stringify(content,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=`${profile.id}-scenario.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);toast('Scenario exported');
});
$('about-open').addEventListener('click',()=>$('about').showModal());
$('about-close').addEventListener('click',()=>$('about').close());
$('about').addEventListener('click',e=>{if(e.target===$('about')){const r=$('about').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('about').close();}});
window.addEventListener('hashchange',()=>{
  if(!hasSharedDesign(location.hash))return;
  const destination=resolveSiteId(location.search,location.hash);
  if(destination!==profile.id){const url=new URL(location.href);url.searchParams.set('site',destination);location.assign(url.href);return;}
  stopSunPlayback();settings=decodeState(location.hash);openedDesign='Opened linked design';if(!profile.hasGarage)settings.removeGarage=true;showingA=false;syncControls();update();
});
window.addEventListener('resize',()=>{scene?.resize();if(data&&['plan','section','sun'].includes(settings.mode))showMode();});

try{
  data=applyPlanExterior(applyBuildingOverrides(baseData,settings),settings);
  fetch(new URL('../data/cost-sources.json',import.meta.url)).then(r=>{if(!r.ok)throw new Error('Price sources unavailable');return r.json();}).then(renderPriceSources).catch(()=>{$('price-date').textContent='Price references are also documented in the repository.';});
  fetch(new URL('../data/tree-sources.json',import.meta.url)).then(r=>{if(!r.ok)throw new Error('Tree price sources unavailable');return r.json();}).then(renderTreePriceSources).catch(()=>{$('tree-price-date').textContent='Supplier references are available in each tree preset.';});
  fetch(new URL('../data/garden-budget-sources.json',import.meta.url)).then(r=>{if(!r.ok)throw new Error('Garden price sources unavailable');return r.json();}).then(renderGardenPriceSources).catch(()=>{$('garden-price-date').textContent='Garden supplier references and estimate assumptions are documented in the repository.';});
  try{
    const {createScene}=await import('./scene.js?v=1.47.0');
    scene=createScene($('scene-host'),data,{onPerformanceInfo:stats=>studioControls?.performanceInfo(stats),onWalkState:updateWalkStatus,onExitWalk:()=>{settings.mode='orbit';syncControls();showMode(true);persist();},onPick:moveObserver,onCameraChange:angles=>{if(angles){if(Number.isFinite(angles.lookYaw))settings.lookYaw=angles.lookYaw;if(Number.isFinite(angles.lookPitch))settings.lookPitch=angles.lookPitch;syncLookDirections();}}});
    if(scene.rendererType==='svg'){$('sun-renderer-note').hidden=false;$('sun-renderer-note').textContent='This browser uses the lightweight 3D view. Night surface lighting and cast shadows need WebGL; simplified glowing windows and fixture markers remain available. Open Sun & shade for calculated shadows.';}
    if(scene.available===false){settings.mode='plan';toast('3D is unavailable in this browser. Plan and sightline views still work.');}
  }catch(error){console.error('3D view unavailable',error);settings.mode='plan';toast('3D could not start. Plan and sightline views remain available.');}
  $('loading').hidden=true;syncControls();update();
  if(['kaszubska-2a','orla-1','emilii-plater-43'].includes(profile.id)){
    import('./coastal-view.js?v=1.47.0').then(({mountCoastal})=>mountCoastal({
      id:profile.id,scene,resetOrbit:()=>{settings.mode='orbit';syncControls();showMode(true);}
    })).then(panel=>{coastalPanel=panel;panel.openLink();}).catch(()=>{
      const panel=$('coastal-study');panel.hidden=false;
      panel.textContent='The coastal comparison could not load. Refresh to retry. The garden model remains available.';
    });
  }
  if(profile.id==='sternicza-11'){
    const panel=$('sea-view-panel');panel.hidden=false;$('sea-view-jump').hidden=false;
    panel.textContent='Loading the measured route to the sea…';
    fetch(new URL('../data/sternicza-sea-corridor.json',import.meta.url)).then(response=>{
      if(!response.ok)throw new Error('Sea corridor data could not load');return response.json();
    }).then(corridor=>{
      seaCorridor=corridor;seaView=mountSeaView(panel,{data:baseData,corridor,settings});
      seaSettingsSignature=JSON.stringify([settings.floorHeight,settings.firstFloorRise]);
    }).catch(()=>{panel.textContent='The sea-view data could not load. Refresh to retry. The neighbourhood model remains available.';});
  }
  if(settings.basementGarageEnabled&&!settings.pavilionEnabled&&settings.mode==='orbit')focusGarageCamera();
}catch(error){
  console.error(error);$('loading').replaceChildren();const heading=document.createElement('strong');heading.textContent='The site model could not load.';const note=document.createElement('span');note.textContent='Refresh the page to retry. If running locally, serve the folder over HTTP.';$('loading').append(heading,note);
}
