import { impact, trajectory, launch } from './impacts.js';

export function tossSystem({ THREE, game, reduceMotion, emit, dustPool, onLanding }) {
  const tmpV2 = new THREE.Vector3();
  // Active ragdoll. The animation drives the base pose and the joint springs
  // absorb the horn impulse, gravity and ground contact at fixed 120 Hz.
  function makeToss(actor) {
    const toss = new THREE.Group(), tossAxis = new THREE.Vector3(), swayAxis = new THREE.Vector3(), tossV = new THREE.Vector3();
    toss.name = 'hornToss';
    actor.wrap.add(toss);
    toss.add(actor.root);
    const joints = [], q = new THREE.Quaternion();
    function hinge(name, axis, kick, limit, stiffness, parent = null, cycle = 0, brace = 0) {
      const bone = actor.root.getObjectByName(name);
      if (!bone) return null;
      const j = { bone, axis: new THREE.Vector3(...axis), kick, limit, stiffness, parent, cycle, brace,
        base: new THREE.Quaternion(), shown: new THREE.Quaternion(), applied: false, angle: 0, speed: 0 };
      joints.push(j);
      return j;
    }
    const spine = hinge('Abdomen', [1,0,0], -3, 0.24, 90, null, 0, .32);
    const chest = hinge('Torso', [1,0,0], -2, 0.19, 105, spine);
    hinge('Neck', [1,0,0], 2.8, 0.22, 120, chest);
    for (const side of ['L','R']) {
      const sign = side === 'L' ? -1 : 1;
      const arm = hinge('UpperArm'+side, [0,0,sign], 9, 0.75, 52, chest, -.46 * sign);
      hinge('LowerArm'+side, [0,0,sign], 6, 0.62, 68, arm, .22 * sign);
      const leg = hinge('UpperLeg'+side, [1,0,0], -5, 0.45, 65, null, .36 * sign, -.62);
      hinge('LowerLeg'+side, [1,0,0], 7, 0.60, 80, leg, -.31 * sign, .94);
    }
    // The shoulder on the struck side yields before the opposite arm
    // catches up. Keep the same 120 Hz clock and network trajectory.
    const shoulderL=hinge('ShoulderL',[0,1,0],2.2,.23,84,chest);
    const shoulderR=hinge('ShoulderR',[0,1,0],-2.2,.23,84,chest);
    let airborne = false, landed = false, step = 0, profile;
    const kickAxis = new THREE.Vector3();
    let yaw;
    const twist = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    function restore() {
      for (const j of joints) if (j.applied) {
        // The mixer can skip an unchanged track. Never accumulate offsets.
        if (j.bone.quaternion.equals(j.shown)) j.bone.quaternion.copy(j.base);
        j.applied = false;
      }
    }
    function simulate(time) {
      const end = Math.floor(time * 120);
      const touchdown = Math.ceil(profile.flight * 120);
      const knock = Math.ceil(profile.contactTime * 120);
      while (step < end) {
        step++;
        for (const j of joints) {
          if (step === knock) j.speed -= j.kick * profile.kick * .8;
          if (step === touchdown) j.speed -= j.kick * (.36 + 3 * profile.rebound);
          const follow = j.parent ? (j.parent.angle - j.angle) * 18 : 0;
          const gravity = -6 * Math.sin(j.angle);
          j.speed += (follow + gravity - j.stiffness * j.angle - 6 * j.speed) / 120;
          j.angle += j.speed / 120;
          if (Math.abs(j.angle) > j.limit) {
            j.angle = Math.sign(j.angle) * j.limit;
            j.speed *= -0.22;
          }
        }
      }
      const remaining = Math.max(0,Math.min(1,(profile.duration-time)/.16));
      const fade = remaining*remaining*(3-2*remaining);
      // Alternating knees and opposite arms scramble for balance. The feet
      // brace just before impact, then both knees take the weight together.
      const u = Math.min(1, time / profile.flight);
      const pedal = profile.pedal * Math.sin(Math.PI * u) * Math.sin(4 * Math.PI * u);
      const v = Math.max(0, (time - profile.flight) / profile.bounce);
      const ready = Math.max(0,(u-.78)/.22);
      const catchWeight = Math.sin(Math.PI*Math.min(1,v*1.32));
      const brace = (.28*ready*ready*(1-v) + .68*catchWeight)*Math.min(1,profile.strength);
      const recover = profile.reaction==='collapse' ? 0 :
        Math.sin(Math.PI*v)*Math.max(0,v-.22)*profile.sign;
      for (const j of joints) {
        const balance = j===shoulderL || j===shoulderR ? .36 : j===chest ? -.14 : 0;
        const angle = j.angle + j.cycle*pedal + j.brace*brace + balance*recover;
        j.base.copy(j.bone.quaternion);
        j.bone.quaternion.multiply(q.setFromAxisAngle(j.axis, Math.max(-j.limit, Math.min(j.limit, angle)) * fade));
        j.shown.copy(j.bone.quaternion);
        j.applied = true;
      }
    }
    function startToss(p, dir, hit = trajectory(impact(10, 0, Math.PI, p.state === "dead"))) {
      if (reduceMotion) return;
      profile = hit;
      yaw = p.yaw;
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const { x: dx, z: dz } = launch(tossV, dir, profile, 1);
      // Rotate about an axis perpendicular to the throw, in player space.
      tossAxis.set(c * dz + s * dx, 0, s * dz - c * dx).normalize();
      swayAxis.set(-tossAxis.z, 0, tossAxis.x);
      if (!tossAxis.lengthSq()) tossAxis.set(1, 0, 0);
      restore();
      step = 0;
      for (const j of joints) {
        j.angle = 0;
        const side = j.bone.name.endsWith('L') ? -1 : j.bone.name.endsWith('R') ? 1 : 0;
        j.speed = j.kick * profile.strength * (1 + side * (0.15 + 0.24 * tossAxis.z));
      }
      airborne = true;
      landed = false;
    }
    function updateToss(p) {
      if (!airborne) return;
      restore();
      if ((game.mode !== 'play' && !(game.mode === 'over' && p.state === 'dead')) || (p.state !== 'hit' && p.state !== 'dead') || p.t >= profile.duration) {
        toss.position.set(0, 0, 0);
        toss.quaternion.identity();
        airborne = false;
        return;
      }
      simulate(p.t);
      const u = Math.min(1, p.t / profile.flight), v = Math.max(0, (p.t - profile.flight) / profile.bounce);
      const arc = 4 * u * (1 - u), bounce = 4 * v * (1 - v);
      const height = profile.height * arc + profile.rebound * bounce;
      const since = p.t - profile.contactTime;
      const deflect = since >= 0 && since < .2 ? Math.sin(Math.PI * since / .2) * profile.kick * .5 * Math.min(1, (profile.duration - p.t) / .1) : 0;
      const tilt = profile.flip ? 2 * Math.PI * u * u * (3 - 2 * u) : profile.tilt * arc;
      // He does not come down bolt upright: the feet touch while the body still leans the way it was thrown, and it
      // rights itself through the bounce with a stagger to one side. All of it is over by profile.duration.
      const settle = u < 1 ? u * u * u : (1 - v) * (1 - v), lean = (profile.lean || 0) * settle;
      toss.quaternion.setFromAxisAngle(tossAxis, tilt + lean - profile.recoil * bounce);
      if (deflect) {
        const c = Math.cos(yaw), s = Math.sin(yaw), { kickX, kickZ } = profile;
        kickAxis.set(c * kickZ + s * kickX, 0, s * kickZ - c * kickX).normalize();
        if (kickAxis.lengthSq()) toss.quaternion.premultiply(twist.setFromAxisAngle(kickAxis, deflect));
      }
      if (profile.sway && v > 0) toss.quaternion.premultiply(twist.setFromAxisAngle(swayAxis, profile.sway * Math.sin(Math.PI * v) * (1 - v)));
      // The spin is about his own spine. (Turned about the world's up it swung the whole lean round, and a hit on the
      // horn's tip threw him across the charge instead of along it and outward.)
      toss.quaternion.multiply(twist.setFromAxisAngle(up, profile.twist * (arc - .25 * bounce)));
      // In the air the body turns about the waist; near the ground about the feet, so they stay on it while it leans.
      const g = u < .7 ? 0 : (u - .7) / .3, waist = .82 * (1 - g * g * (3 - 2 * g));
      toss.position.set(0, -waist, 0).applyQuaternion(toss.quaternion);
      toss.position.y += waist + height;
      if (!landed && u === 1) {
        landed = true;
        onLanding(p.pos, profile);
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3;
          // a harder landing throws a bigger, faster ring of dust (same six puffs: the pool is shared)
          const k = Math.min(1.5, Math.max(.6, profile.strength || 1));
          emit(dustPool, tmpV2.copy(p.pos).setY(0.08), { life: 0.3 + .1 * k, size: 0.26 * k, grow: 0.9 * k,
            vel: tossV.set(Math.cos(a) * 1.8 * k, 0.42 * k, Math.sin(a) * 1.8 * k) });
        }
      }
    }
    return { toss, startToss, updateToss, stop: () => updateToss({ state: 'free' }) };
  }
  // Use the same delayed room clock as position interpolation. A repeated
  // event or an old packet cannot restart the landing or create more dust.
  function queueToss(r, m, now, fallbackYaw) {
    if (!r || reduceMotion || game.mode !== 'play') return false;
    const at = Number.isFinite(m.ts) ? m.ts : now;
    const state = m.lives ? 'hit' : 'dead';
    const profile = trajectory(m.impact || impact(10, 0, Math.PI, !m.lives));
    if (at <= (r.lastHit ?? -Infinity) || now - at >= profile.duration * 1000 || at - now > 1000) return false;
    r.lastHit = at;
    r.impact = { at, yaw: Number.isFinite(m.yaw) ? m.yaw : fallbackYaw, state, profile, started: false };
    return true;
  }
  function peerToss(r, now) {
    const h = r.impact;
    if (!h) return;
    const t = (now - h.at) / 1000;
    if ((game.mode !== 'play' && !(game.mode === 'over' && h.state === 'dead')) || t >= h.profile.duration || !r.a.wrap.visible) {
      r.fx.stop();
      r.impact = null;
      return;
    }
    if (t < 0) return;
    if (!h.started) {
      h.started = true;
      r.fx.startToss({ yaw: r.a.wrap.rotation.y }, { x: Math.sin(h.yaw), z: Math.cos(h.yaw) }, h.profile);
    }
    r.fx.updateToss({ state: h.state, t, pos: r.a.wrap.position });
  }
  return { makeToss, queueToss, peerToss };
}
