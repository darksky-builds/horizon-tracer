"""Build mysky/fields/<ID>.json: the measured stars around each target, for the 3D picture view.

Public catalog data only. Nothing about anyone's pictures is read or written here.
Sources
  Gaia DR3 positions, G magnitude and colour (Gaia Collaboration 2023), ESA Gaia archive
  Distances: Bailer-Jones et al. 2021 geometric distances (external.gaiaedr3_distance), with 16th to 84th percentile range
  Star names and kinds: SIMBAD (CDS)
  Cluster membership: Hunt and Reffert 2023, VizieR J/A+A/673/A114
Run:  python3 mysky/tools/fields.py [ID ...]
"""
import csv, io, json, math, os, re, subprocess, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'mysky', 'fields')
RADIUS = 2.6      # degrees. Seestar S30 Pro frame is about 4.0 x 2.2 degrees (4.6 diagonal), plus room for off-centre framing
GLIM = 14.0       # faintest G magnitude kept
TOP = 900         # most stars kept per field, brightest first
NAMES = 60        # brightest stars looked up in SIMBAD

ESA = ['https://gea.esac.esa.int/tap-server/tap']
VIZ = ['https://tapvizier.cds.unistra.fr/TAPVizieR/tap', 'https://tapvizier.u-strasbg.fr/TAPVizieR/tap']
SIM = ['https://simbad.cds.unistra.fr/simbad/sim-tap', 'https://simbad.u-strasbg.fr/simbad/sim-tap',
       'https://simbad.cfa.harvard.edu/simbad/sim-tap', 'https://simbad.idia.ac.za/simbad/sim-tap']
UA = {'User-Agent': 'horizon-tracer-fields/1.1'}


def parse(txt):
    if txt.lstrip().startswith('<'):
        raise RuntimeError('service answered with an error page: ' + txt[:300])
    return list(csv.DictReader(io.StringIO(txt)))


def sync(base, q, timeout):
    data = urllib.parse.urlencode({'REQUEST': 'doQuery', 'LANG': 'ADQL', 'FORMAT': 'csv', 'QUERY': q}).encode()
    with urllib.request.urlopen(urllib.request.Request(base + '/sync', data=data, headers=UA), timeout=timeout) as r:
        return parse(r.read().decode('utf-8', 'replace'))


def run_async(base, q, wait=900):
    """a queued job, for queries longer than the quick lane allows"""
    data = urllib.parse.urlencode({'REQUEST': 'doQuery', 'LANG': 'ADQL', 'FORMAT': 'csv', 'QUERY': q, 'PHASE': 'RUN'}).encode()
    with urllib.request.urlopen(urllib.request.Request(base + '/async', data=data, headers=UA), timeout=60) as r:
        job = r.geturl()
    if job.rstrip('/').endswith('/async'):
        raise RuntimeError('no job address came back')
    t0 = time.time()
    while time.time() - t0 < wait:
        with urllib.request.urlopen(urllib.request.Request(job + '/phase', headers=UA), timeout=60) as r:
            ph = r.read().decode().strip()
        if ph == 'COMPLETED':
            with urllib.request.urlopen(urllib.request.Request(job + '/results/result', headers=UA), timeout=300) as r:
                return parse(r.read().decode('utf-8', 'replace'))
        if ph in ('ERROR', 'ABORTED'):
            with urllib.request.urlopen(urllib.request.Request(job + '/error', headers=UA), timeout=60) as r:
                why = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', r.read().decode('utf-8', 'replace'))).strip()
                raise RuntimeError('job ' + ph + ': ...' + why[-300:])
        time.sleep(4)
    raise RuntimeError('job still running after %ds' % wait)


DEAD = set()   # hosts that timed out or have no such service; skipped for the rest of the run


def gone(e):
    t = str(e).lower()
    return 'timed out' in t or '404' in t or 'name or service' in t or 'refused' in t


def tap(bases, q, tries=2, timeout=90, mode='sync'):
    last = None
    for base in bases:
        host = base.split('/')[2]
        if host in DEAD:
            continue
        for i in range(tries):
            try:
                return run_async(base, q) if mode == 'async' else sync(base, q, timeout)
            except Exception as e:
                last = e
                print('  retry', i + 1, host, str(e)[-400:], flush=True)
                if gone(e) and 'esac' not in host:
                    DEAD.add(host)
                    print('  skipping', host, 'from now on', flush=True)
                    break
                time.sleep(4 * (i + 1))
    raise RuntimeError('gave up: ' + str(last)[:200])


