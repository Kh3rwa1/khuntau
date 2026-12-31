// The sound of each place, and of the two rides. Fetched a few seconds after the first tap (index.html) or on the
// first ride (rides.js): nothing here is needed to start playing. Everything is synthesized in the game's own style
// (index.html `sfx`): on 19 Dec the recording sites could not be reached from the build machine (Openverse and
// Wikimedia Commons answered 'too many requests', Freesound refused), so there are no new files to download.
//   initSoundscape(C): beds that never stop while you are there (the river running, wind on the hill, crickets at
//     night) and things heard now and then (a crow, a far axe, a boat creaking on its rope, an owl, drips from the
//     thatch in rain); steps sound of what you walk on (grass, wet ground); birds fall silent at night and in rain.
//   rideSound(C): the motorcycle's engine (one note that follows the speed through three gears, never a row of
//     beeps) and the bicycle (tyres, the freewheel ticking when you coast, the chain when you pedal, a brake squeal).
const log=name=>{if(window.__sfxLog)window.__sfxLog.push(name);};
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
const rnd=(a,b)=>a+(b-a)*Math.random();

// a looped noise through a filter into a gain that starts silent: the body of every bed
function bed(audio,type,freq,q=1,out=audio.sfxBus){
  const c=audio.ctx,src=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();
  src.buffer=audio.noise;src.loop=true;f.type=type;f.frequency.value=freq;f.Q.value=q;g.gain.value=0;
  src.connect(f);f.connect(g);g.connect(out);src.start(0,Math.random());
  return {src,f,g,set(v,tc=.4){g.gain.setTargetAtTime(v,c.currentTime,tc);},stop(){try{src.stop();}catch(e){}g.disconnect();}};
}

// Project onto camera right. A turn reverses stereo even when the player
// stands still. Use a short pool so simultaneous speakers keep their bearing.
export function bearing(listener,source,q){
  const dx=source.x-listener.x,dz=source.z-listener.z;
  const distance=Math.hypot(dx,dz);
  return {pan:.9*(dx*(1-2*(q.y*q.y+q.z*q.z))+dz*2*(q.x*q.z-q.w*q.y))/Math.max(1,distance),
    gain:1/(1+.009*distance*distance)};
}
export function surface(area,p,route,wet,floor){
  if(area===2)return p.z>2.8?'wood':floor==='painted'||floor==='clay'?'stone':'earth';
  if(route==='bridge')return 'wood';
  if(area===4 && p.y>.01)return 'stone';
  if(wet)return 'wet';
  return route==='grass'?'grass':'earth';
}

