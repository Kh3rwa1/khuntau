// Sohrai's sprite atlas is baked offline with Rust Lab. See tools/rustlab.
// Red stores diffuse intensity, green a highlight, alpha the silhouette.
export const TILE={dust:0,steam:4,soil:5,drop:6,fibre:7,firefly:8,glow:9,leaf:10,petal:11,
  flame:12,crown:13,glint:14,streak:15};

const tau=2*Math.PI;
const clamp=x=>Math.max(0,Math.min(x,1));
const fade=x=>{x=clamp(x);return x*x*(3-2*x);};
const fract=x=>x-Math.floor(x);
const seed=i=>fract(Math.sin(i*83.41+1.4)*43758.5453);

// Straight-alpha art, premultiplied output. Light has zero occluding alpha,
// so dust, water, solid fragments and glows can be drawn in one call.
function batch(T,scene,camera,atlas,capacity) {
  const shape=new T.PlaneGeometry(1,1);
  const cells=new T.InstancedBufferAttribute(new Float32Array(capacity*4),4);
  shape.setAttribute('cell',cells);
  const material=new T.ShaderMaterial({
    uniforms:{sheet:{value:atlas}},transparent:true,depthWrite:false,premultipliedAlpha:true,
    vertexShader:`
      attribute vec4 cell;
      varying vec2 st;
      varying vec4 tint;
      varying float glow,frameMix;
      void main(){
        st=(vec2(mod(cell.x,4.),floor(cell.x/4.))+vec2(uv.x,1.-uv.y))*.25;
        tint=vec4(instanceColor,cell.y);glow=cell.z;frameMix=cell.w;
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform sampler2D sheet;
      varying vec2 st;
      varying vec4 tint;
      varying float glow,frameMix;
      void main(){
        vec4 art=texture2D(sheet,st);
        if(frameMix>0.)art=mix(art,texture2D(sheet,st+vec2(.25,0.)),frameMix);
        float a=tint.a*art.a;
        gl_FragColor=vec4(mix(tint.rgb*art.r,vec3(1.),art.g),a);
        #include <colorspace_fragment>
        gl_FragColor.rgb*=a;
        gl_FragColor.a*=1.-glow;
      }`
  });
  const im=new T.InstancedMesh(shape,material,capacity);
  im.name='Village effects'; im.userData.everywhere=1;
  im.count=0; im.visible=false; im.frustumCulled=false; im.renderOrder=3;
  const colour=new T.Color(), m=new T.Matrix4(), q=new T.Quaternion(), axis=new T.Vector3(0,0,1);
  const pos=new T.Vector3(), scale=new T.Vector3();
  im.setColorAt(0,colour);
  for (const a of [cells,im.instanceMatrix,im.instanceColor]) a.setUsage(T.DynamicDrawUsage);
  scene.add(im);
  function write(tile,rgb,alpha,glow) {
    if (im.count>=capacity || alpha<.004) return;
    const i=im.count++;
    im.setMatrixAt(i,m);im.setColorAt(i,colour.setHex(rgb));
    cells.setXYZW(i,Math.floor(tile),alpha,glow,fract(tile));
  }
  function card(tile,x,y,z,w,h,angle,rgb,alpha,glow=0) {
    q.setFromAxisAngle(axis,angle).premultiply(camera.quaternion);
    m.compose(pos.set(x,y,z),q,scale.set(w,h,1));
    write(tile,rgb,alpha,glow);
  }
  // Align the long side to the actual 3D flight segment. Keep the narrow
  // side perpendicular to the eye vector even during the arrow-follow shot.
  const tangent=new T.Vector3(), side=new T.Vector3(), view=new T.Vector3();
  function streak(from,to,width,alpha) {
    tangent.subVectors(to,from);
    const len=tangent.length();
    if(len<.001)return;
    pos.lerpVectors(from,to,.5);
    side.crossVectors(tangent,view.subVectors(camera.position,pos));
    if(side.lengthSq()<1e-8)return;
    side.setLength(width);view.crossVectors(side,tangent).normalize();
    m.makeBasis(side,tangent,view).setPosition(pos);
    write(TILE.streak,0xffebbc,alpha,1);
  }
  function finish() {
    im.visible=im.count>0;
    if(im.visible) cells.needsUpdate=im.instanceColor.needsUpdate=im.instanceMatrix.needsUpdate=true;
  }
  return {im,card,streak,finish};
}

