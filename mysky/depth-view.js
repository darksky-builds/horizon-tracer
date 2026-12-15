/* My Sky: one of your pictures opened up in 3D.
 * The stars found in your picture are lifted out of it and moved to their measured
 * Gaia distances. The glow of the target stays on a flat layer at its published
 * distance, because no measured 3D shape is used for it. Runs on your device only.
 */
(function () {
  'use strict';
  const T = window.THREE, PC = 3.26156;
  let V = null; /* the open view */

  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const nf = v => Math.round(v).toLocaleString('en-US');
  function lyWords(v) {
    if (v >= 1e9) return +(v / 1e9).toPrecision(2) + ' billion';
    if (v >= 1e6) return +(v / 1e6).toPrecision(2) + ' million';
    if (v >= 1000) return nf(Math.round(v / 10) * 10);
    return nf(v);
  }
  /* Gaia colour (BP minus RP) in plain words; the Sun is about 0.82 */
  function colorWords(c) {
    if (c == null) return null;
    return c < 0.1 ? 'blue-white' : c < 0.55 ? 'white' : c < 0.95 ? 'yellow-white, close to the Sun\'s colour' : c < 1.5 ? 'orange' : 'deep orange-red';
  }
  function colorRGB(c) {
    if (c == null) return [1, 1, 1];
    const t = clamp((c + 0.3) / 2.6, 0, 1);
    return [clamp(0.62 + t * 0.6, 0, 1), clamp(0.78 + t * 0.1 - t * t * 0.35, 0, 1), clamp(1.05 - t * 0.85, 0, 1)];
  }

  function css() {
    if ($('d3css')) return;
    const s = document.createElement('style'); s.id = 'd3css';
    s.textContent = `
#d3{position:fixed;inset:0;z-index:40;background:#000;display:flex;flex-direction:column}
#d3 .d3top{position:absolute;top:0;left:0;right:0;z-index:2;display:flex;align-items:center;gap:8px;padding:calc(8px + env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) 8px max(10px,env(safe-area-inset-left));background:linear-gradient(rgba(0,0,0,.75),rgba(0,0,0,0))}
#d3 .d3top h2{font-size:17px;flex:1;text-shadow:0 1px 4px #000}
#d3 canvas{display:block;width:100%;height:100%;touch-action:none}
:root.red #d3 canvas{filter:grayscale(1) sepia(1) saturate(5) hue-rotate(-45deg) brightness(.55)}
#d3 .d3bot{position:absolute;left:0;right:0;bottom:0;z-index:2;padding:8px max(10px,env(safe-area-inset-right)) calc(10px + env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));display:flex;flex-direction:column;gap:8px;pointer-events:none}
#d3 .d3bot>*{pointer-events:auto}
#d3 .d3row{display:flex;gap:8px;flex-wrap:wrap}
#d3 .d3row button{background:var(--panel);font-size:14px;padding:6px 12px;min-height:40px}
#d3 .d3row button[aria-pressed=true]{border-color:var(--acc);color:var(--acc)}
#d3 .d3card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:10px 12px;max-width:460px;-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
#d3 .d3card b{display:block;font-size:16px}
#d3 .d3card p{margin:.25em 0;font-size:14px;color:var(--text)}
#d3 .d3card small{display:block;color:var(--faint);font-size:12px;margin-top:4px}
#d3 .d3msg{position:absolute;left:50%;top:45%;transform:translate(-50%,-50%);z-index:2;text-align:center;max-width:320px;color:var(--text);text-shadow:0 1px 6px #000;font-size:15px}
#d3 .d3lab{position:absolute;left:0;top:0;will-change:transform;z-index:1;font-size:11px;color:#cfd3db;text-shadow:0 1px 3px #000;white-space:nowrap;pointer-events:none;transform:translate(-50%,-140%)}
:root.red #d3 .d3lab{color:var(--text)}
#d3 .d3ruler{position:absolute;left:0;top:0;will-change:transform;z-index:1;font-size:11px;color:#9aa0aa;white-space:nowrap;pointer-events:none;transform:translate(6px,-50%)}
`;
    document.head.appendChild(s);
  }

  function open(o) {
    /* o: { pic, url, target:{id,name,dist}, label, saved, save(savedModel), taken } */
    close(); css();
    const el = document.createElement('div'); el.id = 'd3'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Your picture in 3D');
    el.innerHTML = `<div class="d3top"><button type="button" id="d3x">Back</button><h2>${esc(o.label)} in 3D</h2></div>
<div class="d3msg" id="d3msg">Finding the stars in your picture</div>
<div class="d3bot"><div class="d3card" id="d3card" hidden></div>
<div class="d3row" id="d3row" hidden><button type="button" id="d3home">Your view</button><button type="button" id="d3turn">Turn to the side</button><button type="button" id="d3pic" aria-pressed="true">Picture</button><button type="button" id="d3all" aria-pressed="false">More Gaia stars</button><button type="button" id="d3how">How this works</button></div></div>`;
    document.body.appendChild(el);
    $('d3x').onclick = close;
    V = { el, o, labs: [], alive: true };
    run(o).catch(e => { msg('Something went wrong opening this picture in 3D. ' + (e && e.message ? e.message : '')); });
  }
  function msg(s) { const m = $('d3msg'); if (m) { m.hidden = !s; m.textContent = s || ''; } }
  function close() {
    if (!V) return;
    V.alive = false; cancelAnimationFrame(V.raf);
    if (V.r) { V.scene.traverse(x => { if (x.material) { if (x.material.map) x.material.map.dispose(); x.material.dispose(); } if (x.geometry) x.geometry.dispose(); }); V.r.dispose(); V.r.forceContextLoss && V.r.forceContextLoss(); }
    if (V.onResize) removeEventListener('resize', V.onResize);
    V.el.remove(); V = null;
  }

  function loadImg(u) { return new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = u; }); }

  async function run(o) {
    const img = await loadImg(o.url); if (!V || !V.alive) return;
    if (!img) return msg('This picture could not be read.');
    await new Promise(r => setTimeout(r, 30)); /* lets the message paint before the work */
    const m = await Model3D.build(img, o.target.id, o.taken, { saved: o.saved });
    if (!V || !V.alive) return;
    if (!m.ok) return msg(m.why + (m.noField ? ' It arrives with the next app update.' : ''));
    if (!o.saved && o.save) o.save(m.save);
    msg('');
    V.m = m; build3D(img, m);
  }

  /* ---------- the scene ---------- */
  function build3D(img, m) {
    const host = V.el, w = m.w, h = m.h;
    /* lighter graphics: no smoothing and one pixel per pixel, so an older iPad runs this beside the sky without strain */
    const lite = !!V.o.lite, r = new T.WebGLRenderer({ antialias: !lite, alpha: false, powerPreference: lite ? 'low-power' : 'default' });
    r.setPixelRatio(lite ? 1 : Math.min(devicePixelRatio || 1, 2)); r.setClearColor(0x000000, 1);
    host.insertBefore(r.domElement, host.firstChild);
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(40, 1, 0.5, 20000);
    V.r = r; V.scene = scene; V.cam = cam;

    /* the picture is 100 units wide at the target's distance; the eye sits E in front of it */
    const PW = 100, PH = 100 * h / w, E = 300;
    V.PW = PW; V.PH = PH; V.E = E;
    const main = m.layers.find(l => l.main), Dt = main && main.ly ? main.ly : null;
    const withD = m.stars.filter(s => s.ly && s.x != null);
    /* depth: each step of ten times the distance is the same length on screen */
    const ref = Dt || (withD.length ? withD.map(s => s.ly).sort((a, b) => a - b)[withD.length >> 1] : 1000);
    let minL = Math.log10(ref), maxL = Math.log10(ref);
    withD.forEach(s => { const L = Math.log10(s.ly); minL = Math.min(minL, L); maxL = Math.max(maxL, L); });
    const front = Math.max(0.3, Math.log10(ref) - minL), S = Math.min(PW * 0.55, (E * 0.7) / front);
    const zOf = ly => -S * (Math.log10(ly) - Math.log10(ref));
    V.zOf = zOf; V.S = S; V.ref = ref;
    V.zMin = Math.min(0, zOf(Math.pow(10, maxL))); V.zMax = Math.max(0, zOf(Math.pow(10, minL)));
    /* a point at depth z lines up with picture pixel (x, y) when seen from the eye */
    const place = (x, y, z) => { const k = (E - z) / E; return new T.Vector3((x / w - 0.5) * PW * k, (0.5 - y / h) * PH * k, z); };

    /* lift the found stars out of the picture: copy each one's light, then fill its spot from the sky around it */
    const base = document.createElement('canvas'); base.width = w; base.height = h;
    const bg = base.getContext('2d'); bg.drawImage(img, 0, 0, w, h);
    const lifted = [], raw = bg.getImageData(0, 0, w, h);
    const seen = withD.filter(s => s.seen && s.x > 2 && s.y > 2 && s.x < w - 2 && s.y < h - 2);
    seen.forEach(s => {
      const rad = Math.round(clamp(3 + (13.5 - (s.g || 12)) * 1.7, 4, 22) * w / 2048 + 2);
      const x0 = Math.round(s.x) - rad, y0 = Math.round(s.y) - rad, N = rad * 2 + 1;
      /* the sky level just outside the star */
      const ring = [[], [], []];
      for (let a = 0; a < 32; a++) {
        const px = clamp(Math.round(s.x + Math.cos(a / 32 * 6.283) * (rad + 1)), 0, w - 1), py = clamp(Math.round(s.y + Math.sin(a / 32 * 6.283) * (rad + 1)), 0, h - 1), i = (py * w + px) * 4;
        ring[0].push(raw.data[i]); ring[1].push(raw.data[i + 1]); ring[2].push(raw.data[i + 2]);
      }
      const sky = ring.map(a => a.sort((p, q) => p - q)[a.length >> 1]);
      const pc = document.createElement('canvas'); pc.width = pc.height = N; const pg = pc.getContext('2d'), pd = pg.createImageData(N, N);
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const X = x0 + i, Y = y0 + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const d = Math.hypot(i - rad, j - rad) / rad; if (d > 1) continue;
        const q = (Y * w + X) * 4, fall = d < 0.6 ? 1 : 1 - (d - 0.6) / 0.4, o = (j * N + i) * 4;
        for (let c = 0; c < 3; c++) {
          const v = raw.data[q + c]; pd.data[o + c] = clamp((v - sky[c]) * fall, 0, 255);
          raw.data[q + c] = Math.round(v * (1 - fall) + sky[c] * fall); /* fill the hole */
        }
        pd.data[o + 3] = 255;
      }
      pg.putImageData(pd, 0, 0);
      lifted.push({ s, tex: new T.CanvasTexture(pc), rad });
    });
    bg.putImageData(raw, 0, 0);
    const picTex = new T.CanvasTexture(base);
    const plane = new T.Mesh(new T.PlaneGeometry(PW, PH), new T.MeshBasicMaterial({ map: picTex, transparent: true, depthWrite: false }));
    scene.add(plane); V.plane = plane;
    /* a thin frame so the picture's edge reads from the side */
    const fr = new T.LineSegments(new T.EdgesGeometry(new T.PlaneGeometry(PW, PH)), new T.LineBasicMaterial({ color: 0x5a6070, transparent: true, opacity: 0.6 }));
    scene.add(fr);

    V.pick = [];
    const pxPerUnit = w / PW;
    lifted.forEach(L => {
      const z = zOf(L.s.ly), p = place(L.s.x, L.s.y, z), k = (E - z) / E;
      const size = (L.rad * 2 + 1) / pxPerUnit * k;
      const sp = new T.Sprite(new T.SpriteMaterial({ map: L.tex, blending: T.AdditiveBlending, depthWrite: false, transparent: true }));
      sp.position.copy(p); sp.scale.set(size, size, 1); sp.userData = { s: L.s, base: size }; scene.add(sp); V.pick.push(sp);
      /* a faint line back to the picture shows how far it moved */
      const g = new T.BufferGeometry().setFromPoints([p, place(L.s.x, L.s.y, 0)]);
      const ln = new T.Line(g, new T.LineBasicMaterial({ color: 0x8a93a6, transparent: true, opacity: 0.22 })); scene.add(ln); sp.userData.line = ln;
    });

    /* fainter Gaia stars in the frame that weren't lifted, as small dots in their Gaia colour */
    const rest = withD.filter(s => !s.seen);
    if (rest.length) {
      const pos = new Float32Array(rest.length * 3), col = new Float32Array(rest.length * 3);
      rest.forEach((s, i) => { const p = place(s.x, s.y, zOf(s.ly)); pos.set([p.x, p.y, p.z], i * 3); col.set(colorRGB(s.c), i * 3); });
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3));
      const pts = new T.Points(g, new T.PointsMaterial({ size: 3, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false }));
      pts.visible = false; scene.add(pts); V.rest = pts; V.restList = rest;
    }

    /* other catalogued objects in the frame, at their own published distance */
    m.layers.filter(l => !l.main && l.ly).forEach(l => {
      const z = zOf(l.ly), p = place(l.x, l.y, z);
      const ring = new T.Mesh(new T.RingGeometry(3.2, 3.6, 48), new T.MeshBasicMaterial({ color: 0xf2a93b, transparent: true, opacity: 0.7, side: T.DoubleSide, depthWrite: false }));
      ring.position.copy(p); scene.add(ring); ring.userData = { layer: l }; V.pick.push(ring);
      V.labs.push({ p, text: l.name || l.id });
    });

    /* depth ruler beside the picture: a mark at every ten times the distance */
    const rx = -PW / 2 - 6, ry = -PH / 2;
    const marks = [];
    for (let L = Math.floor(minL); L <= Math.ceil(maxL) + 0.01; L++) marks.push(Math.pow(10, L));
    const zs = marks.map(zOf), zA = Math.min.apply(null, zs.concat(0)), zB = Math.max.apply(null, zs.concat(0));
    const axis = new T.BufferGeometry().setFromPoints([new T.Vector3(rx, ry, zA), new T.Vector3(rx, ry, zB)]);
    scene.add(new T.Line(axis, new T.LineBasicMaterial({ color: 0x6b7280 })));
    marks.forEach(v => { const z = zOf(v), t = new T.BufferGeometry().setFromPoints([new T.Vector3(rx - 1.5, ry, z), new T.Vector3(rx + 1.5, ry, z)]); scene.add(new T.Line(t, new T.LineBasicMaterial({ color: 0x9aa0aa }))); V.labs.push({ p: new T.Vector3(rx, ry, z), text: lyWords(v) + ' ly', ruler: true }); });
    V.labs.push({ p: new T.Vector3(rx, ry, 0), text: (main ? (main.name || main.id) : 'Picture') + (Dt ? ', ' + lyWords(Dt) + ' ly' : ''), ruler: true, strong: true });
    V.labs.forEach(L => { const d = document.createElement('div'); d.className = L.ruler ? 'd3ruler' : 'd3lab'; d.textContent = L.text; if (L.strong) d.style.color = 'var(--acc)'; host.appendChild(d); L.el = d; });

    /* camera: orbit around the middle of the picture */
    V.orb = { yaw: 0, pitch: 0, dist: E, tYaw: 0, tPitch: 0, tDist: E, cz: 0, tCz: 0 };
    const fit = () => {
      const W = host.clientWidth, H = host.clientHeight; r.setSize(W, H, false); cam.aspect = W / Math.max(1, H);
      /* the picture just fills the screen from the eye, so it starts out looking exactly like your picture */
      const vh = Math.max(PH, PW / cam.aspect) * 1.04; cam.fov = 2 * Math.atan(vh / 2 / E) * 180 / Math.PI; cam.updateProjectionMatrix();
      V.W = W; V.H = H; V.need = true;
    };
    V.onResize = fit; addEventListener('resize', fit); fit();
    controls();
    $('d3row').hidden = false;
    card(intro(m, Dt, seen.length, withD.length));
    /* a slow turn to the side and back shows the depth on first open */
    setTimeout(() => { if (V && !V.touched) { V.orb.tYaw = 0.55; setTimeout(() => { if (V && !V.touched) V.orb.tYaw = 0; }, 2600); } }, 900);
    let last = performance.now(); const PQ = new T.Vector3(), was = {};
    /* draws only while something moves. A still view costs nothing, and labels move by transform, not layout */
    const loop = now => {
      if (!V || !V.alive) return; V.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000); last = now; const k = 1 - Math.exp(-dt * 5);
      const O = V.orb, moving = Math.abs(O.tYaw - O.yaw) + Math.abs(O.tPitch - O.pitch) + Math.abs(O.tCz - O.cz) * 0.01 + Math.abs(Math.log(O.tDist / O.dist)) > 1e-4;
      const st = V.picOn + ',' + (V.rest ? V.rest.visible : 0);
      if (!moving && !V.need && st === was.st) return;
      V.need = false; was.st = st;
      if (moving) { O.yaw += (O.tYaw - O.yaw) * k; O.pitch += (O.tPitch - O.pitch) * k; O.dist += (O.tDist - O.dist) * k; O.cz += (O.tCz - O.cz) * k; }
      else { O.yaw = O.tYaw; O.pitch = O.tPitch; O.dist = O.tDist; O.cz = O.tCz; }
      cam.position.set(Math.sin(O.yaw) * Math.cos(O.pitch) * O.dist, Math.sin(O.pitch) * O.dist, O.cz + Math.cos(O.yaw) * Math.cos(O.pitch) * O.dist);
      cam.lookAt(0, 0, O.cz);
      const side = Math.min(1, Math.hypot(O.yaw, O.pitch) / 0.35);
      plane.material.opacity = V.picOn ? 1 - 0.25 * side : 0.12;
      V.pick.forEach(sp => { if (sp.userData.line) sp.userData.line.material.opacity = 0.22 * side; });
      r.render(scene, cam);
      V.labs.forEach(L => {
        const q = PQ.copy(L.p).project(cam), on = q.z < 1 && Math.abs(q.x) < 1.05 && Math.abs(q.y) < 1.05;
        const show = on && (L.ruler ? side > 0.3 : true);
        if (L.shown !== show) { L.el.style.display = show ? '' : 'none'; L.shown = show; }
        L.sx = (q.x + 1) / 2 * V.W; L.sy = (1 - q.y) / 2 * V.H; L.on = on;
        if (show) L.el.style.transform = 'translate3d(' + L.sx.toFixed(1) + 'px,' + L.sy.toFixed(1) + 'px,0) ' + (L.ruler ? 'translate(6px,-50%)' : 'translate(-50%,-140%)');
      });
      const tgt = V.labs.find(L => L.strong);
      if (tgt && tgt.on) V.labs.forEach(L => { if (L.ruler && !L.strong && L.shown && Math.abs(L.sy - tgt.sy) < 16 && Math.abs(L.sx - tgt.sx) < 90) { L.el.style.display = 'none'; L.shown = false; } });
    };
    V.picOn = true;
    V.raf = requestAnimationFrame(loop);
  }

  function intro(m, Dt, nSeen, nD) {
    const main = m.layers.find(l => l.main);
    let h = `<b>${nSeen} stars from your picture, moved to their measured distances</b>`;
    h += `<p>Turn it with a finger. Stars in front of ${esc(main ? main.name || main.id : 'the target')} come toward you, stars behind it sink back.</p>`;
    if (main && main.ly) h += `<p>The glow stays flat at ${esc(main.name || main.id)}'s distance, ${esc(main.words || 'about ' + lyWords(main.ly) + ' light years')}. Its real 3D shape isn't measured, so it isn't shown.</p>`;
    h += `<small>Stars and distances: Gaia DR3, Bailer-Jones and others 2021. ${m.matched} stars matched the catalog.</small>`;
    return h;
  }
  function card(h) { const c = $('d3card'); if (!c) return; c.innerHTML = h; c.hidden = !h; }

  function starCard(s) {
    const m = V.m, main = m.layers.find(l => l.main);
    const nm = s.name || 'A star with no common name';
    let h = `<b>${esc(nm)}</b>`;
    if (s.ly) {
      const rough = s.lyLo && s.lyHi && (s.lyHi - s.lyLo) / s.ly > 0.4;
      h += `<p>About ${lyWords(s.ly)} light years away` + (s.lyLo && s.lyHi ? ` (${lyWords(s.lyLo)} to ${lyWords(s.lyHi)})` : '') + (rough ? '. This distance is rough.' : '.') + '</p>';
      h += `<p>The light you caught left it about ${lyWords(s.ly)} years ago.</p>`;
      if (main && main.ly && !main.range) {
        const d = main.ly - s.ly, lo = s.lyLo, hi = s.lyHi;
        if (lo && hi && main.ly >= lo && main.ly <= hi) h += `<p>About as far as ${esc(main.name || main.id)}.</p>`;
        else h += `<p>About ${lyWords(Math.abs(d))} light years ${d > 0 ? 'in front of' : 'behind'} ${esc(main.name || main.id)}.</p>`;
      }
    } else h += '<p>Gaia has no reliable distance for it, so it stays in the picture.</p>';
    if (s.member) h += `<p>Counted as a member of the star cluster ${esc(s.member)}.</p>`;
    const cw = colorWords(s.c); if (cw) h += `<p>Its colour in Gaia's measurements is ${cw}.</p>`;
    h += `<small>Gaia DR3 ${esc(s.id)}. Distance from Bailer-Jones and others 2021${s.member ? ', membership from Hunt and Reffert 2023' : ''}${s.name ? ', name from SIMBAD' : ''}.</small>`;
    card(h);
  }
  function layerCard(l) {
    let h = `<b>${esc(l.name || l.id)}</b><p>${esc(l.type || '')}${l.words ? ', ' + esc(l.words) : ''}.</p>`;
    if (l.src) h += `<small>Distance source: ${esc(l.src)}</small>`;
    card(h);
  }
  function howCard() {
    card(`<b>How this works</b><p>Your phone finds the stars in your picture and matches their pattern to the Gaia star catalog. Each matched star is cut out of the picture and set at the distance Gaia measured for it.</p><p>Depth is stretched so it fits: each mark on the ruler is ten times farther than the one before. From your view, everything lines up exactly with your picture.</p><p>${limits()}</p><p>Nothing is added that wasn't measured. Your picture never leaves this device.</p>`);
  }
  function limits() {
    const f = V && V.m && V.m.field, gf = f && (f.gfaint || (f.stars || []).reduce((a, s) => s.g != null && s.g > a ? s.g : a, 0));
    return (gf ? `Stars are included down to Gaia magnitude ${Math.round(gf * 10) / 10}, so fainter ones stay flat in the picture. ` : 'Only the brighter stars are included, so fainter ones stay flat in the picture. ') +
      'A few very bright stars have no Gaia distance and stay in the picture too. The glow of gas or a galaxy has no measured 3D shape, so it stays a flat layer at its distance.';
  }

  /* ---------- touch and mouse ---------- */
  function controls() {
    const cv = V.r.domElement, O = V.orb, pts = new Map();
    let pinch0 = 0, dist0 = 0, moved = false, lastTap = 0;
    cv.addEventListener('pointerdown', e => { try { cv.setPointerCapture(e.pointerId); } catch (_) { } pts.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }); moved = false; if (!V.touched) card(''); V.touched = true; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); dist0 = O.tDist; } });
    cv.addEventListener('pointermove', e => {
      const p = pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (Math.hypot(p.x - p.x0, p.y - p.y0) > 6) moved = true;
      if (pts.size === 1) { const s = 3.2 / Math.min(V.W, V.H); O.tYaw = clamp(O.tYaw - dx * s, -2.9, 2.9); O.tPitch = clamp(O.tPitch + dy * s, -1.35, 1.35); }
      else if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0 > 0) O.tDist = clamp(dist0 * pinch0 / d, 40, 1400); }
    });
    const up = e => {
      const p = pts.get(e.pointerId); pts.delete(e.pointerId);
      if (!p || moved || pts.size) return;
      const now = performance.now();
      if (now - lastTap < 320) { home(); lastTap = 0; return; } lastTap = now;
      tap(e.clientX, e.clientY);
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', e => pts.delete(e.pointerId));
    cv.addEventListener('wheel', e => { e.preventDefault(); O.tDist = clamp(O.tDist * Math.exp(e.deltaY * 0.0015), 40, 1400); }, { passive: false });
    const home = () => { O.tYaw = 0; O.tPitch = 0; O.tDist = V.E; O.tCz = 0; };
    /* from the side, frame the whole depth from the nearest star to the farthest */
    const sideFit = () => {
      const cam = V.cam, vt = Math.tan(cam.fov * Math.PI / 360), ht = vt * cam.aspect;
      const span = (V.zMax - V.zMin) + 20, tall = V.PH * (V.E - V.zMin) / V.E + 20;
      O.tCz = (V.zMax + V.zMin) / 2;
      O.tDist = clamp(Math.max(span / 2 / ht, tall / 2 / vt) * 1.12 + V.PW * (V.E - V.zMin) / V.E / 2, V.E * 0.6, 1400);
    };
    $('d3home').onclick = home;
    $('d3turn').onclick = () => { V.touched = true; if (O.tYaw > 0.8) home(); else { O.tYaw = 1.35; O.tPitch = 0.12; sideFit(); } card(''); };
    $('d3pic').onclick = e => { V.picOn = !V.picOn; e.currentTarget.setAttribute('aria-pressed', V.picOn); };
    const all = $('d3all');
    if (!V.rest) all.hidden = true;
    else { all.textContent = 'More Gaia stars (' + V.restList.length + ')'; all.onclick = () => { V.rest.visible = !V.rest.visible; all.setAttribute('aria-pressed', V.rest.visible); }; }
    $('d3how').onclick = howCard;
  }
  function tap(x, y) {
    V.need = true;
    const rect = V.r.domElement.getBoundingClientRect(); let best = null, bd = 28;
    V.pick.forEach(o => { const q = o.position.clone().project(V.cam); if (q.z > 1) return; const sx = (q.x + 1) / 2 * rect.width, sy = (1 - q.y) / 2 * rect.height, d = Math.hypot(sx - (x - rect.left), sy - (y - rect.top)); if (d < bd) { bd = d; best = o; } });
    if (V.rest && V.rest.visible) {
      const pos = V.rest.geometry.attributes.position.array;
      V.restList.forEach((s, i) => { const q = new T.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).project(V.cam); if (q.z > 1) return; const d = Math.hypot((q.x + 1) / 2 * rect.width - (x - rect.left), (1 - q.y) / 2 * rect.height - (y - rect.top)); if (d < bd * 0.6) { bd = d / 0.6; best = { userData: { s } }; } });
    }
    if (!best) return card(intro(V.m, null, V.pick.filter(o => o.userData.s).length, 0));
    if (best.userData.s) starCard(best.userData.s); else if (best.userData.layer) layerCard(best.userData.layer);
  }

  window.MySkyDepth = { open, close, isOpen: () => !!V };
})();
