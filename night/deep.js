/* Night video: the flight to a target through real stars.
   Uses the app's shared 3D picture model (../mysky/model3d.js). The stars it matches in your picture are placed at
   their measured Gaia DR3 distances (Bailer-Jones and others 2021), and the target stays on a flat layer at its
   published distance. Stars nearer than the target are lifted out of the picture and flown past as real 3D points.
   Everything runs on the device. Nothing about your pictures is sent anywhere. */
(function () {
  'use strict';
  const T3 = window.THREE, D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;
  const ease = k => { k = clamp(k, 0, 1); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
  const easeOut = k => { k = clamp(k, 0, 1); return 1 - Math.pow(1 - k, 3); };
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

  /* Gaia BP-RP colour to a display colour, hot blue white to cool orange */
  const CT = [[-0.4, 0.62, 0.72, 1], [0, 0.74, 0.82, 1], [0.4, 0.93, 0.95, 1], [0.8, 1, 0.96, 0.88], [1.2, 1, 0.86, 0.68], [1.8, 1, 0.74, 0.5], [3, 1, 0.62, 0.38]];
  function bpRgb(c) {
    if (c == null || !isFinite(c)) c = 0.8; c = clamp(c, -0.4, 3);
    for (let i = 1; i < CT.length; i++) if (c <= CT[i][0]) { const k = (c - CT[i - 1][0]) / (CT[i][0] - CT[i - 1][0]); return [lerp(CT[i - 1][1], CT[i][1], k), lerp(CT[i - 1][2], CT[i][2], k), lerp(CT[i - 1][3], CT[i][3], k)]; }
    return CT[CT.length - 1].slice(1);
  }
  const GREEK = { alf: 'Alpha', bet: 'Beta', gam: 'Gamma', del: 'Delta', eps: 'Epsilon', zet: 'Zeta', eta: 'Eta', tet: 'Theta', iot: 'Iota', kap: 'Kappa', lam: 'Lambda', mu: 'Mu', nu: 'Nu', ksi: 'Xi', omi: 'Omicron', pi: 'Pi', rho: 'Rho', sig: 'Sigma', tau: 'Tau', ups: 'Upsilon', phi: 'Phi', chi: 'Chi', psi: 'Psi', ome: 'Omega' };
  function niceName(n) {
    if (!n) return '';
    n = String(n).replace(/^(V\*|\*\*|\*)\s+/, '').replace(/\s+/g, ' ').trim();
    const m = /^([a-z]{2,3})\.?(\d*)\s+(.+)$/.exec(n);
    if (m && GREEK[m[1]]) return `${GREEK[m[1]]}${m[2] ? ' ' + m[2] : ''} ${m[3]}`;
    return n;
  }

  /* ---------- take nearer stars out of the picture so they don't show twice ---------- */
  let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  async function cleanCanvas(src, pts, kx, ky, ox, oy, rMax0) {
    const w = src.width, h = src.height, c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0);
    let img; try { img = x.getImageData(0, 0, w, h); } catch (e) { return { cv: src, n: 0 }; }
    const d = img.data, k = (kx + ky) / 2, rMax = Math.max(6, Math.round(rMax0 * k));
    const at = (X, Y) => ((clamp(Math.round(Y), 0, h - 1) * w + clamp(Math.round(X), 0, w - 1)) * 4);
    const lum = i => 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
    const smp = (X, Y, ch) => { let s = 0, q = 0; const X0 = Math.round(X), Y0 = Math.round(Y); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const X2 = X0 + i, Y2 = Y0 + j; if (X2 < 0 || Y2 < 0 || X2 >= w || Y2 >= h) continue; s += d[(Y2 * w + X2) * 4 + ch]; q++; } return q ? s / q : 0; };
    let n = 0; seed = 7;
    const prof = new Float32Array(rMax + 1), ring = new Float32Array(48);
    /* a few stars at a time, then hand the screen back, so taps and scrolling stay smooth on older iPads */
    let tY = performance.now();
    for (const p of pts) {
      if (performance.now() - tY > 12) { await new Promise(r => setTimeout(r, 0)); tY = performance.now(); }
      const cx = (p.x - ox) * kx, cy = (p.y - oy) * ky;
      if (cx < -2 || cy < -2 || cx > w + 2 || cy > h + 2) continue;
      for (let r = 0; r <= rMax; r++) { let s = 0; const na = r === 0 ? 1 : 24; for (let a = 0; a < na; a++) { const t = a / na * 2 * Math.PI; s += lum(at(cx + Math.cos(t) * r, cy + Math.sin(t) * r)); } prof[r] = s / na; }
      for (let a = 0; a < 48; a++) { const t = a / 48 * 2 * Math.PI; ring[a] = lum(at(cx + Math.cos(t) * rMax, cy + Math.sin(t) * rMax)); }
      const rs = Array.from(ring).sort((a, b) => a - b), bg = rs[24], sd = Math.max(1.5, (rs[36] - rs[12]) / 1.35);
      const peak = Math.max(prof[0], prof[1]);
      if (peak - bg < Math.max(8, 3.5 * sd)) continue; /* nothing star-like here, leave the picture alone */
      let r = 1; const lim = bg + Math.max(0.04 * (peak - bg), 1.2 * sd);
      while (r < rMax - 3 && prof[r] > lim) r++;
      const Rf = Math.min(rMax - 2, r * 1.3 + 1.5 * k), Rs = Rf + 1.5, feather = Math.max(1.2, 1.5 * k);
      /* fill from a ring just outside the star. Ring samples that land on a neighbouring star are swapped for the
         ring's typical colour, so a bright neighbour can't paint spokes across the patch */
      const NA = 64, rc = [new Float32Array(NA), new Float32Array(NA), new Float32Array(NA)], rl = new Float32Array(NA);
      for (let a = 0; a < NA; a++) { const t = a / NA * 2 * Math.PI, X = cx + Math.cos(t) * Rs, Y = cy + Math.sin(t) * Rs; for (let ch = 0; ch < 3; ch++) rc[ch][a] = smp(X, Y, ch); rl[a] = 0.3 * rc[0][a] + 0.59 * rc[1][a] + 0.11 * rc[2][a]; }
      const ls = Array.from(rl).sort((a, b) => a - b), med = ls[NA >> 1], rsd = Math.max(1.2, (ls[Math.round(NA * 0.75)] - ls[Math.round(NA * 0.25)]) / 1.35), cut = med + 2.2 * rsd;
      const mc = [0, 1, 2].map(ch => { const v = []; for (let a = 0; a < NA; a++) if (rl[a] <= cut) v.push(rc[ch][a]); v.sort((a, b) => a - b); return v.length ? v[v.length >> 1] : rc[ch][0]; });
      for (let a = 0; a < NA; a++) if (rl[a] > cut) for (let ch = 0; ch < 3; ch++) rc[ch][a] = mc[ch];
      const sm = [0, 1, 2].map(ch => { const o = new Float32Array(NA); for (let a = 0; a < NA; a++) o[a] = (rc[ch][(a + NA - 2) % NA] + 2 * rc[ch][(a + NA - 1) % NA] + 3 * rc[ch][a] + 2 * rc[ch][(a + 1) % NA] + rc[ch][(a + 2) % NA]) / 9; return o; });
      const x0 = Math.max(0, Math.floor(cx - Rf)), x1 = Math.min(w - 1, Math.ceil(cx + Rf)), y0 = Math.max(0, Math.floor(cy - Rf)), y1 = Math.min(h - 1, Math.ceil(cy + Rf));
      for (let Y = y0; Y <= y1; Y++) for (let X = x0; X <= x1; X++) {
        const dx = X - cx, dy = Y - cy, dd = Math.hypot(dx, dy); if (dd > Rf) continue;
        const t = Math.atan2(dy, dx), ia = ((Math.round(t / (2 * Math.PI) * NA) % NA) + NA) % NA, ib = (ia + (NA >> 1)) % NA;
        const wA = (Rs + dd) / (2 * Rs), wB = 1 - wA;
        const bl = 1 - smooth(Rf - feather, Rf, dd), i = (Y * w + X) * 4, nz = (rnd() + rnd() - 1) * rsd * 0.7;
        for (let ch = 0; ch < 3; ch++) { const v = sm[ch][ia] * wA + sm[ch][ib] * wB + nz; d[i + ch] = lerp(d[i + ch], v, bl); }
      }
      n++;
    }
    x.putImageData(img, 0, 0);
    return { cv: c, n };
  }

  /* ---------- build the 3D flight for one picture ---------- */
  async function prep(ph, tg, fallbackLy) {
    const key = [ph.key, tg.id, ph.w, ph.h].join(':');
    if (ph.deep && ph.deep.key === key) return ph.deep;
    if (ph.deepP && ph.deepP.key === key) return ph.deepP.p;
    const p = (async () => {
      if (!window.Model3D || !ph.cv) return { key, ok: false, why: 'The 3D star model did not load.' };
      let m; try { m = await window.Model3D.build(ph.cv, tg.id, ph.t); } catch (e) { m = { ok: false, why: 'The 3D star model hit an error.' }; }
      if (!m || !m.ok) return { key, ok: false, why: (m && m.why) || '', noField: !!(m && m.noField) };
      const main = (m.layers || []).find(l => l.main), D = (main && main.ly) || fallbackLy;
      if (!(D > 0)) return { key, ok: false, why: 'No published distance for this target.' };
      const s = m.scale / 3600 * D2R, w = m.w, h = m.h, cx = w / 2, cy = h / 2;
      const stars = window.Model3D.pathStars(m).filter(t => t.x != null && t.ly > 0 && t.ly < D * 0.97).slice(0, 1500).map(t => {
        const X = (t.x - cx) * s, Y = -(t.y - cy) * s, kk = t.ly / Math.sqrt(1 + X * X + Y * Y);
        return { p: [X * kk, Y * kk, -kk], col: bpRgb(t.c), g: t.g != null ? t.g : 14, ly: t.ly, name: niceName(t.name), x: t.x, y: t.y, X, Y, sp: t.sp };
      });
      const inPic = stars.filter(t => t.x > -6 && t.y > -6 && t.x < w + 6 && t.y < h + 6 && t.g < 15).sort((a, b) => a.g - b.g);
      const rMax = 0.025 * Math.max(w, h);
      const cl = await cleanCanvas(ph.cv, inPic, 1, 1, 0, 0, rMax);
      let core = null;
      if (ph.core) { const kx = ph.core.width / (w * 0.5), ky = ph.core.height / (h * 0.5); core = (await cleanCanvas(ph.core, inPic, kx, ky, w * 0.25, h * 0.25, rMax)).cv; }
      const thw = w / 2 * s, thh = h / 2 * s;
      const inView = stars.filter(t => Math.abs(t.X) < thw && Math.abs(t.Y) < thh);
      const near = inView.length ? inView.reduce((a, t) => Math.min(a, t.ly), Infinity) : 50;
      const named = stars.filter(t => t.name).sort((a, b) => a.g - b.g).slice(0, 40);
      return { key, ok: true, m, D, s, w, h, stars, cv: cl.cv, core, removed: cl.n, s0: clamp(1.2 * near, 1, 400), named, passed: inView.length, words: main && main.words };
    })();
    ph.deepP = { key, p };
    const r = await p; ph.deep = r; return r;
  }

  /* ---------- camera path: straight at the middle of the picture, distance on a log scale ---------- */
  function pose(dp, u, j0, j1, aEnd, asp) {
    const w = dp.w, h = dp.h, s = dp.s, D = dp.D;
    const thContain = Math.max(h / 2 * s, w / 2 * s / asp), thCover = Math.min(h / 2 * s, w / 2 * s / asp);
    /* start a little wider than the picture's short side so it fills the phone with only thin dark edges, where the
       real stars beyond the picture show */
    const th = Math.min(thContain * 1.01, thCover * 1.25), Zend = Math.max(1.6, th / thCover * 2.1);
    const k0 = clamp((u - j0) / (j1 - j0), 0, 1), q = 0.5 - 0.5 * Math.cos(Math.PI * k0), sEnd = D * (1 - 1 / Zend), a = dp.s0;
    let sz = a * (Math.exp(q * Math.log(1 + sEnd / a)) - 1), Z = D / (D - sz), ap = 0;
    /* the approach: the target starts as a small glow far off and grows until it fills the screen, slowing as it comes */
    if (u < j0) { ap = approach(u, j0); Z = Math.exp(Math.log(ZS) * ap); sz = D * (1 - 1 / Z); }
    if (u > j1) { Z *= (1 + 0.10 * easeOut((u - j1) / (aEnd - j1))) * (1 + 0.7 * ease((u - aEnd) / 0.9)); sz = D * (1 - 1 / Z); }
    const ox = Math.sin(u * 0.37) * w * 0.012 * q, oy = Math.cos(u * 0.29) * h * 0.012 * q;
    return { x: ox * s * D, y: -oy * s * D, z: -sz, th, asp, Z, q, ap, left: D - sz, pcx: w / 2 + ox, pcy: h / 2 + oy, kpx: s * Z / th };
  }
  /* how far into the approach we still are: 1 at the start of a target, 0 once it fills the screen */
  const ZS = 0.045;
  function approach(u, j0) { const k = clamp(u / j0, 0, 1); return Math.pow(1 - k, 2.2); }
  /* distance flown through open space between targets: fast out of the flash, easing to a slow drift */
  function travel(u) { return 0.1 * u + 3.2 * 0.42 * (1 - Math.exp(-Math.max(0, u) / 0.42)); }

  /* ---------- star renderer ---------- */
  const VS = `precision highp float;
    attribute vec3 position; attribute vec3 iPos; attribute vec3 iCol; attribute vec2 iMag;
    uniform mat4 uVP; uniform mat4 uVP0; uniform vec3 uCam; uniform vec2 uRes; uniform float uPx; uniform float uMref; uniform float uGam;
    varying vec2 vQ; varying float vL; varying float vF; varying float vS; varying vec3 vC;
    void main(){
      vec4 c1 = uVP*vec4(iPos,1.0), c0 = uVP0*vec4(iPos,1.0);
      if (c1.w <= 1e-6 || c0.w <= 1e-6) { gl_Position = vec4(3.0,3.0,3.0,1.0); vF = 0.0; return; }
      vec2 s1 = (c1.xy/c1.w*0.5+0.5)*uRes, s0 = (c0.xy/c0.w*0.5+0.5)*uRes;
      float dc = max(distance(iPos,uCam), 1e-4);
      float m = iMag.x + 5.0*log(dc/iMag.y)/log(10.0);
      float f = pow(pow(10.0, -0.4*(m - uMref)), uGam); f = min(f, 2500.0);
      float sig = uPx;
      float R = sig*(3.0 + sqrt(2.0*log(max(2.0*f, 1.0)))) + sig*min(30.0, 2.2*sqrt(f));
      vec2 v = s1 - s0; float L = min(length(v), uRes.y*0.6);
      vec2 ax = L > 0.001 ? normalize(v) : vec2(1.0,0.0), ay = vec2(-ax.y, ax.x);
      vec2 q = vec2(position.x*(L*0.5 + R), position.y*R);
      vec2 sp = (s0 + s1)*0.5 + ax*q.x + ay*q.y;
      if (abs(sp.x/uRes.x - 0.5) > 3.0 || abs(sp.y/uRes.y - 0.5) > 3.0) { gl_Position = vec4(3.0,3.0,3.0,1.0); vF = 0.0; return; }
      gl_Position = vec4(sp/uRes*2.0 - 1.0, 0.0, 1.0);
      vQ = q; vL = L*0.5; vF = f; vS = sig; vC = iCol;
    }`;
  const FS = `precision highp float;
    uniform float uA;
    varying vec2 vQ; varying float vL; varying float vF; varying float vS; varying vec3 vC;
    void main(){
      if (vF <= 0.0) discard;
      float dx = max(abs(vQ.x) - vL, 0.0), d2 = dx*dx + vQ.y*vQ.y, s2 = vS*vS;
      float spread = 1.0/(1.0 + vL/(vS*1.6));
      float core = vF*exp(-d2/(2.0*s2)), halo = vF*0.03*(s2*9.0)/(d2 + s2*9.0);
      float I = (core + halo)*spread;
      vec3 c = vC*I + vec3(0.35)*max(core*spread - 1.0, 0.0);
      c = 1.0 - exp(-c*1.15);
      gl_FragColor = vec4(c*uA, 1.0);
    }`;
  /* open space between targets: a deep field of stars streaming past. These are not catalogue stars; inside your
     picture only the real measured ones are drawn */
  const VS2 = `precision highp float;
    attribute vec3 position; attribute vec3 iP; attribute vec3 iCol; attribute float iB;
    uniform float uT; uniform float uT0; uniform float uF; uniform float uAsp; uniform vec2 uRes; uniform float uPx;
    varying vec2 vQ; varying float vL; varying float vF; varying float vS; varying vec3 vC;
    vec2 at(float t, out float d){ d = 0.03 + fract(iP.z - t); return (vec2(iP.x*uF/(d*uAsp), iP.y*uF/d)*0.5 + 0.5)*uRes; }
    void main(){
      float d1, d0; vec2 s1 = at(uT, d1), s0 = at(uT0, d0);
      if (d0 < d1) s0 = s1;
      float f = iB*0.006/(d1*d1)*smoothstep(1.03, 0.75, d1)*smoothstep(0.03, 0.09, d1); f = min(f, 60.0);
      float sig = uPx;
      float R = sig*(3.0 + sqrt(2.0*log(max(2.0*f, 1.0)))) + sig*min(18.0, 2.0*sqrt(f));
      vec2 v = s1 - s0; float L = min(length(v), uRes.y*0.5);
      vec2 ax = L > 0.001 ? normalize(v) : vec2(1.0,0.0), ay = vec2(-ax.y, ax.x);
      vec2 q = vec2(position.x*(L*0.5 + R), position.y*R);
      vec2 sp = (s0 + s1)*0.5 + ax*q.x + ay*q.y;
      if (f < 0.002 || abs(sp.x/uRes.x - 0.5) > 1.5 || abs(sp.y/uRes.y - 0.5) > 1.5) { gl_Position = vec4(3.0,3.0,3.0,1.0); vF = 0.0; return; }
      gl_Position = vec4(sp/uRes*2.0 - 1.0, 0.0, 1.0);
      vQ = q; vL = L*0.5; vF = f; vS = sig; vC = iCol;
    }`;
  function spaceGeom() {
    const n = 2200, g = new T3.InstancedBufferGeometry();
    g.setAttribute('position', new T3.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const P = new Float32Array(n * 3), C = new Float32Array(n * 3), B = new Float32Array(n);
    let a = 9; const rnd = () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; };
    for (let i = 0; i < n; i++) {
      const ang = rnd() * Math.PI * 2, r = 0.05 + 0.75 * Math.sqrt(rnd());
      P[i * 3] = Math.cos(ang) * r; P[i * 3 + 1] = Math.sin(ang) * r; P[i * 3 + 2] = rnd();
      const c = bpRgb(-0.2 + rnd() * rnd() * 2.6); C.set(c, i * 3);
      B[i] = 0.25 + 3.5 * Math.pow(rnd(), 6);
    }
    g.setAttribute('iP', new T3.InstancedBufferAttribute(P, 3)); g.setAttribute('iCol', new T3.InstancedBufferAttribute(C, 3)); g.setAttribute('iB', new T3.InstancedBufferAttribute(B, 1));
    g.instanceCount = n;
    return g;
  }
  let G = null;
  function gl() {
    if (G) return G;
    const cv = document.createElement('canvas');
    /* the layer is copied out right after it is drawn, so its buffer does not need keeping between frames */
    const r = new T3.WebGLRenderer({ canvas: cv, antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
    r.setPixelRatio(1); r.setClearColor(0x000000, 1);
    const mat = new T3.RawShaderMaterial({
      vertexShader: VS, fragmentShader: FS, transparent: true, depthTest: false, depthWrite: false,
      blending: T3.CustomBlending, blendEquation: T3.AddEquation, blendSrc: T3.OneFactor, blendDst: T3.OneFactor,
      uniforms: { uVP: { value: new T3.Matrix4() }, uVP0: { value: new T3.Matrix4() }, uCam: { value: new T3.Vector3() }, uRes: { value: new T3.Vector2(1, 1) }, uPx: { value: 1.3 }, uMref: { value: 9.5 }, uGam: { value: 0.55 }, uA: { value: 1 } }
    });
    const mat2 = new T3.RawShaderMaterial({
      vertexShader: VS2, fragmentShader: FS, transparent: true, depthTest: false, depthWrite: false,
      blending: T3.CustomBlending, blendEquation: T3.AddEquation, blendSrc: T3.OneFactor, blendDst: T3.OneFactor,
      uniforms: { uT: { value: 0 }, uT0: { value: 0 }, uF: { value: 1.6 }, uAsp: { value: 1 }, uRes: { value: new T3.Vector2(1, 1) }, uPx: { value: 1.3 }, uA: { value: 1 } }
    });
    const space = new T3.Mesh(spaceGeom(), mat2); space.frustumCulled = false; space.visible = false;
    const scene = new T3.Scene(); scene.add(space);
    G = { r, cv, scene, cam: new T3.PerspectiveCamera(30, 1, 1e-3, 1e10), mat, mat2, space, mesh: null, cur: null, size: '' };
    return G;
  }
  function geomFor(dp) {
    const g = new T3.InstancedBufferGeometry();
    g.setAttribute('position', new T3.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const n = dp.stars.length, P = new Float32Array(n * 3), C = new Float32Array(n * 3), M = new Float32Array(n * 2);
    dp.stars.forEach((t, i) => { P.set(t.p, i * 3); C.set(t.col, i * 3); M[i * 2] = t.g; M[i * 2 + 1] = t.ly; });
    g.setAttribute('iPos', new T3.InstancedBufferAttribute(P, 3)); g.setAttribute('iCol', new T3.InstancedBufferAttribute(C, 3)); g.setAttribute('iMag', new T3.InstancedBufferAttribute(M, 2));
    g.instanceCount = n;
    return g;
  }
  function vp(g, p) {
    const c = g.cam; c.fov = 2 * Math.atan(p.th) * R2D; c.aspect = p.asp; c.position.set(p.x, p.y, p.z); c.lookAt(p.x, p.y, p.z - 1); c.updateProjectionMatrix(); c.updateMatrixWorld();
    return new T3.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
  }
  function starLayer(dp, p1, p0, W, H, U, sp) {
    const g = gl();
    if (g.size !== W + 'x' + H) { g.r.setSize(W, H, false); g.size = W + 'x' + H; }
    if (dp && g.cur !== dp) {
      if (g.mesh) { g.scene.remove(g.mesh); g.mesh.geometry.dispose(); }
      g.mesh = new T3.Mesh(geomFor(dp), g.mat); g.mesh.frustumCulled = false; g.scene.add(g.mesh); g.cur = dp;
    }
    if (g.mesh) g.mesh.visible = !!dp;
    if (dp) {
      const u = g.mat.uniforms;
      u.uVP0.value.copy(vp(g, p0)); u.uVP.value.copy(vp(g, p1)); u.uCam.value.set(p1.x, p1.y, p1.z);
      u.uRes.value.set(W, H); u.uPx.value = Math.max(0.9, 1.25 * U);
    }
    g.space.visible = !!(sp && sp.a > 0.003);
    if (g.space.visible) {
      const v = g.mat2.uniforms; v.uT.value = sp.t; v.uT0.value = sp.t0; v.uAsp.value = W / H; v.uRes.value.set(W, H); v.uPx.value = Math.max(0.9, 1.25 * U); v.uA.value = sp.a;
    }
    g.r.render(g.scene, g.cam);
    return g.cv;
  }
  /* open space only, for a picture without star data */
  function space(W, H, u, dtu, j0, U) {
    const sp = spaceAt(u, dtu, j0), g = starLayer(null, null, null, W, H, U, sp);
    return sp.a > 0.003 ? g : null;
  }
  function spaceAt(u, dtu, j0) { return { t: travel(u), t0: travel(u - dtu), a: 1 - smooth(j0 - 0.8, j0 + 0.1, u) }; }
  /* while the target is far off it glows as a soft round shape rather than a hard edged picture */
  function orb(ctx, W, H, cx, cy, w, h, m) {
    /* stay soft until the picture covers the whole screen, so its straight edges never show */
    m = Math.max(Math.pow(Math.min(1, m * 4), 0.7), 0.6 * clamp(1 - Math.min(w / W, h / H), 0, 1)); if (m <= 0.002) return;
    const lo = Math.min(w, h), hi = Math.hypot(w, h) * 0.5, r0 = lerp(hi * 1.2, lo * 0.12, m), r1 = lerp(hi * 1.6, lo * 0.5, m);
    const g = ctx.createRadialGradient(cx, cy, Math.max(1, r0), cx, cy, Math.max(2, r1));
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save(); ctx.globalCompositeOperation = 'destination-in'; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); ctx.restore();
  }

  /* ---------- the picture at its distance ---------- */
  function drawPhoto(ctx, W, H, cv, core, pw, phh, sc, cx, cy) {
    const vw = W / sc, vh = H / sc, sx = cx - vw / 2, sy = cy - vh / 2;
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    if (core && sx >= pw * 0.25 && sy >= phh * 0.25 && sx + vw <= pw * 0.75 && sy + vh <= phh * 0.75) {
      const kx = core.width / (pw * 0.5), ky = core.height / (phh * 0.5);
      ctx.drawImage(core, (sx - pw * 0.25) * kx, (sy - phh * 0.25) * ky, vw * kx, vh * ky, 0, 0, W, H);
    } else {
      const ax = Math.max(0, sx), ay = Math.max(0, sy), bx = Math.min(pw, sx + vw), by = Math.min(phh, sy + vh);
      if (bx > ax && by > ay) ctx.drawImage(cv, ax, ay, bx - ax, by - ay, (ax - sx) * sc, (ay - sy) * sc, (bx - ax) * sc, (by - ay) * sc);
    }
  }

  /* ---------- glow, like a camera lens sees bright light ---------- */
  const B1 = document.createElement('canvas'), B2 = document.createElement('canvas');
  function bloom(ctx, W, H) {
    const a = [Math.max(2, Math.round(W / 8)), Math.max(2, Math.round(H / 8))], b = [Math.max(2, Math.round(W / 28)), Math.max(2, Math.round(H / 28))];
    if (B1.width !== a[0] || B1.height !== a[1]) { B1.width = a[0]; B1.height = a[1]; }
    if (B2.width !== b[0] || B2.height !== b[1]) { B2.width = b[0]; B2.height = b[1]; }
    const c1 = B1.getContext('2d'), c2 = B2.getContext('2d');
    c1.imageSmoothingEnabled = true; c2.imageSmoothingEnabled = true;
    c1.globalCompositeOperation = 'copy'; c1.drawImage(ctx.canvas, 0, 0, a[0], a[1]);
    c2.globalCompositeOperation = 'copy'; c2.drawImage(B1, 0, 0, b[0], b[1]);
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.32; ctx.drawImage(B1, 0, 0, W, H);
    ctx.globalAlpha = 0.28; ctx.drawImage(B2, 0, 0, W, H);
    ctx.restore();
  }

  /* ---------- names of stars as we pass them ---------- */
  function fmtLy(v) { const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(v)) - 1)); return (Math.round(v / p) * p).toLocaleString('en-US'); }
  function scr(t, p, W, H) {
    const ahead = p.z - t.p[2]; if (ahead <= 0) return null;
    return { ahead, frac: ahead / t.ly, sx: W / 2 + (t.p[0] - p.x) / ahead / (p.th * p.asp) * W / 2, sy: H / 2 - (t.p[1] - p.y) / ahead / p.th * H / 2 };
  }
  /* pick, once per timeline, which named stars get a caption and when: one at a time, each while it is on screen and
     we are closing in on it, friendlier names first */
  function plan(dp, j0, j1, aEnd, W, H) {
    const key = [j0, j1, aEnd, W, H].join(':');
    if (dp.lplan && dp.lplan.key === key) return dp.lplan.list;
    const step = 0.1, L = 2.6, runs = [];
    dp.named.forEach(t => {
      let st = null, best = null;
      for (let u = j0 + 0.6; u <= j1; u += step) {
        const o = scr(t, pose(dp, u, j0, j1, aEnd, W / H), W, H);
        const ok = o && o.frac < 0.75 && o.frac > 0.03 && o.sx > 0.07 * W && o.sx < 0.93 * W && o.sy > 0.2 * H && o.sy < 0.9 * H;
        if (ok && st == null) st = u;
        if ((!ok || u + step > j1) && st != null) { const en = ok ? u : u - step; if (!best || en - st > best[1] - best[0]) best = [st, en]; st = null; }
      }
      if (best && best[1] - best[0] >= 1.2) runs.push({ t, a: best[0], b: best[1], score: t.g + (/^(HD|HIP|TYC|BD|Gaia|2MASS)\b/.test(t.name) ? 2 : 0) });
    });
    runs.sort((x, y) => x.score - y.score);
    const list = [];
    runs.forEach(r => {
      if (list.length >= 6) return;
      const len = Math.min(L, r.b - r.a), u0 = r.b - len;
      /* the caption sits on the side of the screen away from the star, so it never covers it */
      const m = scr(r.t, pose(dp, u0 + len / 2, j0, j1, aEnd, W / H), W, H), low = !m || m.sy < 0.5 * H;
      if (list.every(o => u0 + len + 0.5 < o.u0 || u0 > o.u0 + o.len + 0.5)) list.push({ t: r.t, u0, len, low });
    });
    list.sort((x, y) => x.u0 - y.u0);
    dp.lplan = { key, list };
    return list;
  }
  function labels(ctx, W, H, dp, p, U, font, port, u, j0, j1, aEnd) {
    const list = plan(dp, j0, j1, aEnd, W, H), L = list.find(o => u >= o.u0 && u <= o.u0 + o.len);
    if (!L) return;
    const o = scr(L.t, p, W, H); if (!o) return;
    const k = (u - L.u0) / L.len, a = smooth(0, 0.14, k) * smooth(1, 0.82, k);
    const tx = 0.08 * W, ty = (L.low ? (port ? 0.735 : 0.72) : (port ? 0.255 : 0.2)) * H;
    ctx.save(); ctx.globalAlpha = clamp(a, 0, 1);
    /* a thin pointer from the caption to the star, and a ring on the star */
    ctx.strokeStyle = 'rgba(242,169,59,0.55)'; ctx.lineWidth = 1.6 * U;
    const r = 20 * U, ay = L.low ? ty - 30 * U : ty + 72 * U, dx = o.sx - tx, dy = o.sy - ay, dl = Math.hypot(dx, dy) || 1;
    ctx.beginPath(); ctx.moveTo(tx, ay); ctx.lineTo(o.sx - dx / dl * r, o.sy - dy / dl * r); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2 * U;
    ctx.beginPath(); ctx.arc(o.sx, o.sy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.textAlign = 'left'; const T = (s2, x, y) => txt(ctx, s2, x, y, 14 * U, 'rgba(0,0,0,0.85)');
    ctx.fillStyle = 'rgba(242,169,59,1)'; ctx.font = `700 ${Math.round(22 * U)}px ${font}`; T('PASSING', tx, ty);
    ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.round(38 * U)}px ${font}`; T(L.t.name, tx, ty + 38 * U);
    ctx.fillStyle = 'rgba(255,255,255,0.82)'; ctx.font = `600 ${Math.round(24 * U)}px ${font}`; T(`${fmtLy(L.t.ly)} light years from Earth`, tx, ty + 70 * U - 6 * U);
    ctx.restore();
  }

  /* words with a soft shadow, drawn once into a small picture and reused on every frame they show. A live shadow
     on each letter is one of the slowest things an older iPad does. Uses the font, colour and alignment already set */
  const TX = new Map();
  function txt(ctx, s2, x, y, blur, col) {
    const font = ctx.font, fill = ctx.fillStyle, al = ctx.textAlign, key = font + '|' + fill + '|' + blur + '|' + col + '|' + s2;
    let e = TX.get(key);
    if (!e) {
      const m = /(\d+(?:\.\d+)?)px/.exec(font), sz = m ? +m[1] : 20, pad = Math.ceil(blur * 1.6 + 2);
      ctx.save(); ctx.font = font; const w = Math.ceil(ctx.measureText(s2).width); ctx.restore();
      const c = document.createElement('canvas'); c.width = Math.max(1, w + pad * 2); c.height = Math.ceil(sz * 1.5 + pad * 2);
      const x2 = c.getContext('2d'); x2.font = font; x2.fillStyle = fill; x2.textBaseline = 'alphabetic'; x2.textAlign = 'left';
      x2.shadowColor = col; x2.shadowBlur = blur; x2.fillText(s2, pad, pad + sz * 1.1);
      e = { c, w, pad, base: pad + sz * 1.1 };
      if (TX.size > 160) TX.delete(TX.keys().next().value);
      TX.set(key, e);
    }
    const ox = al === 'center' ? e.w / 2 : al === 'right' || al === 'end' ? e.w : 0;
    ctx.drawImage(e.c, x - ox - e.pad, y - e.base);
  }

  /* soften the picture's own edges into the dark */
  function edges(ctx, W, H, dp, p) {
    const k = p.kpx * H / 2, x0 = W / 2 - p.pcx * k, y0 = H / 2 - p.pcy * k, x1 = x0 + dp.w * k, y1 = y0 + dp.h * k, f = Math.min(dp.w, dp.h) * k * 0.08;
    const band = (ax, ay, bx, by, rx, ry, rw, rh) => { if (rw <= 0 || rh <= 0) return; const g = ctx.createLinearGradient(ax, ay, bx, by); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh); };
    if (y0 > -f) band(0, y0, 0, y0 + f, 0, y0, W, f);
    if (y1 < H + f) band(0, y1, 0, y1 - f, 0, y1 - f, W, f);
    if (x0 > -f) band(x0, 0, x0 + f, 0, x0, 0, f, H);
    if (x1 < W + f) band(x1, 0, x1 - f, 0, x1 - f, 0, f, H);
  }
  /* one full frame of the flight into its own canvas */
  const F = document.createElement('canvas');
  function frame(dp, W, H, u, dtu, j0, j1, aEnd, U, font) {
    if (F.width !== W || F.height !== H) { F.width = W; F.height = H; }
    const ctx = F.getContext('2d'), asp = W / H, p1 = pose(dp, u, j0, j1, aEnd, asp), p0 = pose(dp, u - dtu, j0, j1, aEnd, asp);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    drawPhoto(ctx, W, H, dp.cv, dp.core, dp.w, dp.h, p1.kpx * H / 2, p1.pcx, p1.pcy);
    edges(ctx, W, H, dp, p1);
    const k = p1.kpx * H / 2; orb(ctx, W, H, W / 2, H / 2, dp.w * k, dp.h * k, p1.ap);
    const sl = starLayer(dp, p1, p0, W, H, U, spaceAt(u, dtu, j0));
    ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(sl, 0, 0, W, H); ctx.globalCompositeOperation = 'source-over';
    if (!(window.NV_PERF && window.NV_PERF.lv >= 2 && W <= 560)) bloom(ctx, W, H); /* the slowest preview level skips the glow; the saved film always has it */
    labels(ctx, W, H, dp, p1, U, font, W < H, u, j0, j1, aEnd);
    return { cv: F, pose: p1 };
  }

  window.NDEEP = { prep, frame, pose, space, orb, approach, ZS, niceName, bpRgb, txt, _clean: cleanCanvas, _plan: plan };
})();
