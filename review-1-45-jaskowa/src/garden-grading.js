/** Continuous proposed garden grade. All coordinates and heights are metres.
 * This replaces the artificial rear-fill cliff with one long grass transition;
 * it is a landscape concept, not an accessible-ramp or drainage certification.
 * The measured ground beyond the transition remains authoritative. */
const finite=(v,f=0)=>Number.isFinite(Number(v))?Number(v):f;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const cache=new WeakMap();

export function gardenGradingLayout(settings={},data){
  if(settings.gradedSideGarden!==true||(data?.site?.id||settings.siteId)!=='sternicza-11')return null;
  const fill=clamp(finite(settings.gardenRaise),0,1),rear=finite(data.site.rearMidpoint?.[1]);
  if(fill<=0||!rear)return null;
  const key=fill+':'+rear,cached=cache.get(data);if(cached?.key===key)return cached.layout;
  const boundary=data.site.boundary,front=Math.min(...boundary.map(p=>p[1]));
  // Use the available side-garden length instead of hiding a short, steep
  // bank behind a decorative stair. The front lawn joins the same surface.
  const startY=Math.max(front+.60,rear-17.5),endY=rear+.50,length=endY-startY,easingLength=.75;
  const house=data.site.house.footprint,x0=Math.min(...house.map(p=>p[0])),x1=Math.max(...house.map(p=>p[0]));
  const left=Math.min(...boundary.map(p=>p[0])),right=Math.max(...boundary.map(p=>p[0]));
  const layout={id:'graded-side-garden',enabled:true,fill,startY,endY,length,easingLength,
    surface:'grass',routeWidth:1.50,
    routes:[{id:'west-grass-route',x:(left+x0)/2},{id:'east-grass-route',x:(x1+right)/2}]
      .map(r=>({...r,from:[r.x,startY],to:[r.x,endY],width:1.50})),
    assumptions:['Continuous cut-and-fill lawn with gentle end transitions; no vertical fill edge across either side route.',
      'Drainage, soil stability, foundations and the selected mower require site-specific landscape design.']};
  cache.set(data,{key,layout});return layout;
}

export function gradedGardenGroundAt(x,y,natural,layout,terrainAt){
  if(!layout)return natural;
  if(y<=layout.startY)return natural;
  if(y>=layout.endY)return natural+layout.fill;
  const d=y-layout.startY,L=layout.length,e=Math.min(layout.easingLength,L/3);
  // Integral of a trapezoidal slope: zero gradient at each end, a constant
  // gentle gradient through the middle, and no discontinuity at the old edge.
  const riseDistance=d<e?d*d/(2*e):d>L-e?L-e-(L-d)*(L-d)/(2*e):d-e/2;
  const t=riseDistance/(L-e),low=terrainAt(x,layout.startY),high=terrainAt(x,layout.endY)+layout.fill;
  return low+(high-low)*t;
}

export function gardenGradingSummary(settings,data,terrainAt){
  const layout=gardenGradingLayout(settings,data);if(!layout)return null;
  const routes=layout.routes.map(route=>{
    const low=terrainAt(route.x,layout.startY,data),high=terrainAt(route.x,layout.endY,data)+layout.fill;
    const across=Array.from({length:11},(_,i)=>route.x-route.width/2+i*route.width/10);
    const widthGrades=across.map(x=>Math.abs(terrainAt(x,layout.endY,data)+layout.fill-terrainAt(x,layout.startY,data))/(layout.length-layout.easingLength));
    return {...route,startZ:low,endZ:high,rise:high-low,
      centrelineLongitudinalGrade:Math.abs(high-low)/(layout.length-layout.easingLength),
      maximumLongitudinalGrade:Math.max(...widthGrades),widthSamples:across.length};
  });
  return {...layout,routes,maximumLongitudinalGrade:Math.max(...routes.map(r=>r.maximumLongitudinalGrade))};
}
