"""Each finding method on its own, inside runs where several worked at once (BirdTrack 0.4.0).

    python methods.py RUN.out [RUN.out ...] [--out METHODS.md]

At every look the simulator records, for each method separately (motion, spots, still, external = an outside
recogniser), whether one of its own sightings was on the target (within 1.5 degrees, or twice the target's size), how
far off the nearest of them was, and how many of its sightings were of something else. This makes one table of looks by
method, and from it, for each target model (the kind of drone or bird) and each method:
  found:  the share of looks where the target was in the picture and the method saw it (Wilson 95% range over all)
  error:  the median distance of the method's sighting from the target's centre, when it saw it (degrees)
  false:  the method's sightings of other things, per 100 looks
and which methods saw a target that no other method saw (what each adds to the rest).
"""
import json, sys, os, math
import numpy as np
import pandas as pd

def wilson(k, n, z=1.96):
    if not n:
        return (float('nan'),) * 3
    p = k / n; d = 1 + z * z / n; c = (p + z * z / (2 * n)) / d; h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return 100 * p, 100 * (c - h), 100 * (c + h)

def load(path):
    lines = [l for l in open(path, encoding='utf-8').read().splitlines() if l.startswith('{')]
    rep = json.loads(lines[-1]); last = rep['steps'][-1].get('value')
    return json.loads(last) if isinstance(last, str) else last

def main(argv):
    out = 'METHODS.md'
    if '--out' in argv:
        i = argv.index('--out'); out = argv[i + 1]; argv = argv[:i] + argv[i + 2:]
    rows = []
    for path in argv:
        run = os.path.splitext(os.path.basename(path))[0]
        for f in load(path):
            for k, r in enumerate(f.get('rows', [])):
                per = (r.get('bt') or {}).get('per') or {}
                for m, v in per.items():
                    rows.append(dict(run=run, target=f['target'], plan=f['plan'], seed=f['seed'], look=k, inPic=bool(r.get('inPic')), px=r.get('px'), method=m, n=v['n'], hit=v['hit'], err=v['err'], falses=v['falses']))
    L = pd.DataFrame(rows)
    if L.empty:
        print('no per-method records in these runs'); return
    L.to_csv(os.path.splitext(out)[0] + '-looks.csv', index=False)
    md = ['# Each method on its own', '',
          'From runs where several methods worked at once (%s). For each look and each method: did one of its own sightings land '
          'on the target (within 1.5 degrees, or twice its size), how far off, and how many sightings of other things. Desktop '
          'simulator, not a phone.' % ', '.join(sorted(L.run.unique())), '']
    for run, R in L.groupby('run'):
        methods = [m for m in ['motion', 'spots', 'still', 'external'] if m in set(R.method)]
        md += ['## %s' % run, '', '### All targets', '', '| Method | Found (95% range) | Error, median deg | False per 100 looks |', '|---|---|---|---|']
        for m in methods:
            g = R[(R.method == m) & R.inPic]
            w = wilson(int(g.hit.sum()), len(g))
            md.append('| %s | %.1f%% (%.1f to %.1f) | %s | %.1f |' % (m, *w, '%.2f' % g.err.median() if g.err.notna().any() else '-', 100 * R[R.method == m].falses.sum() / max(1, len(R[R.method == m]))))
        md += ['', '### Found, by target model', '', '| Target | ' + ' | '.join(methods) + ' | any of them |', '|---|' + '---|' * (len(methods) + 1)]
        for t, G in R[R.inPic].groupby('target'):
            cells = []
            for m in methods:
                g = G[G.method == m]; cells.append('%.0f%%' % (100 * g.hit.mean()) if len(g) else '-')
            anyhit = G.groupby(['plan', 'seed', 'look']).hit.max()
            md.append('| %s | ' % t + ' | '.join(cells) + ' | %.0f%% |' % (100 * anyhit.mean()))
        md += ['', '### Error by target model (median degrees, when seen)', '', '| Target | ' + ' | '.join(methods) + ' |', '|---|' + '---|' * len(methods)]
        for t, G in R.groupby('target'):
            md.append('| %s | ' % t + ' | '.join(('%.2f' % G[G.method == m].err.median()) if G[G.method == m].err.notna().any() else '-' for m in methods) + ' |')
        # what each method adds: looks where it alone saw the target
        piv = R[R.inPic].pivot_table(index=['target', 'plan', 'seed', 'look'], columns='method', values='hit', aggfunc='max').fillna(0)
        md += ['', '### What each method adds', '', '| Method | Looks where only it saw the target | Share of all looks where the target was seen |', '|---|---|---|']
        seen = (piv.sum(axis=1) > 0).sum()
        for m in methods:
            if m not in piv:
                continue
            alone = ((piv[m] > 0) & (piv.drop(columns=[m]).sum(axis=1) == 0)).sum()
            md.append('| %s | %d | %.1f%% |' % (m, alone, 100 * alone / max(1, seen)))
        md.append('')
    text = '\n'.join(md)
    open(out, 'w', encoding='utf-8').write(text + '\n')
    print(text)

if __name__ == '__main__':
    main(sys.argv[1:])
