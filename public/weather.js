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

export function weatherSystem(THREE,scene,camera,sky,sun,hemi,fill,audio,cheap,reduced){
  const colour=hex=>new THREE.Color(hex);
  const day=sun.color.clone(), evening=colour(0xff8951),moon=colour(0x94baff),cloud=colour(0xb9cce3);
  const clear=scene.fog.color.clone(),mist=colour(0x899eae),dark=colour(0x304870),gold=colour(0xff9761);
  const u=sky.material.uniforms;
  let drops,bed,rumble,volume=0,rolling=false,lastAge=0,elapsed=0,previous=0;
  const state={};
  // Reuse one line buffer. Particle positions stay in world space as the camera moves.
  const count=cheap?420:1100,seed=[],forward=new THREE.Vector3();
  function build(){
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*6),3).setUsage(THREE.DynamicDrawUsage));
    for(let i=0;i<count;i++)seed.push([Math.random()*22,Math.random()*22,Math.random()*14,9+Math.random()*6]);
    drops=new THREE.LineSegments(geo,new THREE.LineBasicMaterial({color:0xc6e7ff,transparent:true,depthWrite:false}));
    drops.frustumCulled=false;scene.add(drops);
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
  function update(active,inside,shared,paused,mode){
    const now=performance.now()/1000;
    if(active&&!paused&&previous)elapsed+=Math.min(.5,now-previous);
    previous=now;
    const t=shared?Date.now()/1000:elapsed;
    const w=forecast(t,active?mode:'Daylight',reduced);
    const {night,dusk,rain,flash}=w;
    Object.assign(state,w,{active,inside,mode,elapsed});
    u.skyCycle.value.set(night,dusk,rain,flash);
    scene.fog.color.copy(clear).lerp(gold,dusk*.7).lerp(dark,night).lerp(mist,rain);
    scene.fog.far=165-86*rain;scene.fog.near=45-28*rain;
    sun.color.copy(day).lerp(evening,dusk).lerp(moon,night).lerp(cloud,rain);
    sun.intensity=(3.5-2.53*night-1.25*dusk)*(1-.64*rain)+flash*1.6;
    hemi.intensity=.85-.19*night+.22*rain+flash*.52;
    fill.intensity=.35-.24*night-.16*rain;
    shower(w,t,inside);sound(w,inside,paused||!active);
    state.drops=drops?.visible?drops.geometry.drawRange.count/2:0;
  }
  return {update,state};
}
