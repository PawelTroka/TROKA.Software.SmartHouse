/** Orthographic union area of the actual fence members in a post-axis span.
 * The local vertical coordinate follows the span's finished-ground line. This
 * counts frames, posts and hardware once, even where their silhouettes overlap.
 * It is a geometric planning check, not a parcel-specific legal certificate. */
const EPS=1e-9;
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);

function hull(points){
  const sorted=points.sort((a,b)=>a[0]-b[0]||a[1]-b[1]).filter((p,i,a)=>!i||Math.abs(p[0]-a[i-1][0])>EPS||Math.abs(p[1]-a[i-1][1])>EPS);
  if(sorted.length<3)return [];
  const lower=[],upper=[];
  for(const p of sorted){while(lower.length>1&&cross(lower.at(-2),lower.at(-1),p)<=EPS)lower.pop();lower.push(p);}
  for(const p of sorted.slice().reverse()){while(upper.length>1&&cross(upper.at(-2),upper.at(-1),p)<=EPS)upper.pop();upper.push(p);}
  return lower.slice(0,-1).concat(upper.slice(0,-1));
}

function clip(polygon,axis,value,keepGreater){
  const output=[];
  for(let i=0;i<polygon.length;i++){
    const a=polygon[i],b=polygon[(i+1)%polygon.length],da=(a[axis]-value)*(keepGreater?1:-1),db=(b[axis]-value)*(keepGreater?1:-1);
    if(da>=-EPS)output.push(a);
    if((da>EPS&&db<-EPS)||(da<-EPS&&db>EPS)){
      const t=(value-a[axis])/(b[axis]-a[axis]);output.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])]);
    }
  }
  return output;
}

function silhouette(member,span){
  const dx=span.b[0]-span.a[0],dy=span.b[1]-span.a[1],length=Math.hypot(dx,dy),ux=dx/length,uy=dy/length;
  const bottom=[member.bottomA,member.bottomB,member.bottomB,member.bottomA],top=[member.topA,member.topB,member.topB,member.topA];
  const points=member.footprint.flatMap((p,i)=>{
    const x=(p[0]-span.a[0])*ux+(p[1]-span.a[1])*uy,grade=span.baseA+(span.baseB-span.baseA)*x/length;
    return [[x,bottom[i]-grade],[x,top[i]-grade]];
  });
  let polygon=hull(points);
  for(const [axis,value,greater]of [[0,0,true],[0,length,false],[1,0,true],[1,span.height,false]])polygon=clip(polygon,axis,value,greater);
  return polygon;
}

function unionArea(polygons){
  const edges=[],cuts=[];
  for(const polygon of polygons)for(let i=0;i<polygon.length;i++){
    const a=polygon[i],b=polygon[(i+1)%polygon.length];cuts.push(a[0]);
    if(Math.abs(a[0]-b[0])<=EPS)continue;
    const lo=Math.min(a[0],b[0]),hi=Math.max(a[0],b[0]),slope=(b[1]-a[1])/(b[0]-a[0]);
    edges.push({lo,hi,slope,intercept:a[1]-slope*a[0]});
  }
  // A union boundary can change at an edge crossing as well as at a vertex.
  for(let i=0;i<edges.length;i++)for(let j=i+1;j<edges.length;j++){
    const a=edges[i],b=edges[j],lo=Math.max(a.lo,b.lo),hi=Math.min(a.hi,b.hi),delta=a.slope-b.slope;
    if(hi-lo<=EPS||Math.abs(delta)<=EPS)continue;
    const x=(b.intercept-a.intercept)/delta;if(x>lo+EPS&&x<hi-EPS)cuts.push(x);
  }
  cuts.sort((a,b)=>a-b);const xs=cuts.filter((x,i)=>!i||x-cuts[i-1]>EPS);
  let area=0;
  for(let i=0;i<xs.length-1;i++){
    const width=xs[i+1]-xs[i],x=(xs[i+1]+xs[i])/2,intervals=[];
    if(width<=EPS)continue;
    for(const polygon of polygons){
      const ys=[];
      for(let j=0;j<polygon.length;j++){
        const a=polygon[j],b=polygon[(j+1)%polygon.length];
        if(x>Math.min(a[0],b[0])&&x<Math.max(a[0],b[0]))ys.push(a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]));
      }
      if(ys.length>1)intervals.push([Math.min(...ys),Math.max(...ys)]);
    }
    intervals.sort((a,b)=>a[0]-b[0]);let covered=0,lo=0,hi=-Infinity;
    for(const interval of intervals){
      if(interval[0]>hi){if(hi!==-Infinity)covered+=hi-lo;[lo,hi]=interval;}
      else hi=Math.max(hi,interval[1]);
    }
    if(hi!==-Infinity)covered+=hi-lo;
    // Interval endpoints are linear inside this slab, so midpoint integration
    // is exact up to floating-point arithmetic, not a pixel/sample estimate.
    area+=covered*width;
  }
  return area;
}

export function boundaryProjectedCoverage(members,{a,b,baseA,baseB,height=2.2,id=null}={}){
  const span={a,b,baseA,baseB,height},width=Math.hypot(b[0]-a[0],b[1]-a[1]),totalArea=width*height;
  if(!(totalArea>0))return {id,width,height,totalArea:0,solidArea:0,openArea:0,solidFraction:0,openFraction:1};
  const polygons=members.map(m=>silhouette(m,span)).filter(p=>p.length>2),solidArea=Math.min(totalArea,Math.max(0,unionArea(polygons)));
  return {id,width,height,totalArea,solidArea,openArea:totalArea-solidArea,solidFraction:solidArea/totalArea,openFraction:1-solidArea/totalArea};
}
