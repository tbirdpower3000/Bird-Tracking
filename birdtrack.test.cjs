// Checks of the BirdTrack library on its own: no browser, no three.js, no VR Portal (node birdtrack.test.cjs).
// The pictures are made here as plain brightness numbers: a sky with a soft texture (so turning can be seen), a dark dot
// that flies across it, and a camera that turns; everything is known, so every answer can be checked.
'use strict';
const BT = require('./birdtrack.js');
const D = Math.PI / 180;
let bad = 0; const ok = (what, cond, got) => { console.log((cond ? 'ok   ' : 'FAIL ') + what + (got != null ? '  (' + got + ')' : '')); if (!cond) bad++; };
const qYaw = (deg) => ({ x: 0, y: Math.sin((deg * D) / 2), z: 0, w: Math.cos((deg * D) / 2) }); // turned left by deg (about the up axis)
const ang = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) / D;

// 1. the camera's turn between two moments
{ const h = BT.HeadHistory(); h.push(0, qYaw(0)); h.push(100, qYaw(10)); const q = h.at(50), yaw = 2 * Math.atan2(q.y, q.w) / D;
  ok('the head\'s turn halfway between 0 and 10 degrees is 5', Math.abs(yaw - 5) < 1e-6, yaw.toFixed(4)); }

// 2. a place in the picture to a direction and back, for a turned camera
{ const q = qYaw(30), d = BT.dirFromPic(0.7, 0.4, q, 100, 9 / 16), p = BT.picFromDir(d, q, 100, 9 / 16);
  ok('picture to direction and back again gives the same place', Math.hypot(p.cx - 0.7, p.cy - 0.4) < 1e-9, p.cx.toFixed(6) + ', ' + p.cy.toFixed(6));
  const mid = BT.dirFromPic(0.5, 0.5, q, 100, 9 / 16); ok('the middle of the picture of a camera turned 30 degrees left looks 30 degrees left', Math.abs(ang(mid, [-Math.sin(30 * D), 0, -Math.cos(30 * D)])) < 1e-6); }

// 3. the follower on a known path: a target crossing at 10 degrees a second, seen 4 times a second with 0.2 degrees of noise
{ const f = BT.Follower({ q: 0.005, tau: 4, sigmaDeg: 0.4 }); let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 - 0.5; };
  const at = (t) => { const a = (-20 + 10 * t) * D, e = 15 * D; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; };
  for (let t = 0; t <= 3; t += 0.25) { const d = at(t), n = [d[0] + rnd() * 0.007, d[1] + rnd() * 0.007, d[2]], l = Math.hypot(...n); f.see(t, n.map((v) => v / l), 1); }
  const now = ang(f.at(3.1), at(3.1)), ahead = ang(f.at(4.0), at(4.0)), v = f.vectors(3);
  ok('following a steady crossing: where it is now, within 0.3 degrees', now < 0.3, now.toFixed(3));
  ok('and where it will be in a second, within 1 degree', ahead < 1, ahead.toFixed(3));
  ok('its velocity vector reads about 9.7 degrees a second across (10 on the turning circle at 15 degrees up)', Math.abs(Math.hypot(v.velocity.across, v.velocity.up) - 10 * Math.cos(15 * D)) < 1, Math.hypot(v.velocity.across, v.velocity.up).toFixed(2)); }

// a sky seen by a camera: brightness from the direction (a soft texture that does not move), with a dark dot at a direction
const W0 = 640, H0 = 360, ACROSS = 104, DELAY = 60;
function picture(q, dot) {
  const k = 2 * Math.tan((ACROSS * D) / 2), data = new Uint8Array(W0 * H0);
  for (let y = 0; y < H0; y++) for (let x = 0; x < W0; x++) {
    const d = BT.dirFromPic((x + 0.5) / W0, (y + 0.5) / H0, q, ACROSS, H0 / W0), az = Math.atan2(d[0], -d[2]), el = Math.asin(d[1]);
    let l = 170 + 30 * Math.sin(az * 9) * Math.cos(el * 7) + 25 * Math.sin(az * 23 + el * 11) + (el < 0.02 ? -90 : 0); // (clouds, and a dark horizon below 1 degree)
    if (dot && ang(d, dot) < 0.45) l = 40;
    data[y * W0 + x] = Math.max(0, Math.min(255, l));
  }
  return { width: W0, height: H0, data };
}

