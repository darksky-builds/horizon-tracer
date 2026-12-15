/* Built from Sky Planner's own source (same code the app runs). Do not edit here. */
/* Sky mask planner core: grid parsing, astronomy, horizon maths. No DOM. */
(function (root) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;

  /* ---------- UTM / MGRS ---------- */
  function utmToLL(zone, north, E, N) {
    const a = 6378137, f = 1 / 298.257223563, n = f / (2 - f), k0 = 0.9996;
    const n2 = n * n, n3 = n2 * n, n4 = n3 * n;
    const A = a / (1 + n) * (1 + n2 / 4 + n4 / 64);
    const B = [n / 2 - 2 * n2 / 3 + 37 * n3 / 96 - n4 / 360, n2 / 48 + n3 / 15 - 437 * n4 / 1440,
      17 * n3 / 480 - 37 * n4 / 840, 4397 * n4 / 161280];
    const Dl = [2 * n - 2 * n2 / 3 - 2 * n3 + 116 * n4 / 45, 7 * n2 / 3 - 8 * n3 / 5 - 227 * n4 / 45,
      56 * n3 / 15 - 136 * n4 / 35, 4279 * n4 / 630];
    const xi = (north ? N : N - 1e7) / (k0 * A), eta = (E - 500000) / (k0 * A);
    let xi2 = xi, eta2 = eta;
    for (let j = 1; j <= 4; j++) {
      xi2 -= B[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
      eta2 -= B[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
    }
    const chi = Math.asin(Math.sin(xi2) / Math.cosh(eta2));
    let phi = chi;
    for (let j = 1; j <= 4; j++) phi += Dl[j - 1] * Math.sin(2 * j * chi);
    const lam = ((zone - 1) * 6 - 180 + 3) * D2R + Math.atan2(Math.sinh(eta2), Math.cos(xi2));
    return { lat: phi * R2D, lon: lam * R2D };
  }

  const BANDS = 'CDEFGHJKLMNPQRSTUVWX', COLSETS = ['ABCDEFGH', 'JKLMNPQR', 'STUVWXYZ'], ROWS = 'ABCDEFGHJKLMNPQRSTUV';

  function parseMGRS(input) {
    const s = String(input || '').toUpperCase().replace(/[\s\-.,]/g, '');
    const m = /^(\d{1,2})([C-HJ-NP-X])([A-HJ-NP-Z])([A-HJ-NP-V])(\d*)$/.exec(s);
    if (!m) return { error: 'Use a grid like 11S LT 8007 7606, or latitude and longitude like 41.66, -77.82' };
    const zone = +m[1];
    if (zone < 1 || zone > 60) return { error: 'Zone must be 1 to 60' };
    const d = m[5];
    if (d.length > 10) return { error: 'Use at most 5 easting and 5 northing digits' };
    if (d.length % 2) return { error: 'Use the same number of easting and northing digits' };
    if (!d.length) return { error: 'Add the easting and northing digits after the square letters' };
    const h = d.length / 2, size = Math.pow(10, 5 - h);
    const eIn = +d.slice(0, h) * size, nIn = +d.slice(h) * size;
    const colIdx = COLSETS[(zone - 1) % 3].indexOf(m[3]);
    if (colIdx < 0) return { error: 'Square letter ' + m[3] + ' does not exist in zone ' + zone };
    const E = (colIdx + 1) * 100000 + eIn + size / 2;
    let rowIdx = ROWS.indexOf(m[4]);
    if (zone % 2 === 0) rowIdx = (rowIdx - 5 + 20) % 20;
    const bi = BANDS.indexOf(m[2]), latMin = -80 + 8 * bi, latMax = bi === 19 ? 84 : latMin + 8, north = bi >= 10;
    for (let k = 0; k < 6; k++) {
      const N = k * 2000000 + rowIdx * 100000 + nIn + size / 2;
      if (N > 1e7) break;
      const ll = utmToLL(zone, north, E, N), lo = utmToLL(zone, north, E, N - size / 2).lat, hi = utmToLL(zone, north, E, N + size / 2).lat;
      if (hi >= latMin - 1e-6 && lo <= latMax + 1e-6) /* the square touches the band, even if its middle sits just past the edge */
        return { lat: ll.lat, lon: ll.lon, zone, band: m[2], e: E, n: N, precision: size,
          display: zone + m[2] + ' ' + m[3] + m[4] + ' ' + d.slice(0, h) + ' ' + d.slice(h) };
    }
    return { error: 'That square is not inside latitude band ' + m[2] };
  }

  /* Decimal latitude and longitude, like "41.6628, -77.8155" or "41.6628 N 77.8155 W". */
  function parseLatLon(input) {
    const s = String(input || '').trim().toUpperCase();
    const m = /^([+-]?\d{1,2}(?:\.\d+)?)\s*°?\s*([NS])?[\s,;]+([+-]?\d{1,3}(?:\.\d+)?)\s*°?\s*([EW])?$/.exec(s);
    if (!m) return null;
    let lat = +m[1], lon = +m[3];
    if (m[2] === 'S') lat = -Math.abs(lat);
    if (m[4] === 'W') lon = -Math.abs(lon);
    if (Math.abs(lat) > 84 || Math.abs(lon) > 180) return { error: 'Latitude must be within 84 degrees and longitude within 180' };
    const dec = Math.min((m[1].split('.')[1] || '').length, (m[3].split('.')[1] || '').length);
    return { lat, lon, precision: dec >= 5 ? 1 : dec === 4 ? 10 : dec === 3 ? 100 : 1000,
      display: lat.toFixed(5) + ', ' + lon.toFixed(5) };
  }

  function parsePlace(input) {
    const ll = parseLatLon(input);
    if (ll) return ll;
    return parseMGRS(input);
  }

  /* ---------- astronomy ---------- */
  const jd = ms => ms / 86400000 + 2440587.5;
  function gmst(j) {
    const T = j - 2451545.0;
    return (((280.46061837 + 360.98564736629 * T + 0.000387933 * Math.pow(T / 36525, 2)) % 360) + 360) % 360;
  }
  function precess(raDeg, decDeg, years) {
    const ra = raDeg * D2R, dec = decDeg * D2R;
    return [raDeg + (3.07496 + 1.33621 * Math.sin(ra) * Math.tan(dec)) * 15 / 3600 * years,
      decDeg + 20.0431 * Math.cos(ra) / 3600 * years];
  }
  function altAz(raDeg, decDeg, latDeg, lonDeg, j) {
    const H = (gmst(j) + lonDeg - raDeg) * D2R, lat = latDeg * D2R, dec = decDeg * D2R;
    const alt = Math.asin(Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(H));
    const az = Math.atan2(-Math.cos(dec) * Math.sin(H), Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(H));
    return { alt: alt * R2D, az: ((az * R2D) + 360) % 360 };
  }
  function sunEcl(j) {
    const n = j - 2451545.0, L = 280.460 + 0.9856474 * n, g = (357.528 + 0.9856003 * n) * D2R;
    return { lam: L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g), eps: 23.439 - 0.0000004 * n };
  }
  function sunEq(j) {
    const e = sunEcl(j), lam = e.lam * D2R, eps = e.eps * D2R;
    return { ra: ((Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)) * R2D) + 360) % 360, dec: Math.asin(Math.sin(eps) * Math.sin(lam)) * R2D };
  }
  function sunAlt(j, lat, lon) { const s = sunEq(j); return altAz(s.ra, s.dec, lat, lon, j).alt; }

  /* Moon: main terms of the Meeus (ELP 2000) series, good to about 0.05 degrees in longitude.
     Topocentric parallax is applied to altitude. Coordinates are of date, which is what altAz expects. */
  const ML = [[0,0,1,0,6288774],[2,0,-1,0,1274027],[2,0,0,0,658314],[0,0,2,0,213618],[0,1,0,0,-185116],[0,0,0,2,-114332],
    [2,0,-2,0,58793],[2,-1,-1,0,57066],[2,0,1,0,53322],[2,-1,0,0,45758],[0,1,-1,0,-40923],[1,0,0,0,-34720],[0,1,1,0,-30383],
    [2,0,0,-2,15327],[0,0,1,2,-12528],[0,0,1,-2,10980],[4,0,-1,0,10675],[0,0,3,0,10034],[4,0,-2,0,8548],[2,1,-1,0,-7888],
    [2,1,0,0,-6766],[1,0,-1,0,-5163],[1,1,0,0,4987],[2,-1,1,0,4036],[2,0,2,0,3994],[4,0,0,0,3861],[2,0,-3,0,3665],[0,1,-2,0,-2689]];
  const MB = [[0,0,0,1,5128122],[0,0,1,1,280602],[0,0,1,-1,277693],[2,0,0,-1,173237],[2,0,-1,1,55413],[2,0,-1,-1,46271],
    [2,0,0,1,32573],[0,0,2,1,17198],[2,0,1,-1,9266],[0,0,2,-1,8822],[2,-1,0,-1,8216],[2,0,-2,-1,4324],[2,0,1,1,4200]];
  const MR = [[0,0,1,0,-20905355],[2,0,-1,0,-3699111],[2,0,0,0,-2955968],[0,0,2,0,-569925],[0,1,0,0,48888],[0,0,0,2,-3149],
    [2,0,-2,0,246158],[2,-1,-1,0,-152138],[2,0,1,0,-170733],[2,-1,0,0,-204586],[0,1,-1,0,-129620],[1,0,0,0,108743],[0,1,1,0,104755]];
  function moonEcl(j) {
    const T = (j - 2451545) / 36525;
    const Lp = 218.3164477 + 481267.88123421 * T, Dm = (297.8501921 + 445267.1114034 * T) * D2R,
      M = (357.5291092 + 35999.0502909 * T) * D2R, Mp = (134.9633964 + 477198.8675055 * T) * D2R,
      F = (93.2720950 + 483202.0175233 * T) * D2R, E = 1 - 0.002516 * T;
    let l = 0, b = 0, r = 0;
    const arg = t => t[0] * Dm + t[1] * M + t[2] * Mp + t[3] * F, ef = t => Math.abs(t[1]) === 1 ? E : Math.abs(t[1]) === 2 ? E * E : 1;
    for (const t of ML) l += t[4] * ef(t) * Math.sin(arg(t));
    for (const t of MB) b += t[4] * ef(t) * Math.sin(arg(t));
    for (const t of MR) r += t[4] * ef(t) * Math.cos(arg(t));
    return { lam: Lp + l / 1e6, bet: b / 1e6, dist: 385000.56 + r / 1000, eps: 23.439291 - 0.0130042 * T };
  }
  function moonPos(j, lat, lon) {
    const m = moonEcl(j), la = m.lam * D2R, be = m.bet * D2R, ep = m.eps * D2R;
    const ra = Math.atan2(Math.sin(la) * Math.cos(ep) - Math.tan(be) * Math.sin(ep), Math.cos(la)) * R2D;
    const dec = Math.asin(Math.sin(be) * Math.cos(ep) + Math.cos(be) * Math.sin(ep) * Math.sin(la)) * R2D;
    const h = altAz((ra + 360) % 360, dec, lat, lon, j), par = Math.asin(6378.14 / m.dist) * R2D;
    const s = sunEcl(j), cpsi = Math.cos(be) * Math.cos((m.lam - s.lam) * D2R), psi = Math.acos(Math.max(-1, Math.min(1, cpsi)));
    const i = Math.atan2(149597870 * Math.sin(psi), m.dist - 149597870 * Math.cos(psi));
    const waxing = (((m.lam - s.lam) % 360) + 360) % 360 < 180;
    return { ra: (ra + 360) % 360, dec, alt: h.alt - par * Math.cos(h.alt * D2R), az: h.az, illum: (1 + Math.cos(i)) / 2, waxing };
  }
  function moonAltAz(j, lat, lon) { const m = moonPos(j, lat, lon); return { alt: m.alt, az: m.az }; }
  function sepDeg(ra1, de1, ra2, de2) {
    const a = Math.sin(de1 * D2R) * Math.sin(de2 * D2R) + Math.cos(de1 * D2R) * Math.cos(de2 * D2R) * Math.cos((ra1 - ra2) * D2R);
    return Math.acos(Math.max(-1, Math.min(1, a))) * R2D;
  }
  function sepAltAz(a1, z1, a2, z2) { return sepDeg(z1, a1, z2, a2); }

  /* Fallback list, replaced by catalog.json at start. SIMBAD ICRS J2000. */
  const TARGETS = [
    ['Andromeda Galaxy', 'M31', 'Galaxy', 0.71231, 41.2688, 'galaxy', 199.5, 70.8],
    ['Orion Nebula', 'M42', 'Emission nebula', 5.58801, -5.3876, 'emission', 66, 66],
    ['North America Nebula', 'NGC 7000', 'Emission nebula', 20.97972, 44.3300, 'emission', 120, 100],
    ['Pleiades', 'M45', 'Open cluster', 3.77339, 24.1139, 'cluster', 150, 150],
  ].map(t => ({ name: t[0], id: t[1], type: t[2], ra: t[3] * 15, dec: t[4], kind: t[5], maj: t[6], min: t[7] }));

  /* ---------- terrain ---------- */
  function decodeDem(d) {
    const bin = atob(d.b64), n = bin.length >> 1, z = new Float32Array(n);
    for (let i = 0; i < n; i++) z[i] = d.lo + (bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8)) / 100;
    return { n: d.n, half: d.half, cell: 2 * d.half / d.n, z };
  }
  function sample(g, x, y) {
    const n = g.n, c = (x + g.half) / g.cell - 0.5, r = (g.half - y) / g.cell - 0.5;
    const c0 = Math.floor(c), r0 = Math.floor(r), fc = c - c0, fr = r - r0;
    const cl = v => v < 0 ? 0 : v > n - 1 ? n - 1 : v, z = g.z;
    const a = z[cl(r0) * n + cl(c0)], b = z[cl(r0) * n + cl(c0 + 1)], c1 = z[cl(r0 + 1) * n + cl(c0)], d = z[cl(r0 + 1) * n + cl(c0 + 1)];
    return (a * (1 - fc) + b * fc) * (1 - fr) + (c1 * (1 - fc) + d * fc) * fr;
  }
  /* Near grid inside, far grid outside, blended over the last 24 m of the near grid so there is no step. */
  function makeElev(dem) {
    if (!dem) return { elev: () => 0, near: null, far: null, reach: 3000 };
    const near = decodeDem(dem.near), far = decodeDem(dem.far), e0 = near.half - 4, BL = 24;
    const elev = (x, y) => {
      const m = Math.max(Math.abs(x), Math.abs(y));
      if (m >= e0) return sample(far, x, y);
      if (m <= e0 - BL) return sample(near, x, y);
      const w = (e0 - m) / BL;
      return sample(near, x, y) * w + sample(far, x, y) * (1 - w);
    };
    return { near, far, elev, reach: far.half - far.cell };
  }

  /* ---------- horizon ---------- */
  function horizon(o) {
    const step = o.step || 0.5, N = Math.round(360 / step), elev = o.elev, ox = o.ox || 0, oy = o.oy || 0;
    const gz = elev(ox, oy), zEye = gz + o.eye, ter = new Float32Array(N), bld = new Float32Array(N);
    const range = o.range || 3000, nearHalf = o.nearHalf || 0, nearCell = o.nearCell || 4, farCell = o.farCell || 15;
    for (let i = 0; i < N; i++) {
      const az = i * step * D2R, sx = Math.sin(az), cy = Math.cos(az);
      let best = -90, t = 2;
      while (t <= range) {
        const z = elev(ox + sx * t, oy + cy * t) - t * t * 0.87 / 12742000;
        const a = Math.atan2(z - zEye, t) * R2D;
        if (a > best) best = a;
        /* never step more than half a grid cell, so a narrow ridge cannot be skipped */
        const px = Math.max(Math.abs(ox + sx * t), Math.abs(oy + cy * t));
        t += px < nearHalf ? Math.min(nearCell / 2, Math.max(1, t * 0.01)) : farCell / 2;
      }
      ter[i] = best;
    }
    for (const b of o.buildings || []) {
      const r = b.r, m = r.length / 2, p = new Float64Array(r.length);
      let base = Infinity;
      for (let k = 0; k < r.length; k += 2) { p[k] = r[k] - ox; p[k + 1] = r[k + 1] - oy; base = Math.min(base, elev(r[k], r[k + 1])); }
      const rel = base + (b.h == null ? o.assumedH : b.h) - zEye;
      if (rel <= 0) continue;
      for (let i = 0; i < N; i++) {
        const az = i * step * D2R, rx = Math.sin(az), ry = Math.cos(az);
        let tmin = Infinity;
        for (let k = 0; k < m; k++) {
          const px = p[2 * k], py = p[2 * k + 1], j = (k + 1) % m, sx = p[2 * j] - px, sy = p[2 * j + 1] - py;
          const den = rx * sy - ry * sx;
          if (Math.abs(den) < 1e-9) continue;
          const t = (px * sy - py * sx) / den, u = (px * ry - py * rx) / den;
          if (t > 0.05 && u >= 0 && u <= 1 && t < tmin) tmin = t;
        }
        if (tmin < Infinity) { const a = Math.atan2(rel, tmin) * R2D; if (a > bld[i]) bld[i] = a; }
      }
    }
    return { step, N, ter, bld, groundZ: gz, range };
  }

  /* Hand drawn floors and ceilings. A segment runs clockwise from "from" to "to". from > to wraps through north.
     A zero width segment is ignored unless it is 0 to 360. */
  function normSeg(s) {
    let f = +s.from, t = +s.to;
    if (!isFinite(f) || !isFinite(t)) return null;
    const full = t - f >= 360; /* 0 to 360 is all the way round; 360 to 0 is the same direction twice, so it covers nothing */
    f = ((f % 360) + 360) % 360; t = ((t % 360) + 360) % 360;
    if (full) return { f: 0, t: 360 };
    if (f === t) return null;
    return { f, t };
  }
  function manualLayers(segs, step) {
    const N = Math.round(360 / step), floor = new Float32Array(N), ceil = new Float32Array(N).fill(90);
    for (const s of segs) {
      const w = normSeg(s);
      if (!w) continue;
      const alt = Math.max(0, Math.min(90, +s.alt || 0));
      for (let i = 0; i < N; i++) {
        const az = i * step, inside = w.f <= w.t ? (az >= w.f && az <= w.t) : (az >= w.f || az <= w.t);
        if (!inside) continue;
        if (s.kind === 'ceiling') { if (alt < ceil[i]) ceil[i] = alt; } else if (alt > floor[i]) floor[i] = alt;
      }
    }
    return { floor, ceil };
  }

  function combine(h, man) {
    const N = h.N, lo = new Float32Array(N), src = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      let v = 0, s = 0;
      if (h.ter[i] > v) { v = h.ter[i]; s = 1; }
      if (h.bld[i] > v) { v = h.bld[i]; s = 2; }
      if (man.floor[i] > v) { v = man.floor[i]; s = 3; }
      lo[i] = v; src[i] = s;
    }
    return { N, step: h.step, lo, hi: man.ceil, src };
  }

  /* Open means above the floor and below the ceiling. Used everywhere so the rules agree. */
  const isOpen = (mk, i, alt) => alt >= mk.lo[i] && alt < mk.hi[i];
  const azIndex = (mk, az) => Math.round((((az % 360) + 360) % 360) / mk.step) % mk.N;

  function clearArcs(mk, minAlt) {
    const N = mk.N, open = new Array(N);
    let cnt = 0;
    for (let i = 0; i < N; i++) { open[i] = isOpen(mk, i, minAlt); if (open[i]) cnt++; }
    if (cnt === 0) return [];
    if (cnt === N) return [{ from: 0, to: 360, width: 360, all: true }];
    let s0 = 0;
    while (open[s0]) s0++;
    const arcs = [];
    let a = -1, n = 0;
    for (let k = 1; k <= N; k++) {
      const i = (s0 + k) % N;
      if (open[i]) { if (a < 0) { a = i; n = 0; } n++; }
      if (a >= 0 && (!open[i] || k === N)) {
        const last = (a + n - 1) % N;
        arcs.push({ from: a * mk.step, to: last * mk.step, width: n * mk.step });
        a = -1;
      }
    }
    return arcs.sort((x, y) => y.width - x.width);
  }

  function openFraction(mk, minAlt, maxAlt) {
    const top = maxAlt == null ? 90 : maxAlt;
    let open = 0, tot = 0;
    const tm = Math.sin(top * D2R) - Math.sin(minAlt * D2R);
    for (let i = 0; i < mk.N; i++) {
      tot += tm;
      const lo = Math.max(mk.lo[i], minAlt), hi = Math.min(mk.hi[i], top);
      if (hi > lo) open += Math.sin(hi * D2R) - Math.sin(lo * D2R);
    }
    return tot > 0 ? open / tot : 0;
  }

  /* ---------- Seestar S30 Pro field ----------
     160 mm focal length, Sony IMX585 3840 x 2160 at 2.9 microns, so 11.14 x 6.26 mm.
     Field = 2 atan(size / 2f) = 3.99 x 2.24 degrees; pixel scale = 206.265 x 2.9 / 160 = 3.74 arcsec. */
  const SEESTAR = { fl: 160, w: 3840, h: 2160, px: 2.9 };
  SEESTAR.fovW = 2 * Math.atan(SEESTAR.w * SEESTAR.px / 1000 / 2 / SEESTAR.fl) * R2D;
  SEESTAR.fovH = 2 * Math.atan(SEESTAR.h * SEESTAR.px / 1000 / 2 / SEESTAR.fl) * R2D;
  SEESTAR.scale = 206.265 * SEESTAR.px / SEESTAR.fl;
  function frameFit(maj, min) {
    if (maj == null) return { tier: 'unknown' };
    const W = SEESTAR.fovW * 60, H = SEESTAR.fovH * 60, mn = min == null ? maj : min, px = Math.round(maj * 60 / SEESTAR.scale);
    if (maj <= H && mn <= H) return { tier: maj < H * 0.075 ? 'small' : maj > H * 0.85 ? 'tight' : 'fits', px };
    if (maj <= W && mn <= H) return { tier: 'long', px };
    const tiles = Math.ceil(maj / (W * 0.85)) * Math.ceil(mn / (H * 0.85));
    return { tier: 'big', px, tiles };
  }

  const api = { utmToLL, parseMGRS, parseLatLon, parsePlace, jd, gmst, precess, altAz, sunEcl, sunEq, sunAlt, moonPos, moonAltAz,
    sepDeg, sepAltAz, TARGETS, decodeDem, sample, makeElev, horizon, normSeg, manualLayers, combine, isOpen, azIndex, clearArcs,
    openFraction, SEESTAR, frameFit, D2R, R2D };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Core = api;
})(typeof window !== 'undefined' ? window : globalThis);
