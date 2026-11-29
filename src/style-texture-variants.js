// Pure, deterministic fabrication textures. The photographic substrate remains
// visible; tooling/weave/grain changes alter diffuse, normal AND roughness maps.
// Each recipe uses periodic fields so edges stay seamless. Colour is supplied
// by the material and is not baked into normal/roughness channels.
const tau=Math.PI*2,clamp=(v,a=0,b=255)=>Math.max(a,Math.min(b,v));
const fract=v=>v-Math.floor(v);
const photographicLift=Uint8Array.from({length:256},(_,value)=>{
  const c=value/255,linear=c<=.04045?c/12.92:((c+.055)/1.055)**2.4,relative=Math.min(1,linear/.8);
  return Math.round(255*(relative<=.0031308?relative*12.92:1.055*relative**(1/2.4)-.055));
});
// Put the bounded relative reflectance in the map so the actual material can
// retain its exact authored pigment, including distinct near-white paints.
export function normalizeVariantPhotograph(pixels){
  const result=new Uint8ClampedArray(pixels.length);
  for(let i=0;i<pixels.length;i++)result[i]=i%4===3?255:photographicLift[pixels[i]];
  return result;
}

function relief(u,v,spec){
  const f=spec.frequency,k=spec.fineFrequency,p=(spec.seed%997)/997*tau;
  const swirl=Math.sin(tau*(u*2+v*3)+p),grain=Math.sin(tau*(v*k+.16*swirl)+p);
  const fine=Math.cos(tau*(u*(k+4)+v*(k-2))+p)*.17;
  switch(spec.texture){
    case 'fine-grain':return grain*.36+fine;
    case 'ribbon-grain':return Math.sin(tau*(v*f+.30*Math.sin(u*tau*3+p)))*.72+grain*.12;
    case 'brushed-grain':return Math.pow((grain+1)/2,4)*1.3-.45+fine;
    case 'cross-grain':return Math.sin(tau*(u*f+v*(f+1))+.22*swirl)*.62+grain*.16;
    case 'honed-veins':return Math.sin(tau*(v*f+.27*Math.sin(u*tau*2+p)))*.55+fine*.2;
    case 'mineral-clouds':return Math.sin(tau*(u*f+v*(f-1))+p)*Math.cos(tau*(v*3-u*2)+p)*.75+fine;
    case 'split-strata':return Math.tanh(3*Math.sin(v*f*tau+.9*Math.sin(u*tau*2+p)))*.67+grain*.13;
    case 'pitted':return Math.pow((Math.sin(tau*u*k+p)*Math.cos(tau*v*(k+2))+1)/2,14)*-1.4+.18+fine;
    case 'fine-plaster':return Math.sin(tau*u*k+p)*Math.sin(tau*v*(k-2))*.43+fine;
    case 'trowelled':return Math.sin(tau*(u*f+v*(f-1))+.45*swirl)*.63+fine*.4;
    case 'raked':return Math.cos(tau*v*f+p)*.72+grain*.09;
    case 'aggregate':return Math.pow((Math.cos(u*k*tau+p)*Math.sin(v*(k-4)*tau)+1)/2,5)*1.2-.2+fine;
    case 'plain-weave':return (Math.cos(tau*u*k+p)+Math.cos(tau*v*k))*.34;
    case 'basket-weave':return Math.cos(tau*u*f+p)*Math.cos(tau*v*f)*.60+(Math.cos(tau*u*k)+Math.cos(tau*v*k))*.12;
    case 'twill-weave':return Math.sin(tau*(u*k-v*k)+p)*.57+(Math.cos(tau*u*(k+1))+Math.cos(tau*v*(k+1)))*.11;
    case 'slub-weave':return Math.cos(tau*v*k+.32*Math.sin(u*tau*f+p))*.40+Math.sin(tau*u*f+p)*.25;
    case 'looped':return Math.sin(tau*u*k+p)*Math.cos(tau*v*(k+2)+.6*Math.sin(u*tau*f))*.68;
    case 'fine-brush':return Math.sin(tau*v*k+p)*.25+Math.sin(tau*v*(k+8))*.17;
    case 'bead-blast':return Math.sin(tau*u*k+p)*Math.cos(tau*v*(k+2))*.31+fine*.5;
    case 'hammered':return Math.cos(tau*u*f+p)*Math.cos(tau*v*(f+1))*.58+fine*.25;
    case 'powder-coat':return Math.sin(tau*u*k+p)*Math.sin(tau*v*(k+4))*.22+fine*.3;
    case 'satin':return Math.sin(tau*v*k+p)*.10+fine*.20;
    case 'fluted':return Math.cos(tau*u*f+p)*.80+fine*.08;
    case 'velour':return Math.sin(tau*v*f+p)*.24+fine*.30;
    case 'grained':return Math.sin(tau*u*(k-3)+.5*swirl+p)*Math.sin(tau*v*k)*.34+fine*.4;
    default:return fine;
  }
}
function sample(pixels,width,height,u,v,out){
  if(!pixels){out[0]=out[1]=out[2]=231;out[3]=255;return out;}
  const x=fract(u)*width,y=fract(v)*height,x0=Math.floor(x),y0=Math.floor(y),fx=x-x0,fy=y-y0;
  for(let c=0;c<3;c++){
    const a=pixels[(y0*width+x0)*4+c],b=pixels[(y0*width+(x0+1)%width)*4+c],
      d=pixels[(((y0+1)%height)*width+x0)*4+c],e=pixels[(((y0+1)%height)*width+(x0+1)%width)*4+c];
    out[c]=(a*(1-fx)+b*fx)*(1-fy)+(d*(1-fx)+e*fx)*fy;
  }
  out[3]=255;return out;
}
export function createFinishVariantPixels(pixels,width,height,spec,channel='diffuse',size=256){
  size=Math.max(16,Math.min(512,Math.round(size)));const output=new Uint8ClampedArray(size*size*4),rgb=[0,0,0,255];
  const sx=((spec.seed>>>4)%67)/67,sy=((spec.seed>>>11)%71)/71,epsilon=1/size;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const u=x/size,v=y/size,h=relief(u,v,spec),warp=.008*Math.sin(tau*(u*2+v*3)+sx),index=(y*size+x)*4;
    sample(pixels,width,height,u+sx+warp,v+sy+warp*.33,rgb);
    if(channel==='nor_gl'){
      const dx=relief(u+epsilon,v,spec)-relief(u-epsilon,v,spec),dy=relief(u,v+epsilon,spec)-relief(u,v-epsilon,spec);
      const nx=(pixels?(rgb[0]/127.5-1)*.72:0)-dx*spec.amplitude*2,ny=(pixels?(rgb[1]/127.5-1)*.72:0)-dy*spec.amplitude*2,nz=pixels?Math.max(.2,rgb[2]/127.5-1):1,length=Math.hypot(nx,ny,nz);
      output.set([nx,ny,nz].map(n=>Math.round((n/length*.5+.5)*255)).concat(255),index);
    }else if(channel==='rough'){
      const value=clamp((pixels?rgb[0]:224)*(1+h*spec.amplitude*.6),70,255);output.set([value,value,value,255],index);
    }else{
      const factor=1+h*spec.amplitude;
      output.set(rgb.slice(0,3).map(n=>Math.round(clamp(n*factor,0,250))).concat(255),index);
    }
  }
  return {width:size,height:size,data:output};
}
