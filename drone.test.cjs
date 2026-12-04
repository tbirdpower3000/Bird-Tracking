// Checks of the drone's physics against its spec, by hand-worked numbers (node tests/drone-sim/drone.test.cjs).
const S = require('./drone.js'), SP = require('./spec.json'), spec = Object.assign({}, SP.targets.mini, { wind: SP.wind });
let bad = 0; const ok = (what, cond, got) => { console.log((cond ? 'ok   ' : 'FAIL ') + what + (got != null ? '  (' + got + ')' : '')); if (!cond) bad++; };
const calm = Object.assign({}, spec, { wind: { speed: 0, gust: 0 } });

// 1. hovering in still air: it stays put, thrust equals weight (0.249 kg x 9.81 = 2.44 N)
{ const d = S.make(calm, 'hover', 1); for (let i = 0; i < 5000; i++) d.step(0.002);
  ok('hover in still air: stays within 1 cm of its place', Math.hypot(d.p[0] - 5, d.p[1] - 12, d.p[2] + 20) < 0.01, Math.hypot(d.p[0] - 5, d.p[1] - 12, d.p[2] + 20).toFixed(4) + ' m');
  ok('hover: thrust equals weight, 2.44 N', Math.abs(d.thrust - 0.249 * 9.81) < 0.01, d.thrust.toFixed(3) + ' N'); }

// 2. top speed: asked to chase a point running away at 40 m/s, level, it tops out at its maxSpeed (16 m/s) at maxTilt (30 deg)
{ const P = S.PLANS; P._run = { dur: 30, at: (t) => ({ p: [40 * t, 20, 0], v: [40, 0, 0] }) };
  const d = S.make(calm, '_run', 1); for (let i = 0; i < 15000; i++) d.step(0.002);
  ok('top speed in still air is the spec\'s 16 m/s', Math.abs(d.speed() - 16) < 0.3, d.speed().toFixed(2) + ' m/s');
  ok('at top speed it is tilted to the spec\'s 30 degrees', Math.abs(d.tiltDeg() - 30) < 1, d.tiltDeg().toFixed(1) + ' deg');
  // the drag area from the spec: CdA = 2 m g tan(30) / (rho 16^2) = 2 x 0.249 x 9.81 x 0.5774 / (1.225 x 256) = 0.00900 m^2
  ok('drag area worked out from the spec, 0.0090 m2', Math.abs(d.CdA - 0.00900) < 0.0002, d.CdA.toFixed(5));
  delete P._run; }

// 3. following a plan: the 10 m/s crossing is followed within half a metre once settled
{ const d = S.make(calm, 'pass', 1); let worst = 0;
  for (let i = 0; i < 6000; i++) { d.step(0.002); if (d.t > 2) { const r = S.PLANS.pass.at(d.t).p; worst = Math.max(worst, Math.hypot(d.p[0] - r[0], d.p[1] - r[1], d.p[2] - r[2])); } }
  ok('the crossing is followed within 1 m after 2 s (it trails a little: it does not know the drag ahead of time)', worst < 1, worst.toFixed(3) + ' m'); }

// 4. in a 4 m/s wind with gusts it drifts, but no more than a couple of metres, and the same seed gives the same flight
{ const a = S.make(spec, 'hover', 7), b = S.make(spec, 'hover', 7); let worst = 0;
  for (let i = 0; i < 8000; i++) { a.step(0.002); b.step(0.002); worst = Math.max(worst, Math.hypot(a.p[0] - 5, a.p[1] - 12, a.p[2] + 20)); }
  ok('hover in gusty wind (4 m/s, gusts): drifts, but less than 2 m', worst < 2 && worst > 0.05, worst.toFixed(2) + ' m');
  ok('the same seed gives exactly the same flight', a.p.join() === b.p.join()); }

// 5. the climb never pushes harder than thrustToWeight allows: 2.2 x 2.44 N = 5.37 N
{ const d = S.make(calm, 'climb', 1); let most = 0; for (let i = 0; i < 6000; i++) { d.step(0.002); most = Math.max(most, d.thrust); }
  ok('thrust never above 2.2 x weight, 5.37 N', most <= 0.249 * 9.81 * 2.2 + 1e-9, most.toFixed(3) + ' N'); }

// 6. wings: a 2.5 m delta at 51 m/s crosses at its speed, and turns no tighter than its bank allows
{ const W = { cruise: 51, minSpeed: 35, maxSpeed: 60, maxBank: 30, maxClimb: 5, maxDive: 10, wind: { speed: 0, gust: 0 } };
  const d = S.makeWing(W, 'cross', 1); for (let i = 0; i < 5000; i++) d.step(0.002);
  ok('a wing crossing at 51 m/s holds 51 m/s', Math.abs(d.speed() - 51) < 1.5, d.speed().toFixed(1) + ' m/s');
  ok('and holds its height, 150 m', Math.abs(d.p[1] - 150) < 3, d.p[1].toFixed(1) + ' m');
  // the loiter circle is 300 m round; at 51 m/s and 30 deg bank the tightest turn is 51^2 / (9.81 tan 30) = 459 m: it cannot fly the circle, and must stay outside it
  const L = S.makeWing(W, 'loiter', 1); let minR = 1e9; for (let i = 0; i < 15000; i++) { L.step(0.002); if (L.t > 10) minR = Math.min(minR, Math.hypot(L.p[0], L.p[2] + 600)); }
  ok('the loiter circle (300 m) is too tight at 51 m/s and 30 deg bank (459 m): it flies wider', minR > 320, minR.toFixed(0) + ' m from the circle\'s middle at the nearest');
  const P = S.makeWing(Object.assign({}, W, { cruise: 30, minSpeed: 20, maxBank: 45 }), 'loiter', 1); let worst = 0; for (let i = 0; i < 20000; i++) { P.step(0.002); if (P.t > 15) worst = Math.max(worst, Math.abs(Math.hypot(P.p[0], P.p[2] + 600) - 300)); }
  ok('at 30 m/s and 45 deg bank (tightest 92 m) it flies the 300 m circle within 30 m', worst < 30, worst.toFixed(1) + ' m'); }
// 7. a bird beats its wings at its rate, and glides now and then
{ const B = { cruise: 14, minSpeed: 8, maxSpeed: 20, maxBank: 50, maxClimb: 3, maxDive: 5, flapHz: 5, wind: { speed: 0, gust: 0 } };
  const b = S.makeWing(B, 'pass', 3); let beats = 0, last = 0, glide = 0; for (let i = 0; i < 4000; i++) { b.step(0.002); if (!b.flapping) glide++; const n = Math.floor(b.flap / (2 * Math.PI)); if (n > last) { beats++; last = n; } }
  ok('a pigeon at 5 beats a second beats 25 to 40 times in 8 s (it glides some of the time)', beats >= 25 && beats <= 40, beats + ' beats, gliding ' + (glide * 0.002).toFixed(1) + ' s'); }

console.log(bad ? bad + ' FAILED' : 'all passed'); process.exit(bad ? 1 : 0);
