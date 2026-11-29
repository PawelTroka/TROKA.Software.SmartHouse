import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import * as THREE from '../vendor/three.module.js';
import {DESIGN_STYLES,getDesignStyle} from '../src/design-styles.js';
import {STYLE_FINISH_CATEGORIES,MIN_CATEGORY_COLOR_DISTANCE,finishColorDistance,finishUniqueness,sanitizeCustomMaterials,getStyleFinish} from '../src/style-finishes.js';
import {createFinishVariantPixels} from '../src/style-texture-variants.js';
import {calibratePhotographicTint} from '../src/material-assets.js';
import {applyExteriorSurface} from '../src/exterior-materials.js';
import {encodeState,decodeState,DEFAULTS} from '../src/state.js';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

test('every curated category has a distinct actual pigment, finish and fabrication texture',()=>{
  const result=finishUniqueness(DESIGN_STYLES);
  assert.equal(result.presets,34);assert.equal(result.categories,19);
  for(const category of STYLE_FINISH_CATEGORIES){
    const colors=DESIGN_STYLES.filter(s=>s.id!=='current').map(s=>getStyleFinish(s,category.id).color);
    for(let i=0;i<colors.length;i++)for(let j=0;j<i;j++)assert.ok(finishColorDistance(colors[i],colors[j])>=MIN_CATEGORY_COLOR_DISTANCE,category.id+' must have perceptually separated preset colours');
  }
  assert.deepEqual(result.duplicateColors,[]);assert.deepEqual(result.duplicateRecipes,[]);assert.deepEqual(result.duplicateTextures,[]);
  for(const channel of ['diffuse','nor_gl','rough']){
    const signatures=new Map();
    for(const style of DESIGN_STYLES.filter(s=>s.id!=='current'))for(const category of STYLE_FINISH_CATEGORIES){
      const finish=getStyleFinish(style,category.id),pixels=createFinishVariantPixels(null,0,0,finish,channel,32);
      const signature=digest(pixels.data);
      assert.ok(!signatures.has(signature),`${channel}: ${finish.id} duplicates ${signatures.get(signature)}`);
      signatures.set(signature,finish.id);
      assert.ok(pixels.data.some((v,i)=>i%4!==3&&v!==pixels.data[i%4]),finish.id+' must contain actual surface variation');
    }
  }
});

test('custom material, colour and texture overrides survive saved/share state without changing base architecture',()=>{
  const customMaterials={facade:{material:'travertine',color:'#a1b2c3',texture:'split-strata'},fence:{material:'blackened-steel',color:'#223344',texture:'hammered'},fabric:{material:'velvet',color:'#526e81',texture:'velour'}};
  const state={...DEFAULTS,designStyle:'hidden-bali',customStyleEnabled:true,customMaterials};
  const restored=decodeState(encodeState(state));assert.equal(restored.designStyle,'hidden-bali');assert.equal(restored.customStyleEnabled,true);assert.deepEqual(restored.customMaterials,customMaterials);
  const style=getDesignStyle(restored),base=getDesignStyle('hidden-bali');
  assert.equal(style.id,'hidden-bali');assert.equal(style.isCustom,true);assert.equal(style.renovation,base.renovation);assert.equal(style.recipe,base.recipe);
  assert.deepEqual(getStyleFinish(style,'facade').material,'travertine');assert.equal(getStyleFinish(style,'facade').color,'#a1b2c3');
  assert.equal(getStyleFinish(style,'fence').texture,'hammered');assert.equal(getStyleFinish(style,'roof'),getStyleFinish(base,'roof'));
  assert.notEqual(style.materialSignature,base.materialSignature);assert.equal(getDesignStyle({...restored,customStyleEnabled:false}),base);
});

test('curated textiles retain their physical construction while custom textures remain independent',()=>{
  for(const style of DESIGN_STYLES)for(const finish of Object.values(style.materials||{})){
    if(finish.family!=='fabric')continue;
    const identity=finish.id+' · '+finish.material;
    if(['leather','vinyl'].includes(finish.material))assert.ok(['grained','satin'].includes(finish.texture),identity);
    else if(finish.material==='velvet')assert.equal(finish.texture,'velour',identity);
    else if(finish.material==='boucle')assert.equal(finish.texture,'looped',identity);
    else{
      assert.notEqual(finish.texture,'grained',identity+' must not use a leather surface');
      if(finish.material!=='wool')assert.notEqual(finish.texture,'velour',identity+' must retain its woven surface');
    }
  }
  assert.equal(getStyleFinish(getDesignStyle('hidden-bali'),'outdoorFabric').texture,'basket-weave');
  const custom=getDesignStyle({designStyle:'hidden-bali',customStyleEnabled:true,customMaterials:{outdoorFabric:{material:'woven',texture:'grained'}}});
  assert.equal(getStyleFinish(custom,'outdoorFabric').texture,'grained','An explicit custom texture remains the user’s independent choice');
});

test('custom finish sanitizer permits only known categories, valid materials, colours and texture options',()=>{
  const invalid={facade:{material:'<script>',color:'red',texture:'fetch-me'},roof:{material:'standing-seam',color:'#AaBbCc',texture:'fine-brush',url:'https://evil.invalid'},fence:{material:'wood',color:'#fff'},anything:{color:'#000000'}};
  assert.deepEqual(sanitizeCustomMaterials(invalid),{roof:{material:'standing-seam',color:'#aabbcc',texture:'fine-brush'}});
  assert.deepEqual(sanitizeCustomMaterials([]),{});assert.deepEqual(sanitizeCustomMaterials(null),{});
});

test('the exterior renderer applies selected custom colour and real PBR channels including the fence',()=>{
  const settings={designStyle:'hidden-bali',customStyleEnabled:true,customMaterials:{fence:{material:'blackened-steel',color:'#223344',texture:'hammered'},facade:{material:'travertine',color:'#b49c71',texture:'pitted'}}};
  const style=getDesignStyle(settings),materials=[];
  try{
    for(const [role,category]of [['fence','fence'],['wall','facade']]){
      const material=new THREE.MeshStandardMaterial();materials.push(material);applyExteriorSurface(material,style,role);
      assert.equal('#'+material.color.getHexString(),settings.customMaterials[category].color);
      assert.equal(material.userData.styleFinish.texture,settings.customMaterials[category].texture);
      assert.ok(material.map&&material.normalMap&&material.roughnessMap);assert.equal(material.map.colorSpace,THREE.SRGBColorSpace);assert.equal(material.normalMap.colorSpace,THREE.NoColorSpace);
      const changed=getDesignStyle({...settings,customMaterials:{...settings.customMaterials,[category]:{...settings.customMaterials[category],texture:'satin'}}});
      const second=new THREE.MeshStandardMaterial();materials.push(second);applyExteriorSurface(second,changed,role);
      assert.notEqual(digest(material.map.image.data),digest(second.map.image.data));assert.notEqual(digest(material.normalMap.image.data),digest(second.normalMap.image.data));
    }
  }finally{for(const material of materials)material.dispose();}
});

test('photographic variants preserve distinct real material pigments instead of clipping pale colours together',()=>{
  for(const style of DESIGN_STYLES.filter(s=>s.materials))for(const category of STYLE_FINISH_CATEGORIES){
    const variant=getStyleFinish(style,category.id),material=new THREE.MeshStandardMaterial({color:variant.color}),original=material.color.toArray();
    calibratePhotographicTint(material,'plaster-fine',{colorMode:'palette',variant});
    assert.deepEqual(material.color.toArray(),original,variant.id);
    assert.equal('#'+material.color.getHexString(),variant.color);material.dispose();
  }
});
