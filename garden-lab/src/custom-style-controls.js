import {DESIGN_STYLES,getDesignStyle} from './design-styles.js?v=1.45.0';
import {STYLE_FINISH_CATEGORIES,MATERIAL_TEXTURES,sanitizeCustomMaterials,getStyleFinish,materialLabel,texturesForMaterial} from './style-finishes.js?v=1.45.0';
const el=(tag,text,className)=>{const node=document.createElement(tag);if(text)node.textContent=text;if(className)node.className=className;return node;};
function option(select,value,label){const node=el('option',label);node.value=value;select.append(node);}
function labeledInput(label,input){const node=el('label');node.append(el('span',label),input);return node;}
/** A sparse finish override leaves the selected base architecture intact. */
export function createCustomStyleControls({host,getSettings,onChange}){
  const launch=el('button','Customize this style','button custom-style-launch');launch.type='button';launch.id='custom-style-open';
  const panel=el('section',null,'custom-style-editor');panel.id='custom-style-editor';panel.setAttribute('aria-label','Custom renovation style');panel.hidden=true;
  const heading=el('div',null,'custom-style-heading');heading.append(el('h3','Your custom renovation'),el('p','Choose a base design for the architecture and furniture, then set the material, colour and texture of each finish. Your choices are included in saved designs and share links.'));
  const base=el('select');base.id='custom-style-base';for(const style of DESIGN_STYLES.filter(s=>s.id!=='current'))option(base,style.id,style.label);
  const reset=el('button','Restore base finishes','button');reset.type='button';reset.id='custom-style-reset';
  const top=el('div',null,'custom-style-top');top.append(labeledInput('Base architecture and furniture',base),reset);
  const rows=new Map(),groups=[];
  for(const name of ['Exterior','Interior']){
    const group=el('details',null,'custom-finish-group');group.open=name==='Exterior';group.append(el('summary',name+' finishes'));
    const list=el('div',null,'custom-finish-list');
    for(const category of STYLE_FINISH_CATEGORIES.filter(c=>c.group===name)){
      const row=el('div',null,'custom-finish-row');row.dataset.finishCategory=category.id;
      const swatch=el('span',null,'custom-finish-swatch');swatch.setAttribute('aria-hidden','true');
      const title=el('div',null,'custom-finish-name');title.append(swatch,el('strong',category.label));
      const material=el('select');material.id='custom-'+category.id+'-material';material.setAttribute('aria-label',category.label+' material');
      for(const value of category.materials)option(material,value,materialLabel(value));
      const color=el('input');color.type='color';color.id='custom-'+category.id+'-color';color.setAttribute('aria-label',category.label+' colour');
      const hex=el('output');hex.htmlFor=color.id;hex.className='custom-finish-hex';
      const colorBox=el('div',null,'custom-colour-field');colorBox.append(color,hex);
      const texture=el('select');texture.id='custom-'+category.id+'-texture';texture.setAttribute('aria-label',category.label+' texture');
      for(const value of MATERIAL_TEXTURES)option(texture,value.id,value.label);
      const clear=el('button','Reset','custom-finish-reset');clear.type='button';clear.setAttribute('aria-label','Reset '+category.label.toLowerCase());
      row.append(title,labeledInput('Material',material),labeledInput('Colour',colorBox),labeledInput('Texture',texture),clear);list.append(row);
      const change=(key,value)=>{
        const settings=getSettings(),overrides=sanitizeCustomMaterials(settings.customMaterials),old=overrides[category.id]||{};
        overrides[category.id]={...old,[key]:value};
        if(key==='material')overrides[category.id].texture=texturesForMaterial(value)[0].id;
        onChange({customStyleEnabled:true,customMaterials:overrides});
      };
      material.addEventListener('change',()=>change('material',material.value));
      color.addEventListener('change',()=>change('color',color.value));
      texture.addEventListener('change',()=>change('texture',texture.value));
      clear.addEventListener('click',()=>{const overrides=sanitizeCustomMaterials(getSettings().customMaterials);delete overrides[category.id];onChange({customMaterials:overrides});});
      rows.set(category.id,{material,color,hex,texture,clear,swatch});
    }
    group.append(list);groups.push(group);
  }
  panel.append(heading,top,...groups,el('p','Glazing, water, appliances, plants and neighbouring buildings keep their functional or observed materials.','custom-finish-note'));
  host.append(launch,panel);
  launch.addEventListener('click',()=>{const s=getSettings();onChange({designStyle:s.designStyle==='current'?'hidden-bali':s.designStyle,customStyleEnabled:true});panel.scrollIntoView({block:'nearest',behavior:'smooth'});});
  base.addEventListener('change',()=>onChange({designStyle:base.value,customStyleEnabled:true}));
  reset.addEventListener('click',()=>onChange({customMaterials:{}}));
  function sync(){
    const settings=getSettings(),style=getDesignStyle(settings),active=settings.customStyleEnabled===true&&style.id!=='current';
    panel.hidden=!active;launch.hidden=active;base.value=style.id;
    if(!active)return;
    const safe=sanitizeCustomMaterials(settings.customMaterials);reset.disabled=!Object.keys(safe).length;
    for(const [id,row]of rows){
      const finish=getStyleFinish(style,id);if(!finish)continue;
      row.material.value=finish.material;row.color.value=finish.color;row.hex.textContent=finish.color.toUpperCase();row.texture.value=finish.texture;
      row.clear.disabled=!safe[id];row.swatch.style.backgroundColor=finish.color;row.swatch.title=materialLabel(finish.material)+' · '+finish.color;
      row.material.closest('.custom-finish-row').dataset.overridden=String(Boolean(safe[id]));
    }
  }
  return {sync,panel,launch};
}
