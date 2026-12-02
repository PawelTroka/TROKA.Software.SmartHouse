import {COST_FIELDS,COST_DEFAULTS} from './costs.js?v=1.45.0';
import {BUILDING_FIELDS,buildingFields} from './buildings.js?v=1.45.0';
import {DEFAULT_SITE_ID,getSiteProfile} from './sites.js?v=1.45.0';
import {SOLAR_DEFAULTS,sanitizeSolarDate} from './solar.js?v=1.45.0';
import {sanitizeScreeningTrees,TREE_LEAF_MODES} from './screening-trees.js?v=1.45.0';
import {getScreeningLayouts,STERNICZA_EXCELSA_TREES} from './screening-layouts.js?v=1.45.0';
import {UPPER_FLOOR_PRESETS} from './viewpoints.js?v=1.45.0';
import {NIGHT_DEFAULTS} from './night-lighting.js?v=1.45.0';
import {PRIVACY_FIELDS,PRIVACY_DEFAULTS} from './privacy-options.js?v=1.45.0';
import {PAVILION_FIELDS,PAVILION_DEFAULTS} from './corner-pavilion.js?v=1.45.0';
import {GARAGE_FIELDS,GARAGE_DEFAULTS,upgradeSingleCarGarage} from './garage-options.js?v=1.45.0';
import {DESIGN_STYLES,DEFAULT_DESIGN_STYLE} from './design-styles.js?v=1.45.0';
import {restoreSummerTreePreset,restoreCloseGrovePreset,restoreBoundaryPinePreset,restorePriorityBoundaryPinePreset,BOUNDARY_PINE_TREE_POSITIONS,CLOSE_GROVE_TREE_POSITIONS,LEGACY_SUMMER_TREE_POSITIONS} from './summer-garden.js?v=1.45.0';

import {INTERIOR_DEFAULTS,INTERIOR_STRING_KEYS,sanitizeInteriorState} from './interior-state.js?v=1.45.0';
import {changePresentationSettings} from './studio-state.js?v=1.45.0';
import {sanitizeCustomMaterials} from './style-finishes.js?v=1.45.0';

export const STATE_VERSION = 39;
export const LIVING_SEASONS_KEYS=Object.freeze(['ownerLivingUpgrade','roomStorageUpgrade','gradedSideGarden','straightFrontPath','poolFacingSunbeds','sectionalGarageDoor','poolCoverEnabled','seasonalEffects','winterSnow','smartLightsEnabled']);
export const OUTDOOR_LIVING_KEYS=Object.freeze(['terraceLivingLayout','supportedTerraceCover','terraceAudioEnabled','alcoholFreeKitchen','onWallSurrounds','metalPalisadeFence']);

// A sparse v10 link meant the published balanced arrangement. Keep the full
// purchased-tree snapshot independent of future presets and catalog defaults.
const V10_STERNICZA_TREES=Object.freeze([[17.6,34.9],[12.9,34.3],[14.4,25.7]].map(([x,y],index)=>Object.freeze({
  id:`pine-${index+1}`,typeId:'austrian-pine-tall',height:9.5,crownBase:2.5,crownWidth:5,crownDepth:5,
  rotation:0,enabled:true,unitPrice:0,x,y,
})));
const V11_STERNICZA_TREES=Object.freeze([[13.1,34.45],[14.35,31],[17.6,34.5]].map(([x,y],index)=>Object.freeze({
  id:`pine-${index+1}`,typeId:'austrian-pine-tall',height:9.5,crownBase:2.5,crownWidth:5,crownDepth:5,
  rotation:0,enabled:true,unitPrice:0,x,y,
})));
const V12_STERNICZA_TREES=Object.freeze([[13.3,34.5],[14.35,31],[18.1,34.5]].map(([x,y],index)=>Object.freeze({
  id:`pine-${index+1}`,typeId:'austrian-pine-tall',height:9.5,crownBase:2.5,crownWidth:5,crownDepth:5,
  rotation:0,enabled:true,unitPrice:0,x,y,
})));
const V13_STERNICZA_TREES=Object.freeze([[13,34.1],[14.4,25.7],[17.6,34.9]].map(([x,y],index)=>Object.freeze({
  id:`pine-${index+1}`,typeId:'austrian-pine-tall',height:9.5,crownBase:2.5,crownWidth:5,crownDepth:5,
  rotation:0,enabled:true,unitPrice:0,x,y,
})));

const V14_STERNICZA_TREES=Object.freeze([[13,34.1],[14.2,32.5],[17.6,34.9]].map(([x,y],index)=>Object.freeze({
  id:`pine-${index+1}`,typeId:'austrian-pine-tall',height:9.5,crownBase:2.5,crownWidth:5,crownDepth:5,
  rotation:0,enabled:true,unitPrice:0,x,y,
})));

const V15_STERNICZA_TREES=Object.freeze([[17,26.8],[14.4,28.4],[12.6,32.7]].map(([x,y],index)=>Object.freeze({
  id:`pine-${index+1}`,typeId:'austrian-pine-tall',height:9.5,crownBase:2.5,crownWidth:5,crownDepth:5,
  rotation:0,enabled:true,unitPrice:0,x,y,
})));

const V16_STERNICZA_TREES=Object.freeze([[17.3,31],[14.8,31.1],[14.5,34.9]].map(([x,y],index)=>Object.freeze({
  id:`pine-${index+1}`,typeId:'austrian-pine-tall',height:10,crownBase:2.5,crownWidth:6,crownDepth:6,
  rotation:0,enabled:true,unitPrice:0,x,y,
})));

// v17's omitted trees mean the exact pictured pines, even after the fresh
// default changes to narrower Excelsa specimens. Freeze the purchased sizes
// here rather than resolving them from a mutable current catalogue/preset.
const V17_STERNICZA_TREES=Object.freeze([[19.3,30.2,6],[13.8,35.8,6],[18.45,35.57,5]].map(([x,y,width],index)=>Object.freeze({
  id:`pine-${index+1}`,typeId:'austrian-pine-tall',height:10,crownBase:2.5,crownWidth:width,crownDepth:width,
  rotation:0,enabled:true,unitPrice:0,x,y,
})));

