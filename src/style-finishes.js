// Authored renovation finishes. A material family may recur, but each preset has
// its own pigment, fabrication texture and microsurface recipe in every category.
// Existing glazing, water, appliances, vegetation and neighbouring houses are
// functional/context materials and are intentionally outside this finish editor.
import {getExteriorSurfaceSpec} from './exterior-recipes.js?v=1.44.0';
import {getInteriorStyleRecipe} from './interior-style-recipes.js?v=1.44.0';

const woods=['oak','ash','walnut','teak','cedar','whitewashed-oak','silvered-wood','charred-wood','reclaimed-wood','painted-wood','painted-weatherboard','weatherboard'];
const minerals=['limewash','sand-render','smooth-render','clay-render','travertine','limestone','sandstone','marble','porcelain','concrete','microcement','board-concrete','terracotta','clinker','terrazzo','slate-floor','basalt'];
const cloths=['linen','washed-linen','woven','canvas','fine','boucle','wool','leather','velvet','vinyl'];
const metals=['bronze','brass','anodized','chrome','painted-steel','blackened-steel','zinc','standing-seam'];
const category=(id,label,group,materials,pigment)=>Object.freeze({id,label,group,materials:Object.freeze(materials),pigment});
export const STYLE_FINISH_CATEGORIES=Object.freeze([
  category('facade','Façade walls','Exterior',[...minerals,...woods,...metals],'houseWall'),
  category('roof','Roof','Exterior',['standing-seam','zinc','slate','terracotta-roof'],'houseRoof'),
  category('timber','Exterior timber','Exterior',woods,'wood'),
  category('terrace','Terrace and paving','Exterior',[...minerals,...woods],'surface'),
  category('outdoorFabric','Outdoor upholstery','Exterior',cloths,'fabric'),
  category('metal','Frames and metalwork','Exterior',metals,'frame'),
  category('fence','Metal boundary fence','Exterior',metals,'houseFrame'),
  category('wall','Interior walls','Interior',[...minerals,...woods],'houseWall'),
  category('ceiling','Ceilings','Interior',[...minerals,...woods],'edge'),
  category('joinery','Interior timber','Interior',woods,'wood'),
  category('floor','Living floors','Interior',[...minerals,...woods,'oak-floor','parquet'],'surface'),
  category('wetFloor','Bathroom and spa floors','Interior',[...minerals,'zellige','mosaic','porcelain-tile','penny-tile','riverstone','encaustic'],'surface'),
  category('stone','Worktops and stone','Interior',minerals,'edge'),
  category('cabinet','Cabinet fronts','Interior',[...woods,...metals,'smooth-render','microcement'],'accent'),
  category('fabric','Seating upholstery','Interior',cloths,'fabric'),
  category('linen','Bedlinen and shades','Interior',['linen','washed-linen','woven','canvas','fine'],'fabric'),
  category('rug','Rugs','Interior',['wool','woven','boucle','canvas'],'accent'),
  category('ceramic','Ceramics','Interior',['porcelain','terrazzo','marble','terracotta'],'edge'),
  category('frames','Window frames and trim','Exterior',[...metals,...woods],'houseFrame'),
]);
export const CUSTOM_MATERIAL_DEFAULTS=Object.freeze({});
export const MATERIAL_TEXTURES=Object.freeze([
  ['fine-grain','Fine grain'],['ribbon-grain','Ribbon grain'],['brushed-grain','Wire-brushed grain'],['cross-grain','Cross grain'],
  ['honed-veins','Honed veins'],['mineral-clouds','Mineral clouds'],['split-strata','Split strata'],['pitted','Pitted stone'],
  ['fine-plaster','Fine plaster'],['trowelled','Trowel marks'],['raked','Raked lines'],['aggregate','Mineral aggregate'],
  ['plain-weave','Plain weave'],['basket-weave','Basket weave'],['twill-weave','Twill weave'],['slub-weave','Slub weave'],['looped','Looped weave'],
  ['fine-brush','Fine brushed metal'],['bead-blast','Bead-blasted'],['hammered','Hammered'],['powder-coat','Fine powder coat'],
  ['satin','Satin'],['fluted','Fine flutes'],['velour','Velour pile'],['grained','Grained leather'],
].map(([id,label])=>Object.freeze({id,label})));
const textureIds=new Set(MATERIAL_TEXTURES.map(t=>t.id));
export const materialLabel=id=>String(id||'').split('-').map(w=>w[0]?.toUpperCase()+w.slice(1)).join(' ');
export function sanitizeCustomMaterials(input){
  if(!input||typeof input!=='object'||Array.isArray(input))return {};
  const result={};
  for(const category of STYLE_FINISH_CATEGORIES){
    const value=input[category.id];if(!value||typeof value!=='object'||Array.isArray(value))continue;
    const entry={};
    if(category.materials.includes(value.material))entry.material=value.material;
    if(typeof value.color==='string'&&/^#[0-9a-f]{6}$/i.test(value.color))entry.color=value.color.toLowerCase();
    if(textureIds.has(value.texture))entry.texture=value.texture;
    if(Object.keys(entry).length)result[category.id]=entry;
  }
  return result;
}
export function materialFamily(material){
  if(woods.includes(material)||['weatherboard','oak-floor','parquet'].includes(material))return 'wood';
  if(metals.includes(material))return 'metal';
  if(cloths.includes(material))return 'fabric';
  if(['limewash','sand-render','smooth-render','clay-render','concrete','microcement','board-concrete'].includes(material))return 'plaster';
  return 'stone';
}
const fabricTextureIds=['plain-weave','basket-weave','twill-weave','slub-weave','looped','velour','grained'];
export function texturesForMaterial(material){
  // Fabric is the shader family, not a claim that leather, velvet and linen
  // share a construction. Keep authored presets physically consistent while
  // the custom editor still offers independent, explicitly chosen textures.
  const textileIds=material==='leather'||material==='vinyl'?['grained','satin']:
    material==='velvet'?['velour']:material==='boucle'?['looped']:
    material==='wool'?fabricTextureIds.filter(id=>id!=='grained'):
    fabricTextureIds.filter(id=>id!=='grained'&&id!=='velour');
  const family=materialFamily(material),ids=family==='wood'?['fine-grain','ribbon-grain','brushed-grain','cross-grain']:
    family==='metal'?['fine-brush','bead-blast','hammered','powder-coat','satin']:
    family==='fabric'?textileIds:
    family==='plaster'?['fine-plaster','trowelled','raked','mineral-clouds','aggregate']:
    ['honed-veins','mineral-clouds','split-strata','pitted','aggregate','satin','fluted'];
  return MATERIAL_TEXTURES.filter(t=>ids.includes(t.id));
}
function hash(text){let value=2166136261;for(const c of String(text))value=Math.imul(value^c.charCodeAt(0),16777619);return value>>>0;}
const clamp=(v,min=0,max=255)=>Math.min(max,Math.max(min,v));
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const hex=values=>'#'+values.map(v=>Math.round(clamp(v)).toString(16).padStart(2,'0')).join('');
function shade(color,target,amount){const a=rgb(color),b=rgb(target);return hex(a.map((v,i)=>v*(1-amount)+b[i]*amount));}
// CIE Lab D65 keeps pale Nordic/mineral schemes distinct to the eye, rather
// than declaring one-byte RGB changes to be new colours. The nearest available
// shade stays in the original warm/cool family. RGB uniqueness across all roles
// is additional to the per-category perceptual separation between presets.
export const MIN_CATEGORY_COLOR_DISTANCE=3.2;
export function finishColorLab(color){
  const [r,g,b]=rgb(color).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;});
  const f=v=>v>.008856?Math.cbrt(v):7.787*v+16/116;
  const x=f((.4124564*r+.3575761*g+.1804375*b)/.95047),y=f(.2126729*r+.7151522*g+.0721750*b),z=f((.0193339*r+.1191920*g+.9503041*b)/1.08883);
  return [116*y-16,500*(x-y),200*(y-z)];
}
function labColor([L,a,b]){
  const y=(L+16)/116,x=a/500+y,z=y-b/200,inv=v=>v**3>.008856?v**3:(v-16/116)/7.787;
  const X=.95047*inv(x),Y=inv(y),Z=1.08883*inv(z);
  const encode=v=>255*(v<=.0031308?12.92*v:1.055*Math.max(0,v)**(1/2.4)-.055);
  return hex([3.2404542*X-1.5371385*Y-.4985314*Z,-.9692660*X+1.8760108*Y+.0415560*Z,.0556434*X-.2040259*Y+1.0572252*Z].map(encode));
}
export function finishColorDistance(a,b){const x=finishColorLab(a),y=finishColorLab(b);return Math.hypot(...x.map((v,i)=>v-y[i]));}
function uniqueColor(color,key,used,categoryHistory,category){
  const history=categoryHistory.get(category)||[],origin=finishColorLab(color),seed=hash(key);
  const acceptable=value=>!used.has(value)&&history.every(previous=>finishColorDistance(value,previous)>=MIN_CATEGORY_COLOR_DISTANCE);
  let selected=color.toLowerCase();
  if(!acceptable(selected)){
    outer:for(let radius=1;radius<=40;radius++){
      const candidates=[];
      for(const dl of [-1,0,1])for(const da of [-.45,0,.45])for(const db of [-.65,0,.65]){
        if(!dl&&!da&&!db)continue;
        const lab=[clamp(origin[0]+dl*radius,8,98),origin[1]+da*radius,origin[2]+db*radius];
        if(origin[2]>6&&lab[2]<2||origin[2]<-5&&lab[2]>-1)continue;
        const value=labColor(lab),distance=finishColorDistance(value,color);
        candidates.push({value,distance,tie:hash(value+seed)});
      }
      candidates.sort((a,b)=>a.distance-b.distance||a.tie-b.tie);
      for(const candidate of candidates)if(acceptable(candidate.value)){selected=candidate.value;break outer;}
    }
  }
  if(!acceptable(selected))throw new Error('Could not separate finish colour '+key);
  used.add(selected);history.push(selected);categoryHistory.set(category,history);return selected;
}

