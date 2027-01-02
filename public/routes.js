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
// What stands in the open land between the villages. The places are worked out once, from a seed, as plain numbers:
// the walker, the wheels, the camera and the pictures all read the same list, so what stops you is always there to be seen.
const PLOTS=[[-52,-190,.2,3],[38,-150,-.3,3],[-45,-262,.1,2],[52,-232,.15,3],[-58,-318,-.2,2],[40,-300,.4,2],[-60,-498,.1,3],[-22,-520,-.15,2],[8,-484,.05,2],[-46,-610,.3,3],[58,-640,.2,2],[-40,-712,-.1,2],[52,-742,.1,3]];
const W_PLOT=11, D_PLOT=9;
function inPlots(x,z,pad){
  return PLOTS.some(([px,pz,rot,n])=>{
    const c=Math.cos(rot),s=Math.sin(rot),dx=x-px,dz=z-pz;
    return Math.abs(dx*c-dz*s)<n*W_PLOT/2+pad && Math.abs(dx*s+dz*c)<D_PLOT+pad;
  });
}
const CELL=8, cellOf=(x,z)=>(Math.floor(x/CELL)+64)*256+Math.floor(z/CELL)+160;
export function openLand(land){
  const rand=rng(583), grid=new Map(), trees=[], rocks=[], stacks=[], mounds=[], bushes=[];
  const add=o=>{const k=cellOf(o.x,o.z);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(o);return o;};
  const spot=(x,z,road,pad)=>{
    if(z>-58 || (x<-22 && z>-140 && z<-83) || nearest({x,z}).d<road || inPlots(x,z,pad))return false;   // the lakeside farm keeps its own ground
    for(const id of [3,4])if(Math.abs(x)<46 && Math.abs(z-centre(id))<40)return false;                  // so do the villages
    if(river(x,z-ROAD_Z,true)[0]<9.5 || terrace(x,z-centre(4))>0 || z<centre(4)+34)return false;
    if(z>-104 && Math.hypot(x,z)<102 && x>0)return false;                                              // the home village's far plots
    return [[0,0],[2.5,0],[-2.5,0],[0,2.5],[0,-2.5]].every(([a,b])=>land.height(x+a,z+b)<-.1);
  };
  const free=(x,z,r)=>{for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const o of grid.get(cellOf(x+a*CELL,z+b*CELL))||[])if(Math.hypot(o.x-x,o.z-z)<o.r+r)return false;return true;};
  const tree=(x,z)=>{const h=3.2+rand()*3.4;trees.push(add({x,z,r:.42,top:h,h,cr:2.1,cy:h-.5,kind:(rand()*3)|0,s:rand()}));};
  // shade trees along the road, groves and lone trees over the rest
  for(const s of legs)for(let t=5;t<s.len;t+=9+rand()*11){
    const side=(rand()<.5?-1:1)*(6.5+rand()*8), x=s.x+t*s.dx+side*s.dz, z=s.z+t*s.dz-side*s.dx;
    if(spot(x,z,5.5,1) && free(x,z,3.4))tree(x,z);
  }
  for(let i=0;i<78;i++){
    const x=(rand()*2-1)*98, z=-60-rand()*750, n=rand()<.45?3+(rand()*4|0):1;
    for(let k=0;k<n;k++){const a=rand()*6.28,r=k?3+rand()*6:0,u=x+Math.cos(a)*r,v=z+Math.sin(a)*r;if(spot(u,v,6,1.5) && free(u,v,2.7))tree(u,v);}
  }
  for(let i=0;i<52;i++){
    const x=(rand()*2-1)*98, z=-60-rand()*750;
    for(let k=0,n=1+(rand()*4|0);k<n;k++){const r=k?.3+rand()*.5:.6+rand()*1.3,u=x+(k?(rand()-.5)*5:0),v=z+(k?(rand()-.5)*5:0);
      if(spot(u,v,4.5+r,r) && free(u,v,r))rocks.push(add({x:u,z:v,r:r*.92,top:r*1.15,s:r,y:rand()*6.28}));}
  }
  for(let i=0;i<34;i++){const x=(rand()*2-1)*96,z=-60-rand()*750,r=.38+rand()*.3;if(spot(x,z,5,1) && free(x,z,r+.4))mounds.push(add({x,z,r,top:r*3,s:r,y:rand()*6.28}));}
  for(const [x,z,rot,n] of PLOTS)for(const sd of [-1,1]){const u=x+Math.cos(rot)*(n*W_PLOT/2+2)*sd,v=z-Math.sin(rot)*(n*W_PLOT/2+2)*sd;if(spot(u,v,5,.4) && free(u,v,1.4))stacks.push(add({x:u,z:v,r:.95,top:2.8}));}
  for(let i=0;i<210;i++){const x=(rand()*2-1)*100,z=-60-rand()*750;if(spot(x,z,4.2,.6))bushes.push({x,z,s:.45+rand()*.55,y:rand()*6.28,k:i});}   // you wade through these
  // the places were given out as if the river ran straight, so that everything keeps the place it had; what its swings run into is gone
  const dry=o=>riverD(o.x,o.z-ROAD_Z)>8.6+(o.s>.9 && o.r>.9?o.r:0);
  for(const list of [trees,rocks,stacks,mounds,bushes])list.splice(0,list.length,...list.filter(dry));
  for(const [k,c] of grid)grid.set(k,c.filter(dry));
  return {land,trees,rocks,stacks,mounds,bushes,add,
    around(x,z,fn){for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){const c=grid.get(cellOf(x+a*CELL,z+b*CELL));if(c)for(const o of c)fn(o);}}};
}
// The road, the bridge and everything above, built a stretch at a time after the first step out of the village.
function country(C,open){
  const T=C.THREE, K=C.kit, Q=C.QUALITY, root=new T.Group(), rand=rng(971), LEN=80;
  root.name='Village roads';
  // The valley's grass and its road are the home ground and the home roads carried on: put into the same meshes, they cost no draw of their own.
  const carryOn=(mesh,parts)=>{
    const g=C.mergeGeometries([mesh.geometry,...parts],false);parts.forEach(p=>p.dispose());
    mesh.geometry.dispose();mesh.geometry=g;mesh.userData.away=null;   // measured again (awayHide)
  };
  const field=new T.PlaneGeometry(480,1060).translate(0,420,-.06);   // a hand's breadth under the home ground, and after it in the list: what that hides is not painted
  const uv=field.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*1.2,uv.getY(i)*2.65);
  carryOn(K.ground,[field]);
  const track=[],wood=[];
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
  }
  // Timber crossing with low rails over the existing river mesh.
  for(let i=0;i<36;i++)box(BRIDGE,.06,ROAD_Z-6-i*.5,7,.055,.48);
  for(const x of [BRIDGE-RAIL,BRIDGE+RAIL]){
    for(let i=0;i<=6;i++)box(x,.52,ROAD_Z-6-i*3,.16,1,.16);
    box(x,.92,ROAD_Z-15,.15,.14,18.4);
  }
  const batch=(parts,material,parent=root,cast=false)=>{
    if(!parts.length)return null;
    const m=new T.Mesh(C.mergeGeometries(parts,false),material);
    m.receiveShadow=true;m.castShadow=cast;parent.add(m);parts.forEach(g=>g.dispose());return m;
  };
  carryOn(K.roads,track);
  K.stretches.push({x:BRIDGE,z:ROAD_Z-15,w:5,l:11,parts:[[batch(wood,new T.MeshLambertMaterial({color:0x995932})),1e9]]});
  C.scene.add(root);
  const m4=new T.Matrix4(), q=new T.Quaternion(), up=new T.Vector3(0,1,0), at=new T.Vector3(), sc=new T.Vector3();
  const GREY=[0x8a7d70,0x9a8a78,0x776b62,0xa3917c];
  const part=(g,hex)=>K.vc(g.index?g.toNonIndexed():g,hex);   // one kind of geometry, so that they merge
  // A stretch of the valley, 80 m long and as wide as the land: few and big, because a phone counts draw calls. It is
  // made in four steps (a `yield` ends one) so that no frame waits long for it.
  function* stretch(n){
    const z1=-50-n*LEN, z0=z1-LEN, here=o=>o.z<=z1 && o.z>z0, g=new T.Group(), wood=[], balls=[], vc=[], plots=[], fields=[];
    // `reach`: how deep in the picture it is still worth drawing (awayHide in index.html); stones and stalks are a dot long before the haze has them
    const parts=[], show=(o,reach=1e9)=>{if(o){g.add(o);parts.push([o,reach]);}};
    root.add(g);K.stretches.push({x:0,z:(z0+z1)/2,w:108,l:LEN/2+4,parts});
    for(const t of open.trees.filter(here)){
      const {x,z,h,kind,s}=t;
      wood.push(K.tree.trunkG(.15+s*.05,.28+s*.1,h,6).translate(x,h/2,z));
      for(let k=0;k<(Q?5:4);k++){
        const r=kind===1?1.6-k*.17:1.25+rand()*.65+(Q?0:.15), a=k*(Q?1.26:1.57)+s*6;
        const b=kind===0?{x:x+Math.cos(a)*(k?1.6:0),y:h+(k?rand()*.5:1),z:z+Math.sin(a)*(k?1.6:0),r}:kind===1?{x:x+rand()-.5,y:h+k*.7,z:z+rand()-.5,r}:{x:x+rand()*2-1,y:h+rand()*1.5,z:z+rand()*2-1,r};
        wood.push(K.tree.leafG(r,k).translate(b.x,b.y,b.z));balls.push(b);(t.balls??=[]).push(b);
      }
    }
    for(const {x,z,s,y,k} of open.bushes.filter(here))for(let j=0;j<2;j++){   // bushes: small crowns on the ground
      const b={x:x+(j?s*.8*Math.cos(y):0),y:s*(j?.26:.36),z:z+(j?s*.8*Math.sin(y):0),r:s*(j?.66:.92)};
      wood.push(K.tree.leafG(b.r,k+j).scale(1,.82,1).rotateY(y+j).translate(b.x,b.y,b.z));if(Q)balls.push(b);
    }
    show(batch(wood,K.tree.mat,g,Q>=1));yield;
    for(const {x,z,s,y} of open.rocks.filter(here)){
      const g=new T.DodecahedronGeometry(1,Q?1:0).scale(s,s*.86,s*.92).rotateY(y);
      vc.push(part(g.translate(x,s*.36,z),GREY[(rand()*4)|0]));
    }
    for(const {x,z,s,y} of open.mounds.filter(here))for(let k=0;k<4;k++){   // termite mounds: red earth fingers
      const h=s*(k?1.3+rand()*1.3:3), r=s*(k?.42:.62), a=y+k*2.1, d=k?s*.5:0;
      vc.push(part(new T.CylinderGeometry(r*.32,r,h,7).translate(x+Math.cos(a)*d,h/2-.05,z+Math.sin(a)*d),k%2?0x9c5a36:0x8a4d2e));
    }
    // paddy plots two deep, in the home fields' own material: ripe or cut to stubble
    for(const [px,pz,rot,n] of PLOTS)if(here({x:px,z:pz})){
      const c=Math.cos(rot),s=Math.sin(rot);
      for(let a=0;a<n;a++)for(let b=0;b<2;b++){
        const w=W_PLOT-.5,d=D_PLOT-.5,q=new T.PlaneGeometry(w,d),u=q.attributes.uv,gold=(a+b*2+n)%3?0:.5;
        for(let i=0;i<4;i++)u.setX(i,gold+u.getX(i)*.5);
        q.setAttribute('sides',new T.Float32BufferAttribute([0,w,0,d, w,0,0,d, 0,w,d,0, w,0,d,0],4));
        const lx=(a-(n-1)/2)*W_PLOT,lz=(b-.5)*D_PLOT;
        if(!gold)fields.push({x:px+lx*c+lz*s,z:pz-lx*s+lz*c,rot,vert:plots.length*4,gold:true,n:0,cut:0});
        plots.push(q.rotateX(-Math.PI/2).rotateY(rot).translate(px+lx*c+lz*s,.03,pz-lx*s+lz*c));
      }
    }
    show(batch(vc,K.houseVC,g,Q>=1),Q?140:90);
    const land=batch(plots,C.fieldMat,g);if(land)land.renderOrder=-1;show(land);
    // The ripe ones carry standing paddy in planted rows, like the first ring of fields at home: you wade through it, and the sickle cuts it.
    const tuft=C.paddyTuft;
    if(fields.length && tuft){
      const SP=[1.05,.8,.7][Q], rows=[];
      for(const f of fields){
        const c=Math.cos(f.rot),s=Math.sin(f.rot);f.mesh=land;
        for(let v=.9-D_PLOT/2;v<D_PLOT/2-.8;v+=SP)for(let u=.9-W_PLOT/2;u<W_PLOT/2-.8;u+=SP*.92){
          const a=u+rand()*.28-.14,b=v+rand()*.28-.14;f.n++;
          rows.push({kind:1,x:f.x+a*c+b*s,z:f.z-a*s+b*c,yaw:rand()*6.28,s:.8+rand()*.25,sy:1+rand()*.3,field:f,cut:false});
        }
      }
      const im=new T.InstancedMesh(tuft.geometry,tuft.material,rows.length);im.name='open paddy';
      rows.forEach((r,i)=>{im.setMatrixAt(i,m4.compose(at.set(r.x,.02,r.z),q.setFromAxisAngle(up,r.yaw),sc.set(r.s,r.sy,r.s)));r.i=i;r.im=im;C.cut.plant?.(r);});
      im.computeBoundingSphere();show(im,Q?130:85);
    }
    yield;
    const straw=C.cut?.straw, piles=open.stacks.filter(here);
    if(straw && piles.length){const m=new T.Mesh(straw.join(piles.map(o=>straw.stack().translate(o.x,0,o.z))),C.cut.strawMat);m.castShadow=m.receiveShadow=true;show(m,140);}
    yield;
    const coat=C.leafCoat(balls);
    if(coat){coat.removeFromParent();coat.computeBoundingSphere();coat.frustumCulled=true;show(coat);}
  }
  // Grass that goes with you: a square of clumps laid out like tiles. As you walk, the row that falls behind is laid
  // again in front, always in the same places, so the whole land has grass and only this square of it is ever drawn.
  const src=C.cut.grass, SIZE=[44,60,84][Q], count=[230,1100,3200][Q], blades=new T.InstancedMesh(src.geometry,src.material,count);
  const seed=[], col=new T.Color();
  for(let i=0;i<count;i++){
    const s=.75+rand()*.7, dry=rand();
    seed.push([rand()*SIZE,rand()*SIZE,rand()*6.28,s,s*(.8+rand()*.5)]);
    col.setRGB(dry<.25?1.25:.8+rand()*.3,dry<.25?1.05:.85+rand()*.3,dry<.25?.7:.8+rand()*.3);blades.setColorAt(i,col);
  }
  blades.frustumCulled=false;blades.receiveShadow=true;blades.name='open grass';blades.count=0;root.add(blades);
  let laidX=1e9,laidZ=1e9;
  const grows=(x,z)=>{
    if(Math.hypot(x,z)<48 || nearest({x,z}).d<3.4 || riverD(x,z-ROAD_Z)<7.4 || inPlots(x,z,.2) || terrace(x,z-centre(4))>0)return false;
    if(x<-26 && x>-88 && z<-87 && z>-136)return false;
    for(const id of [3,4])if(x>-35 && x<37 && Math.abs(z-centre(id))<36)return false;
    if(C.fieldAt?.(x,z))return false;
    return true;
  };
  function grass(x,z){
    if(Math.hypot(x-laidX,z-laidZ)<SIZE*.09)return;
    laidX=x;laidZ=z;let n=0;
    for(const [a,b,yaw,s,sy] of seed){
      const u=x-SIZE/2+(((a-x+SIZE/2)%SIZE)+SIZE)%SIZE, v=z-SIZE/2+(((b-z+SIZE/2)%SIZE)+SIZE)%SIZE;
      const y=open.land.height(u,v);
      if(y>4.5 || !grows(u,v))continue;   // it climbs the foot of the hills
      blades.setMatrixAt(n++,m4.compose(at.set(u,Math.max(0,y-.04),v),q.setFromAxisAngle(up,yaw),sc.set(s,sy,s)));
    }
    blades.count=n;blades.instanceMatrix.needsUpdate=true;
  }
  const todo=Array.from({length:Math.ceil(760/LEN)},(_,n)=>n);let now=null;
  const step=()=>{
    if(!now){   // the stretch nearest you first
      const z=C.game.p.pos.z;todo.sort((a,b)=>Math.abs(z+50+(a+.5)*LEN)-Math.abs(z+50+(b+.5)*LEN));
      now=stretch(todo.shift());
    }
    if(now.next().done)now=null;
    if(now || todo.length)nextSceneryStep(step);else root.userData.done=true;
  };
  step();
  root.userData.follow=grass;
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
// The steps run west and north of the village. The western ones end in a stone face to the south (HS), so in the open
// land they are a hill you can walk round, not a line you cannot cross. How far a spot lies into the hill:
const HS=52, into=(x,z)=>Math.max(HZ-z,Math.min(HX-x,HS-z));
// Returns how far you hopped down: with `hop`, whoever walks over the edge of a step comes down on the one below it.
export function hillWalk(p,offset,feet=true,hop=false){
  let x=p.x,z=p.z-offset;
  if(feet)for(const [sx,sz,level] of stairs){
    const west=sx===HX, depth=west?x-sx:z-sz, off=west?z-sz:x-sx;
    if(Math.abs(off)>=.72 || depth<-.6 || depth>=1.5 || p.y<STEP*(level-1)-.01 || p.y>STEP*level+.01)continue;
    const y=depth<=0?STEP*level:STEP*(level-1+(1.5-depth)/1.5), along=depth<=0?off:Math.min(.42,Math.max(-.42,off));
    if(west)z=sz+along;else x=sx+along;
    p.set(x,y,offset+z);return 0;
  }
  // stay on the step you are on: its own edge and the face of the next one are the only things in the way
  let k=feet?Math.min(6,Math.max(0,Math.round(p.y/STEP))):0;
  const from=k;
  if(hop)while(k && into(x,z)<5*(k-1))k--;
  const lo=k?5*(k-1)+.15:-Infinity, hi=k<6?5*k-.15:Infinity;
  if(HZ-z>hi)z=HZ-hi;
  if(Math.min(HX-x,HS-z)>hi){if(HX-x<HS-z)x=HX-hi;else z=HS-hi;}
  if(into(x,z)<lo){
    const wx=Math.max(0,lo-(HX-x)), wz=Math.max(0,lo-(HS-z)), n=lo-(HZ-z);
    if(n<=Math.hypot(wx,wz))z=HZ-lo;else {x-=wx;z-=wz;}
  }
  if(feet)p.set(x,STEP*k,offset+z);else {p.x=x;p.z=offset+z;}
  return STEP*(from-k);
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
const terrace=(x,z)=>Math.min(6,Math.max(0,Math.ceil(into(x,z)/5)));
const onStep=(x,z)=>{const k=terrace(x,z),e=into(x,z)-5*(k-1);return !k || k===6 || (e>1 && e<4.3);};   // not on a step's edge
// It comes in from the eastern hills, rounds the village, runs south and turns away into the western hills, so it
// crosses the whole valley. The course at a distance from the bend's centre (BEND.r + BEND.half = the middle of the water):
const TURN={x:-34.6,z:40,r:29}, BRIDGE=72, RAIL=3.35;
const line=(x0,z0,x1,z1,step=3)=>{
  const n=Math.max(1,Math.ceil(Math.hypot(x1-x0,z1-z0)/step));
  return Array.from({length:n+1},(_,i)=>[x0+(x1-x0)*i/n,z0+(z1-z0)*i/n]);
};
// Its two long legs swing from side to side like a river, not like a canal (2 Jan): from x, to x, how many metres. Not
// behind the houses of the village (x < 16) and not at the bridge.
const SWINGS=[[16,60,4.2],[84,140,-4.2],[-96,-38,4.2]];
function swing(x){   // how far to the south the middle lies there, and how steeply it goes
  for(const [a,b,k] of SWINGS)if(x>a && x<b){
    const w=Math.PI/(b-a),t=(x-a)*w,s=Math.sin(t),c=Math.cos(t),s2=Math.sin(2*t),c2=Math.cos(2*t);
    return [k*s2*s,k*w*(2*c2*s+s2*c)];
  }
  return [0,0];
}
// The middle of the water from east to west: x, z, and the way toward the village's side.
function course(step=2.4){
  const R=BEND.r+BEND.half, out=TURN.r-R, pts=[];
  const leg=(x0,x1,z0)=>{for(const [x] of line(x0,0,x1,0,step)){const [f,g]=swing(x),l=Math.hypot(g,1);pts.push([x,z0+f,-g/l,1/l]);}};
  leg(140,BRIDGE+3.4,BEND.z-R);leg(BRIDGE+3.4,BRIDGE-3.4,BEND.z-R);leg(BRIDGE-3.4,BEND.x,BEND.z-R);
  for(let i=1;i<=12;i++){const a=-Math.PI/2-i*Math.PI/24,c=Math.cos(a),s=Math.sin(a);pts.push([BEND.x+c*R,BEND.z+s*R,-c,-s]);}
  for(const [,z] of line(0,BEND.z,0,TURN.z,step).slice(1))pts.push([BEND.x-R,z,1,0]);
  for(let i=1;i<=12;i++){const a=i*Math.PI/24,c=Math.cos(a),s=Math.sin(a);pts.push([TURN.x+c*out,TURN.z+s*out,c,s]);}
  leg(TURN.x,-140,TURN.z+out);
  return pts.filter(([x,z],i)=>!i || Math.hypot(x-pts[i-1][0],z-pts[i-1][1])>.01);
}
// metres from the middle of the river (village coordinates), and the way out of it
function onLeg(x,z,z0,still){
  if(still)return [z-z0,0,1];   // as if it ran straight
  let u=x;
  if(Math.abs(z-z0)<24)for(let i=0;i<3;i++){const [f,g]=swing(u);u-=(u-x+(z0+f-z)*g)/(1+g*g);}
  const [f,g]=swing(u),l=Math.hypot(g,1);
  return [((u-x)*g+z-z0-f)/l,-g/l,1/l];
}
function river(x,z,still){
  const R=BEND.r+BEND.half, out=TURN.r-R; let d,nx,nz;
  if(x>=BEND.x)[d,nx,nz]=onLeg(x,z,BEND.z-R,still);
  else if(z<BEND.z){const dx=x-BEND.x,dz=z-BEND.z,l=Math.hypot(dx,dz)||1e-6;d=R-l;nx=-dx/l;nz=-dz/l;}
  else if(z<TURN.z || x>TURN.x+out*3){d=x-(BEND.x-R);nx=1;nz=0;}
  else if(x>TURN.x){const dx=x-TURN.x,dz=z-TURN.z,l=Math.hypot(dx,dz)||1e-6;d=l-out;nx=dx/l;nz=dz/l;}
  else [d,nx,nz]=onLeg(x,z,TURN.z+out,still);
  return d<0?[-d,-nx,-nz]:[d,nx,nz];
}
const JETTIES=[[-4,-12.8,-2.6,-8],[-18.5,6,-13,7.4]];   // planks over the water, x0 z0 x1 z1
const riverD=(x,z)=>river(x,z)[0];
const shore=(x,z)=>BEND.r+BEND.half-riverD(x,z);   // as before: land up to BEND.r, then water
const LOOKS=[
  ['man',{Skin:0x5a3720,Shirt:0xf1ead9,Pants:0x8a5a2b,Belt:0xe0b552,Hair:0x1a120c,Gamchha:0xc8372d}],
  ['woman',{Skin:0xa66f4c,Shirt:0xd9b54a,Pants:0x8a2a22,Hair:0x120c08,Necklace:0xd8352a,Bangles:0xf2b134}],
  ['man',{Skin:0x5e3a22,Shirt:0x2f6f8a,Pants:0x3b3a36,Hair:0x15100c,Gamchha:0xf1ead9}],
  ['woman',{Skin:0xb07a56,Shirt:0x2f7a46,Pants:0xe8c547,Hair:0x120c08,Necklace:0xf2b134,Bangles:0xd8352a}],
  ['man',{Skin:0x6e4630,Shirt:0x8a3b6e,Pants:0x8a5a2b,Hair:0x1a120c,Gamchha:0xe8b33c}],
  ['woman',{Skin:0x9a6646,Shirt:0xc0562a,Pants:0x1f5e8a,Hair:0x120c08,Necklace:0x2f7ad9,Bangles:0xc9c9c9}]];
// A villager from the game's own character models, dressed the way index.html dresses the home crowd. Null until the
// models are in (they load after PLAY): the caller then has nobody rather than a stand-in.
export function villager(C,i,height=1.64){
  const [kind,colors]=LOOKS[i%LOOKS.length], model=C.loaded?.[kind];
  if(!model || !C.actor)return null;
  const a=C.actor(model,height,true);a.kind=kind;C.giveFace?.(a,kind);
  C.tint(a,colors);
  if(kind!=='man')C.tint(a,{Sari:colors.Shirt,SariBorder:colors.Pants,Pallu:colors.Shirt,Shirt:colors.Pants,Vest:colors.Pants,Pants:colors.Shirt});
  else if(i%4!==2)C.wearDhoti?.(a,...C.DHOTI[i%5]);
  a.play('Idle');a.actions.Idle.time=i*.37;
  return a;
}
const PALMS=[[-16,-23.2],[-4.5,-25.5],[3,-22.4],[11.5,-24],[22,-22.6],[-27.2,-12],[-29,3.5],[-27.4,17],[19.2,-3.6],[20.4,9.5]], CRAGS=[[14,-28.5,3],[-14.5,-30.5,3.4],[-27.5,-13,3.6],[-25.5,13.5,3],[3,-37,4.6],[-34,-29,5.2],[25,-33,3.8]];
// Clip the whole head-to-lens segment against village scenery. Sampling at
// intervals missed thin cloth, nets and even trunks close to the player.
// Columns have foot clearance in XZ. Roofs also have an underside.
export function crossesScenery(place,offset,p,c){
  const x=p.x,y=p.y+1.4,z=p.z-offset, dx=c.x-x,dy=c.y-y,dz=c.z-p.z;
  for(let layer=0;layer<2;layer++){
    const boxes=layer?place.roofs:place.walls, pad=layer?0:.19;
    for(const box of boxes){
      const X=box[0]-x,Z=box[1]-z,w=box[2]+pad,d=box[3]+pad;
      if(Math.abs(X)>w+Math.abs(dx) || Math.abs(Z)>d+Math.abs(dz))continue;
      let lo=0,hi=1;
      if(dx){
        const a=(X-w)/dx,b=(X+w)/dx;
        lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
      }
      if(dz){
        const a=(Z-d)/dz,b=(Z+d)/dz;
        lo=Math.max(lo,Math.min(a,b));hi=Math.min(hi,Math.max(a,b));
      }
      if(lo>hi)continue;
      const bottom=layer?box[4]:-Infinity,top=layer?box[5]:box[4];
      if(y+dy*(dy<0?hi:lo)<top && y+dy*(dy<0?lo:hi)>bottom)return true;
    }
  }
  return false;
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
    for(const [x,z] of PALMS)P.walls.push([x,z,.2,.2,7]);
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
    for(const [x,z,s] of CRAGS)P.walls.push([x,z,s*.82,s*.7,terrace(x,z)*STEP+s*1.4]);
    // the steps themselves, for the camera
    for(let k=1;k<=6;k++){
      const z1=HZ-5*(k-1), z0=k===6?-170:HZ-5*k, x1=HX-5*(k-1), x0=k===6?-170:HX-5*k;
      P.roofs.push([(x1+170)/2,(z0+z1)/2,(170-x1)/2,(z1-z0)/2,-1,k*STEP+.35],[(x0+x1)/2,(z0+HS-5*(k-1))/2,(x1-x0)/2,(HS-5*(k-1)-z0)/2,-1,k*STEP+.35]);
    }
  }
  for(const h of P.houses){
    const side=Math.abs(Math.sin(h.rot))>.5, hw=(side?h.d:h.w)/2+.25, hd=(side?h.w:h.d)/2+.25;
    P.walls.push([h.x,h.z,hw,hd,h.y+2.7]);
    P.roofs.push([h.x,h.z,hw+.6,hd+.6,h.y+2.4,h.y+5]);
    h.door=[h.x+Math.sin(h.rot)*(h.d/2+.8),h.z+Math.cos(h.rot)*(h.d/2+.8)];
    if(h.to)P.roads.push([...h.door,...h.to]);
  }
  P.trees=P.trees.filter(t=>(t.z<16 || Math.abs(t.x)>5) && (!river || riverD(t.x,t.z)>7) && nearest({x:t.x,z:t.z+centre(id)}).d>4.6);
  for(const t of P.trees){
    P.walls.push([t.x,t.z,.3,.3,t.y+t.h]);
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
    flat(x1,z0,200,z1,k*STEP);flat(x0,z0,x1,HS-5*(k-1),k*STEP);
  }
  show(bucket.land,K.grass,false,true,1);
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
  patch(0,.6,15,13,0);
  for(const h of P.houses){const z=h.d/2+1.55;patch(h.x+Math.sin(h.rot)*z,h.z+Math.cos(h.rot)*z,4.6,3.4,h.rot,h.y);}
  P.roads.forEach(([x0,z0,x1,z1],i)=>bucket.earth.push(strip(line(x0,z0,x1,z1),i?.85:1.1,.022)));
  show(bucket.earth,K.road,false,true);
  // --- the river: one band along its course, wider than the water. The shader (`stream` in surfaces.js) draws the
  // water, the line where it laps and the wet bank that breaks up into the grass, so no edge is a straight line.
  if(river){
    const pos=[],nor=[],way=[],idx=[],WIDE=9.4;let along=0,last=null;
    for(const [x,z,nx,nz] of course()){
      if(last)along+=Math.hypot(x-last[0],z-last[1]);
      const n=pos.length/3;
      for(const s of [-WIDE,-BEND.half,0,BEND.half,WIDE]){pos.push(x+nx*s,.03,z+nz*s);nor.push(0,1,0);way.push(s,along,nx,nz);}
      // nothing under the timber deck: a layer across the span would lie over the planks at grazing angles
      if(last && Math.abs((x+last[0])/2-BRIDGE)>3.4)for(let k=0;k<4;k++){const a=n-5+k,b=n+k;idx.push(a,b,a+1,a+1,b,b+1);}
      last=[x,z];
    }
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('normal',new T.Float32BufferAttribute(nor,3));
    g.setAttribute('way',new T.Float32BufferAttribute(way,4));g.setIndex(idx);
    const m=new T.Mesh(g,K.shade(C.Mat({color:0xffffff,roughness:1,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}),{water:'river'}));
    m.name='river';m.renderOrder=1;m.receiveShadow=true;root.add(m);K.prepare?.(m);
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
      for(let i=0;i<n;i++)box(i%2?0x6e5238:0x7a5c40,x+dx*i*.5,.06,z+dz*i*.5,dx?.46:1.7,.06,dz?.46:1.7,0,rnd(-.02,.02));
      for(const i of [1,n-2])for(const s of [-1,1])pole(wood,x+dx*i*.5+(dz?s*.8:0),.1,z+dz*i*.5+(dx?s*.8:0),.07,.7);
    };
    jetty(-3.3,-8.7,0,-1,9);jetty(-13.9,6.7,-1,0,10);   // you can walk out on both (JETTIES)
    P.made={palms:10,net:1};
    // the boats themselves can be rowed: boats.js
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
    for(const [x,z] of PALMS)palm(x,z,rnd(7,10.5));
    // stones standing out of the water, a sandbar with drift on it
    for(const [x,z,sc] of [[4.5,-14.6,.7],[5.6,-15.4,.4],[-19.2,-9.5,.8],[-18.2,2.5,.5],[-12,-16.2,.6]])stone(x,.02,z,sc,sc*.45,sc*.8,GREY[(x*3+20|0)%5]);
    put(new T.SphereGeometry(1,9,5).scale(3.4,.11,1.5),0xb9a98a,9.5,0,-16.6,.25);
    box(0x6e5a44,9.2,.13,-16.5,2.1,.09,.1,.5,0,.03);
    yield;
    // stones in the wet of both banks, a few lily pads in the slack water by the village
    const mid=course(), off=(i,s)=>{const [x,z,nx,nz]=mid[i];return [x+nx*s,z+nz*s];};
    for(let i=2;i<mid.length;i++){
      if(Math.abs(mid[i][0]-BRIDGE)<7)continue;
      if(R()<[.14,.45,.5][Q] && Math.hypot(mid[i][0],mid[i][1])<[46,80,150][Q]){   // as far as a stone that small can be made out
        const side=R()<.5?-1:1, n=1+(R()*3|0);
        for(let k=0;k<n;k++){const [x,z]=off(i,side*(BEND.half+rnd(.1,1.2))), r=rnd(.1,.34);if(JETTIES.every(j=>x<j[0]-.5||x>j[2]+.5||z<j[1]-.5||z>j[3]+.5))stone(x+rnd(-.9,.9),r*.22,z+rnd(-.3,.3),r,r*rnd(.45,.7),r*rnd(.7,1),GREY[i%5]);}
      }
      if(mid[i][0]<16 && mid[i][1]<30 && i%4===1){
        const [x,z]=off(i,BEND.half-rnd(1.1,2.6)), s=rnd(.24,.4);
        put(new T.CylinderGeometry(s,s,.012,10,1,false,.35,5.58),i%2?0x6a8a44:0x587c3a,x,.05,z,rnd(0,6.28));
      }
    }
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
      const zr=HZ-5*(k-1), xr=HX-5*(k-1), y=(k-.5)*STEP, far=k>3?30:44, zs=HS-5*(k-1), south=Math.min(far,zs), rows=k>3 || !Q?1:2, hh=STEP/rows;
      for(let c=0;c<rows;c++){
        const cy=(k-1)*STEP+(c+.5)*hh;
        for(let x=xr-rnd(0,.5);x<far;){const l=rnd(.7,1.5)*(3-rows);box(STONE[(R()*6)|0],x+l/2,cy,zr-.17+rnd(-.07,.07),l-.03,hh+(c===rows-1?rnd(0,.12):-.03),.44);x+=l;}
        for(let z=zr-rnd(0,.5);z<south;){const l=rnd(.7,1.5)*(3-rows);box(STONE[(R()*6)|0],xr-.17+rnd(-.07,.07),cy,z+l/2,.44,hh+(c===rows-1?rnd(0,.12):-.03),l-.03);z+=l;}
      }
      box(STONE[k%6],(far+200)/2,y,zr-.16,200-far,STEP+.06,.42);if(zs>far)box(STONE[(k+2)%6],xr-.16,y,(far+zs)/2,.42,STEP+.06,zs-far);
      box(STONE[(k+4)%6],(xr-120)/2,y,zs-.16,xr+120,STEP+.06,.42);   // the hill's southern face
      yield;
    }
    for(const [x,z,s] of P.rocks){
      stone(x,s*.42,z,s,s*.85,s*.9,GREY[(R()*5)|0]);
      stone(x+s*rnd(.8,1.2),s*.2,z+s*rnd(-.9,.9),s*.5,s*.4,s*.5,GREY[(R()*5)|0]);
      stone(x-s*rnd(.5,1),s*.14,z+s*rnd(.6,1.1),s*.34,s*.28,s*.34,GREY[(R()*5)|0]);
    }
    P.made={crags:7,piers:2,stair:1};
    // crags standing out of the upper steps, seen over the roofs
    for(const [x,z,sc] of CRAGS){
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
  // --- what grows along the river: sedge at the water, kans grass with white plumes behind it. Two instanced draws. You
  // brush through them like the grass. Kept off the planks, the bridge and the places where the boats lie.
  if(river){
    const mid=course(.8), per=[.95,2.9,4.6][Q], m4=new T.Matrix4(), q=new T.Quaternion(), s=new T.Vector3(), at=new T.Vector3(), up=new T.Vector3(0,1,0), col=new T.Color(), beds=[[],[]];
    const bare=[[.7,-10.9,3.4],[-16.1,10.5,3.2],[BRIDGE-7.4,-11.2,3.4],[-3.3,-8.6,2.1],[-13.6,6.7,2.1]];
    for(const [x,z,nx,nz] of mid){
      if(Math.abs(x-BRIDGE)<5.4)continue;
      for(const side of [-1,1]){
        const near=side>0 && x<18 && z<16 && x>-16;   // behind the village's houses: only low sedge, so that the water is seen
        const thick=.5+.5*Math.sin(x*.21+side*2.1+z*.17)*Math.sin(x*.083-z*.11+side);   // beds and gaps
        for(let n=per*(.25+1.6*thick);n>0;n--){
          if(R()>n)continue;
          const tall=!near && R()<.34+.3*thick?1:0, o=side*(BEND.half+(tall?rnd(1.15,3.3):rnd(.1,1.7))), u=x+nx*o+rnd(-.4,.4), v=z+nz*o+rnd(-.4,.4);
          if(bare.some(([a,b,r])=>Math.hypot(u-a,v-b)<r) || riverD(u,v)<BEND.half-.1)continue;
          if(Q)beds[tall].push([u,v]);else beds[1].push([u,v,tall?1:.5]);   // a budget phone: one kind of plant, one draw; low at the water
        }
      }
      if((beds[0].length+beds[1].length)%40===39)yield;
    }
    // Only what stands near you is in the lists that are drawn; the ones at the rim are small, so nothing jumps up.
    const FAR=[44,78,110][Q], made=beds.map((list,tall)=>{
      if(!list.length)return null;
      const im=new T.InstancedMesh(reeds(T,tall,Q),C.cut.grass.material,list.length);
      im.setColorAt(0,col.set(0xffffff));
      im.name=tall?'kans':'sedge';im.userData.leaves=1;im.receiveShadow=true;im.frustumCulled=false;im.count=0;root.add(im);
      return {im,list:list.map(([x,z,low=1])=>{const k=rnd(.75,1.25),dry=R();return {x,z,yaw:rnd(0,6.28),k,h:k*low*rnd(.85,1.2),c:[dry<.3?1.2:rnd(.85,1.1),dry<.3?1.05:rnd(.9,1.15),dry<.3?.75:rnd(.8,1.05)]};})};
    }).filter(Boolean);
    let lx=1e9,lz=1e9;
    root.userData.follow=(x,z)=>{
      z-=centre(id);if(Math.hypot(x-lx,z-lz)<5)return;
      lx=x;lz=z;
      for(const {im,list} of made){
        let n=0;
        for(const r of list){
          const d=Math.hypot(r.x-x,r.z-z);if(d>FAR)continue;
          const k=Math.min(1,.25+(FAR-d)/14);
          im.setMatrixAt(n,m4.compose(at.set(r.x,0,r.z),q.setFromAxisAngle(up,r.yaw),s.set(r.k*k,r.h*k,r.k*k)));im.setColorAt(n++,col.setRGB(...r.c));
        }
        im.count=n;im.visible=n>0;im.instanceMatrix.needsUpdate=im.instanceColor.needsUpdate=true;
      }
    };
  }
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

// One clump for the river's banks: sedge (long arching blades), or kans grass with its white plumes. The colours run
// from the root to the tip; the material, its wind and the way it bends under your feet are the village grass's.
function reeds(T,tall,Q){
  const R=rng(tall?77:31), rnd=(a,b)=>a+(b-a)*R(), P=[],K=[],I=[];
  const ribbon=(x,z,yaw,h,lean,w,c0,c1,seg,y0=0,shape=t=>1-t*.9)=>{
    const c=Math.cos(yaw),s=Math.sin(yaw),o=P.length/3;
    for(let k=0;k<=seg;k++){
      const t=k/seg,d=lean*t*t,y=y0+h*(t-.18*t*t*Math.min(1,Math.abs(lean)*2)),ww=w*shape(t);
      for(const e of [-1,1]){P.push(x+c*d-s*ww*e,y,z+s*d+c*ww*e);for(let i=0;i<3;i++)K.push(c0[i]+(c1[i]-c0[i])*t);}
      if(k){const a=o+k*2;I.push(a-2,a-1,a,a-1,a+1,a);}
    }
  };
  const blades=tall?[4,8,12][Q]:[5,10,15][Q], seg=[1,2,3][Q]; // a budget phone: one leaning blade is two triangles
  for(let i=0;i<blades;i++){
    const h=tall?rnd(.7,1.15):rnd(.38,.8), g=rnd(.8,1.15);
    ribbon(rnd(-.2,.2),rnd(-.2,.2),rnd(0,6.28),h,rnd(.12,.42)*h*1.2,Q?.014:.021,[.045*g,.085*g,.025*g],tall?[.40*g,.43*g,.17*g]:[.25*g,.38*g,.10*g],seg);
  }
  if(tall)for(let i=0;i<[2,3,4][Q];i++){   // a stalk and its plume: fine pale hairs that hang a little to one side
    const x=rnd(-.14,.14),z=rnd(-.14,.14),yaw=rnd(0,6.28),h=rnd(1.05,1.55),lean=rnd(.06,.2),n=[4,8,12][Q];
    ribbon(x,z,yaw,h,lean,.007,[.10,.12,.04],[.45,.42,.24],Q?2:1);
    for(let k=0;k<n;k++){
      const t=k/(n-1), y=h*.8+.34*t, o=lean*(y/h)**2, pale=rnd(.82,1);
      ribbon(x+Math.cos(yaw)*o,z+Math.sin(yaw)*o,yaw+rnd(-1.5,1.5),.2-.05*t,rnd(.05,.15)*(1.1-t*.5),.026-.008*t,[.62*pale,.57*pale,.44*pale],[.95*pale,.92*pale,.84*pale],Q>1?2:1,y,t=>Q>1?.35+2.6*t*(1-t)-t*.3:1-t*.7);
    }
  }
  const g=new T.BufferGeometry(), N=new Float32Array(P.length);for(let i=1;i<N.length;i+=3)N[i]=1;   // lit like the ground under it
  g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('normal',new T.BufferAttribute(N,3));g.setAttribute('color',new T.Float32BufferAttribute(K,3));g.setIndex(I);
  return g;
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
  let landscape=null, haze=null, toldRiver=false, toldHills=false;
  const K=C.kit, land=K.land, open=openLand(land);
  const outdoorFar=C.camera.far;
  const outside=()=>!S.inside && save.ch>=1 && !W.games?.active;
  // out in the open land, past the home village's own ground (on the road or not)
  const onRoad=()=>outside() && area===1 && Math.hypot(game.p.pos.x,game.p.pos.z)>46.001;
  function surface(p){
    if (area!==1) return Math.abs(p.x)<7.6 && Math.abs(p.z-centre(area))<7 ? 'earth' : 'grass';
    if (p.x>68 && p.x<76 && p.z<=ROAD_Z-5.75 && p.z>=ROAD_Z-23.75) return 'bridge';
    if (p.z<-32 && nearest(p).d<=3) return 'road';
    return Math.hypot(p.x,p.z)>19.5 ? 'grass' : 'earth';
  }
  // Everything that can stop you in the open land, each of it in plain sight: the slopes of the hills, the river (the
  // bridge crosses it), the steps of the hill, trunks, boulders, termite mounds and straw stacks. `push(x,z,r)` moves p
  // out of a round thing (story.js, so that you slide past it).
  function openGround(p,push){
    const me=p===game.p.pos, feet=me && !W.rides.current && W.outdoors?.mode!=='cart';
    if(land.keep(p,area===4 && feet?p.y+.32:.32) && me && !toldHills){toldHills=true;C.hint(tr('The hills are too steep to climb'),2600);}
    const rz=p.z-ROAD_Z;
    if(rz<70 && rz>-32){
      const bx=p.x-BRIDGE;
      if(rz<-5.6 && rz>-24.4 && Math.abs(bx)<RAIL+.34)   // the rails: along the inside, or past them on the bank
        p.x=BRIDGE+Math.sign(bx||1)*(Math.abs(bx)<RAIL?Math.min(Math.abs(bx),RAIL-.4):RAIL+.34);
      const [d,nx,nz]=river(p.x,rz), m=BEND.half+.6-d;
      if(m>0 && Math.abs(p.x-BRIDGE)>=RAIL && !(feet && JETTIES.some(j=>onJetty(p,rz,j)))){
        p.x+=nx*m;p.z+=nz*m;
        if(me && !toldRiver){toldRiver=true;C.hint(tr('The river is deep. Cross it at the bridge'),3000);}
      }
    }
    if(p.z<centre(4)+HS+1){
      const drop=hillWalk(p,centre(4),feet && area===4,feet);
      if(drop && me){S.jy=(S.jy||0)+drop;S.jvy=S.jvy||0;C.player().play('Jump',{once:true,fade:.06,ts:1.3});}
    }
    open.around(p.x,p.z,o=>push(o.x,o.z,o.r+.32));
    // what stands in a village, also for somebody who comes up to it from the fields
    for(const id of [3,4])if(Math.abs(p.z-centre(id))<75 && scenes.has(id))for(const [x,z,w,d] of scenes.get(id).walls){
      const dx=p.x-x,dz=p.z-centre(id)-z,a=w+.31-Math.abs(dx),b=d+.31-Math.abs(dz);
      if(a>0 && b>0){
        if(a<b)p.x+=Math.sign(dx||1)*a;else p.z+=Math.sign(dz||1)*b;
      }
    }
  }
  // for the wild animals (wild.js) and the boats: how deep in the water is a spot, and back onto the bank
  const inRiver=(x,z,pad=0)=>Math.abs(z-ROAD_Z)<80 && river(x,z-ROAD_Z)[0]<BEND.half+pad;
  function ashore(p,pad=0){
    if(Math.abs(p.z-ROAD_Z)>80)return;
    const [d,nx,nz]=river(p.x,p.z-ROAD_Z),m=BEND.half+pad-d;
    if(m>0){p.x+=nx*m;p.z+=nz*m;}
  }
  // Carried home: whoever was bitten down wakes in the nearest village.
  function carry(){
    const p=game.p,id=[1,3,4].reduce((a,b)=>Math.abs(centre(b)-p.pos.z)<Math.abs(centre(a)-p.pos.z)?b:a);
    if(id!==area)switchTo(id);
    if(id===1){p.pos.copy(home);p.yaw=0;S.camYaw=0;}
    else{p.pos.set(0,0,centre(id)+5);p.yaw=Math.PI;S.camYaw=0;}
    origin=null;p.vel.set(0,0,0);C.player().wrap.position.copy(p.pos);
    S.act=false;S.join=0;S.steps=0;S.near=null;S.label=null;
    return id;
  }
  function onJetty(p,rz,[x0,z0,x1,z1]){
    const x=C.clamp(p.x,x0,x1),z=C.clamp(rz,z0,z1);
    if(Math.hypot(x-p.x,z-rz)>.45)return false;
    p.x=x;p.z=ROAD_Z+z;return true;
  }
  function follow(){
    if(!outside()){
      if(landscape)landscape.visible=false;
      for(const [id,site] of scenes)site.root.visible=id===area;
      return;
    }
    const p=game.p.pos;
    land.show(p.z);
    if(!landscape)landscape=country(C,open);   // in small steps, the nearest stretch first: it must stand before you come near it
    for(const id of [3,4]){
      const z=p.z-centre(id),near=Math.hypot(p.x,z)<215;   // it stands before the haze lets you see it; awayHide (index.html) leaves it out of the picture until then
      if(near){
        const site=visit(id);
        if(area!==id)site.root.visible=true;
        site.root.userData.follow?.(p.x,p.z);
      }else if(scenes.has(id))scenes.get(id).root.visible=false;
      // Only a real crossing changes area. A tyre or camera probe never does. A village has no gate you must use: you
      // are in it once you stand on its ground, and out of it a step later, on whichever side it is open.
      if(area===1 && p.x>-16.4 && p.x<17.5 && z>(id===3?-10:-19) && z<15.5){
        switchTo(id,true); C.toast(tr(names[id]),1200);
      }else if(area===id && (p.y<.01 && (z>15.9 || p.x>18.2 || p.x<-16.6) || Math.abs(z)>150)){
        switchTo(1,true);origin=null;
      }
    }
    if(haze)breathe();
    landscape.visible=true;landscape.userData.follow(p.x,p.z);
    // the sky goes with you down the valley, without a jump where the village ends
    C.skyMesh.position.z=area!==1?centre(area):Math.min(0,p.z+40);
  }
  function guide(){
    const p=game.p.pos;
    if(!outside() || (!W.rides.current && !onRoad()))return null;
    if(area!==1){
      const task=nextStop(meta.routes,area);
      if(task.from)return {pos:counter,text:tr(task.type)+' · '+tr(goods[task.from])};
      return {pos:gate,text:tr(names[task.to])};
    }
    if(p.z>-33)return W.rides.current?{pos:new T.Vector3(-8,0,-40),text:tr(names[3])+' · '+tr(names[4])}:null;
    const {s,t,d}=nearest(p);
    if(d>16)return null;   // away from the road you go where you like
    const forward=game.p.vel.lengthSq()>.2?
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
    if(!keeper)return;
    keeper.wrap.position.set(0,0,-3.34);
    place.root.add(keeper.wrap);
    place.people.push(keeper);
    place.shift={keeper,target:0,work:0,near:false,welcome:0,exchange:0,reach:0};
  }
  // One attendant, three places to work along the inside of the counter.
  // The walking clip runs only while a foot is travelling, after the turn.
  function tend(shift,dt){
    const {keeper:a}=shift, w=a.wrap, p=game.p.pos;
    const z=p.z-centre(area), front=z>-2.85 && !S.inside;
    const d2=p.x*p.x+(z+2.46)**2;
    if(!front || d2>49)shift.near=false;
    if(!shift.near && front && d2<29){
      shift.near=true;
      shift.welcome=1.28;
      shift.work=0;
    }
    const move=!C.reduceMotion, serving=shift.near || shift.exchange>0;
    shift.welcome=Math.max(0,shift.welcome-dt);
    shift.exchange=Math.max(0,shift.exchange-dt);
    const dx=shift.target-w.position.x;
    const walking=move && !serving && Math.abs(dx)>.002;
    const aim=walking ? Math.sign(dx)*Math.PI/2 : serving ? Math.atan2(p.x-w.position.x,z-w.position.z):0;
    w.rotation.y=C.turnTo(w.rotation.y,aim,4,dt);
    const facing=Math.cos(aim-w.rotation.y)>.985;
    const step=walking && facing ? Math.sign(dx)*Math.min(Math.abs(dx),.88*dt):0;
    w.position.x+=step;
    const clip=step ? 'Walk':'Idle';
    if(a.curName!==clip)a.play(clip,{fade:.16,ts:step ? .88/(2.18*a.root.scale.x):1});
    a.mixer.update(dt);
    if(!move)return;
    if(!walking && !serving && facing){
      shift.work+=dt;
      if(shift.work>4.6){
        shift.target=shift.target===0 ? (area===3 ? -1.1:1.1):-shift.target;
        shift.work=0;
      }
    }
    const work=!walking && !serving && facing ? Math.sin(Math.PI*shift.work/4.6)**2:0;
    const give=Math.sin(Math.PI*shift.exchange/1.3)**2;
    const greet=shift.exchange ? 0:Math.sin(Math.PI*shift.welcome/1.28)**2;
    shift.reach=work;
    if(d2>324)return;
    const lean=work*(area===3 ? .34:.48);
    C.pose(a,[['Abdomen','x',lean+.12*give],['Neck','x',work*.2+.2*give+.17*greet],
      ['UpperArmR','z',2.12*greet+1.1*give],['LowerArmR','z',(.72+.34*Math.sin(shift.welcome*11))*greet+.54*give],
      ['UpperArmL','z',-.74*give],['LowerArmL','z',-.63*give]]);
    a.express?.(serving ? .46+.46*give:.14);
  }
  function visit(id){
    if(scenes.has(id)){
      if(scenes.get(id).done)staff(id,scenes.get(id));
      return scenes.get(id);
    }
    const P=plan(id), root=new T.Group();
    lamps.set(id,P.houses.map(h=>({x:h.x,z:h.z+centre(id),rot:h.rot,d:h.d,y:h.y})));
    root.position.z=centre(id);root.name=names[id];C.scene.add(root);
    C.kit.stretches.push({x:0,z:centre(id),w:60,l:70,parts:[[root,1e9]]});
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
  function air(id,now){
    const f=C.scene.fog, a=AIR[id];
    if(!f)return;
    if(!U.fog0)U.fog0={color:f.color.clone(),near:f.near,far:f.far};
    const to=a?{near:a.near,far:a.far,color:U.fog0.color.clone().lerp(new T.Color(a.tint),a.k)}:U.fog0;
    haze={to,t:now?1:0,home:!a,last:performance.now()};
    if(!U.air)U.air={near:f.near,far:f.far,color:f.color.clone()};
    breathe();
  }
  function breathe(){
    const f=C.scene.fog, now=performance.now(), k=haze.t<1?1-Math.exp(-(now-haze.last)/900):1;
    haze.last=now;haze.t+=(1-haze.t)*k;
    const own=f.far===U.air.far;   // the weather builds its own fog on U.air (weather.js)
    U.air.near+=(haze.to.near-U.air.near)*k;U.air.far+=(haze.to.far-U.air.far)*k;U.air.color.lerp(haze.to.color,k);
    if(own || k===1){f.color.copy(U.air.color);f.near=U.air.near;f.far=U.air.far;}
    if(haze.t>.995){
      if(k<1){haze.t=1;return breathe();}
      if(haze.home)U.air=null;
      haze=null;
    }
  }
  function switchTo(id,walked){
    if(area!==1){
      const last=scenes.get(area);
      if(!walked)last.root.visible=false;
      if(last.shift)Object.assign(last.shift,{near:false,welcome:0,exchange:0,reach:0});
    }
    area=id;air(id,!walked);
    // Keep the entire 220 m sky dome, but clip distant home scenery
    // beyond the village fog even on renderers without the CPU cull.
    C.camera.far=id===1?outdoorFar:Math.min(300,outdoorFar);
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
    const shift=scenes.get(area)?.shift;
    if(shift && !S.inside){shift.exchange=1.3;shift.welcome=0;}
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
  // for the camera: a hill, a trunk, a crown or a boulder of the open land in the line of sight, or a house of the village you walk past
  function openSight(q){
    if(q.y<land.height(q.x,q.z)+.35 || K.wood?.hides(q))return true;
    let hit=false;
    open.around(q.x,q.z,o=>{const d=Math.hypot(q.x-o.x,q.z-o.z);if((d<o.r+.3 && q.y<o.top) || (o.balls?o.balls.some(b=>(q.x-b.x)**2+(q.y-b.y)**2+(q.z-b.z)**2<b.r*b.r):o.cr && q.y>o.cy && d<o.cr))hit=true;});
    return hit;
  }
  function villageSight(p,c){
    for(const [id,place] of scenes){
      const z=centre(id);
      if(Math.abs(p.z-z)<75+Math.abs(c.z-p.z) && crossesScenery(place,z,p,c))return true;
    }
    return false;
  }
  // how high the ground is under a friend (the hill's steps)
  const ground=(x,z)=>terrace(x,z-centre(4))*STEP;
  return {passenger(id){if([1,3,4].includes(id)&&area!==id){origin=null;switchTo(id);}},
    water:{at:(x,z)=>river(x,z-ROAD_Z),half:BEND.half,z:ROAD_Z,bridge:BRIDGE,rail:RAIL,jetties:JETTIES},centre,inRiver,ashore,carry,labels,action,target,openGround,openSight,ground,open,travel,gate,counter,counterAction,canTravel,follow,guide,onRoad,surface,
    get houses(){return area===1?C.houses:scenes.get(area).plan.houses;},
    doorGuide,
    support(x,z,base) { return area===4 ? hillSupport(x,z-centre(area),base) : base; },
    get offset(){return centre(area);},
    get away(){return area!==1;},get area(){return area;},
    get built(){return area===1 || scenes.get(area).done;},
    get landBuilt(){return !!landscape?.userData.done;},
    get steps(){return area===1?[]:scenes.get(area).ms;},
    get made(){return area===1?{}:scenes.get(area).plan.made||{};},   // what stands here beyond houses and trees (for the tests)
    get stall(){return scenes.get(area)?.shift;},
    update(dt){
      const shift=scenes.get(area)?.shift;
      if(shift && !S.inside)tend(shift,dt);
    },
    // the camera keeps clear of walls from the ground up, and of roofs, canopies and the hill's steps at their height
    villageSight,
    stop(){land.show(0);if(landscape)landscape.visible=false;C.kit.hills.visible=true;C.skyMesh.position.z=0;for(const s of scenes.values())s.root.visible=false;if(area!==1){switchTo(1);game.p.pos.copy(origin?.pos||home);origin=null;}}
  };
}
