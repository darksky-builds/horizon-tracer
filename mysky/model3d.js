/* Sky Planner shared 3D picture model.
 * Finds the stars in one of your pictures, matches them to the Gaia DR3 catalog,
 * and gives each one its measured distance. Runs only on your device: the picture
 * is never sent anywhere. Star data comes from mysky/fields/<ID>.json, built from
 * public catalogs by mysky/tools/fields.py.
 *
 * Load:  <script src="../mysky/model3d.js"></script>   (any page in the app)
 * Use:   const m = await Model3D.build(picture, 'M7', takenMs)
 *        picture is a canvas, ImageBitmap or loaded <img>. takenMs is optional.
 * Result (null fields mean unknown, never guessed):
 *   m.ok              true when the stars matched the catalog
 *   m.why             plain words when ok is false
 *   m.w, m.h          picture size in pixels
 *   m.center          {ra, dec} of the picture's middle, degrees
 *   m.upPA            compass direction of picture-up on the sky: 0 north, 90 east
 *   m.mirror          true if the picture is flipped
 *   m.scale           arcseconds per picture pixel
 *   m.fov             {w, h} degrees
 *   m.matched, m.rms  stars matched and fit error in pixels
 *   m.stars           [{id, ra, dec, x, y, g, c, ly, lyLo, lyHi, dist:'measured'|'none',
 *                       seen (true when this star was found in the picture), name, sp, kind, member, memberProb}]
 *   m.layers          [{id, name, kind, ly, lyLo, lyHi, dist:'measured', range, src, x, y, main}]
 *                       the target and any other catalogued object in the frame, at its published distance
 *   m.src             where each kind of number came from
 *   Model3D.pathStars(m, maxLy)  stars with distances in the whole field around the target,
 *                       nearest first, for a flight that passes them on the way
 *   Model3D.toPixel(m, ra, dec), Model3D.toSky(m, x, y)
 */
