// The motion finder (motion.js): things that moved, against a sky that did not. A trial beside VR Portal's speck
// finder (VRE.speck), with the same way of being asked and the same kind of answer, so the Bird tracker can use either.
//
// Each look, the camera's picture is shrunk to w small pixels across and turned to brightness. The last look's
// picture is turned by however much the head has turned since (the phone's motion sensor knows that), so that the
// sky, the trees and anything else still in the room line up again. Then a small pixel that has become clearly darker
// than the last picture was anywhere close by (its darkest within one small pixel, so an edge that lines up a little
// off does not count), where the last picture was plain there (no edge of a tree or a roof), has had something dark
// move into it. Such pixels, joined into small patches, are what moved.
// A dark thing that is followed with the head moves in the room, so it is found; a mark on the lens turns with the
// head, so it does not line up, but neither does it get darker than itself: it is not found.
//   const M = MotionFinder({ w: 320 })
//   M.look(source, nowMs, near, view)   source: a video or a canvas
//     view: { q, across, aspect }  q: the head's turn at this picture (a THREE.Quaternion, or {x,y,z,w}),
//           across: the camera's view from side to side, degrees; aspect: the picture's height over its width
//     near: { cx, cy } or nothing: where the tracker expects its target; a dark spot there is given even if it did
//           not move (a hovering drone the tracker already holds)
//   gives [{ name: 'drone?', score, x, y, w, h, cx, cy }] in parts of the picture, as the recogniser gives
//   M.ms: how long the last look took
(function (root) {
  'use strict';
  function MotionFinder(o) {
    o = o || {};
    const W = Math.max(32, Math.round(o.w || 320)), DARKER = o.darker || 20, EDGE = o.edge || 30, AREA_MAX = o.areaMax || 60, MAX = 8;
    const M = { looks: 0, ms: 0, found: 0 };
    let cv = null, g = null, H = 0, cur = null, prev = null, mask = null, stack = null, prevQ = null, prevView = null, prevT = 0;
    // ---- learning the lens's width and the camera's delay (o.headAt given in the view: the head's turn at any time) ----
    // Each time the head has turned more than 1.5 degrees between two looks, every pair of guesses (delay 0 to 150 ms in
    // steps of 10; width 90 to 124 degrees in steps of 2) is tried on up to 1,500 small pixels where the picture has an
    // edge (a treeline, a cloud's rim): the last picture is turned by the head's turn over that delay and the difference
    // in brightness is added to that pair's score. The pair with the lowest score, once 6 such looks have been seen, is used.
    const LAGS = [], ACROSS = []; for (let l = 0; l <= 150; l += 10) LAGS.push(l); for (let a = 90; a <= 124; a += 2) ACROSS.push(a);
    const CAL_MIN = 6, calScore = new Float64Array(LAGS.length * ACROSS.length), Cal = { pairs: 0, lag: 0, across: 0 }; M.cal = Cal;
    // o.cal: what was learnt before (the phone keeps it): used from the first look, and still refined (it starts with the weight of CAL_MIN looks)
    if (o.cal && o.cal.pairs >= CAL_MIN && LAGS.indexOf(o.cal.lag) >= 0 && ACROSS.indexOf(o.cal.across) >= 0) { Cal.pairs = CAL_MIN; Cal.lag = o.cal.lag; Cal.across = o.cal.across; calScore.fill(30); calScore[LAGS.indexOf(o.cal.lag) * ACROSS.length + ACROSS.indexOf(o.cal.across)] = 0; }
    const samp = new Int32Array(1500);
    const bil = (img, x, y) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0, i = y0 * W + x0; return img[i] * (1 - fx) * (1 - fy) + img[i + 1] * fx * (1 - fy) + img[i + W] * (1 - fx) * fy + img[i + W + 1] * fx * fy; };
    const angleOf = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w)));
    function calibrate(v, nowMs, asp) {
      if (angleOf(v.headAt(nowMs - 60), v.headAt(prevT - 60)) < 1.5 * Math.PI / 180) return;
      let n = 0; for (let y = 2; y < H - 2 && n < samp.length; y += 1) for (let x = 2 + (y & 1); x < W - 2 && n < samp.length; x += 2) { const i = y * W + x, gx = cur[i + 1] - cur[i - 1], gy = cur[i + W] - cur[i - W]; if (gx * gx + gy * gy > 400) samp[n++] = i; }
      if (n < 150) return; /* (a plain sky: nothing to line up) */
      for (let li = 0; li < LAGS.length; li++) { const qc = v.headAt(nowMs - LAGS[li]), qp = v.headAt(prevT - LAGS[li]), R = rot(qc, qp);
        for (let ai = 0; ai < ACROSS.length; ai++) { const kk = 2 * Math.tan((ACROSS[ai] * Math.PI) / 360); let sum = 0, cnt = 0;
          for (let s2 = 0; s2 < n; s2++) { const i = samp[s2], x = i % W, y = (i / W) | 0, rx = ((x + 0.5) / W - 0.5) * kk, ry = (0.5 - (y + 0.5) / H) * kk * asp;
            const ax = R[0] * rx + R[1] * ry - R[2], ay = R[3] * rx + R[4] * ry - R[5], az = R[6] * rx + R[7] * ry - R[8]; if (az > -1e-3) continue;
            const px2 = (ax / -az / kk + 0.5) * W - 0.5, py2 = (0.5 - ay / -az / (kk * asp)) * H - 0.5; if (px2 < 0 || py2 < 0 || px2 >= W - 1 || py2 >= H - 1) continue;
            sum += Math.abs(cur[i] - bil(prev, px2, py2)); cnt++; }
          calScore[li * ACROSS.length + ai] += cnt > n / 2 ? sum / cnt : 60; } }
      Cal.pairs++; let best = 0; for (let c = 1; c < calScore.length; c++) if (calScore[c] < calScore[best]) best = c;
      Cal.lag = LAGS[Math.floor(best / ACROSS.length)]; Cal.across = ACROSS[best % ACROSS.length];
    }
    const out = [];
    const fit = (sw, sh) => { const h = Math.max(8, Math.round((W * sh) / sw)); if (cv && h === H) return; if (!cv) { cv = document.createElement('canvas'); cv.width = W; g = cv.getContext('2d', { willReadFrequently: true }); }
      H = h; cv.height = H; cur = new Uint8Array(W * H); prev = new Uint8Array(W * H); mask = new Uint8Array(W * H); stack = new Int32Array(W * H); prevQ = null; };
    // the rotation from this picture's camera to the last one's, as a 3 by 3 matrix: R = inverse(prevQ) * q
    const rot = (q, p) => { // quaternions as {x,y,z,w}
      const iw = p.w, ix = -p.x, iy = -p.y, iz = -p.z; // the inverse of a unit quaternion
      const w = iw * q.w - ix * q.x - iy * q.y - iz * q.z, x = iw * q.x + ix * q.w + iy * q.z - iz * q.y, y = iw * q.y - ix * q.z + iy * q.w + iz * q.x, z = iw * q.z + ix * q.y - iy * q.x + iz * q.w;
      return [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)];
    };
    M.look = (source, nowMs, near, view) => {
      const t0 = performance.now(); out.length = 0; M.looks++;
      const sw = (source && (source.videoWidth || source.width)) || 0, sh = (source && (source.videoHeight || source.height)) || 0;
      if (!(sw > 0 && sh > 0)) return out;
      fit(sw, sh); g.drawImage(source, 0, 0, W, H);
      const px = g.getImageData(0, 0, W, H).data;
      for (let i = 0, j = 0; i < W * H; i++, j += 4) cur[i] = (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8;
      const v = view || {}, asp = v.aspect || H / W, cp = (u) => ({ x: u.x, y: u.y, z: u.z, w: u.w });
      if (v.headAt && prevQ) calibrate(v, nowMs, asp); /* (the lens's width and the camera's delay, learnt from the pictures themselves) */
      const useCal = v.headAt && Cal.pairs >= CAL_MIN, lagNow = useCal ? Cal.lag : 0;
      const q = useCal ? cp(v.headAt(nowMs - lagNow)) : v.q ? cp(v.q) : { x: 0, y: 0, z: 0, w: 1 };
      const k = 2 * Math.tan(((useCal ? Cal.across : v.across || 100) * Math.PI) / 360);
      if (prevQ) {
        // each small pixel of this picture, looked for in the last picture: its ray, turned into the last camera, and put back on that picture
        const R = rot(q, useCal ? cp(v.headAt(prevT - lagNow)) : prevQ); let n = 0;
        mask.fill(0);
        for (let y = 1; y < H - 1; y++) {
          const ry = (0.5 - (y + 0.5) / H) * k * asp;
          for (let x = 1; x < W - 1; x++) {
            const rx = ((x + 0.5) / W - 0.5) * k, ax = R[0] * rx + R[1] * ry - R[2], ay = R[3] * rx + R[4] * ry - R[5], az = R[6] * rx + R[7] * ry - R[8];
            if (az > -1e-3) continue;
            const px2 = (ax / -az / k + 0.5) * W - 0.5, py2 = (0.5 - ay / -az / (k * asp)) * H - 0.5, ix = Math.round(px2), iy = Math.round(py2);
            if (ix < 1 || iy < 1 || ix >= W - 1 || iy >= H - 1) continue;
            let darkest = 255, brightest = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const p = prev[(iy + dy) * W + ix + dx]; if (p < darkest) darkest = p; if (p > brightest) brightest = p; }
            if (brightest - darkest > EDGE) continue; /* (the last picture had an edge here, a tree's tip or a roof: shrinking it at a slightly different angle changes it, so it is not trusted) */
            const i = y * W + x; if (darkest - cur[i] > DARKER) { mask[i] = 1; n++; }
          }
        }
        // the patches of small pixels that became darker
        if (n) for (let i0 = 0; i0 < W * H && out.length < MAX; i0++) {
          if (mask[i0] !== 1) continue;
          let sp = 0, a = 0, x1 = W, x2 = -1, y1 = H, y2 = -1, wx = 0, wy = 0, wt = 0; stack[sp++] = i0; mask[i0] = 2;
          while (sp) { const i = stack[--sp], x = i % W, y = (i / W) | 0, wgt = 255 - cur[i]; a++; wx += (x + 0.5) * wgt; wy += (y + 0.5) * wgt; wt += wgt; if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y;
            for (const d of [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1]) { const j = i + d; if (j >= 0 && j < W * H && mask[j] === 1) { mask[j] = 2; stack[sp++] = j; } } }
          if (a > AREA_MAX || wt <= 0) continue;
          const cx = wx / wt / W, cy = wy / wt / H, bw = Math.max(0.02, (x2 - x1 + 3) / W), bh = Math.max(0.02, (y2 - y1 + 3) / H);
          out.push({ name: 'drone?', score: Math.min(0.9, 0.45 + a * 0.03), x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh, cx, cy });
        }
      }
      // the one already followed: a dark spot where the tracker expects it is given even if it did not move
      if (near && near.cx >= 0 && near.cx <= 1 && !out.some((s) => Math.hypot((s.cx - near.cx) * W, (s.cy - near.cy) * H) < 6)) {
        // only a small dark spot with bright sky all round it: a treeline or a roof near where it was expected is not taken
        // (they are dark too, and once the tracker had slipped onto one, they kept it there)
        const nx = Math.round(near.cx * W), ny = Math.round(near.cy * H), vals = []; let best = 255, bx = -1, by = -1;
        for (let y = ny - 6; y <= ny + 6; y++) for (let x = nx - 6; x <= nx + 6; x++) { if (x < 0 || y < 0 || x >= W || y >= H) continue; const l = cur[y * W + x]; vals.push(l); if (l < best) { best = l; bx = x; by = y; } }
        if (vals.length > 100) { vals.sort((a, b) => a - b); const median = vals[vals.length >> 1], dark = vals.filter((l) => l < median - 25).length, edge = [ny - 6, ny + 6].some((y) => y >= 0 && y < H && [...Array(13)].some((_, i) => { const x = nx - 6 + i; return x >= 0 && x < W && cur[y * W + x] < median - 25; })) || [nx - 6, nx + 6].some((x) => x >= 0 && x < W && [...Array(13)].some((_, i) => { const y = ny - 6 + i; return y >= 0 && y < H && cur[y * W + x] < median - 25; }));
          if (median >= 100 && dark >= 1 && dark <= 12 && !edge && median - best > 25) { const cx = (bx + 0.5) / W, cy = (by + 0.5) / H; out.push({ name: 'drone?', score: 0.5, x: cx - 0.01, y: cy - 0.01, w: 0.02, h: 0.02, cx, cy }); } }
      }
      // keep this picture and the head's turn for the next look
      const t = prev; prev = cur; cur = t; prevQ = q; prevView = v; prevT = nowMs;
      M.found += out.length; M.ms = performance.now() - t0; M.last = { mask, W, H, list: out.slice() }; return out; /* (last: for drawing what was found, when checking by eye) */
    };
    return M;
  }
  root.MotionFinder = MotionFinder;
})(typeof window !== 'undefined' ? window : globalThis);