export function villageEffects(T,scene,camera,quality,perf,reduced,atlas) {
  const {im,card,streak,finish}=batch(T,scene,camera,atlas,256);
  const V=()=>new T.Vector3();
  const pool=n=>({im,live:0,items:Array.from({length:n},()=>({on:false,pos:V(),vel:V()}))});
  // Reserve the original slots for game feedback even in a shower of petals.
  const dustPool=pool(46), sparkPool=pool(30), pieces=pool([40,68,92][quality]);
  const pools=[dustPool,pieces,sparkPool];
  let clock=0, area, serial=0;
  const density=()=>perf.thin ? .3:[.56,.8,1][quality];
  function emit(P,pos,o) {
    const u=P.items.find(u=>!u.on);
    if(!u)return;
    u.pos.copy(pos);u.vel.copy(o.vel);
    u.life=0;u.max=o.life;u.size=o.size;u.grow=o.grow||0;u.grav=o.grav||0;
    u.tile=P===sparkPool?TILE.glow:TILE.dust;
    u.color=o.color??(P===sparkPool?0xffdc98:0xd7b585);
    u.spin=0;u.angle=serial++*2.4;u.on=true;P.live++;
  }
  function clear() {
    for(const p of pools){
      for(const u of p.items)u.on=false;
      p.live=0;
    }
    im.count=0;im.visible=false;
  }
  // Ballistic tracks store initial conditions. Sampling absolute age keeps
  // landings stable across low refresh rates, skipped frames and slow motion.
  function burst(kind,at,dir,power=1) {
    if(reduced)return;
    const wet=kind==='splash'||kind==='rain', hit=kind==='hit', hoof=kind==='hoof';
    const music=kind==='beat', victory=kind==='victory';
    const amount=wet?(kind==='rain'?3:22):hit?14:hoof?6:music?8:victory?54:15;
    const n=Math.max(2,Math.round(amount*density()*power));
    const phase=serial++*2.4;
    for(let i=0;i<n;i++){
      const u=pieces.items.find(u=>!u.on);
      if(!u)return;
      const a=phase+i*2.4, x=Math.cos(a), z=Math.sin(a);
      const f=seed(serial++), b=seed(serial), s=.5+.5*f;
      u.on=true;pieces.live++;u.life=0;u.pos.copy(at);
      u.spin=(2*b-1)*11;u.angle=a;
      u.tile=TILE.soil;u.color=i%2?0x855537:0xc4894c;
      u.size=.048+s*.058;u.grav=9.8;
      u.vel.set(x*1.9*s,1.2+f*2,z*1.9*s);
      if(wet){
        u.tile=TILE.drop;u.color=i%2?0xb0e5f4:0xffffff;
        u.spin=0;u.size=(.042+.061*b)*power;
        u.vel.set(x*(.65+1.4*b)*power,(1.45+2.5*f)*power,z*(.65+1.4*b)*power);
        if(!i && kind==='splash'){
          u.tile=TILE.crown;u.size=power;u.vel.set(0,0,0);
        }
      }else if(hoof){
        const side=(i%2?1:-1), back=1+1.8*f;
        u.pos.x+=.22*side*dir.z-.56*dir.x;u.pos.z-=.22*side*dir.x+.56*dir.z;
        u.pos.y=.068;
        u.vel.set(side*dir.z*s-back*dir.x,1+1.8*b,-side*dir.x*s-back*dir.z);
      }else if(hit){
        u.tile=TILE.fibre;u.color=i%2?0xe6c57a:0xffedbc;
        u.size=.074+.12*b;u.vel.addScaledVector(dir,-1.4*s);
      }else if(music||victory){
        u.tile=TILE.petal;u.color=[0xff9420,0xffcf47,0xe85e12,0xffe398][i%4];
        u.size=(.1+.1*b)*(victory?1:.76);u.grav=victory?2.1:5.1;
        if(victory){
          u.pos.x+=x*(.75+f);u.pos.z+=z*(.75+f);u.pos.y+=1.15+1.3*b;
          u.vel.set(x*.65,1.2*f,z*.65);u.life=-.44*b;
        }else u.vel.set(x*1.5*s,1.05+f*power,z*1.5*s);
      }
      const bottom=wet ? .04:.018;
      u.max=u.tile===TILE.crown ? .36:(u.vel.y+Math.sqrt(u.vel.y**2+2*u.grav*Math.max(0,u.pos.y-bottom)))/u.grav;
    }
  }

  function tracks(dt,wind,rain) {
    for(const P of pools){
      if(!P.live)continue;
      for(const u of P.items){
        if(!u.on)continue;
        u.life+=dt;
        const t=u.life;
        if(t<0)continue;
        if(t>=u.max){u.on=false;P.live--;continue;}
        const k=t/u.max,p=u.pos,v=u.vel;
        let x=p.x+t*v.x, y=p.y+t*(v.y-.5*u.grav*t), z=p.z+t*v.z;
        if(P===dustPool){
          const d=u.size+k*u.grow;
          x+=wind.x*wind.z*t*t*.42;z+=wind.y*wind.z*t*t*.42;
          card(3*k,x,y,z,d,d*.9,u.angle+.6*k,u.color,.76*(1-k)*(1-.74*rain));
        }else if(P===sparkPool){
          const d=u.size+k*u.grow;
          card(TILE.glow,x,y,z,d,d,0,u.color,1-k,1);
        }else if(u.tile===TILE.crown){
          const h=u.size*(.12+.55*Math.sin(Math.PI*k));
          card(u.tile,x,y+h*.31,z,u.size*(.42+1.05*k),h,0,0xc3edff,.83*(1-k));
        }else if(u.tile===TILE.drop){
          const vy=v.y-t*u.grav;
          card(u.tile,x,y,z,u.size*.72,u.size*(1+.39*Math.abs(vy)),0,u.color,.95);
          if(u.size>.076 && Math.abs(vy)<.58)
            card(TILE.glint,x,y,z,.19,.19,u.angle,0xe6fcff,.94*fade(1-Math.abs(vy)/.58),1);
        }else{
          const petal=u.tile===TILE.petal;
          if(petal){
            const drift=t*(.4*wind.z+.23*Math.sin(4*t+u.angle));
            x+=wind.x*drift;z+=wind.y*drift;
          }
          const turn=u.angle+u.spin*t;
          const w=u.size*(u.tile===TILE.fibre ? .36:1);
          card(u.tile,x,y,z,w*(.23+.77*Math.abs(Math.cos(turn))),u.size,turn,u.color,fade((1-k)*5));
        }
      }
    }
  }

  function hearth(room,origin) {
    const x=origin.x+room.x, y=origin.y+room.y, z=origin.z+room.z;
    for(let i=0;i<8;i++){
      const k=fract(clock*.47+i/8), d=.18+.44*k;
      card(TILE.steam,x+.09*Math.sin(7*k+clock*2)+.14*k*k,y+.55+k*.98,z-.42,d,d*1.3,k*2,
        0xfff4de,.43*fade(6*k)*(1-k));
    }
    for(let i=0;i<3;i++){
      const h=.21+.08*Math.sin(13*clock+i*7)+.026*Math.cos(23*clock+i);
      card(TILE.flame,x+.087*(i-1),y+.37*h,z,.15,h,.22*Math.sin(6*clock+i),0xff8418,.95,1);
      const k=fract(clock*.9+i*.33);
      card(TILE.firefly,x+.12*Math.sin(7*k+i),y+.59*k,z,.084,.084,0,0xff7721,1-k,1);
    }
  }

  // Ambient tracks loop around fixed world anchors. Walking or turning the
  // camera cannot move a firefly. Wind drives the canopy and fallen leaves.
  function garden(center,eye,wind,dark,pond) {
    if(!center)return;
    const distance=Math.hypot(eye.x-center.x,eye.z-center.z);
    const weight=fade((16-distance)/5);
    if(!weight)return;
    const count=Math.round((pond?32:19)*density());
    for(let i=0;i<count;i++){
      const phase=seed(i+3), a=i*2.4, r=pond?2.3+1.35*phase:1+2.75*phase;
      const x=center.x+Math.cos(a)*r, z=center.z+Math.sin(a)*r;
      const t=clock*(.74+.48*phase)+a;
      if(dark>.05){
        const glow=.08+.92*Math.pow(.5+.5*Math.sin(2.8*t),4);
        const d=.13+.12*glow;
        card(TILE.firefly,x+.39*Math.sin(t*.7),.44+phase+.22*Math.sin(t),z+.38*Math.cos(t*.91),
          d,d,0,i%3?0xdfff5c:0xffbb42,glow*weight*dark,1);
      }
      if(dark<.94){
        const leaf=!pond && i%3===0, k=fract(clock*(leaf ? .19:.13)+phase);
        const drift=(k-.5)*wind.z*3.6, d=leaf ? .16:.05+.042*phase;
        const y=leaf?3.75*(1-k):.56+1.75*phase+.24*Math.sin(t);
        card(leaf?TILE.leaf:TILE.firefly,x+drift*wind.x+.26*Math.sin(t*2),y,z+drift*wind.y,
          d*(leaf ? .35+.65*Math.abs(Math.sin(6*t)):1),d,t*2,leaf?(i%2?0xe3a937:0xb3bd3d):0xffe39b,
          weight*(1-dark)*fade(k*7)*fade((1-k)*6),leaf?0:1);
      }
    }
  }

  function monsoon(eye,wind,strength) {
    const n=quality===0?4:8;
    for(let i=0;i<n;i++){
      const k=fract(clock*.16+seed(i+1)), x=eye.x+Math.sin(i*2.4)*7, z=eye.z+Math.cos(i*2.4)*7;
      const drift=(k-.5)*wind.z*5;
      card(TILE.steam,x+drift*wind.x,eye.y+.52+.29*Math.sin(i+clock),z+drift*wind.y,
        6.8,1.65,.06*Math.sin(clock+i),0xc1d5dc,.19*strength*Math.sin(Math.PI*k));
    }
  }

  function lamps(items,wind,dark) {
    for(let i=0;i<items.length;i++){
      const p=items[i].pos;
      if(camera.position.distanceToSquared(p)>180)continue;
      const k=fract(clock*.87+seed(i));
      const w=wind.z*k*k*.4;
      card(TILE.firefly,p.x+w*wind.x,p.y+.07+.5*k,p.z+w*wind.y,.085,.085,0,0xff8521,(1-k)*dark,1);
      card(TILE.glow,p.x,p.y+.08,p.z,.73,.66,0,0xff8929,(.21+.045*Math.sin(clock*6+i))*dark,1);
    }
  }

  const tip=V(),tail=V(),rainPoint=V();
  function arrow(f) {
    // Sample the same parabolic arc as story.js, behind the shaft only.
    for(let i=0;i<6;i++){
      const t=f.k-.036*i;
      if(t<=0)break;
      const t0=Math.max(0,t-.037);
      tip.lerpVectors(f.from,f.to,t);tip.y+=Math.sin(t*Math.PI)*.5;
      tail.lerpVectors(f.from,f.to,t0);tail.y+=Math.sin(t0*Math.PI)*.5;
      streak(tail,tip,.044+.006*i,.56*(1-i/6));
    }
  }
  function rainDrop(x,z) {
    if(!perf.thin)burst('rain',rainPoint.set(x,.04,z),null,.44);
  }
  function update(dt,game,story,weather,wind,flames) {
    const village=game.mode==='story'?story:null;
    const here=village?village.area():game.mode;
    if(area!==here){ if(area!==undefined)clear(); area=here; }
    clock+=dt;
    im.count=0;
    const rain=weather.rain||0, dark=clamp((weather.night||0)+(weather.dusk||0)*.56);
    const W=village?.routine.W;
    if(!reduced && here===2 && !W.visits?.active && W.ember)hearth(W.room.position,W.ember.position);
    if(!reduced && !perf.thin && here===1) {
      const eye=game.p.pos;
      if(rain>.06)monsoon(eye,wind,rain);
      else {
        garden(W.water?.position,eye,wind,dark,true);
        garden(W.akhraProps?.tree,eye,wind,dark,false);
      }
      if(dark>.05)lamps(flames.items,wind,dark);
    }
    tracks(dt,wind,rain);
    if(!reduced && here===1 && village.routine.S.mode==='aim' && village.routine.arch.fly)
      arrow(village.routine.arch.fly);
    finish();
  }
  return {dustPool,sparkPool,pieces,emit,burst,update,clear,rainDrop,im};
}
