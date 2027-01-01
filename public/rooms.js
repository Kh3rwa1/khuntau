// One reusable cutaway, built on the first visit. Only the furniture changes.
// Coordinates are local to the room. X is the work surface on the left.
import { finishHome } from './interior.js';

const X = -1.75, Z = -1.18;
const wood = 0x783f26, cane = 0xd99449, cream = 0xffe1a7, gold = 0xffbb36, clay = 0xbd522f, dark = 0x40232a;
const dyes = [0x197f83, 0xb13042, 0x524796, 0xe77828, 0x527832, 0xa42765];

// Small woven thresholds, including the side entrances to the four open stalls.
export function thresholds(C, places) {
  const { THREE:T, kit } = C, parts = [];
  for (const { pos, rot, seed, shop } of places) {
    const put = (geo,x,y,z,color) => parts.push(kit.vc(geo.translate(x,y,z).rotateY(rot).translate(pos.x,pos.y,pos.z),color));
    const strip = (x,z,w,d,y,color) => put(new T.PlaneGeometry(w,d).rotateX(-Math.PI/2),x,y,z,color);
    const accent=dyes[seed%dyes.length];
    strip(0,0,1.35,.79,.041,accent);
    for (const sign of [-1,1]) {
      strip(0,sign*.29,1.35,.055,.043,cream);
      strip(0,sign*.21,1.35,.022,.043,gold);
      for (let i=sign<0?1:0;i<4;i++) strip(i*sign*.085,i*.075-.12,.079,.086,.044,cream);
    }
    // An extension of the stall awning marks the side door. Keep the
    // original counter unobstructed for deliveries and outdoor trading.
    if (shop) {
      for(const sign of [-1,1]){
        put(new T.CylinderGeometry(.055,.07,2.25,8),sign*.81,1.125,-.22,cane);
        for(const y of [.16,.24,1.93,2.01])put(new T.CylinderGeometry(.075,.075,.047,8),sign*.81,y,-.22,accent);
      }
      put(new T.BoxGeometry(1.94,.12,.12),0,2.19,-.22,wood);
      for(let i=-4;i<=4;i++){
        const c=i%2?cream:accent;
        put(new T.BoxGeometry(.22,.065,1.18).rotateX(.19),i*.22,2.32,-.19,c);
        put(new T.BoxGeometry(.22,.16,.05),i*.22,2.13,.37,c);
        put(new T.CylinderGeometry(.11,.11,.05,12).rotateX(Math.PI/2),i*.22,2.055,.37,c);
      }
    }
  }
  const mesh = new T.Mesh(C.mergeGeometries(parts),kit.houseVC);
  parts.forEach(g=>g.dispose());
  C.scene.add(mesh);
  return mesh;
}

