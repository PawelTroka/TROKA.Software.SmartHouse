/** Owner-selected 1.43 equipment and social furniture. The earlier cinema
 * generator remains unchanged for archived <=38 scenarios. Metres throughout. */
const rad=d=>d*Math.PI/180,deg=r=>r*180/Math.PI,round=n=>Math.round(n*1e6)/1e6;
export const OWNER_CINEMA_EQUIPMENT=Object.freeze({
  receiver:{name:'Denon AVR-X6500H · black',width:.434,height:.167,depth:.379,amplifiedChannels:11,finish:'black',url:'https://www.denon.com/en-us/product/archive-av-receivers/avrx6500h/137237-01-00-101.html'},
  front:{name:'DALI OBERON 7 · White',width:.200,height:1.015,depth:.340,finish:'white',url:'https://www.dali-speakers.com/media/5320/oberon-manual.pdf'},
  center:{name:'DALI OBERON VOKAL · White',width:.441,height:.161,depth:.295,finish:'white',url:'https://www.dali-speakers.com/media/5320/oberon-manual.pdf'},
  surround:{name:'DALI OBERON ON-WALL · White',width:.245,height:.385,depth:.120,finish:'white',url:'https://www.dali-speakers.com/media/5320/oberon-manual.pdf'},
  height:{name:'SVS Prime Elevation · Piano Gloss White',width:.138176,height:.23495,depth:.228092,finish:'white',url:'https://www.svsound.com/products/prime-elevation'},
  sub:{name:'DALI SUB E-12 F · White',width:.339,height:.385,depth:.391,finish:'white',url:'https://www.dali-speakers.com/en/products/subwoofers/sub-e-12-f/',specificationUrl:'https://www.dali-speakers.com/media/7229/dali_gesamtuebersicht_05-2021.pdf#page=61',dimensionBasis:'2021 manufacturer catalogue; verify dimensions of the owned production revision'},
  xbox:{name:'Xbox Series X · black',width:.151,height:.301,depth:.151,finish:'black',url:'https://www.xbox.com/pl-pl/consoles/xbox-series-x'},
  shield:{name:'NVIDIA SHIELD TV Pro · black',width:.159,height:.02593,depth:.098,finish:'black',url:'https://www.nvidia.com/en-eu/shield/shield-tv-pro/'},
});
function angles(l,x,z,h){const dx=x-l.x,dz=z-l.z,[fx,fz]=l.forward,fw=dx*fx+dz*fz,right=-dx*fz+dz*fx;return {azimuthDegrees:round(deg(Math.atan2(right,fw))),elevationDegrees:round(deg(Math.atan2(h-l.earHeight,Math.hypot(dx,dz)))),sagittalDegrees:round(deg(Math.atan2(h-l.earHeight,fw))),distance:round(Math.hypot(dx,dz,h-l.earHeight))};}
const point=(l,f,r)=>[l.x+l.forward[0]*f-l.forward[1]*r,l.z+l.forward[1]*f+l.forward[0]*r];
function speaker(l,channel,x,z,productKey,mounting,normal,height,extra={}){
  const p=OWNER_CINEMA_EQUIPMENT[productKey],stand=mounting==='backed-stand',ceiling=productKey==='height';
  const dx=l.x-x,dz=l.z-z,len=Math.hypot(dx,dz)||1,aim=[dx/len,dz/len];normal=normal||aim;
  const w=ceiling?.38:stand?.34:p.width,d=ceiling?.38:stand?.32:p.depth;
  return {id:'cinema-'+channel.toLowerCase(),kind:productKey==='sub'?'cinemaSub':'cinemaSpeaker',label:channel+' · '+p.name,roomId:'lounge',
    x:round(x),z:round(z),width:round(Math.abs(normal[1])*w+Math.abs(normal[0])*d),depth:round(Math.abs(normal[0])*w+Math.abs(normal[1])*d),height:p.height,
    rotation:0,fixedLayout:true,productKey,product:{...p},channel,layer:ceiling?'overhead':productKey==='sub'?'subwoofer':'ear-level',
    mounting,mountHeight:height,mountNormal:normal,front:normal,aimDirection:aim,aimAt:[l.x,l.earHeight,l.z],
    wallMounted:['wall','joinery','console','ceiling-bracket'].includes(mounting),ceilingMounted:ceiling,
    ...angles(l,x,z,height),...extra};
}
/** Full mounted envelope plus installation margin must miss every aperture. */
export function ownerMountIsSolid(plan,f){
  const wall=plan.walls.find(w=>w.id===f.wallId);if(!wall)return false;
  const dx=wall.b[0]-wall.a[0],dz=wall.b[1]-wall.a[1],len=Math.hypot(dx,dz),t=((f.x-wall.a[0])*dx+(f.z-wall.a[1])*dz)/len;
  const half=f.product.width/2+.05,bottom=f.mountHeight-f.height/2,top=f.mountHeight+f.height/2;
  return t-half>=0&&t+half<=len&&bottom>=.1&&top<=wall.height-.05&&!wall.openings.some(o=>t+half>o.offset&&t-half<o.offset+o.width&&top+.05>(o.sill||0)&&bottom-.05<(o.sill||0)+o.height);
}
function socialFurniture(cinema,extended){
  const b=cinema.id==='left-media',d=cinema.id==='crosswall-media',c=cinema.id==='garden-salon';
  // Four forward seats + two on each return. This is eight social seats;
  // only the four back-row places face the screen directly.
  const front=c?[0,-1]:cinema.listener.forward,span=d||c?3.20:3.50,run=2.20;
  const center=d?[8.35,2.38]:c?[8.35,2.85]:b?[2.60,2.75]:[8.20,2.75];
  const sofa={id:'sofa',kind:'sofa',label:'Eight-place modular sofa · 4 forward + 4 return seats',roomId:'lounge',x:center[0],z:center[1],width:Math.abs(front[1])>.5?span:run,depth:Math.abs(front[1])>.5?run:span,rotation:0,front,
    ownerEightSeat:true,seats:8,forwardSeats:4,returnSeats:4,seatSpan:span,seatRun:run,minimumSeatWidth:.65,fixedLayout:true,
    approach:d?[6.15,2.38]:b?[4.35,2.75]:[6.20,2.75]};
  const yaw=Math.atan2(front[0],front[1]),co=Math.cos(yaw),si=Math.sin(yaw);
  sofa.collisionBoxes=[[0,-run/2+.425,span,.85],[-span/2+.425,.425,.85,run-.85],[span/2-.425,.425,.85,run-.85]].map(([x,z,w,de])=>({x:round(sofa.x+x*co+z*si),z:round(sofa.z-x*si+z*co),width:round(Math.abs(co)*w+Math.abs(si)*de),depth:round(Math.abs(si)*w+Math.abs(co)*de)}));
  const table={id:'table',kind:'diningTable',label:extended?'Extended dining · 14 places':'Extendable dining · 8 places / 14 extended',roomId:'dining',x:b?(extended?7.53:8.03):2.98,z:2.65,width:extended?3.60:2.70,depth:1.04,rotation:0,fixedLayout:true,seats:extended?14:8,
    extension:{enabled:true,extended,closedWidth:2.70,openWidth:3.60,leaves:2,leafWidth:.45,sideSeats:extended?6:4,endSeats:extended?2:0,seatPitch:extended?.60:.675},
    equipmentLabel:{title:extended?'Dining · 14 places':'Dining · 8 → 14 places',detail:extended?'3.60 m · six per side + two ends':'2.70 m · two 45 cm extension leaves',anchorHeight:.86}};
  const remove=new Set(['sofa','table','lounge-table','lounge-chair-west','lounge-chair-east','lounge-rug']);
  const fixtures=cinema.fixtures.filter(f=>!remove.has(f.id));
  const tableCenter=point({x:sofa.x,z:sofa.z,forward:front},.23,0);
  fixtures.unshift(table,sofa,{id:'lounge-table',kind:'coffeeTable',label:'Low table inside the sofa returns',roomId:'lounge',x:tableCenter[0],z:tableCenter[1],width:Math.abs(front[1])>.5?1.12:.56,depth:Math.abs(front[1])>.5?.56:1.12,rotation:0,fixedLayout:true});
  return fixtures;
}
export function applyOwnerLiving(plan,settings={}){
  if(settings.ownerLivingUpgrade!==true||plan.floor!=='ground'||plan.layout!=='renovation'||!plan.livingCinema)return plan;
  let cinema=plan.livingCinema;const b=cinema.id==='left-media',d=cinema.id==='crosswall-media';
  let fixtures=socialFurniture(cinema,settings.diningTableExtended===true),issues=[];
  if(cinema.hasCinema){
    const l={...cinema.listener,...(d?{x:8.35,z:1.70}: {})},[fx,fz]=l.forward,normal=[-fx,-fz];
    const tv=fixtures.find(f=>f.id==='tv');if(d){tv.x=8.35;tv.wallAnchor=[8.35,tv.wallAnchor[1]];const panel=fixtures.find(f=>f.kind==='cinemaPanel');panel.x=8.35;}
    const av=fixtures.find(f=>f.kind==='cinemaConsole');if(d){av.x=8.35;av.width=2.10;}
    av.ownerEquipment=true;av.receiver={...OWNER_CINEMA_EQUIPMENT.receiver,requiredAmplifiedChannels:11,referenceAmplifiedChannels:11,reference:OWNER_CINEMA_EQUIPMENT.receiver.name,referenceUrl:OWNER_CINEMA_EQUIPMENT.receiver.url,ventilated:true};
    av.sources=[OWNER_CINEMA_EQUIPMENT.xbox,OWNER_CINEMA_EQUIPMENT.shield];
    av.equipmentLabel={title:'Denon X6500H · Xbox · SHIELD',detail:'Black electronics · 7.2.4 Atmos · no Voice of God',anchorHeight:.90};
    fixtures=fixtures.filter(f=>!f.channel);
    const frontCenter=d?[8.35,4.45]:b?[.92,2.75]:[9.85,2.75],frontHalf=d?1.20:1.30;
    const frontL={...l,x:frontCenter[0],z:frontCenter[1]};
    for(const [ch,sign]of [['FL',-1],['FR',1]]){const p=point(frontL,0,sign*frontHalf);fixtures.push(speaker(l,ch,...p,'front','floor',normal,.5075,{rearClearance:d?.23:.40}));}
    const cp=d?[av.x,av.z-.04]:b?[av.x+.04,av.z]:[av.x-.04,av.z];
    fixtures.push(speaker(l,'C',...cp,'center','console',normal,.54+.161/2,{hostId:av.id}));
    // Both subwoofers sit directly OUTSIDE the corresponding front tower.
    for(const [ch,sign]of [['SW1',-1],['SW2',1]]){const p=point(frontL,0,sign*(frontHalf+.34));fixtures.push(speaker(l,ch,...p,'sub','floor',normal,OWNER_CINEMA_EQUIPMENT.sub.height/2,{adjacentTo:sign<0?'FL':'FR',calibrationRequired:true}));}
    const rearWall=b?'right-facade':'left-facade',rearX=b?10.352:.418;
    if(d){
      for(const [ch,x,z]of [['SL',10.22,1.37],['SR',6.46,1.37],['SBL',9.22,.65],['SBR',7.48,.65]])fixtures.push(speaker(l,ch,x,z,'surround','backed-stand',null,1.08,{mountingReason:'Owner-selected custom backed stand aimed toward the listener; both side windows remain clear'}));
    }else{
      for(const [ch,z]of [['SBL',b?4.58:.82],['SBR',b?.82:4.58]]){
        const f=speaker(l,ch,rearX,z,'surround','wall',b?[-1,0]:[1,0],1.10,{wallId:rearWall,mountingReason:'Dining rear wall outside the picture-window edges; owner-approved angular compromise'});
        if(!ownerMountIsSolid(plan,f))throw new Error('Owner rear surround intersects an opening: '+ch+' '+cinema.id);
        fixtures.push(f);
      }
      if(b){
        // A structural joinery end panel, independent of the refrigerator skin.
        fixtures.push({id:'cinema-fridge-end-panel',kind:'cinemaJoineryPanel',label:'Reinforced refrigerator-bay end panel for surround',roomId:'front-kitchen',x:4.055,z:5.955,width:.79,depth:.030,height:1.83,rotation:0,fixedLayout:true,wallMounted:true,front:[0,-1],ownerEquipment:true,supportFixtureId:'kitchen-fridge'});
        fixtures.push(speaker(l,'SL',3.96,5.88,'surround','joinery',[0,-1],1.10,{supportFixtureId:'cinema-fridge-end-panel',mountingReason:'Dedicated furniture end panel beside the fridge bay; independent of the appliance'}));
        fixtures.push(speaker(l,'SR',3.65,.80,'surround','backed-stand',null,1.08));
      }else{
        const sr=speaker(l,'SR',7.25,4.782,'surround','wall',[0,-1],1.10,{wallId:'right-wet-crosswall',mountingReason:'Solid retained inner wall'});
        if(!ownerMountIsSolid(plan,sr))throw new Error('Owner side surround intersects an opening');fixtures.push(sr);
        fixtures.push(speaker(l,'SL',7.13,.80,'surround','backed-stand',null,1.08));
      }
    }
    const h=plan.clearHeight-.19,topRun=d?1.12:1.35;
    for(const [ch,f,s]of [['TFL',1,-1],['TFR',1,1],['TRL',-1,-1],['TRR',-1,1]]){const p=point(l,f*topRun,s*.88);fixtures.push(speaker(l,ch,...p,'height','ceiling-bracket',null,h,{mountingReason:'SVS ceiling bracket and locking insert; four discrete Atmos height channels'}));}
    const surrounds=fixtures.filter(f=>['SL','SR','SBL','SBR'].includes(f.channel)),fw=(tv.x-l.x)*fx+(tv.z-l.z)*fz;
    cinema={...cinema,listener:l,screen:{...cinema.screen,x:tv.x,z:tv.z,viewingDistance:round(fw),horizontalViewAngle:round(deg(2*Math.atan(cinema.screen.width/(2*fw))))},
      audio:{...cinema.audio,ownerEquipment:true,equipment:OWNER_CINEMA_EQUIPMENT,voiceOfGod:false,amplifiedChannels:11,
        onWallSurroundCount:surrounds.filter(f=>f.wallId).length,joinerySurroundCount:surrounds.filter(f=>f.mounting==='joinery').length,standSurroundCount:surrounds.filter(f=>f.mounting==='backed-stand').length,
        mountingNote:d?'Four OBERON ON-WALL speakers on bespoke backed stands.':'Rear OBERONs on the dining wall outside the window. One side surround on a wall/joinery panel and one on a bespoke backed stand.',
        calibrationNote:'Audyssey can align level, timing and response; it cannot change the physical speaker direction. Dining-wall backs are a substantial rear-angle compromise; multi-channel stereo can serve dining guests.',
        signalNote:'X6500H is a 4K/60-era receiver. For Xbox 4K/120, route video directly to a compatible TV and return audio over eARC; final TV/firmware and format compatibility require verification.'}};
    issues.push(cinema.audio.calibrationNote);
  }
  const table=fixtures.find(f=>f.id==='table');
  cinema={...cinema,fixtures,socialSeating:{sofaPlaces:8,screenFacingPlaces:cinema.hasCinema?4:0,diningPlaces:table.seats,diningExtended:table.extension.extended,
    note:'Eight social sofa places include four return seats. Fourteen-person dining is an occasional hosting arrangement; six chairs per side and two end chairs, with reduced end clearance.'}};
  const replaced=new Set(plan.livingCinema.fixtures.map(f=>f.id)),all=[...fixtures,...plan.fixtures.filter(f=>!replaced.has(f.id))];
  return {...plan,livingCinema:cinema,fixtures:all,interiorLights:plan.interiorLights.map(f=>f.id==='dining-pendant'?{...f,x:table.x,z:table.z}:f),
    rooms:plan.rooms.map(r=>r.id==='dining'?{...r,fitOutNote:'Extendable 8–14 place dining; full extension is for occasional hosting.'}:r),
    issues:[...plan.issues.filter(s=>!s.includes('retain slim stands')&&!s.includes('Four flush ceiling speakers')), ...issues,cinema.socialSeating.note]};
}
