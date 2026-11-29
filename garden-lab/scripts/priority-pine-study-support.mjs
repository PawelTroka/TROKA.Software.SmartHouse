/** Pure bounded-study helpers. Not part of the browser's render loop. */
import {segmentIntersection} from '../src/geometry.js';
import {treeRayIntersection} from '../src/screening-trees.js';

/** All study observers are inside the parcel. Stop at the first exit so a
 * crown is credited only where its volume intersects the user's own plot.
 * The resulting clipped volume is an optical sensitivity case, not an
 * arboricultural prediction of the crown after pruning.
 */
export function parcelClippedTreeHit(origin,target,volume,boundary){
  const crossings=boundary.map((a,i)=>segmentIntersection(origin,target,a,boundary[(i+1)%boundary.length]))
    .filter(hit=>hit&&hit.t>1e-8).map(hit=>hit.t);
  const stop=crossings.length?Math.min(1,...crossings):1;
  const end=origin.map((value,i)=>value+(target[i]-value)*stop);
  return treeRayIntersection(origin,end,volume);
}
