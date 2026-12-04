// Training pictures with labels (dataset.js). Each picture is a 640 by 640 part of the phone camera's full-size picture
// (1280 by 720, 108 degrees across: an iPhone 15 Pro's ultra-wide camera), with zero, one or a few things in the sky and
// a label for each: what it is and the box round it, worked out exactly from the shape's own corners (nothing is
// marked by hand). Everything that changes from picture to picture is drawn at random from a seed, so the same seed
// makes the same pictures again.
//   const DS = BirdData.maker({ THREE, renderer, scene, cam, world, models: TargetModels, spec })
//   DS.sample(i, seed, { draw }) -> { jpg (a data URL), labels: [[class, cx, cy, w, h]] in parts of 640, meta }
//   DS.classes  the class names, in their order (YOLO's data.yaml takes them in this order)
// What varies: the kind of thing and its colour and size (0.9 to 1.2 times), its distance (so that it is 2 to 90
// pixels across, evenly on a log scale), where in the sky (2 to 70 degrees up), which way it faces and leans, a bird's
// wings, the sky (clear, deep blue, overcast, hazy, sunset) and the sun, the camera's grain and focus, and where in the
// picture it falls. About one picture in twelve has nothing in it; about one in four has a bird or two as well.
(function (root) {
  'use strict';
  const CLASSES = ['quadcopter', 'cross-wing drone', 'delta-wing drone', 'bird'];
  const OF = { mini: 0, mavic: 0, lancet: 1, shahed: 2, pigeon: 3, crow: 3, gull: 3 };
  const COLOURS = { quad: ['#3a3d42', '#55585d', '#d8dadc', '#9a9ea3'], lancet: ['#6d7360', '#3b3e36', '#8d8f87'], delta: ['#2b2d30', '#111214', '#8a8d91', '#5e6650'], bird: [null] };
  function maker(ctx) {
    const { THREE, renderer, scene, cam, world, models, spec } = ctx, D = Math.PI / 180, W = 1280, H = 720, S = 640;
    const EYE = new THREE.Vector3(0, 1.6, 0), across = (spec.phone.across || 108) * D;
    const pic = document.createElement('canvas'); pic.width = W; pic.height = H; const pg = pic.getContext('2d', { willReadFrequently: true });
    const crop = document.createElement('canvas'); crop.width = crop.height = S; const cg = crop.getContext('2d');
    const pool = {}; // one model for each kind and colour (and a second, for a bird that is there as well)
    const modelOf = (id, colour, k) => { const key = id + '|' + colour + '|' + (k || 0); if (!pool[key]) { const t = Object.assign({}, spec.targets[id]); if (colour) t.colour = colour; pool[key] = models.build(THREE, t); pool[key].group.visible = false; scene.add(pool[key].group); } return pool[key]; };
    const v = new THREE.Vector3(), up = new THREE.Vector3(), fwd = new THREE.Vector3();
    // the box round a model as drawn: every corner of its shapes put on the picture
    const boxOf = (m) => { m.group.updateMatrixWorld(true); let x1 = 1e9, y1 = 1e9, x2 = -1e9, y2 = -1e9, ok = false;
      m.group.traverse((o) => { if (!o.isMesh || !o.visible) return; const pa = o.geometry.attributes.position; for (let i = 0; i < pa.count; i++) { v.fromBufferAttribute(pa, i).applyMatrix4(o.matrixWorld).project(cam); if (v.z > 1) continue; ok = true; const x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H; if (x < x1) x1 = x; if (x > x2) x2 = x; if (y < y1) y1 = y; if (y > y2) y2 = y; } });
      return ok ? [x1, y1, x2, y2] : null; };
    // put a model at a place, facing a way, leaning, wings at some point of their beat
    const place = (m, p, r) => { const head = r() * Math.PI * 2, climb = (r() - 0.5) * 20 * D, bank = (r() - 0.5) * 50 * D;
      fwd.set(-Math.sin(head) * Math.cos(climb), Math.sin(climb), -Math.cos(head) * Math.cos(climb));
      up.set(0, 1, 0).addScaledVector(fwd, -fwd.y).normalize().applyAxisAngle(fwd, bank);
      m.pose({ p: [p.x, p.y, p.z], up: [up.x, up.y, up.z], fwd: [fwd.x, fwd.y, fwd.z], flap: r() * Math.PI * 2, flapping: r() < 0.75 }); m.group.visible = true; };
    const pickId = (r) => { const u = r(); return u < 0.15 ? 'mini' : u < 0.3 ? 'mavic' : u < 0.5 ? 'lancet' : u < 0.7 ? 'shahed' : u < 0.8 ? 'pigeon' : u < 0.9 ? 'crow' : 'gull'; };
    const kindOf = (id) => (OF[id] === 0 ? 'quad' : OF[id] === 1 ? 'lancet' : OF[id] === 2 ? 'delta' : 'bird');
    function sample(i, seed, o) {
      o = o || {}; const r = BirdWorld.rng(((seed || 1) * 100003 + i * 7919) >>> 0); r(); r();
      Object.values(pool).forEach((m) => (m.group.visible = false));
      const kinds = world.kinds, skyKind = kinds[Math.floor(r() * kinds.length)]; world.setSky(skyKind, 1 + Math.floor(r() * 1e6)); world.setLight(0.55 + r() * 0.75, 1 + Math.floor(r() * 1e6));
      const things = [], empty = r() < 0.08;
      // the main thing: its size on the picture first (2 to 90 pixels, even on a log scale), then the distance that gives it
      const az = r() * Math.PI * 2, el = (2 + r() * 68) * D, aim = new THREE.Vector3(-Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
      if (!empty) {
        const id = pickId(r), t = spec.targets[id], cols = COLOURS[kindOf(id)], colour = cols[Math.floor(r() * cols.length)], scale = 0.9 + r() * 0.3, m = modelOf(id, colour);
        m.group.scale.setScalar(scale);
        const size = Math.max(t.span, t.length || 0) * scale, px = Math.exp(Math.log(2) + r() * (Math.log(90) - Math.log(2))), dist = Math.max(3, Math.min(1800, size / (px * across / W))); /* (nearer than the clouds, at 2000 m) */
        const p = EYE.clone().addScaledVector(aim, dist); if (p.y < 2) p.y = 2;
        place(m, p, r); things.push({ id, cls: OF[id], m, dist: +dist.toFixed(1) });
      }
      // the camera: turned toward it, not straight at it, and tilted a little, as a head is
      cam.position.copy(EYE); const camYaw = Math.atan2(-aim.x, -aim.z) + (r() - 0.5) * 50 * D, camPitch = Math.asin(aim.y) + (r() - 0.5) * 30 * D;
      cam.quaternion.setFromEuler(new THREE.Euler(Math.max(-0.2, camPitch), camYaw, (r() - 0.5) * 10 * D, 'YXZ')); cam.updateMatrixWorld(true);
      // a bird or two as well, now and then, somewhere in the camera's view
      if (r() < 0.25) for (let k = 0, n = 1 + Math.floor(r() * 2); k < n; k++) {
        const bid = ['pigeon', 'crow', 'gull'][Math.floor(r() * 3)], m = modelOf(bid, null, k + 1); m.group.scale.setScalar(0.9 + r() * 0.3);
        const dist = 8 + r() * 150; v.set((r() - 0.5) * 1.6, (r() - 0.2) * 0.9, 0.5).unproject(cam).sub(EYE).normalize(); const p = EYE.clone().addScaledVector(v, dist); if (p.y < 3) continue;
        place(m, p, r); things.push({ id: bid, cls: 3, m, dist: +dist.toFixed(1) });
      }
      renderer.render(scene, cam); pg.filter = r() < 0.3 ? 'blur(' + (0.3 + r() * 0.5).toFixed(2) + 'px)' : 'none'; pg.drawImage(renderer.domElement, 0, 0); pg.filter = 'none';
      const grain = r() * 6; if (grain > 0.5) { const im = pg.getImageData(0, 0, W, H), d = im.data; for (let j = 0; j < d.length; j += 4) { const n = grain * (r() + r() + r() - 1.5) * 2; d[j] += n; d[j + 1] += n; d[j + 2] += n; } pg.putImageData(im, 0, 0); }
      // the part of the picture kept: one with the main thing in it, anywhere but the very edge
      const boxes = things.map((t) => ({ t, b: boxOf(t.m) })).filter((x) => x.b);
      let x0 = Math.floor(r() * (W - S)), y0 = Math.floor(r() * (H - S));
      if (boxes.length && things[0] && boxes[0].t === things[0]) { const b = boxes[0].b, cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; x0 = Math.round(Math.max(0, Math.min(W - S, cx - 40 - r() * (S - 80)))); y0 = Math.round(Math.max(0, Math.min(H - S, cy - 40 - r() * (S - 80)))); }
      cg.drawImage(pic, x0, y0, S, S, 0, 0, S, S);
      const labels = [], meta = { sky: skyKind, grain: +grain.toFixed(1), things: [] };
      boxes.forEach(({ t, b }) => { const bx1 = Math.max(0, b[0] - x0), by1 = Math.max(0, b[1] - y0), bx2 = Math.min(S, b[2] - x0), by2 = Math.min(S, b[3] - y0), full = (b[2] - b[0]) * (b[3] - b[1]), seen = Math.max(0, bx2 - bx1) * Math.max(0, by2 - by1);
        if (Math.max(bx2 - bx1, by2 - by1) < 1.5 || seen < 0.5 * full) return; /* (too little of it in this part to label: a thing seen edge-on can be 3 pixels wide and 1 high, and is still labelled) */
        const w = Math.max(2, bx2 - bx1), h = Math.max(2, by2 - by1);
        labels.push([t.cls, +((bx1 + bx2) / 2 / S).toFixed(5), +((by1 + by2) / 2 / S).toFixed(5), +(w / S).toFixed(5), +(h / S).toFixed(5)]); meta.things.push({ id: t.id, dist: t.dist, px: +Math.max(bx2 - bx1, by2 - by1).toFixed(1) }); });
      if (o.draw) { cg.lineWidth = 1.5; labels.forEach((l) => { cg.strokeStyle = ['#ff4d4d', '#ffd24d', '#4dd2ff', '#7dff6b'][l[0]]; const w = l[3] * S + 6, h = l[4] * S + 6; cg.strokeRect(l[1] * S - w / 2, l[2] * S - h / 2, w, h); }); }
      return { jpg: crop.toDataURL('image/jpeg', 0.85 + r() * 0.1), labels, meta };
    }
    return { sample, classes: CLASSES };
  }
  root.BirdData = { maker, CLASSES };
})(typeof window !== 'undefined' ? window : globalThis);
