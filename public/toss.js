import { impact, trajectory } from './impacts.js';

export function tossSystem({ THREE, game, reduceMotion, emit, dustPool, onLanding }) {
  const tmpV2 = new THREE.Vector3();
  // Active ragdoll. The animation drives the base pose and the joint springs
  // absorb the horn impulse, gravity and ground contact at fixed 120 Hz.
  function makeToss(actor) {
    const toss = new THREE.Group(), tossAxis = new THREE.Vector3(), tossV = new THREE.Vector3();
    toss.name = 'hornToss';
    actor.wrap.add(toss);
    toss.add(actor.root);
    const joints = [], q = new THREE.Quaternion();
    function hinge(name, axis, kick, limit, stiffness, parent = null) {
      const bone = actor.root.getObjectByName(name);
      if (!bone) return null;
      const j = { bone, axis: new THREE.Vector3(...axis), kick, limit, stiffness, parent,
        base: new THREE.Quaternion(), shown: new THREE.Quaternion(), applied: false, angle: 0, speed: 0 };
      joints.push(j);
      return j;
    }
    const spine = hinge('Abdomen', [1,0,0], -3, 0.24, 90);
    const chest = hinge('Torso', [1,0,0], -2, 0.19, 105, spine);
    hinge('Neck', [1,0,0], 2.8, 0.22, 120, chest);
    for (const side of ['L','R']) {
      const sign = side === 'L' ? -1 : 1;
      const arm = hinge('UpperArm'+side, [0,0,sign], 9, 0.75, 52, chest);
      hinge('LowerArm'+side, [0,0,sign], 6, 0.62, 68, arm);
      const leg = hinge('UpperLeg'+side, [1,0,0], -5, 0.45, 65);
      hinge('LowerLeg'+side, [1,0,0], 7, 0.60, 80, leg);
    }
    let airborne = false, landed = false, step = 0, profile;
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
      while (step < end) {
        step++;
        for (const j of joints) {
          if (step === Math.ceil(profile.flight * 120)) j.speed -= j.kick * 0.64;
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
      const fade = Math.min(1, (profile.duration - time) / 0.16);
      for (const j of joints) {
        j.base.copy(j.bone.quaternion);
        j.bone.quaternion.multiply(q.setFromAxisAngle(j.axis, j.angle * fade));
        j.shown.copy(j.bone.quaternion);
        j.applied = true;
      }
    }
    function startToss(p, dir, hit = trajectory(impact(10, 0, Math.PI, p.state === "dead"))) {
      if (reduceMotion) return;
      profile = hit;
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw);
      // Rotate about an axis perpendicular to the charge, in player space.
      tossAxis.set(c * dir.z + s * dir.x, 0, s * dir.z - c * dir.x).normalize();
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
      const height = profile.height * arc + .09 * bounce;
      const since = p.t - profile.contactTime;
      const deflect = since >= 0 && since < .18 ? Math.sin(Math.PI * since / .18) * .28 : 0;
      const tilt = profile.flip ? 2 * Math.PI * u * u * (3 - 2 * u) : profile.tilt * arc;
      toss.quaternion.setFromAxisAngle(tossAxis, tilt - profile.recoil * bounce - deflect);
      toss.quaternion.premultiply(twist.setFromAxisAngle(up, profile.twist * (arc - .25 * bounce)));
      toss.position.set(0, -0.82, 0).applyQuaternion(toss.quaternion);
      toss.position.y += 0.82 + height;
      if (!landed && u === 1) {
        landed = true;
        onLanding(p.pos, profile);
        for (let i = 0; i < 6; i++) {
          const a = i * Math.PI / 3;
          emit(dustPool, tmpV2.copy(p.pos).setY(0.08), { life: 0.38, size: 0.26, grow: 0.9,
            vel: tossV.set(Math.cos(a) * 1.8, 0.42, Math.sin(a) * 1.8) });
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
