/* Night reel sky math. Positions are J2000 catalog coordinates carried to the date with
   IAU 1976 precession and a short nutation series, then turned to the local horizon.
   Checked against astropy (see tools in the build notes). World axes match three.js:
   x east, y up, z south. */
(function (g) {
  const D2R = Math.PI / 180, R2D = 180 / Math.PI, AS = D2R / 3600;
  const jd = ms => ms / 86400000 + 2440587.5;
  const cen = ms => (jd(ms) - 2451545) / 36525;
  function mul(a, b) { const o = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j]; return o; }
  function r1(a) { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, s, 0, -s, c]; }
  function r2(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 1, 0, s, 0, c]; }
  function r3(a) { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, -s, c, 0, 0, 0, 1]; }
  function app(m, v) { return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]]; }
  function vec(ra, dec) { const a = ra * D2R, d = dec * D2R; return [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)]; }
  function nut(T) {
    const Om = (125.04452 - 1934.136261 * T) * D2R, L = (280.4665 + 36000.7698 * T) * D2R, Lp = (218.3165 + 481267.8813 * T) * D2R;
    const dpsi = (-17.20 * Math.sin(Om) - 1.32 * Math.sin(2 * L) - 0.23 * Math.sin(2 * Lp) + 0.21 * Math.sin(2 * Om)) * AS;
    const deps = (9.20 * Math.cos(Om) + 0.57 * Math.cos(2 * L) + 0.10 * Math.cos(2 * Lp) - 0.09 * Math.cos(2 * Om)) * AS;
    const eps = (23.43929111 - 0.0130041667 * T - 1.6667e-7 * T * T + 5.0278e-7 * T * T * T) * D2R;
    return { dpsi, deps, eps };
  }
  function precNut(T) { /* J2000 mean to true equator and equinox of date */
    const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T ** 3) * AS, ze = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T ** 3) * AS,
      th = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T ** 3) * AS, n = nut(T);
    const P = mul(r3(-z), mul(r2(th), r3(-ze))), N = mul(r1(-(n.eps + n.deps)), mul(r3(-n.dpsi), r1(n.eps)));
    return { M: mul(N, P), n };
  }
  function gast(ms, n) { /* Greenwich apparent sidereal time, degrees */
    const d = jd(ms) - 2451545, T = d / 36525;
    const g = 280.46061837 + 360.98564736629 * d + 0.000387933 * T * T - T * T * T / 38710000;
    return ((g + n.dpsi * Math.cos(n.eps) * R2D) % 360 + 360) % 360;
  }
  function horiz(lst, lat) { /* true equatorial of date to world (east, up, south) */
    const p = lat * D2R, sp = Math.sin(p), cp = Math.cos(p), H = r3(lst * D2R);
    const L = [0, 1, 0, cp, 0, sp, sp, 0, -cp];
    return mul(L, H);
  }
  /* frame(ms, lat, lon) gives the matrices for one moment */
  function frame(ms, lat, lon) {
    const T = cen(ms), pn = precNut(T), lst = gast(ms, pn.n) + lon, Hm = horiz(lst, lat);
    return { ms, lat, lon, lst, date: Hm, j2000: mul(Hm, pn.M), n: pn.n, T };
  }
  const toWorld = (f, ra, dec) => app(f.j2000, vec(ra, dec));
  function altaz(v) { const alt = Math.asin(Math.max(-1, Math.min(1, v[1]))) * R2D; let az = Math.atan2(v[0], -v[2]) * R2D; return { alt, az: (az + 360) % 360 }; }
  function worldOfAltAz(alt, az) { const a = alt * D2R, z = az * D2R; return [Math.cos(a) * Math.sin(z), Math.sin(a), -Math.cos(a) * Math.cos(z)]; }
  /* Sun, Meeus chapter 25 low accuracy, about 0.01 degree */
  function sun(f) {
    const T = f.T, L0 = 280.46646 + 36000.76983 * T, M = (357.52911 + 35999.05029 * T) * D2R;
    const C = (1.914602 - 0.004817 * T) * Math.sin(M) + (0.019993 - 0.000101 * T) * Math.sin(2 * M) + 0.000289 * Math.sin(3 * M);
    const Om = (125.04 - 1934.136 * T) * D2R, lam = (L0 + C - 0.00569 - 0.00478 * Math.sin(Om)) * D2R, eps = f.n.eps + 0.00256 * Math.cos(Om) * D2R;
    const v = [Math.cos(lam), Math.cos(eps) * Math.sin(lam), Math.sin(eps) * Math.sin(lam)];
    const w = app(f.date, v); return { v: w, lamDeg: lam * R2D };
  }
  /* Moon, Meeus chapter 47 main terms, topocentric */
