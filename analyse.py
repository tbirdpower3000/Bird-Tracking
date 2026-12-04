"""Statistics and a physics error budget for the tracking simulator's runs.

    python analyse.py RUN.out [RUN.out ...] [--base speck] [--out D:/bird-tracking-data/analysis]

Each RUN.out is what the game-sim tool printed for a run whose last step returns JSON.stringify(window.__drone.results).
The run's name (the file name without .out) is its condition, and the URL's options say what the run changed.

Two matrices are built from them:
  flights: one row per flight (target, flight plan, finder, seed, condition) with its counts and errors
  looks:   one row per look, with the physics of that moment (distance, size in pixels, how far off the middle,
           how fast the target and the head were turning, the target's acceleration across the line of sight) and
           the errors measured then (the sighting's own error, and the box's error)

Statistics: the share of looks with a right sighting (Wilson 95% range), false sightings per 100 looks (Poisson 95%
range), the box's typical error (median, 95% range by resampling whole flights), and each condition against the base
condition flight by flight (the same target, flight and seed): the mean difference with a 95% range by resampling,
and a Wilcoxon signed-rank test.

The error budget: each physical source of error, worked out for each look as an angle in degrees:
  pixel        the finder's own pixel: across / width / sqrt(12)  (a uniform error over one pixel)
  head lag     the head's turning speed x the camera's delay, unless the run gave the tracker the head's turn at the
               picture's moment (headlag=1)
  target lag   the target's turning speed x the delay, unless sightings were stamped with the picture's time (sightlag=1)
  lens         the error of reading an angle through a lens told 100 degrees wide when it is 108: theta - atan(tan(theta) x
               tan(50)/tan(54)), at the target's angle off the middle of the picture
  blur         the target's speed across the picture x the exposure / 2
  turning      the target's acceleration across the line of sight / distance x (age)^2 / 2, age being the time since the
               last sighting the box is drawn from (about half a look's spacing plus the delay)
These are put side by side with the measured box error: a non-negative least-squares fit of the measured squared error
on the squared sources says how much of the error each source explains (a weight near 1 means the formula is right
about it), and R^2 how much of the error the sources explain together.
"""
import json, sys, os, re, math
import numpy as np
import pandas as pd
from scipy import stats, optimize

ACROSS_TRUE, ACROSS_TOLD, LAT, EXPO, LOOK = 108.0, 100.0, 0.060, 0.006, 0.25


def load(path):
    lines = [l for l in open(path, encoding='utf-8').read().splitlines() if l.startswith('{')]
    rep = json.loads(lines[-1])
    last = rep['steps'][-1].get('value')
    res = json.loads(last) if isinstance(last, str) else last
    return rep, res


def wilson(k, n, z=1.96):
    if n == 0:
        return (float('nan'),) * 3
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return p, c - h, c + h


def poisson(k, z=1.96):
    lo = 0.0 if k == 0 else stats.chi2.ppf(0.025, 2 * k) / 2
    hi = stats.chi2.ppf(0.975, 2 * k + 2) / 2
    return k, lo, hi


def boot_median(groups, B=2000, seed=1):
    """the median of all values, with a 95% range by resampling whole flights (groups: a list of arrays)"""
    groups = [np.asarray(g) for g in groups if len(g)]
    if not groups:
        return (float('nan'),) * 3
    rng = np.random.default_rng(seed)
    allv = np.concatenate(groups)
    meds = [np.median(np.concatenate([groups[i] for i in rng.integers(0, len(groups), len(groups))])) for _ in range(B)]
    return float(np.median(allv)), float(np.percentile(meds, 2.5)), float(np.percentile(meds, 97.5))