export function initSoundscape(C){
  const {audio,sfx,game,tone,noise}=C, U=C.scene.userData;
  const SB=()=>audio.microBus||audio.sfxBus, live=()=>audio.ctx && !audio.muted && audio.noise;
  const state={area:0,water:0,gust:0,crickets:0,night:0,rain:0,surface:'',beds:[]};
  let water,gust,crick,last=0;
  const channels=[],ctx=audio.ctx;
  const air=ctx.createBiquadFilter(), outdoors=ctx.createGain();
  air.type='lowpass';air.frequency.value=18000;
  air.connect(outdoors);outdoors.connect(SB());
  const echo=ctx.createDelay(.1),room=ctx.createGain();
  echo.delayTime.value=.042;room.gain.value=0;
  SB().connect(echo);echo.connect(room);room.connect(audio.sfxBus);
  function spatial(source,secs=1.6){
    if(!source||!C.camera||!ctx.createStereoPanner)return SB();
    let c=channels.find(o=>o.until<=ctx.currentTime);
    if(!c){
      if(channels.length===6)return air;
      const node=ctx.createStereoPanner(),gain=ctx.createGain();
      node.connect(gain);gain.connect(air);channels.push(c={node,gain});
    }
    c.source=source;c.until=ctx.currentTime+Math.max(1.6,secs+.1);
    locate(c,true);
    return c.node;
  }
  function locate(c,start){
    const {pan,gain}=bearing(game.p.pos,c.source,C.camera.quaternion);
    state.pan=pan;
    for(const [param,v] of [[c.node.pan,pan],[c.gain.gain,gain]]){
      if(start)param.cancelScheduledValues(ctx.currentTime).setValueAtTime(v,ctx.currentTime);
      else param.setTargetAtTime(v,ctx.currentTime,.08);
    }
  }
  audio.spatial=spatial;
  const visits=new Map();
  function approach(name,pos,r,now){
    if(!pos)return;
    const d=Math.hypot(pos.x-game.p.pos.x,pos.z-game.p.pos.z);
    let memory=visits.get(name);
    if(!memory)visits.set(name,memory={near:false,next:0});
    if(d>r+2)memory.near=false;
    if(d>r||memory.near||now<memory.next)return;
    memory.near=true;memory.next=now+11000;
    state.animal=name;
    sfx[name]?.(.42+.45*(1-d/r),pos);
  }
  // --- new small sounds, in the same shape as the game's own (short, quiet, through the small-sounds bus)
  const voiced=(t,type,f0,f1,dur,vol,ff,q=2)=>{
    const c=audio.ctx,o=c.createOscillator(),bp=c.createBiquadFilter(),g=c.createGain();
    o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+dur);
    bp.type='bandpass';bp.frequency.value=ff;bp.Q.value=q;
    g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(vol,t+.03);g.gain.exponentialRampToValueAtTime(.0001,t+dur);
    o.connect(bp);bp.connect(g);g.connect(SB());o.start(t);o.stop(t+dur+.05);
  };
  const made={
    caw(v=1){const t=audio.ctx.currentTime,n=2+(Math.random()*2|0);   // a crow, far off: two or three harsh falling calls
      for(let i=0;i<n;i++){voiced(t+i*.34,'sawtooth',620,470,.2,.035*v,1500,1.4);noise(t+i*.34,.16,.012*v,'bandpass',1900,1.2,SB());}},
    birdcall(v=1){const t=audio.ctx.currentTime,f=rnd(1150,1400),n=2+(Math.random()*3|0);   // a clear whistle that climbs, again and again: a bird in the sal
      for(let i=0;i<n;i++)tone(t+i*.42,'sine',f*(1+i*.06),f*(1.38+i*.06),.26,.03*v,SB());},
    owl(v=1){const t=audio.ctx.currentTime;   // two soft hoots and a longer third
      [[0,.16],[.34,.16],[.72,.42]].forEach(([d,len])=>tone(t+d,'sine',355,330,len,.045*v,SB()));},
    drip(v=1){const t=audio.ctx.currentTime;tone(t,'sine',rnd(1500,2300),rnd(700,900),.05,.035*v,SB());},   // water off the eave
    squelch(v=1){const t=audio.ctx.currentTime;noise(t,.07,.06*v,'lowpass',650,1,SB());noise(t+.015,.035,.035*v,'highpass',2800,.8,SB());},   // a step on wet ground
    swish(v=1){const t=audio.ctx.currentTime;noise(t,.06,.035*v,'bandpass',rnd(2800,3600),.9,SB());},   // a step through grass
    moor(v=1){const t=audio.ctx.currentTime;   // a boat easing on its rope: wood creaks, water knocks the hull
      voiced(t,'sawtooth',78,112,.5,.04*v,560,4);tone(t+.5,'sine',150,95,.09,.05*v,SB());},
  };
  for(const k in made){const f=made[k];sfx[k]=(...a)=>{if(!live())return;log(k);f(...a);};}
  // --- the game's own sounds, bent by where and when you are
  const W=()=>C.weather||{}, wrap=(k,fn)=>{const f=sfx[k];if(f)sfx[k]=(...a)=>fn(f,...a);};
  const hush=()=>{const w=W();return w.active?(1-(w.night||0))*(1-(w.rain||0)):1;};   // 1 by day, 0 at night or in rain
  wrap('chirp',(f,v=1)=>{const k=hush();if(k>.08)f(v*k);});
  wrap('rooster',(f,v=1)=>{if(hush()>.5)f(v);});
  wrap('cluck',(f,v=1,pos)=>{f(v*(.4+.6*hush()),pos);});
  wrap('cicada',(f,v=1)=>{const w=W();f(v*(w.active?(1+.5*(w.night||0))*(1-.7*(w.rain||0)):1));});
  function ground(){
    if(game.mode!=='story')return 'earth';
    const s=C.story(),a=s?.area()||1,p=game.p.pos,w=W();
    const route=s?.routine.W.routes?.surface?.(p);
    return surface(a,p,route,w.active && w.wet>.4,C.floor?.());
  }
  wrap('step',(f,v=1,soft=false)=>{
    const s=state.surface=ground();
    f(v*(s==='earth'?1:.68),soft);
    if(!live())return;
    const t=ctx.currentTime;
    if(s==='wet'){log('stepWet');made.squelch(v);}
    else if(s==='grass'){log('stepGrass');made.swish(v);}
    else if(s==='wood'){
      log('stepWood');tone(t,'sine',218,128,.115,.13*v,SB());
      tone(t+.011,'triangle',471,332,.062,.041*v,SB());
      noise(t,.043,.05*v,'bandpass',890,1.6,SB());
    }else if(s==='stone'){
      log('stepStone');noise(t,.038,.099*v,'highpass',2170,.85,SB());
      tone(t,'sine',1240,830,.047,.055*v,SB());
      noise(t+.036,.025,.045*v,'bandpass',3520,1.7,SB());
    }
  });
  // --- beds and the things heard now and then. A slow tick is enough: these are surroundings, not events.
  const hear=(k,v)=>{if(sfx[k])sfx[k](v);};
  const once=(rate,dt,key,gap)=>Math.random()<rate*dt && (!key || sfx.gate(key,gap));
  function tick(){
    const now=performance.now(), dt=Math.min(.6,(now-last)/1000);last=now;
    if(!audio.ctx || !audio.noise)return;
    const story=C.story(), on=live() && game.mode==='story' && !!story, a=on?story.area():0, w=W();
    const night=on && w.active?w.night||0:0, rain=on && w.active?w.rain||0:0, out=on && a!==2;
    Object.assign(state,{area:a,night,rain});
    const inside=a===2;
    if(state.inside!==inside){
      state.inside=inside;
      air.frequency.setTargetAtTime(inside?970:18000,ctx.currentTime,.17);
      outdoors.gain.setTargetAtTime(inside ? .2:1,ctx.currentTime,.18);
      room.gain.setTargetAtTime(inside ? .125:0,ctx.currentTime,.12);
    }
    for(const c of channels)if(c.until>ctx.currentTime)locate(c,false);
    if(a===1){
      const world=story.routine.W;
      approach('quack',world.water?.position,5.8,now);
      if(world.stock?.state?.().hens)approach('cluck',world.stock.site,4.5,now);
      approach('cowbell',world.gStand,4.4,now);
    }else for(const v of visits.values())v.near=false;
    // the river: a steady run of water, louder at the bank
    const d=a===3 && U.waterDist?U.waterDist(game.p.pos.x,game.p.pos.z):99, wv=a===3?.05*clamp(1-d/15,.16,1):0;
    if(wv>0 && !water){water=bed(audio,'bandpass',850,.5);water.hi=bed(audio,'highpass',3200,.6);state.beds.push('river');}
    if(water){water.set(wv);water.hi.set(wv*.22);water.f.frequency.setTargetAtTime(780+140*Math.sin(now/2300),audio.ctx.currentTime,.5);}
    state.water=wv;
    // the hill: wind that comes in gusts through the sal
    const gv=a===4?.03+.028*(.5+.5*Math.sin(now/3100)*Math.sin(now/1370)):0;
    if(gv>0 && !gust){gust=bed(audio,'lowpass',520,.7);state.beds.push('wind');}
    if(gust){gust.set(gv,.8);gust.f.frequency.setTargetAtTime(420+260*(.5+.5*Math.sin(now/2100)),audio.ctx.currentTime,.8);}
    state.gust=gv;
    // night: crickets, a thin steady ringing that swells and thins (not in heavy rain, not indoors)
    const cv=out?.011*night*(1-.8*rain):0;
    if(cv>0 && !crick){
      const c=audio.ctx,o=c.createOscillator(),am=c.createGain(),l=c.createOscillator(),ld=c.createGain(),g=c.createGain();
      o.type='sine';o.frequency.value=4350;l.type='square';l.frequency.value=31;ld.gain.value=.5;am.gain.value=.5;
      l.connect(ld);ld.connect(am.gain);o.connect(am);am.connect(g);g.gain.value=0;g.connect(audio.sfxBus);o.start();l.start();
      crick={g,set(v){g.gain.setTargetAtTime(v,c.currentTime,.6);}};state.beds.push('crickets');
    }
    if(crick)crick.set(cv*(.75+.25*Math.sin(now/900)));
    state.crickets=cv;
    if(!out)return;
    const p=game.p.pos, day=1-night;
    if(rain>.3){   // rain: water off the eaves, frogs everywhere
      if(once(1.6*rain,dt))hear('drip',rnd(.4,1));
      if(once(.14,dt,'frogRain',3))hear('frog',rnd(.3,.6));
      return;
    }
    if(night>.5){
      if(once(.025,dt,'owl',22))hear('owl',rnd(.5,1));
      if(once(.03,dt,'farDog',20))hear('farDog',rnd(.4,.7));
      if(a===3 && once(.2,dt,'frog',4))hear('frog',rnd(.3,.7));
      return;
    }
    // far village life, wherever there are houses: an axe, voices, the pump's handle, somebody laughing
    if(once(.03,dt,'farChop',13)){log('farChop');for(let i=0;i<3;i++)setTimeout(()=>live() && sfx.chop?.(.2),i*620);}
    if(once(.03,dt,'farTalk',11))sfx.chatter(.22,a===1?story.routine.W.drumStand:story.routine.W.routes?.counter);
    if(once(.012,dt,'farLaugh',28))hear('laugh',.25);
    if(a===3){
      const near=clamp(1-d/9,0,1);
      if(once(.5*near,dt))hear('lap',near);
      if(once(.07,dt,'moor',8) && near>.2)hear('moor',near);
      if(once(.035,dt,'riverFish',7)){log('riverFish');tone(audio.ctx.currentTime,'sine',900,300,.08,.05*(.3+.7*near),SB());}
      if(once(.04,dt,'farQuack',11))hear('quack',.3);
      if(once(.1,dt))hear('rustle',.6);
    }else if(a===4){
      if(once(.3,dt))hear('rustle',1.2);
      if(once(.05,dt,'caw',9))hear('caw',rnd(.5,1));
      if(once(.045,dt,'birdcall',11))hear('birdcall',rnd(.5,1));
      if(once(.03,dt,'farBleat',15))hear('bleat',.3);
      if(once(.05,dt,'cowbell',8))hear('cowbell',.6);
    }else if(a===1 && C.market?.farm){
      const [fx,fz]=C.market.farm, near=clamp(1-Math.hypot(p.x-fx,p.z-fz)/11,0,1);   // on the farm: sparrows in the crop, a crow watching
      state.farm=near;
      if(near>0){
        if(once(.35*near,dt))hear('chirp',rnd(.5,1)*day);
        if(once(.2*near,dt))hear('rustle',near);
        if(once(.05*near,dt,'caw',10))hear('caw',rnd(.4,.8));
      }
    }
  }
  const timer=setInterval(tick,250);
  return {state,tick,sfx,stop(){clearInterval(timer);delete audio.spatial;SB().disconnect(echo);room.disconnect();outdoors.disconnect();for(const b of [water,water?.hi,gust])b?.stop();}};
}

