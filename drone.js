// Drone simulator, part 1: the drone's physics (tests/drone-sim/drone.js). No drawing, no browser: plain sums that
// run the same in the page and in Node (node tests/drone-sim/drone.test.cjs checks them).
//
// A quadcopter as a body with one thrust along its own "up". Each step:
//   1. the flight plan says where the drone should be (and how fast it should be going there);
//   2. its flight controller asks for an acceleration toward that (a spring and a damper), which it can only get by
//      tilting the thrust: the tilt is limited to the spec's maxTilt and the thrust to thrustToWeight x weight;
//   3. the body tilts toward that, not at once (attitude time constant, about 0.1 s for a small drone);
//   4. forces: thrust, gravity, and air drag on the speed through the air (the drone's speed minus the wind's).
// The drag area is worked out from the spec, so that at full tilt the drone tops out at exactly its maxSpeed:
//   m g tan(maxTilt) = 1/2 rho CdA maxSpeed^2.
// The wind is a steady part plus gusts (a random walk pulled back toward the steady part).
// Units: metres, seconds, kilograms, radians. y is up; the person stands at the origin facing -z.
(function (root) {
  'use strict';
  const G = 9.81, RHO = 1.225;
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], len = (a) => Math.hypot(a[0], a[1], a[2]);
  const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

  // a small random-number maker with a seed, so a run can be repeated exactly
  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) / 4294967296); }; }
  function gauss(r) { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  // ---- flight plans: where the drone should be at time t (and how fast). Distances from the person, in metres ----
  const PLANS = {
    hover: { about: 'hovering 20 m away, 12 m up, in the wind', dur: 16, at: (t) => ({ p: [5, 12, -20], v: [0, 0, 0] }) },
    pass: { about: 'crossing from left to right 30 m in front, 15 m up, at 10 m/s', dur: 12, at: (t) => ({ p: [-60 + 10 * t, 15, -30], v: [10, 0, 0] }) },
    approach: { about: 'coming straight in from 120 m to 8 m at 12 m/s, coming down from 30 m to 5 m, then hovering', dur: 14,
      at: (t) => { const f = Math.min(1, t / (112 / 12)); return { p: [2, 30 - 25 * f, -120 + 112 * f], v: f < 1 ? [0, -25 / (112 / 12), 12] : [0, 0, 0] }; } },
    orbit: { about: 'circling the person at 25 m, 10 m up, at 8 m/s', dur: 20,
      at: (t) => { const w = 8 / 25, a = w * t - Math.PI / 2; return { p: [25 * Math.cos(a), 10, 25 * Math.sin(a)], v: [-25 * w * Math.sin(a), 0, 25 * w * Math.cos(a)] }; } },
    zigzag: { about: 'crossing 30 m in front at 8 m/s, swerving 8 m each way every 4 s', dur: 14,
      at: (t) => { const w = 2 * Math.PI / 4; return { p: [-50 + 8 * t, 14 + 2 * Math.sin(w * t * 0.5), -30 + 8 * Math.sin(w * t)], v: [8, 2 * 0.5 * w * Math.cos(w * t * 0.5), 8 * w * Math.cos(w * t)] }; } },
    climb: { about: 'rising fast from the ground 15 m away to 40 m, then sliding sideways', dur: 12,
      at: (t) => (t < 6 ? { p: [3, 1 + 6.5 * t, -15], v: [0, 6.5, 0] } : { p: [3 + 7 * (t - 6), 40, -15], v: [7, 0, 0] }) },
  };

  function make(spec, planName, seed) {
    const d = spec, plan = PLANS[planName]; if (!plan) throw new Error('no flight plan called ' + planName);
    const m = d.mass, tilt = d.maxTilt * Math.PI / 180, Tmax = d.thrustToWeight * m * G, tau = d.attitudeTime || 0.1;
    const CdA = (2 * m * G * Math.tan(tilt)) / (RHO * d.maxSpeed * d.maxSpeed);
    const r = rng(seed || 1), W = d.wind || { speed: 0, from: 0, gust: 0 };
    const wMean = [-Math.sin((W.from || 0) * Math.PI / 180) * W.speed, 0, Math.cos((W.from || 0) * Math.PI / 180) * W.speed];
    const s = { t: 0, p: plan.at(0).p.slice(), v: plan.at(0).v.slice(), up: [0, 1, 0], thrust: m * G, wind: wMean.slice(), yaw: 0, plan: planName, CdA, integ: [0, 0, 0] };
    const KP = 2.2, KD = 2.6, KI = 0.5; // (the flight controller's spring and damper: settles in about 2 s without overshooting much)
    s.step = (dt) => {
      const ref = plan.at(s.t + dt);
      // gusts: each of the three parts wanders, pulled back to the steady wind in about 2 s
      for (let i = 0; i < 3; i++) s.wind[i] += (wMean[i] - s.wind[i]) * dt / 2 + (W.gust || 0) * (i === 1 ? 0.3 : 1) * Math.sqrt(dt) * gauss(r);
      // what the controller wants: back to the plan, plus what is needed to hold up against gravity and the drag of the air
      const vAir = sub(s.v, s.wind), sp = len(vAir), drag = mul(vAir, -0.5 * RHO * CdA * sp / m);
      // (it does not know the wind: it corrects for what the wind does to it through its own position error, with a slow
      // integral part that takes up a steady wind, as a real flight controller does with its GPS)
      const err = sub(ref.p, s.p); for (let i = 0; i < 3; i++) s.integ[i] = Math.max(-4, Math.min(4, s.integ[i] + err[i] * dt));
      let want = add(add(add(mul(err, KP), mul(sub(ref.v, s.v), KD)), mul(s.integ, KI)), [0, G, 0]);
      if (want[1] < 0.2 * G) want[1] = 0.2 * G; // (never asks to fall faster than a fifth of g: a drone does not flip over)
      // the tilt it can have, and the thrust it can have
      const h = Math.hypot(want[0], want[2]), maxH = want[1] * Math.tan(tilt);
      if (h > maxH) { want[0] *= maxH / h; want[2] *= maxH / h; }
      let T = len(want) * m; if (T > Tmax) T = Tmax;
      const upWant = norm(want);
      // the body turns toward that tilt over its time constant; the thrust follows the propellers' speed just as fast
      const k = 1 - Math.exp(-dt / tau);
      s.up = norm(add(s.up, mul(sub(upWant, s.up), k))); s.thrust += (T - s.thrust) * k;
      const acc = add(add(mul(s.up, s.thrust / m), [0, -G, 0]), drag);
      s.v = add(s.v, mul(acc, dt)); s.p = add(s.p, mul(s.v, dt));
      if (s.p[1] < 0.1) { s.p[1] = 0.1; if (s.v[1] < 0) s.v[1] = 0; }
      if (Math.hypot(s.v[0], s.v[2]) > 0.5) s.yaw = Math.atan2(-s.v[0], -s.v[2]); // (it faces the way it flies)
      s.t += dt; return s;
    };
    s.speed = () => len(s.v); s.tiltDeg = () => Math.acos(Math.max(-1, Math.min(1, s.up[1]))) * 180 / Math.PI;
    return s;
  }

  // ---- flights for things with wings (fixed-wing drones and birds): made for the flyer's own speed v (m/s) ----
  const WING_PLANS = {
    cross: { about: 'crossing from left to right 400 m in front, 150 m up', make: (v) => ({ dur: Math.min(40, 1000 / v), at: (t) => ({ p: [-500 + v * t, 150, -400], v: [v, 0, 0] }) }) },
    overhead: { about: 'coming in from 1.6 km at 120 m up and passing over, 60 m to one side', make: (v) => ({ dur: Math.min(45, 2000 / v), at: (t) => ({ p: [60, 120, -1600 + v * t], v: [0, 0, v] }) }) },
    loiter: { about: 'circling 600 m away, 300 m round, 200 m up', make: (v) => ({ dur: Math.min(40, 2 * Math.PI * 300 / v), at: (t) => { const w = v / 300, a = w * t; return { p: [300 * Math.cos(a), 200, -600 + 300 * Math.sin(a)], v: [-300 * w * Math.sin(a), 0, 300 * w * Math.cos(a)] }; } }) },
    dive: { about: 'flying in level at 150 m, then diving to the ground 150 m in front and 40 m to one side', make: (v, dv) => { const A = [-500, 150, -450], B = [40, 150, -150], C = [40, 0, -150], L1 = Math.hypot(B[0] - A[0], B[2] - A[2]), t1 = L1 / v, t2 = 150 / (dv || v);
      return { dur: t1 + t2, at: (t) => t < t1 ? { p: [A[0] + (B[0] - A[0]) * t / t1, 150, A[2] + (B[2] - A[2]) * t / t1], v: [(B[0] - A[0]) / t1, 0, (B[2] - A[2]) / t1] } : { p: [40, Math.max(0, 150 - (dv || v) * (t - t1)), -150], v: [0, -(dv || v), 0] } }; } },
    // birds: near, like the quadcopter's flights, but at the bird's own speed (a bird cannot hover)
    pass: { about: 'crossing from left to right 30 m in front, 15 m up', make: (v) => ({ dur: 120 / v, at: (t) => ({ p: [-60 + v * t, 15, -30], v: [v, 0, 0] }) }) },
    orbit: { about: 'circling the person at 25 m, 10 m up', make: (v) => ({ dur: Math.min(20, 2 * Math.PI * 25 / v), at: (t) => { const w = v / 25, a = w * t - Math.PI / 2; return { p: [25 * Math.cos(a), 10, 25 * Math.sin(a)], v: [-25 * w * Math.sin(a), 0, 25 * w * Math.cos(a)] }; } }) },
    approach: { about: 'coming straight in from 150 m, 30 m up, and passing over at 8 m', make: (v) => ({ dur: 190 / v, at: (t) => { const z = -150 + v * t; return { p: [2, z < 0 ? 8 + 22 * Math.min(1, -z / 150) : 8, z], v: [0, z < 0 ? -22 / 150 * v : 0, v] }; } }) },
  };

  // A wing (a fixed-wing drone or a bird): it flies at its own speed and turns by banking, no tighter than its bank
  // allows (turn rate = g tan(bank) / speed); it steers for a point on its flight 1.5 s ahead; it climbs and dives at
  // set rates; the wind carries it. A bird's wings beat at flapHz (it glides now and then).
  function makeWing(spec, planName, seed) {
    const d = spec, W = d.wind || { speed: 0, from: 0, gust: 0 }, r = rng(seed || 1), PL = WING_PLANS[planName];
    if (!PL) throw new Error('no wing flight called ' + planName);
    const plan = PL.make(d.cruise, d.diveSpeed), bankMax = (d.maxBank || 30) * Math.PI / 180;
    const wMean = [-Math.sin((W.from || 0) * Math.PI / 180) * W.speed, 0, Math.cos((W.from || 0) * Math.PI / 180) * W.speed];
    const p0 = plan.at(0), v0 = p0.v, h0 = Math.hypot(v0[0], v0[2]);
    const s = { t: 0, p: p0.p.slice(), v: v0.slice(), V: Math.max(d.minSpeed || 1, h0 || d.cruise), psi: Math.atan2(-v0[0], -v0[2]), phi: 0, vz: v0[1], wind: wMean.slice(), up: [0, 1, 0], fwd: [0, 0, -1], yaw: 0, flap: 0, flapping: true, plan: planName, dur: plan.dur };
    s.step = (dt) => {
      for (let i = 0; i < 3; i++) s.wind[i] += (wMean[i] - s.wind[i]) * dt / 2 + (W.gust || 0) * (i === 1 ? 0.3 : 1) * Math.sqrt(dt) * gauss(r);
      const ref = plan.at(s.t + 1.5), dx = ref.p[0] - s.p[0], dz = ref.p[2] - s.p[2];
      const psiD = Math.atan2(-dx, -dz), err = ((psiD - s.psi + Math.PI * 3) % (2 * Math.PI)) - Math.PI;
      const phiD = Math.max(-bankMax, Math.min(bankMax, Math.atan(1.2 * err * s.V / G)));
      s.phi += (phiD - s.phi) * (1 - Math.exp(-dt / 0.4)); s.psi += (G * Math.tan(s.phi) / s.V) * dt;
      const vRef = Math.hypot(ref.v[0], ref.v[2]), dist = Math.hypot(dx, dz), want = (vRef > 0.5 ? vRef : d.cruise) + 0.3 * (dist - 1.5 * (vRef || d.cruise));
      s.V += (Math.max(d.minSpeed || 1, Math.min(d.maxSpeed || d.cruise * 1.3, want)) - s.V) * (1 - Math.exp(-dt / 2));
      s.vz = Math.max(-(d.maxDive || 5), Math.min(d.maxClimb || 5, 0.8 * (ref.p[1] - s.p[1]) + ref.v[1]));
      s.v = [-Math.sin(s.psi) * s.V + s.wind[0], s.vz, -Math.cos(s.psi) * s.V + s.wind[2]];
      s.p = add(s.p, mul(s.v, dt)); if (s.p[1] < 0.3) { s.p[1] = 0.3; }
      // which way it points and which way is its "up" (banked)
      s.fwd = norm([-Math.sin(s.psi) * s.V, s.vz, -Math.cos(s.psi) * s.V]);
      const right = norm([-s.fwd[2], 0, s.fwd[0]]), up0 = [right[1] * s.fwd[2] - right[2] * s.fwd[1], right[2] * s.fwd[0] - right[0] * s.fwd[2], right[0] * s.fwd[1] - right[1] * s.fwd[0]];
      s.up = norm(add(mul(up0, Math.cos(s.phi)), mul(right, -Math.sin(s.phi)))); s.yaw = s.psi;
      if (d.flapHz) { if (r() < dt / 3) s.flapping = !s.flapping || s.vz > 0.5; s.flap += (s.flapping ? d.flapHz : 0) * 2 * Math.PI * dt; }
      s.t += dt; return s;
    };
    s.speed = () => len(s.v); s.tiltDeg = () => Math.abs(s.phi) * 180 / Math.PI;
    return s;
  }

  const api = { make, makeWing, PLANS, WING_PLANS, rng, gauss, G, RHO };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DroneSim = api;
})(typeof window !== 'undefined' ? window : globalThis);