const V33_STERNICZA_TREES=Object.freeze(LEGACY_SUMMER_TREE_POSITIONS['austrian-pine-tall'].map(([x,y],index)=>Object.freeze({
  id:`pine-${index+1}`,typeId:'austrian-pine-tall',height:9.5,crownBase:2.5,crownWidth:5,crownDepth:5,
  rotation:0,enabled:true,unitPrice:0,x,y,
})));
const V34_STERNICZA_TREES=Object.freeze(CLOSE_GROVE_TREE_POSITIONS.map(([x,y],index)=>Object.freeze({
  id:`pine-${index+1}`,typeId:'austrian-pine-tall',height:9.5,crownBase:2.5,crownWidth:5,crownDepth:5,
  rotation:0,enabled:true,unitPrice:0,x,y,
})));

const V37_STERNICZA_TREES=Object.freeze(BOUNDARY_PINE_TREE_POSITIONS.map(([x,y],index)=>Object.freeze({
  id:`pine-${index+1}`,typeId:'austrian-pine-tall',height:9.5,crownBase:2.5,crownWidth:5,crownDepth:5,rotation:0,enabled:true,unitPrice:0,x,y,
})));

const BASE_FIELDS = Object.freeze({
  smartInteriorIntensity:{label:'Smart interior brightness',min:0,max:100,step:1,value:70,group:'night',unit:'%'},
  smartExteriorIntensity:{label:'Smart exterior brightness',min:0,max:100,step:1,value:60,group:'night',unit:'%'},
  hstOpen: {label:'Terrace doors',min:0,max:1,step:.01,value:1,group:'manual'},
  balconyOpen: {label:'Upper terrace doors',min:0,max:1,step:.01,value:1,group:'manual'},
  poolSunbedSides: {label:'Sunbed sides',min:1,max:3,step:1,value:2,group:'manual'},
  hedgeRear: {label:'Rear hedge',min:0,max:15,step:0.1,value:4,group:'hedge'},
  hedgeLeft: {label:'Left hedge · east',min:0,max:15,step:0.1,value:4,group:'hedge'},
  hedgeRight: {label:'Right hedge · west',min:0,max:15,step:0.1,value:4,group:'hedge'},
  hedgeFront: {label:'Front hedge · street',min:0,max:15,step:0.1,value:0,group:'hedge'},
  gardenRaise: {label:'Raise the whole rear garden',min:0,max:1,step:0.05,value:0.5,group:'terrain'},
  bedRaise: {label:'Extra height under the hedges',min:0,max:1,step:0.05,value:0,group:'terrain'},
  terraceWidth: {label:'Terrace width',min:4,max:10.77,step:0.01,value:8.5,group:'terrace'},
  terraceDepth: {label:'Terrace depth',min:3,max:6,step:0.1,value:4.2,group:'terrace'},
  canopyDepth: {label:'Canopy projection',min:1,max:6,step:0.1,value:4.2,group:'canopy'},
  canopyHeight: {label:'Canopy underside above terrace',min:2.1,max:3.5,step:0.05,value:2.7,group:'canopy'},
  fasciaDepth: {label:'Front & side fascia drop',min:0,max:1,step:0.05,value:0.3,group:'canopy'},
  canopyWidth: {label:'Canopy width',min:4,max:11,step:0.1,value:8.5,group:'canopy'},
  floorHeight: {label:'Living floor above original garden',min:0,max:2.5,step:0.05,value:1.2,group:'assumption'},
  firstFloorRise: {label:'First floor above living floor',min:2,max:4.5,step:0.05,value:3,group:'upperfloor'},
  atticRise: {label:'Strych floor above living floor',min:4.5,max:9,step:0.05,value:6,group:'upperfloor'},
  eyeHeight: {label:'Eye above supporting floor / ground',min:0.4,max:2,step:0.05,value:1.2,group:'assumption'},
  poolEyeAboveWater: {label:'Swimming eye above pool water',min:0.05,max:0.4,step:0.01,value:0.15,group:'assumption'},
  poolFreeboard: {label:'Pool water below coping',min:0.02,max:0.25,step:0.01,value:0.10,group:'assumption',help:'Nominal 0.10 m skimmer waterline assumption; choose the actual pool system and operating level. Near-flush water needs a specified high-water or overflow system. Independent of the jacuzzi overflow option.'},
  hedgeInset: {label:'Hedge screen inset from boundary',min:0,max:1.5,step:0.05,value:0.5,group:'assumption'},
  observerX: {label:'Observer across the plot (x)',min:0.5,max:19.8,step:0.1,value:9.6091676564,group:'assumption'},
  observerY: {label:'Observer from front boundary (y)',min:0.5,max:37,step:0.1,value:30,group:'assumption'},
  lookYaw: {label:'Look direction',min:-180,max:180,step:1,value:0,group:'look',unit:'°'},
  lookPitch: {label:'Look up / down',min:-60,max:60,step:1,value:0,group:'look',unit:'°'},
  sunMinutes: {label:'Time of day in Warsaw',min:0,max:1439,step:1,value:SOLAR_DEFAULTS.sunMinutes,group:'solar'},
  nightGardenIntensity: {label:'Landscape accent brightness',min:0,max:100,step:1,value:NIGHT_DEFAULTS.nightGardenIntensity,group:'night',unit:'%'},
  nightPendantIntensity: {label:'Garden pendant brightness',min:0,max:100,step:1,value:NIGHT_DEFAULTS.nightPendantIntensity,group:'night',unit:'%'},
  nightHedgeIntensity: {label:'Thuja lantern brightness',min:0,max:100,step:1,value:NIGHT_DEFAULTS.nightHedgeIntensity,group:'night',unit:'%'},
  nightWindowActivity: {label:'Neighbour window activity',min:0,max:100,step:1,value:NIGHT_DEFAULTS.nightWindowActivity,group:'night',unit:'%'},
  nightWindowIntensity: {label:'Neighbour window brightness',min:0,max:100,step:1,value:NIGHT_DEFAULTS.nightWindowIntensity,group:'night',unit:'%'},
  ...PRIVACY_FIELDS,
  ...PAVILION_FIELDS,
  ...GARAGE_FIELDS,
  ...COST_FIELDS,
  ...BUILDING_FIELDS,
});
export const PRESETS = Object.freeze(['sofa','standing','terrace','jacuzzi','pool','balcony','garden','front','sauna','firepit','custom',...UPPER_FLOOR_PRESETS.map(p=>p.id)]);
export const MODES = Object.freeze(['orbit','eye','walk','plan','section','sun']);
const isStateRecord=input=>Boolean(input&&typeof input==='object'&&!Array.isArray(input));
const SUPPORTED_VERSIONS=Object.freeze(Array.from({length:STATE_VERSION},(_,i)=>i+1));
const LEGACY_GARAGE_DEFAULTS=Object.freeze({...GARAGE_DEFAULTS,garageRampWidth:3.2,garageSpaces:1,garageSlabThickness:.25});