ASU = ['https://vizier.cds.unistra.fr/viz-bin/asu-tsv', 'https://vizier.cfa.harvard.edu/viz-bin/asu-tsv']


def asu(params, timeout=60):
    """VizieR's plain table lane, used when its TAP service can't be reached"""
    last = None
    for base in ASU:
        host = base.split('/')[2]
        if host in DEAD:
            continue
        try:
            url = base + '?' + urllib.parse.urlencode(params)
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout) as r:
                txt = r.read().decode('utf-8', 'replace')
            lines = [l for l in txt.splitlines() if l.strip() and not l.startswith('#')]
            if not lines:
                print('  ', host, 'sent no rows:', ' | '.join(l for l in txt.splitlines() if '***' in l or 'rror' in l)[:300], flush=True)
                return []
            head = [h.strip() for h in lines[0].split('\t')]
            body, started = [], False
            for l in lines[1:]:
                if not started:
                    started = l.lstrip().startswith('-')
                    continue
                body.append(dict(zip(head, [v.strip() for v in l.split('\t')])))
            return body
        except Exception as e:
            last = e
            print('  retry', host, str(e)[:200], flush=True)
            if '404' in str(e):
                DEAD.add(host)
    raise RuntimeError('gave up: ' + str(last)[:200])


def num(v, nd=None):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    if f != f:
        return None
    return round(f, nd) if nd is not None else f


def distances(rows):
    """Bailer-Jones distances for the stars found, looked up by Gaia id"""
    dist = {}
    for i in range(0, len(rows), 250):
        ids = ','.join(str(r['source_id']).strip() for r in rows[i:i + 250])
        for d in tap(ESA, f"SELECT source_id, r_med_geo, r_lo_geo, r_hi_geo FROM external.gaiaedr3_distance WHERE source_id IN ({ids})", tries=3):
            dist[str(d['source_id']).strip()] = d
    for r in rows:
        d = dist.get(str(r['source_id']).strip(), {})
        r['r_med_geo'], r['r_lo_geo'], r['r_hi_geo'] = d.get('r_med_geo'), d.get('r_lo_geo'), d.get('r_hi_geo')
    return rows


def sep(ra1, de1, ra2, de2):
    a = math.radians
    c = math.sin(a(de1)) * math.sin(a(de2)) + math.cos(a(de1)) * math.cos(a(de2)) * math.cos(a(ra1 - ra2))
    return math.degrees(math.acos(max(-1.0, min(1.0, c))))


def tiles(ra, dec, glim=12.5):
    """nine circles of 1.25 degrees that together cover the 2.6 degree field"""
    got = {}
    for dy in (-1.7, 0, 1.7):
        for dx in (-1.7, 0, 1.7):
            d2 = max(-89.9, min(89.9, dec + dy))
            r2 = (ra + dx / max(0.05, math.cos(math.radians(d2)))) % 360
            q = f"""SELECT TOP {TOP} g.source_id, g.ra, g.dec, g.phot_g_mean_mag, g.bp_rp FROM gaiadr3.gaia_source AS g
              WHERE 1 = CONTAINS(POINT('ICRS', g.ra, g.dec), CIRCLE('ICRS', {r2:.5f}, {d2:.5f}, 1.25))
              AND g.phot_g_mean_mag < {glim} ORDER BY g.phot_g_mean_mag"""
            for r in tap(ESA, q, tries=2, mode='async'):
                if sep(ra, dec, float(r['ra']), float(r['dec'])) <= RADIUS:
                    got[str(r['source_id']).strip()] = r
    rows = sorted(got.values(), key=lambda r: float(r['phot_g_mean_mag']))[:TOP]
    return distances(rows)


