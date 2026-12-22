import {seasonAt} from './season-cycle.js';
// One Sohrai sky cycle lasts six minutes. This clock never advances festival days.
export const skies = ['Auto','Daylight','Rain','Thunderstorm','Night','Live · nearby','Live · Dumka'];
const areas = new Map([['Live · nearby','nearby'],['Live · Dumka','dumka']]);
const codes = new Set([0,1,2,3,45,48,51,53,55,56,57,61,63,65,66,67,71,73,75,77,80,81,82,85,86,95,96,99]);
function valid(d, now) {
  const between = (v,a,b) => Number.isFinite(v) && v >= a && v <= b;
  return d && codes.has(d.code) && [0,1].includes(d.day) && between(d.time,now-3600,now+600)
    && between(d.temp,-100,70) && between(d.cover,0,100) && between(d.offset,-43200,50400)
    && between(d.speed,0,500) && between(d.direction,0,360);
}

// Weather codes follow Open-Meteo's WMO table. The third sky uniform is
// cloud shading, not precipitation. Dry overcast skies never water the farm.
export function conditions(d) {
  const k=d.code, snow=(k>=71&&k<=77)||k===85||k===86, fog=k===45||k===48;
  const storm=Number(k>=95), drizzle=k>=51&&k<=57;
  const rain = k < 51 || snow ? 0 : drizzle ? .32 :
    [61,66,80].includes(k) ? .58 : [63,81].includes(k) ? .8 : 1;
  const cloud = Math.max(rain, snow ? .78 : fog ? .58 : k === 3 ? .52 : d.cover * .005);
  const label=storm?'Thunderstorm':snow?'Snow':drizzle?'Drizzle':rain?'Rain':fog?'Fog':k>=2?'Cloudy':'Clear';
  const wind=Math.min(5,d.speed/3.6*.55), angle=d.direction*Math.PI/180;
  return {label,temp:d.temp,night:1-d.day,dusk:0,storm,rain,cloud,snow:Number(snow),fog:Number(fog),
    windX:-wind*Math.sin(angle),windZ:wind*Math.cos(angle)};
}

// One request at a time, in the village only. Retain a recent reading in
// memory during a short outage. No location or report goes into the save.
export function liveWeather(notify, get = fetch, clock = () => Date.now()/1000) {
  let area, sample, sky, pending, next=0, status='';
  const show = s => {
    if (s === status) return;
    status=s;
    notify?.(area, status, sky?.label, sample?.temp);
  };
  async function refresh() {
    const req = pending = new AbortController();
    const timer = setTimeout(() => req.abort(), 8000);
    if (!status) show('Checking weather…');
    try {
      const response=await get('/api/weather?area='+area,{signal:req.signal,credentials:'omit',cache:'no-store'});
      if (!response.ok) throw new Error();
      const d=await response.json();
      if (!valid(d,clock())) throw new Error();
      if (pending!==req || req.signal.aborted) return;
      sample=d; sky=conditions(d);
      next=clock()+900;
      status=''; show('Live');
    } catch {
      if (pending!==req) return;
      next=clock()+120;
      show(sample?'Last report':'Unavailable · Auto');
    } finally {
      clearTimeout(timer);
      if (pending===req) pending=null;
    }
  }
  function update(mode, visible=true) {
    const wanted=areas.get(mode);
    if (area!==wanted) {
      pending?.abort(); pending=null; sample=null; sky=null; area=wanted; next=0; status='';
      if (!area) notify?.();
    }
    if (!area) return null;
    const now=clock();
    if (sample && !valid(sample,now)) { sample=null; sky=null; next=0; show('Unavailable · Auto'); }
    if (visible && !pending && (now>=next || next-now>900)) refresh();
    if (sky) sky.hour=Math.floor((now+sample.offset)/3600)%24;
    return sky;
  }
  return { update, get status(){return status;} };
}
const ease=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x);};
export function forecast(seconds,mode='Auto',reduced=false,season=seasonAt().id){
  const t=seconds%360;
  const band=(a,b,c,d)=>ease((t-a)/(b-a))*(1-ease((t-c)/(d-c)));
  const auto=mode==='Auto';
  const night=auto?band(121,185,260,324):Number(mode==='Night');
  const dusk=auto?band(105,145,150,180)+band(263,294,299,338):0;
  // Only the simulated sky has a seasonal forecast. The market and
  // village events read the same heat and rain as the player sees.
  let storm=Number(mode==='Thunderstorm'),rain=Number(mode==='Rain'||storm>0);
  let fog=0,windX=1.6,windZ=0,temp=null;
  if(auto)switch(season){
    case 'winter':
      fog=.84*(band(282,320,360,361)+1-ease(t/55));
      temp=20-10*night;windX=.65;break;
    case 'summer':
      temp=36-11*night;windX=3.4;windZ=1.2;
      rain=.55*band(89,97,103,116);break;
    case 'monsoon':
      temp=28-5*night;windX=-2.8;windZ=1.8;
      rain=band(20,54,116,147)+.68*band(225,242,278,306);
      storm=band(73,84,103,112);break;
    case 'harvest':
      temp=26-8*night;windZ=-1.1;
      rain=.32*band(48,56,65,78);break;
  }
  const age=(seconds+10)%13;
  const flash=reduced?0:storm*ease(age/.09)*(1-ease((age-.09)/.66));
  return {night,dusk,storm,rain,flash,age,cloud:Math.max(rain,.42*fog),fog,windX,windZ,temp,
    snow:0,hour:null,label:null};
}

