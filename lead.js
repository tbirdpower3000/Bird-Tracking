// A path-follower on trial (lead.js): the target as a centre point with two vectors starting from it, one for how it is
// moving (velocity) and one for how that is changing (acceleration), kept by a Kalman filter. The same way of being
// asked as VR Portal's VRE.lead, so the Bird tracker can use either (B.k = KalmanLead()).
//
// The sky round the target is laid flat (a gnomonic projection about a direction near it, on which a straight flight
// stays a straight line). On it, each of the two coordinates has three numbers: where the centre is, its velocity and
// its acceleration. Each sighting is the centre of the object as seen. Between sightings the three are carried forward
// (the centre moves by the velocity, the velocity by the acceleration). At each sighting they are pulled toward what was
// seen, by as much as the filter judges the sighting more trustworthy than its own carrying-forward. Changes in
// acceleration are allowed at a set strength (q, the "jerk" noise); the sighting is trusted to about 0.2 degrees.
// Looking ahead (at), the acceleration fades with a time constant tau, so a turn is not carried on for ever.
//   const k = KalmanLead({ q, sigmaDeg, tau })
//   k.see(t, dir, wide, score)    a sighting: time in seconds, the unit vector to its centre, its width (radians), how sure
//   k.at(t, out)                  where its centre is judged to be at t (a unit vector)
//   k.speed, k.turning (degrees a second, and a second per second), k.nearer, k.sure, k.age(t), k.n, k.past(), k.wide(), k.clear()
//   k.vectors(t)                  { centre, velocity, acceleration } at t, as directions and degrees a second (to draw them)
(function (root) {
  'use strict';
  function KalmanLead(o) {
    o = o || {};
    const THREE = root.THREE, D = Math.PI / 180;
    const Q = o.q != null ? o.q : 0.05, SIG = (o.sigmaDeg != null ? o.sigmaDeg : 0.2) * D, TAU = o.tau || 0.8, RECENTRE = Math.tan(20 * D);
    const K = { n: 0, speed: 0, turning: 0, nearer: 0, sure: 0, last: -1e9 };
    const r0 = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), tmp = new THREE.Vector3();
    let X = null, P = null, tLast = 0; // X: [u, du, ddu, v, dv, ddv]; P: two 3x3 covariances
    const past = [], wides = [];
    let innovSum = 0, scoreSum = 0;
    const basis = (dir) => { r0.copy(dir).normalize(); e1.set(0, 1, 0).cross(r0); if (e1.lengthSq() < 1e-6) e1.set(1, 0, 0); e1.normalize(); e2.copy(r0).cross(e1).normalize(); };
    const flat = (dir) => { const c = dir.dot(r0); if (c < 1e-3) return null; return [dir.dot(e1) / c, dir.dot(e2) / c]; };
    const round = (u, v, out) => out.copy(r0).addScaledVector(e1, u).addScaledVector(e2, v).normalize();
    // carrying one coordinate (p, v, a) and its 3x3 covariance forward by dt, with white jerk of strength Q
    const predict = (x, Pm, dt) => {
      const xn = [x[0] + x[1] * dt + 0.5 * x[2] * dt * dt, x[1] + x[2] * dt, x[2]];
      const F = [[1, dt, dt * dt / 2], [0, 1, dt], [0, 0, 1]], d2 = dt * dt, d3 = d2 * dt, d4 = d3 * dt, d5 = d4 * dt;
      const Qm = [[d5 / 20, d4 / 8, d3 / 6], [d4 / 8, d3 / 3, d2 / 2], [d3 / 6, d2 / 2, dt]].map((row) => row.map((v) => v * Q));
      const FP = F.map((row) => [0, 1, 2].map((j) => row[0] * Pm[0][j] + row[1] * Pm[1][j] + row[2] * Pm[2][j]));
      const Pn = FP.map((row) => [0, 1, 2].map((j) => row[0] * F[j][0] + row[1] * F[j][1] + row[2] * F[j][2]));
      return [xn, Pn.map((row, i) => row.map((v, j) => v + Qm[i][j]))];
    };
    const update = (x, Pm, z, R) => { const S = Pm[0][0] + R, Kg = [Pm[0][0] / S, Pm[1][0] / S, Pm[2][0] / S], y = z - x[0];
      const xn = [x[0] + Kg[0] * y, x[1] + Kg[1] * y, x[2] + Kg[2] * y], Pn = Pm.map((row, i) => row.map((v, j) => v - Kg[i] * Pm[0][j])); return [xn, Pn, y]; };
    const fresh = (z) => [[z, 0, 0], [[SIG * SIG, 0, 0], [0, (40 * D) ** 2, 0], [0, 0, (40 * D) ** 2]]];
    K.see = (t, dir, wide, score) => {
      if (K.n && t <= K.last) return K;
      const d = dir.clone().normalize(), w = score == null ? 1 : score, R = (SIG * SIG) / Math.max(0.2, w);
      if (!X) { basis(d); const a = fresh(0), b = fresh(0); X = [a[0], b[0]]; P = [a[1], b[1]]; tLast = t; }
      else {
        const dt = Math.max(1e-3, t - tLast);
        // keep the flat sky centred near the target: past 20 degrees, lay it flat again about where it is now
        const cur = round(X[0][0], X[1][0], new THREE.Vector3());
        if (Math.hypot(X[0][0], X[1][0]) > RECENTRE) { const ahead = round(X[0][0] + X[0][1] * 0.1, X[1][0] + X[1][1] * 0.1, new THREE.Vector3()); basis(cur); const fa = flat(ahead) || [0, 0];
          X = [[0, fa[0] / 0.1, X[0][2]], [0, fa[1] / 0.1, X[1][2]]]; }
        const pu = predict(X[0], P[0], dt), pv = predict(X[1], P[1], dt), z = flat(d);
        if (!z) { const a = fresh(0), b = fresh(0); basis(d); X = [a[0], b[0]]; P = [a[1], b[1]]; }
        else { const uu = update(pu[0], pu[1], z[0], R), vv = update(pv[0], pv[1], z[1], R); X = [uu[0], vv[0]]; P = [uu[1], vv[1]]; innovSum = 0.8 * innovSum + 0.2 * Math.hypot(uu[2], vv[2]); }
        tLast = t;
      }
      K.n++; K.last = t; past.push(d); if (past.length > 10) past.shift(); wides.push([t, wide || 0]); if (wides.length > 10) wides.shift();
      scoreSum = 0.8 * scoreSum + 0.2 * w;
      K.speed = Math.hypot(X[0][1], X[1][1]) / D; K.turning = Math.hypot(X[0][2], X[1][2]) / D;
      if (wides.length >= 3) { const n = wides.length, mt = wides.reduce((s, q) => s + q[0], 0) / n, mw = wides.reduce((s, q) => s + q[1], 0) / n; let sxy = 0, sxx = 0; wides.forEach((q) => { sxy += (q[0] - mt) * (q[1] - mw); sxx += (q[0] - mt) ** 2; }); K.nearer = mw > 1e-6 && sxx > 0 ? sxy / sxx / mw : 0; }
      K.sure = Math.max(0, Math.min(1, (Math.min(K.n, 6) / 6) * Math.min(1, scoreSum / 0.8) / (1 + innovSum / D / 2)));
      return K;
    };
    // where the centre is at t: carried along the velocity, and along the acceleration as it fades (time constant TAU)
    const along = (x, s) => { const a = x[2], fade = s > 0 ? TAU * TAU * (s / TAU - 1 + Math.exp(-s / TAU)) : 0.5 * s * s; return x[0] + x[1] * s + a * fade; };
    K.at = (t, out) => { out = out || new THREE.Vector3(); if (!X) return out.set(0, 0, -1); const s = Math.max(-1.5, Math.min(4, t - tLast)); return round(along(X[0], s), along(X[1], s), out); };
    K.vectors = (t) => { if (!X) return null; const s = Math.max(0, t - tLast), c = K.at(t); const vu = X[0][1] + X[0][2] * TAU * (1 - Math.exp(-s / TAU)), vv = X[1][1] + X[1][2] * TAU * (1 - Math.exp(-s / TAU));
      return { centre: c, velocity: { across: vu / D, up: vv / D }, acceleration: { across: X[0][2] * Math.exp(-s / TAU) / D, up: X[1][2] * Math.exp(-s / TAU) / D } }; };
    K.age = (t) => t - K.last;
    K.past = () => past.slice();
    K.wide = () => (wides.length ? wides[wides.length - 1][1] : 0);
    K.clear = () => { X = null; P = null; K.n = 0; K.last = -1e9; past.length = 0; wides.length = 0; innovSum = 0; scoreSum = 0; K.speed = K.turning = K.nearer = K.sure = 0; };
    return K;
  }
  root.KalmanLead = KalmanLead;
})(typeof window !== 'undefined' ? window : globalThis);