def field(t):
    ra, dec = t['ra'], t['dec']
    rows, glim = None, GLIM
    # a crowded field can be too heavy for the archive; ask again for brighter stars only
    for glim in (GLIM, 12.5, 11.0):
        # the stars first, then their distances by id: two light queries instead of one heavy join
        q = f"""SELECT TOP {TOP} g.source_id, g.ra, g.dec, g.phot_g_mean_mag, g.bp_rp
      FROM gaiadr3.gaia_source AS g
      WHERE 1 = CONTAINS(POINT('ICRS', g.ra, g.dec), CIRCLE('ICRS', {ra}, {dec}, {RADIUS}))
      AND g.phot_g_mean_mag < {glim} ORDER BY g.phot_g_mean_mag"""
        try:
            rows = distances(tap(ESA, q, tries=2, mode='async'))
            where = 'ESA Gaia archive'
            break
        except Exception as e:
            print('  ESA archive did not answer to G', glim, flush=True)
    if rows is None:
        # a very crowded field: ask in nine smaller pieces and keep the brightest stars of the whole circle
        try:
            rows = tiles(ra, dec)
            glim = 12.5
            where = 'ESA Gaia archive, in pieces'
        except Exception as e:
            print('  pieces failed too', str(e)[-200:], flush=True)
    if rows is None:
        glim = GLIM
        rows = tap(VIZ, f'''SELECT TOP {TOP} g.Source AS source_id, g.RA_ICRS AS ra, g.DE_ICRS AS dec, g.Gmag AS phot_g_mean_mag, g."BP-RP" AS bp_rp,
          d.rgeo AS r_med_geo, d.b_rgeo AS r_lo_geo, d.B_rgeo AS r_hi_geo
          FROM "I/355/gaiadr3" AS g LEFT OUTER JOIN "I/352/gedr3dis" AS d ON g.Source = d.Source
          WHERE 1 = CONTAINS(POINT('ICRS', g.RA_ICRS, g.DE_ICRS), CIRCLE('ICRS', {ra}, {dec}, {RADIUS}))
          AND g.Gmag < {GLIM} ORDER BY g.Gmag''')
        where = 'VizieR I/355 and I/352'
    stars = []
    for r in rows:
        stars.append({'id': r['source_id'], 'ra': num(r['ra'], 5), 'dec': num(r['dec'], 5), 'g': num(r['phot_g_mean_mag'], 2),
                      'c': num(r['bp_rp'], 2), 'd': num(r['r_med_geo'], 1), 'lo': num(r['r_lo_geo'], 1), 'hi': num(r['r_hi_geo'], 1)})
    src = {'stars': 'Gaia DR3 (' + where + ')', 'dist': 'Bailer-Jones et al. 2021, geometric', 'names': None, 'members': None}

    # names for the brightest stars
    top = stars[:NAMES]
    if top:
        ids = ','.join("'Gaia DR3 %s'" % s['id'] for s in top)
        try:
            rows = tap(SIM, f"""SELECT i.id AS gid, b.main_id, b.otype AS otype_txt, b.sp_type, n.id AS nm
                FROM ident AS i JOIN basic AS b ON i.oidref = b.oid
                LEFT OUTER JOIN ident AS n ON n.oidref = b.oid AND (n.id LIKE 'NAME %' OR n.id LIKE 'HD %' OR n.id LIKE '* %')
                WHERE i.id IN ({ids})""")
            by = {}
            for r in rows:
                k = r['gid'].replace('Gaia DR3 ', '').strip()
                e = by.setdefault(k, {'main': r['main_id'].strip(), 'kind': (r.get('otype_txt') or '').strip(), 'sp': (r.get('sp_type') or '').strip(), 'alt': set()})
                if r.get('nm'):
                    e['alt'].add(' '.join(r['nm'].split()))
            for s in top:
                e = by.get(s['id'])
                if not e:
                    continue
                alt = sorted(e['alt'])
                proper = [a[5:] for a in alt if a.startswith('NAME ')]
                bayer = [a[2:] for a in alt if a.startswith('* ')]
                hd = [a for a in alt if a.startswith('HD ')]
                s['n'] = (proper or bayer or hd or [' '.join(e['main'].split())])[0]
                if e['sp']:
                    s['sp'] = e['sp']
                if e['kind']:
                    s['k'] = e['kind']
            src['names'] = 'SIMBAD (CDS)'
        except Exception as e:
            print('  names skipped', e, flush=True)

    if stars:
        add_members(stars, ra, dec, src)

    keys = ['id', 'ra', 'dec', 'g', 'c', 'd', 'lo', 'hi', 'n', 'sp', 'k', 'm', 'mp']
    return {'id': t['id'], 'ra': ra, 'dec': dec, 'radius': RADIUS, 'glim': glim, 'gfaint': max([s['g'] for s in stars if s.get('g') is not None], default=None), 'built': time.strftime('%Y-%m-%d'),
            'src': src, 'cols': keys, 's': [[s.get(k) for k in keys] for s in stars]}


