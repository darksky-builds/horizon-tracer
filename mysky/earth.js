/* My Sky, the Earth part.
   1. Earth in the space view. It sits at its real place for this moment, one AU from the Sun, turned to the real
      time of day, with land outlines from Natural Earth (public domain) and your shooting spot pinned on it.
   2. From Earth. You stand at your saved spot under the real sky for a chosen time. Stars come from the Hipparcos
      list in ../stars.json, carried to the date with ../night/sky.js (precession, nutation, sidereal time).
      Each of your pictures is pinned at its target's catalog position at the Seestar's true field size, so
      together they build a mosaic of the sky you have shot. The Milky Way glow is a smooth band along its
      measured plane, not a photo.
   Everything runs on the device. Pictures never leave it. */
(function () {
  'use strict';
  const T = window.THREE, S = window.NSKY, D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const ease = k => { k = clamp(k, 0, 1); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const $ = id => document.getElementById(id);
  const wrap = a => ((a % 360) + 360) % 360;
  const wrapS = a => { a = wrap(a); return a > 180 ? a - 360 : a; };

  /* 1 AU is 149,597,870.7 km and Earth's mean radius is 6,371 km. One light year is 9,460,730,472,580.8 km */
  const KM_LY = 9460730472580.8, AU = 149597870.7 / KM_LY, RE = 6371 / KM_LY;
  /* north galactic pole and galactic centre, J2000 (IAU 1958 system as given in J2000 by Hipparcos) */
  const NGP = [192.85948, 27.12825], GC = [266.405, -28.93617];
  /* Seestar S30 Pro picture field in degrees comes from app.js through ctx.fieldOf */

  let C = null; /* context from app.js */
  const E = { /* Earth in space */ pos: new T.Vector3(), mesh: null, pin: null, orbit: null, sunDir: new T.Vector3(1, 0, 0), spotDir: null, t: 0, gast: 0 };
  const D = { on: false, ms: Date.now(), az: 180, alt: 40, fov: 65, spot: null }; /* the From Earth view */

  /* ---------- the spot you shoot from, read from Sky Planner's own storage ---------- */
  function spots() {
    return new Promise(ok => {
      let r; try { r = indexedDB.open('smp3', 1); } catch (e) { ok([]); return; }
      r.onupgradeneeded = () => { try { r.result.createObjectStore('spots', { keyPath: 'id' }); } catch (e) {} };
      r.onsuccess = () => { const db = r.result; try { const q = db.transaction('spots').objectStore('spots').getAll(); q.onsuccess = () => { ok(q.result || []); db.close(); }; q.onerror = () => { ok([]); db.close(); }; } catch (e) { ok([]); db.close(); } };
      r.onerror = () => ok([]);
    });
  }
  async function mySpot() {
    const all = (await spots()).filter(s => s && isFinite(s.lat) && isFinite(s.lon));
    let id = null; try { id = JSON.parse(localStorage.getItem('smp3:spot')); } catch (e) {}
    return all.find(s => s.id === id) || all[0] || null;
  }

  /* ---------- math helpers ---------- */
  /* equatorial (x to the March equinox, z to the north pole) to the space view's frame */
  let EQ = null;
  function eqMat() {
    if (EQ) return EQ;
    const a = C.eqVec(1, 0, 0), b = C.eqVec(0, 1, 0), c = C.eqVec(0, 0, 1);
    EQ = new T.Matrix4().makeBasis(a, b, c); return EQ;
  }
  /* Sun as seen from Earth, equator and equinox of date, Meeus low accuracy (about 0.01 degree) */
  function sunEq(ms) {
    const f = S.frame(ms, 0, 0), s = S.sun(f), lam = s.lamDeg * D2R, eps = f.n.eps;
    return { v: [Math.cos(lam), Math.cos(eps) * Math.sin(lam), Math.sin(eps) * Math.sin(lam)], f, eps };
  }
  const gastOf = f => wrap(f.lst); /* frame(ms, 0, 0) gives Greenwich apparent sidereal time as its local time */

  /* ---------- Earth in space ---------- */
  function earthCanvas(cb) {
    const W = C.lite ? 1024 : 2048, H = W / 2, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    g.fillStyle = '#0b2440'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(150,190,230,.10)'; g.lineWidth = 1;
    for (let lo = -180; lo <= 180; lo += 30) { const x = (lo + 180) / 360 * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let la = -60; la <= 60; la += 30) { const y = (90 - la) / 180 * H; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    fetch('land.json').then(r => r.ok ? r.json() : null).catch(() => null).then(j => {
      if (j && j.r) {
        g.fillStyle = '#4b6b45'; g.strokeStyle = 'rgba(200,225,170,.55)'; g.lineWidth = C.lite ? 1 : 1.4;
        j.r.forEach(r => {
          g.beginPath();
          for (let i = 0; i < r.length; i += 2) { const x = (r[i] / 10 + 180) / 360 * W, y = (90 - r[i + 1] / 10) / 180 * H; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
          g.closePath(); g.fill(); g.stroke();
        });
        E.land = true;
      }
      cb(cv);
    });
  }
  function globeGeo(NI, NJ) {
    const p = [], n = [], uv = [], idx = [];
    for (let j = 0; j <= NJ; j++) {
      const la = (90 - 180 * j / NJ) * D2R;
      for (let i = 0; i <= NI; i++) {
        const lo = (-180 + 360 * i / NI) * D2R, x = Math.cos(la) * Math.cos(lo), y = Math.cos(la) * Math.sin(lo), z = Math.sin(la);
        p.push(x, y, z); n.push(x, y, z); uv.push(i / NI, 1 - j / NJ);
      }
    }
    for (let j = 0; j < NJ; j++) for (let i = 0; i < NI; i++) {
      const a = j * (NI + 1) + i, b = a + NI + 1, c = b + 1, d = a + 1;
      idx.push(a, b, c, a, c, d);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    return g;
  }
  function buildSpace() {
    const mat = new T.ShaderMaterial({
      uniforms: { map: { value: null }, sun: { value: new T.Vector3(1, 0, 0) }, op: { value: 1 } },
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vNv; void main(){ vUv=uv; vN=mat3(modelMatrix)*normal; vec4 mv=modelViewMatrix*vec4(position,1.0); vV=-mv.xyz; vNv=normalMatrix*normal; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform sampler2D map; uniform vec3 sun; uniform float op; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vNv;' +
        'void main(){ vec3 n=normalize(vN); float d=dot(n,sun); float day=smoothstep(-0.10,0.12,d); vec3 t=texture2D(map,vUv).rgb;' +
        ' float rim=pow(1.0-max(dot(normalize(vNv),normalize(vV)),0.0),2.5); vec3 c=t*(0.06+0.94*day)+vec3(0.35,0.55,1.0)*rim*(0.15+0.6*day);' +
        ' gl_FragColor=vec4(c,op); }',
      transparent: true, depthTest: false, depthWrite: false, side: T.FrontSide
    });
    const m = new T.Mesh(globeGeo(C.lite ? 64 : 128, C.lite ? 32 : 64), mat);
    m.matrixAutoUpdate = false; m.frustumCulled = false; m.renderOrder = 9; m.visible = false; C.scene.add(m); E.mesh = m;
    earthCanvas(cv => { const tx = new T.CanvasTexture(cv); tx.anisotropy = 4; mat.uniforms.map.value = tx; });
    const pin = new T.Sprite(new T.SpriteMaterial({ map: C.dot, color: 0xff9f3a, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false }));
    pin.renderOrder = 10; pin.visible = false; C.scene.add(pin); E.pin = pin;
    const ring = new T.Line(new T.BufferGeometry().setFromPoints(new Array(257).fill(0).map(() => new T.Vector3())), new T.LineBasicMaterial({ color: 0x6fa8ff, transparent: true, opacity: 0, depthTest: false, depthWrite: false }));
    ring.frustumCulled = false; ring.visible = false; ring.renderOrder = 2; C.scene.add(ring); E.orbit = ring;
    updateSpace(Date.now(), true);
  }
  /* where Earth is right now, how it is turned, and where your spot is on it */
  function updateSpace(ms, force) {
    if (!E.mesh || (!force && ms - E.t < 1000)) return;
    E.t = ms;
    const s = sunEq(ms), M = eqMat();
    const SS = window.MySkySolar, eb = SS ? SS.at('Mars', ms) : null; /* the same Earth the planets and the Moon are placed around */
    if (eb) E.pos.copy(C.eqVec(eb.earth[0], eb.earth[1], eb.earth[2])).multiplyScalar(AU);
    else E.pos.copy(C.eqVec(-s.v[0], -s.v[1], -s.v[2])).multiplyScalar(AU);
    E.sunDir.copy(E.pos).normalize().negate();
    E.gast = gastOf(s.f);
    const Rz = new T.Matrix4().makeRotationZ(E.gast * D2R);
    E.mesh.matrix.copy(new T.Matrix4().makeTranslation(E.pos.x, E.pos.y, E.pos.z)).multiply(M).multiply(Rz).multiply(new T.Matrix4().makeScale(RE, RE, RE));
    E.mesh.material.uniforms.sun.value.copy(E.sunDir);
    if (E.spot) {
      const la = E.spot.lat * D2R, lo = E.spot.lon * D2R, v = new T.Vector3(Math.cos(la) * Math.cos(lo), Math.cos(la) * Math.sin(lo), Math.sin(la));
      v.applyMatrix4(Rz).applyMatrix4(M).normalize(); E.spotDir = v; E.pin.position.copy(E.pos).addScaledVector(v, RE * 1.004);
    }
    if (force || !E.ringDone) { /* Earth's path around the Sun: the Sun's yearly track on the sky, turned around */
      const pts = [];
      for (let i = 0; i <= 256; i++) { const l = i / 256 * Math.PI * 2; pts.push(C.eqVec(-Math.cos(l), -Math.cos(s.eps) * Math.sin(l), -Math.sin(s.eps) * Math.sin(l)).multiplyScalar(AU)); }
      E.orbit.geometry.setFromPoints(pts); E.ringDone = true;
    }
  }
  /* called every space frame with the camera */
  function spaceFrame(now, c, pxScale, camR) {
    if (!E.mesh) return;
    updateSpace(Date.now());
    const d = c.position.distanceTo(E.pos), px = RE / Math.max(d, 1e-30) * C.px();
    E.px = px;
    E.mesh.visible = px > 0.6; E.mesh.material.uniforms.op.value = smooth(0.6, 3, px);
    E.pin.visible = !!E.spotDir && px > 18; E.pin.scale.setScalar(14 * pxScale); E.pin.material.opacity = smooth(18, 40, px);
    const ro = smooth(2e-6, 2e-5, camR) * (1 - smooth(2e-3, 2e-2, camR)) * 0.4;
    E.orbit.material.opacity = ro; E.orbit.visible = ro > 0.01;
  }
  /* screen labels for the space view: Earth and your spot when you're close, one line for both when far */
  function spaceLabels(screenOf, camR) {
    const out = [];
    if (!E.mesh) return out;
    if (camR > 3e-4) return out; /* app.js shows "Sun and Earth" from far out */
    const e = screenOf(E.pos);
    if (e) out.push({ x: e.x + Math.min(E.px, 200) + 10, y: e.y - 10, html: 'Earth<small>' + (E.px > 18 ? 'about 8 light minutes from the Sun' : 'you are here') + '</small>', cls: 'home', pri: 1e9 });
    if (E.pin.visible && E.spot) { const p = screenOf(E.pin.position); if (p) out.push({ x: p.x + 10, y: p.y + 6, html: esc(E.spot.name || 'Your spot') + '<small>where you shoot</small>', cls: 'sel', pri: 1e9 }); }
    if (E.orbit.visible && E.orbit.material.opacity > 0.15) { const q = screenOf(E.pos.clone().applyAxisAngle(new T.Vector3(0, 1, 0), 0.9)); if (q) out.push({ x: q.x + 6, y: q.y, html: "Earth's path around the Sun<small>one trip a year</small>", cls: 'ring' }); }
    return out;
  }
  /* camera spot over your shooting spot, a few Earth widths out */
  function overSpot() { const v = E.spotDir ? E.spotDir.clone() : E.sunDir.clone(); return v; }

  /* ---------- From Earth ---------- */
  let G = null; /* the dome scene */
  const RB = 90, RM = 80, RS = 70, RP = 60, RG = 40;
  function domeBuild() {
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(65, 1, 0.1, 400), sky = new T.Group();
    sky.matrixAutoUpdate = false; scene.add(sky);
    /* the sky's own color: dark at night, blue by day, warm low toward the Sun in twilight */
    const bgMat = new T.ShaderMaterial({
      uniforms: { uDay: { value: 0 }, uTw: { value: 0 }, uSun: { value: new T.Vector3(0, -1, 0) } }, side: T.BackSide, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform float uDay; uniform float uTw; uniform vec3 uSun; varying vec3 vD;' +
        'void main(){ vec3 d=normalize(vD); float h=max(d.y,0.0); vec3 night=vec3(0.006,0.008,0.016)+vec3(0.012,0.016,0.03)*(1.0-h);' +
        ' vec3 day=mix(vec3(0.55,0.70,0.90),vec3(0.16,0.36,0.72),pow(h,0.6)); float near=pow(max(dot(normalize(vec3(d.x,0.0,d.z)),normalize(vec3(uSun.x,0.0,uSun.z))),0.0),3.0);' +
        ' vec3 tw=vec3(0.55,0.26,0.10)*near*exp(-h*5.0); gl_FragColor=vec4(night+day*uDay+tw*uTw,1.0); }'
    });
    const bg = new T.Mesh(new T.SphereGeometry(RB, 48, 24), bgMat); bg.renderOrder = 0; scene.add(bg);
    /* Milky Way band, drawn in J2000 so it turns with the stars */
    const v = (ra, de) => new T.Vector3(...S.vec(ra, de));
    const P = v(NGP[0], NGP[1]), Cg = v(GC[0], GC[1]), X = new T.Vector3().crossVectors(P, Cg).normalize();
    const mwMat = new T.ShaderMaterial({
      uniforms: { uP: { value: P }, uC: { value: Cg }, uX: { value: X }, uA: { value: 1 } }, side: T.BackSide, transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 uP; uniform vec3 uC; uniform vec3 uX; uniform float uA; varying vec3 vD;' +
        'void main(){ vec3 d=normalize(vD); float sb=clamp(dot(d,uP),-1.0,1.0); float b=asin(sb); vec3 q=d-uP*sb; float l=atan(dot(q,uX),dot(q,uC));' +
        ' float core=pow(0.5+0.5*cos(l),2.0); float w=0.06+0.08*core; float I=exp(-b*b/(w*w))*(0.22+0.78*core)+0.7*exp(-l*l/0.09-b*b/0.012);' +
        ' gl_FragColor=vec4(vec3(0.78,0.80,0.88)*I*uA*0.16,1.0); }'
    });
    const mw = new T.Mesh(new T.SphereGeometry(RM, 96, 48), mwMat); mw.renderOrder = 1; sky.add(mw);
    G = { scene, cam, sky, bg, bgMat, mw, mwMat, stars: null, lines: null, pics: new Map(), ground: null, sun: null, moon: null };
    (C.stars ? C.stars() : fetch('../stars.json').then(r => r.json())).then(j => {
      const s = j.s, n = s.length / 4, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const u = S.vec(s[i * 4], s[i * 4 + 1]), m = s[i * 4 + 2], bv = s[i * 4 + 3];
        pos.set([u[0] * RS, u[1] * RS, u[2] * RS], i * 3);
        col.set(bv < 0 ? [0.72, 0.82, 1] : bv < 0.6 ? [1, 0.98, 0.94] : bv < 1.2 ? [1, 0.88, 0.7] : [1, 0.76, 0.56], i * 3);
        sz[i] = clamp(5.2 - m * 0.78, 1.0, 5.6);
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('sz', new T.BufferAttribute(sz, 1));
      const mat = new T.ShaderMaterial({
        uniforms: { uA: { value: 1 }, uPR: { value: C.renderer.getPixelRatio() }, uZ: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending, vertexColors: true,
        vertexShader: 'attribute float sz; varying vec3 vC; uniform float uPR; uniform float uZ; void main(){ vC=color; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); gl_PointSize=sz*uPR*uZ*1.3; }',
        fragmentShader: 'varying vec3 vC; uniform float uA; void main(){ vec2 d=gl_PointCoord-0.5; float a=exp(-dot(d,d)*18.0); gl_FragColor=vec4(vC*a*uA,1.0); }'
      });
      G.stars = new T.Points(g, mat); G.stars.frustumCulled = false; G.stars.renderOrder = 3; G.sky.add(G.stars);
      const lp = [];
      (j.lines || []).forEach(L => { for (let i = 0; i + 3 < L.length; i += 2) { const a = S.vec(L[i], L[i + 1]), b = S.vec(L[i + 2], L[i + 3]); lp.push(a[0] * RS, a[1] * RS, a[2] * RS, b[0] * RS, b[1] * RS, b[2] * RS); } });
      const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(lp, 3));
      G.lines = new T.LineSegments(lg, new T.LineBasicMaterial({ color: 0x5b7aa8, transparent: true, opacity: 0.22, depthTest: false, depthWrite: false }));
      G.lines.frustumCulled = false; G.lines.renderOrder = 2; G.sky.add(G.lines);
    }).catch(() => {});
    const disc = (color) => { const sp = new T.Sprite(new T.SpriteMaterial({ map: C.dot, color, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false })); sp.renderOrder = 5; scene.add(sp); return sp; };
    G.sun = disc(0xfff1c4); G.moon = disc(0xdfe6f0);
  }
  /* the ground: your traced horizon from Sky Planner, or a flat one */
  function domeGround(spot) {
    if (G.ground) { G.scene.remove(G.ground); G.ground.geometry.dispose(); }
    const N = 720, mask = (spot && spot.mask) || [], p = [], c = [], idx = [];
    const w = (alt, az) => S.worldOfAltAz(alt, az).map(x => x * RG);
    for (let i = 0; i <= N; i++) {
      const az = i * 0.5, a = Math.max(+mask[i % N] || 0, 0);
      p.push(...w(a, az), ...w(-6, az), ...w(-89.9, az));
      c.push(0.045, 0.05, 0.058, 0.018, 0.02, 0.024, 0.006, 0.007, 0.008);
      if (i < N) { const k = i * 3; idx.push(k, k + 1, k + 3, k + 1, k + 4, k + 3, k + 1, k + 2, k + 4, k + 2, k + 5, k + 4); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); g.setIndex(idx);
    G.ground = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, transparent: true, opacity: 1, depthTest: false, depthWrite: false }));
    G.ground.renderOrder = 6; G.ground.frustumCulled = false; G.scene.add(G.ground);
    if (!G.hz) {
      const pts = []; for (let i = 0; i <= 180; i++) pts.push(new T.Vector3(...w(0, i * 2)));
      G.hz = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0x7d8da6, transparent: true, opacity: 0.35, depthTest: false, depthWrite: false }));
      G.hz.renderOrder = 7; G.hz.frustumCulled = false; G.scene.add(G.hz);
    }
  }
  /* each of your targets: your newest picture, at its catalog position and true size, north up and east left */
  const PIC_V = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
  const PIC_F = 'uniform sampler2D map; uniform float op; uniform float rot; uniform float has; varying vec2 vUv; void main(){ vec2 u=vUv-0.5; float c=cos(rot), s=sin(rot); u=vec2(c*u.x+s*u.y,-s*u.x+c*u.y)+0.5; vec3 t=texture2D(map,u).rgb*has; vec2 e=min(vUv,1.0-vUv); float f=smoothstep(0.0,0.04,e.x)*smoothstep(0.0,0.04,e.y); float edge=1.0-smoothstep(0.0,0.012,min(e.x,e.y)); vec3 col=mix(t,vec3(0.95,0.66,0.25),edge*0.7); gl_FragColor=vec4(col,max(f,edge*0.8)*op); }';
  function domePics() {
    const want = C.targets(), keep = new Set();
    want.forEach(({ t, p }) => {
      keep.add(t.id);
      let o = G.pics.get(t.id);
      const f = C.fieldOf(p);
      if (o && o.pid === p.id && o.rot === (p.rot || 0)) return;
      if (o) dropPic(t.id);
      const mat = new T.ShaderMaterial({ uniforms: { map: { value: null }, op: { value: 1 }, rot: { value: (p.rot || 0) * D2R }, has: { value: 0 } }, vertexShader: PIC_V, fragmentShader: PIC_F, transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide });
      const m = new T.Mesh(new T.PlaneGeometry(1, 1), mat);
      m.matrixAutoUpdate = false; m.renderOrder = 4; m.frustumCulled = false; G.sky.add(m);
      o = { t, p, m, c: new T.Vector3(), pid: p.id, rot: p.rot || 0, aw: f.aw, ah: f.ah, tex: null };
      aimPic(o);
      G.pics.set(t.id, o); loadPic(o);
    });
    [...G.pics.keys()].forEach(id => { if (!keep.has(id)) dropPic(id); });
    coverage();
  }
  /* a picture sits at its target's place on the sky. A planet or the Moon sits where it is at the time shown */
  function aimPic(o) {
    const t = o.t; let ra = t.ra, dec = t.dec;
    if (t.solar && window.MySkySolar) { const r = window.MySkySolar.at(t.id, D.ms || Date.now()); if (r) { ra = r.ra; dec = r.dec; } }
    const c = o.c.set(...S.vec(ra, dec)), a = ra * D2R, de = dec * D2R;
    const N = new T.Vector3(-Math.sin(de) * Math.cos(a), -Math.sin(de) * Math.sin(a), Math.cos(de)), W = new T.Vector3().crossVectors(c, N).normalize();
    const w = 2 * RP * Math.tan(o.aw * D2R / 2), h = 2 * RP * Math.tan(o.ah * D2R / 2);
    o.m.matrix.makeBasis(W, N, c.clone().negate()).scale(new T.Vector3(w, h, 1)).setPosition(c.clone().multiplyScalar(RP));
  }
  function dropPic(id) { const o = G.pics.get(id); if (!o) return; G.sky.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); if (o.tex) o.tex.dispose(); G.pics.delete(id); }
  /* pictures load one at a time and are kept small (512 px) so a big collection stays light */
  const queue = []; let loading = false;
  function loadPic(o) { queue.push(o); if (!loading) nextPic(); }
  async function nextPic() {
    const o = queue.shift(); if (!o) { loading = false; return; }
    loading = true;
    try {
      const u = await C.urlOf(o.p, 'full'); /* read from the device when needed */
      const img = u && await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = u; });
      if (img && G.pics.get(o.t.id) === o) {
        const L = C.lite ? 256 : 512, s = L / Math.max(img.width, img.height), cv = document.createElement('canvas');
        cv.width = Math.max(1, Math.round(img.width * s)); cv.height = Math.max(1, Math.round(img.height * s)); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        const tx = new T.CanvasTexture(cv); tx.minFilter = T.LinearFilter; tx.generateMipmaps = false;
        o.tex = tx; o.m.material.uniforms.map.value = tx; o.m.material.uniforms.has.value = 1;
      }
    } catch (e) {}
    setTimeout(nextPic, 0);
  }
  /* how much of the whole sky your pictures cover, counted on an even grid of points over the sphere */
  function coverage() {
    const list = [...G.pics.values()].filter(o => !o.t.solar); /* planets and the Moon wander, so they don't count as sky you've covered */
    if (!list.length) { D.cover = null; return; }
    const n = C.lite ? 60000 : 160000, ga = Math.PI * (3 - Math.sqrt(5));
    const fp = list.map(o => {
      const a = o.t.ra * D2R, de = o.t.dec * D2R, c = o.c, N = [-Math.sin(de) * Math.cos(a), -Math.sin(de) * Math.sin(a), Math.cos(de)];
      const W = [c.y * N[2] - c.z * N[1], c.z * N[0] - c.x * N[2], c.x * N[1] - c.y * N[0]];
      const tw = Math.tan(o.aw * D2R / 2), th = Math.tan(o.ah * D2R / 2), lim = Math.cos(Math.atan(Math.hypot(tw, th)));
      return { c: [c.x, c.y, c.z], N, W, tw, th, lim };
    });
    let hit = 0;
    for (let i = 0; i < n; i++) {
      const z = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - z * z), th = i * ga, x = Math.cos(th) * r, y = Math.sin(th) * r;
      for (const f of fp) {
        const d = x * f.c[0] + y * f.c[1] + z * f.c[2]; if (d < f.lim) continue;
        const u = (x * f.W[0] + y * f.W[1] + z * f.W[2]) / d, v = (x * f.N[0] + y * f.N[1] + z * f.N[2]) / d;
        if (Math.abs(u) <= f.tw && Math.abs(v) <= f.th) { hit++; break; }
      }
    }
    const frac = hit / n, sq = frac * 41252.96;
    D.cover = { n: list.length, sq, pct: frac * 100, moons: sq / (Math.PI * 0.259 * 0.259) };
    showCover();
  }
  const fmtN = (x, dp) => x.toLocaleString('en-US', { maximumFractionDigits: dp || 0, minimumFractionDigits: dp || 0 });
  function showCover() {
    const el = $('eCover'); if (!el) return;
    const c = D.cover;
    if (!c) { el.textContent = 'Add pictures and they show up here, each at its real place in your sky.'; return; }
    const pct = c.pct < 1 ? fmtN(c.pct, 2) : fmtN(c.pct, 1);
    el.innerHTML = `<b>${pct}%</b> of the whole sky is yours. ${c.n === 1 ? 'Your 1 target covers' : 'Your ' + c.n + ' targets cover'} about ${fmtN(c.sq)} square degrees, the size of ${fmtN(Math.round(c.moons / 10) * 10 || Math.round(c.moons))} full Moons.`;
  }

  /* ---------- time ---------- */
  const tzOf = () => (D.spot && D.spot.tz) || undefined;
  function fmtWhen(ms) {
    try { return new Intl.DateTimeFormat('en-US', { timeZone: tzOf(), weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(ms)).replace(' AM', ' am').replace(' PM', ' pm'); }
    catch (e) { return new Date(ms).toLocaleString(); }
  }
  const sunAltAt = ms => { const f = S.frame(ms, D.spot.lat, D.spot.lon); return S.altaz(S.sun(f).v).alt; };
  function darkest(from) {
    let best = from, lo = 99;
    for (let t = from; t <= from + 86400000; t += 600000) { const a = sunAltAt(t); if (a < lo) { lo = a; best = t; } }
    return best;
  }
  function setTime(ms, why) { D.ms = ms; D.why = why || ''; D.fdirty = true; if (G) G.pics.forEach(o => { if (o.t.solar) aimPic(o); }); showTime(); }
  function showTime() {
    const a = sunAltAt(D.ms), sky = a > -0.8 ? 'Daylight, stars hidden' : a > -12 ? 'Twilight' : a > -18 ? 'Nearly dark' : 'Dark sky';
    const now = Math.abs(D.ms - Date.now()) < 120000;
    $('eTime').textContent = (now ? 'Now, ' : D.why ? D.why + ', ' : '') + fmtWhen(D.ms) + '. ' + sky;
  }

  /* ---------- device motion: absolute compass where the device gives one ----------
     Readings go through a steadying filter (steady.js). Small shakes are held still, real turns pass fast,
     a lone glitch reading is dropped, and the compass correction settles once and then only drifts slowly. */
  const SD = window.MySkySteady;
  const PH = { on: false, got: false, fresh: false, abs: false, q: new T.Quaternion(), t0: 0, f: null, h: null, nudge: 0, warned: false };
  const EUL = new T.Euler(), Q1 = new T.Quaternion(-Math.sqrt(0.5), 0, 0, Math.sqrt(0.5)), Q0 = new T.Quaternion(), ZEE = new T.Vector3(0, 0, 1), YUP = new T.Vector3(0, 1, 0);
  const QR = new T.Quaternion(), QN = new T.Quaternion(), QA = [0, 0, 0, 1];
  function devQ(e, alphaDeg) {
    const orient = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * D2R;
    EUL.set((e.beta || 0) * D2R, alphaDeg * D2R, -(e.gamma || 0) * D2R, 'YXZ');
    return QR.setFromEuler(EUL).multiply(Q1).multiply(Q0.setFromAxisAngle(ZEE, -orient));
  }
  function onOri(e) {
    if (e.alpha == null && e.beta == null) return;
    const now = performance.now(), alpha = e.alpha || 0, beta = e.beta || 0;
    if (typeof e.webkitCompassHeading === 'number' && isFinite(e.webkitCompassHeading) && e.webkitCompassHeading >= 0) {
      /* the compass is only trusted while the device is not held near upright, where its reading swings */
      const acc = e.webkitCompassAccuracy, okAcc = !(typeof acc === 'number' && acc > 25);
      PH.h.push(wrapS(-e.webkitCompassHeading - alpha), okAcc && Math.abs(beta) < 55 && Math.abs(e.gamma || 0) < 55, now); PH.abs = true;
    } else if (e.absolute === true || e.type === 'deviceorientationabsolute') { if (PH.h.off == null) PH.h.off = 0; PH.abs = true; }
    else if (PH.h.off == null && now - PH.t0 > 900) { /* no compass: keep the view where it was */
      const f = new T.Vector3(0, 0, -1).applyQuaternion(devQ(e, alpha)), az = Math.atan2(f.x, -f.z) * R2D; PH.h.off = wrapS(az - D.az); PH.abs = false;
      C.toast('This device gives no compass reading here, so the view keeps your current direction instead of true north.', 5000);
    }
    if (PH.h.off == null) return;
    const q = devQ(e, alpha + PH.h.off); QA[0] = q.x; QA[1] = q.y; QA[2] = q.z; QA[3] = q.w;
    /* the screen turned between portrait and landscape: jump straight to the new aim instead of sweeping round */
    const ori = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    if (PH.ori != null && ori !== PH.ori) { PH.f.reset(QA); if (G) { G.cam.quaternion.set(QA[0], QA[1], QA[2], QA[3]); D.hand = null; } }
    else PH.f.push(QA, now);
    PH.ori = ori;
    if (!PH.got) { PH.got = true; PH.fresh = true; }
  }
  /* the steadied aim, with any sideways nudge from a drag added around the straight up axis */
  function phoneAim(out) {
    const a = PH.f.q; out.set(a[0], a[1], a[2], a[3]);
    if (PH.nudge) out.premultiply(QN.setFromAxisAngle(YUP, PH.nudge * D2R));
    return out;
  }
  async function phoneOn() {
    const DOE = window.DeviceOrientationEvent;
    if (!DOE) { C.toast("This browser doesn't share the device's motion, so Move device can't start here.", 4500); return; }
    if (typeof DOE.requestPermission === 'function') {
      let r = 'denied'; try { r = await DOE.requestPermission(); } catch (e) { r = 'denied'; }
      if (r !== 'granted') { C.toast("Motion access is off, so Move device can't start. Safari asks again the next time you open this page.", 5500); return; }
    }
    PH.on = true; PH.got = false; PH.fresh = false; PH.t0 = performance.now(); PH.nudge = 0; PH.ori = null;
    PH.f = SD.aim(); PH.h = SD.heading();
    if ('ondeviceorientationabsolute' in window) addEventListener('deviceorientationabsolute', onOri); else addEventListener('deviceorientation', onOri);
    setBtn('ePhone', true); aimUi(true);
    C.toast('Hold the device up and point it at the sky. Drag sideways if the sky looks turned a little.', 5000);
    setTimeout(() => { if (PH.on && !PH.got) phoneOff("No motion reading came in, so Move device can't work here."); }, 2500);
  }
  function phoneOff(msg) {
    if (PH.on && G) { /* keep looking where the device pointed, and ease the tilt level */
      const f = new T.Vector3(0, 0, -1).applyQuaternion(G.cam.quaternion); D.az = wrap(Math.atan2(f.x, -f.z) * R2D); D.alt = clamp(Math.asin(clamp(f.y, -1, 1)) * R2D, -85, 89);
      D.hand = { t0: performance.now(), dur: 450, from: G.cam.quaternion.clone() }; IN.vaz = IN.valt = 0;
    }
    PH.on = false; PH.slept = false; removeEventListener('deviceorientation', onOri); removeEventListener('deviceorientationabsolute', onOri);
    setBtn('ePhone', false); aimUi(false); if (msg) C.toast(msg, 4500);
  }
  /* the app went out of view: stop listening to the motion sensor. Coming back starts the aim fresh and eases in, so it never jumps */
  function sensorsPause() { if (!PH.on || PH.slept) return; PH.slept = true; removeEventListener('deviceorientation', onOri); removeEventListener('deviceorientationabsolute', onOri); }
  function sensorsResume() {
    if (!PH.slept) return; PH.slept = false; if (!PH.on) return;
    PH.f = SD.aim(); PH.got = false; PH.ori = null;
    if ('ondeviceorientationabsolute' in window) addEventListener('deviceorientationabsolute', onOri); else addEventListener('deviceorientation', onOri);
  }
  function aimUi(on) { const r = $('eAim'), c = $('eAimName'); if (r) r.hidden = !on; if (c) { c.hidden = true; c._id = null; } }
  function setBtn(id, on) { const b = $(id); if (!b) return; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }

  /* ---------- input in the From Earth view ---------- */
  const IN = { pts: new Map(), moved: false, sx: 0, sy: 0, t0: 0, pinch: 0, vaz: 0, valt: 0, hist: [] };
  function bindInput() {
    const el = C.renderer.domElement;
    el.addEventListener('pointerdown', e => {
      if (!D.on) return;
      IN.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); D.anim = null; IN.vaz = IN.valt = 0;
      if (IN.pts.size === 1) { IN.sx = e.clientX; IN.sy = e.clientY; IN.t0 = performance.now(); IN.moved = false; IN.hist = []; }
      if (IN.pts.size === 2) { const [a, b] = [...IN.pts.values()]; IN.pinch = Math.hypot(a.x - b.x, a.y - b.y); IN.moved = true; }
    });
    el.addEventListener('pointermove', e => {
      if (!D.on) return;
      const p = IN.pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (IN.pts.size === 1) {
        if (Math.hypot(e.clientX - IN.sx, e.clientY - IN.sy) > 7) IN.moved = true;
        if (!IN.moved) return;
        const k = D.fov / Math.max(200, D.h || 600);
        if (PH.on) { PH.nudge = wrapS(PH.nudge + dx * k); return; }
        D.az = wrap(D.az - dx * k); D.alt = clamp(D.alt + dy * k, -85, 89);
        IN.hist.push({ t: performance.now(), az: D.az, alt: D.alt }); if (IN.hist.length > 8) IN.hist.shift();
      } else if (IN.pts.size === 2) {
        const [a, b] = [...IN.pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (IN.pinch > 0) D.fov = clamp(D.fov * IN.pinch / Math.max(1, d), 6, 100);
        IN.pinch = d;
      }
    });
    const up = e => {
      if (!D.on || !IN.pts.has(e.pointerId)) return;
      const was = IN.pts.size, now = performance.now(); IN.pts.delete(e.pointerId);
      if (was === 1 && !IN.moved && now - IN.t0 < 450) tap(e.clientX, e.clientY);
      if (was === 1 && IN.moved && IN.hist.length > 1 && !PH.on) {
        const h = IN.hist, l = h[h.length - 1]; let f = h[0]; for (const x of h) if (l.t - x.t <= 90) { f = x; break; }
        const sp = (l.t - f.t) / 1000; if (sp > 0.01 && now - l.t < 70) { IN.vaz = clamp(wrapS(l.az - f.az) / sp, -240, 240); IN.valt = clamp((l.alt - f.alt) / sp, -160, 160); }
      }
      if (!IN.pts.size) IN.pinch = 0;
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { if (!D.on) return; e.preventDefault(); D.fov = clamp(D.fov * Math.exp(clamp(e.deltaY, -120, 120) * 0.0018), 6, 100); }, { passive: false });
  }
  const PJ = new T.Vector3();
  function scr(v) { PJ.copy(v).project(G.cam); if (PJ.z > 1 || PJ.z < -1) return null; return { x: (PJ.x + 1) / 2 * D.w, y: (1 - PJ.y) / 2 * D.h }; }
  function picWorld(o) { return o.c.clone().multiplyScalar(RP).applyMatrix4(G.sky.matrix); }
  function tap(cx, cy) {
    const rc = C.renderer.domElement.getBoundingClientRect(), x = cx - rc.left, y = cy - rc.top;
    let best = null, bd = 1e9;
    G.pics.forEach(o => { const s = scr(picWorld(o)); if (!s) return; const d = Math.hypot(s.x - x, s.y - y), lim = Math.max(30, o.spx * 0.5); if (d < lim && d < bd) { bd = d; best = o; } });
    if (best) C.onPick(best.t.id);
  }

  /* ---------- open, close, draw ---------- */
  let ui = false;
  function bindUi() {
    if (ui) return; ui = true;
    $('eBack').addEventListener('click', () => C.onExit());
    $('eMinus').addEventListener('click', () => setTime(D.ms - 3600000));
    $('ePlus').addEventListener('click', () => setTime(D.ms + 3600000));
    $('eNow').addEventListener('click', () => setTime(Date.now()));
    $('eDark').addEventListener('click', () => setTime(darkest(Date.now()), 'Darkest tonight'));
    $('eGround').addEventListener('click', () => { D.ground = !D.ground; setBtn('eGround', D.ground); });
    $('ePhone').addEventListener('click', () => { if (PH.on) phoneOff(); else phoneOn(); });
    $('eAimName').addEventListener('click', () => { const id = $('eAimName')._id; if (id != null) C.onPick(id); });
    $('eInfo').addEventListener('click', () => C.toast('Stars are from the Hipparcos catalog, moved to this date and place. Each picture sits on its target’s catalog spot at the Seestar’s real field size, so it may be framed a little off. The Milky Way glow is a smooth band along its measured plane, not a photo.', 9000));
    if (!window.DeviceOrientationEvent || !matchMedia('(pointer:coarse)').matches) $('ePhone').hidden = true;
  }
  async function open() {
    if (!G) { domeBuild(); bindInput(); }
    bindUi();
    D.spot = E.spot || await mySpot();
    if (!D.spot) return false;
    $('eSpot').textContent = D.spot.name || 'Your spot';
    domeGround(D.spot); domePics();
    D.ground = true; setBtn('eGround', true);
    const now = Date.now();
    if (sunAltAt(now) < -12) setTime(now); else setTime(darkest(now), 'Darkest tonight');
    /* start looking straight up, then settle on your newest picture if it's above the horizon, else the south */
    const f = S.frame(D.ms, D.spot.lat, D.spot.lon); let goal = { az: 180, alt: 40 }, newest = null;
    G.pics.forEach(o => { const k = String(o.p.taken || o.p.added || ''); if (!newest || k > newest.k) newest = { o, k }; });
    if (newest) { const aa = S.altaz(S.toWorld(f, newest.o.t.ra, newest.o.t.dec)); if (aa.alt > 12) goal = { az: aa.az, alt: Math.min(aa.alt, 70) }; }
    D.az = goal.az; D.alt = 89; D.fov = 95;
    D.anim = { t0: performance.now(), dur: 2400, a: { alt: 89, fov: 95, az: goal.az }, b: { alt: goal.alt, fov: 65, az: goal.az } };
    D.on = true; D.sig = null; D.hand = null; IN.vaz = IN.valt = 0;
    $('earthUi').hidden = false;
    return true;
  }
  function close() { if (PH.on) phoneOff(); D.on = false; $('earthUi').hidden = true; const L = $('elabels'); if (L) L.innerHTML = ''; labPool.length = 0; }
  let labPool = [];
  function drawLabels() {
    const out = [];
    const cmp = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    cmp.forEach((n, i) => { const az = i * 45, m = D.ground && D.spot.mask ? Math.max(+D.spot.mask[Math.round(az * 2) % 720] || 0, 0) : 0; const s = scr(new T.Vector3(...S.worldOfAltAz(m + 2, az))); if (s) out.push({ x: s.x - 20, y: s.y - 22, w: 40, html: n, cls: 'cmp', center: true }); });
    const vis = [];
    G.pics.forEach(o => { const s = scr(picWorld(o)); if (!s || s.x < -60 || s.x > D.w + 60 || s.y < -60 || s.y > D.h + 60) return; vis.push({ o, s }); });
    vis.sort((a, b) => b.o.spx - a.o.spx);
    vis.slice(0, 24).forEach(({ o, s }) => out.push({ x: s.x - 50, y: s.y + Math.min(o.spx * 0.35, D.h * 0.3) + 4, w: 100, html: esc(C.label(o.t)), cls: '', center: true }));
    if (G.moon.visible) { const s = scr(G.moon.position); if (s) out.push({ x: s.x + 10, y: s.y - 8, html: 'Moon<small>' + Math.round(D.illum * 100) + '% lit</small>', cls: 'ring' }); }
    if (G.sun.visible) { const s = scr(G.sun.position); if (s) out.push({ x: s.x + 12, y: s.y - 8, html: 'Sun', cls: 'ring' }); }
    const host = $('elabels'); let n = 0;
    out.forEach(l => {
      if (l.x > D.w || l.y > D.h || l.x + (l.w || 90) < 0 || l.y < -20) return;
      let el = labPool[n]; if (!el) { el = document.createElement('div'); el.className = 'lab'; host.appendChild(el); labPool.push(el); }
      el.className = 'lab ' + (l.cls || ''); if (el._h !== l.html) { el.innerHTML = l.html; el._h = l.html; }
      el.style.textAlign = l.center ? 'center' : 'left'; el.style.width = l.center ? (l.w || 90) + 'px' : '';
      el.style.transform = 'translate(' + Math.round(l.x) + 'px,' + Math.round(l.y) + 'px)'; el.hidden = false; n++;
    });
    for (let i = n; i < labPool.length; i++) labPool[i].hidden = true;
    if (PH.on) aimName(vis);
  }
  /* while moving the device, name the picture inside the center ring so a tap on the name opens it */
  function aimName(vis) {
    const c = $('eAimName'); if (!c) return;
    const cx = D.w / 2, cy = D.h / 2; let best = null, bd = 1e9;
    vis.forEach(({ o, s }) => { const d = Math.hypot(s.x - cx, s.y - cy); if (d < Math.max(44, o.spx * 0.5) && d < bd) { bd = d; best = o; } });
    if (!best) { if (!c.hidden) c.hidden = true; c._id = null; return; }
    if (c._id !== best.t.id) { c._id = best.t.id; c.textContent = C.label(best.t) + ', tap for facts'; }
    if (c.hidden) c.hidden = false;
  }
  let lastLab = 0;
  const QT = new T.Quaternion(), MT = new T.Matrix4(), TV = new T.Vector3(), ORG = new T.Vector3();
  function frame(now, dt) {
    const w = C.renderer.domElement.clientWidth, h = C.renderer.domElement.clientHeight;
    if (w !== D.w || h !== D.h) { D.w = w; D.h = h; }
    G.cam.aspect = w / Math.max(1, h);
    if (D.anim) {
      const k = clamp((now - D.anim.t0) / D.anim.dur, 0, 1), e = ease(k);
      D.alt = lerp(D.anim.a.alt, D.anim.b.alt, e); D.fov = lerp(D.anim.a.fov, D.anim.b.fov, e);
      if (k >= 1) D.anim = null;
    } else if (!IN.pts.size && Math.abs(IN.vaz) + Math.abs(IN.valt) > 0.05) {
      D.az = wrap(D.az + IN.vaz * dt); D.alt = clamp(D.alt + IN.valt * dt, -85, 89);
      const k = Math.exp(-dt * 2.8); IN.vaz *= k; IN.valt *= k;
    }
    const cam = G.cam; cam.fov = D.fov; cam.updateProjectionMatrix();
    /* where the camera should point: the steadied device aim, or the dragged direction */
    const dev = PH.on && PH.got;
    if (dev) phoneAim(QT);
    else { const v = S.worldOfAltAz(D.alt, D.az); TV.set(v[0], v[1], v[2]); QT.setFromRotationMatrix(MT.lookAt(ORG, TV, YUP)); }
    if (dev && PH.fresh) { PH.fresh = false; D.hand = { t0: now, dur: 700, from: cam.quaternion.clone() }; }
    if (D.hand) { /* ease between dragging and moving the device so nothing jumps */
      const k = clamp((now - D.hand.t0) / D.hand.dur, 0, 1);
      cam.quaternion.copy(D.hand.from).slerp(QT, ease(k)); if (k >= 1) D.hand = null;
    } else if (dev) {
      /* hold still until the aim has moved about half a pixel, so a resting hand does not shimmer the stars */
      const hold = 0.7 * (D.fov * D2R) / Math.max(200, h);
      if (cam.quaternion.angleTo(QT) > hold) cam.quaternion.copy(QT);
    } else cam.quaternion.copy(QT);
    cam.updateMatrixWorld();
    /* the sky for this moment */
    const f = S.frame(D.ms, D.spot.lat, D.spot.lon), m = f.j2000;
    G.sky.matrix.set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1); G.sky.matrixWorldNeedsUpdate = true;
    const sv = S.sun(f).v, sa = Math.asin(clamp(sv[1], -1, 1)) * R2D, mo = S.moon(f);
    const day = smooth(-6, 8, sa), tw = smooth(-18, -4, sa) * (1 - smooth(2, 10, sa));
    G.bgMat.uniforms.uDay.value = day; G.bgMat.uniforms.uTw.value = tw; G.bgMat.uniforms.uSun.value.set(sv[0], sv[1], sv[2]);
    const dark = 1 - smooth(-16, -2, sa) * 0.96;
    G.mwMat.uniforms.uA.value = (1 - smooth(-18, -10, sa)) * smooth(10, 26, D.fov * 0 + 40);
    if (G.stars) { G.stars.material.uniforms.uA.value = dark; G.stars.material.uniforms.uZ.value = clamp(Math.sqrt(65 / D.fov), 1, 2.2); }
    if (G.lines) G.lines.material.opacity = 0.2 * dark;
    const pxs = 2 * Math.tan(D.fov * D2R / 2) / h;
    G.sun.position.set(sv[0] * 75, sv[1] * 75, sv[2] * 75); G.sun.scale.setScalar(Math.max(26, 0.53 * D2R * 75 / (pxs * 75)) * pxs); G.sun.visible = sa > -1;
    G.moon.position.set(mo.v[0] * 75, mo.v[1] * 75, mo.v[2] * 75); G.moon.scale.setScalar(Math.max(16, 0.52 * D2R / pxs) * pxs); G.moon.material.opacity = 0.35 + 0.65 * mo.illum; G.moon.visible = true; D.illum = mo.illum;
    const ppx = h / (2 * Math.tan(D.fov * D2R / 2)) / RP;
    G.pics.forEach(o => { o.spx = 2 * Math.tan(o.ah * D2R / 2) * RP * ppx; o.m.material.uniforms.op.value = 0.75 + 0.25 * dark; });
    G.ground.material.opacity = D.ground ? 1 : lerp(G.ground.material.opacity, 0, 0.2); G.ground.visible = G.ground.material.opacity > 0.01;
    if (!D.ground && G.ground.material.opacity < 0.02) G.ground.visible = false;
    G.hz.visible = true;
    /* draw only when the view changed, and once a second for the turning sky, so a still screen costs almost nothing */
    const q = cam.quaternion, sig = q.x + ',' + q.y + ',' + q.z + ',' + q.w + ',' + cam.fov + ',' + w + 'x' + h + ',' + Math.round(D.ms / 1000) + ',' + G.ground.material.opacity.toFixed(3) + ',' + G.pics.length + ',' + (D.ver || 0);
    const changed = sig !== D.sig;
    if (changed) D.tail = 2; else if (D.tail > 0) D.tail--; else if (now - (D.drawn || 0) < 1000) return;
    D.sig = sig; D.drawn = now;
    C.renderer.clear(); C.renderer.render(G.scene, cam);
    /* while the device steers the view, move the names every frame so they stay pinned to their stars */
    if (PH.on || D.hand || now - lastLab > 33 || !changed) { lastLab = now; drawLabels(); }
    if (D.fdirty && now - (D.tt || 0) > 30000) { D.tt = now; D.fdirty = false; }
  }

  window.MySkyEarth = {
    init(ctx) { C = ctx; buildSpace(); mySpot().then(s => { E.spot = s; updateSpace(Date.now(), true); }); },
    spaceFrame, spaceLabels, overSpot,
    get pos() { return E.pos; }, get spot() { return E.spot; }, get px() { return E.px || 0; },
    RE, AU,
    open, close, frame, refresh() { if (D.on) domePics(); },
    pause: sensorsPause, resume: sensorsResume,
    get on() { return D.on; }
  };
})();
