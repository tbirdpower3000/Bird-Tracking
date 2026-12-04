// Tunes the centre-and-vectors path-follower (lead.js) by replaying recorded flights, without drawing anything.
//   node tune.cjs <game-sim output of a ?log=1 run> [--tune-seeds 1] [--test-seeds 2,3]
// Each recorded flight holds every sighting the tracker took (its time, the direction to the target's centre, how sure)
// and the true direction at every 1/60 s. A sighting is fed to the follower when the phone would have had it (60 ms
// after the picture it came from); at each 1/60 s after the first second, where the box would be shown (the last
// sighting no older than 1.2 s), the box's error and the error of the ring 1 s ahead are measured against the truth.
// The settings are chosen on the tuning seeds only and then measured on the test seeds, so the result is not a
// product of the choosing.
'use strict';
const fs = require('fs'), path = require('path');
// a small stand-in for three.js's Vector3 (lead.js needs only these)
class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; } copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; } clone() { return new V3(this.x, this.y, this.z); }
  lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; } normalize() { const l = Math.sqrt(this.lengthSq()) || 1; this.x /= l; this.y /= l; this.z /= l; return this; }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; } cross(v) { const x = this.y * v.z - this.z * v.y, y = this.z * v.x - this.x * v.z, z = this.x * v.y - this.y * v.x; return this.set(x, y, z); }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; } multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  angleTo(v) { const d = this.dot(v) / Math.sqrt(this.lengthSq() * v.lengthSq()); return Math.acos(Math.max(-1, Math.min(1, d))); } }