// env (optional, from index.html): { sunDir, wet: () => [ground materials], houses, flames, ringR }.
// Places away from home say what they need through scene.userData: air = { color, near, far } (the place's own haze),
// lampsAt = [{ x, z, rot, d, y }] (the doors a lamp burns beside at night). See routes.js.
export function weatherSystem(THREE,scene,camera,sky,sun,hemi,fill,audio,cheap,reduced,env={}){
  const colour=hex=>new THREE.Color(hex);
  const daylight = {sun:sun.intensity, hemi:hemi.intensity, fill:fill.intensity};
  const day=sun.color.clone(), morning=colour(0xffcd8b), dawnMist=colour(0xffc6b3), evening=colour(0xff8951),moon=colour(0x94baff),cloud=colour(0xb9cce3);
  const U=scene.userData, fog0=U.fog0||{color:scene.fog.color.clone(),near:scene.fog.near,far:scene.fog.far};
  U.fog0=fog0;   // the home village's own haze, kept for the other places (routes.js) while the weather moves the fog about
  const mist=colour(0x899eae),dark=colour(0x304870),gold=colour(0xff9761);
  const u=sky.material.uniforms;
  let drops,bed,rumble,volume=0,rolling=false,lastAge=0,elapsed=0,previous=0,wet=0;
  const state={}, live=liveWeather(env.report);
  let driftX=0, driftZ=0;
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
    const fall=Math.max(w.rain,w.snow);
    if(inside||fall<.01)return;
    if(!drops)build();
    drops.visible=true;
    const n=Math.ceil(count*fall*(reduced ? .2 : .72+.28*w.storm));
    const a=drops.geometry.attributes.position,cam=camera.position;
    camera.getWorldDirection(forward);
    const wrap=(x,centre)=>x-22*Math.floor((x-centre+11)/22);
    for(let i=0;i<n;i++){
      const [sx,sz,sy,v]=seed[i],speed=w.snow?v*.12:reduced?5:v;
      const h=sy-t*speed;
      const x=wrap(sx+driftX,cam.x+forward.x*7),z=wrap(sz+driftZ,cam.z+forward.z*7),y=h-14*Math.floor(h/14)+Math.max(0,cam.y-7);
      a.setXYZ(i*2,x,y,z);
      a.setXYZ(i*2+1,x+w.windX*.021,y-speed*.021,z+w.windZ*.021);
    }
    a.needsUpdate=true;drops.geometry.setDrawRange(0,n*2);
    drops.material.color.setHex(w.snow?0xffffff:0xc6e7ff);
    drops.material.opacity=(reduced ? .19 : w.snow ? .86 : .42)*Math.min(1,fall*4);
  }
  // --- lamp light at night: no real lights (every lit material would pay for them on a phone). One instanced draw of
  // soft additive discs: a pool of warm light on the ground under each diya of the ring (no lamps at the doors: Dulor,
  // 19 Dec). Built when night first falls; nothing is drawn by day.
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
    // kind 0: flat on the ground. Only the ring's diyas: no lamp at the doors (Dulor, 19 Dec: 'not necessary'), so the
    // River and Hill villages are dark at night.
    if(!away){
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
      if(!items.length){ lamp.at=where; lamp.n0=n0; lamp.items=[]; }
      else {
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
    }
    if(!lamp.items.length){ if(lamp.mesh) lamp.mesh.visible=false; return; }   // away from home there are no diyas: nothing to light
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
        uniforms:{sheen:{value:new THREE.Color()},fogC:{value:scene.fog.color},fogN:{value:45},fogF:{value:185}},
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
        if(!reduced && dt>0 && i%6===0 && r<7)env.rainDrop?.(o.x,o.z);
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
  function heaven(night,dusk,dawn){
    if(!sun0)return;
    const k=(1-.62*dusk)*(1+.45*night*(1-dusk));
    // Swing through the night, then return to the daytime azimuth.
    const turn=dawn*Math.PI, x=Math.cos(turn), z=Math.sin(turn);
    env.sunDir.set(sun0.x*x-sun0.z*z,sun0.y*k,sun0.z*x+sun0.x*z).normalize();
  }
  function update(active,inside,shared,paused,mode){
    const now=performance.now()/1000, dt=previous?Math.min(.1,now-previous):0;
    if(active&&!paused&&previous)elapsed+=Math.min(.5,now-previous);
    previous=now;
    const t=shared?Date.now()/1000:elapsed;
    const local=active && areas.has(mode);
    const reading=live.update(local?mode:null, !document.hidden);
    // Never start a simulated shower while waiting for the first report.
    const fallback=live.status==='Unavailable · Auto'?'Auto':'Daylight';
    const w=forecast(t,!active?'Daylight':local?fallback:mode,reduced);
    if(reading){
      Object.assign(w,reading);
      // Ease changes in the report. Never let a previous storm or a simulated
      // shower create rain, farm water or lightning on a dry observation.
      if(state.mode===mode && state.label){
        for(const k of ['cloud','night','windX','windZ','fog']){
          const delta=w[k]-state[k];
          if(Math.abs(delta)>.002)w[k]=state[k]+delta*Math.min(1,dt*1.5);
        }
      }
      if(w.storm)w.flash=forecast(t,'Thunderstorm',reduced).flash;
    }
    const {night,dusk,rain,flash,cloud:shade,fog}=w;
    const phase=t%360, dawn=dusk && phase>260 ? ease((phase-263)/28)*ease((338-phase)/37) : 0;
    if (u.dawn) u.dawn.value=dawn;
    if(!paused){driftX=(driftX+dt*w.windX)%22;driftZ=(driftZ+dt*w.windZ)%22;}
    // the ground wets in a few seconds and dries slowly; under a daylight sky (the ring, always) it is dry at once
    if(!active || mode==='Daylight')wet=0;
    else if(!paused)wet+=((rain>.05?1:0)-wet)*Math.min(1,dt*(rain>.05?.45:.06));
    Object.assign(state,w,{active,inside,mode,elapsed,wet,checking:local && live.status==='Checking weather…'});
    u.skyCycle.value.set(night,dusk,shade,flash);
    const air=U.air||fog0;
    scene.fog.color.copy(air.color).lerp(dawn?dawnMist:gold,dusk*.78).lerp(dark,night).lerp(mist,Math.max(shade,fog)*(1-.74*night));
    scene.fog.far=air.far*(1-Math.max(.52*shade,.78*fog));scene.fog.near=air.near*(1-Math.max(.62*shade,.9*fog));
    sun.color.copy(day).lerp(dawn?morning:evening,dusk).lerp(moon,night).lerp(cloud,shade*(1-.7*night));
    sun.intensity=(daylight.sun-(daylight.sun-1.1)*night-1.25*dusk)*(1-.64*shade)+flash*1.6;
    hemi.intensity=daylight.hemi-(daylight.hemi-.78)*night-.28*dusk+.22*shade*(1-night)+flash*.52;
    fill.intensity=daylight.fill-(daylight.fill-.14)*night-.18*shade*(1-night)-.14*dusk;
    heaven(night,dusk,dawn);
    shower(w,t,inside);sound(w,inside,paused||!active);
    lamps(night,now,inside);wetGround(wet);puddles(w,now,inside,paused?0:dt);
    state.drops=drops?.visible?drops.geometry.drawRange.count/2:0;
    state.lamps=lamp.lit;state.puddles=soak.n;state.sunY=env.sunDir?env.sunDir.y:0;
  }
  return {update,state};
}
