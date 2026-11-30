// Storage uses the existing calibrated finish materials. Garments and folded
// clothes are visible modeled contents, batched with the surrounding carcass.
export function furnishRoomStorage(g,f,w,d,tools,m){
  const {box,rounded,rod,oval,group}=tools,h=f.height||1.90,wall=.022,summary={kind:f.kind,shelves:0,drawers:0,garments:0,foldedStacks:0,shoePairs:0};
  const shelf=(x,y,width,depth=d-.035,counted=true)=>{box(g,m.wood,x,y,0,width,wall,depth);if(counted)summary.shelves++;};
  const folded=(x,y,width=.28,depth=Math.min(.25,d-.06),layers=3)=>{
    for(let i=0;i<layers;i++)rounded(g,[m.linen,m.fabric,m.accent][i%3],x+(i%2?.008:0),y+.018+i*.031,.018,width-i*.012,.029,depth,.008);
    summary.foldedStacks++;
  };
  const drawer=(x,y,width,height)=>{
    box(g,m.cabinet,x,y,0,width,height,d-.035);
    box(g,m.wood,x,y,d/2-.022,width-.009,height-.009,.024);
    rod(g,m.bronze,[x-width*.19,y+height*.19,d/2-.008],[x+width*.19,y+height*.19,d/2-.008],.005);
    summary.drawers++;
  };
  box(g,m.cabinet,0,h/2,-d/2+wall/2,w,h,wall);
  for(const side of [-1,1])box(g,m.wood,side*(w-wall)/2,h/2,0,wall,h,d);
  shelf(0,.045,w-.02,d-.035,false);shelf(0,h-wall/2,w-.02,d-.035,false);
  if(f.kind==='windowStorage'){
    for(let i=0;i<3;i++)drawer((i-1)*w/3,h/2,w/3-.016,h-.085);
    box(g,m.wood,0,h-.006,0,w,.012,d);g.userData.storageSummary=summary;return summary;
  }
  if(f.kind==='guestStorage'){
    for(const y of [.48,.91,1.31,1.69])shelf(0,y,w-.035);
    // A compact soft overnight bag sits below the folded-clothes shelves.
    rounded(g,m.fabric,0,.225,.005,Math.min(w-.075,.32),.25,d-.075,.025);
    rod(g,m.frame,[-w*.16,.367,.005],[w*.16,.367,.005],.008);
    for(const y of [.93,1.33,1.71])folded(0,y,Math.min(.29,w-.075));
    box(g,m.cabinet,0,.70,d/2-.018,w-.038,.37,.018);
    rod(g,m.bronze,[-w*.17,.78,d/2-.006],[w*.17,.78,d/2-.006],.005);
    g.userData.storageSummary=summary;return summary;
  }
  const shelfWidth=w*.29,hangingWidth=w-shelfWidth-wall*2,divide=w/2-shelfWidth-wall/2,hangingX=-w/2+wall+hangingWidth/2,shelfX=w/2-shelfWidth/2-wall/2;
  box(g,m.wood,divide,h/2,0,wall,h,d-.018);
  for(const y of [.46,.91,1.36,1.84]){shelf(shelfX,y,shelfWidth-.012);if(y>1)folded(shelfX,y+.015,Math.min(.31,shelfWidth-.055));}
  drawer(shelfX,.25,shelfWidth-.024,.30);drawer(shelfX,.68,shelfWidth-.024,.30);
  const clothing=(x,top,index,long=false)=>{
    const cg=group(g,x,0,-.015,Math.PI/2),bodyWidth=Math.min(.34,d-.15),bodyHeight=long?.96:.48,material=[m.fabric,m.linen,m.accent][index%3];
    rod(cg,m.bronze,[-bodyWidth*.48,top-.10,0],[0,top-.015,0],.0045);
    rod(cg,m.bronze,[0,top-.015,0],[bodyWidth*.48,top-.10,0],.0045);
    rod(cg,m.bronze,[-bodyWidth*.48,top-.10,0],[bodyWidth*.48,top-.10,0],.0045);
    rounded(cg,material,0,top-.17-bodyHeight/2,0,bodyWidth*.67,bodyHeight,.029,.012);
    for(const side of [-1,1]){
      const sleeve=rounded(cg,material,side*bodyWidth*.39,top-.23,0,bodyWidth*.33,long?.31:.18,.031,.009);sleeve.rotation.z=-side*.25;
    }
    box(cg,m.wood,0,top-.15,.017,.007,.055,.003);
    summary.garments++;
  };
  const rails=f.storage?.arrangement==='double-hanging'?[1.02,2.02]:[2.15],perRail=Math.round((f.storage?.garments||6)/rails.length);
  for(const top of rails){
    rod(g,m.bronze,[hangingX-hangingWidth*.47,top,0],[hangingX+hangingWidth*.47,top,0],.012);
    for(let i=0;i<perRail;i++)clothing(hangingX-hangingWidth*.40+(i+.5)*hangingWidth*.80/perRail,top,i,rails.length===1);
  }
  const shoePairs=f.storage?.shoePairs||2;
  for(let i=0;i<shoePairs;i++){
    const x=hangingX-hangingWidth*.38+(i+.5)*hangingWidth*.76/shoePairs;
    for(const side of [-1,1])oval(g,[m.frame,m.wood,m.fabric][i%3],x+side*.037,.095,.075,.062,.060,.23);
    summary.shoePairs++;
  }
  // Warm integrated strip is emissive trim, not another dynamic light source.
  box(g,m.glow,hangingX,h-.055,d/2-.055,hangingWidth*.91,.012,.014);
  g.userData.storageSummary=summary;return summary;
}