/** A property's fields, defaults and saved designs share one explicit site identity. */
export function createStateModel(profile=getSiteProfile(DEFAULT_SITE_ID)) {
  const siteId=profile.id;
  const hasFrontHedge=profile.hasFrontHedge??siteId===DEFAULT_SITE_ID;
  const hasFullPerimeterHedges=profile.hasFullPerimeterHedges??siteId===DEFAULT_SITE_ID;
  const fields={...BASE_FIELDS};
  for(const key of Object.keys(BUILDING_FIELDS))delete fields[key];
  Object.assign(fields,buildingFields(profile.buildingTargets));
  for(const [key,override] of Object.entries(profile.fieldOverrides||{}))if(fields[key])fields[key]={...fields[key],...override};
  for(const [key,value] of Object.entries(profile.defaults||{}))if(fields[key])fields[key]={...fields[key],value};
  const FIELDS=Object.freeze(Object.fromEntries(Object.entries(fields).map(([key,value])=>[key,Object.freeze(value)])));
  const DEFAULTS=Object.freeze({...INTERIOR_DEFAULTS,...COST_DEFAULTS,...SOLAR_DEFAULTS,...NIGHT_DEFAULTS,...PRIVACY_DEFAULTS,...PAVILION_DEFAULTS,...GARAGE_DEFAULTS,...Object.fromEntries(Object.entries(FIELDS).map(([k,v])=>[k,v.value])),
    preset:'sofa',mode:'orbit',raiseNewHedges:true,canopyEnabled:false,removeGarage:true,showRays:false,showDimensions:true,includeHighFeatures:false,
    linkedHedges:false,hedgeFullPerimeter:hasFullPerimeterHedges,sunPathVisible:false,costUsePlanningAllowances:siteId===DEFAULT_SITE_ID,jacuzziOverflow:false,
    screeningTrees:Object.freeze([]),treeLeafMode:'auto',existingVegetation:siteId===DEFAULT_SITE_ID,existingCanopyAnalysis:siteId===DEFAULT_SITE_ID,existingLeafMode:'auto',gardenProgram:'classic',terraceCoverType:'canopy',designStyle:DEFAULT_DESIGN_STYLE,styleHouseFinish:false,styleGardenLayout:true,renderQuality:'auto',sceneMotion:true,
    summerPoolLayout:siteId===DEFAULT_SITE_ID,rearCornerPool:true,edgeAlignedSunbeds:true,
    privateGardenSeating:siteId===DEFAULT_SITE_ID,bathroomPrivacyGlazing:siteId===DEFAULT_SITE_ID,jacuzziCentered:true,jacuzziMood:'aurora',walkNavigation:'free',
    jacuzziCoverClosed:false,coldPlungeCoverClosed:false,poolCoverClosed:false,garageDoorOpen:false,diningTableExtended:false,
    coldPlungeUse:siteId===DEFAULT_SITE_ID?'shower':'plunge',smartLightScene:'warm',...Object.fromEntries(LIVING_SEASONS_KEYS.map(key=>[key,siteId===DEFAULT_SITE_ID])),
    customStyleEnabled:false,customMaterials:Object.freeze({}),...Object.fromEntries(OUTDOOR_LIVING_KEYS.map(key=>[key,siteId===DEFAULT_SITE_ID])),
    perimeterFenceEnabled:siteId===DEFAULT_SITE_ID,pedestrianGateOpen:false,garageGateOpen:false,...profile.defaults,siteId});
  const V38_DEFAULTS=Object.freeze({...DEFAULTS,...Object.fromEntries(LIVING_SEASONS_KEYS.map(key=>[key,false])),coldPlungeUse:'plunge',poolCoverClosed:false,garageDoorOpen:false,diningTableExtended:false});
  const V37_DEFAULTS=Object.freeze({...V38_DEFAULTS,...Object.fromEntries(OUTDOOR_LIVING_KEYS.map(key=>[key,false])),screeningTrees:siteId===DEFAULT_SITE_ID?V37_STERNICZA_TREES:DEFAULTS.screeningTrees});
  const V36_DEFAULTS=Object.freeze({...V37_DEFAULTS,privateGardenSeating:false,bathroomPrivacyGlazing:false});
  const V35_DEFAULTS=Object.freeze({...V36_DEFAULTS,livingCinemaLayout:'legacy',showEquipmentLabels:false});
  const V34_DEFAULTS=Object.freeze({...V35_DEFAULTS,poolSunbedSides:1,edgeAlignedSunbeds:false,
    screeningTrees:siteId===DEFAULT_SITE_ID?V34_STERNICZA_TREES:DEFAULTS.screeningTrees});
  const V33_DEFAULTS=Object.freeze({...V34_DEFAULTS,pedestrianGateOpen:true,garageGateOpen:true,rearCornerPool:false,
    screeningTrees:siteId===DEFAULT_SITE_ID?V33_STERNICZA_TREES:DEFAULTS.screeningTrees});
  const V29_DEFAULTS=Object.freeze({...V33_DEFAULTS,summerPoolLayout:false,jacuzziCentered:false,hstOpen:0,sceneMotion:false,
    nightGardenIntensity:75,nightPendantIntensity:80,nightHedgeIntensity:85,
    screeningTrees:siteId===DEFAULT_SITE_ID?STERNICZA_EXCELSA_TREES:DEFAULTS.screeningTrees});
  // The new drawings update fresh floor levels; sparse old links retain their own assumptions.
  const V25_DEFAULTS=Object.freeze({...V29_DEFAULTS,firstFloorRise:3,atticRise:6,garageSlabThickness:.25});
  // Read the published v22 defaults before upgrading the garage capacity.
  const V22_DEFAULTS=Object.freeze({...V25_DEFAULTS,...LEGACY_GARAGE_DEFAULTS,
    ...(siteId===DEFAULT_SITE_ID?{terraceDepth:4.2,canopyDepth:4.2,canopyHeight:2.7,canopyEnabled:false,jacuzziOverflow:false}:{}),
    terraceCoverType:'canopy'});
  // Sparse historical links omitted these published lighting values. Keep
  // their evening settings while new designs use the brighter v20 defaults.
  const V19_DEFAULTS=Object.freeze({...V22_DEFAULTS,nightWindowActivity:35,nightPendantIntensity:65,nightHedgeIntensity:55});
  const V17_DEFAULTS=Object.freeze({...V19_DEFAULTS,hedgeFullPerimeter:siteId===DEFAULT_SITE_ID,hedgeFront:siteId===DEFAULT_SITE_ID?4:0,showDimensions:true,
    costUsePlanningAllowances:siteId===DEFAULT_SITE_ID,jacuzziOverflow:false,
    gardenProgram:siteId===DEFAULT_SITE_ID?'spa-pool-grove':'classic',
    screeningTrees:siteId===DEFAULT_SITE_ID?V17_STERNICZA_TREES:Object.freeze([])});
  const V16_DEFAULTS=Object.freeze({...V17_DEFAULTS,hedgeFullPerimeter:siteId===DEFAULT_SITE_ID,hedgeFront:siteId===DEFAULT_SITE_ID?4:0,showDimensions:true,
    costUsePlanningAllowances:siteId===DEFAULT_SITE_ID,jacuzziOverflow:false,
    gardenProgram:siteId===DEFAULT_SITE_ID?'spa-corner':'classic',
    screeningTrees:siteId===DEFAULT_SITE_ID?V16_STERNICZA_TREES:Object.freeze([])});
  const V15_DEFAULTS=Object.freeze({...V16_DEFAULTS,hedgeFullPerimeter:siteId===DEFAULT_SITE_ID,hedgeFront:siteId===DEFAULT_SITE_ID?4:0,showDimensions:true,
    costUsePlanningAllowances:siteId===DEFAULT_SITE_ID,jacuzziOverflow:false,
    gardenProgram:siteId===DEFAULT_SITE_ID?'spa-aligned':'classic',
    screeningTrees:siteId===DEFAULT_SITE_ID?V15_STERNICZA_TREES:Object.freeze([])});
  const V14_DEFAULTS=Object.freeze({...V15_DEFAULTS,hedgeFullPerimeter:false,hedgeFront:siteId===DEFAULT_SITE_ID?4:0,showDimensions:true,
    costUsePlanningAllowances:siteId===DEFAULT_SITE_ID,jacuzziOverflow:false,
    gardenProgram:siteId===DEFAULT_SITE_ID?'spa-grove':'classic',
    screeningTrees:siteId===DEFAULT_SITE_ID?V14_STERNICZA_TREES:Object.freeze([])});
  const V13_DEFAULTS=Object.freeze({...V14_DEFAULTS,hedgeFront:siteId===DEFAULT_SITE_ID?4:0,showDimensions:true,
    costUsePlanningAllowances:siteId===DEFAULT_SITE_ID,jacuzziOverflow:false,
    gardenProgram:siteId===DEFAULT_SITE_ID?'spa-screened':'classic',
    screeningTrees:siteId===DEFAULT_SITE_ID?V13_STERNICZA_TREES:Object.freeze([])});
  const V12_DEFAULTS=Object.freeze({...V13_DEFAULTS,hedgeFront:0,showDimensions:true,
    costUsePlanningAllowances:siteId===DEFAULT_SITE_ID,jacuzziOverflow:false,
    gardenProgram:siteId===DEFAULT_SITE_ID?'spa-compact':'classic',
    screeningTrees:siteId===DEFAULT_SITE_ID?V12_STERNICZA_TREES:Object.freeze([])});
  const V11_DEFAULTS=Object.freeze({...V12_DEFAULTS,costUsePlanningAllowances:false,jacuzziOverflow:false,
    showDimensions:true,gardenProgram:siteId===DEFAULT_SITE_ID?'spa-edge':'classic',
    screeningTrees:siteId===DEFAULT_SITE_ID?V11_STERNICZA_TREES:Object.freeze([])});
  const V10_DEFAULTS=Object.freeze({...V11_DEFAULTS,showDimensions:true,gardenProgram:siteId===DEFAULT_SITE_ID?'spa-edge':'classic',
    screeningTrees:siteId===DEFAULT_SITE_ID?V10_STERNICZA_TREES:Object.freeze([])});
  // Versions 4–7 started without specimen trees. Their omitted field must never
  // acquire the new planting design; v7 still preserves explicitly stored trees.
  const V9_DEFAULTS=Object.freeze({...V10_DEFAULTS,showDimensions:false,gardenProgram:siteId===DEFAULT_SITE_ID?'spa':'classic',
    screeningTrees:getScreeningLayouts(siteId,'spa').find(item=>item.id==='default')?.trees||Object.freeze([])});
  const V8_DEFAULTS=Object.freeze({...V9_DEFAULTS,gardenProgram:'classic',
    screeningTrees:getScreeningLayouts(siteId,'classic').find(item=>item.id==='default')?.trees||Object.freeze([])});
  const V7_DEFAULTS=Object.freeze({...V8_DEFAULTS,screeningTrees:Object.freeze([]),treeLeafMode:'auto'});
  const LEGACY_DEFAULTS=Object.freeze({...V7_DEFAULTS,hedgeRear:2.5,hedgeLeft:2.5,hedgeRight:2.5,gardenRaise:0});
  function sanitizeWithDefaults(input,defaults) {
    const out={...defaults,screeningTrees:sanitizeScreeningTrees(defaults.screeningTrees,profile.bounds)};
    if(!isStateRecord(input)||(input.siteId!==undefined&&input.siteId!==siteId))return out;
    if(siteId===DEFAULT_SITE_ID)input=upgradeSingleCarGarage(input);
    for(const [key,f] of Object.entries(FIELDS)) {
      if(typeof input[key]==='number'&&Number.isFinite(input[key]))out[key]=Math.max(f.min,Math.min(f.max,input[key]));
    }
    out.sunMinutes=Math.round(out.sunMinutes);
    out.garageSpaces=Math.round(out.garageSpaces);
    out.poolSunbedSides=Math.round(out.poolSunbedSides);
    out.atticRise=Math.max(out.atticRise,out.firstFloorRise+.5);
    out.sunDate=sanitizeSolarDate(input.sunDate,defaults.sunDate);
    for(const key of Object.keys(DEFAULTS).filter(k=>typeof DEFAULTS[k]==='boolean'))if(typeof input[key]==='boolean')out[key]=input[key];
    if(PRESETS.includes(input.preset))out.preset=input.preset;
    if(DESIGN_STYLES.some(style=>style.id===input.designStyle))out.designStyle=input.designStyle;
    out.styleHouseFinish=out.designStyle!==DEFAULT_DESIGN_STYLE;
    out.customMaterials=sanitizeCustomMaterials(input.customMaterials);
    if(out.designStyle===DEFAULT_DESIGN_STYLE)out.customStyleEnabled=false;
    if(['auto','eco','high'].includes(input.renderQuality))out.renderQuality=input.renderQuality;
    if(['free','physical'].includes(input.walkNavigation))out.walkNavigation=input.walkNavigation;
    if(['warm','cinema','party','aurora','festive'].includes(input.smartLightScene))out.smartLightScene=input.smartLightScene;
    if(['shower','plunge'].includes(input.coldPlungeUse))out.coldPlungeUse=input.coldPlungeUse;
    if(['aurora','lagoon','amber'].includes(input.jacuzziMood))out.jacuzziMood=input.jacuzziMood;
    if(['canopy','balcony'].includes(input.terraceCoverType))out.terraceCoverType=input.terraceCoverType;
    if(['spa-pool-grove','spa-corner','spa-aligned','spa-grove','spa-screened','spa-compact','spa-edge','spa','classic'].includes(input.gardenProgram))out.gardenProgram=input.gardenProgram;
    if(siteId!==DEFAULT_SITE_ID){out.gardenProgram='classic';out.privacyPergolaEnabled=false;out.privacyPergolaFoliage=false;out.spaScreensEnabled=false;out.pavilionEnabled=false;out.basementGarageEnabled=false;out.terraceCoverType='canopy';out.perimeterFenceEnabled=false;out.privateGardenSeating=false;out.bathroomPrivacyGlazing=false;for(const key of [...OUTDOOR_LIVING_KEYS,...LIVING_SEASONS_KEYS])out[key]=false;out.coldPlungeUse='plunge';}
    if(out.pavilionEnabled)out.removeGarage=true;
    if(out.preset==='balcony'&&(!out.canopyEnabled||out.terraceCoverType!=='balcony')){out.preset='terrace';out.eyeHeight=1.65;}
    if(!hasFrontHedge){out.hedgeFront=0;if(out.preset==='front'){out.preset='garden';out.eyeHeight=1.65;}}
    if(!hasFullPerimeterHedges)out.hedgeFullPerimeter=false;
    if(['spa-pool-grove','spa-corner','spa-aligned','spa-grove','spa-screened','spa-compact','spa-edge','spa'].includes(out.gardenProgram))out.removeGarage=true;
    else if(!out.pavilionEnabled&&['sauna','firepit'].includes(out.preset)){out.preset='garden';out.eyeHeight=1.65;}
    if(MODES.includes(input.mode))out.mode=input.mode;
    if(Object.hasOwn(input,'screeningTrees'))out.screeningTrees=sanitizeScreeningTrees(input.screeningTrees,profile.bounds);
    if(TREE_LEAF_MODES.includes(input.treeLeafMode))out.treeLeafMode=input.treeLeafMode;
    if(['auto','summer','winter'].includes(input.existingLeafMode))out.existingLeafMode=input.existingLeafMode;
    Object.assign(out,sanitizeInteriorState({...out,...input},siteId));
    out.interiorStyle='follow';
    out.interiorLayout=out.designStyle===DEFAULT_DESIGN_STYLE?'existing':'renovation';
    out.planExteriorApplied=siteId===DEFAULT_SITE_ID&&out.designStyle!==DEFAULT_DESIGN_STYLE;
    return out;
  }
  function sanitizeState(input={}) {return sanitizeWithDefaults(input,DEFAULTS);}
  function restoreVersionedState(input,version) {
    if(version<6&&siteId!==DEFAULT_SITE_ID)return sanitizeState();
    if(version===26&&input.interiorStyle&&input.interiorStyle!=='follow'&&input.interiorStyle!=='current'&&DESIGN_STYLES.some(s=>s.id===input.interiorStyle))input={...input,designStyle:input.interiorStyle};
    // v22 first offered excavation and always specified one car. Earlier
    // versions had no basement and cannot opt in through unknown fields.
    if(version<22)input={...input,...LEGACY_GARAGE_DEFAULTS};
    else if(version===22)input={...input,garageSpaces:1};
    const oldInput=version<=14?{...input,hedgeFullPerimeter:false,...(version<=12?{hedgeFront:0}:{})}:input;
    const restoredInput=version<=8?{...oldInput,gardenProgram:'classic'}:
      version===9&&['spa-edge','spa-compact','spa-screened','spa-grove','spa-aligned','spa-corner','spa-pool-grove'].includes(oldInput.gardenProgram)?{...oldInput,gardenProgram:'spa'}:
      version<=11&&['spa-compact','spa-screened','spa-grove','spa-aligned','spa-corner','spa-pool-grove'].includes(oldInput.gardenProgram)?{...oldInput,gardenProgram:'spa-edge'}:
      version===12&&['spa-screened','spa-grove','spa-aligned','spa-corner','spa-pool-grove'].includes(oldInput.gardenProgram)?{...oldInput,gardenProgram:'spa-compact'}:
      version===13&&['spa-grove','spa-aligned','spa-corner','spa-pool-grove'].includes(oldInput.gardenProgram)?{...oldInput,gardenProgram:'spa-screened'}:
      version===14&&['spa-aligned','spa-corner','spa-pool-grove'].includes(oldInput.gardenProgram)?{...oldInput,gardenProgram:'spa-grove'}:
      version===15&&['spa-corner','spa-pool-grove'].includes(oldInput.gardenProgram)?{...oldInput,gardenProgram:'spa-aligned'}:
      version===16&&oldInput.gardenProgram==='spa-pool-grove'?{...oldInput,gardenProgram:'spa-corner'}:oldInput;
    const next=sanitizeWithDefaults(restoredInput,version<=3?LEGACY_DEFAULTS:version<=7?V7_DEFAULTS:version===8?V8_DEFAULTS:version===9?V9_DEFAULTS:version===10?V10_DEFAULTS:version===11?V11_DEFAULTS:version===12?V12_DEFAULTS:version===13?V13_DEFAULTS:version===14?V14_DEFAULTS:version===15?V15_DEFAULTS:version===16?V16_DEFAULTS:version===17?V17_DEFAULTS:version<=19?V19_DEFAULTS:version<=22?V22_DEFAULTS:version<=25?V25_DEFAULTS:version<=29?V29_DEFAULTS:version<=33?V33_DEFAULTS:version===34?V34_DEFAULTS:version===35?V35_DEFAULTS:version===36?V36_DEFAULTS:version===37?V37_DEFAULTS:version===38?V38_DEFAULTS:DEFAULTS);
    // The requested two-car proposal is now the Sternicza starting design.
    // Garage-era sparse links adopt it; an explicit off value remains an off
    // choice. Pre-garage archives still retain their unexcavated cellar.
    if(siteId===DEFAULT_SITE_ID&&version>=22&&typeof input.basementGarageEnabled!=='boolean')next.basementGarageEnabled=DEFAULTS.basementGarageEnabled;
    // Historical designs did not contain these structures. Never add opaque
    // screening to an older shared link, including one with unknown fields.
    if(version<21){next.privacyPergolaEnabled=false;next.privacyPergolaFoliage=false;next.spaScreensEnabled=false;}
    if(version<23){next.terraceCoverType='canopy';if(['pool','balcony'].includes(next.preset))next.preset='terrace';}
    if(version<24){next.designStyle=DEFAULT_DESIGN_STYLE;next.styleHouseFinish=false;next.costStyleUpgradeQuote=0;next.renderQuality='auto';next.sceneMotion=false;next.poolFreeboard=.02;}
    if(version===24&&next.designStyle!==DEFAULT_DESIGN_STYLE){next.styleHouseFinish=true;next.costStyleUpgradeQuote=0;}
    if(version<26)Object.assign(next,INTERIOR_DEFAULTS,{livingCinemaLayout:next.livingCinemaLayout,showEquipmentLabels:next.showEquipmentLabels});
    if(version<7){next.screeningTrees=[];next.treeLeafMode='auto';}
    if(version<5){
      [next.hedgeLeft,next.hedgeRight]=[next.hedgeRight,next.hedgeLeft];
      [next.costTreePriceLeft,next.costTreePriceRight]=[next.costTreePriceRight,next.costTreePriceLeft];
      next.lookYaw=next.lookYaw===0?0:-next.lookYaw;
    }
    // v26 kept independent inside/outside styles. Promote the intended style
    // once and add its linked decks unless the saved design already linked them.
    if(version<27&&next.designStyle!==DEFAULT_DESIGN_STYLE){
      Object.assign(next,changePresentationSettings({...next,planExteriorApplied:input.planExteriorApplied===true},{designStyle:next.designStyle}));
    }else if(version>=27&&next.designStyle!==DEFAULT_DESIGN_STYLE&&!Object.hasOwn(input,'planExteriorApplied')){
      // A short current-version style link has the same first-adoption behavior
      // as the selector. Complete saved designs explicitly carry the link flag;
      // explicit dimensions in a hand-edited link still take precedence.
      const linked=changePresentationSettings({...next,planExteriorApplied:false},{designStyle:next.designStyle});
      for(const key of ['canopyEnabled','terraceCoverType','canopyDepth','canopyWidth','terraceDepth','terraceWidth'])if(Object.hasOwn(input,key))linked[key]=next[key];
      Object.assign(next,linked);
    }
    next.interiorStyle='follow';next.interiorLayout=next.designStyle===DEFAULT_DESIGN_STYLE?'existing':'renovation';
    next.planExteriorApplied=siteId===DEFAULT_SITE_ID&&next.designStyle!==DEFAULT_DESIGN_STYLE;
    // Older saved proposals keep their chosen pool and excavation locations.
    // Selecting a new renovation explicitly adopts its coordinated garden.
    if(version<29)next.styleGardenLayout=false;
    // Restore the owner's planting only when v32 contains a complete known
    // automatic 1.36 relocation. Earlier presets are already at their original
    // positions; a single manual move makes the entire custom layout literal.
    if(version===32&&siteId===DEFAULT_SITE_ID&&next.summerPoolLayout){
      const restored=restoreSummerTreePreset(next.screeningTrees);
      if(restored)next.screeningTrees=restored;
    }
    if(version<36){
      if(!Object.hasOwn(input,'livingCinemaLayout'))next.livingCinemaLayout='legacy';
      if(!Object.hasOwn(input,'showEquipmentLabels'))next.showEquipmentLabels=false;
    }
    // These design refinements did not exist in earlier shared records. An
    // archived link or comparison keeps its original seating and clear windows.
    if(version<37){next.privateGardenSeating=false;next.bathroomPrivacyGlazing=false;}
    if(version<39){for(const key of LIVING_SEASONS_KEYS)next[key]=false;next.coldPlungeUse='plunge';next.poolCoverClosed=false;next.garageDoorOpen=false;next.diningTableExtended=false;}
    if(version<38){for(const key of OUTDOOR_LIVING_KEYS)next[key]=false;next.customStyleEnabled=false;next.customMaterials={};}
    return next;
  }
  function encodeState(state) {
    const s=sanitizeState(state),p=new URLSearchParams({v:String(STATE_VERSION),site:siteId});
    for(const [key,val] of Object.entries(s)){
      // Explicit [] matters now that one property's fresh default contains trees.
      // Always serialise the actual layout, including default trees, so shared
      // designs remain stable if a later release changes the starting layout.
      if(key==='screeningTrees'){p.set(key,JSON.stringify(val));continue;}
      if(key==='customMaterials'){if(Object.keys(val).length)p.set(key,JSON.stringify(val));continue;}
      if(key==='styleHouseFinish'&&s.designStyle!==DEFAULT_DESIGN_STYLE){p.set(key,String(val));continue;}
      if(key==='gardenProgram'||key==='hedgeFullPerimeter'||key==='basementGarageEnabled'){p.set(key,String(val));continue;}
      if(key!=='siteId'&&val!==DEFAULTS[key])p.set(key,typeof val==='number'?String(Math.round(val*10000)/10000):String(val));
    }
    return p.toString();
  }
  function decodeState(hash) {
    if(typeof hash!=='string')return sanitizeState();
    const p=new URLSearchParams(hash.replace(/^#/,'')),s={};
    const version=Number(p.get('v'));
    if(!SUPPORTED_VERSIONS.includes(version))return sanitizeState();
    if(version>=6&&p.get('site')!==siteId)return sanitizeState();
    if(version<6&&(siteId!==DEFAULT_SITE_ID||(p.has('site')&&p.get('site')!==DEFAULT_SITE_ID)))return sanitizeState();
    for(const [key,val] of p){
      if(Object.hasOwn(FIELDS,key)){if(val.trim()!=='')s[key]=Number(val);}
      else if(typeof DEFAULTS[key]==='boolean'){if(val==='true'||val==='false')s[key]=val==='true';}
      else if(INTERIOR_STRING_KEYS.includes(key)||key==='preset'||key==='mode'||key==='sunDate'||key==='treeLeafMode'||key==='existingLeafMode'||key==='gardenProgram'||key==='terraceCoverType'||key==='designStyle'||key==='renderQuality'||key==='jacuzziMood'||key==='walkNavigation'||key==='coldPlungeUse'||key==='smartLightScene')s[key]=val;
      else if(key==='customMaterials'&&version>=38){if(val.length<=20000)try{s[key]=sanitizeCustomMaterials(JSON.parse(val));}catch{ s[key]={}; }}
      else if(key==='screeningTrees'&&version>=7){
        s[key]=[];
        if(val.length<=20000)try{s[key]=JSON.parse(val);}catch{ /* Malformed trees never add default screens. */ }
      }
    }
    return restoreVersionedState(s,version);
  }
  function scenarioState(name,current=DEFAULTS) {
    const layout=getScreeningLayouts(siteId,current.gardenProgram,current).find(item=>item.id===name);
    if(layout)return sanitizeState({...current,...layout.settings,screeningTrees:layout.trees});
    const frontEnabled=hasFrontHedge&&current.hedgeFront>0;
    const s=sanitizeState({...current,hedgeRear:2.5,hedgeLeft:2.5,hedgeRight:2.5,hedgeFront:frontEnabled?2.5:0,gardenRaise:0,bedRaise:0,canopyEnabled:false,raiseNewHedges:true});
    if(name==='default')Object.assign(s,{hedgeRear:DEFAULTS.hedgeRear,hedgeLeft:DEFAULTS.hedgeLeft,hedgeRight:DEFAULTS.hedgeRight,hedgeFront:DEFAULTS.hedgeFront,gardenRaise:DEFAULTS.gardenRaise});
    if(name==='raised')Object.assign(s,{hedgeRear:4,hedgeLeft:4,hedgeRight:4,hedgeFront:frontEnabled?4:0,bedRaise:.5});
    if(name==='tall'||name==='canopy')Object.assign(s,{hedgeRear:6,hedgeLeft:6,hedgeRight:6,hedgeFront:frontEnabled?6:0});
    if(name==='canopy')Object.assign(s,{canopyEnabled:true,terraceCoverType:'canopy',canopyHeight:DEFAULTS.canopyHeight,canopyDepth:DEFAULTS.canopyDepth,canopyWidth:DEFAULTS.canopyWidth,fasciaDepth:DEFAULTS.fasciaDepth});
    return s;
  }
  function matchesScenario(name,current) {
    const state=sanitizeState(current),layout=getScreeningLayouts(siteId,state.gardenProgram,state).find(item=>item.id===name);
    if(!profile.screeningLayouts?.length&&state.screeningTrees.length)return false;
    const candidate=scenarioState(name,state);
    const keys=layout?Object.keys(layout.settings):['hedgeRear','hedgeLeft','hedgeRight','hedgeFront','gardenRaise','bedRaise','canopyEnabled','raiseNewHedges'];
    if(!keys.every(key=>candidate[key]===state[key]))return false;
    if(state.canopyEnabled&&!['terraceCoverType','canopyDepth','canopyHeight','canopyWidth','fasciaDepth'].every(key=>candidate[key]===state[key]))return false;
    if(layout){
      const geometry=trees=>JSON.stringify(trees.map(tree=>[tree.typeId,tree.x,tree.y,tree.height,tree.crownBase,tree.crownWidth,tree.crownDepth,tree.rotation,tree.enabled].map(value=>typeof value==='number'?Math.round(value*10000)/10000:value)).map(row=>JSON.stringify(row)).sort());
      return geometry(candidate.screeningTrees)===geometry(state.screeningTrees);
    }
    return true;
  }
  function migrateSavedState(input,version=3,{restoreCurrentGarageProposal=false,adoptResortUpdate=false,adoptGardenRefinement=false,adoptInteractiveLiving=false,adoptCleanLiving=false,adoptCinemaKitchen=false,adoptPrivacyFeedback=false,adoptOutdoorLiving=false,adoptLivingSeasons=false}={}) {
    if(!isStateRecord(input)||!SUPPORTED_VERSIONS.includes(version))return sanitizeState();
    if(version>=6&&input.siteId!==siteId)return sanitizeState();
    if(input.siteId!==undefined&&input.siteId!==siteId)return sanitizeState();
    const next=restoreVersionedState(input,version);
    // Only the active legacy session opts into this one-time repair. Earlier
    // releases silently disabled its garage from the Original drawings button.
    // Imported links and saved comparison A do not request repair; a v28 save
    // is already authoritative, including a deliberate off choice.
    if(restoreCurrentGarageProposal===true&&siteId===DEFAULT_SITE_ID&&version>=22&&version<=27)next.basementGarageEnabled=true;
    if(adoptResortUpdate&&version<30&&siteId===DEFAULT_SITE_ID){
      Object.assign(next,{summerPoolLayout:true,jacuzziCentered:true,hstOpen:1,sceneMotion:true});
      for(const [key,old]of [['nightGardenIntensity',75],['nightPendantIntensity',80],['nightHedgeIntensity',85]])
        if(next[key]===old)next[key]=DEFAULTS[key];
    }
    // The active pre-v32 proposal adopts the requested inward-facing row.
    // Shared links and comparison A do not opt in; a deliberate two-side
    // arrangement remains a two-side arrangement.
    if(adoptGardenRefinement&&version<32&&siteId===DEFAULT_SITE_ID&&next.summerPoolLayout&&next.poolSunbedSides===3)next.poolSunbedSides=1;
    // Apply the owner's new starting arrangement once to the active session.
    // Archived comparisons/links keep their gate states and tree coordinates;
    // a manually edited specimen prevents the automatic grove restoration.
    if(adoptInteractiveLiving&&version<34&&siteId===DEFAULT_SITE_ID){
      next.pedestrianGateOpen=false;next.garageGateOpen=false;
      if(next.summerPoolLayout){next.rearCornerPool=true;const trees=restoreCloseGrovePreset(next.screeningTrees);if(trees)next.screeningTrees=trees;}
    }
    if(adoptCleanLiving&&version<35&&siteId===DEFAULT_SITE_ID&&next.summerPoolLayout){
      next.edgeAlignedSunbeds=true;
      if(next.poolSunbedSides===1)next.poolSunbedSides=2;
      const trees=restoreBoundaryPinePreset(next.screeningTrees);if(trees)next.screeningTrees=trees;
    }
    // Only the active session adopts the new room comparison. Shared links and
    // saved comparison A retain their previous furniture/window composition.
    if(adoptCinemaKitchen&&version<36&&siteId===DEFAULT_SITE_ID){
      if(!Object.hasOwn(input,'livingCinemaLayout'))next.livingCinemaLayout='right-media';
      if(!Object.hasOwn(input,'showEquipmentLabels'))next.showEquipmentLabels=true;
    }
    // Only an active session adopts the owner's new garden/bathroom design.
    // Imports and saved comparison A stay literal; current choices stay stable.
    if(adoptPrivacyFeedback&&version<37&&siteId===DEFAULT_SITE_ID){
      next.privateGardenSeating=true;next.bathroomPrivacyGlazing=true;
    }
    if(adoptOutdoorLiving&&version<38&&siteId===DEFAULT_SITE_ID){
      for(const key of OUTDOOR_LIVING_KEYS)next[key]=true;
      const trees=restorePriorityBoundaryPinePreset(next.screeningTrees);if(trees)next.screeningTrees=trees;
    }
    if(adoptLivingSeasons&&version<39&&siteId===DEFAULT_SITE_ID){for(const key of LIVING_SEASONS_KEYS)next[key]=true;next.coldPlungeUse='shower';}
    if(version===1)next.linkedHedges=false;
    return next;
  }
  function changeHedgeHeight(state,key,value) {
    const keys=hasFrontHedge?['hedgeRear','hedgeLeft','hedgeRight','hedgeFront']:['hedgeRear','hedgeLeft','hedgeRight'];
    if(!keys.includes(key))return sanitizeState(state);
    const next=sanitizeState({...state,[key]:value});
    if(next.linkedHedges)for(const side of keys)next[side]=next[key];
    return next;
  }
  return Object.freeze({STATE_VERSION,FIELDS,DEFAULTS,sanitizeState,encodeState,decodeState,scenarioState,matchesScenario,migrateSavedState,changeHedgeHeight,
    migrateLegacyState:input=>migrateSavedState(input,1)});
}

// Existing callers and old links keep the exact Sternicza settings and migration.
const sternicza=createStateModel();
export const {FIELDS,DEFAULTS,sanitizeState,encodeState,decodeState,scenarioState,matchesScenario,migrateSavedState,changeHedgeHeight,migrateLegacyState}=sternicza;
