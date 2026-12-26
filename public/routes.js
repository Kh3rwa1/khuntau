// One spatial graph, in metres. The same segments drive the dirt surface,
// tyre probes, walking bounds and directions. The bend crosses the river.
export const ROAD_Z=-420;
const centre=id=>id===3?ROAD_Z:id===4?-840:0;
const fork=[0,-328];
export const roads=[
  [[-7,-33],[-13,-66],[-17,-91],[-16,-112],[-8,-143],[4,-175],[8,-199],[7,-222],[0,-270],fork],
  [fork,[0,-365],[0,-401],[0,-408]],
  [fork,[18,-339],[49,-353],[65,-369],[72,-390],[72,-485],[66,-515],[41,-551],[26,-588],[24,-620],[31,-674],[28,-710],[5,-757],[0,-780],[0,-828]]
];
const legs=roads.flatMap((path,route)=>path.slice(1).map(([u,v],i)=>{
  const [x,z]=path[i],len=Math.hypot(u-x,v-z);
  return {route,x,z,len,dx:(u-x)/len,dz:(v-z)/len};
}));
function nearest(p){
  let best,d2=Infinity,at;
  for(const s of legs){
    const x=p.x-s.x,z=p.z-s.z,t=Math.max(0,Math.min(s.len,x*s.dx+z*s.dz));
    const d=(x-t*s.dx)**2+(z-t*s.dz)**2;
    if(d<d2){best=s;at=t;d2=d;}
  }
  return {s:best,t:at,d:Math.sqrt(d2)};
}
function country(C){
  const T=C.THREE, root=new T.Group(), rand=rng(583);
  root.name='Village roads';
  const field=new T.PlaneGeometry(480,1060).rotateX(-Math.PI/2).translate(0,-.06,-420);
  const uv=field.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*1.2,uv.getY(i)*2.65);
  root.add(new T.Mesh(field,C.kit.grass));
  const track=[],groves=[],wood=[];
  const box=(x,y,z,w,h,l)=>wood.push(new T.BoxGeometry(w,h,l).translate(x,y,z));
  for(const s of legs){
    const {x,z,len,dx,dz}=s,theta=Math.atan2(dx,dz);
    // Mirror the left quarter of the village road atlas every nine metres.
    const dirt=(start,end)=>{
      const n=Math.ceil((end-start)/9),g=new T.PlaneGeometry(6,end-start,1,n);
      const uv=g.attributes.uv,mid=(start+end)/2;
      for(let i=0;i<uv.count;i++)uv.setXY(i,.25*uv.getX(i),Math.floor(i/2)%2);
      track.push(g.rotateX(-Math.PI/2).rotateY(theta).translate(x+dx*mid,.048,z+dz*mid));
    };
    if(x===72 && z>ROAD_Z && z+dz*len<ROAD_Z){
      dirt(-.9,z-ROAD_Z+6);dirt(z-ROAD_Z+23.5,len+.9);
    }else dirt(-.9,len+.9);
    for(let t=5;t<len;t+=7+rand()*8){
      const side=(rand()<.5?-1:1)*(9+rand()*7),a=x+t*dx+side*dz,b=z+t*dz-side*dx;
      if((a<-18 && b>-136 && b<-89)||b>-105||Math.abs(b-ROAD_Z)<42||b<-786||nearest({x:a,z:b}).d<8)continue;
      const h=3+rand()*4;
      groves.push(C.kit.tree.trunkG(.14,.32,h,6).translate(a,h/2,b));
      for(let k=0;k<3;k++)groves.push(C.kit.tree.leafG(1.6+rand(),k).translate(a+rand()*2-1,h+rand(),b+rand()*2-1));
    }
  }
  // Timber crossing with low rails over the existing river mesh.
  for(let i=0;i<36;i++)box(72,.06,ROAD_Z-6-i*.5,7,.055,.48);
  for(const x of [68.65,75.35]){
    for(let i=0;i<=6;i++)box(x,.52,ROAD_Z-6-i*3,.16,1,.16);
    box(x,.92,ROAD_Z-15,.15,.14,18.4);
  }
  const batch=(parts,material)=>{
    const m=new T.Mesh(C.mergeGeometries(parts,false),material);
    m.receiveShadow=true;root.add(m);parts.forEach(g=>g.dispose());
  };
  batch(track,C.kit.road);batch(groves,C.kit.tree.mat);
  batch(wood,new T.MeshLambertMaterial({color:0x995932}));
  C.scene.add(root);
  return root;
}
const names={1:'Home village',3:'River village',4:'Hill village'};
const goods={3:'Clay pots',4:'Woven cloth'};
export const DELIVERY_REWARD=6;
function today(){
  const d=new Date();
  return [d.getFullYear(),d.getMonth()+1,d.getDate()].join('-');
}
// A parcel is open (0), in the player's hands (1) or delivered (2).
export function routeState(raw,day=today()){
  const valid=raw?.day===day;
  const status=id=>valid && [1,2].includes(raw[id])?raw[id]:0;
  const state={day,3:status(3),4:status(4)};
  if(state[3]===1 && state[4]===1) state[4]=0;
  return state;
}
export function nextStop(raw,area,day=today()){
  if(area!==3 && area!==4)return null;
  const state=routeState(raw,day),other=7-area;
  if(state[other]===1)return {type:'DELIVER',from:other};
  if(!state[area])return {type:'COLLECT',from:area};
  return {type:'TRAVEL',to:state[other]===2 && state[area]===2?1:other};
}
export function exchange(raw,area,action,day=today()){
  const next=nextStop(raw,area,day);
  if(!next?.from || next.type!==action)return null;
  const state=routeState(raw,day);
  state[next.from]++;
  return {state,reward:action==='DELIVER'?DELIVERY_REWARD:0};
}

// Both villages are built from the home village's own parts (C.kit, filled in by index.html): its house builder, its
// wall, thatch, tile and woodwork materials, the painted grass and the road atlas, its trees, grass clumps, far hills,
// wall paintings and the pond's water. What makes each its own place is layout and land only: the River village lies
// inside a bend of the river, the Hill village under stepped ground with rocks and tall sal. Everything that stands
// still is merged by material (about a dozen draws a village) and the layout comes from a seeded generator, so a
// village is the same on every visit.
const rng=seed=>()=>(seed=seed*1664525+1013904223>>>0)/4294967296;
const STEP=1.1, HX=-16.5, HZ=-19;   // hill: height of a step, where the first one rises (to the west, to the north)
// The landing of each stair, in village coordinates. Foot traffic can go up
// and down here. Outside the stair, keep walkers on their current terrace.
const northStairs=[[-1.2,HZ,1],[-.5,HZ-5,2]], westStairs=[[HX,0,1]];
const stairs=[...northStairs,...westStairs];
// Per-foot support. The controller follows the incline continuously, while
// the soles land on the five stone tops. Sample just beyond either landing.
export function hillSupport(x,z,base) {
  for (const [sx,sz,level] of stairs) {
    const west=sx===HX, depth=west?x-sx:z-sz, across=west?z-sz:x-sx;
    if (Math.abs(across)>.85 || depth<-.6 || depth>2.1) continue;
    const tread=Math.max(0,Math.min(5,Math.ceil((1.5-depth)/.3-1e-6)));
    return STEP*(level-1+tread/5);
  }
  return base;
}
export function hillWalk(p,offset){
  let x=Math.max(-20,Math.min(15.8,p.x)),z=Math.max(-27,Math.min(15.8,p.z-offset));
  const west=x<HX+2 && z>HZ+3;
  let along=west?z:x, depth=west?x:z, y=0;
  for(const [sx,sz,level] of west?westStairs:northStairs){
    const edge=west?sx:sz, middle=west?sz:sx;
    if(Math.abs(along-middle)<.72){
      if(depth>edge && depth<edge+1.5){
        y=STEP*(level-1+(edge+1.5-depth)/1.5);
        along=Math.min(middle+.42,Math.max(middle-.42,along));
        break;
      }
    }else if(p.y>=level*STEP)depth=Math.min(depth,edge-.15);
    else depth=Math.max(depth,edge+.15);
    if(depth<=edge)y=STEP*level;
  }
  // The two terraces end before their corners meet.
  if(west){x=depth;z=Math.max(-15.5,along);}
  else {x=Math.max(HX+2,along);z=depth;}
  p.set(x,y,offset+z);
}
function waypoint(p,goal){
  const west=q=>q.x<HX+2 && q.y>0;
  if(west(p) && !west(goal))return [...westStairs[0],true];
  if(west(goal) && (p.y===0 || west(p)))return p.y<STEP?westStairs[0]:null;
  const height=west(goal)?0:goal.y;
  if(height>p.y)return northStairs[p.y>=STEP?1:0];
  if(height<p.y)return [...northStairs[p.y>STEP?1:0],true];
}
const BEND={x:-5.6,z:-.4,r:9,half:5.5}; // river: the land lies inside this bend, the water runs round its north and west
const terrace=(x,z)=>Math.min(6,Math.max(0,Math.ceil(Math.max(HX-x,HZ-z)/5)));
const onStep=(x,z)=>{const k=terrace(x,z),e=Math.max(HX-x,HZ-z)-5*(k-1);return !k || k===6 || (e>1 && e<4.3);};   // not on a step's edge
// how far a spot is from the middle of the bend: land up to BEND.r, then water for twice BEND.half
const shore=(x,z)=>{const dx=x-BEND.x,dz=z-BEND.z;return dx<0 && dz<0?Math.hypot(dx,dz):Math.max(-dx,-dz);};
const LOOKS=[
  ['man',{Skin:0x5a3720,Shirt:0xf1ead9,Pants:0x8a5a2b,Belt:0xe0b552,Hair:0x1a120c,Gamchha:0xc8372d}],
  ['woman',{Skin:0x704428,Shirt:0xd9b54a,Pants:0x8a2a22,Hair:0x120c08,Necklace:0xd8352a,Bangles:0xf2b134}],
  ['man',{Skin:0x5e3a22,Shirt:0x2f6f8a,Pants:0x3b3a36,Hair:0x15100c,Gamchha:0xf1ead9}],
  ['woman',{Skin:0x6a4026,Shirt:0x2f7a46,Pants:0xe8c547,Hair:0x120c08,Necklace:0xf2b134,Bangles:0xd8352a}],
  ['man',{Skin:0x6e4630,Shirt:0x8a3b6e,Pants:0x8a5a2b,Hair:0x1a120c,Gamchha:0xe8b33c}],
  ['woman',{Skin:0x5f3b23,Shirt:0xc0562a,Pants:0x1f5e8a,Hair:0x120c08,Necklace:0x2f7ad9,Bangles:0xc9c9c9}]];
