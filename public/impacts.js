// Shared by the room and browser. No engine, DOM, clock or Math.random dependencies.
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const styles = {
  stumble:  { height: .35, flight: .40, tilt: .38, twist: .08, recoil: .06 },
  backward: { height: .82, flight: .56, tilt: .83, twist: .14, recoil: .10 },
  side:     { height: .76, flight: .54, tilt: .95, twist: 1.22, recoil: .32 },
  forward:  { height: .70, flight: .52, tilt: 1.08, twist: .24, recoil: .23 },
  high:     { height: 1.30, flight: .68, tilt: 1.42, twist: .50, recoil: .36 },
  collapse: { height: 1.06, flight: .56, tilt: .52, twist: .24, recoil: .04 }
};

// Offset is signed distance across the horns, facing is relative to the charge.
// Cap even the biggest landing inside the existing 900 ms recovery window.
export function impact(speed, offset, facing, dead, seed = 0) {
  speed = Number.isFinite(speed) && speed > 0 ? clamp(speed, 4, 18) : 10;
  offset = Number.isFinite(offset) ? clamp(offset, -1, 1) : 0;
  const glance = Math.abs(offset);
  const strength = clamp((speed / 10) * (1 - .24 * glance), .55, 1.45);
  const reaction = dead ? 'collapse' : speed < 7.5 ? 'stumble'
    : glance > .48 || Math.abs(Math.cos(facing)) < .45 ? 'side'
    : strength >= 1.17 ? 'high' : Math.cos(facing) > 0 ? 'forward' : 'backward';
  const sign = Math.abs(offset) > .05 ? Math.sign(offset) : (seed & 1) ? -1 : 1;
  // Old rooms omit glance. Keep a fallback for their animation packets.
  return { reaction, strength, sign, seed: seed >>> 0, glance };
}

// How each reaction comes down: the lean it still has when the feet touch, as a share of a right angle.
const leans = { stumble: .2, backward: .44, side: .36, forward: .5, high: .3, collapse: 0 };

export function trajectory(hit) {
  const style = styles[hit.reaction];
  const scale = hit.strength ** .5;
  const flight = clamp(style.flight * scale, .36, .68);
  const bounce = Math.min(.22, .86 - flight);
  const flip = hit.reaction === 'high' && hit.strength >= 1.30;
  // The picture varies from hit to hit by the seed alone, so every phone in a room draws the same toss.
  const height = flip ? 1.8 : style.height * scale;
  const h = Math.imul((hit.seed >>> 0) ^ 0x9e3779b9, 0x85ebca6b) >>> 0, r1 = (h & 255) / 255, r2 = (h >>> 8 & 255) / 255;
  const glance = Number.isFinite(hit.glance) ? clamp(hit.glance, 0, 1) : hit.reaction === 'side' ? .7 : 0;
  return { ...style, ...hit, height,
    twist: style.twist * hit.sign * (.8 + .45 * r2), flip, flight, bounce, duration: flight + bounce,
    // thrown off the line toward the horn that caught you: up to about 45 degrees for a hit on the very tip
    lateral: hit.sign * Math.max(0, glance - .05) * .8,
    // More vertical speed at touchdown means a higher second hop. Stumbles barely leave the dirt.
    rebound: hit.reaction === 'collapse' ? 0 : Math.min(.16, .0019 * (4 * height / flight) ** 2),
    pedal: hit.reaction === 'collapse' ? 0 : hit.sign * (.65 + .35 * r2) * Math.min(1, hit.strength),
    lean: leans[hit.reaction] * (.75 + .5 * r1), sway: (r2 > .5 ? 1 : -1) * (.1 + .16 * r1) * (hit.reaction === 'collapse' ? 0 : 1) };
}

// Rotate the impulse without adding speed. The dead zone at the centre keeps
// the seed (which chooses the leading arm) out of the collision simulation.
export function launch(vel, dir, hit, speed) {
  const c = Math.cos(hit.lateral), s = Math.sin(hit.lateral);
  return vel.set(dir.x * c + dir.z * s, 0, dir.z * c - dir.x * s).setLength(speed);
}

const drag = -Math.log(.02);
// Preserve the old 60 Hz travel exactly, even with variable frame times.
const travel = 1 / (60 * Math.expm1(drag / 60));
export function advance(pos, vel, dt) {
  const decay = Math.exp(-drag * dt);
  pos.addScaledVector(vel, (1 - decay) * travel);
  vel.multiplyScalar(decay);
}

