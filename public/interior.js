// Fixed architecture and cooking utensils. Leave the space above the mural,
// bed and centre floor free for the decorations in house.js.
export function finishHome(C, room, doorZ, width, depth, height, fixedMaterials) {
  const { THREE:T, kit } = C, parts = [], back = -depth/2;
  const timber = 0x713c23, bamboo = 0xd18a43, saffron = 0xffbd4e, clay = 0xbf4726;
  function add(geo, colour, x, y, z) {
    parts.push(kit.vc(geo.translate(x,y,z),colour));
  }
  function box(x,y,z,w,h,d,colour) {
    add(new T.BoxGeometry(w,h,d),colour,x,y,z);
  }
  // Sal posts bound with cane and a carved lintel along the eaves.
  for (const side of [-1,1]) {
    const x=side*(width/2-.05);
    box(x,height-.06,0,.19,.16,depth,timber);
    box(x,.085,0,.095,.17,depth,0x803221);
    for (const z of [back+.08,-.54,-back-.08]) {
      box(x, height/2,z,.16,height,.16,timber);
      for (const y of [.21,.28,height-.24,height-.18]) box(x,y,z,.18,.04,.18,bamboo);
    }
    for (let i=0;i<9;i++) box(x,height-.08,back+.3+i*.62,.26,.1,.14,bamboo);
  }
  box(0,.08,back+.04,width,.16,.08,0x803221);
  box(0,height-.05,back+.05,width,.15,.18,timber);
  box(0,height-.13,back+.09,width,.032,.09,bamboo);
  box(0,-.1,0,width+.16,.19,depth+.09,0x803221);
  box(0,-.055,-back+.055,width+.14,.033,.04,bamboo);
  // Bamboo lattice. A sill and short projecting jambs give the opening depth.
  const wx=-2.12, wy=1.66;
  for (const s of [-1,1]) {
    box(wx+s*.71,wy,back+.085,.105,1.14,.18,timber);
    box(wx,wy+s*.51,back+.1,1.68,.1,.22,timber);
    box(wx,wy+s*.45,back+.16,1.4,.03,.06,bamboo);
  }
  for (let i=-2; i<=2; i++) box(wx+i*.226,wy,back+.09,.033,.91,.055,bamboo);
  box(wx,wy-.07,back+.11,1.38,.05,.065,timber);
  // A kitchen shelf with grain jars, brass thalis and bright bands of slip.
  box(1.41,1.35,back+.165,1.78,.085,.33,timber);
  box(1.41,1.38,back+.33,1.8,.022,.035,bamboo);
  for (const x of [.72,2.1]) box(x,1.22,back+.115,.085,.22,.18,timber);
  for (const x of [.92,1.45]) {
    add(new T.CylinderGeometry(.235,.215,.05,24).rotateX(Math.PI/2),0xc37a2e,x,1.65,back+.06);
    for (const r of [.224,.159]) add(new T.TorusGeometry(r,.014,4,24),saffron,x,1.65,back+.096);
  }
  for (let i=0;i<3;i++) {
    const x=1.72+i*.205, h=i===1?.29:.19;
    add(new T.CylinderGeometry(.08,.093,h,10),i===1 ? clay : 0x9b511e,x,1.4+h/2,back+.19);
    for (const y of [h*.45,h*.87]) add(new T.CylinderGeometry(.094,.094,.025,10),saffron,x,1.4+y,back+.19);
  }
  // Woven winnowing baskets on the left wall.
  for (const [z,y,r] of [[-1.8,1.87,.39],[-1.06,1.67,.27],[.49,1.99,.34],[1.34,1.81,.27]]) {
    add(new T.CylinderGeometry(r,r*.84,.065,24).rotateZ(-Math.PI/2),bamboo,-3.41,y,z);
    for (let i=1; i<=4; i++) add(new T.TorusGeometry(r*i/4,.015,4,24).rotateY(Math.PI/2),
      i%2 ? saffron : timber,-3.37,y,z);
  }
  // An opening with coals at the foot of the clay stove and a raised lamp wick.
  add(new T.SphereGeometry(.155,10,6).scale(1,.85,.48),0x291613,2.35,.118,-1.663);
  for (let i=-1;i<=1;i++) add(new T.SphereGeometry(.046,6,4),saffron,2.35+i*.08,.08,-1.595);
  add(new T.SphereGeometry(.046,8,6).scale(1,2,1),0xffdf82,2.9,1.51,back+.14);
  // Fold the fixed furniture into this batch in room coordinates. Its meshes
  // own their geometry. Leave the moving lid, food and purchased items alone.
  for (const item of [...room.children]) {
    if (!fixedMaterials.includes(item.material)) continue;
    item.updateMatrix();
    parts.push(kit.vc(item.geometry.applyMatrix4(item.matrix),item.material.color));
    room.remove(item);
  }
  const trim = new T.Mesh(C.mergeGeometries(parts),kit.shade(C.Mat({vertexColors:true}),{room:true}));
  room.add(trim);
  parts.forEach(g=>g.dispose());

  // A single view out to the fields, cropped differently through each opening.
  const view = C.canvasTex(512,256,(c,w,h)=>{
    const sky = c.createLinearGradient(0,0,0,h);
    ['#74c6ef','#ffeab2','#fff4c0','#abc251','#da9942'].forEach((s,i)=>sky.addColorStop(i*.25,s));
    c.fillStyle=sky; c.fillRect(0,0,w,h);
    for (let i=0; i<3; i++) {
      c.fillStyle=['#95b6ae','#4f9182','#4a7948'][i];
      c.beginPath(); c.moveTo(0,157);
      for (let x=0;x<=w;x+=4) c.lineTo(x,100+i*21+13*Math.sin(x*.028+i*3)+5*Math.cos(x*.075)+2*Math.sin(x*3));
      c.lineTo(w,157); c.fill();
    }
    c.fillStyle='#f6c177'; c.beginPath(); c.moveTo(387,158); c.lineTo(399,158);
    c.bezierCurveTo(435,180,357,205,446,256); c.lineTo(349,256); c.quadraticCurveTo(313,225,387,158); c.fill();
    for (const x of [34,266,332,456]) {
      c.fillStyle='#573e23'; c.fillRect(x-5,64,10,121);
      for (let i=0;i<16;i++) {
        c.fillStyle=['#376241','#538640','#7fa330','#b7c956'][i>>2];
        c.beginPath(); c.arc(x+31*Math.sin(i*1.7),88-i*4+15*Math.cos(i*5),24,0,7); c.fill();
      }
    }
  });
  function aperture(w,h,u,span) {
    const plane = new T.PlaneGeometry(w,h), uv=plane.attributes.uv;
    for (let i=0; i<uv.count; i++) uv.setX(i,u+span*uv.getX(i));
    return plane;
  }
  const window = aperture(1.4,1,0,.6).translate(wx,wy,back+.026);
  const door = aperture(1,1.9,.65,.26).rotateY(-Math.PI/2).translate(width/2-.025,.95,doorZ);
  const mat = kit.shade(C.Mat({map:view}),{outside:true});
  room.add(new T.Mesh(C.mergeGeometries([window,door]),mat));
  window.dispose(); door.dispose();
}