// 4. the whole tracker: a camera turning left at about 15 degrees a second, unevenly, follows a dot crossing at 12 degrees a second; it is
// told the lens is 100 degrees wide and has no idea of the delay, and must learn both
{ const bt = BT.create({ across: 100, aspect: H0 / W0, delayMs: 0, learn: true });
  const dotAt = (t) => { const a = (-8 - 12 * t) * D, e = 18 * D; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; };
  const camAt = (t) => qYaw(5 + 15 * t + 6 * Math.sin(t * 5)); // (a head turns unevenly; at a steady speed the delay cannot be learnt at all: the turn between two pictures is then the same whatever the delay)
  const run = (tracker) => { let found = 0, afterLearnt = 0, foundAfter = 0, errs = [], targets = [];
    let hm = 0; // (the head's turn is given as it happens, 60 times a second, up to each picture's arrival)
    for (let ms = 250; ms <= 6000; ms += 250) {
      for (; hm <= ms; hm += 16) tracker.head(hm, camAt(hm / 1000));
      const tp = (ms - DELAY) / 1000, learnt = tracker.calibration.learnt; targets = tracker.frame(picture(camAt(tp), dotAt(tp)), ms);
      if (learnt) afterLearnt++; if (targets.length) { found++; if (learnt) foundAfter++; errs.push(ang(targets[0].dir, dotAt(ms / 1000))); }
    }
    errs.sort((a, b) => a - b); return { found, afterLearnt, foundAfter, errs, targets }; };
  const r1 = run(bt), c = bt.calibration, errs = r1.errs, targets = r1.targets;
  ok('it learns the lens: 104 degrees (within 2)', Math.abs(c.across - 104) <= 2, c.across);
  ok('and the delay: 60 ms (within 10)', Math.abs(c.delayMs - 60) <= 10, c.delayMs);
  ok('once it has learnt them, the dot is followed in at least 3 looks of 4 (3 sightings first to believe it)', r1.foundAfter >= 0.75 * r1.afterLearnt - 3, r1.foundAfter + ' of ' + r1.afterLearnt + ' looks after learning; ' + r1.found + ' of 24 in all');
  const bt2 = BT.create({ across: 100, aspect: H0 / W0, delayMs: 0, learn: true }); bt2.calibration = c; const r2 = run(bt2);
  ok('a tracker given what was learnt (as a phone keeps it) follows the dot in at least 20 of 24 looks', r2.found >= 20, r2.found + ' of 24');
  ok('the box is within 1 degree of the dot (median)', errs.length && errs[errs.length >> 1] < 1, errs.length ? errs[errs.length >> 1].toFixed(3) : '-');
  ok('only one target: the textured sky, turning, gives no false ones', targets.length === 1, targets.length);
  const p = bt.toPicture(targets[0].dir, 6000); ok('and its place in the picture now is inside the picture', p && p.cx > 0 && p.cx < 1 && p.cy > 0 && p.cy < 1, p && p.cx.toFixed(3) + ', ' + p.cy.toFixed(3)); }

// 5. no dot: a turning camera over the textured sky finds nothing
{ const bt = BT.create({ across: 104, aspect: H0 / W0, delayMs: 60, learn: false }); let any = 0;
  let hm = 0; for (let ms = 250; ms <= 3000; ms += 250) { for (; hm <= ms; hm += 16) bt.head(hm, qYaw(20 * hm / 1000)); any += bt.frame(picture(qYaw(20 * (ms - 60) / 1000), null), ms).length; }
  ok('a plain textured sky with the camera turning: no targets', any === 0, any); }

