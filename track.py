"""Keeping each test run's results, and the difference between runs.

    python track.py add RUN.out --name "BirdTrack 0.3.0" [--note "what changed"]
    python track.py report
    python track.py compare "BirdTrack 0.2.0" "BirdTrack 0.3.0"

RUN.out is what the game-sim tool printed for a run of the simulator whose last step returns
JSON.stringify(window.__drone.results). `add` keeps a small summary of the run in results/runs/<name>.json: one row
per flight (target, flight path, seed, looks, right and false sightings, the box's and the ring's median error) and
the totals. Raw runs are large and stay where they were made (D:\\bird-tracking-data). It then rewrites RESULTS.md: every
run in the order it was added, and the change from the run before, measured flight by flight.

Runs are compared only on the flights they share (the same target, flight path and seed), so a change is a change in
the tracker, not in the flights. A change is called better or worse only when its 95% range (resampling the flights)
lies wholly on one side of zero; otherwise "no clear change".
"""
import json, os, sys, math, subprocess, datetime
import numpy as np
from scipy import stats

HERE = os.path.dirname(os.path.abspath(__file__))
RUNS = os.path.join(HERE, 'results', 'runs')
ORDER = os.path.join(HERE, 'results', 'order.json')


def slug(name):
    return ''.join(c if c.isalnum() or c in '.-' else '-' for c in name).strip('-').lower()


def load_out(path):
    lines = [l for l in open(path, encoding='utf-8').read().splitlines() if l.startswith('{')]
    rep = json.loads(lines[-1])
    last = rep['steps'][-1].get('value')
    return rep, (json.loads(last) if isinstance(last, str) else last)


def wilson(k, n, z=1.96):
    if not n:
        return [float('nan')] * 3
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return [100 * p, 100 * (c - h), 100 * (c + h)]


def median(v):
    v = [x for x in v if x is not None]
    return float(np.median(v)) if v else None


def summarise(flights):
    looks = sum(f['looks'] for f in flights)
    right = sum(f['right'] for f in flights)
    falses = sum(f['falses'] for f in flights)
    lo = 0.0 if falses == 0 else stats.chi2.ppf(0.025, 2 * falses) / 2
    hi = stats.chi2.ppf(0.975, 2 * falses + 2) / 2
    targets = {}
    for f in flights:
        t = targets.setdefault(f['target'], [0, 0])
        t[0] += f['right']; t[1] += f['looks']
    return {
        'flights': len(flights), 'looks': looks,
        'right_pct': wilson(right, looks),
        'false_per_100': [100 * falses / looks, 100 * lo / looks, 100 * hi / looks] if looks else None,
        'box_median': median([f['now_med'] for f in flights]),
        'ring_median': median([f['lead_med'] for f in flights]),
        'look_ms': median([f.get('look_ms') for f in flights]),
        'by_target': {t: round(100 * a / b, 1) if b else None for t, (a, b) in sorted(targets.items())},
    }


def add(path, name, note=''):
    rep, res = load_out(path)
    flights = [{'target': r['target'], 'plan': r['plan'], 'method': r['method'], 'seed': r['seed'], 'looks': r['looks'], 'right': r['right'],
                'falses': r['falses'], 'shown': r['shownPct'], 'now_med': r.get('nowErrMed'), 'lead_med': r.get('leadErrMed'), 'look_ms': r.get('lookMs')} for r in res]
    try:
        commit = subprocess.run(['git', '-C', HERE, 'rev-parse', '--short', 'HEAD'], capture_output=True, text=True).stdout.strip()
    except Exception:
        commit = ''
    run = {'name': name, 'note': note, 'added': datetime.date.today().isoformat(), 'commit': commit, 'renderer': rep.get('renderer', ''),
           'url': rep.get('url', ''), 'seeds': sorted({f['seed'] for f in flights}), 'summary': summarise(flights), 'flights': flights}
    os.makedirs(RUNS, exist_ok=True)
    json.dump(run, open(os.path.join(RUNS, slug(name) + '.json'), 'w', encoding='utf-8'), indent=1)
    order = json.load(open(ORDER)) if os.path.exists(ORDER) else []
    if name not in order:
        order.append(name)
    json.dump(order, open(ORDER, 'w'), indent=1)
    s = run['summary']
    print('kept %s: %d flights, right %.1f%%, false %.1f per 100, box %.2f deg' % (name, s['flights'], s['right_pct'][0], s['false_per_100'][0], s['box_median'] or float('nan')))


def get(name):
    return json.load(open(os.path.join(RUNS, slug(name) + '.json'), encoding='utf-8'))


