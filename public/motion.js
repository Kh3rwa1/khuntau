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
  function restore() {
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
    goal.set(x,y,z).applyQuaternion(a.wrap.quaternion).add(a.wrap.position);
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

  let clock=0, yaw, bank=0, speed=0, push=0, gaze=0, shelter=0, line, index, speech=0;
  let task=null, right=1, left=1, lastClip, lastPhase, offer=0;
  function reset() {
    restore(); task=null; yaw=line=lastClip=undefined;
    speed=push=bank=gaze=shelter=0; right=left=1;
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
    const nod=.14*beat-.065*pulse(speech-.34,.2,.62)+.03*Math.sin(clock*4);
    bend(a,'Torso',.07*beat, .12*beat);
    bend(a,'Neck',nod,Math.max(-.72,Math.min(.72,look(a,game.p.pos))),.06*beat);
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
  function frame(dt,fish,dance,dancers) {
    const a=C.player(), p=game.p, dlg=S.dlg;
    const free=S.mode==='walk' && !W.rides.current && !S.rest && !S.join && !dlg;
    if (free) footfalls(a); else lastClip=null;
    if (C.reduceMotion) {
      if (S.mode==='fish') W.rodPitch=fish.st==='wait'||fish.st==='bite' ? .42:1;
      return;
    }
    clock+=dt;
    const turn=angle(p.yaw-(yaw??p.yaw)); yaw=p.yaw;
    offer=dlg?.subject==='homecoming' ? (line===dlg ? offer+dt : dt) : 0;
    if (line!==dlg || index!==dlg?.i) { line=dlg; index=dlg?.i; speech=0; }
    speech+=dt;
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
    const moving=sat(p.vel.length()/5.4), idle=1-moving;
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
    bend(a,'Torso',.03*breath,.18*gaze,.05*shift);
    bend(a,'Neck',-.09*push-.025*breath+.14*shelter,.32*bank+.82*gaze,-.09*shift+.11*bank);
    bend(a,'LowerArmR',0,0,.09+.085*breath-.24*push);
    bend(a,'LowerArmL',0,0,-.09-.085*breath+.24*push);
    if (shelter>.01 && !dlg) reach(a,'L',.1,1.39,.33,shelter*idle);
  }
  return {frame,restore,reset,begin,hit(lane) { if (lane==='T') right=0; else left=0; }};
}
