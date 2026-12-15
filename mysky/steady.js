/* My Sky, steady device aiming.
   Two small pieces with no outside parts, so they can be checked on their own.
   aim() smooths the device's orientation. Small shakes are filtered hard, real turns pass through fast,
   and a single wild reading (a sensor glitch) is dropped unless the next reading agrees with it.
   heading() keeps the compass correction steady. It settles once at the start, then only nudges slowly,
   and only from readings taken while the device is held in a way the compass can be trusted. */
(function (root) {
  'use strict';
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const norm = a => { const l = Math.hypot(a[0], a[1], a[2], a[3]) || 1; return [a[0] / l, a[1] / l, a[2] / l, a[3] / l]; };
  const angle = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(dot(a, b))));
  function slerp(a, b, t) {
    let d = dot(a, b), c = b;
    if (d < 0) { d = -d; c = [-b[0], -b[1], -b[2], -b[3]]; }
    if (d > 0.9995) return norm([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t, a[3] + (c[3] - a[3]) * t]);
    const th = Math.acos(d), s = Math.sin(th), wa = Math.sin((1 - t) * th) / s, wb = Math.sin(t * th) / s;
    return [a[0] * wa + c[0] * wb, a[1] * wa + c[1] * wb, a[2] * wa + c[2] * wb, a[3] * wa + c[3] * wb];
  }
  const k = (fc, dt) => 1 / (1 + 1 / (2 * Math.PI * fc * dt));

  /* minCut in Hz is how calm it is when still, beta is how fast it opens up as you turn (per radian a second),
     still is the turning speed that still counts as a resting hand */
  function aim(o) {
    o = o || {};
    const minCut = o.minCut || 0.45, beta = o.beta || 10, still = o.still == null ? 0.08 : o.still, dCut = 1.2, spike = o.spike || 0.5;
    const S = { q: null, t: 0, speed: 0, pend: null, n: 0, dropped: 0, tr: null, hist: [] };
    S.push = function (raw, tMs) {
      const r = norm(raw);
      if (!S.q) { S.q = r; S.tr = r; S.t = tMs; S.n = 1; S.hist = [[tMs, r]]; return; }
      let dt = (tMs - S.t) / 1000; S.t = tMs;
      if (!(dt > 0)) dt = 1 / 60; else if (dt > 0.25) dt = 0.25;
      const a = angle(S.q, r);
      /* no hand turns a tablet half a radian in a few hundredths of a second, so one such reading is a glitch */
      if (a > spike && dt < 0.08) {
        if (!S.pend || angle(S.pend, r) > 0.17) { S.pend = r; S.dropped++; return; }
      }
      S.pend = null;
      /* how fast the device turns is measured over the last eighth of a second of a lightly smoothed reading,
         so sensor noise doesn't look like turning and open the filter up */
      S.tr = slerp(S.tr, r, k(4, dt));
      S.hist.push([tMs, S.tr]); while (S.hist.length > 2 && tMs - S.hist[1][0] >= 125) S.hist.shift();
      const h0 = S.hist[0], span = Math.max(0.016, (tMs - h0[0]) / 1000);
      S.speed += (angle(h0[1], S.tr) / span - S.speed) * k(dCut * 2, dt);
      /* turning slower than about 5 degrees a second counts as holding still */
      S.q = slerp(S.q, r, k(minCut + beta * Math.max(0, S.speed - still), dt));
      S.n++;
    };
    S.reset = function (q) { S.q = q ? norm(q) : null; S.tr = S.q; S.hist = S.q ? [[S.t, S.q]] : []; S.speed = 0; S.pend = null; };
    return S;
  }

  const wrapS = a => { a = ((a % 360) + 360) % 360; return a > 180 ? a - 360 : a; };
  function cmean(list) { let s = 0, c = 0; list.forEach(d => { s += Math.sin(d * Math.PI / 180); c += Math.cos(d * Math.PI / 180); }); return Math.atan2(s, c) * 180 / Math.PI; }
  /* offset in degrees, good says the reading was taken while the compass can be trusted */
  function heading() {
    const H = { off: null, state: 'none', first: [], t0: 0, last: 0, odd: 0 };
    H.push = function (s, good, tMs) {
      if (H.off == null) {
        if (!H.first.length) H.t0 = tMs;
        H.first.push({ s, good });
        const g = H.first.filter(x => x.good).map(x => x.s);
        if (g.length >= 20 || tMs - H.t0 > 600) {
          const use = g.length >= 3 ? g : H.first.map(x => x.s);
          H.off = wrapS(cmean(use)); H.state = g.length >= 3 ? 'locked' : 'rough'; H.last = tMs; H.first = [];
        }
        return;
      }
      let dt = (tMs - H.last) / 1000; H.last = tMs; if (!(dt > 0)) dt = 1 / 60; else if (dt > 0.25) dt = 0.25;
      if (!good) return;
      const e = wrapS(s - H.off);
      if (H.state === 'rough') { H.off = wrapS(H.off + e * (1 - Math.exp(-dt / 0.8))); H.odd += dt; if (H.odd > 1.5) { H.state = 'locked'; H.odd = 0; } return; }
      if (Math.abs(e) < 20) { H.odd = 0; H.off = wrapS(H.off + e * (1 - Math.exp(-dt / 5))); return; }
      /* a big difference has to hold for a while before it counts, then it glides over */
      H.odd += dt;
      if (H.odd > 1.5) H.off = wrapS(H.off + e * (1 - Math.exp(-dt / 0.7)));
    };
    return H;
  }

  const api = { aim, heading, angle, slerp };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MySkySteady = api;
})(typeof window !== 'undefined' ? window : globalThis);
