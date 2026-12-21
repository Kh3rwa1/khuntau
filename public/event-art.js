// A painted cloth on the notice and on the roof of Maino's stall. The panel
// uses its full resolution. The world reuses a smaller canvas and one mesh.
export function paintEvent(c,kind){
  const cream='#fff2c3', straw='#ffbc46', leaf='#77c493', scarlet='#fc6342';
  const ground={wedding:'#8e2821',fair:'#185955',failure:'#613342',project:'#234860'}[kind];
  c.save();
  c.scale(c.canvas.width/720,c.canvas.height/204);
  c.fillStyle=ground;c.fillRect(0,0,720,204);
  c.lineCap=c.lineJoin='round';
  function dot(x,y,r,col=cream,h=r,angle=0){
    c.beginPath();c.ellipse(x,y,r,h,angle,0,Math.PI*2);c.fillStyle=col;c.fill();
  }
  function path(col,w,...pts){
    c.beginPath();
    for(let i=0;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1]);
    if(w){c.strokeStyle=col;c.lineWidth=w;c.stroke();}
    else {c.fillStyle=col;c.fill();}
  }
  const flower=(x,y)=>{
    for(let i=0;i<7;i++)dot(x+11*Math.cos(i*.9),y+11*Math.sin(i*.9),6,straw);
    dot(x,y,8,scarlet);dot(x,y,4);
  };
  for(const y of [7,197]){
    path(straw,3,0,y,720,y);
    for(let x=4;x<720;x+=14)dot(x,y===7?15:189,2.3);
  }
  for(const s of [-1,1]){
    c.save();c.translate(360,0);c.scale(s,1);
    for(const x of [155,245,335]){
      path(straw,2,x-45,16,x-21,35,x,39,x+21,35,x+45,16);
      for(let i=-2;i<=2;i++){
        const a=x+i*15,b=38-1.6*i*i;
        path(i%2?cream:scarlet,0,a-6,b,a+6,b,a,b+14);
      }
    }
    // Stems and grain around the central scene.
    for(const [x,y] of [[131,82],[216,104],[304,87]]){
      path(cream,3,x,175,x,y);
      for(let i=0;i<3;i++)for(const side of [-1,1])
        dot(x+side*(11+i*3),y+15+i*16,5,i===2?leaf:straw,12+3*i,side*.96);
      flower(x,y);
    }
    for(const x of [175,262]){
      path(straw,3,x-15,155,x,137,x+15,155,x,173,x-15,155);
      dot(x,155,6,cream);
      dot(x,104,5,scarlet);dot(x,91,4,straw);
    }
    c.restore();
  }
  path(cream,4,253,174,467,174);
  if(kind==='wedding'){
    // Two dancers holding hands under a garland.
    for(const s of [-1,1]){
      c.save();c.translate(360,0);c.scale(s,1);
      const cloth=s===1?cream:straw;
      path(cream,6,30,144,20,167,14,167);path(cream,6,45,145,62,168,68,168);
      path(cream,6,38,89,63,93,79,66);path(cream,6,33,90,17,111,0,103);
      path(cloth,0,19,82,55,82,45,108,66,150,11,150,29,108);
      for(let i=0;i<3;i++)path(scarlet,4,23+i*2,137-i*8,54-i*3,137-i*8);
      path(scarlet,6,49,84,27,105);
      dot(37,62,15);dot(48,52,9,straw);dot(29,61,2.5,ground);
      path(straw,3,4,25,44,33,82,23);
      c.restore();
    }
    flower(360,33);
  }else if(kind==='fair'){
    for(const x of [290,430])path(cream,7,x,63,x,171);
    for(let i=0;i<7;i++){
      const x=276+24*i,col=i%2?cream:scarlet;
      path(col,0,304+16*i,37,320+16*i,37,x+24,71,x,71);dot(x+12,71,12,col);
    }
    for(let i=0;i<3;i++){
      const x=316+44*i;
      for(let j=0;j<3;j++)dot(x+(j-1)*10,114-8*(j%2),8,[straw,leaf,scarlet][i]);
      path(cream,0,x-22,118,x+22,118,x+13,134,x-13,134);
    }
    path(straw,8,278,138,442,138);
    for(let x=305;x<430;x+=22)dot(x,155,6,scarlet);
  }else if(kind==='failure'){
    dot(364,70,40,scarlet);dot(364,70,30,straw);
    for(let i=-2;i<=2;i++){
      const x=360+29*i;
      path(cream,4,x,171,x,113,x+13,95,x+24,106);
      dot(x-8,145,4,leaf,13,-.77);dot(x+9,130,5,leaf,14,.87);
      dot(x+25,114,5,straw,12,-.2);
    }
  }else{
    for(const x of [305,414])path(cream,8,x,76,x,172);
    path(straw,0,265,84,360,28,455,84);path(scarlet,6,264,87,456,87);
    for(let i=-4;i<=4;i++)path(cream,3,360+14*i,60,360+19*i,79);
    for(const x of [326,360,394]){
      dot(x,123,13,straw,22);
      path(scarlet,5,x-11,116,x+11,116);path(cream,4,x-12,126,x+12,126);
    }
    path(cream,8,286,149,435,149);
  }
  c.restore();
}

