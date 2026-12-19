// One Sohrai sky cycle lasts six minutes. This clock never advances festival days.
export const skies = ['Auto','Daylight','Rain','Thunderstorm','Night'];
const ease=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
export function forecast(seconds,mode='Auto',reduced=false){
  const t=seconds%360;
  const band=(a,b,c,d)=>ease((t-a)/(b-a))*(1-ease((t-c)/(d-c)));
  const auto=mode==='Auto';
  const night=auto?band(121,185,260,324):Number(mode==='Night');
  const dusk=auto?band(105,145,150,180)+band(263,294,299,338):0;
  const storm=auto?band(73,84,103,112):Number(mode==='Thunderstorm');
  const rain=auto?band(42,65,110,131):Number(mode==='Rain'||storm>0);
  const age=(seconds+10)%13;
  const flash=reduced?0:storm*ease(age/.09)*(1-ease((age-.09)/.66));
  return {night,dusk,storm,rain,flash,age};
}

// env (optional, from index.html): { sunDir, wet: () => [ground materials], houses, flames, ringR }.
// Places away from home say what they need through scene.userData: air = { color, near, far } (the place's own haze),
// lampsAt = [{ x, z, rot, d, y }] (the doors a lamp burns beside at night). See routes.js.
export function weatherSystem(THREE,scene,camera,sky,sun,hemi,fill,audio,cheap,reduced,env={}){
  const colour=hex=>new THREE.Color(hex);
  const day=sun.color.clone(), evening=colour(0xff8951),moon=colour(0x94baff),cloud=colour(0xb9cce3);
  const U=scene.userData, fog0=U.fog0||{color:scene.fog.color.clone(),near:scene.fog.near,far:scene.fog.far};
  U.fog0=fog0;   // the home village's own haze, kept for the other places (routes.js) while the weather moves the fog about
  const mist=colour(0x899eae),dark=colour(0x304870),gold=colour(0xff9761);
  const u=sky.material.uniforms;
  let drops,bed,rumble,volume=0,rolling=false,lastAge=0,elapsed=0,previous=0,wet=0;
  const state={};
  // Reuse one line buffer. Particle positions stay in world space as the camera moves.
  const count=cheap?420:1100,seed=[],forward=new THREE.Vector3();
  function build(){
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*6),3).setUsage(THREE.DynamicDrawUsage));
    for(let i=0;i<count;i++)seed.push([Math.random()*22,Math.random()*22,Math.random()*14,9+Math.random()*6]);
    drops=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0xc6e7ff,transparent:true,depthWrite:false}));
    drops.frustumCulled=false;drops.name='rain';scene.add(drops);
  }
  function shower(w,t,inside){
    if(drops)drops.visible=false;
    if(inside||w.rain<.01)return;
    if(!drops)build();
    drops.visible=true;
    const n=Math.ceil(count*w.rain*(reduced ? .2 : .72+.28*w.storm));
    const a=drops.geometry.attributes.position,cam=camera.position;
    camera.getWorldDirection(forward);
    const wrap=(x,centre)=>x-22*Math.floor((x-centre+11)/22);
    for(let i=0;i<n;i++){
      const [sx,sz,sy,v]=seed[i],speed=reduced?5:v;
      const h=sy-t*speed;
      const x=wrap(sx+t*1.6,cam.x+forward.x*7),z=wrap(sz,cam.z+forward.z*7),y=h-14*Math.floor(h/14)+Math.max(0,cam.y-7);
      a.setXYZ(i*2,x,y,z);
      a.setXYZ(i*2+1,x+.033,y-speed*.021,z);
    }
    a.needsUpdate=true;drops.geometry.setDrawRange(0,n*2);
    drops.material.opacity=(reduced ? .19 : .42)*Math.min(1,w.rain*4);
  }
  // --- lamp light at night: no real lights (every lit material would pay for them on a phone). One instanced draw of
  // soft additive discs: a pool of warm light on the ground under each diya of the ring and before each door, a wash
  // up the wall beside the door, and the flame itself. Built when night first falls; nothing is drawn by day.
  const hash=n=>{const v=Math.sin(n*127.1+31.7)*43758.5453;return v-Math.floor(v);};
  const m4=new THREE.Matrix4(),q4=new THREE.Quaternion(),e4=new THREE.Euler(),v4=new THREE.Vector3(),s4=new THREE.Vector3(),c4=new THREE.Color();
  const lamp={mesh:null,at:undefined,items:[],lit:0};
  function glowTex(){
    const c=document.createElement('canvas');c.width=c.height=64;
    const x=c.getContext('2d'),g=x.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'rgba(255,255,255,1)');g.addColorStop(.25,'rgba(255,255,255,.55)');g.addColorStop(.6,'rgba(255,255,255,.14)');g.addColorStop(1,'rgba(255,255,255,0)');
    x.fillStyle=g;x.fillRect(0,0,64,64);
    const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t;
  }
  function lampSpots(){
    const list=[], away=U.lampsAt;
    // kind 0: flat on the ground, 1: upright against a wall (ry = which way it faces), 2: the flame, upright
    const door=(h,i)=>{
      const sn=Math.sin(h.rot),cs=Math.cos(h.rot),y=h.y||0,side=i%2?1:-1, f=h.d/2;
      const px=h.x+sn*(f+.34)+cs*side*.95, pz=h.z+cs*(f+.34)-sn*side*.95;            // on the plinth beside the door
      list.push({k:0,x:h.x+sn*(f+1.7)+cs*side*.5,y:y+.05,z:h.z+cs*(f+1.7)-sn*side*.5,r:3.1,ry:0,g:.5,ph:i*1.7});
      list.push({k:1,x:h.x+sn*(f+.07)+cs*side*.95,y:y+1.25,z:h.z+cs*(f+.07)-sn*side*.95,r:1.5,ry:h.rot,g:.42,ph:i*1.7});
      list.push({k:2,x:px,y:y+.47,z:pz,r:.3,ry:h.rot,g:1.5,ph:i*1.7});
    };
    if(away)away.forEach(door);
    else{
      (env.houses||[]).forEach(door);
      const n=env.flames?.live||0, r=env.ringR||0;
      for(let i=0;i<n;i++){const a=i/n*Math.PI*2;list.push({k:0,x:Math.cos(a)*r,y:.05,z:Math.sin(a)*r,r:1.25,ry:0,g:.34,ph:i*2.3});}
    }
    return list;
  }
  function lamps(night,t,inside){
    const on=night>.12 && !inside;
    if(lamp.mesh)lamp.mesh.visible=on;
    lamp.lit=0;
    if(!on)return;
    const where=U.lampsAt||null, n0=env.flames?.live||0;
    if(!lamp.mesh || lamp.at!==where || lamp.n0!==n0){
      const items=lampSpots();
      if(lamp.mesh && lamp.mesh.instanceMatrix.count<items.length){scene.remove(lamp.mesh);lamp.mesh.dispose();lamp.mesh=null;}
      if(!lamp.mesh){
        lamp.mesh=new THREE.InstancedMesh(new THREE.PlaneGeometry(2,2),new THREE.MeshBasicMaterial({map:lamp.tex||(lamp.tex=glowTex()),transparent:true,
          blending:THREE.AdditiveBlending,depthWrite:false,fog:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),Math.max(64,items.length));
        lamp.mesh.frustumCulled=false;lamp.mesh.renderOrder=3;lamp.mesh.name='lamp light';scene.add(lamp.mesh);
      }
      items.forEach((o,i)=>{
        if(o.k===0)e4.set(-Math.PI/2,0,0);else e4.set(0,o.ry,0);
        s4.set(o.r,o.k===1?o.r*.8:o.r,1);
        lamp.mesh.setMatrixAt(i,m4.compose(v4.set(o.x,o.y,o.z),q4.setFromEuler(e4),s4));
      });
      lamp.mesh.count=items.length;lamp.mesh.instanceMatrix.needsUpdate=true;
      lamp.items=items;lamp.at=where;lamp.n0=n0;
    }
    const k=Math.min(1,(night-.12)/.5);
    lamp.items.forEach((o,i)=>{   // an oil flame is never still: two slow waves and a quick one, each lamp on its own
      const f=reduced?1:.86+.09*Math.sin(t*5.1+o.ph)+.05*Math.sin(t*13.7+o.ph*2.1), g=o.g*k*f;
      lamp.mesh.setColorAt(i,c4.setRGB(g,g*.62,g*.24));
    });
    lamp.mesh.instanceColor.needsUpdate=true;
    lamp.lit=lamp.items.length;
  }
  // --- wet ground: the earth and the grass darken and take a sheen while it rains and for a while after; puddles
  // stand in the low places and every drop that lands leaves a ring. Puddles and rings are one instanced draw.
  const soak={mats:null,base:[],mesh:null,cell:null,rings:[],n:0,at:undefined};
  function wetGround(k){
    if(!soak.mats){
      soak.mats=(env.wet?.()||[]).filter(Boolean);
      soak.base=soak.mats.map(m=>({c:m.color.clone(),r:m.roughness}));
    }
    const wm=U.waterMat;   // the pond and the river: under a rain sky the sun's glitter spreads and dims
    if(wm && wm.roughness!==undefined){if(soak.w0===undefined)soak.w0=wm.roughness;wm.roughness=soak.w0+(.6-soak.w0)*Math.min(1,k*1.5);}
    soak.mats.forEach((m,i)=>{
      const b=soak.base[i];
      m.color.copy(b.c).multiplyScalar(1-.26*k);
      if(b.r!==undefined)m.roughness=b.r-(b.r-.74)*k;   // a sheen, not a mirror: lower than this and the bumped ground glitters white under the low sun
    });
  }
  function puddleSpots(){
    const list=[], away=U.lampsAt, R=n=>hash(n+(away?500:0));
    const pool=(x,z,s,n)=>list.push({x,z,sx:s*(.8+.6*R(n)),sz:s*(.6+.5*R(n+.5)),ry:R(n+.3)*6.28});
    if(away){
      const z0=away.z0||0;
      away.forEach((h,i)=>{if(!h.y){const f=h.d/2+2.4,o=(R(i)-.5)*2.4;pool(h.x+Math.sin(h.rot)*f+Math.cos(h.rot)*o,h.z+Math.cos(h.rot)*f-Math.sin(h.rot)*o,.9,i);}});
      for(let i=0;i<9;i++)pool((R(i+40)-.5)*11,z0+.6+(R(i+60)-.5)*9+3,.7+R(i+80)*.6,i+90);
      for(let i=0;i<4;i++)pool((R(i+140)-.5)*1.2,z0+13+i*4.5,.8,i+150);   // in the ruts of the way in
    }else{
      (env.houses||[]).forEach((h,i)=>{const f=h.d/2+2.3,o=(R(i)-.5)*2.6;pool(h.x+Math.sin(h.rot)*f+Math.cos(h.rot)*o,h.z+Math.cos(h.rot)*f-Math.sin(h.rot)*o,.95,i);});
      for(let i=0;i<14;i++){const a=R(i+20)*6.28,r=3.5+R(i+40)*12;pool(Math.cos(a)*r,Math.sin(a)*r,.6+R(i+60)*.8,i+70);}
    }
    return list;
  }
  const RINGS=cheap?36:80;
  function puddles(w,t,inside,dt){
    const show=!inside && (wet>.04 || w.rain>.02);
    if(soak.mesh)soak.mesh.visible=show;
    soak.n=0;
    if(!show)return;
    const where=U.lampsAt||null;
    if(!soak.mesh){
      const geo=new THREE.PlaneGeometry(2,2).rotateX(-Math.PI/2);
      soak.cell=new THREE.InstancedBufferAttribute(new Float32Array((RINGS+40)*3),3).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('cell',soak.cell);
      const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1.5,polygonOffsetUnits:-1.5,
        uniforms:{sheen:{value:new THREE.Color()},fogC:{value:scene.fog.color},fogN:{value:45},fogF:{value:165}},
        vertexShader:`attribute vec3 cell; varying vec2 vUv; varying vec3 vC; varying float vD;
          void main(){ vUv=uv; vC=cell; vec4 mv=modelViewMatrix*instanceMatrix*vec4(position,1.0); vD=-mv.z; gl_Position=projectionMatrix*mv; }`,
        fragmentShader:`uniform vec3 sheen; uniform vec3 fogC; uniform float fogN; uniform float fogF; varying vec2 vUv; varying vec3 vC; varying float vD;
          void main(){
            vec2 p=vUv*2.0-1.0; float r=length(p), a; vec3 c;
            if(vC.x<0.5){ /* a ring spreading from where a drop landed */
              float w=0.2+0.8*vC.z; a=(1.0-smoothstep(0.0,0.13,abs(r-w)))*(1.0-vC.z)*vC.y*0.34; c=sheen;
            }else{ /* standing water: a ragged edge, dark earth showing through, the sky lying on it */
              float ang=atan(p.y,p.x), edge=0.78+0.1*sin(ang*3.0+vC.z)+0.07*sin(ang*7.0+vC.z*2.3);
              a=(1.0-smoothstep(edge-0.3,edge,r))*vC.y*0.58;
              c=mix(vec3(0.045,0.04,0.035),sheen*0.62,0.3+0.22*p.y+0.08*sin(ang*2.0+vC.z));
            }
            if(a<0.004)discard;
            c=mix(c,fogC,smoothstep(fogN,fogF,vD));
            gl_FragColor=vec4(c,a);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`});
      soak.mesh=new THREE.InstancedMesh(geo,mat,RINGS+40);
      soak.mesh.frustumCulled=false;soak.mesh.renderOrder=2;soak.mesh.name='wet ground';scene.add(soak.mesh);
      for(let i=0;i<RINGS;i++)soak.rings.push({x:0,z:0,t:1+hash(i),life:.5,s:.2});
    }
    if(soak.at!==where){soak.at=where;soak.pools=puddleSpots().slice(0,40);}
    const im=soak.mesh,c=soak.cell,cam=camera.position;
    camera.getWorldDirection(forward);
    const cx=cam.x+forward.x*6, cz=cam.z+forward.z*6, fall=w.rain*(reduced?.4:1);
    let n=0;
    e4.set(0,0,0);q4.setFromEuler(e4);
    for(let i=0;i<RINGS;i++){
      const o=soak.rings[i];
      o.t+=dt/o.life;
      if(o.t>=1){
        if(hash(i+t*3.1)>fall*.9){o.t=1;continue;}   // fewer drops land in lighter rain
        const a=hash(i*7.3+t)*6.283, r=Math.sqrt(hash(i*3.7+t*1.3))*10;
        o.x=cx+Math.cos(a)*r;o.z=cz+Math.sin(a)*r;o.t=0;o.life=.45+.3*hash(i+t);o.s=.14+.16*hash(i*1.9+t);
      }
      im.setMatrixAt(n,m4.compose(v4.set(o.x,.03,o.z),q4,s4.set(o.s,1,o.s)));
      c.setXYZ(n++,0,1,o.t);
    }
    const stand=Math.min(1,Math.max(0,(wet-.25)/.5));
    if(stand>0)for(const o of soak.pools){
      e4.set(0,o.ry,0);
      im.setMatrixAt(n,m4.compose(v4.set(o.x,.028,o.z),q4.setFromEuler(e4),s4.set(o.sx*(.55+.45*stand),1,o.sz*(.55+.45*stand))));
      c.setXYZ(n++,1,stand,o.ry*3);
    }
    im.count=n;im.instanceMatrix.needsUpdate=true;c.needsUpdate=true;
    im.material.uniforms.sheen.value.copy(scene.fog.color).lerp(c4.setRGB(.72,.8,.9),.35).multiplyScalar(1-.55*w.night+.9*w.flash);
    im.material.uniforms.fogN.value=scene.fog.near;im.material.uniforms.fogF.value=scene.fog.far;
    soak.n=n;
  }
  function noise(freq){
    const c=audio.ctx,source=c.createBufferSource(),filter=c.createBiquadFilter(),g=c.createGain();
    source.buffer=audio.noise;source.loop=true;filter.type='lowpass';filter.frequency.value=freq;
    g.gain.value=0;source.connect(filter);filter.connect(g);g.connect(audio.sfxBus);source.start();
    return g.gain;
  }
  function sound(w,inside,quiet){
    if(!audio.noise)return;
    if(!bed&&w.rain>.01&&!quiet){bed=noise(3800);rumble=noise(125);}
    if(!bed)return;
    const now=audio.ctx.currentTime;
    const next=quiet?0:w.rain*(inside ? .014 : .054);
    if(next!==volume){volume=next;bed.setTargetAtTime(next,now,.13);}
    if(quiet||w.storm<.01){
      if(rolling){rumble.cancelScheduledValues(now);rumble.setTargetAtTime(0,now,.08);rolling=false;}
    }
    else if(lastAge<.95&&w.age>=.95&&w.age<1.8){
      rolling=true;
      const level=w.storm*(inside ? .38 : 1);
      rumble.cancelScheduledValues(now);
      rumble.setValueAtTime(0,now);
      rumble.linearRampToValueAtTime(level,now+.11);
      rumble.exponentialRampToValueAtTime(.001,now+3.2);
    }
    lastAge=w.age;
  }
  // The sun sinks as evening comes (long shadows, the glow low on the horizon) and the moon stands higher than the
  // afternoon sun did. sunDir is the one vector the sky, the shadows and the rim light all read.
  const sun0=env.sunDir?env.sunDir.clone():null;
  function heaven(night,dusk){
    if(!sun0)return;
    const k=(1-.62*dusk)*(1+.45*night*(1-dusk));
    if(k===1){env.sunDir.copy(sun0);return;}
    env.sunDir.set(sun0.x,sun0.y*k,sun0.z).normalize();
  }
  function update(active,inside,shared,paused,mode){
    const now=performance.now()/1000, dt=previous?Math.min(.1,now-previous):0;
    if(active&&!paused&&previous)elapsed+=Math.min(.5,now-previous);
    previous=now;
    const t=shared?Date.now()/1000:elapsed;
    const w=forecast(t,active?mode:'Daylight',reduced);
    const {night,dusk,rain,flash}=w;
    // the ground wets in a few seconds and dries slowly; under a daylight sky (the ring, always) it is dry at once
    if(!active || mode==='Daylight')wet=0;
    else if(!paused)wet+=((rain>.05?1:0)-wet)*Math.min(1,dt*(rain>.05?.45:.06));
    Object.assign(state,w,{active,inside,mode,elapsed,wet});
    u.skyCycle.value.set(night,dusk,rain,flash);
    const air=U.air||fog0;
    scene.fog.color.copy(air.color).lerp(gold,dusk*.7).lerp(dark,night).lerp(mist,rain);
    scene.fog.far=air.far*(1-.52*rain);scene.fog.near=air.near*(1-.62*rain);
    sun.color.copy(day).lerp(evening,dusk).lerp(moon,night).lerp(cloud,rain);
    sun.intensity=(3.5-2.4*night-1.25*dusk)*(1-.64*rain)+flash*1.6;
    hemi.intensity=.85-.15*night+.22*rain+flash*.52;
    fill.intensity=.35-.24*night-.16*rain;
    heaven(night,dusk);
    shower(w,t,inside);sound(w,inside,paused||!active);
    lamps(night,now,inside);wetGround(wet);puddles(w,now,inside,paused?0:dt);
    state.drops=drops?.visible?drops.geometry.drawRange.count/2:0;
    state.lamps=lamp.lit;state.puddles=soak.n;state.sunY=env.sunDir?env.sunDir.y:0;
  }
  return {update,state};
}