const ML = [[0,0,1,0,6288774],[2,0,-1,0,1274027],[2,0,0,0,658314],[0,0,2,0,213618],[0,1,0,0,-185116],[0,0,0,2,-114332],
    [2,0,-2,0,58793],[2,-1,-1,0,57066],[2,0,1,0,53322],[2,-1,0,0,45758],[0,1,-1,0,-40923],[1,0,0,0,-34720],[0,1,1,0,-30383],
    [2,0,0,-2,15327],[0,0,1,2,-12528],[0,0,1,-2,10980],[4,0,-1,0,10675],[0,0,3,0,10034],[4,0,-2,0,8548],[2,1,-1,0,-7888],
    [2,1,0,0,-6766],[1,0,-1,0,-5163],[1,1,0,0,4987],[2,-1,1,0,4036],[2,0,2,0,3994],[4,0,0,0,3861],[2,0,-3,0,3665],[0,1,-2,0,-2689]],
    MB = [[0,0,0,1,5128122],[0,0,1,1,280602],[0,0,1,-1,277693],[2,0,0,-1,173237],[2,0,-1,1,55413],[2,0,-1,-1,46271],
    [2,0,0,1,32573],[0,0,2,1,17198],[2,0,1,-1,9266],[0,0,2,-1,8822],[2,-1,0,-1,8216],[2,0,-2,-1,4324],[2,0,1,1,4200]],
    MR = [[0,0,1,0,-20905355],[2,0,-1,0,-3699111],[2,0,0,0,-2955968],[0,0,2,0,-569925],[0,1,0,0,48888],[0,0,0,2,-3149],
    [2,0,-2,0,246158],[2,-1,-1,0,-152138],[2,0,1,0,-170733],[2,-1,0,0,-204586],[0,1,-1,0,-129620],[1,0,0,0,108743],[0,1,1,0,104755]];
  function moon(f) {
    const T = f.T, Lp = 218.3164477 + 481267.88123421 * T, Dm = (297.8501921 + 445267.1114034 * T) * D2R,
      M = (357.5291092 + 35999.0502909 * T) * D2R, Mp = (134.9633964 + 477198.8675055 * T) * D2R,
      F = (93.2720950 + 483202.0175233 * T) * D2R, E = 1 - 0.002516 * T, A1 = (119.75 + 131.849 * T) * D2R,
      A2 = (53.09 + 479264.29 * T) * D2R, A3 = (313.45 + 481266.484 * T) * D2R, LpR = Lp * D2R;
    let l = 0, b = 0, r = 0;
    const arg = t => t[0] * Dm + t[1] * M + t[2] * Mp + t[3] * F, ef = t => Math.abs(t[1]) === 1 ? E : Math.abs(t[1]) === 2 ? E * E : 1;
    for (const t of ML) l += t[4] * ef(t) * Math.sin(arg(t));
    for (const t of MB) b += t[4] * ef(t) * Math.sin(arg(t));
    for (const t of MR) r += t[4] * ef(t) * Math.cos(arg(t));
    l += 3958 * Math.sin(A1) + 1962 * Math.sin(LpR - F) + 318 * Math.sin(A2);
    b += -2235 * Math.sin(LpR) + 382 * Math.sin(A3) + 175 * Math.sin(A1 - F) + 175 * Math.sin(A1 + F) + 127 * Math.sin(LpR - Mp) - 115 * Math.sin(LpR + Mp);
    const lam = (Lp + l / 1e6) * D2R + f.n.dpsi, bet = b / 1e6 * D2R, dist = 385000.56 + r / 1000, eps = f.n.eps + f.n.deps;
    const ve = [Math.cos(bet) * Math.cos(lam), Math.cos(bet) * Math.sin(lam), Math.sin(bet)];
    const v = [ve[0], Math.cos(eps) * ve[1] - Math.sin(eps) * ve[2], Math.sin(eps) * ve[1] + Math.cos(eps) * ve[2]];
    const w = app(f.date, v), lat = f.lat * D2R, Re = 6378.14, rho = Re * (1 - 0.00335 * Math.sin(lat) ** 2);
    /* observer sits rho above the centre, tipped by the gap between geocentric and geodetic latitude, which is small enough to ignore here */
    const t = [w[0] * dist, w[1] * dist - rho, w[2] * dist], n = Math.hypot(t[0], t[1], t[2]);
    const s = sun(f), el = Math.acos(Math.max(-1, Math.min(1, w[0] * s.v[0] + w[1] * s.v[1] + w[2] * s.v[2])));
    const ph = Math.atan2(149597870 * Math.sin(el), dist - 149597870 * Math.cos(el));
    return { v: [t[0] / n, t[1] / n, t[2] / n], dist: n, illum: (1 + Math.cos(ph)) / 2, sunV: s.v };
  }
  const api = { D2R, R2D, jd, frame, toWorld, vec, app, mul, altaz, worldOfAltAz, sun, moon };
  g.NSKY = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