function baseMaterials(style){
  const e=getExteriorSurfaceSpec(style),i=getInteriorStyleRecipe(style.id);
  if(!e)return {};
  const timberFloor=['boards','wide-boards','dark-boards','pale-boards','bleached-boards','weathered-boards','narrow-boards'].includes(i.floor);
  const parquet=['herringbone','dark-parquet','deco-parquet'].includes(i.floor);
  const floor=parquet?'parquet':timberFloor?(i.floor==='narrow-boards'?'cedar':i.floor==='weathered-boards'?'silvered-wood':'oak-floor'):i.floor==='resin'?'microcement':i.floor;
  const wall={plain:'smooth-render',smooth:'smooth-render',eggshell:'smooth-render',clay:'clay-render',stucco:'sand-render',wood:e.wood,brick:'clinker'}[i.wallSurface]||i.wallSurface;
  const wetFloor={'honed-stone':'limestone',slate:'slate-floor',slab:'porcelain',tile:'porcelain-tile'}[i.wetFloor]||i.wetFloor;
  const stone=['party-club','riviera-deco'].includes(style.id)?'marble':['hidden-bali','japandi','beach-house','coastal'].includes(style.id)?'limestone':style.id==='desert-modern'?'sandstone':'travertine';
  const timberCabinet=['fluted','slatted','shoji','midcentury','louvred','cane','framed'].includes(i.cabinet);
  return {facade:e.wall,roof:e.roof,timber:e.wood,terrace:e.paving,outdoorFabric:e.fabric,metal:e.metal,fence:e.metal,
    frames:style.id==='coastal'?'painted-wood':e.metal,wall,ceiling:['battens','rafters','beams','paired','slats','v-groove'].includes(i.ceiling)?e.wood:'smooth-render',joinery:e.wood,
    floor,wetFloor,stone,cabinet:timberCabinet?e.wood:i.cabinet==='steel'?'blackened-steel':'painted-wood',fabric:i.upholstery,linen:'washed-linen',rug:'wool',ceramic:'porcelain',...style.finishMaterials};
}
function variant(style,category,material,color,index,textureOverride){
  const seed=hash(style.id+'/'+category.id+'/'+material),options=texturesForMaterial(material);
  const family=materialFamily(material),ordinal=index+STYLE_FINISH_CATEGORIES.indexOf(category);
  // Retain every already-compatible preset recipe so a catalogue correction
  // does not reshuffle unrelated, valid finishes or their generated swatches.
  const previous=family==='fabric'?fabricTextureIds[ordinal%fabricTextureIds.length]:options[ordinal%options.length].id;
  const texture=textureOverride||(options.some(t=>t.id===previous)?previous:options[ordinal%options.length].id);
  const textureSeed=hash(style.id+'/'+category.id+'/'+material+'/'+texture);
  const nominal=family==='metal'?.40:family==='fabric'?.89:family==='wood'?.61:family==='plaster'?.86:.55;
  return Object.freeze({id:style.id+'/'+category.id,category:category.id,material,color,texture,seed:textureSeed,
    label:`${style.label} · ${materialLabel(material)} · ${MATERIAL_TEXTURES.find(t=>t.id===texture).label}`,
    textureKey:style.id+'/'+category.id+'/'+material+'/'+texture+'/'+textureSeed,
    family,frequency:3+textureSeed%8,fineFrequency:23+(textureSeed>>>4)%43,amplitude:.055+(textureSeed>>>9)%10*.009,
    roughness:Math.min(.98,Math.max(.12,nominal+((seed>>>12)%11-5)*.014)),
    metalness:family==='metal'?(material==='painted-steel'||material==='blackened-steel'?.35:.79):0,
    normalStrength:family==='metal'?.22:family==='fabric'?.42:.48});
}
export function completeStyleFinishes(style,index,usedColors=new Set(),categoryHistory=new Map()){
  if(style.id==='current')return style;
  const materials=baseMaterials(style),finishes={};
  for(const category of STYLE_FINISH_CATEGORIES){
    let color=style.palette[category.pigment]||style.palette.surface;
    if(category.id==='fence')color=shade(color,'#18232b',.22);
    if(category.id==='wall')color=shade(color,'#fff8eb',.23);
    if(category.id==='ceiling')color=shade(color,'#fffaf4',.63);
    if(category.id==='joinery')color=shade(color,'#c8ad80',.13);
    if(category.id==='floor')color=shade(style.palette.wood,'#c5ae87',.16);
    if(category.id==='wetFloor')color=shade(color,'#e4ece7',.18);
    if(category.id==='stone')color=shade(color,'#dedbd0',.19);
    if(category.id==='cabinet')color=shade(color,style.palette.edge,.28);
    if(category.id==='fabric')color=shade(color,style.palette.accent,.09);
    if(category.id==='linen')color=shade(color,'#fff7e7',.47);
    if(category.id==='rug')color=shade(color,style.palette.edge,.36);
    if(category.id==='ceramic')color=shade(color,'#fffff6',.69);
    color=uniqueColor(color,style.id+'/'+category.id,usedColors,categoryHistory,category.id);
    finishes[category.id]=variant(style,category,materials[category.id],color,index,style.finishTextures?.[category.id]);
  }
  const palette=Object.freeze({...style.palette,houseWall:finishes.facade.color,houseRoof:finishes.roof.color,wood:finishes.timber.color,surface:finishes.terrace.color,fabric:finishes.outdoorFabric.color,frame:finishes.metal.color,houseFrame:finishes.frames.color});
  return Object.freeze({...style,palette,swatches:Object.freeze([palette.surface,palette.wood,palette.fabric,palette.accent]),materials:Object.freeze(finishes),materialSignature:style.id});
}
export function customizeStyle(style,overrides){
  if(style.id==='current'||!style.materials)return style;
  const safe=sanitizeCustomMaterials(overrides),materials={...style.materials};
  for(const category of STYLE_FINISH_CATEGORIES){
    const change=safe[category.id];if(!change)continue;
    const old=materials[category.id],material=change.material||old.material,texture=change.texture||((material===old.material)?old.texture:texturesForMaterial(material)[0].id);
    materials[category.id]=variant(style,category,material,change.color||old.color,0,texture);
  }
  const palette=Object.freeze({...style.palette,houseWall:materials.facade.color,houseRoof:materials.roof.color,wood:materials.timber.color,surface:materials.terrace.color,fabric:materials.outdoorFabric.color,frame:materials.metal.color,houseFrame:materials.frames.color});
  return Object.freeze({...style,isCustom:true,label:`Custom · ${style.label}`,palette,swatches:Object.freeze([palette.surface,palette.wood,palette.fabric,palette.accent]),materials:Object.freeze(materials),materialSignature:style.id+'/'+JSON.stringify(safe)});
}
export const getStyleFinish=(style,category)=>style?.materials?.[category]||null;
export function finishUniqueness(styles){
  const duplicateColors=[],duplicateRecipes=[],duplicateTextures=[];
  const colors=new Map(),recipes=new Map(),textures=new Map();
  for(const style of styles.filter(s=>s.id!=='current'))for(const category of STYLE_FINISH_CATEGORIES){
    const finish=getStyleFinish(style,category.id);if(!finish)continue;
    for(const [map,key,duplicates]of [[colors,finish.color,duplicateColors],[recipes,JSON.stringify([finish.material,finish.texture,finish.frequency,finish.fineFrequency,finish.amplitude,finish.roughness]),duplicateRecipes],[textures,finish.textureKey,duplicateTextures]]){
      if(map.has(key))duplicates.push([map.get(key),finish.id]);else map.set(key,finish.id);
    }
  }
  return {categories:STYLE_FINISH_CATEGORIES.length,presets:styles.filter(s=>s.id!=='current').length,duplicateColors,duplicateRecipes,duplicateTextures};
}