def compare(a, b, B=4000, seed=1):
    """b against a, on the flights both have: the mean change per flight, its 95% range, and a Wilcoxon test"""
    key = lambda f: (f['target'], f['plan'], f['seed'])
    fa = {key(f): f for f in a['flights']}
    pairs = [(fa[key(f)], f) for f in b['flights'] if key(f) in fa]
    rng = np.random.default_rng(seed)
    out = {'paired': len(pairs)}
    def measure(name, fn):
        d = np.array([fn(y) - fn(x) for x, y in pairs if fn(x) is not None and fn(y) is not None], dtype=float)
        if len(d) < 3:
            out[name] = None; return
        bs = [rng.choice(d, len(d)).mean() for _ in range(B)]
        try:
            p = stats.wilcoxon(d[d != 0]).pvalue if np.count_nonzero(d) > 5 else float('nan')
        except ValueError:
            p = float('nan')
        out[name] = {'mean': float(d.mean()), 'lo': float(np.percentile(bs, 2.5)), 'hi': float(np.percentile(bs, 97.5)), 'p': float(p), 'n': int(len(d))}
    measure('right', lambda f: 100 * f['right'] / f['looks'] if f['looks'] else None)
    measure('falses', lambda f: 100 * f['falses'] / f['looks'] if f['looks'] else None)
    measure('box', lambda f: f['now_med'])
    measure('ring', lambda f: f['lead_med'])
    return out


def verdict(c, higher_is_better):
    if not c:
        return 'not measured'
    if c['lo'] > 0:
        return 'better' if higher_is_better else 'worse'
    if c['hi'] < 0:
        return 'worse' if higher_is_better else 'better'
    return 'no clear change'


def fmt(c, unit=''):
    if not c:
        return '-'
    return '%+.2f%s (%+.2f to %+.2f)' % (c['mean'], unit, c['lo'], c['hi'])


def report():
    order = json.load(open(ORDER)) if os.path.exists(ORDER) else []
    runs = [get(n) for n in order]
    md = ['# Results, run by run', '',
          'Every test run of the simulator kept with `python track.py add`, in order, and the change from the run before it, '
          'measured flight by flight on the flights both share. A change is called better or worse only when its 95% range '
          'lies wholly on one side of zero. All from the desktop simulator, not a phone. Raw runs: `D:\\bird-tracking-data`.', '',
          '## Every run', '',
          '| Run | Added | Flights (seeds) | Right sightings | False per 100 looks | Box error (median of flights, deg) | Ring 1 s ahead (median of flights, deg) | A look on the desktop (ms) |',
          '|---|---|---|---|---|---|---|---|']
    for r in runs:
        s = r['summary']
        md.append('| %s | %s | %d (%s) | %.1f%% (%.1f to %.1f) | %.1f (%.1f to %.1f) | %s | %s | %s |' % (
            r['name'], r['added'], s['flights'], ','.join(map(str, r['seeds'])), *s['right_pct'], *s['false_per_100'],
            '%.2f' % s['box_median'] if s['box_median'] is not None else '-', '%.1f' % s['ring_median'] if s['ring_median'] is not None else '-',
            '%.0f' % s['look_ms'] if s['look_ms'] is not None else '-'))
    md += ['', '## Change from the run before', '',
           '| Run | Against | Flights paired | Right sightings, points | False per 100 | Box error, deg | Ring, deg |',
           '|---|---|---|---|---|---|---|']
    for i in range(1, len(runs)):
        c = compare(runs[i - 1], runs[i])
        md.append('| %s | %s | %d | %s: %s | %s: %s | %s: %s | %s: %s |' % (
            runs[i]['name'], runs[i - 1]['name'], c['paired'],
            verdict(c['right'], True), fmt(c['right']), verdict(c['falses'], False), fmt(c['falses']),
            verdict(c['box'], False), fmt(c['box']), verdict(c['ring'], False), fmt(c['ring'])))
    targets = sorted({t for r in runs for t in r['summary']['by_target']})
    md += ['', '## Right sightings by target', '', '| Run | ' + ' | '.join(targets) + ' |', '|---|' + '---|' * len(targets)]
    for r in runs:
        bt = r['summary']['by_target']
        md.append('| %s | ' % r['name'] + ' | '.join(('%.0f%%' % bt[t]) if bt.get(t) is not None else '-' for t in targets) + ' |')
    notes = [r for r in runs if r.get('note')]
    if notes:
        md += ['', '## What each run changed', ''] + ['- **%s**: %s' % (r['name'], r['note']) for r in notes]
    open(os.path.join(HERE, 'RESULTS.md'), 'w', encoding='utf-8').write('\n'.join(md) + '\n')
    print('\n'.join(md))


if __name__ == '__main__':
    a = sys.argv[1:]
    if not a or a[0] not in ('add', 'report', 'compare'):
        print(__doc__); sys.exit(1)
    if a[0] == 'add':
        name = a[a.index('--name') + 1] if '--name' in a else os.path.splitext(os.path.basename(a[1]))[0]
        note = a[a.index('--note') + 1] if '--note' in a else ''
        add(a[1], name, note); report()
    elif a[0] == 'report':
        report()
    else:
        c = compare(get(a[1]), get(a[2]))
        print('%s against %s, %d flights paired' % (a[2], a[1], c['paired']))
        for k, hib in (('right', True), ('falses', False), ('box', False), ('ring', False)):
            print('  %-7s %-16s %s  (p = %s)' % (k, verdict(c[k], hib), fmt(c[k]), '%.3g' % c[k]['p'] if c[k] else '-'))
