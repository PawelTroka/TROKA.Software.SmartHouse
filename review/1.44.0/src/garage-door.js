/** Low-headroom sectional garage-door concept in the actual portal frame.
 * Panels follow a vertical track, a curved return and an overhead track.
 * This is simulation geometry; the supplier must design springs, clearances,
 * restraints, obstacle sensing and the finished structural opening. */
const clamp=v=>Math.max(0,Math.min(1,Number(v)||0));
const at=(layout,along,lateral,z)=>[layout.portal.center[0]+layout.axis.direction[0]*along+layout.axis.normal[0]*lateral,
  layout.portal.center[1]+layout.axis.direction[1]*along+layout.axis.normal[1]*lateral,z];

export function sectionalGarageDoorLayout(garage,settings={}){
  if(!garage?.enabled||!garage.supported||settings.sectionalGarageDoor!==true)return null;
  const p=garage.portal,height=p.topZ-p.bottomZ,count=8,panelHeight=height/count,thickness=.036;
  const overheadZ=p.ceilingZ-.09,bendZ=p.topZ-panelHeight/2,radius=overheadZ-bendZ;
  const supported=radius>=.07,verticalRun=bendZ-p.bottomZ,arcLength=Math.max(.07,radius)*Math.PI/2;
  const layout={id:'garage-sectional-door',enabled:true,supported,garage,axis:garage.axis,portal:{...p},
    count,panelHeight,thickness,width:p.width-.06,offset:.10,overheadZ,bendZ,radius:Math.max(.07,radius),verticalRun,arcLength,
    travel:verticalRun+arcLength+.25-panelHeight/2,
    warnings:supported?[]:['The selected portal has insufficient headroom for this sectional-door concept; adjust the structure or specify different door gear.']};
  return sectionalDoorAtProgress(layout,supported&&settings.garageDoorOpen===true?1:0);
}

export function sectionalDoorAtProgress(layout,progress){
  if(!layout)return null;
  const value=layout.supported?clamp(progress):0,{garage,panelHeight,thickness}=layout;
  const point=distance=>{
    if(distance<=layout.verticalRun)return {along:layout.offset,z:layout.portal.bottomZ+distance,angle:0};
    if(distance<layout.verticalRun+layout.arcLength){
      const angle=(distance-layout.verticalRun)/layout.radius;
      return {along:layout.offset+layout.radius*(1-Math.cos(angle)),z:layout.bendZ+layout.radius*Math.sin(angle),angle};
    }
    return {along:layout.offset+layout.radius+distance-layout.verticalRun-layout.arcLength,z:layout.overheadZ,angle:Math.PI/2};
  };
  const panels=Array.from({length:layout.count},(_,i)=>{
    const pose=value===0?{along:layout.offset,z:layout.portal.bottomZ+(i+.5)*panelHeight,angle:0}:point((i+.5)*panelHeight+value*layout.travel);
    const h=panelHeight-.006,depth=Math.sin(pose.angle)*h+Math.cos(pose.angle)*thickness,
      elevationSpan=Math.cos(pose.angle)*h+Math.sin(pose.angle)*thickness;
    return {id:`garage-door-section-${i+1}`,index:i,along:pose.along,z:pose.z,angle:pose.angle,width:layout.width,height:h,thickness,
      centre:at(garage,pose.along,0,pose.z),bottomZ:pose.z-elevationSpan/2,topZ:pose.z+elevationSpan/2,
      footprint:[[-1,-1],[1,-1],[1,1],[-1,1]].map(([side,end])=>at(garage,pose.along+end*depth/2,side*layout.width/2,0).slice(0,2))};
  });
  return {...layout,progress:value,open:value===1,panels,minimumPanelUnderside:Math.min(...panels.map(p=>p.bottomZ)),
    maximumPanelTop:Math.max(...panels.map(p=>p.topZ))};
}