// Upright capsule footprint against the post, rope boundary and bull.
// Resolve only inward speed. An overlapping body moving away must not bounce again.
function contact(p, v, x, z, radius, inside, restitution) {
  const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
  if (inside ? d <= radius : d >= radius) return 0;
  const nx = d ? dx / d : 1, nz = d ? dz / d : 0;
  p.x = x + nx * radius;
  p.z = z + nz * radius;
  const normal = nx * v.x + nz * v.z;
  if (inside ? normal <= 0 : normal >= 0) return 0;
  v.x -= (1 + restitution) * normal * nx;
  v.z -= (1 + restitution) * normal * nz;
  return Math.abs(normal);
}

// Resolve in the same order for dodges and tosses, keeping the post and
// perimeter solid even when the bull pushes a player against them.
function resolveRing(p, bull, radius, lift, t, hit, onContact) {
  const vx = p.vel.x, vz = p.vel.z;
  const body = lift < 1.35 ? contact(p.pos, p.vel, bull.x, bull.z, .95, false, .16) : 0;
  const post = contact(p.pos, p.vel, 0, 0, .45, false, .34);
  const edge = contact(p.pos, p.vel, 0, 0, radius, true, .24);
  const speed = Math.max(post, edge, body);
  if (hit ? speed <= 1 || hit.contact : speed <= 3 || p.rollBumped) return;
  const kind = speed === post ? 'post' : speed === edge ? 'edge' : 'bull';
  if (hit) {
    hit.contact = kind;
    // Use the actual change in momentum for oblique and compound contacts.
    const dx = p.vel.x - vx, dz = p.vel.z - vz, length = Math.hypot(dx, dz) || 1;
    hit.kickX = dx / length;
    hit.kickZ = dz / length;
    hit.kick = Math.min(1, speed / 8);
    hit.contactTime = t;
  } else p.rollBumped = true;
  onContact(kind, speed);
}

// Keep the tangential part of a dodge. Feed the reduced velocity back into
// rollDir so the next frame cannot drive straight back into the same obstacle.
export function rollStep(p, bull, radius, dt, onContact) {
  const speed = 9.5 * Math.max(1 - p.t / .6, .2);
  p.vel.copy(p.rollDir).multiplyScalar(speed);
  const steps = Math.max(1, Math.ceil(speed * dt / .08));
  for (let i = 0; i < steps; i++) {
    p.pos.addScaledVector(p.vel, dt / steps);
    resolveRing(p, bull, radius, 0, p.t, null, onContact);
  }
  p.rollDir.copy(p.vel).multiplyScalar(1 / speed);
}

export function flightStep(p, bull, radius, dt, onContact) {
  const hit = p.impact;
  // Short steps prevent a fast toss tunnelling through the post on a slow frame.
  const start = p.t - dt;
  dt = Math.min(dt, .9 - start);
  if (dt <= 0) return;
  const steps = Math.max(1, Math.ceil(dt * 120));
  for (let i = 1; i <= steps; i++) {
    advance(p.pos, p.vel, dt / steps);
    const t = start + dt * i / steps;
    const u = clamp(t / hit.flight, 0, 1);
    const lift = hit.height * 4 * u * (1 - u);
    resolveRing(p, bull, radius, lift, t, hit, onContact);
  }
}

// Measure from the front of the spectator's section, discounting the empty
// safety strip outside the arena. Keep tangential distance along the crowd.
export function crowdResponse(distance, setback) {
  const gap = distance - Math.max(0, setback);
  return gap < 1.5 ? 'jump' : gap < 3 ? 'step' : gap < 6 ? 'cheer' : null;
}

// Ground footprint of the animal at the khunt. The spine runs from the
// rump to the lowered head. Both the room and solo game use metres here.
const NOSE = 1.12, RUMP = .83, CLEAR = .69; // head/body radius plus the post
// Sweep along the direction of a charge or feint. The leading circle reaches
// the pole first, even if a slow frame would put the centre on the far side.
export function postTravel(p, dx, dz, step) {
  const cross = p.x*dz - p.z*dx, along = -(p.x*dx + p.z*dz);
  if (Math.abs(cross) >= CLEAR || along < -RUMP) return step;
  const gap = along - NOSE - Math.sqrt(CLEAR*CLEAR - cross*cross);
  return clamp(gap, 0, step);
}

// Turning in place, snapping a feint and interpolating network snapshots can
// put the pole inside the spine even without a forward step.
export function clearPost(p, yaw) {
  const dx = Math.sin(yaw), dz = Math.cos(yaw);
  const along = clamp(-p.x*dx - p.z*dz, -RUMP, NOSE);
  const x = p.x + along*dx, z = p.z + along*dz, d = Math.hypot(x,z);
  if (d >= CLEAR) return;
  if (d > 1e-6) {
    p.x += x*(CLEAR/d - 1); p.z += z*(CLEAR/d - 1);
  } else {
    const side = along < 0 ? RUMP + CLEAR : -NOSE - CLEAR;
    p.x = dx*side; p.z = dz*side;
  }
}