// 6, 7, 8 (BirdTrack 0.2.0): a tiny dot, a hovering dot, and a mark on the lens, in full-size pictures (1280 by 720)
function bigPicture(q, dot, dotR, lensMark) {
  const W1 = 1280, H1 = 720, data = new Uint8Array(W1 * H1);
  for (let y = 0; y < H1; y++) for (let x = 0; x < W1; x++) {
    const d = BT.dirFromPic((x + 0.5) / W1, (y + 0.5) / H1, q, ACROSS, H1 / W1), az = Math.atan2(d[0], -d[2]), el = Math.asin(d[1]);
    let l = 170 + 30 * Math.sin(az * 9) * Math.cos(el * 7) + 25 * Math.sin(az * 23 + el * 11) + (el < 0.02 ? -90 : 0);
    if (dot && ang(d, dot) < dotR) l = 40;
    if (lensMark && Math.hypot(x - 900, y - 200) < 4) l = 50; // (a mark on the lens: the same place in every picture)
    data[y * W1 + x] = Math.max(0, Math.min(255, l));
  }
  return { width: W1, height: H1, data };
}
function play(opts, dotAt, dotR, lensMark, camAt, secs) {
  const bt = BT.create(Object.assign({ across: ACROSS, aspect: 9 / 16, delayMs: DELAY, learn: false }, opts)); let hm = 0, found = 0, errs = [], ids = new Set(), last = [];
  for (let ms = 250; ms <= secs * 1000; ms += 250) { for (; hm <= ms; hm += 16) bt.head(hm, camAt(hm / 1000));
    const tp = (ms - DELAY) / 1000; last = bt.frame(bigPicture(camAt(tp), dotAt ? dotAt(tp) : null, dotR, lensMark), ms);
    last.forEach((t) => ids.add(t.id)); if (dotAt && last.length) { found++; errs.push(ang(last[0].dir, dotAt(ms / 1000))); } }
  errs.sort((a, b) => a - b); return { found, med: errs.length ? errs[errs.length >> 1] : null, ids: ids.size, last: last.length };
}
const camTurn = (t) => qYaw(5 + 12 * t + 5 * Math.sin(t * 4));
{ // a dot 3 pixels across (0.24 degrees) crossing at 10 degrees a second
  const tiny = (t) => { const a = (-6 - 10 * t) * D, e = 16 * D; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; };
  const fine = play({}, tiny, 0.12, false, camTurn, 4), coarse = play({ width: 320, faintSightings: false, stills: false, spots: false }, tiny, 0.12, false, camTurn, 4); /* (the dot's radius in degrees) */
  ok('a dot 3 pixels across is followed with the picture at 640 (0.2.0)', fine.found >= 8, fine.found + ' of 16 looks, error ' + (fine.med == null ? '-' : fine.med.toFixed(2)));
  ok('and was not, at 320 without faint sightings (as 0.1.0)', coarse.found <= 2, coarse.found + ' of 16'); }
{ // a dot that stays put in the sky (hovering) while the camera turns
  const hover = () => { const a = -12 * D, e = 14 * D; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; };
  const r = play({}, hover, 0.3, false, (t) => qYaw(-4 + 10 * Math.sin(t * 1.5)), 5), r0 = play({ stills: false, spots: false }, hover, 0.3, false, (t) => qYaw(-4 + 10 * Math.sin(t * 1.5)), 5);
  ok('a hovering dot is found and followed once the head has turned', r.found >= 8 && r.med < 0.5, r.found + ' of 20 looks, error ' + (r.med == null ? '-' : r.med.toFixed(2)));
  ok('and was never found without the still-things rule', r0.found === 0, r0.found); }
{ // a mark on the lens (and no dot): the camera turns; the mark never becomes a target
  const r = play({}, null, 0, true, camTurn, 4);
  ok('a mark on the lens never becomes a target', r.ids === 0, r.ids + ' targets'); }

