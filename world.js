// The world the phone looks at (world.js): ground, trees, houses, lights and a sky that can be changed. Used by the
// training-picture maker (data.html); the simulator (simulator.html) draws the same world with one sky.
//   const Wd = BirdWorld.build(THREE, scene, { seed })
//   Wd.setSky(kind, seed)   kind: 'clear' | 'deep' | 'overcast' | 'hazy' | 'sunset'
//   Wd.setLight(level)      0.5 (dull) to 1.3 (bright sun)
(function (root) {
  'use strict';
  function rng(seed) { let s = (seed >>> 0) || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; }; }
  const SKIES = {
    clear: { top: '#3f74b8', low: '#d4e6f6', clouds: 70, cloudCol: '#ffffff', cloudA: 0.6 },
    deep: { top: '#1f4f9a', low: '#7fa6d6', clouds: 6, cloudCol: '#ffffff', cloudA: 0.5 },
    overcast: { top: '#a9adb3', low: '#d3d6da', clouds: 140, cloudCol: '#8a8e94', cloudA: 0.45 },
    hazy: { top: '#9db7d3', low: '#eef1f3', clouds: 30, cloudCol: '#ffffff', cloudA: 0.5 },
    sunset: { top: '#3a4f86', low: '#f0a36b', clouds: 40, cloudCol: '#ffc3a0', cloudA: 0.5 },
  };
  function build(THREE, scene, o) {
    o = o || {};
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(2500, 48, 24), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })); scene.add(sky);
    const setSky = (kind, seed) => {
      const k = SKIES[kind] || SKIES.clear, r = rng(seed || 5), gr = g.createLinearGradient(0, 0, 0, 256);
      gr.addColorStop(0, k.top); gr.addColorStop(1, k.low); g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
      tex.needsUpdate = true;
      // clouds: soft puffs placed round the dome (painted on the sky's own picture they pinched into a star overhead)
      puffs.forEach((p) => (p.visible = false));
      for (let i = 0; i < Math.min(k.clouds, puffs.length); i++) { const p = puffs[i], az = r() * Math.PI * 2, el = Math.asin(0.03 + r() * 0.95), d = 2000;
        p.position.set(Math.cos(az) * Math.cos(el) * d, Math.sin(el) * d, Math.sin(az) * Math.cos(el) * d); const sz = 150 + r() * 650; p.scale.set(sz * (1 + r()), sz, 1);
        p.material.color.set(k.cloudCol); p.material.opacity = k.cloudA * (0.5 + r() * 0.5); p.material.rotation = r() * Math.PI; p.visible = true; }
    };
    // a pool of cloud puffs (sprites always face the camera, so a puff looks the same from anywhere)
    const pc = document.createElement('canvas'); pc.width = pc.height = 128; const pgc = pc.getContext('2d'), prg = pgc.createRadialGradient(64, 64, 0, 64, 64, 64); prg.addColorStop(0, 'rgba(255,255,255,1)'); prg.addColorStop(0.6, 'rgba(255,255,255,0.45)'); prg.addColorStop(1, 'rgba(255,255,255,0)'); pgc.fillStyle = prg; pgc.fillRect(0, 0, 128, 128);
    const puffTex = new THREE.CanvasTexture(pc), puffs = [];
    for (let i = 0; i < 160; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, fog: false })); sp.visible = false; scene.add(sp); puffs.push(sp); }
    setSky(o.sky || 'clear', o.seed || 5);
    // the ground, trees and houses, as in the simulator
    const gc = document.createElement('canvas'); gc.width = gc.height = 256; const gg = gc.getContext('2d'), r = rng(9);
    gg.fillStyle = '#5d7a43'; gg.fillRect(0, 0, 256, 256); for (let i = 0; i < 4000; i++) { gg.fillStyle = r() < 0.5 ? '#4f6a38' : '#6e8b50'; gg.fillRect(r() * 256, r() * 256, 2, 2); }
    const gt = new THREE.CanvasTexture(gc); gt.wrapS = gt.wrapT = THREE.RepeatWrapping; gt.repeat.set(400, 400); gt.anisotropy = 8;
    const gnd = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshLambertMaterial({ map: gt })); gnd.rotation.x = -Math.PI / 2; scene.add(gnd);
    const rr = rng(3), trees = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), new THREE.MeshLambertMaterial({ color: 0x2f4a26 }), 260), m4 = new THREE.Matrix4();
    for (let i = 0; i < 260; i++) { const a = rr() * Math.PI * 2, d = 120 + rr() * 180, h = 8 + rr() * 10, w = h * 0.35; m4.compose(new THREE.Vector3(Math.cos(a) * d, h / 2, Math.sin(a) * d), new THREE.Quaternion(), new THREE.Vector3(w, h, w)); trees.setMatrixAt(i, m4); }
    scene.add(trees);
    const houseM = new THREE.MeshLambertMaterial({ color: 0xb8a58a }), roofM = new THREE.MeshLambertMaterial({ color: 0x7a3b2e });
    for (let i = 0; i < 8; i++) { const a = rr() * Math.PI * 2, d = 90 + rr() * 60, b = new THREE.Mesh(new THREE.BoxGeometry(10, 6, 8), houseM); b.position.set(Math.cos(a) * d, 3, Math.sin(a) * d); b.rotation.y = rr() * 3; scene.add(b); const rf = new THREE.Mesh(new THREE.ConeGeometry(7.5, 3, 4), roofM); rf.position.set(b.position.x, 7.5, b.position.z); rf.rotation.y = b.rotation.y + Math.PI / 4; scene.add(rf); }
    const hemi = new THREE.HemisphereLight(0xdfeaff, 0x55603e, 0.75), sun = new THREE.DirectionalLight(0xfff3df, 0.9); sun.position.set(-300, 500, 200); scene.add(hemi); scene.add(sun);
    const setLight = (level, seed) => { const r2 = rng(seed || 1); hemi.intensity = 0.75 * level; sun.intensity = 0.9 * level; const a = r2() * Math.PI * 2, e = 0.3 + r2() * 1.0; sun.position.set(Math.cos(a) * 500 * Math.cos(e), 500 * Math.sin(e), Math.sin(a) * 500 * Math.cos(e)); };
    return { sky, setSky, setLight, kinds: Object.keys(SKIES) };
  }
  root.BirdWorld = { build, rng };
})(typeof window !== 'undefined' ? window : globalThis);