def main(argv):
    out_dir = 'D:/bird-tracking-data/analysis'
    base = None
    files = []
    i = 0
    while i < len(argv):
        if argv[i] == '--out':
            out_dir = argv[i + 1]; i += 2; continue
        if argv[i] == '--base':
            base = argv[i + 1]; i += 2; continue
        files.append(argv[i]); i += 1
    os.makedirs(out_dir, exist_ok=True)
    F, L = [], []
    for path in files:
        cond = os.path.splitext(os.path.basename(path))[0]
        rep, res = load(path)
        url = rep.get('url', '')
        opts = dict(re.findall(r'[?&](\w+)=([^&]+)', url))
        headlag, sightlag = opts.get('headlag') == '1', opts.get('sightlag') == '1'
        for r in res:
            key = dict(cond=cond, target=r['target'], plan=r['plan'], method=r['method'], seed=r['seed'])
            F.append(dict(key, looks=r['looks'], right=r['right'], falses=r['falses'], shown=r['shownPct'],
                          now_med=r.get('nowErrMed'), sight_med=r.get('sightErrMed'), lead_med=r.get('leadErrMed'),
                          cal=json.dumps(r.get('motionCal')) if r.get('motionCal') else ''))
            for row in r.get('rows', []):
                L.append(dict(key, headlag=headlag, sightlag=sightlag, **row))
    flights, looks = pd.DataFrame(F), pd.DataFrame(L)
    flights.to_csv(os.path.join(out_dir, 'flights.csv'), index=False)
    looks.to_csv(os.path.join(out_dir, 'looks.csv'), index=False)
    conds = list(dict.fromkeys(flights['cond']))
    base = base or conds[0]
    md = []
    p = md.append
    p('# Tracking error: statistics and physics\n')
    p('Runs: ' + ', '.join(conds) + '. Flights: %d. Looks: %d. Desktop simulation, not a phone.\n' % (len(flights), len(looks)))

    # ---- 1. how often, how wrong, per condition ----
    p('## 1. Each condition, all flights\n')
    p('| Condition | Right sightings (95% range) | False per 100 looks (95% range) | Box error now, median deg (95% range) | Sighting error, median deg |')
    p('|---|---|---|---|---|')
    for c in conds:
        f = flights[flights.cond == c]
        k, n, fa = int(f.right.sum()), int(f.looks.sum()), int(f.falses.sum())
        w = wilson(k, n)
        po = poisson(fa)
        lc = looks[looks.cond == c]
        groups = [g.nowErr.dropna().values for _, g in lc.groupby(['target', 'plan', 'seed'])] if 'nowErr' in lc else []
        bm = boot_median(groups)
        se = lc.loc[lc.get('kind') == 'right', 'sightErr'].median() if 'sightErr' in lc else float('nan')
        p('| %s | %.1f%% (%.1f to %.1f) | %.1f (%.1f to %.1f) | %.2f (%.2f to %.2f) | %.2f |' % (c, 100 * w[0], 100 * w[1], 100 * w[2], 100 * po[0] / n, 100 * po[1] / n, 100 * po[2] / n, bm[0], bm[1], bm[2], se))
    p('')

    # ---- 2. each condition against the base, flight by flight ----
    p('## 2. Against "%s", flight by flight (same target, flight and seed)\n' % base)
    p('| Condition | Mean change in right sightings, points (95% range) | Wilcoxon p | Mean change in box error, deg (95% range) | Flights paired |')
    p('|---|---|---|---|---|')
    fb = flights[flights.cond == base].set_index(['target', 'plan', 'seed'])
    rng = np.random.default_rng(2)
    for c in conds:
        if c == base:
            continue
        fc = flights[flights.cond == c].set_index(['target', 'plan', 'seed'])
        j = fb.join(fc, lsuffix='_b', rsuffix='_c', how='inner')
        d = (100 * j.right_c / j.looks_c - 100 * j.right_b / j.looks_b).values
        bs = [rng.choice(d, len(d)).mean() for _ in range(2000)]
        try:
            pw = stats.wilcoxon(d[d != 0]).pvalue if np.count_nonzero(d) > 5 else float('nan')
        except ValueError:
            pw = float('nan')
        je = j.dropna(subset=['now_med_b', 'now_med_c'])
        de = (je.now_med_c - je.now_med_b).values
        be = [rng.choice(de, len(de)).mean() for _ in range(2000)] if len(de) else [float('nan')]
        p('| %s | %+.1f (%+.1f to %+.1f) | %.3g | %+.2f (%+.2f to %+.2f) | %d |' % (c, d.mean(), np.percentile(bs, 2.5), np.percentile(bs, 97.5), pw,
                                                                         de.mean() if len(de) else float('nan'), np.percentile(be, 2.5), np.percentile(be, 97.5), len(d)))
    p('')

    # ---- 3. by kind of target ----
    p('## 3. Right sightings by target\n')
    tab = flights.groupby(['target', 'cond']).apply(lambda g: 100 * g.right.sum() / max(1, g.looks.sum())).unstack('cond')[conds]
    p('| Target | ' + ' | '.join(conds) + ' |')
    p('|---|' + '---|' * len(conds))
    for t, row in tab.iterrows():
        p('| %s | ' % t + ' | '.join('%.0f%%' % v for v in row.values) + ' |')
    p('')

    # ---- 4. the physics error budget ----
    p('## 4. Physics error budget (box error now, looks where a box was shown)\n')
    lk = looks.dropna(subset=['nowErr']).copy()
    pix = {'speck': ACROSS_TRUE / 320, 'motion': ACROSS_TRUE / 320}
    lk['e_pixel'] = lk.method.map(pix).fillna(ACROSS_TRUE / 320) / math.sqrt(12)
    lk['e_headlag'] = np.where(lk.headlag, 0.0, lk.wH * LAT)
    lk['e_targetlag'] = np.where(lk.sightlag, 0.0, lk.wT * LAT)
    th = np.radians(lk.off.clip(0, 54))
    lk['e_lens'] = np.degrees(th - np.arctan(np.tan(th) * math.tan(math.radians(ACROSS_TOLD / 2)) / math.tan(math.radians(ACROSS_TRUE / 2))))
    lk['e_blur'] = (lk.wT - lk.wH).abs() * EXPO / 2
    age = LOOK / 2 + LAT
    lk['e_turning'] = np.degrees(0.5 * lk.aPerp / lk.dist.clip(1) * age * age)
    terms = ['e_pixel', 'e_headlag', 'e_targetlag', 'e_lens', 'e_blur', 'e_turning']
    lk['e_model'] = np.sqrt((lk[terms] ** 2).sum(axis=1))
    p('Each source as an angle (degrees), the mean over looks, against the measured box error:\n')
    p('| Condition | ' + ' | '.join(t[2:] for t in terms) + ' | all together (rms of the sum) | measured, median | measured, rms |')
    p('|---|' + '---|' * (len(terms) + 3))
    for c in conds:
        g = lk[lk.cond == c]
        if not len(g):
            continue
        p('| %s | ' % c + ' | '.join('%.3f' % g[t].mean() for t in terms) + ' | %.2f | %.2f | %.2f |' % (math.sqrt((g.e_model ** 2).mean()), g.nowErr.median(), math.sqrt((g.nowErr ** 2).mean())))
    p('')
    # the least-squares fit: measured error^2 ~ sum of w_i x source_i^2 (+ a constant for what no source covers)
    X = np.column_stack([lk[t].values ** 2 for t in terms] + [np.ones(len(lk))])
    y = np.minimum(lk.nowErr.values, 10.0) ** 2  # (a box on the wrong thing is not an error of measurement: errors over 10 degrees are capped)
    wts, _ = optimize.nnls(X, y)
    pred = X @ wts
    r2 = 1 - ((y - pred) ** 2).sum() / ((y - y.mean()) ** 2).sum()
    share = [(wts[i] * X[:, i]).sum() / max(1e-12, pred.sum()) for i in range(len(terms) + 1)]
    p('A fit of the measured squared error on the squared sources (looks: %d; errors over 10 degrees, a box on the wrong thing, capped at 10):\n' % len(lk))
    p('| Source | Weight (1 = the formula is right about it) | Share of the explained error |')
    p('|---|---|---|')
    for i, t in enumerate(terms + ['what no source covers (a constant)']):
        p('| %s | %.2f | %.0f%% |' % (t[2:] if t.startswith('e_') else t, wts[i], 100 * share[i]))
    p('\nR^2 = %.2f: the share of the look-to-look spread in error that these sources explain together.\n' % r2)
    lk.to_csv(os.path.join(out_dir, 'looks-with-budget.csv'), index=False)
    cal = flights[flights.cal != ''][['cond', 'target', 'plan', 'seed', 'cal']]
    if len(cal):
        p('## 5. What the motion finder learnt about the lens and the delay (true: 108 degrees, 60 ms)\n')
        cc = cal.cal.map(json.loads)
        cal = cal.assign(lag=cc.map(lambda d: d.get('lag')), across=cc.map(lambda d: d.get('across')), pairs=cc.map(lambda d: d.get('pairs')))
        for c, g in cal.groupby('cond'):
            g = g[g.pairs >= 6]
            if len(g):
                p('- %s: learnt in %d of %d flights; width %s (median %.0f), delay %s ms (median %.0f)' % (c, len(g), len(cal[cal.cond == c]), dict(g.across.value_counts()), g.across.median(), dict(g.lag.value_counts()), g.lag.median()))
        p('')
    # ---- 6. the sighting's error as an arrow: what pushes it, by how much ----
    if 'ex' in looks:
        sv = looks.dropna(subset=['ex']).copy()
        sv = sv[sv.kind == 'right']
        if len(sv):
            ratio = math.tan(math.radians(ACROSS_TOLD / 2)) / math.tan(math.radians(ACROSS_TRUE / 2)) - 1
            p('## 6. The sighting\'s error as an arrow (right sightings; degrees, in the picture\'s own frame)\n')
            p('Each sighting\'s error (across and up) is fitted as  a x (how far the head turned between the picture and the look)  +  '
              'b x (how far the target was off the middle)  +  what is left. Physics says: a = 1 when the tracker uses the head\'s turn '
              'at the moment of looking, 0 when it uses the turn at the picture\'s moment; b = %.3f when the tracker is told the lens is '
              '%d degrees wide and it is %d, 0 when told the truth.\n' % (ratio, ACROSS_TOLD, ACROSS_TRUE))
            p('| Condition | Sightings | a (head turn) | b (off the middle) | What is left, rms deg | R^2 | Error, median deg |')
            p('|---|---|---|---|---|---|---|')
            for c in conds:
                g = sv[sv.cond == c]
                if len(g) < 20:
                    continue
                X = np.vstack([np.column_stack([g.hx, g.ox]), np.column_stack([g.hy, g.oy])])
                y = np.concatenate([g.ex, g.ey])
                coef, *_ = np.linalg.lstsq(X, y, rcond=None)
                res = y - X @ coef
                r2 = 1 - (res ** 2).sum() / ((y - y.mean()) ** 2).sum()
                p('| %s | %d | %.2f | %.3f | %.3f | %.2f | %.2f |' % (c, len(g), coef[0], coef[1], math.sqrt((res ** 2).mean()), r2, np.hypot(g.ex, g.ey).median()))
            p('\nWhat is left is the finder\'s own error (its pixel, the blur, the grain) and anything not modelled.\n')
            # the box: the sighting's error, and what the tracker's fitting of the path adds on top
            p('The box drawn now is the tracker\'s fitted path at this moment, not the sighting itself. Median errors:\n')
            p('| Condition | Sighting | Box now | Ring 1 s ahead |')
            p('|---|---|---|---|')
            for c in conds:
                f = flights[flights.cond == c]
                p('| %s | %.2f | %.2f | %.2f |' % (c, sv[sv.cond == c].sightErr.median() if len(sv[sv.cond == c]) else float('nan'), f.now_med.median(), f.lead_med.median()))
            p('')
    text = '\n'.join(md)
    open(os.path.join(out_dir, 'report.md'), 'w', encoding='utf-8').write(text)
    print(text)


if __name__ == '__main__':
    main(sys.argv[1:])