// The rides. rides.js calls mount(v) when you get on, drive(v, throttle, braking, dt) every frame you ride and
// park() when you get off. Nothing plays while the game is paused: a watchdog hushes the engine when drive() stops coming.
export function rideSound(C){
  const audio=C.audio, live=()=>audio.ctx && !audio.muted && audio.noise;
  const state={kind:'',hz:0,gain:0,ticks:0,gear:0};
  let eng=null,roll=null,seen=0,coast=0,crank=0,dog=0;
  function engine(){
    const c=audio.ctx,t=c.currentTime,o1=c.createOscillator(),o2=c.createOscillator(),lp=c.createBiquadFilter(),g=c.createGain(),sub=c.createGain();
    o1.type='sawtooth';o2.type='square';o1.frequency.value=6;o2.frequency.value=3;sub.gain.value=.5;
    lp.type='lowpass';lp.frequency.value=600;lp.Q.value=2.2;g.gain.value=0;
    o1.connect(lp);o2.connect(sub);sub.connect(lp);lp.connect(g);g.connect(audio.sfxBus);o1.start(t);o2.start(t);
    const hiss=bed(audio,'bandpass',1500,.8);
    return {o1,o2,lp,g,hiss,kill(){const e=c.currentTime;g.gain.setTargetAtTime(0,e,.07);o1.frequency.setTargetAtTime(5,e,.12);o2.frequency.setTargetAtTime(2.5,e,.12);hiss.set(0,.05);
      setTimeout(()=>{try{o1.stop();o2.stop();}catch(e2){}g.disconnect();hiss.stop();},700);}};
  }
  function mount(v){
    park();
    if(!live())return;
    state.kind=v.motor?'motor':'cycle';seen=performance.now();coast=crank=0;state.ticks=0;
    if(v.motor){
      eng=engine();log('engineStart');
      const t=audio.ctx.currentTime;   // the kick: two coughs, then it catches
      for(const d of [0,.16])C.noise?.(t+d,.09,.1,'bandpass',420,1.2,audio.sfxBus);
    }else{roll=bed(audio,'bandpass',2100,.7);log('bikeRoll');}
    clearInterval(dog);
    dog=setInterval(()=>{if(performance.now()-seen>450){eng?.g.gain.setTargetAtTime(0,audio.ctx.currentTime,.1);eng?.hiss.set(0,.1);roll?.set(0,.1);state.gain=0;}},300);
  }
  function drive(v,throttle,braking,dt){
    if(!live()){if(eng||roll)park();return;}
    if(!eng && !roll)mount(v);
    seen=performance.now();
    const t=audio.ctx.currentTime, s=Math.abs(v.speed), push=Math.abs(throttle);
    if(eng){
      // three gears: the note climbs, drops as the next gear takes up, and climbs again
      const span=v.top/2.8, gear=Math.min(2,Math.floor(s/span)), within=clamp((s-gear*span)/span,0,1);
      const hz=15+gear*5+within*30+push*4+(s<.4?Math.sin(t*5.3)*.8:0), gain=.075+.05*push+.012*gear;
      eng.o1.frequency.setTargetAtTime(hz,t,.07);eng.o2.frequency.setTargetAtTime(hz/2,t,.07);
      eng.lp.frequency.setTargetAtTime(520+hz*15+push*500,t,.1);eng.g.gain.setTargetAtTime(gain,t,.08);
      eng.hiss.set(.004+.016*clamp(hz/60,0,1)+.01*push,.1);
      if(braking && s>6 && C.sfx.gate('rideSkid',.7))C.sfx.skid?.(.5);
      Object.assign(state,{hz,gain,gear});
    }else if(roll){
      roll.set(Math.min(.03,s*.0042),.12);
      if(push<.05 && s>.8){   // coasting: the freewheel ticks, faster the faster you roll
        coast+=s*dt;
        for(let n=0;coast>.12 && n<5;n++){coast-=.12;state.ticks++;C.tone(t+n*.012,'square',3150,2900,.011,.018,audio.microBus||audio.sfxBus);}
        if(coast>.12)coast=0;
      }else if(push>.05){     // pedalling: the chain runs over the sprocket twice a turn of the cranks
        crank+=s*dt;
        if(crank>1.05){crank=0;C.noise?.(t,.13,.022,'bandpass',1250,1.6,audio.microBus||audio.sfxBus);}
      }
      if(braking && s>2.2 && C.sfx.gate('bikeBrake',.6)){log('brakeSqueal');C.tone(t,'sine',2350,1950,.28,.022,audio.microBus||audio.sfxBus);C.noise?.(t,.2,.02,'bandpass',900,1,audio.microBus||audio.sfxBus);}
      Object.assign(state,{hz:0,gain:Math.min(.03,s*.0042),gear:0});
    }
  }
  function park(){
    clearInterval(dog);
    if(eng){eng.kill();eng=null;log('engineStop');}
    if(roll){const r=roll;r.set(0,.08);setTimeout(()=>r.stop(),500);roll=null;}
    state.kind='';state.gain=0;state.hz=0;
  }
  return {mount,drive,park,state};
}
