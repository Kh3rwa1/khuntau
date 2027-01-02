// Secondary motion for the village. The mixer owns the skeleton, the game owns
// position and heading. Restore the exact sampled joints before the next tick,
// even for a half-rate villager or a bone with no keys in the current clip.
const sat = x => Math.min(1, Math.max(0,x));
function ease(t) { t=sat(t); return t*t*(3-2*t); }
const pulse = (t, peak, end) => ease(t/peak)*ease((end-t)/(end-peak));
const damp = (a,b,rate,dt) => a+(b-a)*(-Math.expm1(-rate*dt));
const angle = a => Math.atan2(Math.sin(a),Math.cos(a));

export function villageMotion(C,S,W) {
  const {THREE:T,game} = C, v = () => new T.Vector3();
  const jointCache = new WeakMap(), touched = [];
  let pelvis;
  const hipBase=v(), savedFoot=new T.Quaternion(), footUp=v(), normal=v(), footTurn=new T.Quaternion();
  function restore() {
    if (pelvis) {
      pelvis.position.copy(hipBase);
      for (const leg of legs) leg.foot.position.copy(leg.original);
      pelvis=null;
    }
    if (W.carried) W.carried.visible=false;
    for (const j of touched) { j.node.quaternion.copy(j.base); j.live=false; }
    touched.length=0;
    if (W.cup) { W.cup.visible=W.bite.visible=false; W.hlid.rotation.x=0; }
  }
  function joint(a,name) {
    let cache=jointCache.get(a);
    if (!cache) jointCache.set(a,cache={});
    if (!(name in cache)) {
      const node=a.root.getObjectByName(name) || a.root.getObjectByName(name.replace(/([LR])$/,'.$1'));
      cache[name]=node ? {node,base:node.quaternion.clone()} : null;
    }
    const j=cache[name];
    if (!j) return;
    if (!j.live) { j.base.copy(j.node.quaternion); touched.push(j); j.live=true; }
    return j.node;
  }
  const euler=new T.Euler(), q=new T.Quaternion(), inv=new T.Quaternion();
  function bend(a,name,x,y=0,z=0) {
    joint(a,name)?.quaternion.multiply(q.setFromEuler(euler.set(x,y,z)));
  }

  // Two-link reach in world space. Use this outfit's actual bone lengths.
  // The elbow pole stays outside the ribs and below the hand when lifting it.
  const shoulder=v(), elbow=v(), wrist=v(), goal=v(), axis=v(), pole=v(), mid=v(), from=v(), to=v();
  function point(bone,origin,child,target,w) {
    bone.parent.getWorldQuaternion(inv).invert();
    from.subVectors(child,origin).applyQuaternion(inv).normalize();
    to.subVectors(target,origin).applyQuaternion(inv).normalize();
    q.setFromUnitVectors(from,to).multiply(bone.quaternion);
    bone.quaternion.slerp(q,w);
  }
  function reach(a,side,x,y,z,w=1) {
    const upper=joint(a,'UpperArm'+side), lower=joint(a,'LowerArm'+side), fist=joint(a,'Fist'+side);
    if (!upper || !lower || !fist || w<=0) return;
    upper.getWorldPosition(shoulder); lower.getWorldPosition(elbow); fist.getWorldPosition(wrist);
    const u=shoulder.distanceTo(elbow), l=elbow.distanceTo(wrist);
    if (Math.min(u,l)<.001) return;
    a.wrap.localToWorld(goal.set(x,y,z));
    axis.subVectors(goal,shoulder);
    const d=Math.max(Math.abs(u-l)+.001,Math.min(u+l-.001,axis.length()));
    axis.normalize();
    pole.set(side==='R'?-.85:.85,-1,-.32).applyQuaternion(a.wrap.quaternion);
    pole.addScaledVector(axis,-pole.dot(axis)).normalize();
    const along=(u*u-l*l+d*d)/(2*d);
    mid.copy(shoulder).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,u*u-along*along)));
    point(upper,shoulder,elbow,mid,w);
    lower.getWorldPosition(elbow); fist.getWorldPosition(wrist);
    point(lower,elbow,wrist,goal,w);
  }

  // Work in the sampled pose. The controller still walks along the incline,
  // so a planted ankle can be above or below the controller's current height.
  const legs=['L','R'].map(side=>({side,ankle:v(),hip:v(),original:v(),socket:v()}));
  const grade=n=>Math.abs(n)>.14?0:n;
  function plant(a) {
    const routes=W.routes, base=a.wrap.position.y;
    if (routes.area!==4 || !routes.support || S.inside) return;
    if (a.wrap.position.z-routes.offset>-16.8 && a.wrap.position.x>-14.3) return;
    // The three rigs have independent foot targets parented to Bone.
    // Body, the parent of Hips and the thighs, carries the weight shift.
    const hips=joint(a,'Hips')?.parent;
    if (!hips) return;
    let low=Infinity, high=-Infinity;
    for (const leg of legs) {
      leg.thigh=joint(a,'UpperLeg'+leg.side);
      leg.shin=joint(a,'LowerLeg'+leg.side);
      leg.foot=joint(a,'Foot'+leg.side);
      if (!leg.thigh || !leg.shin || !leg.foot) return;
      leg.original.copy(leg.foot.position);
      leg.foot.getWorldPosition(leg.ankle);
      leg.shin.worldToLocal(leg.socket.copy(leg.ankle));
      const {x,z}=leg.ankle;
      const support=routes.support(x,z,base);
      leg.delta=Math.max(-.32,Math.min(.43,support-base));
      low=Math.min(low,leg.delta); high=Math.max(high,leg.delta);
    }
    if (Math.abs(low)+Math.abs(high)<.001) return;
    pelvis=hips; hipBase.copy(hips.position);
    hips.getWorldPosition(goal);
    goal.y+=low-.02;
    hips.position.copy(hips.parent.worldToLocal(goal));
    for (const leg of legs) {
      const {thigh,shin,foot,ankle,hip,delta}=leg;
      thigh.getWorldPosition(hip); shin.getWorldPosition(elbow);
      shin.localToWorld(wrist.copy(leg.socket));
      const u=hip.distanceTo(elbow), l=elbow.distanceTo(wrist);
      if (Math.min(u,l)<.001) continue;
      goal.copy(ankle);
      goal.y=Math.max(base+.015,ankle.y)+delta;
      axis.subVectors(goal,hip);
      const d=Math.max(Math.abs(u-l)+.001,Math.min(u+l-.001,axis.length()));
      axis.normalize();
      pole.set(0,0,1).applyQuaternion(a.wrap.quaternion);
      pole.addScaledVector(axis,-pole.dot(axis)).normalize();
      const along=(u*u-l*l+d*d)/(2*d);
      mid.copy(hip).addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,u*u-along*along)));
      foot.getWorldQuaternion(savedFoot);
      point(thigh,hip,elbow,mid,1);
      shin.getWorldPosition(elbow); shin.localToWorld(wrist.copy(leg.socket));
      point(shin,elbow,wrist,goal,1);
      // Match continuous grades, but never point a toe up a vertical riser.
      const {x,z}=ankle;
      normal.set(grade(routes.support(x-.1,z,base)-routes.support(x+.1,z,base)),.2,
        grade(routes.support(x,z-.1,base)-routes.support(x,z+.1,base))).normalize();
      footTurn.setFromUnitVectors(footUp.set(0,1,0),normal);
      foot.position.copy(foot.parent.worldToLocal(goal));
      foot.parent.getWorldQuaternion(inv).invert();
      foot.quaternion.copy(inv).multiply(footTurn).multiply(savedFoot);
    }
  }

  let clock=0, yaw, bank=0, speed=0, push=0, gaze=0, shelter=0, line, index, speech=0;
  let task=null, right=1, left=1, lastClip, lastPhase, offer=0;
  function reset() {
    restore(); talking?.express?.(); talking=null; C.player()?.express?.(); smile=mouth=0; task=null; yaw=line=lastClip=undefined;
    W.lastMealActor?.express?.(); W.lastMealActor=null;
    lastYaw=undefined;lean=watch=strideSpeed=0;
    homeTime=supper=0; speed=push=bank=gaze=shelter=0; right=left=1;
  }
  function begin(kind,duration,target) {
    const p=game.p;
    if (target) p.yaw=Math.atan2(target.x-p.pos.x,target.z-p.pos.z);
    if (C.reduceMotion) { C.player().play('PickUp',{once:true,fade:.12,ts:1.25/duration}); return; }
    task={kind,duration,t:0};
    C.player().play('Idle',{fade:.12});
  }
  function work(a,{kind,t,duration}) {
    const k=t/duration, w=ease(k*5)*ease((1-k)*5), stroke=Math.sin(k*Math.PI*4);
    if (kind==='drink' || kind==='eat') {
      const sip=kind==='drink', lift=ease((k-.17)*3.6), swallow=pulse(k-.44,.17,.42);
      bend(a,'Abdomen',(.32*(1-lift)-.06*lift)*w);
      bend(a,'Neck',(.22*(1-lift)-(sip ? .26:.08)*swallow)*w);
      reach(a,'R',-.18+.13*lift,.52+.65*lift+.055*swallow,.44-.13*lift,w);
      if (sip) reach(a,'L',.16-.06*lift,.5+.63*lift+.055*swallow,.44-.13*lift,w);
      const prop=sip?W.cup:W.bite;
      const hand=joint(a,'FistR');
      if (hand && S.inside && k>.12 && k<(sip ? .9:.64)) {
        prop.visible=true;
        hand.getWorldPosition(prop.position);
        if (sip) prop.position.lerp(joint(a,'FistL').getWorldPosition(mid),.5);
        W.room.worldToLocal(prop.position); prop.position.y+=.052;
        prop.rotation.set(-.62*swallow,a.wrap.rotation.y,0,'YXZ');
        prop.scale.setScalar((sip?1:.55)*ease((k-.12)*14)*ease(((sip ? .9:.64)-k)*12));
        if (sip) W.hlid.rotation.x=-w*.55;
      }
    } else if (kind==='paint' || kind==='oil' || kind==='garland') {
      const both=kind==='garland', high=kind==='paint', lift=pulse(k,.43,1);
      bend(a,'Abdomen',.19*w,(both?0:.14*stroke)*w);
      bend(a,'Neck',(-.28*lift+.09)*w);
      reach(a,'R',both?-.24:-.14+.17*stroke,high?1.08+.21*Math.sin(k*9):.88+.45*lift,.57,w);
      if (both) reach(a,'L',.24,.88+.45*lift,.57,w);
    } else {
      const pump=kind==='pump', pet=kind==='pet';
      bend(a,'Abdomen',(pump ? .37+.13*stroke:.61)*w,.1*w);
      bend(a,'Torso',.15*w,0,.08*w);
      bend(a,'Neck',-.2*w);
      reach(a,'R',-.1,pump ? .78-.17*stroke:.49+(pet ? .08*stroke:0),.64+.08*stroke,w);
      reach(a,'L',.25,.49,.28,w);
    }
  }

  function fishing(a,f,dt) {
    const cast=f.st==='wait'?pulse(f.t,.13,.44):0, bite=f.st==='bite'?1:0;
    const pull=f.jump>0?pulse(f.t,.15,.7):0;
    const tension=bite*.09*Math.sin(f.t*30);
    const pitch=1.22*cast+.88*pull+tension+(f.st==='idle'?1:f.st==='wait' ? .4:bite ? .22:.58);
    W.rodPitch=damp(W.rodPitch??pitch,pitch,cast||bite||pull?24:9,dt);
    bend(a,'Abdomen',.11+.16*bite-.34*pull-.17*cast);
    bend(a,'Neck',.21-.1*cast-.2*pull);
    reach(a,'R',-.17,.88+.19*cast+.25*pull+tension,.45-.2*cast-.15*pull);
    reach(a,'L',.18,.66+.18*pull,.28);
  }
  const up=v().set(0,1,0), stickDir=v();
  function drums(a,dt) {
    const r=pulse(right,.055,.31), l=pulse(left,.065,.34);
    right+=dt; left+=dt;
    bend(a,'Abdomen',.19+.17*r+.28*l,.14*(r-l));
    bend(a,'Neck',.18-.11*(r+l));
    reach(a,'R',-.31,1.16-.18*r,.42+.14*r);
    reach(a,'L',.36,1.05-.32*l,.42+.15*l);
    a.sticks?.forEach((s,i)=>{
      s.parent.getWorldQuaternion(inv).invert();
      stickDir.set(i ? .07:-.04,i ? .35-1.22*l:.62-1.2*r,.84).normalize()
        .applyQuaternion(a.wrap.quaternion).applyQuaternion(inv);
      s.quaternion.setFromUnitVectors(up,stickDir);
    });
  }
  function danceStep(a,phase,weight,hop) {
    const sway=Math.sin(phase)*weight, lift=weight*(.5+.5*Math.cos(phase));
    bend(a,'Abdomen',.15*weight-.1*hop,-.16*sway,.08*sway);
    bend(a,'Neck',.09*hop,.28*sway,-.13*sway);
    bend(a,'UpperArmR',0,0,.44*weight+.4*lift);
    bend(a,'UpperArmL',0,0,-.84*weight+.4*lift);
    bend(a,'LowerArmR',0,0,.45*weight+.44*hop);
    bend(a,'LowerArmL',0,0,-.45*weight-.44*hop);
  }
  function look(a,p) {
    const at=a.wrap.position;
    return angle(Math.atan2(p.x-at.x,p.z-at.z)-a.wrap.rotation.y);
  }
  function conversation(a) {
    const dist=a.wrap.position.distanceTo(game.p.pos);
    if (dist>5 || !a.wrap.visible) return;
    const beat=pulse(speech,.34,1.1), reply=pulse(speech-.56,.19,.54);
    const feeling=S.dlg.feeling??0;
    const nod=.14*beat-.065*pulse(speech-.34,.2,.62)+.03*Math.sin(clock*4)-.16*feeling*ease(speech/.42);
    bend(a,'Torso',.07*beat, .12*beat);
    bend(a,'Neck',nod,Math.max(-.72,Math.min(.72,look(a,game.p.pos))),.06*beat);
    if (a.rt && a.rtRec?.handHeight) return;
    if (S.dlg.subject==='homecoming') {
      // Hold the cake in both hands, then offer it on the second line.
      // Use the same prop as eating, without consuming a cake from the plate.
      const lift=ease(offer/.72), give=index ? ease(speech/.8) : 0;
      const y=1.05+.07*give, z=.31+.23*give;
      reach(a,'R',-.095,y,z,lift);
      reach(a,'L',.095,y,z,lift);
      const r=joint(a,'FistR'), l=joint(a,'FistL');
      if (r && l && lift>.45) {
        const cake=W.bite;
        r.getWorldPosition(cake.position);
        cake.position.lerp(l.getWorldPosition(mid),.5);
        W.room.worldToLocal(cake.position);
        cake.position.y+=.06;
        cake.rotation.set(0,a.wrap.rotation.y,0);
        cake.scale.setScalar(.72*ease((lift-.45)/.55));
        cake.visible=true;
      }
    } else if (a.curName==='Idle' && !a.rt) {
      bend(a,'UpperArmR',0,0,.63*beat);
      bend(a,'LowerArmR',0,0,.86*beat);
    }
    bend(C.player(),'Neck',.19*reply);
  }

  // Mark actual heel contacts, including when a frame skips over the key.
  // The walk and run clips touch down at different points in their cycles.
  function footfalls(a) {
    const run=a.curName==='Run', moving=run||a.curName==='Walk';
    if (!moving || S.jy>0 || S.blocked || game.p.vel.lengthSq()<.01) { lastClip=null; return; }
    const period=a.current.getClip().duration;
    const phase=(a.current.time/period+(run ? .79:.92))%1;
    if (lastClip===a.current && Math.floor(phase*2)!==Math.floor(lastPhase*2)) {
      C.sfx.step(S.inside ? .6:.9,S.inside);
      if (!S.inside && !C.reduceMotion) {
        const foot=joint(a,phase<.5?'FootR':'FootL');
        if (foot) C.kit.landStep(foot.getWorldPosition(mid),game.p.yaw);
      }
    }
    lastClip=a.current; lastPhase=phase;
  }
  let talking, smile=0, mouth=0, expression=0;
  const grip=v();
  // Ease into a beckon when a friend has a place for you. Fade before
  // their mixer takes over again, and always leave occupied hands alone.
  const welcomes=new WeakMap();
  function welcome(c,r,dt,dlg) {
    const old=welcomes.get(c);
    if(!c.rt || !r || r.load || r.handHeight || r.pumping || r.rx>0 || r.waterRun ||
       S.inside || W.routes?.away || r.wetMode){
      if(old)welcomes.delete(c);
      return 0;
    }
    const looking=(r.meet?.waiting || r.offer) && r.gr>0 && !dlg;
    if(!looking && !old)return 0;
    const state=old || {weight:0,t:0};
    state.t+=dt;
    state.weight=damp(state.weight,looking?1:0,10,dt);
    if(!looking && state.weight<.002){welcomes.delete(c);return 0;}
    if(!old)welcomes.set(c,state);
    const beat=state.t%2.4, n=state.weight, wave=pulse(beat,.42,1.55);
    const hand=r.i%2?'L':'R', sign=r.i%2?1:-1;
    reach(c,hand,sign*.41,1.04+wave*.34,.44-.20*wave*Math.sin(beat*10),n);
    bend(c,'Neck',.16*n*pulse(beat,.76,1.22),-.09*sign*n);
    bend(c,'Torso',.075*wave*n,sign*.16*wave*n);
    return n;
  }
  function working(c,r) {
    if (r.pumping && C.pump && c.wrap.position.distanceToSquared(game.p.pos)<169) {
      C.pump.handle.localToWorld(grip.set(-.96,0,0));
      c.wrap.worldToLocal(grip);
      reach(c,'R',grip.x,grip.y,grip.z);
    } else if (r.handHeight) {
      // Follow the displayed pot or basket, including the lift, set-down
      // and a conversation or near miss in the middle of a delivery.
      const low=1-ease((r.handHeight-.18)/.55);
      bend(c,'Torso',-.09+.53*low);
      const weight=ease((r.handHeight-.17)/.2);
      reach(c,'R',-.16,r.handHeight+.02,r.handZ,weight);
      reach(c,'L',.16,r.handHeight+.02,r.handZ,weight);
    }
  }
  function expressions(a,dlg,dt,dancers) {
    const speaker=dlg?.speaker || dlg?.body, t=speech;
    if (W.lastMealActor && (W.lastMealActor===speaker || !S.inside || W.visits?.active)) {
      W.lastMealActor.express?.();
      W.lastMealActor=null;
    }
    if (talking && talking!==speaker) talking.express?.();
    if (speaker!==talking) mouth=expression=0;
    talking=speaker;
    // A short phrase, a breath, then a pause for the player to read.
    if (speaker) {
      const syllable=.5+.5*Math.sin(25*t+.9*Math.sin(11*t));
      const length=Math.min(4,(dlg.lines?.[dlg.i]?.[1]?.length||24)/15);
      const voiced=dlg.voiceUntil ? performance.now()<dlg.voiceUntil : t<length;
      mouth=damp(mouth,voiced && t%.94<.77 ? syllable : 0,26,dt);
      const accent=pulse(t%.94,.19,.54);
      const mood=dlg.feeling??.38;
      expression=damp(expression,mood,8,dt);
      const emphasis=voiced?accent:0;
      speaker.express?.(Math.max(-1,Math.min(1,expression+(mood<0?-.12:.22)*emphasis)),mouth,.12*emphasis);
    }
    const pain=S.brace || S.jy>0, sleeping=S.rest && S.rest.t>=0;
    smile=damp(smile,sleeping?0:pain?-.8:S.join || S.sat>0?1:dlg?.feeling!==undefined?dlg.feeling*.58:speaker ? .45:task?.kind==='eat' ? .6:0,8,dt);
    const bite=task?.kind==='eat'?pulse(task.t,.46,.7):0;
    const exert=W.outdoors?.mode==='swim' || a.curName==='Run';
    const breath=exert ? .17+.13*Math.sin(clock*6) : 0;
    a.express?.(smile,Math.max(bite,breath),sleeping?ease(S.rest.t*3):S.brace ? .6:
      Math.max(0,smile)*.16+(C.weather.rain||0)*.15);
    for (const c of dancers) {
      const r=c.rtRec;
      if (!c.root.visible || !c.wrap.visible) continue;
      if (c.rt && r && !S.inside && !W.routes?.away) working(c,r);
      const greeting=welcome(c,r,dt,dlg);
      if (c===speaker) continue;
      const chat=c.rt && r?.speaking && !dlg;
      const warm=c.rt && (r?.listening || r?.nod>.05 || r?.gr>0);
      c.express?.(chat || !c.rt && danceActive(c) ? .8:greeting ? .5+.46*greeting:warm ? .5:0,
        chat && (clock+r.i)%.91<.78 ? .39+.36*Math.sin(clock*22+r.i):0);
      if (c.rt && r && !dlg && (r.nod>.001 || Math.abs(r.gaze)>.001))
        bend(c,'Neck',r.nod,r.gaze);
      if (c.rt && r?.spot?.kind==='sit' && r.ph===1) {
        const relax=ease(c.current.time/.9);
        bend(c,'Torso',.13*relax,0,.048*Math.sin(clock*1.2+r.i)*relax);
        bend(c,'Neck',-.08*relax,.14*Math.sin(clock*.8+r.i)*relax);
      }
    }
  }
  const danceActive=c=>c.curName==='Victory' || S.join>0;
  // A pair of cousins on low stools. Only build their rigs on a home visit.
  // Their ball flies between the sampled hands, even during a catch.
  let homeTime=0, supper=0;
  const passFrom=v(), passTo=v(), morsel=new T.Object3D();
  function household(dt,mother) {
    if (!S.inside || W.visits?.active || !W.room?.visible || !mother) return;
    if (!W.cousins) {
      if (!C.loaded.man || !C.loaded.woman) return;
      W.cousins=W.seats.map((x,i)=>{
        const child=C.actor(C.loaded[i?'woman':'man'],i?1.09:1.15,true);
        C.tint(child,{Skin:i?0xa87150:0x76462c,Hair:0x25140e,Shirt:i?0xeeb545:0x317886,
          Pants:0x6f2f25,Sari:0xb83e29,Pallu:0xb83e29,SariBorder:0xffdd87});
        child.wrap.position.set(x,0,1.76);
        child.wrap.rotation.y=i?-Math.PI/2:Math.PI/2;
        W.room.add(child.wrap);
        child.play('SitDown',{once:true,fade:0});
        child.mixer.update(child.current.getClip().duration);
        return child;
      });
      W.ball=new T.Mesh(new T.DodecahedronGeometry(.083),C.Mat({color:0xe79625}));
      W.portions=new T.InstancedMesh(W.bite.geometry,W.bite.material,4);
      W.portions.frustumCulled=false;
      W.room.add(W.ball,W.portions);
    }
    if (!S.dlg && !S.rest) homeTime+=dt;
    if (task?.kind==='eat' && task.t===0) supper=5;
    supper=Math.max(0,supper-dt);
    const meal=supper>0 || homeTime%48>39;
    if (!meal && W.lastMealActor) {
      W.lastMealActor.express?.();
      W.lastMealActor=null;
    }
    W.portions.visible=meal; W.portions.count=0;
    W.ball.visible=!meal;
    const turn=homeTime/1.35, u=turn%1;
    const guest=W.errands?.suppers?.guest;
    for(let i=0;i<(guest?4:3);i++) {
      const adult=i>=2, c=i===3?guest:i===2?mother:W.cousins[i];
      if (adult && (!meal || S.dlg?.speaker===c)) continue;
      if (i===2) {
        W.lastMealActor=c;
        const yaw=look(c,W.room.localToWorld(goal.set(-.4,0,1.76)));
        c.wrap.rotation.y+=yaw*(-Math.expm1(-3*dt));
      }
      const size=adult?1:.66, beat=homeTime*2.5+i*1.9;
      const lift=meal ? .5-.5*Math.cos(beat) : pulse((turn+i+.28)%2,.27,.65);
      bend(c,'Torso',.09+.12*(1-lift),.055*Math.sin(beat));
      bend(c,'Neck',.15*(1-lift),0,.045*Math.cos(beat));
      c.express?.(meal ? .38:.82,meal?ease((lift-.75)*4):.13*lift);
      const y=adult ? .81+.37*lift:meal ? .42+.23*lift:.46+.1*lift;
      reach(c,'R',-.095*size,y,size*(meal ? .33-.09*lift:.39+.1*lift));
      reach(c,'L',.14*size,adult ? .84:.435,size*.36);
      const hand=joint(c,'FistR');
      if (!hand) continue;
      const at=hand.getWorldPosition(i===0?passFrom:passTo);
      W.room.worldToLocal(at); at.y+=.048;
      if (meal) {
        morsel.position.copy(at); morsel.scale.setScalar(.41*size*(1-.5*lift));
        morsel.updateMatrix(); W.portions.setMatrixAt(W.portions.count++,morsel.matrix);
      }
    }
    if (meal) W.portions.instanceMatrix.needsUpdate=true;
    else {
      const t=sat((u-.16)/.77);
      W.ball.position.lerpVectors(passFrom,passTo,Math.floor(turn)%2?1-t:t);
      W.ball.position.y+=1.65*t*(1-t);
      W.ball.rotation.z=turn*5;
    }
  }
  // The mixer still owns timing and the room owns the snatch. Only the
  // rendered upper body follows the prize, the animal and a change of heading.
  const prize=v();
  let lastYaw, lean=0, watch=0, strideSpeed=0;
  function ring(dt,pitha) {
    const p=game.p, a=C.player();
    if (C.reduceMotion || game.mode!=='play' || game.spectator || !a?.wrap.visible ||
        p.impact || p.flair?.on || (p.state!=='free' && p.state!=='grab')) {
      lastYaw=undefined; lean=watch=strideSpeed=0; return;
    }
    if (p.state==='grab') {
      lastYaw=undefined; lean=watch=strideSpeed=0;
      const t=p.t, extend=ease((t-.08)/.30)*(1-ease((t-.45)/.31));
      if (!extend) return;
      const draw=ease((t-.42)/.25);
      bend(a,'Abdomen',-.09*extend,-.15*extend,.08*extend);
      bend(a,'Torso',.17*extend,-.15*extend);
      bend(a,'Neck',-.31*extend,.12*extend);
      pitha.getWorldPosition(prize);
      a.wrap.worldToLocal(prize);
      // Draw the hand back to the chest after the 420 ms contact.
      prize.lerp(goal.set(-.16,1.28,.31),draw);
      reach(a,'R',prize.x,prize.y,prize.z,extend);
      bend(a,'UpperArmL',.19*extend,0,-.32*extend);
      return;
    }
    const moving=sat(p.vel.length()/5.4);
    const turn=angle(p.yaw-(lastYaw??p.yaw));lastYaw=p.yaw;
    const accel=moving-strideSpeed;
    strideSpeed=damp(strideSpeed,moving,8,dt);
    lean=damp(lean,Math.max(-1,Math.min(1,turn/(7*dt+.001)))*moving,12,dt);
    const b=game.b;
    const bearing=angle(Math.atan2(b.pos.x-p.pos.x,b.pos.z-p.pos.z)-p.yaw);
    const focus=b.state==='windup'||b.state==='charge'?1:.48;
    const glance=(1-ease((Math.abs(bearing)-1.3)/.98))*focus*(1-.57*moving);
    watch=damp(watch,Math.max(-.82,Math.min(.82,bearing))*glance,9,dt);
    bend(a,'Abdomen',.13*accel+.065*moving,.10*lean,-.22*lean);
    bend(a,'Torso',.035*moving,.22*watch+.14*lean);
    bend(a,'Neck',-.075*accel,.82*watch+.21*lean,.08*lean);
  }
  // A glance leads a turn. Gogo follows the cousins' ball, while the
  // Majhi watches villagers pass. Someone coming close gets a single nod.
  const attention=new WeakMap();
  function notice(c,dt,focus,near) {
    let state=attention.get(c);
    if (!state) { state={near:false,t:2,yaw:0}; attention.set(c,state); }
    const d=c.wrap.position.distanceToSquared(game.p.pos);
    if (d<near*near && !state.near) { state.t=0; state.near=true; }
    if (d>(near+1.2)**2) state.near=false;
    state.t+=dt;
    const target=state.near ? game.p.pos:focus;
    // Settle back toward the household or drum stand, without spinning
    // the whole body on each pass of the ball.
    const heading=state.near ? game.p.pos:S.inside ? W.room.localToWorld(goal.set(-.4,0,1.76)):W.drumStand;
    if (heading) c.wrap.rotation.y+=look(c,heading)*(-Math.expm1(-(state.near ? 2.4:1.3)*dt));
    const turn=target ? look(c,target):0;
    const nod=pulse(state.t-.13,.25,.68);
    state.yaw=damp(state.yaw,Math.min(.72,Math.max(-.72,turn)),6,dt);
    bend(c,'Neck',.21*nod+(target && !state.near && S.inside ? .15:0),state.yaw);
    bend(c,'Torso',.05*nod,.33*state.yaw);
    c.express?.(state.near ? .46+.4*nod:.22);
  }
  function bystanders(dt,dance,dancers,mother,majhi) {
    if (S.dlg || S.mode!=='walk' || S.rest || S.join || S.sat>0) return;
    if (S.inside) {
      if (!W.visits?.active && mother && W.room?.visible && W.ball?.visible) {
        const ball=W.ball.getWorldPosition(grip);
        notice(mother,dt,ball,1.9);
      }
      return;
    }
    if (W.routes?.away) {
      const stall=W.routes.stall;
      if (stall?.reach && game.p.pos.distanceToSquared(W.routes.counter)<169) {
        // Check the sides of a pot at River, smooth cloth flat at Hill.
        const river=W.routes.area===3, sweep=Math.sin(stall.work*5);
        const x=river ? .16:.145+.062*sweep, y=river ? 1.22+.065*sweep:1.17;
        reach(stall.keeper,'R',-x,y,.70,stall.reach);
        reach(stall.keeper,'L',x,y,.70,stall.reach);
      }
      return;
    }
    if (dance.energy>.1) return;
    if (majhi?.wrap.visible && majhi.curName==='Idle') {
      let best=49, focus=null;
      for (const c of dancers) if (c.rt && c.wrap.visible && c.rtRec?.v>.25) {
        const d=c.wrap.position.distanceToSquared(majhi.wrap.position);
        if (d<best) { best=d; focus=c.wrap.position; }
      }
      notice(majhi,dt,focus || W.drumStand,4);
    }
    // The two dancers kept even on a slow phone catch each other's eye
    // between songs. Ball reactions, drumming and dancing own their poses.
    for (let i=0;i<2;i++) {
      const c=dancers[i], mate=dancers[1-i];
      if (!c?.wrap.visible || !mate?.wrap.visible || c.rt || c.yardYaw!=null || c.curName!=='Idle') continue;
      const t=clock%10, chat=pulse(t,.8,4.8), speak=pulse(t-i*1.7-.46,.6,1.64);
      const nod=pulse(t-(1-i)*1.7-1.14,.24,.64);
      const visitor=c.wrap.position.distanceToSquared(game.p.pos)<9;
      const yaw=look(c,visitor ? game.p.pos:mate.wrap.position);
      const glance=visitor ? 1:chat;
      bend(c,'Neck',visitor ? 0:.23*nod,glance*Math.max(-.8,Math.min(.8,yaw)));
      bend(c,'Torso',0,.24*glance*Math.sin(yaw));
      if (!visitor) {
        bend(c,'UpperArmR',0,0,.38*speak);
        bend(c,'LowerArmR',0,0,.94*speak);
        c.express?.(.53*chat);
      }
    }
  }
  function frame(dt,fish,dance,dancers,mother,majhi) {
    const a=C.player(), p=game.p, dlg=S.dlg;
    const free=S.mode==='walk' && !W.rides.current && !S.rest && !S.join && !dlg;
    if (free && !W.outdoors?.active) footfalls(a); else lastClip=null;
    if (C.reduceMotion) {
      W.wild?.pose(a,bend,reach,dt) || W.outdoors?.pose(a,bend,reach);
      if (S.inside && !W.cousins) household(0,mother);
      if (S.mode==='fish') W.rodPitch=fish.st==='wait'||fish.st==='bite' ? .42:1;
      return;
    }
    clock+=dt;
    const turn=angle(p.yaw-(yaw??p.yaw)); yaw=p.yaw;
    offer=dlg?.subject==='homecoming' ? (line===dlg ? offer+dt : dt) : 0;
    if (line!==dlg || index!==dlg?.i) { line=dlg; index=dlg?.i; speech=0; }
    speech+=dt;
    expressions(a,dlg,dt,dancers);
    if (W.wild?.pose(a,bend,reach,dt) || (W.outdoors?.active && W.outdoors.pose(a,bend,reach))) return;
    household(dt,mother);
    bystanders(dt,dance,dancers,mother,majhi);
    if (S.rest && S.rest.t>=0) {
      const breath=Math.sin(S.rest.t*1.9);
      bend(a,'Torso',-.034*breath);
      bend(a,'Neck',.06+.021*breath,.24);
      bend(a,'LowerArmL',0,0,-.53);
      bend(a,'UpperLegR',-.15); bend(a,'LowerLegR',.28);
      return;
    }
    if (!S.inside && !W.routes.away && dance.energy>.01) {
      const strength=sat(dance.energy);
      for (const c of dancers) if (!c.rt && c.wrap.visible && c.root.visible && c.curName==='Walk')
        danceStep(c,dance.phase-.27*sat(c.sHop),strength,Math.sin(Math.PI*sat(c.sHop))*strength);
    }
    if (S.mode==='fish') { fishing(a,fish,dt); return; }
    if (S.mode==='drum') { drums(a,dt); return; }
    if (S.mode!=='walk' || S.rest || W.rides.current || W.routes.away && W.games.active) return;
    if (S.join) { danceStep(a,dance.phase,1,Math.max(0,Math.sin(S.join*Math.PI/.55))); return; }
    if (task) {
      task.t+=dt;
      if (task.t<task.duration && !dlg && a.curName==='Idle') { work(a,task); return; }
      task=null;
    }
    if (S.cut) {
      const k=sat(S.cut.t/.46), sweep=Math.sin(k*2*Math.PI);
      bend(a,'Torso',.13*Math.sin(k*Math.PI),-.44*sweep);
      bend(a,'Neck',0,.21*sweep);
      return;
    }
    if (S.jy>0 || S.brace || !['Walk','Run','Idle'].includes(a.curName)) return;
    plant(a);
    const moving=sat(p.vel.length()/5.4), idle=1-moving;
    // Look into a change of heading before the torso catches up.
    const lead=moving*angle(Math.atan2(p.vel.x,p.vel.z)-p.yaw);
    const anticipate=Math.max(-.42,Math.min(.42,lead*.48));
    bank=damp(bank,Math.max(-1,Math.min(1,turn/(dt*6+.001)))*moving,10,dt);
    push=damp(push,moving-speed,18,dt);
    speed=damp(speed,moving,6,dt);
    shelter=damp(shelter,S.inside?0:C.weather.rain||0,4,dt);
    const speaker=dlg?.speaker;
    // The water carrier's head is constrained to the pot above it.
    if (speaker && speaker!==C.market.carrier?.a) conversation(speaker);
    const focus=speaker?.wrap.position || S.near?.pos;
    const target=focus && Math.hypot(focus.x-p.pos.x,focus.z-p.pos.z)<4 ? look(a,focus) : 0;
    gaze=damp(gaze,Math.abs(target)<1.9?Math.max(-.74,Math.min(.74,target))*idle:0,9,dt);
    const breath=Math.sin(clock*2.1)*idle, shift=Math.sin(clock*1.27)*idle;
    bend(a,'Abdomen',.17*push+.07*moving+.14*shelter,.18*bank,-.24*bank+.027*shift);
    bend(a,'Torso',.03*breath,.18*gaze+.33*anticipate,.05*shift);
    bend(a,'Neck',-.09*push-.025*breath+.14*shelter,.32*bank+.82*gaze+anticipate,-.09*shift+.11*bank);
    bend(a,'LowerArmR',0,0,.09+.085*breath-.24*push);
    bend(a,'LowerArmL',0,0,-.09-.085*breath+.24*push);
    if (W.outdoors?.pose(a,bend,reach)) return;
    const load=W.errands?.carrying;
    if (load && !dlg && !S.inside && !W.routes.away && W.carried) {
      const y=.83+.018*Math.sin(clock*9)*moving;
      reach(a,'R',-.13,y,.36); reach(a,'L',.13,y,.36);
      const bowl=W.carried;
      joint(a,'FistR').getWorldPosition(bowl.position);
      bowl.position.lerp(joint(a,'FistL').getWorldPosition(mid),.5);
      bowl.visible=true; bowl.userData.filling.material.color.set(load==='water'?0x72b6cc:0xf5c768);
    } else if (shelter>.01 && !dlg) reach(a,'L',.1,1.39,.33,shelter*idle);
  }
  return {frame,ring,restore,reset,begin,hit(lane) { if (lane==='T') right=0; else left=0; }};
}
