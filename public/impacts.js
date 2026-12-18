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
  // glance (how far out on the horn, 0..1) is for the picture only. Old pages ignore it; a room still on old code
  // sends none and trajectory() falls back on the reaction.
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
  // Nothing below feeds flightStep: height, flight and bounce (which decide where the body may touch) are as before.
  const h = Math.imul((hit.seed >>> 0) ^ 0x9e3779b9, 0x85ebca6b) >>> 0, r1 = (h & 255) / 255, r2 = (h >>> 8 & 255) / 255;
  const glance = Number.isFinite(hit.glance) ? clamp(hit.glance, 0, 1) : hit.reaction === 'side' ? .7 : 0;
  return { ...style, ...hit, height: flip ? 1.8 : style.height * scale,
    twist: style.twist * hit.sign * (.8 + .45 * r2), flip, flight, bounce, duration: flight + bounce,
    // thrown off the line toward the horn that caught you: up to about 45 degrees for a hit on the very tip
    lateral: hit.sign * glance * .8,
    lean: leans[hit.reaction] * (.75 + .5 * r1), sway: (r2 > .5 ? 1 : -1) * (.1 + .16 * r1) * (hit.reaction === 'collapse' ? 0 : 1) };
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
    const body = lift < 1.35 ? contact(p.pos, p.vel, bull.x, bull.z, .95, false, .16) : 0;
    const post = contact(p.pos, p.vel, 0, 0, .45, false, .34);
    const edge = contact(p.pos, p.vel, 0, 0, radius, true, .24);
    const speed = Math.max(post, edge, body);
    if (speed > 1 && !hit.contact) {
      hit.contact = post ? 'post' : edge ? 'edge' : 'bull';
      hit.contactTime = t;
      onContact(hit.contact, speed);
    }
  }
}

// Measure from the front of the spectator's section, discounting the empty
// safety strip outside the arena. Keep tangential distance along the crowd.
export function crowdResponse(distance, setback) {
  const gap = distance - Math.max(0, setback);
  return gap < 1.5 ? 'jump' : gap < 3 ? 'step' : gap < 6 ? 'cheer' : null;
}
