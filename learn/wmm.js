/* Compass declination from NOAA/NCEI World Magnetic Model 2025 (coefficients public domain, valid 2025 to 2030).
   Field maths adapted from the magvar package by Darren Yeates (MIT licence). Runs on the device, no network. */
const WMM = (() => {
  const G=[[0],[-29351.8,-1410.8],[-2556.6,2951.1,1649.3],[1361,-2404.1,1243.8,453.6],[895,799.5,55.7,-281.1,12.1],[-233.2,368.9,187.2,-138.7,-142,20.9],[64.4,63.8,76.9,-115.7,-40.9,14.9,-60.7],[79.5,-77,-8.8,59.3,15.8,2.5,-11.1,14.2],[23.2,10.8,-17.5,2,-21.7,16.9,15,-16.8,0.9],[4.6,7.8,3,-0.2,-2.5,-13.1,2.4,8.6,-8.7,-12.9],[-1.3,-6.4,0.2,2,-1,-0.6,-0.9,1.5,0.9,-2.7,-3.9],[2.9,-1.5,-2.5,2.4,-0.6,-0.1,-0.6,-0.1,1.1,-1,-0.2,2.6],[-2,-0.2,0.3,1.2,-1.3,0.6,0.6,0.5,-0.1,-0.4,-0.2,-1.3,-0.7]], H=[[0],[0,4545.4],[0,-3133.6,-815.1],[0,-56.6,237.5,-549.5],[0,278.6,-133.9,212,-375.6],[0,45.4,220.2,-122.9,43,106.1],[0,-18.4,16.8,48.8,-59.8,10.9,72.7],[0,-48.9,-14.4,-1,23.4,-7.4,-25.1,-2.3],[0,7.1,-12.6,11.4,-9.7,12.7,0.7,-5.2,3.9],[0,-24.8,12.2,8.3,-3.3,-5.2,7.2,-0.6,0.8,10],[0,3.3,0,2.4,5.3,-9.1,0.4,-4.2,-3.8,0.9,-9.1],[0,0,2.9,-0.6,0.2,0.5,-0.3,-1.2,-1.7,-2.9,-1.8,-2.3],[0,-1.3,0.7,1,-1.4,0,0.6,-0.1,0.8,0.1,-1,0.1,0.2]], GT=[[0],[12,9.7],[-11.6,-5.2,-8],[-1.3,-4.2,0.4,-15.6],[-1.6,-2.4,-6,5.6,-7],[0.6,1.4,0,0.6,2.2,0.9],[-0.2,-0.4,0.9,1.2,-0.9,0.3,0.9],[0,-0.1,-0.1,0.5,-0.1,-0.8,-0.8,0.8],[-0.1,0.2,0,0.5,-0.1,0.3,0.2,0,0.2],[0,-0.1,0.1,0.3,-0.3,0,0.3,-0.1,0.1,-0.1],[0.1,0,0.1,0.1,0,-0.3,0,-0.1,-0.1,0,0],[0,0,0,0,0,-0.1,0,0,-0.1,-0.1,-0.1,-0.1],[0,0,0,0,0,0,0.1,0,0,0,-0.1,0,-0.1]], HT=[[0],[0,-21.5],[0,-27.7,-12.1],[0,4,-0.3,-4.1],[0,-1.1,4.1,1.6,-4.4],[0,-0.5,2.2,0.4,1.7,1.9],[0,0.3,-1.6,-0.4,0.9,0.7,0.9],[0,0.6,0.5,-0.8,0,-1,0.6,-0.2],[0,-0.2,0.5,-0.4,0.4,-0.5,-0.6,0.3,0.2],[0,-0.3,0.3,-0.3,0.3,0.2,-0.1,-0.2,0.4,0.1],[0,0,0,-0.2,0.1,-0.1,0.1,0,-0.1,0.2,0],[0,0,0.1,0,0.1,0,0,0.1,0,0,0,0],[0,0,0,-0.1,0.1,0,0,0,0,0,0,0,-0.1]];
  const N = 12, a = 6378.137, b = 6356.7523142, r0 = 6371.2, R = Math.PI / 180;
  const root = [], roots = [];
  for (let n = 2; n <= N; n++) root[n] = Math.sqrt((2 * n - 1) / (2 * n));
  for (let m = 0; m <= N; m++) { roots[m] = []; for (let n = Math.max(m + 1, 2); n <= N; n++) roots[m][n] = [Math.sqrt((n - 1) * (n - 1) - m * m), 1 / Math.sqrt(n * n - m * m)]; }
  function decYear(ms) { const d = new Date(ms), y = d.getUTCFullYear(), s = Date.UTC(y, 0, 1); return y + (ms - s) / (Date.UTC(y + 1, 0, 1) - s); }
  /* declination in degrees, east positive, at sea level */
  function decl(lat, lon, ms) {
    const yr = decYear(ms == null ? Date.now() : ms), dy = yr - 2025, g = [], h = [];
    for (let n = 0; n <= N; n++) { g[n] = []; h[n] = []; for (let m = 0; m <= n; m++) { g[n][m] = G[n][m] + dy * GT[n][m]; h[n][m] = H[n][m] + dy * HT[n][m]; } }
    const la = lat * R, lo = lon * R, sl = Math.sin(la), cl = Math.cos(la);
    const sr = Math.sqrt(a * a * cl * cl + b * b * sl * sl), th = Math.atan2(cl * a * a, sl * b * b);
    const r = Math.sqrt((a ** 4 - (a ** 4 - b ** 4) * sl * sl) / (a * a - (a * a - b * b) * sl * sl));
    const c = Math.cos(th), s = Math.sin(th), invS = 1 / (s + (s === 0 ? 1e-8 : 0)), P = [], DP = [];
    for (let n = 0; n <= N; n++) { P[n] = new Array(N + 1).fill(0); DP[n] = new Array(N + 1).fill(0); }
    P[0][0] = 1; P[1][1] = s; DP[1][1] = c; P[1][0] = c; DP[1][0] = -s;
    for (let n = 2; n <= N; n++) { P[n][n] = P[n - 1][n - 1] * s * root[n]; DP[n][n] = (DP[n - 1][n - 1] * s + P[n - 1][n - 1] * c) * root[n]; }
    for (let m = 0; m <= N; m++) for (let n = Math.max(m + 1, 2); n <= N; n++) {
      const q = roots[m][n];
      P[n][m] = (P[n - 1][m] * c * (2 * n - 1) - P[n - 2][m] * q[0]) * q[1];
      DP[n][m] = ((DP[n - 1][m] * c - P[n - 1][m] * s) * (2 * n - 1) - DP[n - 2][m] * q[0]) * q[1];
    }
    const f0 = r0 / r; let fn = f0 * f0, BR = 0, BT = 0, BP = 0;
    for (let n = 1; n <= N; n++) {
      let c1 = 0, c2 = 0, c3 = 0;
      for (let m = 0; m <= n; m++) {
        const cm = Math.cos(m * lo), sm = Math.sin(m * lo), t = g[n][m] * cm + h[n][m] * sm;
        c1 += t * P[n][m]; c2 += t * DP[n][m]; c3 += m * (g[n][m] * sm - h[n][m] * cm) * P[n][m];
      }
      fn *= f0; BR += (n + 1) * c1 * fn; BT -= c2 * fn; BP += c3 * fn * invS;
    }
    const psi = th - (Math.PI / 2 - la), x = -BT * Math.cos(psi) - BR * Math.sin(psi), y = BP;
    return Math.atan2(y, x) / R;
  }
  return { decl, valid: ms => { const y = decYear(ms == null ? Date.now() : ms); return y >= 2025 && y < 2030; } };
})();
