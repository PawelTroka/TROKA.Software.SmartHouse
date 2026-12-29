/** Nearby cadastral context is separate from the selected plot and its budget.
 * These outlines do not establish ownership, access rights or sale inclusion. */
const validPoint=point=>Array.isArray(point)&&point.length>=2&&point.slice(0,2).every(Number.isFinite);

export function excludedContextParcels(data){
  return (data?.contextParcels||[]).filter(parcel=>parcel.includedInSite===false&&
    typeof parcel.id==='string'&&Array.isArray(parcel.boundary)&&parcel.boundary.length>=3&&
    parcel.boundary.every(validPoint));
}

export function contextParcelOutline(parcel,spacing=1){
  const ring=parcel.boundary,points=[];
  for(let i=0;i<ring.length;i++){
    const a=ring[i],b=ring[(i+1)%ring.length],count=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/Math.max(.1,spacing)));
    for(let j=0;j<count;j++)points.push([a[0]+(b[0]-a[0])*j/count,a[1]+(b[1]-a[1])*j/count]);
  }
  return [...points,points[0]];
}

export function siteContextSummary(data){
  return {
    note:data?.site?.contextNote||null,
    watercourseStatus:data?.site?.watercourseStatus||null,
    vegetationClearanceStatus:data?.site?.vegetationClearanceStatus||null,
    proposalVegetationReview:data?.site?.proposalVegetationReview||null,
    ...(data?.site?.gardenTraces?{gardenTraces:data.site.gardenTraces}:{}),
    contextParcels:excludedContextParcels(data).map(({id,label,boundary,area,sourceUrl,saleScopeVerified})=>
      ({id,label,boundary,area,sourceUrl,includedInSite:false,saleScopeVerified:saleScopeVerified===true})),
  };
}
