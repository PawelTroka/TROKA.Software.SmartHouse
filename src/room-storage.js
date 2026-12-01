// Compact measured storage, shared by plan, rendering and walking. The front
// guest rooms retain foot-only double beds; these are folded-clothes cupboards,
// not shallow boxes presented as full-depth hanging wardrobes.
const fixture=(id,kind,label,roomId,x,z,width,depth,extra={})=>({id,kind,label,roomId,x,z,width,depth,rotation:0,...extra});
export const ROOM_STORAGE_NOTES=Object.freeze({
  'guest-1':'140 × 200 cm double · side access · laptop desk + TV · compact clothes cupboard and lift-up storage',
  'guest-2':'140 × 200 cm double · foot access only · laptop desk + TV · folded-clothes shelves',
  'guest-3':'140 × 200 cm double · foot access only · laptop desk + TV · folded-clothes shelves',
  wardrobe:'Two fitted side-wall runs · double and long hanging · shelves, drawers and shoes · front window retained',
});

export function withGuestStorage(fixtures){
  const changes={
    'guest1-desk':{z:1.25,depth:.82},
    'guest2-desk':{x:3.05,width:.82,approach:[3.05,6.48]},
    'guest2-chair':{x:3.05},
    'guest2-tv':{x:3.05,screenFront:[-.976,.217],wallAnchor:[3.08,4.98]},
    'guest3-desk':{x:3.72,z:7.24,width:.76,depth:.43,approach:[3.18,8.14]},
    'guest3-chair':{x:3.52,z:7.67},
    'guest3-tv':{x:3.50,z:7.78,screenFront:[-.999,.03],wallAnchor:[4.17,7.35]},
  };
  const cupboard=(n,x,z,width,depth,front,approach)=>fixture(`guest${n}-storage`,'guestStorage',
    'Compact guest clothes cupboard · shelves and bag cubby',`guest-${n}`,x,z,width,depth,
    {height:1.90,front,approach,fixedLayout:true,storage:{shelves:4,foldedStacks:3,bagCubbies:1,hanging:false}});
  return [...fixtures.map(item=>changes[item.id]?{...item,...changes[item.id]}:item),
    cupboard(1,10.18,.565,.44,.40,[-1,0],[9.61,.565]),
    cupboard(2,3.83,5.1375,.56,.30,[0,1],[3.83,5.61]),
    cupboard(3,2.91,7.16,.54,.30,[0,1],[2.91,7.66]),
  ];
}

export function wardrobeStorageFixtures(){
  return [
    fixture('bay-storage-west','clothesStorage','Fitted double-hanging wardrobe and folded-clothes shelves','wardrobe',4.16,9.54,.58,1.48,
      {front:[1,0],height:2.44,approach:[5.14,9.54],fixedLayout:true,storage:{arrangement:'double-hanging',hangingRails:2,garments:12,shelves:4,drawers:2,shoePairs:2}}),
    fixture('bay-storage-east','clothesStorage','Fitted long-hanging wardrobe, drawers and shoe shelves','wardrobe',6.61,9.54,.58,1.48,
      {front:[-1,0],height:2.44,approach:[5.93,9.54],fixedLayout:true,storage:{arrangement:'long-hanging',hangingRails:1,garments:6,shelves:4,drawers:2,shoePairs:3}}),
    fixture('bay-window-storage','windowStorage','Low folded-clothes drawers below the front window','wardrobe',5.385,10.12,1.70,.34,
      {front:[0,-1],height:.52,approach:[5.385,9.55],fixedLayout:true,storage:{drawers:3,windowSill:.80}}),
  ];
}
