/** Owner's terrace arrangement, in site metres. Left/right are viewed from
 * the living room towards the garden: high x is left, low x is right. */
const overlaps=(a,b,gap=0)=>a.x<b.x+b.width+gap&&a.x+a.width+gap>b.x&&a.y<b.y+b.length+gap&&a.y+a.length+gap>b.y;
export function terraceLivingLayout({terrace,rear,depth,tub,supports=[],cover=null}){
  const {x,width}=terrace,y=rear,threshold=Math.min(.78,Math.max(.35,tub.y0-y-.05)),edge=.26;
  const clearances=[
    {id:'threshold-route',x,y,width,length:threshold},
    {id:'garden-edge-route',x,y:y+depth-threshold,width,length:threshold},
    {id:'spa-access',x:tub.x0-.60,y:tub.y0-.60,width:tub.width+1.20,length:tub.length+1.20},
    {id:'spa-right-route',x:tub.x0-.82,y,width:.82,length:depth},
    {id:'spa-left-route',x:tub.x1,y,width:.82,length:depth},
    ...supports.map(s=>({id:s.id,x:s.x0-.08,y:s.y0-.08,width:s.x1-s.x0+.16,length:s.y1-s.y0+.16})),
  ];
  if(cover)clearances.push({id:'jacuzzi-cover-parking',...cover.parkedBounds});
  const by=y+threshold+.06,length=Math.max(0,depth-2*threshold-.12);
  const right={id:'right',x:x+edge,y:by,width:Math.max(0,tub.x0-.82-.08-(x+edge)),length};
  const lx=Math.max(tub.x1+.82+.08,cover?cover.parkedBounds.x+cover.parkedBounds.width+.12:0);
  const left={id:'left',x:lx,y:by,width:Math.max(0,x+width-edge-lx),length};
  const items=[],warnings=[];
  const add=p=>{
    if(p.width<.3||p.length<.3||clearances.some(c=>overlaps(p,c))||items.some(q=>overlaps(p,q,.08)))return false;
    items.push(p);return true;
  };
  const chaiseWidth=.78,chaiseLength=2.0,gap=.28;
  const count=left.width>=2*chaiseWidth+gap?2:left.width>=chaiseWidth?1:0;
  if(left.length>=chaiseLength){
    const total=count*chaiseWidth+Math.max(0,count-1)*gap,start=left.x+left.width-total;
    for(let i=0;i<count;i++)add({id:`terrace-left-sunbed-${i+1}`,kind:'lounger',x:start+i*(chaiseWidth+gap),y:by,
      width:chaiseWidth,length:chaiseLength,back:'north',side:'left',headAligned:true});
  }
  if(right.width>=1.80&&right.length>=2.10){
    add({id:'terrace-right-dining',kind:'dining',x:right.x,y:by,width:Math.min(3.18,right.width),length:Math.min(2.30,right.length),
      seats:right.width>=2.60?6:4,side:'right',terraceDining:true});
  }
  const beds=items.filter(p=>p.kind==='lounger'),dining=items.find(p=>p.kind==='dining');
  if(beds.length<2)warnings.push('Two terrace sunbeds need the full-width renovation terrace; the smaller selected deck keeps only furniture that fits clear of routes, columns and the cover cassette.');
  if(!dining)warnings.push('The selected terrace dimensions leave insufficient room for the right-hand dining setting and its chairs.');
  return {items,clearances,bays:[right,left],centerpiece:true,recipe:'left-sunbeds-right-dining',warnings,
    seating:{sunbeds:beds.length,diningSeats:dining?.seats||0},
    viewpoints:{...(dining?{dining:{x:dining.x+dining.width/2,y:dining.y+dining.length/2,eyeHeight:1.20}}:{}),
      ...(beds.length?{sunbeds:{x:beds.reduce((n,b)=>n+b.x+b.width/2,0)/beds.length,y:by+.42,eyeHeight:.85}}:{})},
    note:'Left/right are seen from the living room looking into the garden. Routes and spa maintenance access stay open; the exposed right-hand lawn remains unfurnished.'};
}