// 9, 10 (BirdTrack 0.3.0): matching. A fast dot is picked up from a standing start; two dots that cross keep their names.
function twoDots(q, dots) { const W1 = 640, H1 = 360, data = new Uint8Array(W1 * H1);
  for (let y = 0; y < H1; y++) for (let x = 0; x < W1; x++) { const d = BT.dirFromPic((x + 0.5) / W1, (y + 0.5) / H1, q, ACROSS, H1 / W1), az = Math.atan2(d[0], -d[2]), el = Math.asin(d[1]);
    let l = 170 + 30 * Math.sin(az * 9) * Math.cos(el * 7) + 25 * Math.sin(az * 23 + el * 11); dots.forEach((dt) => { if (ang(d, dt) < 0.45) l = 40; }); data[y * W1 + x] = Math.max(0, Math.min(255, l)); }
  return { width: W1, height: H1, data }; }
const sky = (azDeg, elDeg) => { const a = azDeg * D, e = elDeg * D; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; };
{ const cam = (t) => qYaw(10 - 6 * t + 2 * Math.sin(t * 3)), fast = (t) => sky(-35 + 30 * t, 20);
  const bt = BT.create({ across: ACROSS, aspect: 9 / 16, delayMs: DELAY, learn: false }); let hm = 0, found = 0, errs = [];
  for (let ms = 250; ms <= 2250; ms += 250) { for (; hm <= ms; hm += 16) bt.head(hm, cam(hm / 1000)); const tp = (ms - DELAY) / 1000, tg = bt.frame(twoDots(cam(tp), [fast(tp)]), ms); if (tg.length) { found++; errs.push(ang(tg[0].dir, fast(ms / 1000))); } }
  ok('a dot crossing at 30 degrees a second (7.5 between looks) is picked up and followed', found >= 5 && errs.every((e) => e < 1.5), found + ' of 9 looks, worst ' + (errs.length ? Math.max(...errs).toFixed(2) : '-')); }
{ const cam = (t) => qYaw(-2 * Math.sin(t * 2)), A = (t) => sky(-14 + 8 * t, 16 + 2 * t), B2 = (t) => sky(14 - 8 * t, 24 - 2 * t); // (they cross at 1.75 s, 2 degrees apart in height)
  const bt = BT.create({ across: ACROSS, aspect: 9 / 16, delayMs: DELAY, learn: false }); let hm = 0, idA = null, idB = null, swaps = 0, both = 0;
  for (let ms = 250; ms <= 3500; ms += 250) { for (; hm <= ms; hm += 16) bt.head(hm, cam(hm / 1000)); const tp = (ms - DELAY) / 1000, tg = bt.frame(twoDots(cam(tp), [A(tp), B2(tp)]), ms), t = ms / 1000;
    if (tg.length === 2) { both++; const near = (f) => tg.reduce((b, x) => (ang(x.dir, f(t)) < ang(b.dir, f(t)) ? x : b)); const a = near(A).id, b = near(B2).id;
      if (idA == null) { idA = a; idB = b; } else if (a !== idA || b !== idB) swaps++; } }
  ok('two dots that cross keep their own names', both >= 6 && swaps === 0 && idA !== idB, both + ' looks with both, ' + swaps + ' swaps'); }

