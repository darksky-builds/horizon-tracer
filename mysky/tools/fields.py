"""Build mysky/fields/<ID>.json: the measured stars around each target, for the 3D picture view.

Public catalog data only. Nothing about anyone's pictures is read or written here.
Sources
  Gaia DR3 positions, G magnitude and colour (Gaia Collaboration 2023), ESA Gaia archive
  Distances: Bailer-Jones et al. 2021 geometric distances (external.gaiaedr3_distance), with 16th to 84th percentile range
  Star names and kinds: SIMBAD (CDS)
  Cluster membership: Hunt and Reffert 2023, VizieR J/A+A/673/A114
Run:  python3 mysky/tools/fields.py [ID ...]
"""
import csv, io, json, os, sys, time, urllib.parse, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'mysky', 'fields')
RADIUS = 2.6      # degrees. Seestar S30 Pro frame is about 4.0 x 2.2 degrees (4.6 diagonal), plus room for off-centre framing
GLIM = 14.0       # faintest G magnitude kept
TOP = 900         # most stars kept per field, brightest first
NAMES = 60        # brightest stars looked up in SIMBAD

ESA = 'https://gea.esac.esa.int/tap-server/tap/sync'
VIZ = 'https://tapvizier.cds.unistra.fr/TAPVizieR/tap/sync'
SIM = 'https://simbad.cds.unistra.fr/simbad/sim-tap/sync'


def tap(url, q, tries=4):
    data = urllib.parse.urlencode({'REQUEST': 'doQuery', 'LANG': 'ADQL', 'FORMAT': 'csv', 'QUERY': q}).encode()
    for i in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers={'User-Agent': 'horizon-tracer-fields/1.0'})
            with urllib.request.urlopen(req, timeout=180) as r:
                txt = r.read().decode('utf-8', 'replace')
            if txt.lstrip().startswith('<'):
                raise RuntimeError('service answered with an error page: ' + txt[:300])
            return list(csv.DictReader(io.StringIO(txt)))
        except Exception as e:
            print('  retry', i + 1, url.split('/')[2], str(e)[:200], flush=True)
            time.sleep(5 * (i + 1))
    raise RuntimeError('gave up on ' + url)


def num(v, nd=None):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return None
    if f != f:
        return None
    return round(f, nd) if nd is not None else f


def field(t):
    ra, dec = t['ra'], t['dec']
    q = f"""SELECT TOP {TOP} g.source_id, g.ra, g.dec, g.phot_g_mean_mag, g.bp_rp,
      d.r_med_geo, d.r_lo_geo, d.r_hi_geo
      FROM gaiadr3.gaia_source AS g LEFT OUTER JOIN external.gaiaedr3_distance AS d ON g.source_id = d.source_id
      WHERE 1 = CONTAINS(POINT('ICRS', g.ra, g.dec), CIRCLE('ICRS', {ra}, {dec}, {RADIUS}))
      AND g.phot_g_mean_mag < {GLIM} ORDER BY g.phot_g_mean_mag"""
    rows = tap(ESA, q)
    stars = []
    for r in rows:
        stars.append({'id': r['source_id'], 'ra': num(r['ra'], 5), 'dec': num(r['dec'], 5), 'g': num(r['phot_g_mean_mag'], 2),
                      'c': num(r['bp_rp'], 2), 'd': num(r['r_med_geo'], 1), 'lo': num(r['r_lo_geo'], 1), 'hi': num(r['r_hi_geo'], 1)})
    src = {'stars': 'Gaia DR3 (ESA Gaia archive)', 'dist': 'Bailer-Jones et al. 2021, geometric', 'names': None, 'members': None}

    # names for the brightest stars
    top = stars[:NAMES]
    if top:
        ids = ','.join("'Gaia DR3 %s'" % s['id'] for s in top)
        try:
            rows = tap(SIM, f"""SELECT i.id AS gid, b.main_id, b.otype_txt, b.sp_type, n.id AS nm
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

    # star cluster members among the stars kept
    if stars:
        try:
            members = {}
            for i in range(0, len(stars), 300):
                ids = ','.join(s['id'] for s in stars[i:i + 300])
                rows = tap(VIZ, f'SELECT GaiaDR3, Name, Prob FROM "J/A+A/673/A114/members" WHERE GaiaDR3 IN ({ids})')
                for r in rows:
                    p = num(r.get('Prob'))
                    if p is not None and p >= 0.7:
                        members[str(r['GaiaDR3']).strip()] = (r['Name'].replace('_', ' ').strip(), round(p, 2))
            for s in stars:
                m = members.get(s['id'])
                if m:
                    s['m'], s['mp'] = m
            src['members'] = 'Hunt and Reffert 2023 (VizieR J/A+A/673/A114), probability 0.7 or more'
        except Exception as e:
            print('  members skipped', e, flush=True)

    keys = ['id', 'ra', 'dec', 'g', 'c', 'd', 'lo', 'hi', 'n', 'sp', 'k', 'm', 'mp']
    return {'id': t['id'], 'ra': ra, 'dec': dec, 'radius': RADIUS, 'glim': GLIM, 'built': time.strftime('%Y-%m-%d'),
            'src': src, 'cols': keys, 's': [[s.get(k) for k in keys] for s in stars]}


def main():
    cat = json.load(open(os.path.join(ROOT, 'catalog.json')))['targets']
    want = set(a.upper() for a in sys.argv[1:])
    os.makedirs(OUT, exist_ok=True)
    bad = []
    for t in cat:
        if want and t['id'].upper() not in want:
            continue
        fn = os.path.join(OUT, t['id'].replace(' ', '_') + '.json')
        if not want and os.path.exists(fn):
            continue
        print(t['id'], flush=True)
        try:
            f = field(t)
        except Exception as e:
            print('  FAILED', e, flush=True)
            bad.append(t['id'])
            continue
        with open(fn, 'w') as fh:
            json.dump(f, fh, separators=(',', ':'))
        print('  stars', len(f['s']), 'names', sum(1 for s in f['s'] if s[8]), 'members', sum(1 for s in f['s'] if s[11]), flush=True)
    if bad:
        print('FAILED targets:', ' '.join(bad))
        sys.exit(1)


if __name__ == '__main__':
    main()