export function eventStall(C,site){
  const T=C.THREE, group=new T.Group();
  group.name='event-stall';
  group.position.copy(site);group.rotation.y=C.market.rot;
  C.scene.add(group);
  const map=C.canvasTex(384,108,()=>{});
  const sign=new T.Mesh(new T.PlaneGeometry(3.14,.89),new T.MeshBasicMaterial({map,side:T.DoubleSide}));
  sign.position.set(0,3.12,.3);
  group.add(sign);
  let painted,level,water,trim;
  function build(n){
    if(trim){group.remove(trim);trim.geometry.dispose();}
    const parts=[], timber=0x633119, gold=0xefac3e, cream=0xffefb8;
    const add=(g,col,x,y,z)=>parts.push(C.kit.vc(g.translate(x,y,z),col));
    for(const x of [-1.5,1.5]){
      add(new T.BoxGeometry(.07,1.36,.07),timber,x,2.94,.25);
      add(new T.SphereGeometry(.108,6,4),gold,x,3.64,.28);
      for(let j=0;j<6;j++)add(new T.SphereGeometry(.078,6,4),j%2?gold:cream,x,2.47-j*.14,.34);
    }
    if(water){
      // A blue clay water jar, low table and brass drinking cup beside the stall.
      for(const x of [1.54,1.94])add(new T.BoxGeometry(.08,.56,.36),timber,x,.28,-.65);
      add(new T.BoxGeometry(.75,.09,.62),gold,1.74,.59,-.65);
      add(new T.SphereGeometry(.296,12,8).scale(1,1.14,1),0x197182,1.7,.93,-.65);
      for(const y of [.9,1.01])add(new T.CylinderGeometry(.3,.3,.032,12),cream,1.7,y,-.65);
      add(new T.CylinderGeometry(.19,.12,.12,12),0x244f63,1.7,1.24,-.65);
      add(new T.CylinderGeometry(.17,.17,.02,12),0x7adff2,1.7,1.3,-.65);
      add(new T.CylinderGeometry(.085,.057,.16,8),gold,2,.72,-.4);
    }
    // Three lidded bamboo grain bins, up on a shared shelf behind the counter.
    if(n){
      add(new T.BoxGeometry(2.85,.13,.67),timber,0,.55,-1.83);
      for(const x of [-1.22,1.22])add(new T.BoxGeometry(.13,.55,.52),timber,x,.275,-1.83);
      for(let i=0;i<n;i++){
        const x=(i-1)*.9;
        add(new T.CylinderGeometry(.38,.33,1.05,10),gold,x,1.13,-1.83);
        for(const y of [.73,.84,1.4,1.55])add(new T.CylinderGeometry(.39,.39,.058,10),y===.84?cream:timber,x,y,-1.83);
        add(new T.ConeGeometry(.46,.37,10),0xad4122,x,1.83,-1.83);
      }
    }
    trim=new T.Mesh(C.mergeGeometries(parts),C.kit.houseVC);
    group.add(trim);
    parts.forEach(g=>g.dispose());
  }
  return {
    show(e){
      if(e.kind!==painted){
        paintEvent(map.image.getContext('2d'),e.kind);
        map.needsUpdate=true;
        painted=e.kind;
      }
      if(level!==e.level||water!==e.water){level=e.level;water=e.water;build(level);}
      group.visible=true;
    },
    hide(){group.visible=false;}
  };
}