// 11, 12, 13 (BirdTrack 0.4.0): several methods at once
{ const cam = (t) => qYaw(4 + 8 * t + 3 * Math.sin(t * 3)), dot = (t) => sky(-10 + 12 * t, 18), aspect = 9 / 16;
  const run = (withPicture, withNames) => { const bt = BT.create({ across: ACROSS, aspect, delayMs: DELAY, learn: false }); let hm = 0, last = [];
    for (let ms = 250; ms <= 3000; ms += 250) { for (; hm <= ms; hm += 16) bt.head(hm, cam(hm / 1000)); const tp = (ms - DELAY) / 1000, p = BT.picFromDir(dot(tp), cam(tp), ACROSS, aspect);
      const extra = withNames ? [{ cx: p.cx, cy: p.cy, w: 0.015, h: 0.015, score: 0.7, name: 'bird' }] : null;
      last = bt.frame(twoDots(cam(tp), withPicture ? [dot(tp)] : []), ms, extra); }
    return { last, err: last.length ? ang(last[0].dir, dot(3)) : null }; };
  const a = run(true, false), b = run(true, true), c = run(false, true);
  ok('a dot seen by the motion finder and the spot finder: one target, seen by both', a.last.length === 1 && a.last[0].methods.motion > 0 && a.last[0].methods.spots > 0, a.last.length && JSON.stringify(a.last[0].methods));
  ok('with an outside recogniser calling it a bird: the target is named bird, seen by all three', b.last.length === 1 && b.last[0].name === 'bird' && b.last[0].methods.external > 0, b.last.length && b.last[0].name + ' ' + JSON.stringify(b.last[0].methods));
  ok('with only the outside recogniser boxes (nothing in the picture): still one target, followed within 1 degree', c.last.length === 1 && c.err < 1, c.last.length + ' targets, error ' + (c.err == null ? '-' : c.err.toFixed(2))); }

// a sky with clouds that have sharp rims (the edges that show a turn that is a little off), and a dot
function cloudy(q, dt) { const W1 = 640, H1 = 360, data = new Uint8Array(W1 * H1);
  for (let y = 0; y < H1; y++) for (let x = 0; x < W1; x++) { const d = BT.dirFromPic((x + 0.5) / W1, (y + 0.5) / H1, q, ACROSS, H1 / W1), az = Math.atan2(d[0], -d[2]), el = Math.asin(d[1]);
    let l = 150 + 20 * Math.sin(az * 5 + el * 3); if (Math.sin(az * 11) * Math.cos(el * 9) + 0.4 * Math.sin(az * 29 + el * 17) > 0.55) l += 60; if (dt && ang(d, dt) < 0.45) l = 40; data[y * W1 + x] = Math.max(0, Math.min(255, l)); }
  return { width: W1, height: H1, data }; }
// 14 (BirdTrack 0.5.0): the turn put right from the pictures. The camera turns over a textured sky with a dot crossing it, and
// the motion sensor's turn is a little off at each reading (a wandering error up to about half a degree, as a reading stamped
// a few milliseconds off while the head turns would be). Without the correction the sky's texture does not line up.
{ const cam = (t) => qYaw(4 + 14 * t + 5 * Math.sin(t * 3)), dot = (t) => sky(-8 + 10 * t, 18);
  const run = (refine) => { const bt = BT.create({ across: ACROSS, aspect: 9 / 16, delayMs: DELAY, learn: false, refine }); let hm = 0, found = 0, errs = [], raw = 0, others = 0; let s2 = 11; const rnd = () => { s2 = (s2 * 16807) % 2147483647; return s2 / 2147483647 - 0.5; }; let e = 0;
    for (let ms = 250; ms <= 4000; ms += 250) { for (; hm <= ms; hm += 16) { e += rnd() * 0.25; e *= 0.9; const q = cam(hm / 1000), er = qYaw(e); bt.head(hm, { x: q.x * er.w + q.w * er.x, y: q.y * er.w + q.w * er.y, z: q.z * er.w, w: q.w * er.w - q.y * er.y }); }
      const tp = (ms - DELAY) / 1000, tg = bt.frame(cloudy(cam(tp), dot(tp)), ms);
      bt.rawSightings.forEach((r) => { raw++; if (ang(r.dir, dot(tp)) > 1.5) others++; });
      if (tg.length) { found++; errs.push(ang(tg[0].dir, dot(ms / 1000))); } }
    errs.sort((a, b) => a - b); return { found, med: errs.length ? +errs[errs.length >> 1].toFixed(2) : null, others, fix: bt.turnFix }; };
  const off = run(false), on = run(true);
  ok('with the sensor a little off: the correction is used, the sky no longer gives false sightings (fewer than a quarter of before), and the dot is still followed in most looks', on.fix.used > 0 && on.others * 4 <= Math.max(4, off.others) && on.found >= 10, 'off ' + JSON.stringify(off) + ' on ' + JSON.stringify(on)); }
{ const bt = BT.create({ across: ACROSS, aspect: 9 / 16, delayMs: DELAY, learn: false }); let hm = 0; const cam = (t) => qYaw(4 + 14 * t);
  for (let ms = 250; ms <= 2000; ms += 250) { for (; hm <= ms; hm += 16) bt.head(hm, cam(hm / 1000)); bt.frame(twoDots(cam((ms - DELAY) / 1000), []), ms); }
  const f = bt.turnFix; ok('with the sensor exact, the correction stays out of the way (no correction, or under a tenth of a degree)', f.used === 0 || Math.hypot(f.across, f.up) < 0.1, JSON.stringify(f)); }