export function roomArt(C, home, center, villager) {
  const { THREE:T, kit } = C, room = new T.Group(), hosts = new Map();
  room.position.copy(center);
  C.scene.add(room);
  const add = (geo,mat) => { const mesh = new T.Mesh(geo,mat); room.add(mesh); return mesh; };
  add(new T.PlaneGeometry(7,5.6).rotateX(-Math.PI/2),home.children[0].material);
  const walls = [new T.PlaneGeometry(7,2.7).translate(0,1.35,-2.8)];
  for (const s of [-1,1]) walls.push(new T.PlaneGeometry(5.6,2.7).rotateY(-s*Math.PI/2).translate(3.5*s,1.35,0));
  add(C.mergeGeometries(walls),home.children[1].material);
  walls.forEach(g=>g.dispose());
  add(new T.BoxGeometry(60,30,60).translate(0,8,0),new T.MeshBasicMaterial({color:0x6b3f2b,side:T.BackSide,fog:false}));
  finishHome(C,room,1.15,7,5.6,2.7,[]);

  const parts = [], trim = kit.shade(C.Mat({vertexColors:true}),{room:true});
  const put = (geo,x,y,z,c) => parts.push(kit.vc(geo.translate(x,y,z),c));
  const box = (x,y,z,w,h,d,c) => put(new T.BoxGeometry(w,h,d),x,y,z,c);
  const round = (x,y,z,r,h,c,b=r) => put(new T.CylinderGeometry(r,b,h,16),x,y,z,c);
  const ball = (x,y,z,r,c,h=1) => put(new T.SphereGeometry(r,12,8).scale(1,h,1),x,y,z,c);
  function jar(x,y,z,r,c) {
    ball(x,y+r,z,r,clay,1.07);
    round(x,y+1.05*r,z,r*1.03,r*.34,c);
    round(x,y+1.85*r,z,r*.53,r*.5,clay,r*.68);
    round(x,y+2.09*r,z,r*.69,r*.15,cream);
    round(x,y+2.17*r,z,r*.53,.012,dark);
  }
  function table(x,z,w,d,h) {
    box(x,h-.065,z,w,.13,d,cane);
    box(x,h-.15,z,w-.09,.11,d-.1,wood);
    for (const s of [-1,1]) for (const t of [-1,1]) box(x+s*(w/2-.1),h/2,z+t*(d/2-.1),.11,h,.11,wood);
  }
  function drum(x,z,r,h,c) {
    round(x,h/2,z,r,h,c,r*.67);
    for (let i=0;i<12;i++) {
      const a = i*Math.PI/6;
      put(new T.CylinderGeometry(.014,.014,h,4).rotateZ(-.18).translate(.85*r,0,0).rotateY(a),x,h/2,z,cream);
    }
    round(x,h-.05,z,r*1.05,.12,wood);
    round(x,h+.02,z,r,.05,cream);
    round(x,h+.05,z,r*.34,.01,dark);
  }
  function rack(c) {
    for (const s of [-1,1]) {
      box(X+s*.93,1.03,Z-.32,.1,2.06,.12,wood);
      box(X+s*.93,.06,Z,.15,.12,1.05,wood);
      ball(X+s*.93,2.06,Z-.32,.095,c);
    }
    for(const y of [.58,1.91])box(X,y,Z-.32,2.22,.09,.11,cane);
  }
  function workbench(type,accent,pattern,seed) {
    const c = pattern ? dyes[(seed+pattern)%dyes.length] : cream;
    if (type==='loom' || type==='net') {
      rack(accent);
      for(let i=-8;i<=8;i++)box(X+i*.091,1.25,Z-.32,.018,1.33,.018,cream);
      if(type==='loom') {
        for(let i=0;i<13;i++)box(X,.6+i*.072,Z-.285,1.53,.071,.05,[accent,c,c,accent,gold,c][i%6]);
        for(let i=-3;i<=3;i++)put(new T.BoxGeometry(.128,.128,.024).rotateZ(Math.PI/4),X+i*.214,1.16,Z-.24,c);
        table(X,Z+.06,1.84,.58,.63);
        for(let i=-2;i<=2;i++)round(X+i*.32,.77,Z+.07,.106,.28,i%2?accent:c);
      } else {
        for(let i=0;i<10;i++)box(X,.66+i*.127,Z-.32,1.55,.018,.022,pattern?c:cane);
        for(let i=-2;i<=2;i++){
          const x=X+i*.33,y=i%2?1.28:1.1;
          put(new T.SphereGeometry(.115,10,6).scale(1,2,.64),x,y,Z-.21,0x88a7a3);
          round(x,y+.23,Z-.21,.105,.16,accent,.016);
          ball(x-.042,y-.1,Z-.144,.024,dark);
        }
      }
    } else if (type==='pots') {
      round(X,.3,Z,.22,.6,wood,.45);
      round(X,.64,Z,.59,.12,cane);
      jar(X,.71,Z,.32,c);
      for (const s of [-1,1]) jar(X+s*.84,0,Z-.22,.31,accent);
      for(let i=0;i<3;i++)jar(-2.9+i*.51,0,-2.25,.22,i%2?c:accent);
    } else if (type==='drum') {
      drum(X,Z,.49,.85,c);
      drum(X-.85,Z-.2,.35,.67,accent);
      drum(X+.79,Z-.25,.29,.52,accent);
      for(const s of [-1,1])put(new T.CylinderGeometry(.022,.032,.65,7).rotateZ(s*1.08),X+s*.17,.96,Z,wood);
    } else if (type==='home') {
      table(X,Z,2.29,1.17,.49);
      box(X,.55,Z,2.23,.14,1.11,cream);
      box(X+.27,.65,Z,1.56,.11,1.15,accent);
      for(let i=0;i<5;i++)box(X-.35+i*.31,.71,Z,.095,.025,1.16,i%2?gold:c);
      for(let i=0;i<3;i++)put(new T.BoxGeometry(.21,.03,.21).rotateY(.785),X-.19+i*.31,.716,Z,c);
      put(new T.SphereGeometry(.31,12,8).scale(.84,.45,1.5),X-.81,.7,Z,c);
    } else {
      table(X,Z,2.34,1,.78);
      if(type==='scale'){
        box(X,1.26,Z,.075,.96,.075,wood);
        box(X,1.67,Z,1.39,.064,.065,gold);
        for(const s of [-1,1]){
          const x=X+s*.59;
          for(const t of [-1,1])put(new T.CylinderGeometry(.014,.014,.65,4).rotateZ(t*.36),x-t*.11,1.36,Z,cream);
          round(x,1.01,Z,.285,.14,cane,.13);
          if(s>0)round(x,1.19,Z,.115,.22,dark,.145);
          else for(let i=-1;i<=1;i++)box(x,1.21+i*.08,Z,.34,.069,.23,i===0?cream:0xb7423e);
        }
      } else {
        for(let i=-1;i<=1;i++){
          const x=X+i*.73;
          const plate=type==='kitchen', sorted=type==='rice' && pattern;
          round(x,plate?.815:.9,Z,.35,plate?.07:.24,type==='market'?cane:c,.245);
          if (!plate) round(x,1.02,Z,.32,.025,wood);
          for(let j=0;j<7;j++){
            const a=j*Math.PI/3;
            if (plate && !pattern && i!==0) continue;
            const color=plate?cream:type==='market'?[0x79ae3a,0xec5931,gold][i+1]:[gold,cream,0xca6b32][sorted?i+1:j%3];
            ball(x+(j<6?.19*Math.cos(a):0),(j<6?1.1:1.2)-(plate?.2:0),Z+(j<6?.19*Math.sin(a):0),.107,color,plate||type==='rice'?.62:1);
          }
        }
      }
    }
  }
  // The display behind the host shows what each household makes.
  function display(type,accent,seed) {
    if (type==='pots') {
      for(const y of [.14,.66,1.18]){
        box(1.03,y,-2.42,1.66,.07,.46,wood);
        for(let i=0;i<4;i++)jar(.4+i*.41,y+.04,-2.4,.147+.02*(i%2),i%2?cream:accent);
      }
    } else if (type==='loom' || type==='home'){
      table(.97,-2.32,1.49,.64,.41);
      for (let i=0;i<6;i++){
        const x=i%2?.63:1.31, y=.49+.155*Math.floor(i/2);
        box(x,y,-2.32,.64,.148,.54,dyes[(seed+i)%dyes.length]);
        box(x-.18,y,-2.32,.049,.152,.56,cream);
      }
    } else if(type==='market' || type==='rice'){
      for(let i=0;i<3;i++){
        const x=.36+i*.54, h=i===1?.93:.74;
        round(x,h/2,-2.3,.235,h,cane,.255);
        for(const y of [.18,h-.14])round(x,y,-2.3,.26,.047,accent);
        ball(x,h,-2.3,.23,i%2?cream:gold,.49);
      }
    } else if(type==='drum') {
      for(let i=0;i<3;i++)drum(.37+i*.53,-2.3,.24,i===1?.76:.55,i%2?clay:accent);
    } else for(let i=0;i<3;i++)jar(.26+i*.54,0,-2.4,.19+(seed+i)%3*.039,i%2?accent:cream);
  }
  let furniture, host, current, elapsed=0, near=false, welcome=0, admire=0;
  function show(place,pattern) {
    const changed=room.visible && current===place;
    if(changed)admire=2.4;
    else { elapsed=welcome=admire=0; near=false; }
    current=place;
    const {seed,type} = place, accent=dyes[seed%dyes.length];
    room.visible=true;
    if (host)host.wrap.visible=false;
    host=null;
    // Reed mat, bindings, a line of hand-stitched diamonds and a matching wall textile.
    box(-.36,.018,1.05,3.12,.03,1.57,accent);
    for(const s of [-1,1]){
      for(const d of [.5,.63,.72])box(-.36,.038,1.05+s*d,3.12,.008,d===.63?.077:.023,cream);
      for(let i=-5;i<=5;i++)box(-.36+s*1.6,.024,1.05+i*.135,.13,.016,.039,cane);
      box(3.43,1,1.15+s*.57,.14,2.07,.12,wood);
    }
    box(3.43,2.04,1.15,.15,.16,1.34,wood);
    for(let i=-3;i<=3;i++){
      const x=-.36+i*.41;
      put(new T.BoxGeometry(.267,.009,.267).rotateY(.785),x,.04,1.05,cream);
      put(new T.BoxGeometry(.149,.01,.149).rotateY(.785),x,.05,1.05,i%2?gold:accent);
    }
    box(-.3,1.57,-2.73,1.1,1.51,.039,accent);
    for(let i=-2;i<=2;i++)box(-.3,1.57+i*.31,-2.698,1.1,.048,.02,cream);
    for(let i=-1;i<=1;i++)put(new T.BoxGeometry(.43,.43,.035).rotateZ(.785),-.3,1.57+i*.38,-2.66,i?gold:cream);
    put(new T.BoxGeometry(.3,.3,.04).rotateZ(.785),-.3,1.57,-2.625,accent);
    // Hearth, hanging lamp and the storage corner beneath the shelf.
    round(2.35,.26,-2.09,.39,.52,clay,.46);
    round(2.35,.52,-2.09,.34,.045,dark);
    ball(2.35,.72,-2.09,.306,dark,.86);
    round(2.35,.92,-2.09,.299,.045,cane);
    round(2.35,.976,-2.09,.056,.077,wood);
    box(2.9,1.33,-2.64,.37,.08,.29,wood);
    round(2.9,1.41,-2.64,.115,.08,cane,.06);
    if(place.shop){
      for(let i=-6;i<=6;i++){
        const c=i%2?accent:cream;
        box(i*.51,2.64,-2.19,.51,.083,1.15,c);
        box(i*.51,2.5,-1.65,.51,.26,.058,c);
        box(i*.51,2.42,-1.61,.51,.046,.035,gold);
      }
    }
    display(type,accent,seed);
    workbench(type,accent,pattern,seed);
    const geo=C.mergeGeometries(parts);
    parts.forEach(g=>g.dispose());parts.length=0;
    if(furniture){furniture.geometry.dispose();furniture.geometry=geo;}
    else furniture=add(geo,trim);
  }
  function update(dt,p,dialogue){
    if(!host){
      const look=current.seed%6;
      host=hosts.get(look)||villager(C,look);
      if(!host)return;
      if(!hosts.has(look)){hosts.set(look,host);room.add(host.wrap);}
      host.wrap.visible=true;
      host.wrap.position.set(.91,0,-1.06);
    }
    const dx=p.x-.91, dz=p.z+1.06, d2=dx*dx+dz*dz;
    if(!near && d2<2.2**2){near=true;welcome=1.24;}
    if(d2>2.65**2)near=false;
    const talking=dialogue?.body===host;
    if(talking)welcome=admire=0;
    welcome=Math.max(0,welcome-dt); admire=Math.max(0,admire-dt);
    const guest=near || talking || C.reduceMotion;
    if(!guest && !admire)elapsed+=dt;
    // Inspect the shelf behind the host, then the workbench at the left.
    // Turn back to the guest on approach and acknowledge a finished piece.
    const inspect=!guest && !admire && elapsed%9>4;
    const aim=guest ? Math.atan2(dx,dz):inspect ? -Math.PI+.24*Math.sin(elapsed*1.3):-1.62;
    host.wrap.rotation.y=C.turnTo(host.wrap.rotation.y,aim,4,dt);
    host.mixer.update(dt);
    if(C.reduceMotion)return;
    const look=inspect ? Math.sin(Math.PI*(elapsed%9-4)/5)**2:0;
    const nod=Math.sin(Math.PI*welcome/1.24)**2;
    const show=Math.sin(Math.PI*admire/2.4)**2;
    const high=current.type==='pots';
    const gesture=talking ? .44+.18*Math.sin((dialogue.t||0)*4):0;
    C.pose(host,[['Neck','x',.18*nod+look*(high ? .08:.25)+show*.22],
      ['Abdomen','x',.09*show+(high ? .12:.34)*look],
      ['UpperArmR','z',show*1.16+nod*1.91+gesture+look*.6],
      ['LowerArmR','z',show*.55+nod*.91+gesture*1.4+look*.5],
      ['UpperArmL','z',-.54*look],['LowerArmL','z',-.58*look]]);
    if(!talking)host.express?.(.24+.57*show+.34*nod);
  }
  return { show, update, hide(){room.visible=false;}, get host(){return host;} };
}
