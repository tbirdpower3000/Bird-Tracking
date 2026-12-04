// Turns the simulator's results into plain tables.
//   node tests/drone-sim/summarise.cjs <game-sim output> [<another game-sim output, e.g. the engine before a change>]
// Each file is what game-sim printed for a run whose last step returns JSON.stringify(window.__drone.results).
const fs = require('fs');
const load = (f) => { const line = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/).filter((l) => l.startsWith('{')).pop(), rep = JSON.parse(line), last = rep.steps[rep.steps.length - 1].value;
  return { rep, R: typeof last === 'string' ? JSON.parse(last) : last }; };
const runs = process.argv.slice(2).map(load);
const pad = (s, n) => String(s).padEnd(n), pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '-');
runs.forEach((x, i) => console.log('Run ' + (i + 1) + ': drawn by ' + x.rep.renderer + '; page errors ' + x.rep.pageErrors.length + '; flights ' + x.R.length));
// one row per target and flight; one column per run and way of following
const cols = []; runs.forEach((x, i) => [...new Set(x.R.map((r) => r.method))].forEach((m) => cols.push({ i, m, label: (runs.length > 1 ? 'run ' + (i + 1) + ' ' : '') + m })));
const rows = []; runs[0].R.forEach((r) => { if (!rows.some((q) => q.target === r.target && q.plan === r.plan)) rows.push({ target: r.target, plan: r.plan }); });
const cell = (c, row) => { const r = runs[c.i].R.find((q) => q.target === row.target && q.plan === row.plan && q.method === c.m); if (!r) return '-';
  return pct(r.right, r.looks) + ' right, ' + r.falses + ' false, ' + r.shownPct + '% shown' + (r.nowErrMed != null ? ', ' + r.nowErrMed + 'deg' : ''); };
console.log('\nEach cell: looks with a right sighting, false sightings, time the box was shown, typical error of the box now\n');
console.log(pad('target / flight', 20) + cols.map((c) => pad(c.label, 44)).join(''));
rows.forEach((row) => console.log(pad(row.target + ' ' + row.plan, 20) + cols.map((c) => pad(cell(c, row), 44)).join('')));
// by target: all its flights together
console.log('\nBy target, all flights together: right sightings / looks (time shown)');
console.log(pad('target', 10) + cols.map((c) => pad(c.label, 26)).join(''));
[...new Set(rows.map((r) => r.target))].forEach((t) => console.log(pad(t, 10) + cols.map((c) => { const rs = runs[c.i].R.filter((q) => q.target === t && q.method === c.m); if (!rs.length) return pad('-', 26);
  const rt = rs.reduce((a, r) => a + r.right, 0), lk = rs.reduce((a, r) => a + r.looks, 0), sh = Math.round(rs.reduce((a, r) => a + r.shownPct, 0) / rs.length); return pad(rt + '/' + lk + ' (' + sh + '%)', 26); }).join('')));
// by size in the picture
console.log('\nFound, by the target\'s drawn width in the picture (all flights)');
const bands = ['under 4 px', '4 to 8 px', '8 to 16 px', '16 to 32 px', '32 px or more'];
console.log(pad('width', 16) + cols.map((c) => pad(c.label, 22)).join(''));
bands.forEach((b) => console.log(pad(b, 16) + cols.map((c) => { let l = 0, f = 0; runs[c.i].R.filter((r) => r.method === c.m).forEach((r) => { const x = r.byPx[b]; if (x) { l += x.looks; f += x.found; } }); return pad(l ? pct(f, l) + ' of ' + l : '-', 22); }).join('')));
const ms = cols.map((c) => { const v = runs[c.i].R.filter((r) => r.method === c.m && r.lookMs != null).map((r) => r.lookMs).sort((a, b) => a - b); return c.label + ' ' + (v.length ? v[Math.floor(v.length / 2)] + ' ms' : '-'); });
console.log('\nTime of one look on this PC (typical): ' + ms.join('; '));
