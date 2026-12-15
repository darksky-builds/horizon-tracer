/* My Sky: the planets and the Moon, so a picture of Jupiter or the Moon has a real place too.
   Planets use NASA JPL's approximate Keplerian elements (E. M. Standish, Table 1, valid 1800 to 2050,
   https://ssd.jpl.nasa.gov/planets/approx_pos.html), good to well under a degree for these dates.
   The Moon uses the Meeus terms already in ../night/sky.js. Light travel time is left out, a few
   thousandths of a degree at most. Everything here runs on the device. */
(function () {
  'use strict';
  const D2R = Math.PI / 180, AU_KM = 149597870.7, LY_KM = 9460730472580.8, EPS = 23.43928 * D2R;
  /* a, e, I, L, long. peri, long. node, then rates per Julian century (JPL Table 1) */
  const EL = {
    EMB: [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0, 0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0],
    Mercury: [0.38709927, 0.20563593, 7.00497902, 252.25032350, 77.45779628, 48.33076593, 0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
    Venus: [0.72333566, 0.00677672, 3.39467605, 181.97909950, 131.60246718, 76.67984255, 0.00000390, -0.00004107, -0.00078890, 58517.81538729, 0.00268329, -0.27769418],
    Mars: [1.52371034, 0.09339410, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
    Jupiter: [5.20288700, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
    Saturn: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.00125060, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
    Uranus: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.95427630, 74.01692503, -0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
    Neptune: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574, 0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]
  };
  const cen = ms => (ms / 86400000 + 2440587.5 - 2451545.0) / 36525;
  /* heliocentric position, J2000 equator, in au */
  function helio(name, T) {
    const k = EL[name], a = k[0] + k[6] * T, e = k[1] + k[7] * T, I = (k[2] + k[8] * T) * D2R, L = k[3] + k[9] * T,
      wb = k[4] + k[10] * T, Om = k[5] + k[11] * T, w = (wb - Om) * D2R, O = Om * D2R;
    let M = ((L - wb) % 360 + 540) % 360 - 180; M *= D2R;
    let E = M + e * Math.sin(M);
    for (let i = 0; i < 12; i++) { const d = (M - (E - e * Math.sin(E))) / (1 - e * Math.cos(E)); E += d; if (Math.abs(d) < 1e-9) break; }
    const xp = a * (Math.cos(E) - e), yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
    const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(O), sO = Math.sin(O), cI = Math.cos(I), sI = Math.sin(I);
    const x = (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp,
      y = (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp,
      z = (sw * sI) * xp + (cw * sI) * yp;
    return [x, Math.cos(EPS) * y - Math.sin(EPS) * z, Math.sin(EPS) * y + Math.cos(EPS) * z];
  }
  const BODIES = [
    { id: 'Moon', kind: 'moon', type: "Earth's moon", km: 3474.8 },
    { id: 'Mercury', kind: 'planet', type: 'Planet', km: 4879 },
    { id: 'Venus', kind: 'planet', type: 'Planet', km: 12104 },
    { id: 'Mars', kind: 'planet', type: 'Planet', km: 6779 },
    { id: 'Jupiter', kind: 'planet', type: 'Planet', km: 139820 },
    { id: 'Saturn', kind: 'planet', type: 'Planet', km: 116460 },
    { id: 'Uranus', kind: 'planet', type: 'Planet', km: 50724 },
    { id: 'Neptune', kind: 'planet', type: 'Planet', km: 49244 }
  ];
  /* where a body was at a moment: right ascension and declination from Earth's centre (J2000, degrees),
     distance from Earth in km, and the Sun and the body around it, in au on the J2000 equator */
  function at(id, ms) {
    const T = cen(ms), earth = helio('EMB', T);
    let g, helioB;
    if (id === 'Moon') {
      const S = window.NSKY; if (!S) return null;
      const f = S.frame(ms, 0, 0), m = S.moon(f);
      /* sky.js gives the Moon as seen from a spot on the equator at Greenwich. Put the Earth's radius back for the centre's view */
      const wv = [m.v[0] * m.dist, m.v[1] * m.dist + 6378.14, m.v[2] * m.dist], J = f.j2000;
      const eq = [J[0] * wv[0] + J[3] * wv[1] + J[6] * wv[2], J[1] * wv[0] + J[4] * wv[1] + J[7] * wv[2], J[2] * wv[0] + J[5] * wv[1] + J[8] * wv[2]];
      g = eq.map(v => v / AU_KM); helioB = earth.map((v, i) => v + g[i]);
    } else {
      if (!EL[id]) return null;
      helioB = helio(id, T); g = helioB.map((v, i) => v - earth[i]);
    }
    const r = Math.hypot(g[0], g[1], g[2]);
    let ra = Math.atan2(g[1], g[0]) / D2R; if (ra < 0) ra += 360;
    return { ra, dec: Math.asin(g[2] / r) / D2R, km: r * AU_KM, ly: r * AU_KM / LY_KM, helio: helioB, earth };
  }
  window.MySkySolar = { BODIES, at, AU_KM, LY_KM };
})();