// 15 (BirdTrack 0.6.0): the background-worker form gives the same targets as the plain tracker. Node has no Web Worker, so a
// stand-in runs the worker's code in this process and passes messages between them later, copied, as a browser does.
class FakeWorker { constructor(text) { const outer = this, inner = { postMessage: (m) => setImmediate(() => outer.onmessage && outer.onmessage({ data: structuredClone(m) })), onmessage: null };
    this.inner = inner; new Function('self', text)(inner); }
  postMessage(m) { setImmediate(() => this.inner.onmessage && this.inner.onmessage({ data: structuredClone(m) })); } terminate() {} }
(async () => {
  const cam = (t) => qYaw(4 + 10 * t + 4 * Math.sin(t * 3)), dot = (t) => sky(-10 + 12 * t, 18), opts = { across: ACROSS, aspect: 9 / 16, delayMs: DELAY, learn: false };
  const a = BT.create(opts), b = BT.worker(Object.assign({ Worker: FakeWorker }, opts)); let hm = 0, worst = 0, both = 0, returnsAtOnce = true;
  for (let ms = 250; ms <= 3500; ms += 250) { for (; hm <= ms; hm += 16) { a.head(hm, cam(hm / 1000)); b.head(hm, cam(hm / 1000)); }
    const p = twoDots(cam((ms - DELAY) / 1000), [dot((ms - DELAY) / 1000)]); a.frame(p, ms); const r = b.frame(p, ms); if (r && typeof r.then === 'function') returnsAtOnce = false; await b.idle();
    const ta = a.targets(ms + 40), tb = b.targets(ms + 40); if (ta.length && tb.length) { both++; worst = Math.max(worst, ang(ta[0].dir, tb[0].dir), ang(ta[0].ahead, tb[0].ahead)); } else if (ta.length !== tb.length) worst = 99; }
  ok('the worker form: frame returns at once, and once each look is done its targets are the same as the plain tracker (now and a second ahead, within a thousandth of a degree)', b.inWorker && returnsAtOnce && both >= 8 && worst < 0.001, both + ' looks compared, worst ' + worst.toExponential(1));
  const c = BT.worker(Object.assign({ Worker: FakeWorker }, opts)); hm = 0; for (; hm <= 300; hm += 16) c.head(hm, cam(hm / 1000)); c.frame(twoDots(cam(0.2), []), 250); c.frame(twoDots(cam(0.25), []), 300); await c.idle();
  ok('a picture that comes while a look is still being worked out is let go, not queued', c.skipped === 1, c.skipped);
  const d = BT.worker(Object.assign({ Worker: null }, opts)); ok('with no worker to be had, it is the plain tracker', d.inWorker === false && typeof d.frame === 'function');
  console.log(bad ? bad + ' FAILED' : 'all passed'); process.exit(bad ? 1 : 0);
})();
