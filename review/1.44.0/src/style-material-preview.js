import * as THREE from '../vendor/three.module.js';
import {photographicReflectance} from './material-assets.js?v=1.44.0';
import {createFinishVariantPixels,normalizeVariantPhotograph} from './style-texture-variants.js?v=1.44.0';
import {exteriorSurfacePixels} from './exterior-materials.js?v=1.44.0';
const toLinear=n=>{n/=255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;};
const toSrgb=n=>Math.round(255*Math.max(0,Math.min(1,n<=.0031308?n*12.92:1.055*n**(1/2.4)-.055)));
/** Custom choices cannot use a cached preset thumbnail. Build the same diffuse
 * variant from its photographed substrate and chosen pigment after image load. */
export function paintCustomMaterialPreview(picture,sample){
  const finish=sample.variant;if(!finish)return;
  picture.src='data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160"><path fill="${finish.color}" d="M0 0h160v160H0z"/></svg>`);
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;const ctx=canvas.getContext('2d',{willReadFrequently:true});
  function paint(source,photographic){
    const pixels=createFinishVariantPixels(photographic?normalizeVariantPhotograph(source):source,256,256,finish,'diffuse'),color=new THREE.Color(finish.color).toArray(),rgba=ctx.createImageData(256,256);
    for(let i=0;i<pixels.data.length;i+=4){for(let c=0;c<3;c++)rgba.data[i+c]=toSrgb(toLinear(pixels.data[i+c])*color[c]);rgba.data[i+3]=255;}
    ctx.putImageData(rgba,0,0);picture.src=canvas.toDataURL('image/jpeg',.85);
  }
  if(sample.proceduralBond||!sample.url){paint(exteriorSurfacePixels(finish.material,256,{seams:sample.role!=='wood'}).color,false);return;}
  const image=new Image();image.onload=()=>{
    ctx.drawImage(image,0,0,256,256);const data=ctx.getImageData(0,0,256,256).data,rgb=[0,0,0],reflectance=[0,0,0];
    for(let i=0;i<data.length;i+=4){for(let c=0;c<3;c++)rgb[c]=toLinear(data[i+c]);photographicReflectance(rgb,sample,reflectance,'palette');for(let c=0;c<3;c++)data[i+c]=toSrgb(reflectance[c]);}
    paint(data,true);
  };image.src=sample.url;
}
