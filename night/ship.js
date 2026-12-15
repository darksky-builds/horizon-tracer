/* Night video: the little ship you ride to each target.
   Built from simple shapes on the device, so there is nothing to download, and kept to a few hundred triangles so an
   older iPad can draw it every frame. The ship is not to scale with anything in space, and the video says so. */
(function () {
  'use strict';
  const T3 = window.THREE; if (!T3) return;
  const D2R = Math.PI / 180;

  /* a soft round glow, made once and shared by every engine light */
  let GLOW = null;
  function glowTex() {
    if (GLOW) return GLOW;
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(200,235,255,0.85)'); g.addColorStop(0.45, 'rgba(90,170,255,0.28)'); g.addColorStop(1, 'rgba(40,90,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, 64, 64); GLOW = new T3.CanvasTexture(c); return GLOW;
  }

  /* the ship points down -z, the way a camera looks, with +y up. About 6 units long */
  function build(accent) {
    const root = new T3.Group(), body = new T3.Group(); root.add(body);
    const hull = new T3.MeshPhongMaterial({ color: 0xdfe3ea, specular: 0xffffff, shininess: 70, emissive: 0x161a22 });
    const dark = new T3.MeshPhongMaterial({ color: 0x343a44, specular: 0x8899aa, shininess: 40, emissive: 0x0b0d12 });
    const trim = new T3.MeshPhongMaterial({ color: new T3.Color(accent || '#f2a93b'), specular: 0xffffff, shininess: 50, emissive: 0x1a1006 });
    const glass = new T3.MeshPhongMaterial({ color: 0x0d1830, specular: 0xffffff, shininess: 140, emissive: 0x050a16 });
    /* the main body, turned on a lathe: a sharp nose, a fat middle, a cut off tail */
    const prof = [[0, 3.3], [0.16, 2.9], [0.34, 2.2], [0.5, 1.2], [0.58, 0.2], [0.56, -0.9], [0.48, -1.9], [0.42, -2.35], [0, -2.4]].map(p => new T3.Vector2(p[0], p[1]));
    const fus = new T3.Mesh(new T3.LatheGeometry(prof, 20), hull); fus.rotation.x = -Math.PI / 2; fus.scale.set(1, 1, 0.78); body.add(fus);
    /* a coloured stripe down the back, in your jacket colour */
    const stripe = new T3.Mesh(new T3.BoxGeometry(0.16, 0.05, 3.6), trim); stripe.position.set(0, 0.45, 0.1); body.add(stripe);
    /* canopy */
    const can = new T3.Mesh(new T3.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass); can.scale.set(0.3, 0.26, 1.0); can.position.set(0, 0.32, -1.15); body.add(can);
    /* swept wings */
    [-1, 1].forEach(s => {
      const wing = (k, mat, dx, dz) => { const ws = new T3.Shape(); ws.moveTo(0, 1.3 * k); ws.lineTo(s * 2.7 * k, -0.7 * k); ws.lineTo(s * 2.75 * k, -1.25 * k); ws.lineTo(0, -1.5 * k); ws.lineTo(0, 1.3 * k);
        const g = new T3.ExtrudeGeometry(ws, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
        const w = new T3.Mesh(g, mat); w.rotation.x = -Math.PI / 2; w.position.set(s * dx, -0.05, dz); body.add(w); return w; };
      wing(1, hull, 0.35, 0.2); const wl = wing(0.62, dark, 0.6, 0.55); wl.position.y = 0.0;
      /* wingtip fins with a coloured edge */
      const fin = new T3.Mesh(new T3.BoxGeometry(0.06, 0.5, 0.75), trim); fin.position.set(s * 3.08, 0.12, 1.05); fin.rotation.x = -0.35; body.add(fin);
      /* engine pods */
      const pod = new T3.Mesh(new T3.CylinderGeometry(0.27, 0.32, 1.9, 14), dark); pod.rotation.x = Math.PI / 2; pod.position.set(s * 1.05, -0.12, 1.35); body.add(pod);
      const cap = new T3.Mesh(new T3.SphereGeometry(0.27, 12, 8), hull); cap.position.set(s * 1.05, -0.12, 0.4); cap.scale.set(1, 1, 1.4); body.add(cap);
      const noz = new T3.Mesh(new T3.CylinderGeometry(0.33, 0.25, 0.25, 14, 1, true), dark); noz.rotation.x = Math.PI / 2; noz.position.set(s * 1.05, -0.12, 2.4); body.add(noz);
    });
    /* tail fin */
    const ts = new T3.Shape(); ts.moveTo(0, 0); ts.lineTo(1.6, 0); ts.lineTo(1.6, 0.2); ts.lineTo(1.35, 1.15); ts.lineTo(1.0, 1.15); ts.lineTo(0, 0);
    const tf = new T3.Mesh(new T3.ExtrudeGeometry(ts, { depth: 0.06, bevelEnabled: false }), hull); tf.rotation.y = -Math.PI / 2; tf.position.set(0.03, 0.3, 0.75); body.add(tf);
    /* engines: a hot core, a wide halo and a short blue flame, all added light */
    const tex = glowTex(), engines = [];
    [-1.05, 1.05, 0].forEach((x, i) => {
      const main = i < 2, z = main ? 2.55 : 2.45, y = main ? -0.12 : 0;
      const core = new T3.Sprite(new T3.SpriteMaterial({ map: tex, color: 0xffffff, blending: T3.AdditiveBlending, depthWrite: false, transparent: true }));
      const halo = new T3.Sprite(new T3.SpriteMaterial({ map: tex, color: 0x4fa3ff, blending: T3.AdditiveBlending, depthWrite: false, transparent: true }));
      const flame = new T3.Mesh(new T3.ConeGeometry(main ? 0.24 : 0.16, 1, 12, 1, true), new T3.MeshBasicMaterial({ color: 0x7cc4ff, transparent: true, opacity: 0.5, blending: T3.AdditiveBlending, depthWrite: false, side: T3.DoubleSide }));
      flame.rotation.x = -Math.PI / 2; [core, halo, flame].forEach(o => { o.position.set(x, y, z); body.add(o); });
      engines.push({ core, halo, flame, z, main });
    });
    /* navigation lights, red on the left and green on the right, like a real aircraft */
    const nav = [[-3.1, 0xff3030], [3.1, 0x30ff70]].map(([x, c]) => { const s = new T3.Sprite(new T3.SpriteMaterial({ map: tex, color: c, blending: T3.AdditiveBlending, depthWrite: false, transparent: true })); s.position.set(x, 0.0, 0.85); s.scale.set(0.5, 0.5, 1); body.add(s); return s; });
    return { root, body, engines, nav, trim };
  }
  /* engine strength 0 (idle) to 1 (full), with a flicker that never repeats exactly */
  function thrust(sh, k, t) {
    const fl = 1 + 0.08 * Math.sin(t * 61) + 0.05 * Math.sin(t * 97 + 1.3);
    sh.engines.forEach(e => {
      const s = (e.main ? 1 : 0.6) * fl;
      e.core.scale.set(0.55 * s * (0.7 + 0.5 * k), 0.55 * s * (0.7 + 0.5 * k), 1);
      e.halo.scale.set(1.9 * s * (0.5 + 0.9 * k), 1.9 * s * (0.5 + 0.9 * k), 1); e.halo.material.opacity = 0.45 + 0.5 * k;
      const L = (0.4 + 2.6 * k) * s; e.flame.scale.set(1, L, 1); e.flame.position.z = e.z + L / 2; e.flame.material.opacity = 0.18 + 0.4 * k;
    });
    const blink = (Math.floor(t * 1.2) % 2 === 0) ? 1 : 0.25; sh.nav.forEach(n => { n.material.opacity = blink; });
  }

  /* its own small drawing surface with a see through background, so the ship can sit over the flight picture */
  let RR = null;
  function rig(lite) {
    if (RR) return RR;
    const cv = document.createElement('canvas');
    let renderer; try { renderer = new T3.WebGLRenderer({ canvas: cv, alpha: true, antialias: !lite, premultipliedAlpha: true, preserveDrawingBuffer: false }); } catch (e) { return null; }
    renderer.setPixelRatio(1); renderer.setClearColor(0x000000, 0);
    const scene = new T3.Scene(), cam = new T3.PerspectiveCamera(28, 1, 0.5, 200);
    scene.add(new T3.HemisphereLight(0x9fb4e0, 0x1a1410, 0.9));
    const key = new T3.DirectionalLight(0xfff1dc, 1.25); key.position.set(-3, 6, -10); scene.add(key);
    const rim = new T3.DirectionalLight(0x6fa8ff, 0.9); rim.position.set(4, 2, 8); scene.add(rim);
    const ship = build('#f2a93b'); scene.add(ship.root);
    RR = { cv, renderer, scene, cam, ship, size: '', key }; return RR;
  }
  /* draw the ship seen from just behind and above. p: {w, h, bank, pitch, yaw, thrust, t, key (tint of the light
     ahead, from the target's colour)} */
  function render(p) {
    const r = rig(p.lite); if (!r) return null;
    const sz = p.w + 'x' + p.h; if (r.size !== sz) { r.renderer.setSize(p.w, p.h, false); r.size = sz; }
    if (p.accent && r.accent !== p.accent) { r.ship.trim.color.set(p.accent); r.accent = p.accent; }
    if (p.key) r.key.color.setRGB(p.key[0], p.key[1], p.key[2]);
    r.cam.aspect = p.w / p.h; r.cam.position.set(0, 3.4, 15.5); r.cam.lookAt(0, 0.2, -2); r.cam.updateProjectionMatrix();
    const b = r.ship.body; b.rotation.set(p.pitch || 0, p.yaw || 0, p.bank || 0, 'YXZ');
    r.ship.root.position.set(p.x || 0, p.y || 0, p.z || 0);
    thrust(r.ship, p.thrust == null ? 0.6 : p.thrust, p.t || 0);
    r.renderer.render(r.scene, r.cam);
    return r.cv;
  }
  window.NSHIP = { build, thrust, render, D2R };
})();
