// Reference geometry from quality/v2-perf at b89142b, public/routes.js (scenery).
// This fixture lives only in tests. The game now uses separate meshes for different materials.
// Mount only after the production village has passed its own draw and pixel checks.
export function mountReference(id){
  const C=window.__k, ROAD_Z=C.story.roadOffset(), names={3:'River village',4:'Hill village'};
  const current=C.scene.children.find(o=>o.name===names[id] && o.visible);
  if(!current || !ROAD_Z)throw new Error('expected a loaded village');

  const T=C.THREE, river=id===3, parts=[],walls=[];
  const wood=0x633824, gold=0xffbc47, white=0xffedc8, red=0xb23826, teal=0x116268;
  const accent=river?teal:red;
  function part(g,c,x,y,z,angle=0){
    if(g.index){const indexed=g;g=g.toNonIndexed();indexed.dispose();}
    g.deleteAttribute('uv');
    g.rotateZ(angle).translate(x,y,z);
    const rgb=new Float32Array(g.attributes.position.count*3),col=new T.Color(c);
    for(let n=0;n<rgb.length;n+=3)col.toArray(rgb,n);
    g.setAttribute('color',new T.BufferAttribute(rgb,3));parts.push(g);
  }
  const box=(c,x,y,z,w,h,d,a)=>part(new T.BoxGeometry(w,h,d),c,x,y,z,a);
  const round=(c,x,y,z,r,h,top=r)=>part(new T.CylinderGeometry(top,r,h,12),c,x,y,z);
  const rock=(c,x,y,z,w,h,d)=>part(new T.DodecahedronGeometry(1).scale(w,h,d),c,x,y,z);
  function tree(x,z,h){
    round(wood,x,h*.38,z,.26,h*.76,.15);
    for(let i=-1;i<=1;i++)rock([0x508445,0x337050,0x8cab44][i+1],x+i*1.1,h-Math.abs(i),z+i*.43,1.86,1.8,1.7);
    walls.push([x,z,.45,.45,5]);
  }
  function hut(x,z,i){
    const trim=i%2?accent:wood;
    box(i%2?0xe7b97d:0xefdaac,x,1.4,z,4.6,2.8,3.8);
    box(trim,x,.54,z,4.63,1.08,3.83);
    box(white,x,1.1,z,4.65,.09,3.85);
    for(const s of [-1,1]){
      box(0x39221c,x+1.54*s,1.72,z+1.91,.74,.86,.07);
      for(let k=-1;k<=1;k++)box(wood,x+1.54*s+.21*k,1.72,z+1.96,.055,.86,.05);
      box(i%2?0xbc682c:0xc89649,x+s*1.35,3.27,z,3.15,.29,4.64,-s*.42);
      for(let k=0;k<5;k++)box(white,x+s*(.86+k*.31),.62,z+1.93,.19,.19,.035,.785);
    }
    box(wood,x,3.9,z,.27,.22,4.7);
    box(0x452422,x,1.03,z+1.95,1.16,2.06,.12);
    box(gold,x,2.14,z+1.95,1.35,.12,.13);
    for(let k=0;k<6;k++)box(0xb47842,x,2.87+k*.16,z,4.45-k*.72,.17,3.8);
    walls.push([x,z,2.45,2.17,4.1]);
  }
  box(river?0x91ab59:0x91a34f,0,-.22,0,220,.4,220);
  round(0xca975d,0,-.042,0,6,.1);
  box(0xd4a569,0,.016,12,3,.02,24);
  box(0xce9f62,0,.009,3,24,.02,2.6);
  if(river){
    // A bend in the water runs behind the pottery stall.
    box(0xe9c37a,-6,.005,-13,21,.02,9);
    box(0x3894a6,-6,.022,-13,21,.02,7);
    for(let i=0;i<24;i++)box(0xafe5df,-14+i*7%18,.041,-10-i%6,1.13,.01,.07);
    for(let i=0;i<4;i++)box(wood,-7,.13,-8-i*.54,2.1,.19,.51);
    for(const x of [-8,-6])round(wood,x,.31,-10,.1,.8);
    box(0xe9c37a,-19,0,0,12,.03,145);
    box(0x388e9a,-21,.018,0,13,.03,145);
    for(let i=0;i<64;i++)box(0x94d8ce,-15-i*7%12,.04,(i*17%63)-31,.12,.01,.7+i%4);
    for(let i=-5;i<6;i++)rock(0x998474,-14.45,.1,3*i,.65,.51,.71);
    for(let i=0;i<10;i++)box(wood,-13.7-i*.5,.13,4,.46,.2,2.4);
    for(let i=0;i<3;i++)round(0xa5522c,7+i*1.18,.72,-7,.71,1.5,.5);
    walls.push([8,-7,1.96,.9,1.6]);
  }else{
    for(let i=0;i<8;i++)box(i%2?0xa7b740:0xd5b744,-25-i*2,i*.7,-4,16,1,64);
    for(let i=0;i<3;i++){
      const z=-7+i*4;
      for(const x of [-10,-5])round(wood,x,1.45,z,.08,2.9);
      box(wood,-7.5,2.75,z,5.25,.08,.08);
      for(let j=0;j<4;j++){
        const x=-9.35+1.24*j;
        box([red,gold,teal][(i+j)%3],x,1.98,z,1.09,1.56,.07);
        for(const y of [1.39,2.54])box(white,x,y,z,1.1,.065,.08);
      }
      walls.push([-7.5,z,2.65,.15,3]);
    }
  }
  for(let i=0;i<18;i++){
    const a=i*2.4,x=Math.sin(a),z=Math.cos(a);
    rock([0x627861,0x71885e,0x89995f][i%3],x*49,-2,z*49,15,(river?7:15)+i%7,16);
    tree(29*x,29*z,4+i%3);
  }
  const houses=river?[[9,-13],[12,-2],[10,7],[-11,8],[7,13]]:
    [[-6,-13],[3,-12],[10,-8],[12,0],[10,8],[-10,8]];
  houses.forEach(([x,z],i)=>hut(x,z,i));
  for(const [x,z] of [[-10,1],[5,-4],[-8,13],[14,4],[12,13],[-12,12],[5,-9]])tree(x,z,4.7);
  // Bands of flowers and grass between the houses.
  for(let i=0;i<92;i++){
    const x=(i%2?1:-1)*(3.5+i*7%17*.31),z=(i*17%51)*.42-8;
    if(Math.abs(z-3)<1.6 || x<0 && z<1)continue;
    rock(0x48843a,x,.16,z,.34,.31,.28);
    rock(i%3?gold:red,x,.42,z,.12,.13,.12);
  }
  // Merchant's stall, striped canopy, wares and a shopkeeper.
  for(const x of [-2,2])round(wood,x,1.48,-3,.085,2.96);
  for(let i=-5;i<=5;i++){
    box(i%2?white:accent,i*.42,3,-3,.42,.12,2.45);
    box(i%2?white:accent,i*.42,2.83,-1.81,.42,.35,.08);
  }
  box(wood,0,.51,-2.46,4,1,.95);
  box(gold,0,1,-2.46,4.2,.1,1);
  for(let i=-3;i<=3;i++){
    const x=i*.53;
    if(river){
      round(0xad4925,x,1.2,-2.43,.14,.29,.23);
      round(0xd57841,x,1.43,-2.43,.23,.19,.11);
      round(white,x,1.54,-2.43,.15,.05);
    }else for(let j=0;j<=i*i%3+1;j++)box([gold,teal,red][(i+3+j)%3],x,1.13+j*.15,-2.4,.5,.14,.7);
  }
  round(accent,0,1.09,-3.35,.43,1.15,.29);
  rock(0x925334,0,1.85,-3.35,.3,.35,.28);
  rock(0x34251a,0,2.07,-3.41,.34,.25,.33);
  for(const x of [-.105,.105])round(wood,x,1.88,-3.1,.032,.07);
  walls.push([0,-3,2.13,1.04,3]);
  // Gateway at the end of the road.
  for(const x of [-1.74,1.74])round(wood,x,1.75,12,.15,3.5);
  for(const x of [-1.74,1.74])walls.push([x,12,.14,.14,3.5]);
  box(wood,0,3.45,12,4.28,.25,.3);
  for(let i=-5;i<=5;i++)part(new T.ConeGeometry(.2,.49,4),[red,gold,teal][(i+5)%3],.34*i,3.11,12,Math.PI);
  const mesh=new T.Mesh(C.mergeGeometries(parts),C.Mat({vertexColors:true,roughness:1}));
  parts.forEach(g=>g.dispose());
  mesh.position.z=ROAD_Z;mesh.name=names[id];C.scene.add(mesh);
  current.visible=false;
  window.restoreVillage=()=>{
    current.visible=true;
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.material.dispose();
    delete window.restoreVillage;
  };
}