// A villager from the game's own character models, dressed the way index.html dresses the home crowd. Null until the
// models are in (they load after PLAY): the caller then has nobody rather than a stand-in.
export function villager(C,i,height=1.64){
  const [kind,colors]=LOOKS[i%LOOKS.length], model=C.loaded?.[kind];
  if(!model || !C.actor)return null;
  const a=C.actor(model,height,true);C.giveFace?.(a,kind);
  C.tint(a,colors);
  if(kind!=='man')C.tint(a,{Sari:colors.Shirt,SariBorder:colors.Pants,Pallu:colors.Shirt,Shirt:colors.Pants,Vest:colors.Pants,Pants:colors.Shirt});
  else if(i%4!==2)C.wearDhoti?.(a,...C.DHOTI[i%5]);
  a.play('Idle');a.actions.Idle.time=i*.37;
  return a;
}
function plan(id){
  const river=id===3, R=rng(id*7919), rnd=(a,b)=>a+(b-a)*R();
  const P={river,R,rnd,houses:[],trees:[],walls:[],roofs:[],roads:[],rocks:[],people:[]};
  const house=(x,z,rot,to,y=0)=>P.houses.push({x,z,rot,to,y,w:rnd(4.7,6),d:rnd(3.8,4.4),tiles:P.houses.length%3===2});
  const tree=(x,z,h,n=5,r0=1.3,r1=2.1,spread=1,trunk=.26)=>P.trees.push({x,z,h,n,r0,r1,spread,trunk,y:river?0:terrace(x,z)*STEP});
  const E=Math.PI/2;
  P.roads.push([0,34,0,-1.2]);
  if(river){
    // a row along the north bank and a row along the west bank, backs to the water, and one closing the square
    house(7.2,-5.5,0,[3,1]);house(13.1,-5.2,0,[8,2]);
    house(-10.6,3.3,E,[-3,2.5]);house(-10.6,10.3,E,[-1,9.5]);house(12.4,7.2,-E,[1,6.5]);
    // shade trees in the village, a line along the far banks, a scatter to the south and east
    tree(5.2,10.4,4.6,6,1.5,2.3,1.3,.36);tree(-4.9,14.2,4.9,6,1.5,2.3,1.3,.36);tree(15.2,13.6,4.3,6,1.5,2.2,1.2,.34);
    for(let i=0;i<9;i++)tree(-22+i*9+rnd(-2,2),-23.5-rnd(0,9),rnd(3.4,5.2));
    for(let i=0;i<7;i++)tree(-28.5-rnd(0,9),-10+i*8.5+rnd(-2,2),rnd(3.4,5.2));
    for(let i=0;i<9;i++){const a=rnd(-.35,1.7),r=rnd(23,44);tree(Math.cos(a)*r,Math.sin(a)*r+2,rnd(3.2,5));}
    P.walls.push([-4.2,-3.5,1.45,.5,1]);                       // the row of big pots beside the stall
    P.walls.push([-8.6,-6.2,1.55,.14,2.4]);                    // the net drying on its frame
  }else{
    P.roads.push([-1.2,-6.2,-1.2,-18.4]);                      // the path to the stone stair up the first step
    house(-6.2,-13,0,[-1.5,-2]);house(3.6,-12.4,0,[1.5,-6]);
    house(12.3,-7.4,-E,[2.5,-1]);house(12.6,1.4,-E,[3,2.5]);house(11.2,9.8,-E,[1,8.5]);house(-10.2,9.6,E,[-1,9]);
    // Leave a walkable landing between each doorway and the terrace edge.
    house(-7.5,-23.3,0,null,STEP);house(6.5,-23.3,0,null,STEP);house(-.5,-28.3,0,null,2*STEP);
    house(-20.8,-5.5,E,null,STEP);house(-20.8,5.2,E,null,STEP);
    // tall sal with narrow crowns, thick on the steps, a few down in the village and on the open side
    tree(6.6,5.2,7.2,4,1.2,1.7,.8,.3);tree(-4.6,13.2,7.6,4,1.2,1.7,.8,.3);tree(15.3,-13.9,6.8,4,1.2,1.7,.8,.3);
    for(let i=0;i<24;i++){
      const north=i%2, along=rnd(-34,34), out=rnd(1.5,24), x=north?along:HX-out, z=north?HZ-out:along*.8;
      if(P.houses.some(h=>Math.abs(h.x-x)<4.6 && Math.abs(h.z-z)<4.6) || !onStep(x,z))continue;
      tree(x,z,rnd(6,9),4,1.1,1.7,.8,.28);
    }
    for(let i=0;i<7;i++){const a=rnd(-.2,1.75),r=rnd(22,42);tree(Math.cos(a)*r,Math.sin(a)*r+2,rnd(5.5,8),4,1.1,1.7,.8,.28);}
    for(const z of [-7,-3,1])P.walls.push([-7.5,z,2.65,.15,3]); // the cloth racks
    // boulders at the edges of the village (the big ones are solid)
    for(const [x,z,s] of [[-12.6,-9.9,.9],[8.3,-15.4,.8],[15,-10.9,.6],[-12.9,14.3,.85],[6.4,14.6,.6],[15,15.1,.8],[-12.4,-15.2,.75]]){
      P.rocks.push([x,z,s]);P.walls.push([x,z,s*.8,s*.72,s*1.25]);
    }
    // the steps themselves, for the camera
    for(let k=1;k<=6;k++){
      const z1=HZ-5*(k-1), z0=k===6?-170:HZ-5*k, x1=HX-5*(k-1), x0=k===6?-170:HX-5*k;
      P.roofs.push([(x1+170)/2,(z0+z1)/2,(170-x1)/2,(z1-z0)/2,-1,k*STEP+.35],[(x0+x1)/2,(z0+170)/2,(x1-x0)/2,(170-z0)/2,-1,k*STEP+.35]);
    }
  }
  for(const h of P.houses){
    const side=Math.abs(Math.sin(h.rot))>.5, hw=(side?h.d:h.w)/2+.25, hd=(side?h.w:h.d)/2+.25;
    P.walls.push([h.x,h.z,hw,hd,h.y+2.7]);
    P.roofs.push([h.x,h.z,hw+.6,hd+.6,h.y+2.4,h.y+5]);
    h.door=[h.x+Math.sin(h.rot)*(h.d/2+.8),h.z+Math.cos(h.rot)*(h.d/2+.8)];
    if(h.to)P.roads.push([...h.door,...h.to]);
  }
  P.trees=P.trees.filter(t=>t.z<16 || Math.abs(t.x)>5);
  for(const t of P.trees){
    if(Math.abs(t.x)<17 && Math.abs(t.z)<18.5 && !t.y)P.walls.push([t.x,t.z,.45,.45,t.h]);
    P.roofs.push([t.x,t.z,t.r1+t.spread*.6,t.r1+t.spread*.6,t.y+t.h-t.r1*.8,t.y+t.h+3.2]);
  }
  P.walls.push([0,-3,2.13,1.04,3]);                            // the stall
  for(const x of [-1.74,1.74])P.walls.push([x,12,river?.14:.4,river?.14:.4,3.5]); // the gateway's posts (stone piers on the hill)
  return P;
}
// Built in steps (a generator): the land first, so there is ground to stand on at once, then one part a frame.
function* scenery(C,W,id,P,root){
  const T=C.THREE, K=C.kit, {river,rnd,R}=P, Q=C.QUALITY;
  const bucket={walls:[],high:[],vc:[],tiles:[],thatch:[],earth:[],land:[],tree:[]};
  const show=(list,mat,cast,receive,order)=>{
    if(!list.length)return null;
    const m=new T.Mesh(C.mergeGeometries(list,false),mat);
    list.forEach(g=>g.dispose());list.length=0;
    m.castShadow=!!cast;m.receiveShadow=!!receive;if(order)m.renderOrder=order;
    root.add(m);return m;
  };
  // --- the land: painted grass (the home ground's own material, tiled the same 10 m), steps on the hill
  const flat=(x0,z0,x1,z1,y)=>{
    const g=new T.PlaneGeometry(x1-x0,z1-z0).rotateX(-Math.PI/2).translate((x0+x1)/2,y,(z0+z1)/2), p=g.attributes.position, uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,p.getX(i)/400+.5,.5-p.getZ(i)/400);
    bucket.land.push(g);
  };
  flat(-200,-200,200,200,0);
  if(!river)for(let k=1;k<=6;k++){
    const z1=HZ-5*(k-1), z0=k===6?-200:HZ-5*k, x1=HX-5*(k-1), x0=k===6?-200:HX-5*k;
    flat(x1,z0,200,z1,k*STEP);flat(x0,z0,x1,200,k*STEP);
  }
  show(bucket.land,K.grass,false,true);
  // the far hills: the home village's own ridge, drawn a second time; pulled in close and tall round the Hill village
  { const far=new T.Mesh(K.hills.geometry,K.hills.material);
    if(!river){far.scale.set(.8,1.35,.8);far.rotation.y=.9;far.position.y=3;}else far.rotation.y=2.1;
    root.add(far);P.ridge=far; }
  // --- earth: the square, a swept yard at every door, the way in and a path to every door (the home road atlas)
  const patch=(x,z,w,d,rot,y=0)=>{
    const g=new T.PlaneGeometry(w,d), uv=g.attributes.uv;
    for(let i=0;i<uv.count;i++)uv.setXY(i,.25+uv.getX(i)*.75,.625+uv.getY(i)*.375);
    bucket.earth.push(g.rotateX(-Math.PI/2).rotateY(rot).translate(x,y+.016,z));
  };
  const strip=(pts,half,y)=>{   // a band along a line: the road strip of the atlas, mirrored piece to piece so it never repeats with a seam
    const pos=[],nor=[],uv=[],idx=[];let along=0;
    pts.forEach(([x,z],i)=>{
      const a=pts[Math.max(0,i-1)], b=pts[Math.min(pts.length-1,i+1)], dx=b[0]-a[0], dz=b[1]-a[1], l=Math.hypot(dx,dz)||1;
      if(i)along+=Math.hypot(x-pts[i-1][0],z-pts[i-1][1]);
      const t=along/9%2, v=t>1?2-t:t;
      for(const s of [-1,1]){pos.push(x+dz/l*half*s,y,z-dx/l*half*s);nor.push(0,1,0);uv.push(s<0?0:.25,v);}
      if(i){const n=i*2;idx.push(n-2,n,n-1,n-1,n,n+1);}
    });
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);return g;
  };
  const line=(x0,z0,x1,z1,step=3)=>{
    const n=Math.max(1,Math.ceil(Math.hypot(x1-x0,z1-z0)/step));
    return Array.from({length:n+1},(_,i)=>[x0+(x1-x0)*i/n,z0+(z1-z0)*i/n]);
  };
  const bend=(rad)=>{   // the river's course at a distance from the bend's centre: in from the east, round, away south
    const pts=line(120,BEND.z-rad,BEND.x,BEND.z-rad,8);
    for(let i=1;i<=10;i++){const a=-Math.PI/2-i*Math.PI/20;pts.push([BEND.x+Math.cos(a)*rad,BEND.z+Math.sin(a)*rad]);}
    return pts.concat(line(BEND.x-rad,BEND.z,BEND.x-rad,130,8).slice(1));
  };
  patch(0,.6,15,13,0);
  for(const h of P.houses){const z=h.d/2+1.55;patch(h.x+Math.sin(h.rot)*z,h.z+Math.cos(h.rot)*z,4.6,3.4,h.rot,h.y);}
  if(river)bucket.earth.push(strip(bend(BEND.r-.5),1.7,.019));   // the trodden bank
  P.roads.forEach(([x0,z0,x1,z1],i)=>bucket.earth.push(strip(line(x0,z0,x1,z1),i?.85:1.1,.022)));
  show(bucket.earth,K.road,false,true);
  // --- the river: the pond's own water and wavelets, laid along the bend
  if(river && W.water){
    // Leave space under the timber deck. A transparent water layer drawn
    // across the span would obscure the planks at grazing angles.
    const mid=bend(BEND.r+BEND.half), bank=mid[0][1];
    const crossing=(width,y)=>{
      const a=strip([[120,bank],[75.4,bank]],width,y);
      const b=strip([[68.6,bank],...mid.filter(([x])=>x<68.6)],width,y);
      const merged=C.mergeGeometries([a,b],false);a.dispose();b.dispose();
      return merged;
    };
    const water=crossing(BEND.half,.03),waves=crossing(BEND.half-.15,.034);
    { const uv=water.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*4,.5); }       // across the pond's picture: shallow, deep, shallow
    { const uv=waves.attributes.uv,p=waves.attributes.position;for(let i=0;i<uv.count;i++)uv.setXY(i,p.getX(i)/6.2,p.getZ(i)/6.2); }
    const a=new T.Mesh(water,W.water.material), b=new T.Mesh(waves,W.waves.material);
    a.renderOrder=1;b.renderOrder=2;a.receiveShadow=true;root.add(a,b);
  }
  yield;
  // --- houses: the home village's builder, merged by material
  const lift=new T.Matrix4();
  for(const h of P.houses){
    const parts=K.house(h.x,h.z,h.rot,h.w,h.d,h.tiles);
    for(const [from,to] of [['walls',h.y?'high':'walls'],['vc','vc'],['tiles','tiles'],['thatch','thatch']])for(const m of parts[from]){
      bucket[to].push(m.geometry.applyMatrix4(lift.makeTranslation(0,h.y,0).multiply(m.matrixWorld)));
    }
    if(P.houses.indexOf(h)%3===2)yield;
  }
  show(bucket.walls,K.wallMat,true,true);
  // the wall's own shading darkens it under the eave by height above the ground: houses up on a step get the same wall without it
  show(bucket.high,P.high||(P.high=C.Mat({map:K.wallMat.map,roughness:.95})),true,true);
  show(bucket.thatch,K.thatchMat,true,false);show(bucket.tiles,K.tileMat,true,false);
  yield;
  // --- everything else that stands still, in the houses' vertex-coloured material: one draw
  const put=(g,hex,x,y,z,ry=0,rx=0,rz=0)=>bucket.vc.push(K.vc(g,hex).rotateZ(rz).rotateY(ry).rotateX(rx).translate(x,y,z));
  const box=(hex,x,y,z,w,h,d,ry,rx,rz)=>put(new T.BoxGeometry(w,h,d),hex,x,y,z,ry,rx,rz);
  const pole=(hex,x,y,z,r,h,top=r,rx,rz)=>put(new T.CylinderGeometry(top,r,h,7),hex,x,y,z,0,rx,rz);
  const hash=(x,y,z)=>{const v=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453;return v-Math.floor(v);};
  const stone=(x,y,z,sx,sy,sz,hex)=>{   // a lumpy boulder (corners that share a place move together, so it stays closed)
    const g=new T.SphereGeometry(1,9,6), p=g.attributes.position;
    for(let i=0;i<p.count;i++){const b=.78+.44*hash(Math.round(p.getX(i)*50),Math.round(p.getY(i)*50),Math.round(p.getZ(i)*50)+sx*9);p.setXYZ(i,p.getX(i)*b,p.getY(i)*b,p.getZ(i)*b);}
    g.scale(sx,sy,sz);g.computeVertexNormals();put(g,hex,x,y,z,rnd(0,6.28));
  };
  const shape=(pos,idx)=>{   // a hand-made shape, with what the merged mesh expects of every part (normals, a uv)
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(pos.length/3*2),2));
    g.setIndex(idx);g.computeVertexNormals();return g;
  };
  const wood=0x5e4630, bamboo=0x8a6a46, cane=0xb89a5a, cream=0xf1ead9, GREY=[0x8a8478,0x7c766c,0x9a9488,0x857f74,0x6f6a60], STONE=[0x9c8a70,0x8a775f,0xa8967c,0x917d64,0x7d6c58,0xb0a088];
  const cloth=[0xb8302a,0xe0b552,0x2f6f8a], accent=river?0x2f6f8a:0xb8302a;
  // the stall: bamboo posts, a striped cloth awning, a cane counter with the village's goods on it
  for(const x of [-2.05,2.05]){pole(bamboo,x,1.3,-3.95,.06,2.6);pole(bamboo,x,1.14,-1.86,.06,2.28);}
  if(river)for(let i=-5;i<=5;i++){
    box(i%2?cream:accent,i*.39,2.47,-2.9,.39,.035,2.35,0,.145);
    box(i%2?cream:accent,i*.39,2.19,-1.72,.39,.24,.03);
  }else{
    // the hill's stall: a roof of split-bamboo mats under straw, weighted with stones, on a dry-stone counter
    for(let i=-5;i<=5;i++)box(i%2?0xb89a5a:0xa5884e,i*.39,2.47,-2.9,.4,.05,2.4,0,.145);
    for(const z of [-3.7,-2.9,-2.1])box(bamboo,0,2.51+(z+2.9)*-.146,z,4.4,.05,.06,0,.145);
    for(const [x,z] of [[-1.6,-3.5],[1.3,-2.2],[.1,-3.1],[-.6,-2]])put(new T.SphereGeometry(.13,6,4).scale(1.2,.6,1),GREY[(x*7+9|0)%5],x,2.56+(z+2.9)*-.146,z,x);
  }
  box(wood,0,2.62,-3.95,4.3,.07,.07);box(wood,0,2.3,-1.86,4.3,.07,.07);
  box(cane,0,.98,-2.46,4.1,.07,.98);
  if(river){
    box(0x9a7a4a,0,.48,-1.99,4,.94,.05);
    for(const x of [-1.98,1.98])box(0x9a7a4a,x,.48,-2.46,.05,.94,.9);
  }else for(let c=0;c<3;c++)for(let x=-2+(c%2)*.25;x<1.95;){   // three courses of stone under the counter
    const l=Math.min(rnd(.45,.8),2-x);box(STONE[(R()*6)|0],x+l/2,.16+c*.31,-2.04,l-.03,.29,.3);x+=l;
  }
  for(const x of [-1.9,0,1.9])pole(bamboo,x,.48,-2.92,.05,.96);
  const pot=(x,y,z,s,hex=0x9a4c2a)=>{
    put(new T.SphereGeometry(.2*s,9,7).scale(1,.9,1),hex,x,y+.18*s,z);put(new T.CylinderGeometry(.075*s,.1*s,.09*s,9),0x8a4222,x,y+.39*s,z);
    put(new T.TorusGeometry(.085*s,.018*s,4,10).rotateX(Math.PI/2),0xb5633a,x,y+.44*s,z);
  };
  for(let i=-3;i<=3;i++){
    const x=i*.55;
    if(river)pot(x,1.015,-2.44,.72+.12*((i+3)%3),[0x9a4c2a,0xa85a32,0x8a4222][(i+3)%3]);
    else for(let j=0;j<=(i*i)%3+1;j++)box(cloth[(i+3+j)%3],x,1.05+j*.075,-2.42,.44,.07,.66,(j%2-.5)*.08);
  }
  // the gateway where the road comes in
  if(river){
    for(const x of [-1.74,1.74]){pole(wood,x,1.72,12,.13,3.44,.1);put(new T.CylinderGeometry(.2,.26,.16,8),0x7d6a4f,x,.08,12);}
    box(wood,0,3.36,12,4.3,.16,.2);
    for(let i=-5;i<=5;i++)put(new T.ConeGeometry(.17,.42,3).scale(1,1,.2),cloth[(i+5)%3],.34*i,3.06,12,0,Math.PI);
  }else{
    // the hill's way in: two piers of stacked field stone and a log laid across them
    for(const x of [-1.74,1.74]){
      for(let c=0;c<8;c++){   // courses of two stones, the joint turned from course to course, narrowing upward
        const w=.82-.035*c, cut=rnd(.4,.6), y=.18+c*.35, h=.33+rnd(0,.03);
        for(const [o,l] of [[-(1-cut)/2,cut],[cut/2,1-cut]]){
          if(c%2)box(STONE[(R()*6)|0],x+rnd(-.02,.02),y,12+o*w,w+rnd(-.05,.03),h,l*w-.025,rnd(-.04,.04));
          else box(STONE[(R()*6)|0],x+o*w,y,12+rnd(-.02,.02),l*w-.025,h,w+rnd(-.05,.03),rnd(-.04,.04));
        }
      }
      stone(x,2.98,12,.44,.2,.4,GREY[x>0?1:3]);
      stone(x+(x>0?.62:-.62),.16,12.35,.3,.22,.26,GREY[x>0?1:3]);stone(x+(x>0?.5:-.5),.1,11.6,.2,.14,.2,GREY[x>0?4:2]);
    }
    pole(wood,0,3.2,12,.12,4.7,.1,0,Math.PI/2);
  }
  yield;
  if(river){
    // big pots on the ground beside the stall, planks out over the water behind it and off the west bank, reeds,
    // cattails and stones along the banks, a few lily pads
    for(let i=0;i<3;i++)pot(-5.3+i*1.1,0,-3.5,1.7+.3*(i%2),[0x9a4c2a,0x8a4222,0xa85a32][i]);
    const jetty=(x,z,dx,dz,n)=>{
      for(let i=0;i<n;i++)box(i%2?0x6e5238:0x7a5c40,x+dx*i*.5,.2,z+dz*i*.5,dx?.46:1.7,.06,dz?.46:1.7,0,rnd(-.02,.02));
      for(const i of [1,n-2])for(const s of [-1,1])pole(wood,x+dx*i*.5+(dz?s*.8:0),.1,z+dz*i*.5+(dx?s*.8:0),.07,.9);
    };
    jetty(-3.3,-8.7,0,-1,9);jetty(-13.9,6.7,-1,0,10);
    // open plank boats: seven ribs with five points each, the ends narrowing and rising; darker inside, two seats, a pole
    const boat=(x,z,ry,len,y=.04,rz=0)=>{
      const N=7,M=5,pos=[],out=[],inn=[];
      for(let i=0;i<N;i++){
        const t=i/(N-1)*2-1, w=.5*Math.pow(1-t*t,.55)+.03, top=.46+.3*t*t, deep=.42*(1-.5*t*t);
        for(let j=0;j<M;j++){const a=j/(M-1)*Math.PI;pos.push(t*len/2,top-deep*Math.sin(a),-w*Math.cos(a));}
      }
      for(let i=0;i<N-1;i++)for(let j=0;j<M-1;j++){const a=i*M+j,b=a+M;out.push(a,b,a+1,a+1,b,b+1);inn.push(a,a+1,b,a+1,b+1,b);}
      const place=g=>g.rotateX(rz).rotateY(ry).translate(x,y,z);
      bucket.vc.push(place(K.vc(shape(pos,out),0x4a3a2a)),place(K.vc(shape(pos,inn),0x7a6248)));
      for(const t of [-.22,.2])bucket.vc.push(place(K.vc(new T.BoxGeometry(.16,.03,.86),0x8a6f50).translate(t*len,.4,0)));
      bucket.vc.push(place(K.vc(new T.CylinderGeometry(.022,.028,len*.95,5),bamboo).rotateZ(Math.PI/2).translate(.1,.47,.3)));
    };
    P.made={boats:3,palms:10,net:1};
    boat(-1.55,-11.6,Math.PI/2+.06,4.4);                 // tied up at the jetty behind the stall
    boat(-13.75,-3.4,1.92,3.9,.2,.16);                   // drawn up on the west bank, leaning on its side
    boat(-21.5,9.8,1.5,4.2);                             // out on the far side
    pole(wood,-2.35,.55,-12.9,.05,1.5);                  // the mooring post
    // a fishing net drying on a bamboo frame, with cane fish traps and floats at its foot
    for(const x of [-10.05,-7.15])pole(bamboo,x,1.15,-6.2,.05,2.3);
    box(bamboo,-8.6,2.24,-6.2,3.2,.05,.05);
    for(let i=0;i<=14;i++)box(0x6f6a58,-9.98+i*.197,1.3+.06*Math.sin(i*1.3),-6.2,.012,1.85,.012,0,.03*Math.sin(i*2.1));
    for(let j=0;j<8;j++)box(0x6f6a58,-8.6,.45+j*.235,-6.2+.012*Math.sin(j*1.7),2.86,.012,.012);
    for(let i=0;i<6;i++)put(new T.SphereGeometry(.05,5,4),i%2?0xd8c9a0:0xb8302a,-9.8+i*.48,.4,-6.2);
    for(const [x,z,ry] of [[-7.6,-7.1,.6],[-8.5,-7.35,2.3],[-9.6,-7,4.2]]){   // traps: a cane cone on its side with hoops
      put(new T.CylinderGeometry(.03,.2,.8,7,1,true),cane,x,.2,z,ry,0,Math.PI/2);
      for(const k of [.15,.5,.85])put(new T.TorusGeometry(.03+.17*k,.012,3,7).rotateY(Math.PI/2),0x7a5c34,x+Math.cos(ry)*(k-.5)*.8,.2,z-Math.sin(ry)*(k-.5)*.8,ry);
    }
    // palmyra palms on the far banks and behind the east row: a tall bare trunk, a round head of stiff fans
    const fan=(R,st)=>{
      const v=[], blades=Q?9:6, at=(k,r,y)=>{const t=(k/blades-.5)*4.1;return [st+Math.cos(t)*r,y,Math.sin(t)*r];};
      const tri=(a,b,c)=>v.push(...a,...b,...c,...a,...c,...b);
      tri([0,0,-.03],[0,0,.03],[st,0,0]);
      for(let k=0;k<blades;k++)tri([st,0,0],at(k+.02,R*.66,-.05),at(k+.5,R,.05)),tri([st,0,0],at(k+.5,R,.05),at(k+.98,R*.66,-.05));
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(v.length/3*2),2));g.setIndex([...Array(v.length/3).keys()]);g.computeVertexNormals();return g;   // indexed: the rest of the batch is
    };
    const palm=(x,z,h)=>{
      const lean=rnd(-.05,.05);
      put(new T.CylinderGeometry(.11,.19,h,6),0x4f463c,x,h/2,z,0,lean,lean);
      put(new T.SphereGeometry(.3,6,4),0x5a4a30,x,h+.05,z);
      // each leaf: a stalk and a round pleated fan with a cut edge, seen from both sides; the old ones hang at the bottom
      const n=Q?16:9;
      for(let i=0;i<n;i++){
        const a=i*2.4+rnd(-.15,.15), k=i/(n-1), droop=1.15-k*2.05+rnd(-.12,.12), R=rnd(.78,1), stalk=rnd(.55,.75);
        put(fan(R,stalk),[0x4a7a34,0x3f6a2e,0x57863a,0x35602a][i%4],x,h+.12,z,a,rnd(-.35,.35),droop);
      }
    };
    for(const [x,z] of [[-16,-23.2],[-4.5,-25.5],[3,-22.4],[11.5,-24],[22,-22.6],[-27.2,-12],[-29,3.5],[-27.4,17],[19.2,-3.6],[20.4,9.5]])palm(x,z,rnd(7,10.5));
    // stones standing out of the water, a sandbar with drift on it
    for(const [x,z,sc] of [[4.5,-14.6,.7],[5.6,-15.4,.4],[-19.2,-9.5,.8],[-18.2,2.5,.5],[-12,-16.2,.6]])stone(x,.02,z,sc,sc*.45,sc*.8,GREY[(x*3+20|0)%5]);
    put(new T.SphereGeometry(1,9,5).scale(3.4,.11,1.5),0xb9a98a,9.5,0,-16.6,.25);
    box(0x6e5a44,9.2,.13,-16.5,2.1,.09,.1,.5,0,.03);
    const edge=bend(BEND.r+.35);
    yield;
    edge.forEach(([x,z],i)=>{
      if(x>46 || z>60 || i%2 || Math.hypot(x+3.3,z+9.4)<1.7 || Math.hypot(x+14.6,z-6.7)<1.7)return;
      const cx=x+rnd(-.5,.5), cz=z+rnd(-.5,.5), n=Q?7:5;
      for(let b=0;b<n;b++){const h=rnd(.6,1.35);put(new T.ConeGeometry(.024,h,3),[0x4f7d35,0x5f8a3a,0x3e6b2c][b%3],cx+rnd(-.28,.28),h/2,cz+rnd(-.28,.28),0,rnd(-.2,.2),rnd(-.2,.2));}
      if(i%4===0){const qx=cx+rnd(-.1,.1),qz=cz+rnd(-.1,.1);put(new T.CylinderGeometry(.008,.008,1.15,3),0x6f7a3a,qx,.57,qz);put(new T.CylinderGeometry(.03,.03,.17,6),0x5a3a22,qx,1.17,qz);}
    });
    yield;
    bend(BEND.r-.2).forEach(([x,z],i)=>{if(x<40 && z<50 && i%3===1)stone(x+rnd(-.5,.5),.05,z+rnd(-.5,.5),rnd(.16,.4),rnd(.1,.22),rnd(.16,.34),GREY[i%5]);});
    yield;
    bend(BEND.r+2.2).forEach(([x,z],i)=>{
      if(x>30 || z>40 || i%3)return;
      const s=rnd(.26,.42);put(new T.CylinderGeometry(s,s,.012,10,1,false,.35,5.58),i%2?0x6aa84a:0x58953c,x+rnd(-1,1),.05,z+rnd(-1,1),rnd(0,6.28));
    });
  }else{
    // cloth drying and for sale on bamboo racks, the stone faces of the steps, boulders
    for(const z of [-7,-3,1]){
      for(const x of [-10,-5])pole(bamboo,x,1.4,z,.055,2.8);
      box(bamboo,-7.5,2.68,z,5.2,.06,.06);
      for(let j=0;j<4;j++){
        const x=-9.35+1.24*j, c=cloth[(j+(z+7)/4)%3];
        box(c,x,1.93,z,1.08,1.5,.03,0,(j%2-.5)*.05);
        for(const y of [1.34,2.5])box(cream,x,y,z,1.09,.06,.04,0,(j%2-.5)*.05);
      }
    }
    for(let k=1;k<=6;k++){
      // dry stone, two courses with broken joints on the near steps, one course of long stones further up
      const zr=HZ-5*(k-1), xr=HX-5*(k-1), y=(k-.5)*STEP, far=k>3?30:44, rows=k>3 || !Q?1:2, hh=STEP/rows;
      for(let c=0;c<rows;c++){
        const cy=(k-1)*STEP+(c+.5)*hh;
        for(let x=xr-rnd(0,.5);x<far;){const l=rnd(.7,1.5)*(3-rows);box(STONE[(R()*6)|0],x+l/2,cy,zr-.17+rnd(-.07,.07),l-.03,hh+(c===rows-1?rnd(0,.12):-.03),.44);x+=l;}
        for(let z=zr-rnd(0,.5);z<far;){const l=rnd(.7,1.5)*(3-rows);box(STONE[(R()*6)|0],xr-.17+rnd(-.07,.07),cy,z+l/2,.44,hh+(c===rows-1?rnd(0,.12):-.03),l-.03);z+=l;}
      }
      box(STONE[k%6],(far+200)/2,y,zr-.16,200-far,STEP+.06,.42);box(STONE[(k+2)%6],xr-.16,y,(far+200)/2,.42,STEP+.06,200-far);
      yield;
    }
    for(const [x,z,s] of P.rocks){
      stone(x,s*.42,z,s,s*.85,s*.9,GREY[(R()*5)|0]);
      stone(x+s*rnd(.8,1.2),s*.2,z+s*rnd(-.9,.9),s*.5,s*.4,s*.5,GREY[(R()*5)|0]);
      stone(x-s*rnd(.5,1),s*.14,z+s*rnd(.6,1.1),s*.34,s*.28,s*.34,GREY[(R()*5)|0]);
    }
    P.made={crags:7,piers:2,stair:1};
    // crags standing out of the upper steps, seen over the roofs
    for(const [x,z,sc] of [[14,-28.5,3],[-14.5,-30.5,3.4],[-27.5,-13,3.6],[-25.5,13.5,3],[3,-37,4.6],[-34,-29,5.2],[25,-33,3.8]]){
      const y=terrace(x,z)*STEP;
      stone(x,y+sc*.42,z,sc,sc*rnd(.95,1.3),sc*.85,GREY[(R()*5)|0]);
      stone(x+sc*.8,y+sc*.25,z+sc*.5,sc*.55,sc*.6,sc*.5,GREY[(R()*5)|0]);
      stone(x-sc*.7,y+sc*.16,z-sc*.4,sc*.4,sc*.34,sc*.45,STONE[(R()*6)|0]);
    }
    for(const [x,z,level] of stairs)for(let c=0;c<5;c++){
      const rise=STEP*(level-1)+.11+c*.22, run=1.35-c*.3;
      if(x===HX)box(STONE[c],x+run,rise,z,.34,.22,1.7);
      else box(STONE[c],x,rise,z+run,1.7,.22,.34);
    }
    for(const sd of [-1,1])for(let c=0;c<3;c++)stone(-1.2+sd*1.05,.12+c*.3,-18+c*-.45,.26,.2,.24,GREY[(c+sd+2)%5]);
    // low scrub along the foot of the steps and at the village's edge
    for(let i=0;i<(Q?34:20);i++){
      const north=i%2, a=rnd(-30,34), o=i%5===0?rnd(4,14):rnd(-2.2,-.7), x=north?a:HX-o, z=north?HZ-o:a*.9, r=rnd(.35,.75);
      if(Math.abs(x+1.2)<1.6 && z<-15 || P.houses.some(h=>Math.abs(h.x-x)<4 && Math.abs(h.z-z)<4))continue;
      const y=terrace(x,z)*STEP;
      put(new T.SphereGeometry(r,6,4).scale(1,.72,1),[0x3d5a2c,0x4a6a30,0x56703a,0x6a7a3c][i%4],x,y+r*.42,z,rnd(0,6));
      if(i%3===0)put(new T.SphereGeometry(r*.6,6,4).scale(1,.7,1),0x4f6a34,x+r*.8,y+r*.25,z+rnd(-.4,.4),rnd(0,6));
    }
    for(let i=0;i<24;i++){   // loose stones at the foot of the steps and up on them
      const north=i%2, a=rnd(-30,36), o=rnd(-1.6,22), x=north?a:HX-o, z=north?HZ-o:a, s=rnd(.2,.62), k=terrace(x,z);
      if(P.houses.some(h=>Math.abs(h.x-x)<4 && Math.abs(h.z-z)<4))continue;
      stone(x,k*STEP+s*.3,z,s,s*.7,s*.85,GREY[i%5]);
    }
  }
  yield;
  show(bucket.vc,K.houseVC,Q>=1,true);
  yield;
  // --- trees: the home village's trunk and canopy shapes in its tree material (one draw), leaf sprays on better phones
  const balls=[];
  for(const t of P.trees){
    bucket.tree.push(K.tree.trunkG(t.trunk*.62,t.trunk,t.h,6).translate(t.x,t.y+t.h/2,t.z));
    for(let k=0;k<t.n;k++){
      const r=rnd(t.r0,t.r1), b={x:t.x+rnd(-1,1)*t.spread,y:t.y+t.h+rnd(-.2,1.5),z:t.z+rnd(-1,1)*t.spread,r};
      bucket.tree.push(K.tree.leafG(r,k).translate(b.x,b.y,b.z));balls.push(b);
    }
    if(P.trees.indexOf(t)%(Q?3:6)===2)yield;
  }
  yield;
  show(bucket.tree,K.tree.mat,Q>=1,false);
  yield;
  const coat=C.leafCoat(balls);
  if(coat)root.add(coat);
  yield;
  // --- grass: the home village's clump and its wind, kept off the earth, the water and the houses
  { const src=C.cut.grass, want=[340,1600,5000][Q], im=new T.InstancedMesh(src.geometry,src.material,want);
    const m4=new T.Matrix4(), q=new T.Quaternion(), s=new T.Vector3(), at=new T.Vector3(), col=new T.Color(), up=new T.Vector3(0,1,0);
    const near=(x,z,[x0,z0,x1,z1],d)=>{const dx=x1-x0,dz=z1-z0,t=Math.max(0,Math.min(1,((x-x0)*dx+(z-z0)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-x0-dx*t,z-z0-dz*t)<d;};
    const clear=(x,z)=>{
      if(Math.abs(x)<7.8 && Math.abs(z-.6)<6.8)return false;
      if(river){const d=shore(x,z);if(d>BEND.r-1.7 && d<BEND.r+2*BEND.half+.7)return false;}
      else if(!onStep(x,z))return false;
      for(const h of P.houses){const c=Math.cos(h.rot),sn=Math.sin(h.rot),lx=(x-h.x)*c-(z-h.z)*sn,lz=(x-h.x)*sn+(z-h.z)*c;if(Math.abs(lx)<h.w/2+1.2 && lz>-h.d/2-.9 && lz<h.d/2+3.6)return false;}
      if(P.roads.some((r,i)=>near(x,z,r,i?1.15:1.4)))return false;
      return !P.walls.some(([wx,wz,w,d])=>Math.abs(x-wx)<w+.35 && Math.abs(z-wz)<d+.35);
    };
    let n=0;
    for(let tries=0;n<want && tries<want*5;tries++){
      const x=rnd(-34,36), z=rnd(-36,34);
      if(!clear(x,z))continue;
      const sc=rnd(.75,1.45), dry=R();
      at.set(x,river?0:terrace(x,z)*STEP,z);q.setFromAxisAngle(up,rnd(0,6.28));s.set(sc,sc*rnd(.8,1.3),sc);
      im.setMatrixAt(n,m4.compose(at,q,s));
      const sere=river?.18:.42;   // the hill's grass is drier
      col.setRGB(dry<sere?1.25:rnd(.8,1.1),dry<sere?1.05:rnd(.85,1.15),dry<sere?.7:rnd(.8,1.1));im.setColorAt(n++,col);
    }
    im.count=n;im.frustumCulled=false;im.receiveShadow=true;root.add(im); }
  yield;
  // --- the paintings on the house walls (the home village's own, once they have arrived)
  Promise.resolve(C.murals?.()).then(art=>{
    if(!art || !P.houses.length)return;
    const M=K.MURAL, full=M.y1-M.y0, cells=art.all.filter(c=>c.use!=='face'), geos=[], turn=new T.Matrix4();
    let n=id;
    for(const h of P.houses){
      for(const side of [-1,1]){
        const avail=h.w/2-M.edge-M.door;
        let c=cells[n%cells.length];
        for(let t=0;t<cells.length && (full*c.aspect>avail*1.15 || full*c.aspect<avail*.33);t++)c=cells[(n+t+1)%cells.length];
        let pw=full*c.aspect, ph=full;
        if(pw>avail){pw=avail;ph=pw/c.aspect;}
        const g=art.plane(c,pw,ph,n++%2===1);
        g.translate(side*(M.door+avail/2),(M.y0+M.y1)/2,h.d/2+M.off).applyMatrix4(turn.makeRotationY(h.rot).setPosition(h.x,h.y,h.z));
        geos.push(g);
      }
    }
    const m=new T.Mesh(C.mergeGeometries(geos,false),art.mesh.material);
    geos.forEach(g=>g.dispose());m.receiveShadow=true;m.renderOrder=1;root.add(m);
  }).catch(()=>{});
}

// Prefer one chunk per frame. A busy renderer can take seconds between frames,
// so let a foreground page make progress between paints too. Only one callback
// advances the iterator and a hidden tab waits for its next frame.
export function nextSceneryStep(step, clock=window){
  const frame=clock.requestAnimationFrame(()=>{clock.clearTimeout(timer);step();});
  const timer=clock.setTimeout(()=>{
    if(clock.document.hidden)return;
    clock.cancelAnimationFrame(frame);
    step();
  },80);
}

export function villages(C,S,W,save,tr,home,snapCam,pick){
  const {game,$,meta,THREE:T}=C;
  const counter=new T.Vector3(0,0,ROAD_Z-1.2),gate=new T.Vector3(0,0,ROAD_Z+12);
  const scenes=new Map(), lamps=new Map();
  let area=1,origin=null;
  let landscape=null;
  const outdoorFar=C.camera.far;
  const outside=()=>!S.inside && save.ch>=1 && !W.games?.active;
  const onRoad=()=>outside() && area===1 && game.p.pos.z<-32 && Math.hypot(game.p.pos.x,game.p.pos.z)>46.001;
  function surface(p){
    if (area!==1) return Math.abs(p.x)<7.6 && Math.abs(p.z-centre(area))<7 ? 'earth' : 'grass';
    if (p.x>68 && p.x<76 && p.z<=ROAD_Z-5.75 && p.z>=ROAD_Z-23.75) return 'bridge';
    if (p.z<-32 && nearest(p).d<=3) return 'road';
    return Math.hypot(p.x,p.z)>19.5 ? 'grass' : 'earth';
  }
  function roadBound(p){
    if(!outside() || p.z>-32)return false;
    const {s,t,d}=nearest(p);
    // Taper both shoulders over six metres. A sudden 3 m narrowing
    // would put walkers outside the road and trip the home boundary.
    const end=Math.abs(p.z-ROAD_Z+15)-9.5;
    const width=p.x>50 ? C.clamp(2.95+Math.max(0,end)*.5,2.95,6) : 6;
    if(d<=width)return true;
    // Do not snap an unrelated point on the village boundary onto a road.
    if(d>width+2 || (d>width && !onRoad()))return false;
    const x=s.x+t*s.dx,z=s.z+t*s.dz;
    p.x=x+(p.x-x)*width/d;p.z=z+(p.z-z)*width/d;
    return true;
  }
  function follow(){
    if(!outside()){
      if(landscape)landscape.visible=false;
      for(const [id,site] of scenes)site.root.visible=id===area;
      return;
    }
    const p=game.p.pos;
    if(!landscape && (W.rides.current || (area===1?p.z<-30:p.z-centre(area)>10)))landscape=country(C);
    if(!landscape)return;
    for(const id of [3,4]){
      const z=p.z-centre(id),near=Math.hypot(p.x,z)<145;
      if(near){
        const site=visit(id);
        if(area!==id)site.root.visible=true;
        if(site.plan.ridge)site.plan.ridge.visible=Math.hypot(p.x,z)<48;
      }else if(scenes.has(id))scenes.get(id).root.visible=false;
      // Only a real crossing changes area. A tyre or camera probe never does.
      if(area===1 && Math.abs(p.x)<7 && z>=10 && z<=15.7){
        switchTo(id); C.toast(tr(names[id]),1200);
      }else if(area===id && z>15.8){
        switchTo(1);origin=null;
        scenes.get(id).root.visible=true;
      }
    }
    const road=onRoad();
    landscape.visible=road || !!W.rides.current || (area===1?p.z<-28:p.z-centre(area)>8);
    C.kit.hills.visible=!road;
    C.skyMesh.position.z=road?p.z:centre(area);
  }
  function guide(){
    const p=game.p.pos;
    if(!outside() || (!W.rides.current && !onRoad()))return null;
    if(area!==1){
      const task=nextStop(meta.routes,area);
      if(task.from)return {pos:counter,text:tr(task.type)+' · '+tr(goods[task.from])};
      return {pos:gate,text:tr(names[task.to])};
    }
    if(p.z>-33)return {pos:new T.Vector3(-8,0,-40),text:tr(names[3])+' · '+tr(names[4])};
    const {s,t}=nearest(p),forward=game.p.vel.lengthSq()>.2?
      game.p.vel.x*s.dx+game.p.vel.z*s.dz>=0:Math.sin(game.p.yaw)*s.dx+Math.cos(game.p.yaw)*s.dz>=0;
    const id=forward?(s.route===2?4:3):1;
    const at=t+(forward?12:-12);
    const destination=centre(id)+(id===1?-40:12);
    let distance=Math.hypot(p.x-(id===1?-8:0),p.z-destination);
    if(!forward && s.route!==0)distance=Math.hypot(p.x,p.z-fork[1])+Math.abs(fork[1]+40);
    let text=tr(names[id]);
    if(Math.hypot(p.x,p.z-fork[1])<40){
      // Show the choices relative to the approach, including the return trip.
      const from=s.route;
      const [left,right]=[[3,4],[4,1],[1,3]][from];
      text=tr(names[left])+(from===0?' ↑':' ←')+'  ·  '+tr(names[right])+(from===1?' ↑':' →');
      distance=0;
    }
    return {pos:new T.Vector3(s.x+s.dx*at,0,s.z+s.dz*at),text,distance,road:true};
  }

  const canTravel=()=>!W.team?.passenger && S.on && !W.outdoors?.busy && save.ch>=1 && !S.inside && !W.rides.current && !S.dlg && !pick.on &&
    !S.rest && !S.dayCard && !S.cut && !(S.jy>0) && S.mode==='walk' && S.lock<=0;
  // A village is built on the first visit and kept (hidden) afterwards: later visits reuse every buffer and texture.
  // The land is there at once; the houses, props, trees and grass follow in small chunks.
  // somebody behind the counter: one of the game's own villagers, as soon as their models are in
  function staff(id,place){
    const keeper=place.people.length?null:villager(C,id===3?0:1);
    if(keeper){keeper.wrap.position.set(0,0,-3.5);place.root.add(keeper.wrap);place.people.push(keeper);}
  }
  function visit(id){
    if(scenes.has(id)){
      if(scenes.get(id).done)staff(id,scenes.get(id));
      return scenes.get(id);
    }
    const P=plan(id), root=new T.Group();
    lamps.set(id,P.houses.map(h=>({x:h.x,z:h.z+centre(id),rot:h.rot,d:h.d,y:h.y})));
    root.position.z=centre(id);root.name=names[id];C.scene.add(root);
    const build=scenery(C,W,id,P,root), place={root,walls:P.walls,roofs:P.roofs,people:P.people,done:false,ms:[],plan:P};
    const step=()=>{
      const t=performance.now(), last=build.next().done;
      place.ms.push(Math.round(performance.now()-t));   // what each step cost, for the tests
      if(last){place.done=true;staff(id,place);}else nextSceneryStep(step);
    };
    step();
    scenes.set(id,place);
    return place;
  }
  // The air of each place: the river lies in a light mist, the hill's far steps and crags stand in a bluer, nearer haze.
  // The weather (weather.js), when it runs, reads scene.userData.air and builds its own fog on it.
  const AIR={3:{near:36,far:150,tint:0xb7c9cf,k:.25},4:{near:27,far:128,tint:0xa9b6c8,k:.3}}, U=C.scene.userData;
  function air(id){
    const f=C.scene.fog;
    if(!f)return;
    if(!U.fog0)U.fog0={color:f.color.clone(),near:f.near,far:f.far};
    const a=AIR[id];
    U.air=a?{near:a.near,far:a.far,color:U.fog0.color.clone().lerp(new T.Color(a.tint),a.k)}:null;
    const to=U.air||U.fog0;
    f.color.copy(to.color);f.near=to.near;f.far=to.far;
  }
  function switchTo(id){
    if(area!==1)scenes.get(area).root.visible=false;
    area=id;air(id);
    // Keep the entire 220 m sky dome, but clip distant home scenery
    // beyond the village fog even on renderers without the CPU cull.
    C.camera.far=id===1?outdoorFar:Math.min(250,outdoorFar);
    C.camera.updateProjectionMatrix();
    counter.z=centre(id)-1.2;gate.z=centre(id)+12;
    C.skyMesh.position.z=centre(id);
    if(id!==1)visit(id).root.visible=true;
    U.waterDist=id===3?(x,z)=>BEND.r-shore(x,z-ROAD_Z):null;   // metres from the river's edge, for its sound (soundscape.js)
    U.lampsAt=id===1?null:Object.assign(lamps.get(id),{z0:centre(id)});   // where a lamp burns by a door at night (weather.js)
  }
  function travel(id){
    if(!canTravel() || ![1,3,4].includes(id) || id===area)return;
    W.games?.stop();
    if(game.menuOpen)C.closePause();
    const p=game.p;
    if(area===1)origin=onRoad()?null:{pos:p.pos.clone(),yaw:p.yaw,cam:S.camYaw};
    switchTo(id);
    if(id!==1)C.track?.(id===3?'go.river':'go.hill');
    if(id===1){
      p.pos.copy(origin?.pos||home);p.yaw=origin?.yaw||0;S.camYaw=origin?.cam||0;
      origin=null;
    }else{
      p.pos.set(0,0,centre(id)+5);p.yaw=Math.PI;S.camYaw=0;
    }
    p.vel.set(0,0,0);C.player().wrap.position.copy(p.pos);
    S.act=false;S.lock=.38;S.join=0;S.steps=0;S.near=null;S.label=null;
    $('prompt').hidden=true;$('actBtn').classList.add('off');
    snapCam();C.toast(tr(names[id]),1400);
  }
  function labels(){
    const bar=$('travelBar');
    bar.hidden=!canTravel();
    if(area!==1)$('farmGuide').hidden=true;
    if(bar.hidden)return;
    const state=routeState(meta.routes);
    const cargo=state[3]===1?3:state[4]===1?4:0;
    $('travelTitle').textContent=tr('You are in')+' '+tr(names[area])+(cargo?' · '+tr(goods[cargo]):area!==1?' · '+W.farm.balance()+' '+tr('coins'):'');
    for(const id of [1,3,4]){
      const btn=$('travel'+id);
      btn.hidden=id===area;
      btn.textContent='→ '+tr(names[id]);
      btn.onclick=()=>travel(id);
    }
  }
  function trade(type){
    const result=exchange(meta.routes,area,type);
    if(!result)return;
    const old=meta.routes;
    meta.routes=result.state;
    result.reward*=W.stock?.cartX?.()||1;   // the handcart (livestock.js) carries twice the load
    if(!W.farm.credit(result.reward)){
      meta.routes=old;C.toast(tr('Could not save. Try again.'),1900);return;
    }
    S.lock=.45;C.track?.(result.reward?'route.deliver':'route.collect');
    if(result.reward)C.social?.('deliver');   // with a friend beside you (social.js)
    C.toast(result.reward?'+'+result.reward+' '+tr('coins'):tr(goods[area])+' → '+tr(names[7-area]),2000);
    C.sfx.thud?.(.4);
  }
  function doorGuide(goal){
    const stair=area===4 && waypoint(game.p.pos,goal);
    if(!stair)return goal;
    const [x,z,level,down=false]=stair;
    return new T.Vector3(x+(down && x===HX?1.5:0),STEP*(level-Number(down)),centre(4)+z+(down && x!==HX?1.5:0));
  }
  function target(){
    const task=nextStop(meta.routes,area);
    if(task.type==='TRAVEL')return {pos:doorGuide(gate),text:tr('TRAVEL')+' → '+tr(names[task.to])};
    return {pos:doorGuide(counter),text:tr(task.type)+' · '+tr(goods[task.from])};
  }
  function action(){
    if(S.jy>0)return null;
    const task=nextStop(meta.routes,area),p=game.p.pos;
    if(p.distanceTo(gate)<2.1){
      const dest=task.to||1;
      return {label:'TRAVEL',text:names[dest],go:()=>travel(dest)};
    }
    if(p.distanceTo(counter)<2.15)return counterAction(task);
    return null;
  }
  function counterAction(task=nextStop(meta.routes,area)){
    return task.from?{label:task.type,text:goods[task.from],go:()=>trade(task.type)}:null;
  }
  function collide(p){
    if(p.z>centre(area)+15.8 && Math.abs(p.x)<6 && outside())return;
    if(area===4 && p===game.p.pos && !W.rides.current)hillWalk(p,centre(area));
    else {p.x=C.clamp(p.x,-13.6,15.8);p.z=C.clamp(p.z,centre(area)-16.6,centre(area)+15.8);}
    if(area===3){
      // the river: its bank is the edge of the land, straight to the north and west and round the bend between them
      const dx=p.x-BEND.x, dz=p.z-centre(area)-BEND.z, lim=BEND.r-.6;
      if(dx<0 && dz<0){
        const d=Math.hypot(dx,dz);
        if(d>lim){p.x=BEND.x+dx*lim/d;p.z=centre(area)+BEND.z+dz*lim/d;}
      }else if(-dz>lim)p.z=centre(area)+BEND.z-lim;
    }
    for(const [x,z,w,d] of scenes.get(area).walls){
      const dx=p.x-x,dz=p.z-centre(area)-z,a=w+.31-Math.abs(dx),b=d+.31-Math.abs(dz);
      if(a>0 && b>0){
        if(a<b)p.x+=Math.sign(dx||1)*a;else p.z+=Math.sign(dz||1)*b;
      }
    }
  }
  return {passenger(id){if([1,3,4].includes(id)&&area!==id){origin=null;switchTo(id);}},
    labels,action,target,collide,travel,gate,counter,counterAction,canTravel,roadBound,follow,guide,onRoad,surface,
    get houses(){return area===1?C.houses:scenes.get(area).plan.houses;},
    doorGuide,
    support(x,z,base) { return area===4 ? hillSupport(x,z-centre(area),base) : base; },
    get offset(){return centre(area);},
    get away(){return area!==1;},get area(){return area;},
    get built(){return area===1 || scenes.get(area).done;},
    get steps(){return area===1?[]:scenes.get(area).ms;},
    get made(){return area===1?{}:scenes.get(area).plan.made||{};},   // what stands here beyond houses and trees (for the tests)
    // called every frame while away (from the festival games' update): the people here breathe and shift
    update(dt){if(area!==1)for(const a of scenes.get(area).people)a.mixer.update(dt);},
    // the camera keeps clear of walls from the ground up, and of roofs, canopies and the hill's steps at their height
    blocked(q){
      const place=scenes.get(area), z=q.z-centre(area);
      return place.walls.some(([x,wz,w,d,h])=>q.y<h && Math.abs(q.x-x)<w+.3 && Math.abs(z-wz)<d+.3) ||
        place.roofs.some(([x,wz,w,d,y0,y1])=>q.y>y0 && q.y<y1 && Math.abs(q.x-x)<w && Math.abs(z-wz)<d);
    },
    stop(){if(landscape)landscape.visible=false;C.kit.hills.visible=true;C.skyMesh.position.z=0;for(const s of scenes.values())s.root.visible=false;if(area!==1){switchTo(1);game.p.pos.copy(origin?.pos||home);origin=null;}}
  };
}
