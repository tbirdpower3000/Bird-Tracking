// Writes training pictures and their labels to disk, in the layout YOLO detectors train from:
//   node make-data.cjs [--n 5000] [--seed 1] [--out out/dataset] [--val 0.1] [--software]
// out/dataset/images/{train,val}/NNNNNN.jpg, labels/{train,val}/NNNNNN.txt (one line per thing: class cx cy w h, in
// parts of the picture), data.yaml (where they are and the class names), and meta.jsonl (sky, grain, each thing's
// kind, distance and size in pixels, for checking what was made). Drawn on the graphics card (ANGLE on Direct3D 11)
// unless --software. The same --seed makes the same pictures again.
'use strict';
const fs = require('fs'), path = require('path'), http = require('http');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const N = +arg('n', 5000), SEED = +arg('seed', 1), OUT = path.resolve(arg('out', 'D:/bird-tracking-data/dataset')), VAL = +arg('val', 0.1), SOFT = process.argv.includes('--software');
let chromium; for (const p of [path.join(__dirname, 'node_modules'), path.join(__dirname, '..', 'node_modules'), path.join(__dirname, '..', '..', 'node_modules')]) { try { ({ chromium } = require(path.join(p, 'playwright'))); break; } catch (e) {} }
if (!chromium) { console.error('Playwright was not found (npm i playwright, beside this folder or above it)'); process.exit(1); }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
const server = http.createServer((q, s) => { const f = path.join(__dirname, decodeURIComponent(q.url.split('?')[0]) === '/' ? 'data.html' : decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(__dirname) || !fs.existsSync(f)) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s); });
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  for (const sub of ['images/train', 'images/val', 'labels/train', 'labels/val']) fs.mkdirSync(path.join(OUT, sub), { recursive: true });
  const browser = await chromium.launch({ args: SOFT ? [] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('http://127.0.0.1:' + port + '/data.html?nogrid');
  await page.waitForFunction(() => window.__data && window.__data.ready, null, { timeout: 120000 });
  const gl = await page.evaluate(() => window.__data.gl), classes = await page.evaluate(() => window.__data.classes);
  console.log('drawn by: ' + gl);
  if (!SOFT && /SwiftShader|Basic Render/i.test(gl)) { console.error('not on the graphics card; stopping (use --software to make them anyway)'); process.exit(1); }
  const meta = fs.createWriteStream(path.join(OUT, 'meta.jsonl')), t0 = Date.now(), count = [0, 0, 0, 0]; let empty = 0;
  for (let i = 0; i < N; i++) {
    const s = await page.evaluate(([i, seed]) => window.__data.sample(i, seed), [i, SEED]);
    const split = (i * 2654435761 >>> 0) / 4294967296 < VAL ? 'val' : 'train', name = String(i).padStart(6, '0');
    fs.writeFileSync(path.join(OUT, 'images', split, name + '.jpg'), Buffer.from(s.jpg.split(',')[1], 'base64'));
    fs.writeFileSync(path.join(OUT, 'labels', split, name + '.txt'), s.labels.map((l) => l.join(' ')).join('\n') + (s.labels.length ? '\n' : ''));
    meta.write(JSON.stringify(Object.assign({ i, split }, s.meta)) + '\n');
    s.labels.forEach((l) => count[l[0]]++); if (!s.labels.length) empty++;
    if ((i + 1) % 250 === 0 || i + 1 === N) console.log((i + 1) + ' of ' + N + ' (' + ((Date.now() - t0) / 1000 / (i + 1) * 1000).toFixed(0) + ' ms each)');
  }
  meta.end();
  fs.writeFileSync(path.join(OUT, 'data.yaml'), 'path: ' + OUT.replace(/\\/g, '/') + '\ntrain: images/train\nval: images/val\nnames:\n' + classes.map((c, k) => '  ' + k + ': ' + c).join('\n') + '\n');
  console.log('labels: ' + classes.map((c, k) => c + ' ' + count[k]).join(', ') + '; pictures with nothing in them: ' + empty);
  console.log('page errors: ' + errors.length + (errors.length ? ' (' + errors[0] + ')' : '')); console.log('written to ' + OUT);
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
