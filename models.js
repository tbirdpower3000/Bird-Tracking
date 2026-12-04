// Drone simulator, part 2: general 3D shapes of the things to be spotted (tests/drone-sim/models.js). At real size, in
// metres, built from plain shapes: not copies of any real aircraft, only their size, outline and colour, which is what
// a camera far away sees. Each faces forward along -z with its top along +y; pose(state) places and turns it.
//   const m = TargetModels.build(THREE, target)   target: an entry of spec.json's "targets"
//   scene.add(m.group); m.pose(state)             state: { p, up, fwd or yaw, flap }
(function (root) {
  'use strict';
  function build(THREE, t) {
    const g = new THREE.Group(), body = new THREE.MeshLambertMaterial({ color: t.colour || '#333' }), D = Math.PI / 180;
    const wingM = new THREE.MeshLambertMaterial({ color: t.wingColour || t.colour || '#333', side: THREE.DoubleSide });
    const blur = new THREE.MeshBasicMaterial({ color: 0x777777, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }); /* (a spinning propeller, as a camera sees it) */
    const add = (geo, mat, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, mat); m.position.set(x || 0, y || 0, z || 0); m.rotation.set(rx || 0, ry || 0, rz || 0); g.add(m); return m; };
    const flat = (pts, thick, mat) => { const sh = new THREE.Shape(); pts.forEach((p, i) => (i ? sh.lineTo(p[0], p[1]) : sh.moveTo(p[0], p[1]))); const geo = new THREE.ExtrudeGeometry(sh, { depth: thick, bevelEnabled: false }); geo.translate(0, 0, -thick / 2); geo.rotateX(Math.PI / 2); return new THREE.Mesh(geo, mat); }; /* (a flat outline in x and z, given as [x, z] points, laid flat) */
    let wings = null;
    if (t.kind === 'quad') { // a body, four arms, four motors, four spinning propellers
      const s = t.span;
      add(new THREE.BoxGeometry(s * 0.3, s * 0.18, s * 0.55), body);
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([x, z]) => {
        add(new THREE.BoxGeometry(s * 0.05, s * 0.04, s * 0.5), body, x * s * 0.2, 0, z * s * 0.2, 0, Math.atan2(x, z), 0);
        add(new THREE.CylinderGeometry(s * 0.05, s * 0.05, s * 0.08, 10), body, x * s * 0.36, s * 0.04, z * s * 0.36);
        add(new THREE.CircleGeometry(s * 0.17, 20), blur, x * s * 0.36, s * 0.09, z * s * 0.36, -Math.PI / 2);
      });
    } else if (t.kind === 'lancet') { // a slim tube with a pointed nose, and two sets of four wings in an X, the front set smaller
      const L = t.length, R = 0.065, s = t.span;
      add(new THREE.CylinderGeometry(R, R, L * 0.82, 14), body, 0, 0, 0.04 * L, Math.PI / 2);
      add(new THREE.ConeGeometry(R, L * 0.16, 14), body, 0, 0, -0.5 * L + 0.02, -Math.PI / 2);
      [[-0.18 * L, 0.75], [0.3 * L, 1]].forEach(([z, k]) => { for (let i = 0; i < 4; i++) { const a = (45 + 90 * i) * D, half = (s / 2) * k; const fin = add(new THREE.BoxGeometry(half - R, 0.008, 0.16 * L * k), wingM, Math.cos(a) * (R + (half - R) / 2), Math.sin(a) * (R + (half - R) / 2), z, 0, 0, a); fin.rotation.z = a; } });
      add(new THREE.CircleGeometry(0.14, 18), blur, 0, 0, 0.47 * L); // (the pusher propeller at the tail)
    } else if (t.kind === 'delta') { // a cigar body, a delta wing swept back to the tail, upright fins at the wing tips, a pusher propeller
      const L = t.length, s = t.span, R = 0.17;
      add(new THREE.CylinderGeometry(R, R * 0.8, L * 0.85, 16), body, 0, 0, 0.02 * L, Math.PI / 2);
      add(new THREE.SphereGeometry(R, 14, 10), body, 0, 0, -0.42 * L).scale.set(1, 1, 1.6);
      const w = flat([[0, -0.3 * L], [s / 2, 0.38 * L], [s / 2 - 0.25, 0.45 * L], [-(s / 2 - 0.25), 0.45 * L], [-s / 2, 0.38 * L]], 0.06, wingM); g.add(w);
      [1, -1].forEach((x) => { const fin = flat([[0, 0], [0.32, 0], [0.05, -0.5]], 0.03, wingM); fin.rotation.z = Math.PI / 2; fin.position.set(x * (s / 2 - 0.12), 0, 0.42 * L - 0.4); fin.rotation.set(0, 0, Math.PI / 2); fin.rotation.order = 'ZXY'; g.add(fin); });
      add(new THREE.CircleGeometry(0.4, 20), blur, 0, 0, 0.47 * L);
    } else if (t.kind === 'bird') { // a body, a head, a tail, and two wings that beat
      const s = t.span, L = t.length;
      add(new THREE.SphereGeometry(1, 14, 10), body).scale.set(L * 0.18, L * 0.17, L * 0.42);
      add(new THREE.SphereGeometry(L * 0.11, 10, 8), body, 0, L * 0.06, -L * 0.42);
      g.add(Object.assign(flat([[0, 0.25 * L], [0.1 * L, 0.55 * L], [-0.1 * L, 0.55 * L]], 0.01, wingM), {}));
      wings = [1, -1].map((x) => { const pivot = new THREE.Group(); pivot.position.set(x * L * 0.12, L * 0.05, -L * 0.02); g.add(pivot);
        const half = s / 2 - L * 0.12, chord = s * 0.2; const wing = flat([[0, -chord * 0.5], [x * half * 0.55, -chord * 0.55], [x * half, chord * 0.05], [x * half * 0.6, chord * 0.5], [0, chord * 0.45]], 0.01, wingM); pivot.add(wing); return { pivot, x }; });
    }
    const m4 = new THREE.Matrix4(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
    return {
      group: g,
      pose(st) {
        g.position.set(st.p[0], st.p[1], st.p[2]);
        Y.set(st.up[0], st.up[1], st.up[2]).normalize();
        if (st.fwd) Z.set(-st.fwd[0], -st.fwd[1], -st.fwd[2]); else Z.set(Math.sin(st.yaw || 0), 0, Math.cos(st.yaw || 0)); /* (-z is forward, so the z axis points back) */
        Z.addScaledVector(Y, -Z.dot(Y)).normalize(); X.crossVectors(Y, Z).normalize();
        m4.makeBasis(X, Y, Z); g.quaternion.setFromRotationMatrix(m4);
        if (wings) wings.forEach((w) => { w.pivot.rotation.z = w.x * (st.flapping === false ? 0.08 : 0.15 + 0.55 * Math.sin(st.flap || 0)); });
      },
    };
  }
  root.TargetModels = { build };
})(typeof window !== 'undefined' ? window : globalThis);
