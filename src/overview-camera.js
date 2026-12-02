/** Local x/y and absolute z for the opening orbit view. A property's authored
 * view can avoid placing the camera inside its measured surroundings; it never
 * removes a canopy or changes the analysis observer. */
export function overviewCamera(data){
  const site=data.site,ring=site.boundary;
  const minX=Math.min(...ring.map(p=>p[0])),maxX=Math.max(...ring.map(p=>p[0]));
  const minY=Math.min(...ring.map(p=>p[1])),maxY=Math.max(...ring.map(p=>p[1]));
  const cx=(minX+maxX)/2,cy=site.rearMidpoint[1]+(maxY-site.rearMidpoint[1])*.3;
  const span=maxY-minY,z=site.floorReference.z;
  const fallback={position:[cx+span*.5,cy+span*.6,z+span*.8],target:[cx,cy,z+1.5],fov:48,source:'default'};
  const view=site.overviewCamera,valid=point=>Array.isArray(point)&&point.length===3&&point.every(Number.isFinite);
  if(!valid(view?.position)||!valid(view?.target)||view.position[2]<=view.target[2]||
    Math.hypot(...view.position.map((v,i)=>v-view.target[i]))<1)return fallback;
  return {position:[...view.position],target:[...view.target],fov:48,source:'property'};
}