globalThis.THREE = { Vector3: V3 };
require(path.join(__dirname, 'lead.js'));
const { KalmanLead } = globalThis;
// VR Portal's own path fit (VRE.lead), read from the engine's source beside this folder, for comparing on the same flights
let engineLead = null;
try { const src = fs.readFileSync(path.join(__dirname, '..', 'VR-Portal', 'v2', 'src', 'parts', '21-tracker.js'), 'utf8'), VRE = {}; new Function('VRE', 'THREE', src)(VRE, globalThis.THREE); engineLead = VRE.lead; } catch (e) { console.log('(VR Portal\'s VRE.lead could not be read: ' + e.message + ')'); }
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const lines = fs.readFileSync(process.argv[2], 'utf8').trim().split(/\r?\n/).filter((l) => l.startsWith('{'));
const rep = JSON.parse(lines[lines.length - 1]), last = rep.steps[rep.steps.length - 1].value, flights = typeof last === 'string' ? JSON.parse(last) : last;
const tuneSeeds = arg('tune-seeds', '1').split(',').map(Number), testSeeds = arg('test-seeds', '2,3').split(',').map(Number);
const D = Math.PI / 180, LAT = 0.06, COAST = 1.2, LEAD = 1;
const med = (a) => { if (!a.length) return NaN; const s = Float64Array.from(a).sort(); return s[Math.floor(s.length / 2)]; }, p90 = (a) => { if (!a.length) return NaN; const s = Float64Array.from(a).sort(); return s[Math.floor(s.length * 0.9)]; };
function replay(f, make) {
  const S = f.log.sight, T = f.log.truth, n = T.length / 4, k = make(), now = [], lead = [], nowOn = [], leadOn = []; let lastRight = false;
  const tr = (i) => new V3(T[i * 4 + 1], T[i * 4 + 2], T[i * 4 + 3]);
  let si = 0; const t0 = T[0];
  for (let i = 0; i < n; i++) {
    const t = T[i * 4];
    while (si < S.length && S[si][0] + LAT <= t + 1e-9) { const s = S[si], d = new V3(s[1], s[2], s[3]); si++;
      // the tracker's gate, the same for every follower: a sighting far from where the target is expected is not this target's
      if (k.n && k.age(s[0]) < COAST) { const gate = (14 + (k.speed || 0) * Math.max(0.1, k.age(s[0]))) * D; if (k.at(s[0]).angleTo(d) > gate) continue; }
      else if (k.n) k.clear();
      k.see(s[0], d, s[5], s[4]); const ti = Math.max(0, Math.min(n - 1, Math.round((s[0] - T[0]) * 60))); lastRight = d.angleTo(tr(ti)) < 1.5 * D; }
    if (t - t0 < 1 || !k.n || k.age(t) > COAST) continue;
    const e = k.at(t).angleTo(tr(i)) / D; now.push(e); if (lastRight) nowOn.push(e);
    const j = i + Math.round(LEAD * 60); if (j < n) { const el = k.at(t + LEAD).angleTo(tr(j)) / D; lead.push(el); if (lastRight) leadOn.push(el); }
  }
  return { now, lead, nowOn, leadOn };
}
function score(set, make) {
  let now = [], lead = [], nowOn = [], leadOn = []; const perNow = [], perLead = [];
  set.forEach((f) => { const r = replay(f, make); now = now.concat(r.now); lead = lead.concat(r.lead); nowOn = nowOn.concat(r.nowOn); leadOn = leadOn.concat(r.leadOn); if (r.now.length) perNow.push(med(r.now)); if (r.lead.length) perLead.push(med(r.lead)); });
  const under = (a, x) => a.filter((v) => v < x).length / Math.max(1, a.length);
  return { now: med(now), now90: p90(now), lead: med(lead), lead90: p90(lead), onNow: med(nowOn), onNow90: p90(nowOn), onLead: med(leadOn), onLead90: p90(leadOn), under1: under(now, 1), under3: under(now, 3), leadUnder3: under(lead, 3), flightNow: med(perNow), flightLead: med(perLead), frames: now.length };
}
const tuneSet = flights.filter((f) => f.log && tuneSeeds.includes(f.seed)), testSet = flights.filter((f) => f.log && testSeeds.includes(f.seed));
console.log('flights: tuning ' + tuneSet.length + ' (seeds ' + tuneSeeds + '), testing ' + testSet.length + ' (seeds ' + testSeeds + ')');
const base = { q: 0.05, tau: 0.8, sigmaDeg: 0.2 }, ref = score(tuneSet, () => KalmanLead(base));
const grid = [];
for (const q of [0.005, 0.02, 0.05, 0.2, 0.5, 2]) for (const tau of [0.3, 0.6, 1, 2, 4]) for (const sigmaDeg of [0.15, 0.25, 0.4]) {
  const s = score(tuneSet, () => KalmanLead({ q, tau, sigmaDeg })); grid.push({ q, tau, sigmaDeg, ...s, cost: s.onNow / ref.onNow + s.onLead / ref.onLead });
}
grid.sort((a, b) => a.cost - b.cost);
const fmt = (s) => 'box now ' + s.now.toFixed(2) + ', ring 1 s ahead ' + s.lead.toFixed(2) + '; while on the target: box ' + s.onNow.toFixed(2) + ' (90%: ' + s.onNow90.toFixed(2) + '), ring ' + s.onLead.toFixed(2) + ' (90%: ' + s.onLead90.toFixed(2) + '); box within 1 deg ' + Math.round(100 * s.under1) + '%, within 3 deg ' + Math.round(100 * s.under3) + '%; ring within 3 deg ' + Math.round(100 * s.leadUnder3) + '%';
console.log('\nOn the tuning flights. The first settings, q 0.05, tau 0.8, sigma 0.2: ' + fmt(ref));
console.log('The best five (degrees, all frames):');
grid.slice(0, 5).forEach((g) => console.log('  q ' + g.q + ', tau ' + g.tau + ', sigma ' + g.sigmaDeg + ': ' + fmt(g)));
const best = grid[0], tb = score(testSet, () => KalmanLead({ q: best.q, tau: best.tau, sigmaDeg: best.sigmaDeg })), t0 = score(testSet, () => KalmanLead(base));
console.log('\nOn the test flights (not used in choosing):');
const te = engineLead ? score(testSet, () => engineLead({})) : null; if (te) console.log('  VR Portal\'s path fit (VRE.lead, 2.96.0): ' + fmt(te));
console.log('  first settings: ' + fmt(t0));
console.log('  chosen settings (q ' + best.q + ', tau ' + best.tau + ', sigma ' + best.sigmaDeg + '): ' + fmt(tb));
fs.writeFileSync(path.join(path.dirname(process.argv[2]), 'tune-result.json'), JSON.stringify({ tuneSeeds, testSeeds, base, ref, best, testEngine: te, testBase: t0, testBest: tb, grid }, null, 1));