(function () {
  'use strict';
  const D2R = Math.PI / 180, PC2LY = 3.26156;
  const here = (document.currentScript && document.currentScript.src) || location.href;
  const BASE = new URL('./', here).href; /* the mysky folder */
  const ROOT = new URL('../', BASE).href;
  const cache = {};
  let about = null, cat = null;

  async function getJ(u) { const r = await fetch(u); if (!r.ok) throw new Error(r.status); return r.json(); }
  const fid = id => String(id).trim().replace(/\s+/g, '_');

  async function loadField(id) {
    if (cache[id]) return cache[id];
    const f = await getJ(BASE + 'fields/' + encodeURIComponent(fid(id)) + '.json');
    const C = f.cols, ix = k => C.indexOf(k);
    f.stars = f.s.map(r => ({ id: r[ix('id')], ra: r[ix('ra')], dec: r[ix('dec')], g: r[ix('g')], c: r[ix('c')], d: r[ix('d')], lo: r[ix('lo')], hi: r[ix('hi')], n: r[ix('n')], sp: r[ix('sp')], k: r[ix('k')], m: r[ix('m')], mp: r[ix('mp')] }));
    delete f.s; cache[id] = f; return f;
  }
  async function loadCat() {
    if (cat) return;
    const [c, a] = await Promise.all([getJ(ROOT + 'catalog.json'), getJ(ROOT + 'about.json').catch(() => ({}))]);
    cat = c.targets || c; about = a || {};
  }
  function parseDist(s) {
    if (!s) return null;
    const re = /(\d[\d,]*(?:\.\d+)?)(?:\s*(million|billion))?/gi; let m; const n = [];
    while ((m = re.exec(s))) n.push({ v: parseFloat(m[1].replace(/,/g, '')), u: (m[2] || '').toLowerCase() });
    if (!n.length) return null;
    const last = n.slice().reverse().find(x => x.u), mul = u => u === 'million' ? 1e6 : u === 'billion' ? 1e9 : 1;
    const vals = n.slice(0, 2).map(x => x.v * mul(x.u || (last ? last.u : ''))).filter(x => x > 0);
    if (!vals.length) return null;
    const lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    return { lo, hi, mid: (lo + hi) / 2, range: vals.length > 1 && hi > lo };
  }

  /* sky to a flat tangent plane around (ra0, dec0), degrees; xi grows east, eta north */
  function tan(ra0, dec0, ra, dec) {
    const a = (ra - ra0) * D2R, d = dec * D2R, d0 = dec0 * D2R;
    const cc = Math.sin(d0) * Math.sin(d) + Math.cos(d0) * Math.cos(d) * Math.cos(a);
    if (cc <= 0.05) return null;
    return [Math.cos(d) * Math.sin(a) / cc / D2R, (Math.cos(d0) * Math.sin(d) - Math.sin(d0) * Math.cos(d) * Math.cos(a)) / cc / D2R];
  }
  function untan(ra0, dec0, xi, eta) {
    const x = xi * D2R, y = eta * D2R, d0 = dec0 * D2R, rho = Math.hypot(x, y);
    if (rho < 1e-12) return { ra: ra0, dec: dec0 };
    const c = Math.atan(rho), dec = Math.asin(Math.cos(c) * Math.sin(d0) + y * Math.sin(c) * Math.cos(d0) / rho);
    const ra = ra0 + Math.atan2(x * Math.sin(c), rho * Math.cos(d0) * Math.cos(c) - y * Math.sin(d0) * Math.sin(c)) / D2R;
    return { ra: (ra + 360) % 360, dec: dec / D2R };
  }

  /* ---------- finding stars in the picture ---------- */
  function lum(src, maxDim) {
    const W = src.naturalWidth || src.width, H = src.naturalHeight || src.height, k = Math.min(1, maxDim / Math.max(W, H));
    const w = Math.round(W * k), h = Math.round(H * k), cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'); g.drawImage(src, 0, 0, w, h);
    const px = g.getImageData(0, 0, w, h).data, L = new Float32Array(w * h);
    for (let i = 0, j = 0; i < L.length; i++, j += 4) L[i] = 0.3 * px[j] + 0.59 * px[j + 1] + 0.11 * px[j + 2];
    cv.width = cv.height = 1; /* frees the canvas memory at once on older iPads */
    return { L, w, h, k, W, H };
  }
  function median(a) { const s = Array.from(a).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; }
  function detect(src, opt) {
    opt = opt || {};
    const { L, w, h, k, W, H } = lum(src, opt.maxDim || 1100);
    /* smooth background from a coarse grid of medians */
    const G = 24, gx = Math.ceil(w / G), gy = Math.ceil(h / G), bg = new Float32Array(gx * gy);
    for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
      const v = [];
      for (let y = j * G; y < Math.min(h, (j + 1) * G); y += 2) for (let x = i * G; x < Math.min(w, (i + 1) * G); x += 2) v.push(L[y * w + x]);
      bg[j * gx + i] = median(v);
    }
    const B = (x, y) => {
      const fx = clamp(x / G - 0.5, 0, gx - 1), fy = clamp(y / G - 0.5, 0, gy - 1), x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(gx - 1, x0 + 1), y1 = Math.min(gy - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
      return (bg[y0 * gx + x0] * (1 - ax) + bg[y0 * gx + x1] * ax) * (1 - ay) + (bg[y1 * gx + x0] * (1 - ax) + bg[y1 * gx + x1] * ax) * ay;
    };
    const R = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) R[y * w + x] = L[y * w + x] - B(x, y);
    const smp = []; for (let i = 0; i < R.length; i += 7) smp.push(Math.abs(R[i]));
    const sig = Math.max(0.6, median(smp) * 1.4826);
    const thr = sig * (opt.sigma || 6), out = [], E = 6;
    /* leave out the corner where the Seestar writes its label */
    const skip = opt.bottom ? (x, y) => y > h * (1 - opt.bottom) : (x, y) => y > h * 0.9 && (x > w * 0.6 || x < w * 0.25);
    for (let y = E; y < h - E; y++) for (let x = E; x < w - E; x++) {
      const v = R[y * w + x]; if (v < thr || skip(x, y)) continue;
      let peak = true;
      for (let dy = -2; dy <= 2 && peak; dy++) for (let dx = -2; dx <= 2; dx++) { if ((dx || dy) && R[(y + dy) * w + x + dx] > v) { peak = false; break; } }
      if (!peak) continue;
      let sx = 0, sy = 0, s = 0, n = 0;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const q = R[(y + dy) * w + x + dx]; if (q > sig) { sx += dx * q; sy += dy * q; s += q; n++; } }
      if (n < 2) continue; /* a lone hot pixel */
      /* a star is round and drops away: skip long streaks and flat bright patches */
      const ring = (R[(y - 4) * w + x] + R[(y + 4) * w + x] + R[y * w + x - 4] + R[y * w + x + 4]) / 4;
      if (ring > v * 0.75 && v < 230) continue;
      out.push({ x: (x + sx / s + 0.5) / k, y: (y + sy / s + 0.5) / k, f: s, n });
    }
    out.sort((a, b) => b.f - a.f);
    /* drop doubles closer than 4 px */
    const keep = [];
    for (const s of out) { if (keep.length >= (opt.max || 80)) break; if (!keep.some(q => Math.hypot(q.x - s.x, q.y - s.y) < 4 / k)) keep.push(s); }
    return { stars: keep, w: W, h: H, noise: sig };
  }
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  /* ---------- matching the picture to the catalog ---------- */
  function tris(P, n) {
    const T = [];
    n = Math.min(n, P.length);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) for (let k = j + 1; k < n; k++) {
      const a = P[i], b = P[j], c = P[k];
      const s = [[Math.hypot(b[0] - c[0], b[1] - c[1]), i], [Math.hypot(a[0] - c[0], a[1] - c[1]), j], [Math.hypot(a[0] - b[0], a[1] - b[1]), k]].sort((x, y) => x[0] - y[0]);
      if (s[2][0] <= 0) continue;
      const r1 = s[0][0] / s[2][0], r2 = s[1][0] / s[2][0];
      if (r2 > 0.95 || r1 < 0.12) continue; /* near-equal or squashed triangles match too easily */
      T.push({ r1, r2, v: [s[0][1], s[1][1], s[2][1]], L: s[2][0] });
    }
    return T;
  }
  /* exact affine map from three point pairs: [a b c; d e f] with x' = a x + b y + c */
  function aff3(p, q) {
    const [x1, y1] = p[0], [x2, y2] = p[1], [x3, y3] = p[2];
    const det = x1 * (y2 - y3) - x2 * (y1 - y3) + x3 * (y1 - y2); if (Math.abs(det) < 1e-12) return null;
    const sol = k => {
      const u1 = q[0][k], u2 = q[1][k], u3 = q[2][k];
      return [(u1 * (y2 - y3) - u2 * (y1 - y3) + u3 * (y1 - y2)) / det, (x1 * (u2 - u3) - x2 * (u1 - u3) + x3 * (u1 - u2)) / det,
        (x1 * (y2 * u3 - y3 * u2) - x2 * (y1 * u3 - y3 * u1) + x3 * (y1 * u2 - y2 * u1)) / det];
    };
    const A = sol(0), B = sol(1); return [A[0], A[1], A[2], B[0], B[1], B[2]];
  }
  /* least squares affine fit */
  function affLS(p, q) {
    const n = p.length; if (n < 3) return null;
    let sxx = 0, sxy = 0, syy = 0, sx = 0, sy = 0; const bx = [0, 0, 0], by = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const [x, y] = p[i], [u, v] = q[i];
      sxx += x * x; sxy += x * y; syy += y * y; sx += x; sy += y;
      bx[0] += x * u; bx[1] += y * u; bx[2] += u; by[0] += x * v; by[1] += y * v; by[2] += v;
    }
    const M = [[sxx, sxy, sx], [sxy, syy, sy], [sx, sy, n]];
    const s1 = solve3(M, bx), s2 = solve3(M, by); if (!s1 || !s2) return null;
    return [s1[0], s1[1], s1[2], s2[0], s2[1], s2[2]];
  }
  function solve3(M, b) {
    const d = det3(M); if (Math.abs(d) < 1e-18) return null;
    return [0, 1, 2].map(c => det3(M.map((r, i) => r.map((v, j) => j === c ? b[i] : v))) / d);
  }
  function det3(m) { return m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]); }
  const ap = (A, p) => [A[0] * p[0] + A[1] * p[1] + A[2], A[3] * p[0] + A[4] * p[1] + A[5]];

  /* a grid over the picture's stars so each check is quick */
  function grid(img, cell) {
    const g = new Map(), k = (x, y) => x * 100003 + y;
    img.forEach((p, i) => { const K = k(Math.floor(p[0] / cell), Math.floor(p[1] / cell)); (g.get(K) || g.set(K, []).get(K)).push(i); });
    return { g, cell, k, img };
  }
  function score(A, G, sky, tol) {
    const pairs = [], used = new Set(); let sum = 0;
    for (let j = 0; j < sky.length; j++) {
      const q = ap(A, sky[j]), cx = Math.floor(q[0] / G.cell), cy = Math.floor(q[1] / G.cell);
      let best = -1, bd = tol;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        const L = G.g.get(G.k(cx + dx, cy + dy)); if (!L) continue;
        for (const i of L) { if (used.has(i)) continue; const p = G.img[i], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < bd) { bd = d; best = i; } }
      }
      if (best >= 0) { used.add(best); pairs.push([best, j]); sum += bd * bd; }
    }
    return { n: pairs.length, pairs, rms: pairs.length ? Math.sqrt(sum / pairs.length) : 99 };
  }
  /* is the map a plain turn, size and maybe a flip, within the scale range we expect */
  function sane(A, smin, smax) {
    const sx = Math.hypot(A[0], A[3]), sy = Math.hypot(A[1], A[4]);
    if (!(sx > smin && sx < smax) || Math.abs(sx / sy - 1) > 0.08) return false;
    const cosk = (A[0] * A[1] + A[3] * A[4]) / (sx * sy); return Math.abs(cosk) < 0.08;
  }

  /* find the turn, size and shift that lays the reference points (sky) onto the picture's stars (img).
     Both lists are brightest first. Returns null when nothing lines up well enough. */
  function fit(img, sky, smin, smax, tolF, opt) {
    opt = opt || {};
    const Q = 40, key = (a, b) => a * 1000 + b;
    const Gtop = grid(img.slice(0, 45), tolF), Gall = grid(img, tolF), skyTop = sky.slice(0, Math.min(sky.length, 150));
    let best = null;
    /* first the brightest few, then wider sets: picture brightness and catalog brightness never line up exactly */
    for (const [ni, ns] of (opt.cfg || [[20, 36], [28, 60], [18, 90], [34, 120]])) {
      const NI = Math.min(ni, img.length), NS = Math.min(ns, sky.length);
      const ti = tris(img, NI), ts = tris(sky, NS), bucket = new Map();
      ts.forEach(t => { const k = key(Math.round(t.r1 * Q), Math.round(t.r2 * Q)); (bucket.get(k) || bucket.set(k, []).get(k)).push(t); });
      let tries = 0;
      outer: for (const t of ti) {
        const a = Math.round(t.r1 * Q), b = Math.round(t.r2 * Q);
        for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) {
          const L = bucket.get(key(a + da, b + db)); if (!L) continue;
          for (const u of L) {
            if (Math.abs(u.r1 - t.r1) > 0.02 || Math.abs(u.r2 - t.r2) > 0.02) continue;
            const sc = t.L / u.L; if (sc < smin || sc > smax) continue;
            const A = aff3(u.v.map(i => sky[i]), t.v.map(i => img[i])); if (!A || !sane(A, smin, smax)) continue;
            if (++tries > (opt.tries || 8000)) break outer;
            const s = score(A, Gtop, skyTop, tolF);
            if (s.n >= 6 && (!best || s.n > best.n || (s.n === best.n && s.rms < best.rms))) best = Object.assign(s, { A });
            if (best && best.n >= 14) break outer;
          }
        }
      }
      if (best && best.n >= 10) break;
    }
    if (!best) return { ok: false, why: 'none' };
    /* refine with every star we can pair */
    let A = best.A, s = best;
    for (let it = 0; it < 3; it++) {
      s = score(A, Gall, sky, tolF * (it ? 1 : 1.5));
      const B = affLS(s.pairs.map(p => sky[p[1]]), s.pairs.map(p => img[p[0]])); if (!B || !sane(B, smin, smax)) break; A = B;
    }
    s = score(A, Gall, sky, tolF);
    /* a real match explains most of the brightest stars in the picture; a chance one explains very few */
    const top = Math.min(30, img.length), hit = new Set(s.pairs.map(p => p[0])); let nTop = 0;
    for (let i = 0; i < top; i++) if (hit.has(i)) nTop++;
    const ok = s.n >= 10 && nTop >= Math.max(8, top * 0.35) && s.rms <= tolF * 0.7;
    return { ok, why: ok ? '' : 'weak', A, n: s.n, nTop, rms: s.rms, pairs: s.pairs };
  }

  function match(det, field, ra0, dec0, opt) {
    opt = opt || {};
    const W = det.w, H = det.h, img = det.stars.map(s => [s.x, s.y]);
    if (img.length < 6) return { ok: false, why: 'Too few stars stood out in the picture to match.' };
    const sky = [], skyS = [];
    field.stars.forEach(s => { const t = tan(ra0, dec0, s.ra, s.dec); if (t) { sky.push(t); skyS.push(s); } });
    if (sky.length < 6) return { ok: false, why: 'The catalog has too few stars here.' };
    /* expected pixels per degree: Seestar S30 Pro, 160 mm lens, 2.9 micron pixels, full frame 3840 wide */
    const nomFull = 3600 / 3.74, longSide = Math.max(W, H), nom = nomFull * longSide / 3840;
    const smin = nom * (opt.smin || 0.3), smax = nom * (opt.smax || 3);
    const tolF = Math.max(2.5, longSide / 600);
    const f = fit(img, sky, smin, smax, tolF);
    if (f.why === 'none') return { ok: false, why: 'The stars in the picture did not line up with the catalog for this target. It may be a different target, or a very cropped or zoomed picture.' };
    if (!f.ok) return { ok: false, why: 'The stars in the picture did not line up well enough with the catalog for this target, so nothing is shown rather than a wrong match.' };
    return { ok: true, A: f.A, n: f.n, nTop: f.nTop, rms: f.rms, seen: new Set(f.pairs.map(p => skyS[p[1]].id)), W, H, ra0, dec0 };
  }

  /* the brightest stars of a picture, as points on a 1000 wide scale, small enough to keep with the picture */
  function points(src, max) {
    const d = detect(src, { maxDim: 1000, max: max || 40, bottom: 0.12 }), k = 1000 / Math.max(d.w, d.h);
    return d.stars.map(s => [Math.round(s.x * k * 10) / 10, Math.round(s.y * k * 10) / 10]);
  }
  /* do two pictures show the same stars, in any turn, flip, crop or edit. Same shot or same field, true or false */
  function sameStars(a, b) {
    if (!a || !b || a.length < 10 || b.length < 10) return null;
    const o = { cfg: [[20, 26], [30, 40]], tries: 2500 };
    let f = fit(a, b, 0.35, 2.9, 3, o); if (f.ok) return { n: f.n };
    f = fit(b, a, 0.35, 2.9, 3, o); return f.ok ? { n: f.n } : false;
  }

  function inv(A) {
    const d = A[0] * A[4] - A[1] * A[3];
    return [A[4] / d, -A[1] / d, (A[1] * A[5] - A[4] * A[2]) / d, -A[3] / d, A[0] / d, (A[3] * A[2] - A[0] * A[5]) / d];
  }
  function toPixel(m, ra, dec) { const t = tan(m.ra0, m.dec0, ra, dec); if (!t) return null; const p = ap(m.A, t); return { x: p[0], y: p[1] }; }
  function toSky(m, x, y) { const t = ap(inv(m.A), [x, y]); return untan(m.ra0, m.dec0, t[0], t[1]); }

  function star(s, m, seen) {
    const p = toPixel(m, s.ra, s.dec);
    return {
      id: s.id, ra: s.ra, dec: s.dec, x: p ? p.x : null, y: p ? p.y : null, g: s.g, c: s.c,
      ly: s.d != null ? s.d * PC2LY : null, lyLo: s.lo != null ? s.lo * PC2LY : null, lyHi: s.hi != null ? s.hi * PC2LY : null,
      dist: s.d != null ? 'measured' : 'none', seen: !!seen, name: s.n || null, sp: s.sp || null, kind: s.k || null, member: s.m || null, memberProb: s.mp || null
    };
  }

  async function build(src, id, takenMs, opt) {
    await loadCat();
    const t = cat.find(x => x.id === id); if (!t) return { ok: false, why: 'Unknown target.' };
    let field;
    try { field = await loadField(id); } catch (e) { return { ok: false, why: 'The star data for this target is not in the app yet.', noField: true }; }
    opt = opt || {};
    let r, base;
    const sv = opt.saved;
    if (sv && sv.v === 1 && sv.A && sv.fieldBuilt === field.built) { /* matched before: no need to look again */
      r = { ok: true, A: sv.A, n: sv.n, nTop: sv.nTop, rms: sv.rms, seen: new Set(sv.seen), W: sv.W, H: sv.H, ra0: sv.ra0, dec0: sv.dec0 };
      base = { w: sv.W, h: sv.H, found: sv.found, takenMs: takenMs || null, fromSaved: true };
    } else {
      const W0 = src.naturalWidth || src.width, H0 = src.naturalHeight || src.height;
      const det = detect(src, opt);
      r = match(det, field, t.ra, t.dec, opt);
      base = { w: W0, h: H0, found: det.stars.length, takenMs: takenMs || null };
    }
    if (!r.ok) return Object.assign(base, r);
    const m = Object.assign(base, r);
    const c = toSky(m, m.W / 2, m.H / 2), up = toSky(m, m.W / 2, m.H / 2 - 100);
    const tc = tan(c.ra, c.dec, up.ra, up.dec);
    m.center = c; m.upPA = ((Math.atan2(tc[0], tc[1]) / D2R) + 360) % 360; /* compass direction of picture-up: 0 north, 90 east */
    m.mirror = (m.A[0] * m.A[4] - m.A[1] * m.A[3]) < 0; /* north up with east on the left is the normal view */
    m.scale = 3600 / Math.sqrt(Math.abs(m.A[0] * m.A[4] - m.A[1] * m.A[3]));
    m.fov = { w: m.W * m.scale / 3600, h: m.H * m.scale / 3600 };
    m.matched = r.n;
    const inside = s => { const p = toPixel(m, s.ra, s.dec); return p && p.x >= 0 && p.y >= 0 && p.x < m.W && p.y < m.H; };
    m.stars = field.stars.filter(inside).map(s => star(s, m, r.seen.has(s.id)));
    m.field = field;
    /* the target and other catalogued objects in the frame, each at its published distance */
    m.layers = [];
    cat.forEach(o => {
      const p = toPixel(m, o.ra, o.dec); if (!p || p.x < -m.W * 0.1 || p.y < -m.H * 0.1 || p.x > m.W * 1.1 || p.y > m.H * 1.1) return;
      const ab = about[o.id] || {}, d = parseDist(ab.d);
      m.layers.push({ id: o.id, name: o.name, kind: o.kind, type: o.type, x: p.x, y: p.y, sizeArcmin: o.maj || null, main: o.id === id,
        ly: d ? d.mid : null, lyLo: d ? d.lo : null, lyHi: d ? d.hi : null, range: d ? d.range : false, dist: d ? 'measured' : 'none', words: ab.d || null, src: ab.ds || null });
    });
    m.layers.sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0));
    m.save = { v: 1, A: m.A, n: r.n, nTop: r.nTop, rms: r.rms, seen: Array.from(r.seen), W: m.W, H: m.H, ra0: m.ra0, dec0: m.dec0, found: base.found, fieldBuilt: field.built };
    m.src = { stars: field.src.stars, dist: field.src.dist, names: field.src.names, members: field.src.members, layers: 'Published distances listed with each target in the app', fieldBuilt: field.built };
    return m;
  }

  /* stars with distances anywhere in the field around the target, nearest first */
  function pathStars(m, maxLy) {
    if (!m || !m.field) return [];
    return m.field.stars.filter(s => s.d != null && (!maxLy || s.d * PC2LY <= maxLy)).map(s => star(s, m, m.seen && m.seen.has(s.id))).sort((a, b) => a.ly - b.ly);
  }

  window.Model3D = { version: 1, build, detect, loadField, pathStars, toPixel, toSky, points, sameStars, _tan: tan, _match: match };
})();