MEM = 'Hunt and Reffert 2023 (VizieR J/A+A/673/A114), probability 0.7 or more'


def add_members(stars, ra, dec, src):
    """star cluster members among the stars kept, one cone search per field"""
    try:
        # the mirror stops at 50 rows unless told otherwise, so ask for a large number and only stars as bright as ours
        gmax = max([s['g'] for s in stars if s.get('g') is not None], default=GLIM)
        rows = asu({'-source': 'J/A+A/673/A114/members', '-c': '%.5f %+.5f' % (ra, dec), '-c.rd': RADIUS,
                    '-out': 'GaiaDR3,Name,Prob,Gmag', '-out.max': 999999, 'Gmag': '<%.2f' % (gmax + 0.05), '-sort': 'Gmag'})
        print('  member rows', len(rows), flush=True)
        members = {}
        for r in rows:
            p = num(r.get('Prob'))
            if p is not None and p >= 0.7 and r.get('GaiaDR3'):
                members[str(r['GaiaDR3']).strip()] = (str(r.get('Name') or '').replace('_', ' ').strip(), round(p, 2))
        n = 0
        for s in stars:
            m = members.get(str(s['id']))
            if m:
                s['m'], s['mp'] = m
                n += 1
        src['members'] = MEM
        src['mv'] = 2
        return n
    except Exception as e:
        print('  members skipped', e, flush=True)
        return None


def upgrade(fn):
    """add cluster members to a field built while VizieR was out of reach"""
    f = json.load(open(fn))
    if f['src'].get('mv') == 2:
        return False
    c = f['cols']
    stars = [dict(zip(c, r)) for r in f['s']]
    n = add_members(stars, f['ra'], f['dec'], f['src'])
    if n is None:
        return False
    f['s'] = [[s.get(k) for k in c] for s in stars]
    with open(fn, 'w') as fh:
        json.dump(f, fh, separators=(',', ':'))
    print(f['id'], 'members added', n, flush=True)
    return True


def save(msg):
    subprocess.run(['git', 'add', 'mysky/fields'], cwd=ROOT, check=True)
    if subprocess.run(['git', 'diff', '--cached', '--quiet'], cwd=ROOT).returncode == 0:
        return
    subprocess.run(['git', 'commit', '-qm', msg], cwd=ROOT, check=True)
    for i in range(3):
        subprocess.run(['git', 'pull', '--rebase', '-q'], cwd=ROOT)
        if subprocess.run(['git', 'push', '-q'], cwd=ROOT).returncode == 0:
            return
        time.sleep(5)


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    push = '--push' in sys.argv
    cat = json.load(open(os.path.join(ROOT, 'catalog.json')))['targets']
    want = [a.upper() for a in args]
    os.makedirs(OUT, exist_ok=True)
    todo = []
    for t in cat:
        if want and t['id'].upper() not in want:
            continue
        fn = os.path.join(OUT, t['id'].replace(' ', '_') + '.json')
        if not want and os.path.exists(fn):
            if upgrade(fn) and push:
                save('My Sky: cluster members for ' + t['id'] + ', from Hunt and Reffert 2023')
            continue
        todo.append((t, fn))
    # targets named first go first
    todo.sort(key=lambda x: want.index(x[0]['id'].upper()) if x[0]['id'].upper() in want else 999)
    bad = []

    def one(item):
        t, fn = item
        t0 = time.time()
        try:
            f = field(t)
        except Exception as e:
            print(t['id'], 'FAILED', e, flush=True)
            return t['id']
        with open(fn, 'w') as fh:
            json.dump(f, fh, separators=(',', ':'))
        print(t['id'], 'stars', len(f['s']), 'names', sum(1 for s in f['s'] if s[8]), 'members', sum(1 for s in f['s'] if s[11]),
              '%.0fs' % (time.time() - t0), flush=True)
        return None

    for i in range(0, len(todo), 12):
        chunk = todo[i:i + 12]
        with ThreadPoolExecutor(max_workers=2) as ex:
            bad += [b for b in ex.map(one, chunk) if b]
        if push:
            save('My Sky: star fields %d to %d of %d, from Gaia DR3, SIMBAD and VizieR' % (i + 1, i + len(chunk), len(todo)))
    if bad:
        print('FAILED targets:', ' '.join(bad))
        sys.exit(1)


if __name__ == '__main__':
    main()