/** Four physical devices, with no claims of simulated sound or waterproofing.
 * The post pair aims at jacuzzi listeners; the overhead pair faces downward. */
export function terraceAudioLayout(cover,tub,enabled=true){
  if(!enabled||!cover?.enabled||cover.supports.length!==2||!tub)return {enabled:false,speakers:[],note:'Select the supported terrace cover to add the outdoor audio zone.'};
  const target=[(tub.x0+tub.x1)/2,(tub.y0+tub.y1)/2,tub.z+.70],speakers=[],warnings=[];
  const h=Math.min(2.12,cover.clearBelow-.35);
  for(const [i,p]of cover.supports.entries()){
    const anchor=[(p.x0+p.x1)/2,(p.y0+p.y1)/2,cover.floorZ+h],delta=[target[0]-anchor[0],target[1]-anchor[1]],len=Math.hypot(...delta)||1;
    const position=[anchor[0]+delta[0]/len*.20,anchor[1]+delta[1]/len*.20,anchor[2]];
    speakers.push({id:`terrace-post-speaker-${i+1}`,kind:'post',label:`Jacuzzi speaker ${i+1}`,supportId:p.id,anchor,position,target:target.slice(),width:.20,height:.32,depth:.17});
  }
  const b=cover.bounds,radius=.115,margin=radius+.04;
  if(b&&b.x1-b.x0>4*margin&&b.y1-b.y0>2*margin){
    const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
    const z=cover.undersideZ-.028;
    // The actual rim/grille extends 14 mm above and 19 mm below this centre.
    // Reserve its full footprint plus 40 mm around any opaque member crossing
    // that height, including the balcony beam and dropped canopy fascias.
    const solids=(cover.boxes||[]).filter(s=>s.opaque!==false&&s.z0<z+.014&&s.z1>z-.019);
    const clear=(x,y)=>x>=b.x0+margin-1e-8&&x<=b.x1-margin+1e-8&&y>=b.y0+margin-1e-8&&y<=b.y1-margin+1e-8&&
      solids.every(s=>x+margin<=s.x0+1e-8||x-margin>=s.x1-1e-8||y+margin<=s.y0+1e-8||y-margin>=s.y1-1e-8);
    const place=side=>{
      const x=clamp(target[0]+side*.66,b.x0+margin,b.x1-margin),y=clamp(target[1],b.y0+margin,b.y1-margin);
      if(clear(x,y))return [x,y]; // Preserve the normal full-depth layout exactly.
      const xs=[x,b.x0+margin,b.x1-margin,...solids.flatMap(s=>[s.x0-margin,s.x1+margin])];
      const ys=[y,b.y0+margin,b.y1-margin,...solids.flatMap(s=>[s.y0-margin,s.y1+margin])];
      let best=null,distance=Infinity;
      for(const px of xs)for(const py of ys){
        const score=(px-x)**2+(py-y)**2;
        if(score<distance&&clear(px,py)){best=[px,py];distance=score;}
      }
      return best;
    };
    const positions=[-1,1].map(place);
    if(positions.every(Boolean))for(const [i,[x,y]]of positions.entries()){
      const side=i===0?-1:1;
      speakers.push({id:`terrace-overhead-${side<0?'right':'left'}`,kind:'overhead',label:'Terrace overhead speaker',
        position:[x,y,z],target:[x,y,tub.z],radius});
    }else warnings.push('The roof members leave insufficient clear space for the overhead pair; only the column speakers are shown.');
    if(tub.x0<b.x0||tub.x1>b.x1||tub.y0<b.y0||tub.y1>b.y1)warnings.push('The selected roof does not cover the whole jacuzzi. Overhead speakers stay within its footprint; the column pair remains aimed at the spa.');
  }else warnings.push('The selected roof is too small for the overhead pair; only the column speakers are shown.');
  return {enabled:true,speakers,warnings,zone:'Separate terrace / jacuzzi zone',note:'Column and overhead speakers are a placement concept. Select outdoor-rated equipment, concealed cable routes and electrical protection for the spa environment; acoustic coverage is not simulated.'};
}
