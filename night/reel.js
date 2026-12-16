/* Night video. Builds a short 3D film of one night from the pictures you add.
   Everything runs on the device. Pictures are read with a file picker and never leave it. */
(function () {
  'use strict';
  const T3 = window.THREE, S = window.NSKY, D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const $ = id => document.getElementById(id);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const ease = k => { k = clamp(k, 0, 1); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
  const easeOut = k => { k = clamp(k, 0, 1); return 1 - Math.pow(1 - k, 3); };
  const win = (t, a, b, fi, fo) => clamp(Math.min((t - a) / fi, (b - t) / fo), 0, 1); /* fade in from a, out by b */
  const RS = 900;
  const SEESTAR = { w: 3.99, h: 2.24, name: 'Seestar S30 Pro' }; /* tele field in degrees, from 160 mm and the IMX585 */
  const COATS = ['#2f4a6b', '#7a3a2c', '#46603d', '#5f646b', '#c98a2e', '#1e2024'];
  const MAXPH = 12;
  const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Display", system-ui, "Segoe UI", Roboto, sans-serif';

  /* ---------- small helpers ---------- */
  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem('nreel:' + k)); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('nreel:' + k, JSON.stringify(v)); } catch (e) {} },
    main(k, d) { try { const v = JSON.parse(localStorage.getItem('smp3:' + k)); return v == null ? d : v; } catch (e) { return d; } }
  };
  function tzOff(tz, t) {
    const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(t));
    const g = k => +p.find(x => x.type === k).value;
    return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - Math.floor(t / 1000) * 1000;
  }
  function localToUtc(y, mo, d, h, mi, tz) { let t = Date.UTC(y, mo - 1, d, h, mi); t = Date.UTC(y, mo - 1, d, h, mi) - tzOff(tz, t); return Date.UTC(y, mo - 1, d, h, mi) - tzOff(tz, t); }
  function ymdIn(tz, t) { const p = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t)); return p.slice(0, 10); }
  function hourIn(tz, t) { return +new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' }).format(new Date(t)); }
  function nightOf(tz, t) { return hourIn(tz, t) < 12 ? ymdIn(tz, t - 12 * 3600000) : ymdIn(tz, t); }
  function fmtTime(ms, tz) { return new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(new Date(ms)).replace(' AM', ' am').replace(' PM', ' pm'); }
  function hhmm(ms, tz) { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms)); }
  function fmtDay(ymd) { const [y, m, d] = ymd.split('-').map(Number); return new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(Date.UTC(y, m - 1, d, 12))); }
  function nightStart(ymd, tz) { const [y, m, d] = ymd.split('-').map(Number); return localToUtc(y, m, d, 12, 0, tz); }
  const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  /* loose form for search: drops apostrophes and a plural or possessive s on each word, so "witches broom" finds "Witch's Broom" */
  const fz = s => String(s || '').toUpperCase().replace(/['’]/g, '').split(/[^A-Z0-9]+/).map(w => w.length > 3 ? w.replace(/(ES|S)$/, '') : w).join('');
  /* common nicknames people search by. The first one shows under the name when it is the better known name */
  const NICK = {
    'NGC 6960': ["Witch's Broom", 'Witches Broom', 'Witch Broom', 'Western Veil', 'Veil', 'Cygnus Loop'],
    'NGC 6992': ['Network Nebula', 'Eastern Veil', 'Veil', 'Cygnus Loop'],
    'M42': ['Great Orion Nebula'], 'M16': ['Pillars of Creation'], 'M17': ['Swan Nebula', 'Checkmark Nebula', 'Horseshoe Nebula'],
    'M27': ['Apple Core'], 'M45': ['Seven Sisters', 'Subaru'], 'M44': ['Praesepe'], 'M13': ['Great Hercules Cluster'], 'M64': ['Sleeping Beauty'],
    'IC 1848': ['Embryo Nebula'], 'IC 1396': ["Elephant's Trunk", 'Elephants Trunk'], 'NGC 2264': ['Cone Nebula', 'Christmas Tree Cluster'],
    'NGC 7293': ['Eye of God'], 'NGC 2392': ['Clown Face'], 'NGC 253': ['Silver Dollar'], 'M76': ['Cork Nebula'],
    'NGC 869': ['Double Cluster'], 'NGC 884': ['Double Cluster'], 'NGC 457': ['ET Cluster'], 'NGC 7789': ['White Rose'],
    'M65': ['Leo Triplet'], 'M66': ['Leo Triplet'], 'NGC 3628': ['Leo Triplet'], 'IC 1318': ['Sadr Region', 'Butterfly Nebula']
  };
  const NICKSHOW = { 'NGC 6960': "Witch's Broom", 'NGC 6992': 'Network Nebula' };
  const short = n => String(n || '').split(',')[0];

  /* ---------- data ---------- */
  let PADSET = () => {};
  let CAT = [], BYKEY = {}, STARS = null, SPOTS = [], ABOUT = {};
  const P = { spot: null, date: '', photos: [], fmt: 'v', pace: store.get('pace', 1), coat: store.get('coat', COATS[0]), music: store.get('music', true), title: '', dateTouched: false };

  async function getJ(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }
  function idbSpots() {
    return new Promise(ok => {
      let r; try { r = indexedDB.open('smp3'); } catch (e) { ok([]); return; }
      r.onupgradeneeded = () => { try { r.result.createObjectStore('spots', { keyPath: 'id' }); } catch (e) {} };
      r.onsuccess = () => { const db = r.result; try { const q = db.transaction('spots').objectStore('spots').getAll(); q.onsuccess = () => { ok(q.result || []); db.close(); }; q.onerror = () => { ok([]); db.close(); }; } catch (e) { ok([]); db.close(); } };
      r.onerror = () => ok([]);
    });
  }
  /* Target write ups, if the planner ships them. Accepts a few shapes so either file layout works. */
  function absorbAbout(j) {
    const put = (id, o) => { if (!id || !o) return; const k = norm(id); ABOUT[k] = Object.assign(ABOUT[k] || {}, typeof o === 'string' ? { what: o } : o); };
    if (Array.isArray(j)) j.forEach(o => put(o.id, o));
    else if (j && typeof j === 'object') { const src = j.targets || j.about || j; if (Array.isArray(src)) src.forEach(o => put(o.id, o)); else Object.keys(src).forEach(k => put(k, src[k])); }
  }
  function aboutOf(tg) {
    const a = ABOUT[norm(tg.id)] || {}, pick = (...ks) => { for (const k of ks) { const v = a[k] != null ? a[k] : tg[k]; if (typeof v === 'string' && v.trim()) return v.trim(); } return ''; };
    return {
      what: pick('l', 'short', 'what', 'summary', 'desc', 'description', 'about'),
      found: pick('f', 'found', 'discovered', 'discovery', 'history'),
      fact: pick('fact', 'cool', 'interesting', 'note'),
      dist: pick('d', 'distance', 'dist'),
      size: pick('s'), mass: pick('m'), src: pick('ds'), age: pick('a'),
      facts: Array.isArray(a.x) ? a.x.filter(v => typeof v === 'string' && v.trim()) : []
    };
  }
  const LY_KM = 9.4607e12, MPH65_KM_YR = 104.607 * 8766, UNIVERSE_YR = 13.8e9;
  function lyOf(str) {
    const m = /([\d.,]+)\s*(thousand|million|billion)?\s*light/i.exec(str || ''); if (!m) return 0;
    return +m[1].replace(/,/g, '') * ({ thousand: 1e3, million: 1e6, billion: 1e9 }[String(m[2] || '').toLowerCase()] || 1);
  }
  function big(n) {
    const r = (v, w) => { const x = v >= 100 ? Math.round(v) : v >= 10 ? Math.round(v) : Math.round(v * 10) / 10; return `${x.toLocaleString('en-US')} ${w}`; };
    if (n >= 1e12) return r(n / 1e12, 'trillion'); if (n >= 1e9) return r(n / 1e9, 'billion'); if (n >= 1e6) return r(n / 1e6, 'million');
    return Math.round(n).toLocaleString('en-US');
  }
  function round2(n) { const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1)); return Math.round(n / p) * p; }
  function capF(t) { t = String(t || '').trim(); return t ? t[0].toUpperCase() + t.slice(1) : t; }
  function lightLeft(ly, yr) {
    if (ly < 100) return `about ${Math.round(ly)} years ago`;
    if (ly < 3500) { const y = yr - ly; if (y > 0) { const c = Math.floor(y / 100) * 100; return c >= 1000 ? `in the ${c}s` : c > 0 ? `in the ${c}s AD` : 'in the first century AD'; } return `around ${Math.max(100, Math.round(-y / 100) * 100)} BC`; }
    if (ly < 300000) {
      const a = `about ${round2(ly).toLocaleString('en-US')} years ago`;
      if (ly >= 11700 && ly <= 115000) return a + ', during the last Ice Age';
      if (ly >= 5500 && ly < 11700) return a + ', before anyone on Earth had invented writing';
      return a;
    }
    return `about ${big(round2(ly))} years ago${ly >= 350000 ? ', before our own species existed' : ''}`;
  }
  /* what we say on arrival: a sticker word, a big line and a small line. Numbers come from the app's own target notes
     (about.json, each with its source) and from your own picture's measured scale. Comparisons are plain arithmetic */
  /* one distance per target everywhere on screen: the one your picture's 3D model uses, or the notes' figure */
  function distOf(x) { const dp = x.ph.deep && x.ph.deep.ok ? x.ph.deep : null; return (dp && dp.D) || lyOf(aboutOf(x.tg).dist); }
  function frameLy(x) {
    /* how wide your picture is out at the target: its measured scale times its width times the distance */
    const dp = x.ph.deep && x.ph.deep.ok ? x.ph.deep : null, D = distOf(x);
    if (!D) return 0;
    const wRad = dp ? dp.s * dp.w : SEESTAR.w * D2R;
    return 2 * D * Math.tan(wRad / 2);
  }
  function factsOf(tg, ph) {
    const ab = aboutOf(tg), x = { tg, ph }, out = [], ly = distOf(x), nm = nameOf(tg);
    if (ly) out.push({ k: 'True size', h: () => { const w = frameLy(x); return w ? `Your picture is ${fmtLy(w)} light years wide` : `${fmtLy(ly)} light years away`; },
      s: () => ab.size ? `${nm} itself is ${ab.size.replace(/^about /, 'about ')}` : `Light needs ${fmtLy(frameLy(x))} years just to cross it` });
    if (ly) { const yr = new Date(ph.t).getUTCFullYear(); out.push({ k: 'Time machine', h: () => `This light left ${lightLeft(ly, yr)}`, s: () => 'and landed on your camera tonight' }); }
    const fx = ab.facts.length ? ab.facts : ab.fact ? [ab.fact] : [];
    if (fx[0]) out.push({ k: 'Fun fact', h: () => fx[0], s: () => '', long: true });
    else if (ly) { const yrs = ly * LY_KM / MPH65_KM_YR; out.push({ k: 'Road trip', h: () => 'Driving there at 65 mph', s: () => `would take about ${big(round2(yrs))} years` }); }
    if (!out.length && tg.mag != null) out.push({ k: 'How bright', h: () => `Magnitude ${tg.mag}`, s: () => tg.mag <= 5 ? 'bright enough to see by eye from a dark site' : tg.mag <= 7.5 ? 'a binocular target' : 'too faint for your eye, but not your camera' });
    return out.slice(0, 3);
  }
  function fmtLy(n) { return n >= 100 ? Math.round(n).toLocaleString('en-US') : n >= 10 ? String(Math.round(n)) : String(Math.round(n * 10) / 10); }

  /* ---------- reading pictures ---------- */
  function readExif(buf) {
    const v = new DataView(buf), out = {};
    if (v.byteLength < 4 || v.getUint16(0) !== 0xFFD8) return out;
    let p = 2;
    while (p + 4 < v.byteLength) {
      const mk = v.getUint16(p), len = v.getUint16(p + 2);
      if (mk === 0xFFE1 && v.getUint32(p + 4) === 0x45786966) { tiff(v, p + 10, out); break; }
      if ((mk & 0xFF00) !== 0xFF00 || mk === 0xFFDA) break;
      p += 2 + len;
    }
    return out;
  }
  function tiff(v, t, out) {
    const le = v.getUint16(t) === 0x4949, u16 = o => v.getUint16(t + o, le), u32 = o => v.getUint32(t + o, le);
    const str = (o, n) => { let s = ''; for (let i = 0; i < n; i++) { const c = v.getUint8(t + o + i); if (!c) break; s += String.fromCharCode(c); } return s; };
    function ifd(o, cb) { if (!o || t + o + 2 > v.byteLength) return; const n = u16(o); for (let i = 0; i < n; i++) { const e = o + 2 + i * 12; if (t + e + 12 > v.byteLength) return; const tag = u16(e), type = u16(e + 2), cnt = u32(e + 4), vo = cnt * ([0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8][type] || 1) > 4 ? u32(e + 8) : e + 8; cb(tag, type, cnt, vo); } }
    let ex = 0;
    ifd(u32(4), (tag, type, cnt, vo) => { if (tag === 0x8769) ex = u32(vo); if (tag === 0x0110) out.model = str(vo, cnt); if (tag === 0x0132) out.dt0 = str(vo, cnt); });
    ifd(ex, (tag, type, cnt, vo) => { if (tag === 0x9003) out.dt = str(vo, cnt); if (tag === 0x9011) out.off = str(vo, cnt); });
  }
  /* Seestar names look like Stacked_210_M 42_10.0s_IRCUT_20261215-214233.jpg or Light_M 81_10.0s_IRCUT_20260328-224521.jpg */
  function parseName(n) {
    const b = String(n || '').replace(/\.[a-z0-9]+$/i, '').replace(/_thn$/i, ''), o = {};
    const m = /(?:^|[^A-Za-z])(?:Stacked_(\d+)_|Light_|DSO_Stacked_(\d+)_)(.+?)_(\d+(?:\.\d+)?)s_([A-Za-z0-9]+)_(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)/.exec(b);
    if (m) {
      o.frames = +(m[1] || m[2]) || null; o.target = m[3]; o.exp = +m[4]; o.filter = m[5];
      o.stamp = [+m[6], +m[7], +m[8], +m[9], +m[10], +m[11]];
    }
    const t = /(?:^|[^A-Za-z0-9])(M|NGC|IC|Cr|Sh2)[ _-]?(\d{1,4})(?![0-9])/i.exec(o.target || b);
    if (t) o.guess = t[1] + ' ' + t[2];
    return o;
  }
  function findTarget(s) {
    if (!s) return null;
    const k = norm(s); if (BYKEY[k]) return BYKEY[k];
    const t = /^(M|NGC|IC|CR|SH2)(\d+)$/.exec(k); if (t && BYKEY[t[1] + t[2]]) return BYKEY[t[1] + t[2]];
    return null;
  }
  async function loadPhoto(file) {
    const buf = await file.arrayBuffer().catch(() => null);
    const url = URL.createObjectURL(file);
    const img = await new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = url; });
    if (!img) { URL.revokeObjectURL(url); return null; }
    const sc = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(2, Math.round(img.naturalWidth * sc)); c.height = Math.max(2, Math.round(img.naturalHeight * sc));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    /* cut the Seestar stamp off the bottom, then keep a sharper copy of the middle for the fly in */
    const cut = stampCut(c), keep = Math.max(2, Math.round(c.height * (1 - cut)));
    const o = document.createElement('canvas'); o.width = c.width; o.height = keep; o.getContext('2d').drawImage(c, 0, 0);
    let core = null;
    if (sc < 1) {
      const nw = img.naturalWidth, nh = img.naturalHeight * (1 - cut), sw = nw * 0.5, sh = nh * 0.5, k2 = Math.min(1, 1600 / Math.max(sw, sh));
      const cc = document.createElement('canvas'); cc.width = Math.round(sw * k2); cc.height = Math.round(sh * k2);
      cc.getContext('2d').drawImage(img, nw * 0.25, nh * 0.25, sw, sh, 0, 0, cc.width, cc.height); core = cc;
    }
    URL.revokeObjectURL(url);
    const ex = buf ? readExif(buf) : {}, nm = parseName(file.name);
    return { key: Math.random().toString(36).slice(2), fname: file.name, cv: o, core, cut, w: o.width, h: o.height, ex, nm, mod: file.lastModified || Date.now(), tid: null, t: null, how: '', note: '' };
  }
  /* The Seestar app prints its stamp along the bottom edge. Look for a band of sharp bright text near the bottom
     and cut just above it. If none shows up, still trim a thin strip so a faint stamp can't slip through. */
  function stampCut(c) {
    const sw = Math.min(480, c.width), sh = Math.max(8, Math.round(c.height * sw / c.width));
    const t = document.createElement('canvas'); t.width = sw; t.height = sh;
    const x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, sw, sh);
    let d; try { d = x.getImageData(0, 0, sw, sh).data; } catch (e) { return 0.06; }
    const L = new Float32Array(sw * sh); for (let i = 0; i < sw * sh; i++) L[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
    const score = y => { let n = 0; for (let k = 1; k < sw - 1; k++) { const i = y * sw + k, v = L[i]; if (v > 150 && (v - L[i - 1] > 50 || v - L[i + 1] > 50)) n++; } return n; };
    const mid = []; for (let y = Math.round(sh * 0.3); y < Math.round(sh * 0.75); y += 2) mid.push(score(y)); mid.sort((a, b) => a - b);
    const thr = Math.max(8, (mid[Math.floor(mid.length / 2)] || 0) * 3 + 6);
    let top = -1, hits = 0; for (let y = sh - 1; y >= Math.round(sh * 0.84); y--) if (score(y) > thr) { hits++; top = y; }
    const f = hits >= 3 ? (sh - top) / sh + 0.015 : 0.06;
    return clamp(f, 0.05, 0.18);
  }
  function photoTime(ph) {
    const tz = P.spot.tz, s = ph.nm.stamp;
    if (s) return { t: localToUtc(s[0], s[1], s[2], s[3], s[4], tz) + s[5] * 1000, how: 'name' };
    const m = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/.exec(ph.ex.dt || ph.ex.dt0 || '');
    if (m) {
      const [Y, Mo, D, h, mi, sec] = m.slice(1).map(Number), o = /^([+-])(\d\d):(\d\d)$/.exec(ph.ex.off || '');
      if (o) return { t: Date.UTC(Y, Mo - 1, D, h, mi, sec) - (o[1] === '-' ? -1 : 1) * (+o[2] * 60 + +o[3]) * 60000, how: 'photo' };
      return { t: localToUtc(Y, Mo, D, h, mi, tz) + sec * 1000, how: 'photo' };
    }
    return { t: ph.mod, how: 'file' };
  }
  function planBlocks() { const p = store.main('plan:' + P.spot.id + ':' + P.date, []); return Array.isArray(p) ? p.filter(x => x && BYKEY[norm(x.id)] && isFinite(x.a) && isFinite(x.b)) : []; }

  /* ---------- the 3D scene ---------- */
  let R = null; /* renderer bundle */
  function starColor(bv) {
    const T = [[-0.3, 0.62, 0.72, 1], [0, 0.80, 0.86, 1], [0.4, 1, 0.99, 0.96], [0.8, 1, 0.92, 0.80], [1.2, 1, 0.84, 0.64], [1.6, 1, 0.75, 0.50], [2.2, 1, 0.66, 0.42]];
    bv = clamp(bv, -0.3, 2.2); for (let i = 1; i < T.length; i++) if (bv <= T[i][0]) { const k = (bv - T[i - 1][0]) / (T[i][0] - T[i - 1][0]); return [lerp(T[i - 1][1], T[i][1], k), lerp(T[i - 1][2], T[i][2], k), lerp(T[i - 1][3], T[i][3], k)]; }
    return [1, 0.66, 0.42];
  }
  const NOISE = `
    float hash(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
      return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                 mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
    float fbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a*vnoise(p); p *= 2.03; a *= 0.5; } return s; }`;
  /* the Milky Way is the same every night, so it is painted once into a picture of the whole sky and the dome only
     looks it up, instead of working out the cloudy pattern for every pixel of every frame */
  function bakeMilkyWay(renderer, gp, gc, lite) {
    const w = lite ? 1024 : 2048, h = w / 2;
    const rt = new T3.WebGLRenderTarget(w, h, { minFilter: T3.LinearFilter, magFilter: T3.LinearFilter, generateMipmaps: false, depthBuffer: false, stencilBuffer: false });
    rt.texture.wrapS = T3.RepeatWrapping; rt.texture.wrapT = T3.ClampToEdgeWrapping;
    const mat = new T3.ShaderMaterial({
      uniforms: { uGN: { value: new T3.Vector3(gp[0], gp[1], gp[2]) }, uGC: { value: new T3.Vector3(gc[0], gc[1], gc[2]) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `uniform vec3 uGN; uniform vec3 uGC; varying vec2 vUv; ${NOISE}
        void main(){
          float lon = vUv.x*6.2831853 - 3.14159265, lat = (vUv.y - 0.5)*3.14159265;
          vec3 j = vec3(cos(lat)*cos(lon), cos(lat)*sin(lon), sin(lat)); float b = dot(j, uGN);
          float n = fbm(j*5.0 + 1.7), n2 = fbm(j*16.0 + 4.3);
          float core = exp(-pow(acos(clamp(dot(j, uGC), -1.0, 1.0)), 2.0)/0.45);
          float band = exp(-b*b/0.020) * (0.35 + 0.9*n) * (0.65 + 1.5*core);
          float lane = smoothstep(0.004, 0.05, abs(b + 0.035*(n2 - 0.5) - 0.01*core));
          gl_FragColor = vec4(vec3(band * mix(0.30, 1.0, lane) / 3.0), 1.0);
        }`, depthTest: false, depthWrite: false
    });
    const geo = new T3.PlaneGeometry(2, 2), sc = new T3.Scene(), q = new T3.Mesh(geo, mat); q.frustumCulled = false; sc.add(q);
    renderer.setRenderTarget(rt); renderer.render(sc, new T3.OrthographicCamera(-1, 1, 1, -1, 0, 1)); renderer.setRenderTarget(null);
    geo.dispose(); mat.dispose();
    return rt.texture;
  }
  function buildScene() {
    const gl = document.createElement('canvas');
    /* no preserved drawing buffer: every copy out of this canvas happens right after it is drawn, and keeping the
       buffer costs older iPads a full extra copy each frame. Older devices also skip the edge smoothing */
    const lite = (navigator.hardwareConcurrency || 4) <= 2 || PERF.lv >= 2;
    const renderer = new T3.WebGLRenderer({ canvas: gl, antialias: !lite, preserveDrawingBuffer: false, alpha: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(1);
    /* the preview shows this canvas itself under the 2D layer, so nothing is copied while you watch */
    gl.setAttribute('aria-hidden', 'true'); gl.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block';
    out.style.position = 'relative'; out.parentNode.insertBefore(gl, out);
    const scene = new T3.Scene(), cam = new T3.PerspectiveCamera(60, 9 / 16, 0.05, 2600);
    /* sky dome */
    const gp = S.vec(192.85948, 27.12825), gc = S.vec(266.405, -28.93617);
    const mw = bakeMilkyWay(renderer, gp, gc, lite);
    const dome = new T3.Mesh(new T3.SphereGeometry(RS + 50, 64, 32), new T3.ShaderMaterial({
      side: T3.BackSide, depthWrite: false,
      uniforms: { uSun: { value: new T3.Vector3(0, -1, 0) }, uMoon: { value: new T3.Vector3(0, -1, 0) }, uMoonI: { value: 0 }, uInv: { value: new T3.Matrix3() }, uMW: { value: mw } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uSun; uniform vec3 uMoon; uniform float uMoonI; uniform mat3 uInv; uniform sampler2D uMW; varying vec3 vDir;
        void main(){
          vec3 d = normalize(vDir); float h = d.y, hp = max(h, 0.0);
          vec3 c = mix(vec3(0.075,0.085,0.115), vec3(0.012,0.017,0.034), pow(hp, 0.45));
          float tw = smoothstep(-0.31, -0.02, uSun.y);
          vec2 sd = normalize(uSun.xz + vec2(1e-5)); float az = dot(normalize(d.xz + vec2(1e-5)), sd);
          float glow = pow(max(az, 0.0), 3.0) * exp(-hp*5.0);
          c += tw*tw*(vec3(0.42,0.20,0.09)*glow + vec3(0.06,0.10,0.22)*exp(-hp*2.2) + vec3(0.03,0.06,0.13)*(1.0-hp));
          c += vec3(0.022,0.019,0.014)*exp(-hp*10.0);
          float md = max(dot(d, uMoon), 0.0), mu = smoothstep(-0.02, 0.05, uMoon.y);
          c += uMoonI*mu*(vec3(0.07,0.08,0.10)*pow(md, 60.0) + vec3(0.012,0.016,0.026)*pow(md, 4.0) + vec3(0.006,0.009,0.016));
          vec3 j = uInv*d; vec2 q = vec2(atan(j.y, j.x)*0.15915494 + 0.5, asin(clamp(j.z, -1.0, 1.0))*0.31830989 + 0.5);
          float band = texture2D(uMW, q).r*3.0;
          float dark = (1.0 - tw) * (1.0 - 0.75*uMoonI*mu);
          c += dark * band * vec3(0.085,0.083,0.092) * smoothstep(0.0, 0.2, h);
          gl_FragColor = vec4(c, 1.0);
        }`
    }));
    dome.renderOrder = -10; scene.add(dome);
    /* stars and photos turn together with the sky */
    const sky = new T3.Group(); sky.matrixAutoUpdate = false; scene.add(sky);
    const n = STARS.s.length / 4, pos = new Float32Array(n * 3), mag = new Float32Array(n), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = S.vec(STARS.s[i * 4], STARS.s[i * 4 + 1]); pos[i * 3] = v[0] * RS; pos[i * 3 + 1] = v[1] * RS; pos[i * 3 + 2] = v[2] * RS;
      mag[i] = STARS.s[i * 4 + 2]; const c = starColor(STARS.s[i * 4 + 3]); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
    }
    const sg = new T3.BufferGeometry(); sg.setAttribute('position', new T3.BufferAttribute(pos, 3)); sg.setAttribute('mag', new T3.BufferAttribute(mag, 1)); sg.setAttribute('col', new T3.BufferAttribute(col, 3));
    const starMat = new T3.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T3.AdditiveBlending,
      uniforms: { uPx: { value: 1 }, uTime: { value: 0 }, uAlpha: { value: 1 }, uZoom: { value: 1 } },
      vertexShader: `attribute float mag; attribute vec3 col; uniform float uPx; uniform float uTime; uniform float uZoom; varying vec3 vCol; varying float vA;
        void main(){ vec4 wp = modelMatrix*vec4(position,1.0); vec3 d = normalize(wp.xyz); float h = d.y;
          float am = 1.0/max(h, 0.035); float ext = exp(-0.16*(min(am, 28.0) - 1.0));
          float b = pow(10.0, -0.4*(mag - 1.0));
          float tw = 1.0 + 0.10*sin(uTime*6.3 + position.x*0.37 + position.z*0.21)*(0.4 + 0.6*(1.0 - h));
          gl_PointSize = uPx*uZoom*clamp(2.2 + 3.6*sqrt(b), 2.0, 10.0);
          vA = clamp(0.55 + 1.4*b, 0.0, 1.0)*ext*smoothstep(-0.004, 0.02, h)*tw; vCol = col;
          gl_Position = projectionMatrix*viewMatrix*wp; }`,
      fragmentShader: `uniform float uAlpha; varying vec3 vCol; varying float vA;
        void main(){ vec2 p = gl_PointCoord*2.0 - 1.0; float r = dot(p,p); if (r > 1.0) discard;
          float a = exp(-r*5.0) + 0.18*exp(-r*1.5); gl_FragColor = vec4(vCol*a*vA*uAlpha, 1.0); }`
    });
    const stars = new T3.Points(sg, starMat); stars.frustumCulled = false; sky.add(stars);
    /* constellation lines */
    const lp = [];
    STARS.lines.forEach(l => { for (let i = 0; i + 3 < l.length; i += 2) { const a = S.vec(l[i], l[i + 1]), b = S.vec(l[i + 2], l[i + 3]); lp.push(a[0] * RS * 0.995, a[1] * RS * 0.995, a[2] * RS * 0.995, b[0] * RS * 0.995, b[1] * RS * 0.995, b[2] * RS * 0.995); } });
    const lg = new T3.BufferGeometry(); lg.setAttribute('position', new T3.BufferAttribute(new Float32Array(lp), 3));
    const lineMat = new T3.LineBasicMaterial({ color: 0x7d93bd, transparent: true, opacity: 0.12, depthWrite: false });
    const lines = new T3.LineSegments(lg, lineMat); lines.frustumCulled = false; sky.add(lines);
    /* moon, lit from the sun's direction */
    const moonMat = new T3.ShaderMaterial({
      uniforms: { uSun: { value: new T3.Vector3(1, 0, 0) }, uA: { value: 1 } }, transparent: true,
      vertexShader: 'varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(mat3(modelMatrix)*normal); vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform vec3 uSun; uniform float uA; varying vec3 vN; varying vec3 vP; ${NOISE}
        void main(){ float l = max(dot(normalize(vN), uSun), 0.0); float m = 0.78 + 0.22*fbm(normalize(vP)*3.0);
          vec3 c = vec3(0.98,0.95,0.88)*pow(l, 0.7)*m + vec3(0.02,0.025,0.035); gl_FragColor = vec4(c*uA, 1.0); }`
    });
    const moon = new T3.Mesh(new T3.SphereGeometry(RS * Math.tan(0.26 * D2R), 32, 16), moonMat); scene.add(moon);
    /* ground */
    const ground = new T3.Mesh(new T3.CircleGeometry(1400, 96), new T3.MeshLambertMaterial({ color: 0x121519 }));
    ground.rotation.x = -Math.PI / 2; scene.add(ground);
    const pad = new T3.Mesh(new T3.CircleGeometry(4, 48), new T3.MeshLambertMaterial({ color: 0x1a1e23, transparent: true, opacity: 0.55 }));
    pad.rotation.x = -Math.PI / 2; pad.position.y = 0.002; scene.add(pad);
    /* lights */
    const hemi = new T3.HemisphereLight(0x7184b0, 0x15171c, 1.25); scene.add(hemi);
    const moonLight = new T3.DirectionalLight(0xc8d6ff, 0); scene.add(moonLight);
    const lamp = new T3.PointLight(0xff3020, 1.4, 3.2, 2); scene.add(lamp);
    const me = buildMe(), scope = buildScope();
    scene.add(me.root); scene.add(scope.root); scope.root.position.set(0.95, 0, -0.25);
    /* your ship, waiting over your spot at the start and coming home at the end */
    const ship3 = window.NSHIP ? NSHIP.build(P.coat) : null; if (ship3) { ship3.root.visible = false; scene.add(ship3.root); }
    R = { renderer, gl, scene, cam, dome, sky, stars, starMat, lines, lineMat, moon, moonMat, ground, hemi, moonLight, lamp, me, scope, ship3, skyline: null, planes: [], spotId: null };
  }
  function lam(c) { return new T3.MeshLambertMaterial({ color: c }); }
  function buildMe() {
    const root = new T3.Group(), body = new T3.Group(); root.add(body);
    const pants = lam(0x24272c), boot = lam(0x15171a), coat = lam(new T3.Color(P.coat)), skin = lam(0x8a6a55), cap = lam(0x2a2c30);
    const cyl = (rt, rb, h, m, seg) => new T3.Mesh(new T3.CylinderGeometry(rt, rb, h, seg || 14), m);
    [-1, 1].forEach(s => {
      const leg = cyl(0.078, 0.066, 0.80, pants); leg.position.set(0.1 * s, 0.48, 0); body.add(leg);
      const b = new T3.Mesh(new T3.BoxGeometry(0.115, 0.09, 0.25), boot); b.position.set(0.1 * s, 0.045, -0.03); body.add(b);
    });
    const hip = cyl(0.175, 0.17, 0.14, pants); hip.position.y = 0.9; hip.scale.z = 0.75; body.add(hip);
    const torso = cyl(0.215, 0.185, 0.6, coat, 18); torso.position.y = 1.17; torso.scale.z = 0.72; body.add(torso);
    const collar = cyl(0.085, 0.12, 0.08, coat); collar.position.y = 1.49; body.add(collar);
    const head = new T3.Group(); head.position.set(0, 1.6, 0); body.add(head);
    const skull = new T3.Mesh(new T3.SphereGeometry(0.108, 20, 14), skin); skull.scale.set(0.95, 1.08, 1); head.add(skull);
    const beanie = new T3.Mesh(new T3.SphereGeometry(0.117, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), cap); beanie.position.y = 0.012; head.add(beanie);
    const brim = new T3.Mesh(new T3.TorusGeometry(0.108, 0.018, 8, 24), cap); brim.rotation.x = Math.PI / 2; brim.position.y = 0.012; head.add(brim);
    const lampBox = new T3.Mesh(new T3.BoxGeometry(0.05, 0.03, 0.03), new T3.MeshBasicMaterial({ color: 0xff3a24 })); lampBox.position.set(0, 0.045, -0.112); head.add(lampBox);
    const arms = [-1, 1].map(s => {
      const piv = new T3.Group(); piv.position.set(0.235 * s, 1.41, 0); body.add(piv);
      const up = cyl(0.062, 0.055, 0.34, coat); up.position.y = -0.17; piv.add(up);
      const lo = cyl(0.055, 0.048, 0.3, coat); lo.position.y = -0.47; piv.add(lo);
      const hand = new T3.Mesh(new T3.SphereGeometry(0.05, 12, 8), lam(0x1c1d20)); hand.position.y = -0.64; piv.add(hand);
      return piv;
    });
    return { root, body, head, arms, torso, coat, lampBox };
  }
  function buildScope() {
    const root = new T3.Group(), metal = lam(0x2c2f34), shell = lam(0xb9bec6), dark = lam(0x18191c);
    const apex = 0.8;
    for (let i = 0; i < 3; i++) {
      const a = i * 2.0944, foot = new T3.Vector3(Math.cos(a) * 0.34, 0, Math.sin(a) * 0.34), top = new T3.Vector3(Math.cos(a) * 0.03, apex, Math.sin(a) * 0.03);
      const len = foot.distanceTo(top), leg = new T3.Mesh(new T3.CylinderGeometry(0.014, 0.011, len, 8), metal);
      leg.position.copy(foot).add(top).multiplyScalar(0.5); leg.quaternion.setFromUnitVectors(new T3.Vector3(0, 1, 0), top.clone().sub(foot).normalize()); root.add(leg);
    }
    const base = new T3.Mesh(new T3.CylinderGeometry(0.055, 0.06, 0.05, 20), metal); base.position.y = apex + 0.02; root.add(base);
    const az = new T3.Group(); az.position.y = apex + 0.05; root.add(az);
    const turret = new T3.Mesh(new T3.CylinderGeometry(0.075, 0.075, 0.05, 24), shell); turret.position.y = 0.025; az.add(turret);
    const arm = new T3.Mesh(new T3.BoxGeometry(0.05, 0.24, 0.11), shell); arm.position.set(0.09, 0.15, 0); az.add(arm);
    const alt = new T3.Group(); alt.position.set(0, 0.2, 0); az.add(alt);
    const tube = new T3.Mesh(new T3.BoxGeometry(0.11, 0.12, 0.3), shell); alt.add(tube);
    const hood = new T3.Mesh(new T3.CylinderGeometry(0.048, 0.048, 0.03, 24), dark); hood.rotation.x = Math.PI / 2; hood.position.z = -0.158; alt.add(hood);
    const glass = new T3.Mesh(new T3.CircleGeometry(0.04, 24), new T3.MeshBasicMaterial({ color: 0x0c2036 })); glass.position.z = -0.1735; glass.rotation.y = Math.PI; alt.add(glass);
    const led = new T3.Mesh(new T3.SphereGeometry(0.006, 8, 6), new T3.MeshBasicMaterial({ color: 0x4f9dff })); led.position.set(0.116, 0.2, -0.04); az.add(led);
    return { root, az, alt };
  }
  function buildSkyline(spot) {
    if (R.skyline) { R.scene.remove(R.skyline); R.skyline.geometry.dispose(); }
    const N = 720, RR = 85, mask = spot.mask || [], p = [], c = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const az = i * 0.5 * D2R, a = Math.max(+mask[i % N] || 0, 0.35), x = Math.sin(az) * RR, z = -Math.cos(az) * RR, top = 1.0 + RR * Math.tan(a * D2R);
      p.push(x, -2, z, x, top, z); c.push(0.012, 0.014, 0.017, 0.035, 0.040, 0.048);
      if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new T3.BufferGeometry(); g.setAttribute('position', new T3.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T3.Float32BufferAttribute(c, 3)); g.setIndex(idx);
    R.skyline = new T3.Mesh(g, new T3.MeshBasicMaterial({ vertexColors: true, side: T3.DoubleSide })); R.scene.add(R.skyline);
  }
  function buildPlanes() {
    R.planes.forEach(pl => { if (!pl) return; R.sky.remove(pl.mesh); pl.mesh.geometry.dispose(); pl.mesh.material.uniforms.uMap.value.dispose(); pl.mesh.material.dispose(); });
    R.planes = [];
    P.photos.forEach(ph => {
      const tg = BYKEY[ph.tid]; if (!tg) { R.planes.push(null); return; }
      const v = new T3.Vector3(...S.vec(tg.ra, tg.dec)), pole = new T3.Vector3(0, 0, 1);
      const up = pole.clone().sub(v.clone().multiplyScalar(pole.dot(v))); if (up.lengthSq() < 1e-8) up.set(1, 0, 0); up.normalize();
      const right = v.clone().cross(up).normalize(), back = v.clone().negate();
      const land = ph.w >= ph.h, wDeg = land ? SEESTAR.w : SEESTAR.w * ph.w / ph.h, hDeg = land ? SEESTAR.w * ph.h / ph.w : SEESTAR.w;
      const dist = RS * 0.97, W = 2 * dist * Math.tan(wDeg / 2 * D2R), H = 2 * dist * Math.tan(hDeg / 2 * D2R);
      const tex = new T3.CanvasTexture(ph.cv); tex.minFilter = T3.LinearFilter; tex.generateMipmaps = false;
      if ('colorSpace' in tex) tex.colorSpace = 'srgb';
      const mat = new T3.ShaderMaterial({
        transparent: true, depthWrite: false, blending: T3.AdditiveBlending,
        uniforms: { uMap: { value: tex }, uA: { value: 0 }, uAsp: { value: W / H } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `uniform sampler2D uMap; uniform float uA; uniform float uAsp; varying vec2 vUv;
          void main(){ vec2 e = min(vUv, 1.0 - vUv); float f = smoothstep(0.0, 0.035, e.x*uAsp)*smoothstep(0.0, 0.035, e.y);
            vec3 c = texture2D(uMap, vUv).rgb; gl_FragColor = vec4(c*uA*f, 1.0); }`
      });
      const mesh = new T3.Mesh(new T3.PlaneGeometry(W, H), mat);
      mesh.matrixAutoUpdate = false; mesh.matrix.makeBasis(right, up, back).setPosition(v.clone().multiplyScalar(dist)); mesh.renderOrder = 5;
      R.sky.add(mesh); R.planes.push({ mesh, wDeg, hDeg });
    });
  }

  /* ---------- the film's timeline ----------
     Everything lands on the beat of the music. One beat is 60/116 of a second, or longer on the Slower pace. Each
     target is one trip from Earth: the launch and course (10 beats, about 5 seconds), the cruise past real stars (10),
     arrival (6), up to three facts (10 each, so every line has time to be read) and a jump into the light toward the
     next one (2). With many targets each gets fewer facts, so the film stays watchable */
  let TL = null;
  const J0 = 2.4, BPM = 116, BEAT = { intro: 16, A: 10, C: 10, S: 6, F: 10, X: 2, outro: 24 }, CD = BEAT.intro - 6; /* CD: the beat the 3 2 1 countdown starts */
  function sepDeg(a, b) { const v1 = S.vec(a.ra, a.dec), v2 = S.vec(b.ra, b.dec); return Math.acos(clamp(v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2], -1, 1)) * R2D; }
  function buildTimeline() {
    const items = P.photos.map((ph, i) => ({ ph, i, tg: BYKEY[ph.tid] })).filter(x => x.tg && typeof x.ph.t === 'number' && isFinite(x.ph.t));
    const k = P.pace, b = 60 / BPM * k, segs = [];
    let beat = BEAT.intro;
    items.forEach((x, i) => {
      const facts = factsOf(x.tg, x.ph).slice(0, items.length <= 3 ? 3 : items.length <= 5 ? 2 : 1), nf = facts.length;
      const lenB = BEAT.A + BEAT.C + BEAT.S + BEAT.F * nf + BEAT.X, jEnd = J0 + 4, aEnd = jEnd + 3.8;
      const sg = { a: beat * b, b: (beat + lenB) * b, x, n: i + 1, facts, B0: beat, lenB, j0: J0, jEnd, aEnd, len: aEnd + 0.9 };
      sg.tArr = (beat + BEAT.A + BEAT.C) * b;
      const D = distOf(x);
      sg.D = D;
      if (i > 0) { const pv = items[i - 1], th = sepDeg(pv.tg, x.tg), Dp = distOf(pv); sg.turn = th; sg.prev = pv; if (D && Dp) sg.dPrev = Math.sqrt(Math.max(0, D * D + Dp * Dp - 2 * D * Dp * Math.cos(th * D2R))); }
      segs.push(sg); beat += lenB;
    });
    const t0 = items.length ? items[0].ph.t : nightStart(P.date, P.spot.tz) + 10 * 3600000;
    const tl = items.length ? items[items.length - 1].ph.t : t0;
    const introB = BEAT.intro, outB = items.length ? BEAT.outro : 12;
    TL = { items, segs, b, intro: introB * b, outro: outB * b, dur: (beat + outB) * b, k, start: t0 - 70 * 60000, end: tl + 40 * 60000 };
    TL.frames = {};
    return TL;
  }
  /* where in a target's flight we are, from the beats since that target's trip began */
  function uOf(sg, bt) {
    const A = BEAT.A, C = BEAT.C, F = BEAT.S + BEAT.F * sg.facts.length;
    if (bt < A) return J0 * Math.max(0, bt) / A;
    if (bt < A + C) { const q = (bt - A) / C; return J0 + (sg.jEnd - J0) * (1 - Math.pow(1 - q, 2.2)); }
    if (bt < A + C + F) return sg.jEnd + (sg.aEnd - sg.jEnd) * (bt - A - C) / F;
    const q = clamp((bt - A - C - F) / BEAT.X, 0, 1); return sg.aEnd + 0.9 * q * q;
  }
  function frameAt(ms) { return S.frame(ms, P.spot.lat, P.spot.lon); }
  function dirOf(f, tg) { const v = S.toWorld(f, tg.ra, tg.dec); return new T3.Vector3(v[0], v[1], v[2]); }
  const UP = new T3.Vector3(0, 1, 0), HEAD = new T3.Vector3(0, 1.62, 0);
  function horizDir(d) { const h = new T3.Vector3(d.x, 0, d.z); return h.lengthSq() < 1e-4 ? new T3.Vector3(0, 0, -1) : h.normalize(); }
  const _m = new T3.Matrix4();
  function lookQ(pos, dir, up) { _m.lookAt(pos, pos.clone().add(dir), up); return new T3.Quaternion().setFromRotationMatrix(_m); }
  function vfov(hdeg, asp) { return 2 * Math.atan(Math.tan(hdeg / 2 * D2R) / asp) * R2D; }
  function shotWide(d, asp) {
    /* low angle behind the figure, looking up past him toward the target */
    const dh = horizDir(d), right = dh.clone().cross(UP).normalize(), alt = Math.asin(clamp(d.y, -1, 1)) * R2D;
    const port = asp < 1, vf = port ? 76 : 66, back = port ? 2.3 : 2.0;
    const pos = dh.clone().multiplyScalar(-back).add(right.clone().multiplyScalar(port ? -0.25 : -0.8)).add(new T3.Vector3(0, 0.45, 0));
    let aim = Math.max(16, alt - (vf / 2 - 13)); aim = Math.min(aim, port ? 52 : 55);
    const az = Math.atan2(dh.x, -dh.z), look = new T3.Vector3(Math.cos(aim * D2R) * Math.sin(az), Math.sin(aim * D2R), -Math.cos(aim * D2R) * Math.cos(az));
    return { pos, q: lookQ(pos, look, UP), fov: vf };
  }
  function shoulderPos(d) { const dh = horizDir(d), right = dh.clone().cross(UP).normalize(); return HEAD.clone().add(dh.clone().multiplyScalar(-0.95)).add(right.multiplyScalar(-0.4)).add(new T3.Vector3(0, 0.14, 0)); }
  function shotClose(f, d, pl, asp) {
    const pos = shoulderPos(d), pole = new T3.Vector3(...S.app(f.date, [0, 0, 1]));
    const upN = pole.clone().sub(d.clone().multiplyScalar(pole.dot(d))); if (upN.lengthSq() < 1e-8) upN.copy(UP); upN.normalize();
    const vf = Math.max(pl.hDeg, pl.wDeg / asp) / (asp < 1 ? 0.84 : 0.62), lift = (asp < 1 ? 0.13 : 0.06) * vf * D2R;
    const look = d.clone().sub(upN.clone().multiplyScalar(Math.tan(lift))).normalize();
    return { pos, q: lookQ(pos, look, upN), fov: vf };
  }
  function blend(s0, s1, k, kq) { return { pos: s0.pos.clone().lerp(s1.pos, k), q: s0.q.clone().slerp(s1.q, kq == null ? k : kq), fov: Math.exp(lerp(Math.log(s0.fov), Math.log(s1.fov), k)) }; }
  function wrapD(a) { return ((a % 360) + 540) % 360 - 180; }
  function altAzOf(d) { const a = S.altaz([d.x, d.y, d.z]); return a; }

  /* state of the film at time t in seconds */
  const fr1 = x => x - Math.floor(x);
  function stateAt(t, asp) {
    const st = { t, black: 0, flash: 0, photoA: [], marks: [], title: 0, outro: 0, clock: 1, lines: 0.12, zoom: 1, arm: 0, punch: 0, shake: 0, hit: 0, ship3: null, shipR: null };
    const segs = TL.segs, k = TL.k, b = TL.b, B = t / b;
    st.B = B;
    let ms, shot, aim;
    if (!segs.length) {
      ms = TL.start + (t / TL.dur) * (TL.end - TL.start);
      const f = frameAt(ms), d = new T3.Vector3(0, 0.5, -0.86).normalize();
      shot = shotWide(d, asp); aim = altAzOf(d); st.title = win(t, 0.6 * k, TL.dur - 0.5, 1, 1); st.f = f;
    } else if (t < TL.intro) {
      /* the opening: your spot under tonight's sky, your ship waiting just above you, then launch toward the first
         target along its real direction in your sky */
      const first = segs[0].x, u = t / TL.intro, IB = BEAT.intro;
      ms = lerp(TL.start, first.ph.t, ease(u * 1.05));
      const f = frameAt(ms), d = dirOf(f, first.tg), dEnd = dirOf(frameAt(first.ph.t), first.tg), end = shotWide(dEnd, asp);
      const startPos = end.pos.clone().multiplyScalar(2.3).add(new T3.Vector3(0, 9, 0));
      const s0 = { pos: startPos, q: lookQ(startPos, new T3.Vector3(0, 0.6, 0).sub(startPos).normalize().add(new T3.Vector3(0, 0.55, 0)).normalize(), UP), fov: end.fov * 1.12 };
      shot = blend(s0, end, ease(clamp(B / (IB - 4), 0, 1))); aim = { alt: lerp(20, altAzOf(d).alt, ease(u)), az: altAzOf(d).az };
      st.black = 1 - clamp(B / 1, 0, 1); st.title = 1; st.clock = clamp((B - 2) / 1.5, 0, 1) * (1 - clamp((B - (IB - 3)) / 1, 0, 1)); st.f = f;
      st.lines = 0.12 * clamp(u * 2, 0, 1);
      segs.forEach((sg, i) => st.marks.push({ d: dirOf(f, sg.x.tg), a: win(B, 4 + i * 0.5, IB - 0.5, 0.6, 0.5), tg: sg.x.tg, big: false, small: true }));
      /* the ship: hovering in front of you and a little up, nose already on the first target. On beat 8 the engines
         light, on beat 9 it goes, and it rides the real line to the target until it is a spark in that spot */
      const dh = horizDir(dEnd), hov = dh.clone().multiplyScalar(7).add(dh.clone().cross(UP).normalize().multiplyScalar(0.9)).add(new T3.Vector3(0, 6.3 + 0.25 * Math.sin(t * 1.7), 0));
      const go = clamp(B - (CD + 3), 0, 3), dist = 6 * go * go * go + 10 * go * go;
      st.ship3 = { pos: hov.add(dEnd.clone().multiplyScalar(dist)), dir: dEnd.clone(), thrust: B < CD + 2 ? 0.15 : B < CD + 3 ? 0.15 + 0.6 * (B - CD - 2) : 1, a: clamp((B - 3) / 1.2, 0, 1), sc: 1.15 };
      if (B >= CD + 3) st.shake = 0.5 * Math.exp(-3 * (B - CD - 3));
      /* push after it, into the light, landing on the drop */
      const push = ease(clamp((B - (IB - 2.5)) / 2.5, 0, 1));
      if (push > 0) { const pp = shot.pos.clone().lerp(HEAD.clone().add(new T3.Vector3(0, 0.55, 0)).add(d.clone().multiplyScalar(0.7)), 0.9 * push); shot = { pos: pp, q: shot.q.clone().slerp(lookQ(pp, d, UP), push), fov: shot.fov * (1 - 0.55 * push) }; st.arm = push; }
      st.flash = Math.pow(clamp((B - (IB - 1)) / 1, 0, 1), 2);
      st.phase = 'intro';
    } else if (t < TL.dur - TL.outro) {
      let si = 0; while (si < segs.length - 1 && t >= segs[si].b) si++;
      const sg = segs[si], x = sg.x, bt = B - sg.B0, u = uOf(sg, bt), u0 = uOf(sg, bt - (1 / 60) / b);
      ms = x.ph.t; const f = frameAt(ms), d = dirOf(f, x.tg);
      st.f = f; st.seg = si; st.clock = 0; st.bt = bt; st.phase = 'ride';
      shot = shotWide(d, asp); aim = altAzOf(d);
      st.ride = { x, sg, u, dtu: Math.max(1e-4, u - u0), a: 1 };
      const A = BEAT.A, C = BEAT.C, arr = A + C, end = sg.lenB;
      /* out of the light on the downbeat, into it on the last beat */
      st.flash = Math.max(Math.pow(1 - clamp(bt / 0.75, 0, 1), 2), Math.pow(clamp((bt - (end - 1.2)) / 1.2, 0, 1), 2));
      /* a small kick of the picture on every beat once the music is in, bigger on arrival */
      const full = bt > 0.5 && bt < end - 0.5;
      st.punch = full ? 0.016 * Math.exp(-7 * fr1(bt)) : 0;
      if (bt >= arr) { st.punch += 0.07 * Math.exp(-4 * (bt - arr)); st.shake = Math.exp(-5 * (bt - arr)); st.hit = Math.exp(-6 * (bt - arr)); }
      if (bt < 1) st.hit = Math.max(st.hit, 0.6 * Math.exp(-6 * bt));
      /* the ship: rises in, banks onto its new course, cruises, then shoots ahead into the target as you arrive */
      if (bt < arr + 2) {
        const enter = si === 0 ? 1 : easeOut(clamp(bt / 1.6, 0, 1)), turnS = sg.turn ? (Math.sin(((x.tg.ra - sg.prev.tg.ra) * D2R)) > 0 ? 1 : -1) : 0;
        const brake = clamp((bt - (arr - 2.5)) / 2.5, 0, 1), dash = clamp((bt - arr) / 2, 0, 1);
        st.shipR = {
          y: -7 * (1 - enter) + 0.18 * Math.sin(t * 2.1), x: 0.35 * Math.sin(t * 0.9), z: -70 * dash * dash,
          bank: turnS * 0.75 * (1 - easeOut(clamp(bt / 3, 0, 1))) + 0.06 * Math.sin(t * 1.3), pitch: -0.05 + 0.04 * Math.sin(t * 1.1) - 0.12 * dash,
          thrust: bt < arr - 2.5 ? 0.85 + 0.15 * Math.exp(-6 * fr1(bt)) : bt < arr ? 0.85 - 0.6 * brake : 1,
          a: 1 - clamp((dash - 0.75) / 0.25, 0, 1)
        };
      }
    } else {
      /* home again: the ship comes back down out of the sky and the night adds up */
      const u = (t - (TL.dur - TL.outro)) / b, last = segs[segs.length - 1].x, OB = BEAT.outro;
      ms = lerp(last.ph.t, TL.end, ease(u / OB));
      const f = frameAt(ms); st.f = f;
      const ds = segs.map(s => dirOf(f, s.x.tg)), avg = ds.reduce((a, c) => a.add(c), new T3.Vector3()).normalize();
      const base = shotWide(avg.lengthSq() ? avg : new T3.Vector3(0, 0.6, -0.8), asp), hi = base.pos.clone().multiplyScalar(1.9).add(new T3.Vector3(0, 1.2, 0));
      const aimAlt = clamp(altAzOf(avg).alt * 0.55, 18, 50), az = altAzOf(avg).az * D2R, lk = new T3.Vector3(Math.cos(aimAlt * D2R) * Math.sin(az), Math.sin(aimAlt * D2R), -Math.cos(aimAlt * D2R) * Math.cos(az));
      const s1 = { pos: hi, q: lookQ(hi, lk, UP), fov: base.fov * 1.15 };
      shot = blend(base, s1, ease(u / 6));
      aim = altAzOf(ds[ds.length - 1]);
      ds.forEach((d, i) => st.marks.push({ d, a: win(u, 1 + i * 0.25, OB - 1, 0.5, 0.6), tg: segs[i].x.tg, big: false, small: true }));
      const dl = ds[ds.length - 1], dh = horizDir(dl), hov = dh.clone().multiplyScalar(7).add(dh.clone().cross(UP).normalize().multiplyScalar(0.9)).add(new T3.Vector3(0, 6.3 + 0.25 * Math.sin(t * 1.7), 0));
      const back = Math.max(0, 3 - u), dist = 6 * back * back * back + 10 * back * back;
      st.ship3 = { pos: hov.add(dl.clone().multiplyScalar(dist)), dir: dl.clone(), thrust: u < 3 ? 0.9 : 0.15, a: clamp(1 - (u - 3.2) / 0.8, 0, 1), back: true, sc: 1.15 };
      st.outro = 1; st.ob = u; st.phase = 'outro';
      st.black = 1 - clamp((OB - u) / 1.2, 0, 1);
      st.flash = Math.pow(1 - clamp(u / 0.75, 0, 1), 2);
      st.punch = u > 0.5 && u < OB - 2 ? 0.012 * Math.exp(-7 * fr1(u)) : 0;
      st.hit = 0.6 * Math.exp(-6 * u);
    }
    st.ms = ms; st.shot = shot; st.aim = aim;
    return st;
  }
  /* ---------- drawing one frame ---------- */
  function applyPose(st) {
    const me = R.me, aim = st.aim, a = clamp(aim.alt, -5, 80);
    const faceAz = aim.az;
    me.body.rotation.y = -faceAz * D2R;
    me.head.rotation.x = clamp(a, -5, 58) * D2R * 0.85;
    me.torso.scale.y = 1 + 0.012 * Math.sin(st.t * 1.6);
    me.body.rotation.z = 0.008 * Math.sin(st.t * 0.9);
    const rest = new T3.Quaternion().setFromEuler(new T3.Euler(0.05, 0, 0.1)), restL = new T3.Quaternion().setFromEuler(new T3.Euler(0.05, 0, -0.1));
    const dl = new T3.Vector3(0, Math.sin(a * D2R), -Math.cos(a * D2R)).normalize();
    const point = new T3.Quaternion().setFromUnitVectors(new T3.Vector3(0, -1, 0), dl);
    me.arms[1].quaternion.copy(rest).slerp(point, ease(st.arm));
    me.arms[0].quaternion.copy(restL);
    R.scope.root.position.set(0.55, 0, -0.5).applyAxisAngle(UP, -faceAz * D2R);
    R.scope.az.rotation.y = -aim.az * D2R;
    R.scope.alt.rotation.x = clamp(aim.alt, 0, 88) * D2R;
    const hw = new T3.Vector3(); me.lampBox.getWorldPosition(hw); R.lamp.position.copy(hw);
  }
  /* live: the canvas on screen. The 3D view then shows through underneath and only the words and the flight are
     drawn on top. Anything that is saved (the film, a poster) still gets one finished picture */
  function renderFrame(t, out, live) {
    const W = out.width, H = out.height, asp = W / H, ctx = out.getContext('2d');
    if (R.size !== W + 'x' + H) { R.renderer.setSize(W, H, false); R.size = W + 'x' + H; }
    const st = stateAt(t, asp), f = st.f;
    /* sky turns */
    const m = f.j2000; R.sky.matrix.set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1); R.sky.matrixWorldNeedsUpdate = true;
    const du = R.dome.material.uniforms; du.uInv.value.set(m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]);
    const sun = S.sun(f), mo = S.moon(f);
    du.uSun.value.set(sun.v[0], sun.v[1], sun.v[2]); du.uMoon.value.set(mo.v[0], mo.v[1], mo.v[2]); du.uMoonI.value = mo.illum;
    R.moon.position.set(mo.v[0], mo.v[1], mo.v[2]).multiplyScalar(RS * 0.98); R.moon.visible = mo.v[1] > -0.03;
    R.moonMat.uniforms.uSun.value.set(sun.v[0], sun.v[1], sun.v[2]);
    const mUp = clamp(mo.v[1] * 6, 0, 1);
    R.moonLight.position.set(mo.v[0], mo.v[1], mo.v[2]); R.moonLight.intensity = 0.55 * mo.illum * mUp;
    R.hemi.intensity = 1.25 + 0.4 * mo.illum * mUp;
    R.lineMat.opacity = st.lines;
    R.planes.forEach((pl, i) => { if (pl) pl.mesh.material.uniforms.uA.value = st.photoA[i] || 0; });
    applyPose(st);
    /* camera */
    const cam = R.cam; cam.aspect = asp; cam.fov = st.shot.fov; cam.position.copy(st.shot.pos); cam.quaternion.copy(st.shot.q);
    if (st.shake > 0.01 && !st.ride) { const a = st.shake * 0.012; cam.quaternion.multiply(new T3.Quaternion().setFromEuler(new T3.Euler(a * Math.sin(t * 53), a * Math.sin(t * 47 + 1), 0))); }
    cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    /* your ship in the sky scene */
    if (R.ship3) {
      const s3 = st.ship3, on = !!(s3 && s3.a > 0.01); R.ship3.root.visible = on;
      if (on) {
        R.ship3.root.position.copy(s3.pos); R.ship3.root.quaternion.copy(lookQ(s3.pos, s3.back && s3.thrust > 0.5 ? s3.dir.clone().negate() : s3.dir, UP));
        R.ship3.body.rotation.z = 0.05 * Math.sin(t * 1.3); NSHIP.thrust(R.ship3, s3.thrust, t);
        R.ship3.root.scale.setScalar((s3.sc || 0.75) * s3.a);
      }
    }
    const px = Math.max(1, Math.min(W, H) / 560); R.starMat.uniforms.uPx.value = px; R.starMat.uniforms.uTime.value = t;
    R.starMat.uniforms.uZoom.value = 1 + 0.5 * clamp((20 - st.shot.fov) / 15, 0, 1);
    if (st.ride && st.ride.a >= 1) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); }
    else if (live) { R.renderer.render(R.scene, cam); ctx.clearRect(0, 0, W, H); }
    else { R.renderer.render(R.scene, cam); ctx.drawImage(R.gl, 0, 0, W, H); }
    if (st.ride) drawRide(ctx, W, H, st);
    overlay(ctx, W, H, st);
  }

  /* ---------- the trip to a target ---------- */
  const hash = n => { const v = Math.sin(n * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  function drawRide(ctx, W, H, st) {
    const r = st.ride, ph = r.x.ph, sg = r.sg, u = r.u, U = Math.min(W, H) / 1080;
    const pw = ph.w, phh = ph.h, sC = Math.min(W / pw, H / phh), sV = Math.max(W / pw, H / phh);
    const j0 = sg.j0, j1 = sg.jEnd, q = ease((u - j0) / (j1 - j0)), ap = window.NDEEP ? NDEEP.approach(u, j0) : 0;
    const dp = ph.deep && ph.deep.ok && window.NDEEP ? ph.deep : null;
    const sk = st.shake > 0.01 ? st.shake * 14 * U : 0, kx = sk * Math.sin(st.t * 53), ky = sk * Math.cos(st.t * 41);
    ctx.save(); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    /* the beat: the whole view kicks forward a touch and settles */
    const pz = 1 + st.punch; ctx.translate(W / 2 + kx, H / 2 + ky); ctx.scale(pz, pz); ctx.translate(-W / 2, -H / 2);
    if (dp) {
      /* the real flight: stars at their measured distances, the target on a layer at its own distance */
      const fr = NDEEP.frame(dp, W, H, u, r.dtu, j0, j1, sg.aEnd, U, FONT); r.pose = fr.pose; r.D = dp.D;
      ctx.drawImage(fr.cv, 0, 0, W, H);
      ctx.fillStyle = vig(ctx, W, H, 'rd', 0.3, 0.55, 0.4, 0.5); ctx.fillRect(0, 0, W, H);
    } else {
      let sc = Math.exp(lerp(Math.log(sC), Math.log(sV * 2.1), q));
      if (u < j0 && window.NDEEP) sc *= Math.exp(Math.log(NDEEP.ZS) * ap);
      if (u > j1) sc *= (1 + 0.10 * easeOut((u - j1) / (sg.aEnd - j1))) * (1 + 0.7 * ease((u - sg.aEnd) / 0.9));
      const cx = pw / 2, cy = phh / 2, vw = W / sc, vh = H / sc, sx = cx - vw / 2, sy = cy - vh / 2;
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      const ax = Math.max(0, sx), ay = Math.max(0, sy), bx = Math.min(pw, sx + vw), by = Math.min(phh, sy + vh);
      if (bx > ax && by > ay) ctx.drawImage(ph.cv, ax, ay, bx - ax, by - ay, (ax - sx) * sc, (ay - sy) * sc, (bx - ax) * sc, (by - ay) * sc);
      if (window.NDEEP) {
        NDEEP.orb(ctx, W, H, W / 2, H / 2, pw * sc, phh * sc, ap);
        const spc = NDEEP.space(W, H, u, r.dtu, j0, U);
        if (spc) { ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(spc, 0, 0, W, H); ctx.globalCompositeOperation = 'source-over'; }
      }
      ctx.fillStyle = vig(ctx, W, H, 'rp', 0.25, 0.55, 0.55, 0.5); ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
    /* your ship, seen from just behind */
    const sr = st.shipR;
    if (sr && sr.a > 0.01 && window.NSHIP) {
      const port = W < H, sh = Math.round(H * (port ? 0.5 : 0.62)), lite = (navigator.hardwareConcurrency || 4) <= 2 || (window.NV_PERF && NV_PERF.lv >= 2);
      const sw = lite && W > 700 ? Math.round(W / 2) : W, shh = lite && W > 700 ? Math.round(sh / 2) : sh;
      const cv = NSHIP.render({ w: sw, h: shh, x: sr.x, y: sr.y, z: sr.z, bank: sr.bank, pitch: sr.pitch, thrust: sr.thrust, t: st.t, accent: P.coat, lite });
      if (cv) { ctx.save(); ctx.globalAlpha = sr.a; ctx.drawImage(cv, kx * 0.5, H - sh + (port ? 0 : sh * 0.04) + ky * 0.5, W, sh); ctx.restore(); }
    }
    /* a quick white hit on the big beats */
    if (st.hit > 0.01) { ctx.fillStyle = `rgba(255,255,255,${(0.32 * st.hit).toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
  }

  /* ---------- 2D titles and cards ---------- */
  /* ---------- 2D titles and cards ---------- */
  function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function wrap(ctx, text, maxW) {
    const words = String(text).split(/\s+/), out = []; let line = '';
    words.forEach(w => { const tryL = line ? line + ' ' + w : w; if (ctx.measureText(tryL).width > maxW && line) { out.push(line); line = w; } else line = tryL; });
    if (line) out.push(line); return out;
  }
  function project(d, W, H) {
    const v = d.clone().multiplyScalar(RS).project(R.cam);
    if (v.z > 1 || v.z < -1) return null;
    return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H };
  }
  function typeOf(tg) { return tg.type || ({ emission: 'Emission nebula', reflection: 'Reflection nebula', planetary: 'Planetary nebula', snr: 'Supernova remnant', galaxy: 'Galaxy', globular: 'Globular cluster', cluster: 'Open cluster' }[tg.kind] || 'Deep sky object'); }
  function nameOf(tg) { return tg.name && norm(tg.name) !== norm(tg.id) ? tg.name : tg.id; }
  function sizeLine(tg) {
    if (!tg.maj) return '';
    const a = tg.maj, b = tg.min || tg.maj, moonW = 31, frac = a / moonW;
    const cmp = frac >= 1.6 ? `about ${Math.round(frac * 10) / 10} times the width of the full Moon` : frac >= 0.85 ? 'about the width of the full Moon' : frac >= 0.4 ? 'about half the width of the full Moon' : frac >= 0.18 ? 'about a quarter of the full Moon' : 'a tiny speck next to the full Moon';
    const dims = Math.abs(a - b) < 0.5 ? `${fmtN(a)} arcminutes across` : `${fmtN(a)} by ${fmtN(b)} arcminutes`;
    return `${dims} on the sky, ${cmp}.`;
  }
  function fmtN(x) { return x >= 10 ? String(Math.round(x)) : String(Math.round(x * 10) / 10); }
  /* gradients that only depend on the frame size are made once per canvas */
  const STREAK = [];
  function vig(ctx, W, H, key, a, b, dark, cy) {
    const c = ctx.__vg || (ctx.__vg = {}), k = key + W + 'x' + H;
    if (!c[k]) { const g = ctx.createRadialGradient(W / 2, H * cy, Math.min(W, H) * a, W / 2, H / 2, Math.hypot(W, H) * b); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${dark})`); c[k] = g; }
    return c[k];
  }
  function flashG(ctx) {
    const c = ctx.__vg || (ctx.__vg = {});
    if (!c.fl) { const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(255,246,232,0.8)'); g.addColorStop(0.45, 'rgba(214,226,255,0.45)'); g.addColorStop(1, 'rgba(160,185,255,0)'); c.fl = g; }
    return c.fl;
  }
  function TXT(ctx, s2, x, y, blur, col) { if (window.NDEEP && NDEEP.txt) NDEEP.txt(ctx, s2, x, y, blur, col); else ctx.fillText(s2, x, y); }
  function overlay(ctx, W, H, st) {
    const u = Math.min(W, H) / 1080, port = W < H;
    /* vignette */
    ctx.fillStyle = vig(ctx, W, H, 'ov', 0.35, 0.62, 0.5, 0.48); ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
    /* words with a soft shadow are drawn once and reused, since a live shadow on every letter is slow on older iPads */
    let sh = false; const shadow = on => { sh = on; }, T = (s2, x, y) => sh ? TXT(ctx, s2, x, y, 18 * u, 'rgba(0,0,0,0.65)') : T(s2, x, y);
    /* target markers */
    st.marks.forEach(mk => {
      if (mk.a <= 0.01) return; const p = project(mk.d, W, H); if (!p) return;
      const r = (mk.small ? 22 : mk.big ? 46 : 70) * u * (0.85 + 0.15 * mk.a);
      ctx.save(); ctx.globalAlpha = mk.a; ctx.strokeStyle = 'rgba(242,169,59,0.95)'; ctx.lineWidth = 2.4 * u;
      ctx.beginPath(); for (let i = 0; i < 4; i++) { const a0 = i * Math.PI / 2 + 0.28, a1 = a0 + Math.PI / 2 - 0.56; ctx.moveTo(p.x + Math.cos(a0) * r, p.y + Math.sin(a0) * r); ctx.arc(p.x, p.y, r, a0, a1); } ctx.stroke();
      if (mk.big || mk.small) {
        shadow(true); ctx.fillStyle = '#fff'; ctx.font = `700 ${Math.round((mk.small ? 26 : 36) * u)}px ${FONT}`;
        const lx = p.x + r + 14 * u, ly = p.y + 10 * u, label = mk.small ? mk.tg.id : nameOf(mk.tg);
        const tw = ctx.measureText(label).width, flip = lx + tw > W - 30 * u;
        ctx.textAlign = flip ? 'right' : 'left'; T(label, flip ? p.x - r - 14 * u : lx, ly);
        if (mk.big && nameOf(mk.tg) !== mk.tg.id) { ctx.font = `600 ${Math.round(24 * u)}px ${FONT}`; ctx.fillStyle = 'rgba(242,169,59,1)'; T(mk.tg.id, flip ? p.x - r - 14 * u : lx, ly + 32 * u); }
        shadow(false);
      }
      ctx.restore();
    });
    /* clock */
    if (st.clock > 0 && TL.segs.length) {
      ctx.save(); ctx.globalAlpha = st.clock * (1 - st.outro) * (1 - (st.ride ? st.ride.a : 0)); shadow(true);
      const x = 56 * u, y = (port ? 230 : 84) * u;
      ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.font = `600 ${Math.round(40 * u)}px ${FONT}`; T(fmtTime(st.ms, P.spot.tz), x, y);
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = `500 ${Math.round(22 * u)}px ${FONT}`; T(short(P.spot.name).toUpperCase(), x, y + 32 * u);
      ctx.restore();
    }
    caps(ctx, W, H, st);
    if (st.flash > 0.003) {
      /* the light between targets: a soft glow that opens from the middle, never a hard white flash */
      const f = st.flash, R0 = Math.hypot(W, H) * (0.25 + 0.6 * f);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = f; ctx.translate(W / 2, H / 2); ctx.scale(R0, R0); ctx.fillStyle = flashG(ctx);
      ctx.fillRect(-W / 2 / R0, -H / 2 / R0, W / R0, H / R0); ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 0.4 * f * f; ctx.fillStyle = 'rgb(236,240,250)'; ctx.fillRect(0, 0, W, H); ctx.restore();
    }
    if (st.black > 0) { ctx.fillStyle = `rgba(0,0,0,${st.black})`; ctx.fillRect(0, 0, W, H); }
  }
  /* ---------- words that pop on the beat ----------
     Bold white lines, a warm yellow for names, and small tilted stickers for the kind of fact. Each one springs in on
     its beat and snaps out. Steady words reuse a picture of themselves; the counter is drawn fresh */
  const YEL = '#FFD24A';
  function spring(ts) { if (ts <= 0) return 0; return 1 - Math.exp(-11 * ts) * Math.cos(19 * ts); }
  let SQ = 0; /* squash and stretch of the words that just landed: wide and short on impact, then tall, then still */
  function life(st, tb, t0, t1) { /* tb, t0, t1 in beats. Returns [scale, alpha] */
    const b = TL.b, ts = (tb - t0) * b, te = (t1 - tb) * b;
    SQ = 0;
    if (ts <= 0 || te <= 0) return [0, 0];
    SQ = 0.15 * Math.exp(-6 * ts) * Math.cos(10 * ts);
    const out = clamp(te / 0.14, 0, 1);
    return [spring(ts) * (0.85 + 0.15 * out), clamp(ts / 0.07, 0, 1) * out];
  }
  function word(ctx, text, x, y, px, wt, col, al, sc, a, U) {
    if (a <= 0.01 || sc <= 0.01) return;
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.scale(sc * (1 + SQ), sc * (1 - SQ));
    ctx.font = `${wt} ${Math.round(px)}px ${FONT}`; ctx.fillStyle = col; ctx.textAlign = al; ctx.textBaseline = 'alphabetic';
    TXT(ctx, text, 0, 0, 16 * U, 'rgba(0,0,0,0.75)'); ctx.restore();
  }
  function lines(ctx, text, x, y, px, wt, col, al, sc, a, U, maxW, lh, maxN) {
    ctx.save(); ctx.font = `${wt} ${Math.round(px)}px ${FONT}`; const L = wrap(ctx, text, maxW).slice(0, maxN || 4); ctx.restore();
    L.forEach((l, i) => word(ctx, l, x, y + i * lh, px, wt, col, al, sc, a, U));
    return L.length * lh;
  }
  const STK = new Map();
  function sticker(ctx, text, x, y, px, tilt, al, sc, a, U, bg) {
    if (a <= 0.01 || sc <= 0.01) return;
    const key = text + '|' + Math.round(px) + '|' + (bg || YEL);
    let e = STK.get(key);
    if (!e) {
      const c = document.createElement('canvas'), f = `800 ${Math.round(px)}px ${FONT}`, x2 = c.getContext('2d'); x2.font = f;
      const w = Math.ceil(x2.measureText(text).width), ph = Math.round(px * 0.5), pv = Math.round(px * 0.32);
      c.width = w + ph * 2; c.height = Math.round(px * 1.0 + pv * 2);
      const g = c.getContext('2d'); g.fillStyle = bg || YEL; rr(g, 0, 0, c.width, c.height, c.height / 2); g.fill();
      g.font = f; g.fillStyle = '#15171c'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(text, c.width / 2, c.height / 2 + px * 0.04);
      e = { c }; if (STK.size > 60) STK.delete(STK.keys().next().value); STK.set(key, e);
    }
    const cw = e.c.width, ch = e.c.height, ox = al === 'center' ? cw / 2 : al === 'right' ? cw : 0;
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.rotate(tilt); ctx.scale(sc * (1 + SQ), sc * (1 - SQ)); ctx.drawImage(e.c, -ox, -ch / 2); ctx.restore();
  }
  function speedWord(D, secs) { const f = D * 31557600 / secs; return f >= 1e6 ? big(round2(f)) : Math.round(f).toLocaleString('en-US'); }
  /* one pill per target along the top. The lit one stretches long and glides to the next stop as you jump */
  function pills(ctx, W, H, st, U) {
    const N = TL.segs.length; if (N < 2) return;
    const sg = TL.segs[st.seg], p = st.seg + Math.pow(clamp((st.bt - (sg.lenB - BEAT.X)) / BEAT.X, 0, 1), 2) * (st.seg < N - 1 ? 1 : 0);
    const dot = 14 * U, long = 58 * U, gap = 12 * U, h = 12 * U, a = clamp(st.bt / 0.8, 0, 1) * (st.seg === 0 ? 1 : 1);
    const ws = []; for (let i = 0; i < N; i++) ws.push(dot + (long - dot) * Math.max(0, 1 - Math.abs(i - p)));
    let x = W / 2 - (ws.reduce((m, w) => m + w, 0) + gap * (N - 1)) / 2; const y = H * (W < H ? 0.065 : 0.06);
    ctx.save(); ctx.globalAlpha = st.seg === 0 ? a : 1;
    for (let i = 0; i < N; i++) { const lit = Math.max(0, 1 - Math.abs(i - p)); ctx.fillStyle = lit > 0.05 ? `rgba(255,210,74,${0.45 + 0.55 * lit})` : i < p ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.3)'; rr(ctx, x, y - h / 2, ws[i], h, h / 2); ctx.fill(); x += ws[i] + gap; }
    ctx.restore();
  }
  function caps(ctx, W, H, st) {
    const U = Math.min(W, H) / 1080, port = W < H, cx = W / 2, mw = W * (port ? 0.86 : 0.7), TOT = TL.segs.length; SQ = 0;
    if (!TOT) { if (st.title > 0) { const [sc, a] = [1, st.title]; word(ctx, P.title || `A night at ${short(P.spot.name)}`, cx, H * 0.4, 70 * U, 800, '#fff', 'center', sc, a, U); } return; }
    if (st.phase === 'intro') {
      const B = st.B, t1 = BEAT.intro - 6.2;
      const ttl = P.title || `A night at ${short(P.spot.name)}`, y0 = port ? H * 0.27 : H * 0.3;
      let [sc, a] = life(st, B, 1, t1);
      const h = lines(ctx, ttl, cx, y0, 84 * U, 800, '#fff', 'center', sc, a, U, mw, 92 * U, 3);
      [sc, a] = life(st, B, 2.5, t1); sticker(ctx, fmtDay(P.date).replace(/, \d{4}$/, ''), cx, y0 + h + 22 * U, 34 * U, -0.05, 'center', sc, a, U);
      [sc, a] = life(st, B, 4, t1); word(ctx, `${TOT} target${TOT > 1 ? 's' : ''} tonight`, cx, y0 + h + 120 * U, 44 * U, 700, 'rgba(255,255,255,0.92)', 'center', sc, a, U);
      /* the countdown, one number a beat */
      ['3', '2', '1', 'GO'].forEach((n, i) => { const [s2, a2] = life(st, B, CD + i, CD + 0.95 + i); word(ctx, n, cx, port ? H * 0.42 : H * 0.5, (n === 'GO' ? 230 : 260) * U, 900, n === 'GO' ? YEL : '#fff', 'center', s2, a2, U); });
      if (B > CD + 3.3) { const [s3, a3] = life(st, B, CD + 3.3, CD + 5.6); word(ctx, `Course set for ${nameOf(TL.segs[0].x.tg)}`, cx, port ? H * 0.52 : H * 0.62, 40 * U, 700, '#fff', 'center', s3, a3, U); }
      return;
    }
    if (st.phase === 'ride') {
      const sg = TL.segs[st.seg], x = sg.x, tb = st.bt, nm = nameOf(x.tg), A = BEAT.A, C = BEAT.C, arr = A + C, y0 = port ? H * 0.14 : H * 0.12;
      pills(ctx, W, H, st, U); SQ = 0;
      if (tb < A) {
        let [sc, a] = life(st, tb, 0.25, A - 0.4); sticker(ctx, `STOP ${sg.n} OF ${TOT}`, cx, y0, 30 * U, -0.06, 'center', sc, a, U);
        [sc, a] = life(st, tb, 0.75, A - 0.4); const h = lines(ctx, nm, cx, y0 + 110 * U, 78 * U, 900, YEL, 'center', sc, a, U, mw, 84 * U, 2);
        [sc, a] = life(st, tb, 1.5, A - 0.4); if (sg.D) word(ctx, `${fmtLy(sg.D)} light years from Earth`, cx, y0 + 110 * U + h + 4 * U, 42 * U, 700, '#fff', 'center', sc, a, U);
        if (sg.turn != null) { [sc, a] = life(st, tb, 3, A - 0.4); lines(ctx, `${Math.round(sg.turn)}° across your sky from ${nameOf(sg.prev.tg)}${sg.dPrev ? `, ${fmtLy(sg.dPrev)} light years from it` : ''}`, cx, y0 + 110 * U + h + 66 * U, 30 * U, 600, 'rgba(255,255,255,0.82)', 'center', sc, a, U, mw, 40 * U, 2); }
        return;
      }
      if (tb < arr) {
        /* the trip counter. Light years flown so far, counted from your own picture's 3D model */
        const [sc, a] = life(st, tb, A, arr - 0.25);
        const D = st.ride.D || sg.D || 0, left = st.ride.pose && isFinite(st.ride.pose.left) ? st.ride.pose.left : D * (1 - clamp((tb - A) / C, 0, 1));
        const flown = Math.max(0, D - left);
        if (a > 0.01 && D) {
          /* the number leans into the speed: a hard lean as you punch it, standing up as you brake */
          const vq = Math.pow(1 - clamp((tb - A) / C, 0, 1), 1.2);
          ctx.save(); ctx.globalAlpha = a; ctx.translate(cx, y0 + 70 * U); ctx.rotate(-0.07 * vq); ctx.transform(1, 0, -0.32 * vq, 1, 0, 0); ctx.scale(sc, sc); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
          ctx.font = `900 ${Math.round(120 * U)}px ${FONT}`; ctx.lineJoin = 'round'; ctx.lineWidth = 8 * U; ctx.strokeStyle = 'rgba(0,0,0,0.55)';
          const n = Math.round(flown).toLocaleString('en-US'); ctx.strokeText(n, 0, 0); ctx.fillStyle = '#fff'; ctx.fillText(n, 0, 0); ctx.restore();
          word(ctx, 'light years flown', cx, y0 + 130 * U, 38 * U, 700, YEL, 'center', sc, a, U);
          const [s2, a2] = life(st, tb, A + 1.5, arr - 0.25);
          lines(ctx, `Sped up about ${speedWord(D, (A + C) * TL.b)} times. Light takes ${fmtLy(D)} years for this trip.`, cx, y0 + 190 * U, 26 * U, 600, 'rgba(255,255,255,0.72)', 'center', s2, a2, U, mw * 0.9, 34 * U, 2);
        }
        return;
      }
      const yA = port ? H * 0.3 : H * 0.34;
      if (tb < arr + BEAT.S) {
        let [sc, a] = life(st, tb, arr, arr + BEAT.S - 0.2);
        const h = lines(ctx, nm.toUpperCase(), cx, yA, 104 * U, 900, '#fff', 'center', sc, a, U, mw, 108 * U, 2);
        [sc, a] = life(st, tb, arr + 0.4, arr + BEAT.S - 0.2); sticker(ctx, `${typeOf(x.tg)} · ${x.tg.id}`.toUpperCase(), cx, yA - 120 * U, 28 * U, -0.05, 'center', sc, a, U);
        const ph = x.ph; [sc, a] = life(st, tb, arr + 1.5, arr + BEAT.S - 0.2);
        word(ctx, `Shot at ${fmtTime(ph.t, P.spot.tz)}`, cx, yA + h + 8 * U, 44 * U, 700, YEL, 'center', sc, a, U);
        if (ph.nm.frames && ph.nm.exp) { const sec = ph.nm.frames * ph.nm.exp; [sc, a] = life(st, tb, arr + 2.5, arr + BEAT.S - 0.2); word(ctx, `${ph.nm.frames} shots of ${fmtN(ph.nm.exp)} s, ${hm(sec)} of light`, cx, yA + h + 64 * U, 34 * U, 600, '#fff', 'center', sc, a, U); }
        return;
      }
      const fi = Math.floor((tb - arr - BEAT.S) / BEAT.F), f0 = arr + BEAT.S + fi * BEAT.F, fc = sg.facts[fi];
      if (fc) {
        const yF = port ? H * 0.6 : H * 0.62;
        let [sc, a] = life(st, tb, f0, f0 + BEAT.F - 0.3); sticker(ctx, fc.k.toUpperCase(), cx, yF - 70 * U, 32 * U, (fi % 2 ? 0.05 : -0.05), 'center', sc, a, U);
        [sc, a] = life(st, tb, f0 + 0.5, f0 + BEAT.F - 0.3); const h = lines(ctx, fc.h(), cx, yF + 10 * U, (fc.long ? 46 : 62) * U, 800, '#fff', 'center', sc, a, U, mw, (fc.long ? 56 : 70) * U, fc.long ? 5 : 3);
        const sub = fc.s(); if (sub) { [sc, a] = life(st, tb, f0 + 2, f0 + BEAT.F - 0.3); lines(ctx, sub, cx, yF + h + 14 * U, 40 * U, 700, YEL, 'center', sc, a, U, mw, 48 * U, 2); }
      }
      return;
    }
    if (st.phase === 'outro') {
      const u = st.ob, y0 = port ? H * 0.2 : H * 0.18, OB = BEAT.outro;
      let [sc, a] = life(st, u, 0.5, 8);
      word(ctx, "That's a wrap", cx, y0, 96 * U, 900, '#fff', 'center', sc, a, U);
      let shots = 0, light = 0, far = 0; TL.items.forEach(x => { if (x.ph.nm.frames) shots += x.ph.nm.frames; if (x.ph.nm.frames && x.ph.nm.exp) light += x.ph.nm.frames * x.ph.nm.exp; });
      TL.segs.forEach(sg2 => { far = Math.max(far, sg2.D || 0); });
      const stats = [`${TOT} target${TOT > 1 ? 's' : ''}`]; if (shots) stats.push(`${shots.toLocaleString('en-US')} shots`); if (light) stats.push(`${hm(light)} of light`); if (far) stats.push(`Oldest light ${fmtLy(far)} years`);
      stats.forEach((tx, i) => { const [s2, a2] = life(st, u, 1.5 + i * 0.9, 8); word(ctx, tx, cx, y0 + (100 + i * 64) * U, 48 * U, 800, i === stats.length - 1 && far ? YEL : '#fff', 'center', s2, a2, U); });
      /* every target side by side at its true size: each picture drawn as wide as it really is out in space */
      const list = TL.items.map(x => ({ x, w: frameLy(x) })).filter(o => o.w > 0).slice(0, 4);
      if (list.length) {
        [sc, a] = life(st, u, 8.5, 16.6);
        const maxW = Math.max(...list.map(o => o.w)), gap = 24 * U, room = W * (port ? 0.9 : 0.7) - gap * (list.length - 1), each = room / list.length, yB = port ? H * 0.5 : H * 0.55;
        word(ctx, 'True size, side by side', cx, y0 + 40 * U, 60 * U, 900, '#fff', 'center', sc, a, U);
        let xx = cx - (each * list.length + gap * (list.length - 1)) / 2;
        list.forEach((o, i) => {
          const [s2, a2] = life(st, u, 9 + i * 0.6, 16.6); const w = each * o.w / maxW, ph = o.x.ph, h = w * ph.h / ph.w, cxx = xx + each / 2;
          if (a2 > 0.01) {
            ctx.save(); ctx.globalAlpha = a2; ctx.translate(cxx, yB); ctx.scale(s2, s2);
            ctx.drawImage(ph.cv, -w / 2, -h / 2, w, h); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2 * U; ctx.strokeRect(-w / 2, -h / 2, w, h); ctx.restore();
            word(ctx, o.x.tg.id, cxx, yB + Math.max(h, 40 * U) / 2 + 50 * U, 34 * U, 800, YEL, 'center', s2, a2, U);
            word(ctx, `${fmtLy(o.w)} ly wide`, cxx, yB + Math.max(h, 40 * U) / 2 + 92 * U, 28 * U, 600, '#fff', 'center', s2, a2, U);
          }
          xx += each + gap;
        });
      }
      [sc, a] = life(st, u, 17, OB + 1);
      word(ctx, short(P.spot.name), cx, port ? H * 0.4 : H * 0.42, 66 * U, 900, '#fff', 'center', sc, a, U);
      word(ctx, fmtDay(P.date), cx, (port ? H * 0.4 : H * 0.42) + 58 * U, 34 * U, 600, 'rgba(255,255,255,0.85)', 'center', sc, a, U);
      const srcs = [...new Set(TL.items.map(x => aboutOf(x.tg).src).filter(Boolean))].slice(0, 3);
      [sc, a] = life(st, u, 17.8, OB + 1);
      lines(ctx, `Distances from ${srcs.length ? srcs.join('; ') : 'published catalogs'}. Star distances from Gaia DR3. Trip speed and ship size not to scale.`, cx, (port ? H * 0.4 : H * 0.42) + 130 * U, 24 * U, 500, 'rgba(255,255,255,0.6)', 'center', sc, a, U, mw, 32 * U, 4);
      [sc, a] = life(st, u, 18.6, OB + 1); word(ctx, 'Made with Sky Planner', cx, H - (port ? 160 : 60) * U, 28 * U, 700, YEL, 'center', sc, a, U);
    }
  }
  function hm(sec) { const h = Math.floor(sec / 3600), m = Math.round(sec % 3600 / 60); if (m === 60) return `${h + 1} h`; return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`; }


  /* ---------- music ----------
     Written fresh on the device for each video, at 116 beats a minute (slower on the Slower pace): a four on the floor
     kick, claps, offbeat hats, a pumping bass, a plucked arpeggio and a pad, built up and dropped so every big moment
     of the film lands on a beat. Short loops are made once and repeated, so an older iPad isn't asked to play hundreds
     of notes. Nothing is sampled or copied, so the soundtrack is yours to post anywhere. */
  const SR = 48000;
  function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  function musicKey() { return [P.spot && P.spot.id, P.date, TL.dur.toFixed(3), TL.b.toFixed(4), TL.segs.map(s => s.B0 + ':' + s.lenB).join(',')].join('|'); }
  function noiseBuf(ac, sec, R0) { const nb = ac.createBuffer(1, Math.ceil(SR * sec), SR), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R0() * 2 - 1; return nb; }
  /* render a short piece offline, then fold its tail back onto its start so it loops with no seam */
  async function loopOf(OAC, len, tail, draw) {
    const ac = new OAC(2, Math.ceil((len + tail) * SR), SR); draw(ac);
    const buf = await ac.startRendering(), n = Math.round(len * SR), out = new (window.AudioBuffer ? AudioBuffer : Object)({ length: n, numberOfChannels: 2, sampleRate: SR });
    for (let c = 0; c < 2; c++) { const src = buf.getChannelData(c), dst = out.getChannelData(c); dst.set(src.subarray(0, n)); for (let i = n; i < src.length; i++) dst[i - n] += src[i]; }
    return out;
  }
  async function makeMusic() {
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OAC || !window.AudioBuffer) return null;
    const b = TL.b, bar = 4 * b, dur = TL.dur + 0.4;
    let seed = 7; String(P.date + (P.spot ? P.spot.id : '')).split('').forEach(ch => { seed = Math.imul(seed ^ ch.charCodeAt(0), 2654435761); });
    const R0 = rng(seed), roots = [45, 50, 52, 48], root = roots[Math.floor(R0() * roots.length)];
    const prog = [[0, 3, 7], [8, 12, 15], [3, 7, 10], [10, 14, 17]];
    const NZ = noiseBuf({ createBuffer: (c, n, r) => new AudioBuffer({ numberOfChannels: c, length: n, sampleRate: r }) }, 2, R0);
    const kick = (ac, t, g0, dst) => { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(155, t); o.frequency.exponentialRampToValueAtTime(44, t + 0.11); g.gain.setValueAtTime(g0, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.38); o.connect(g); g.connect(dst); o.start(t); o.stop(t + 0.4); };
    const nz = (ac, t, len, type, f, q, g0, dst, dec) => { const s2 = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain(); s2.buffer = NZ; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.setValueAtTime(g0, t); g.gain.exponentialRampToValueAtTime(0.001, t + (dec || len)); s2.connect(fl); fl.connect(g); g.connect(dst); s2.start(t, R0() * 1.2); s2.stop(t + len + 0.02); };
    const clap = (ac, t, g0, dst) => [0, 0.011, 0.023].forEach((o, i) => nz(ac, t + o, i === 2 ? 0.2 : 0.03, 'bandpass', 1350, 0.9, g0 * (i === 2 ? 1 : 0.7), dst, i === 2 ? 0.18 : 0.025));
    /* one bar of drums, full and light */
    const drums = lite => loopOf(OAC, bar, 0.5, ac => {
      const out = ac.createGain(); out.gain.value = 0.9; out.connect(ac.destination);
      for (let i = 0; i < 4; i++) { if (!lite) kick(ac, i * b, 1.0, out); if (i % 2) clap(ac, i * b, 0.55, out); }
      for (let i = 0; i < 16; i++) { const off = i % 4 === 2, g0 = off ? 0.22 : lite ? 0 : (i % 2 ? 0.07 : 0); if (g0) nz(ac, i * b / 4, 0.06, 'highpass', 7500, 0.7, g0, out, off ? 0.055 : 0.03); }
    });
    /* four bars of the tune: bass, arpeggio and pad, ducking under each kick */
    const groove = loopOf(OAC, 4 * bar, 2.5, ac => {
      const out = ac.createGain(); out.gain.value = 0.8; out.connect(ac.destination);
      const duck = ac.createGain(); duck.connect(out);
      for (let i = 0; i < 16; i++) { const t = i * b; duck.gain.setValueAtTime(0.35, t); duck.gain.linearRampToValueAtTime(1, t + 0.55 * b); }
      const echo = ac.createDelay(2), fb = ac.createGain(), ew = ac.createGain(); echo.delayTime.value = 0.75 * b; fb.gain.value = 0.35; ew.gain.value = 0.45; echo.connect(fb); fb.connect(echo); echo.connect(ew); ew.connect(duck);
      prog.forEach((ch, n) => {
        const t0 = n * bar;
        /* pad */
        const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1700; lp.Q.value = 0.6; lp.connect(duck);
        ch.forEach((iv, kk) => [-9, 9].forEach(c => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = hz(root + 12 + iv); o.detune.value = c; g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(0.022 - kk * 0.003, t0 + 0.08); g.gain.setValueAtTime(0.022 - kk * 0.003, t0 + bar - 0.06); g.gain.linearRampToValueAtTime(0, t0 + bar + 0.05); o.connect(g); g.connect(lp); o.start(t0); o.stop(t0 + bar + 0.1); }));
        /* bass on the offbeats */
        for (let i = 0; i < 4; i++) { const t = t0 + (i + 0.5) * b, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = hz(root - 12 + ch[0]); f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(220, t + 0.35 * b); g.gain.setValueAtTime(0.0, t); g.gain.linearRampToValueAtTime(0.34, t + 0.01); g.gain.setValueAtTime(0.34, t + 0.38 * b); g.gain.linearRampToValueAtTime(0, t + 0.46 * b); o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + 0.5 * b); }
        /* plucked arpeggio, eighth notes */
        const pat = [0, 1, 2, 3, 2, 1, 2, 3], tones = [ch[0], ch[1], ch[2], ch[0] + 12];
        for (let i = 0; i < 8; i++) { const t = t0 + i * b / 2, o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = hz(root + 24 + tones[pat[i]]); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09, t + 0.005); g.gain.exponentialRampToValueAtTime(0.001, t + 0.28); o.connect(g); g.connect(duck); g.connect(echo); o.start(t); o.stop(t + 0.3); }
      });
    });
    const [dFull, dLite, grv] = await Promise.all([drums(false), drums(true), groove]);

    /* the whole film */
    const ac = new OAC(2, Math.ceil(dur * SR), SR);
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(ac.destination);
    const out = ac.createGain(); out.connect(comp);
    out.gain.setValueAtTime(0.0001, 0); out.gain.exponentialRampToValueAtTime(1, 1.2 * b);
    const rv = ac.createConvolver(), ir = ac.createBuffer(2, Math.round(SR * 2.6), SR);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (R0() * 2 - 1) * Math.pow(1 - i / d.length, 3); }
    rv.buffer = ir; const wet = ac.createGain(); wet.gain.value = 0.35; rv.connect(wet); wet.connect(out);
    const lane = (buf, g0) => { const s2 = ac.createBufferSource(), g = ac.createGain(); s2.buffer = buf; s2.loop = true; g.gain.setValueAtTime(g0, 0); s2.connect(g); s2.start(0); s2.stop(dur); return g; };
    const gF = lane(dFull, 0), gL = lane(dLite, 0), gG = lane(grv, 0), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.1;
    gF.connect(out); gL.connect(out); gG.connect(lp); lp.connect(out); gG.connect(rv);
    const set = (g, t, v, ramp) => { if (ramp) g.gain.linearRampToValueAtTime(v, t); else g.gain.setValueAtTime(v, t); };
    const I = TL.intro, end = TL.dur - TL.outro;
    /* intro: the tune fades in behind a closed filter, light drums from beat 4, a roll into launch, the drop at the
       start of the first trip */
    set(gG, 1 * b, 0); set(gG, 3 * b, 0.75, true); lp.frequency.setValueAtTime(320, 0); lp.frequency.exponentialRampToValueAtTime(1400, (CD + 3) * b); lp.frequency.exponentialRampToValueAtTime(5200, I - 0.05); lp.frequency.setValueAtTime(18000, I);
    set(gL, 4 * b - 0.01, 0); set(gL, 4 * b, 0.85);
    const impact = (t, big) => {
      const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(72, t); o.frequency.exponentialRampToValueAtTime(28, t + 1.1); g.gain.setValueAtTime(big ? 0.9 : 0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.3); o.connect(g); g.connect(out); o.start(t); o.stop(t + 1.35);
      kick(ac, t, 1.1, out); nz(ac, t, 1.6, 'highpass', 3800, 0.5, big ? 0.32 : 0.22, out, 1.5); nz(ac, t, 1.0, 'highpass', 3800, 0.5, 0.25, rv, 0.9);
    };
    const riser = (t0, t1) => { const s2 = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s2.buffer = NZ; s2.loop = true; f.type = 'bandpass'; f.Q.value = 1.4; f.frequency.setValueAtTime(350, t0); f.frequency.exponentialRampToValueAtTime(7000, t1); g.gain.setValueAtTime(0.001, t0); g.gain.exponentialRampToValueAtTime(0.28, t1 - 0.02); g.gain.linearRampToValueAtTime(0, t1); s2.connect(f); f.connect(g); g.connect(out); g.connect(rv); s2.start(t0); s2.stop(t1 + 0.02); };
    const roll = (t0, t1) => { const n = Math.round((t1 - t0) / (b / 4)); for (let i = 0; i < n; i++) { const t = t0 + i * b / 4; if (i < n / 2 && i % 2) continue; clap(ac, t, 0.18 + 0.32 * i / n, out); } };
    /* countdown ticks on 3, 2, 1, then the engines */
    [CD, CD + 1, CD + 2].forEach(B2 => { const t = B2 * b, o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.value = hz(root + 36); g.gain.setValueAtTime(0.16, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3); o.connect(g); g.connect(out); g.connect(rv); o.start(t); o.stop(t + 0.32); });
    nz(ac, (CD + 3) * b, 3 * b, 'lowpass', 260, 0.7, 0.55, out, 3 * b); riser((CD + 3) * b, I); roll((CD + 4) * b, I);
    impact(I, true); set(gL, I - 0.01, 0.85); set(gL, I, 0); set(gF, I, 1);
    TL.segs.forEach((sg, i) => {
      const a = sg.a, arr = sg.tArr, endS = sg.b;
      if (i > 0) { impact(a, true); set(gF, a, 1); set(gL, a, 0); }
      /* the kick drops out for the last two beats before arrival, then everything lands together */
      riser(arr - 2 * b, arr); set(gF, arr - 2 * b, 0); set(gL, arr - 2 * b, 0.8); set(gF, arr, 1); set(gL, arr, 0); impact(arr, false);
      /* the jump to the next target, or home */
      riser(endS - BEAT.X * b, endS); roll(endS - BEAT.X * b, endS); set(gF, endS - BEAT.X * b, 0); set(gL, endS - BEAT.X * b, 0.7);
    });
    /* home: one more drop, then a last hit and the room rings out */
    impact(end, true); set(gF, end, 1); set(gL, end, 0);
    const last = end + (BEAT.outro - 4) * b; set(gF, last, 0); set(gL, last, 0); gG.gain.setValueAtTime(0.75, last); gG.gain.linearRampToValueAtTime(0, last + 0.08);
    impact(last, true);
    prog[0].concat([12]).forEach(iv => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sawtooth'; o.frequency.value = hz(root + 12 + iv); g.gain.setValueAtTime(0.03, last); g.gain.exponentialRampToValueAtTime(0.001, last + 3 * b); const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2000; o.connect(f); f.connect(g); g.connect(out); g.connect(rv); o.start(last); o.stop(last + 3 * b); });
    out.gain.setValueAtTime(1, dur - 0.6); out.gain.linearRampToValueAtTime(0.0001, dur - 0.05);
    return await ac.startRendering();
  }
  const MUS = { key: '', buf: null, job: null };
  function musicFor() {
    if (!P.music || !TL || !TL.segs.length) return Promise.resolve(null);
    const k = musicKey(); if (MUS.key === k && (MUS.buf || MUS.job)) return MUS.buf ? Promise.resolve(MUS.buf) : MUS.job;
    MUS.key = k; MUS.buf = null; MUS.job = makeMusic().then(b => { if (MUS.key === k) { MUS.buf = b; MUS.job = null; } return b; }).catch(() => { MUS.job = null; return null; });
    return MUS.job;
  }
  /* iPhone mutes Web Audio when the side switch is on silent, but a normal audio element still plays, the same way
     a video does. So the preview's music plays from a plain audio element holding a WAV made on the device. It is
     unlocked inside the tap with a moment of silence, because iPhone only lets sound start from a tap */
  function wavFrom(pcm, ch, sr) {
    const n = pcm.length, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf), w = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
    new Int16Array(buf, 44).set(pcm); return new Blob([buf], { type: 'audio/wav' });
  }
  function wavOf(ab) {
    const ch = Math.min(2, ab.numberOfChannels), n = ab.length, pcm = new Int16Array(n * ch), d = [];
    for (let c = 0; c < ch; c++) d.push(ab.getChannelData(c));
    for (let i = 0, k = 0; i < n; i++) for (let c = 0; c < ch; c++, k++) { const x = Math.max(-1, Math.min(1, d[c][i])); pcm[k] = x < 0 ? x * 32768 : x * 32767; }
    return wavFrom(pcm, ch, ab.sampleRate);
  }
  let AEL = null, HUSH_URL = '';
  function audioEl() { if (!AEL) { AEL = new Audio(); AEL.preload = 'auto'; AEL.setAttribute('playsinline', ''); } return AEL; }
  function unlockAudio() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
    const el = audioEl();
    if (!el.dataset.ok) {
      if (!HUSH_URL) HUSH_URL = URL.createObjectURL(wavFrom(new Int16Array(4800), 1, 48000));
      try { el.src = HUSH_URL; const p = el.play(); if (p && p.then) p.then(() => { el.dataset.ok = '1'; }, () => {}); } catch (e) {}
    }
    return el;
  }
  const MURL = { key: '', url: '' };
  function musicUrl(buf) {
    if (MURL.key !== MUS.key || !MURL.url) { if (MURL.url) URL.revokeObjectURL(MURL.url); MURL.key = MUS.key; MURL.url = URL.createObjectURL(wavOf(buf)); }
    return MURL.url;
  }
  let LIVE = null;
  function liveCtx() { /* made and woken inside a tap, so iPhone lets it play */
    try { if (!LIVE) { const C = window.AudioContext || window.webkitAudioContext; if (C) LIVE = new C(); } if (LIVE && LIVE.state === 'suspended') LIVE.resume(); } catch (e) {}
    return LIVE;
  }

  /* ---------- page ---------- */
  const out = $('out');
  function sizes(kind) {
    const v = P.fmt === 'v';
    if (kind === 'full') return v ? [1080, 1920] : [1920, 1080];
    if (kind === 'rec') return v ? [720, 1280] : [1280, 720];
    const q = PERF.scale[PERF.lv];
    return v ? [Math.round(540 * q / 2) * 2, Math.round(960 * q / 2) * 2] : [Math.round(960 * q / 2) * 2, Math.round(540 * q / 2) * 2];
  }
  /* how hard this device can push the preview. Starts at full size and steps down when frames run slow, and the
     step is kept for next time, so an older iPad settles on a size it can play smoothly */
  const PERF = { scale: [1, 0.8, 0.64, 0.5], lv: clamp(+store.get('perf', 0) || 0, 0, 3) };
  window.NV_PERF = PERF;
  function perfMeter() {
    let last = 0, ema = 0, n = 0;
    return now => {
      if (last) { const dt = now - last; ema = n ? ema * 0.9 + dt * 0.1 : dt; n++; }
      last = now;
      if (n > 40 && ema > 30 && PERF.lv < 3) { PERF.lv++; store.set('perf', PERF.lv); n = 0; ema = 0; return true; }
      return false;
    };
  }
  function fitScreen() {
    const [w, h] = sizes('prev'); out.width = w; out.height = h;
    const sc = $('screen'); sc.style.aspectRatio = w + ' / ' + h; sc.style.maxWidth = P.fmt === 'v' ? 'min(340px, calc(54vh * 9 / 16))' : '100%';
    if (!('aspectRatio' in sc.style)) sc.style.height = (sc.clientWidth * h / w) + 'px';
  }
  let playing = null;
  function stopPreview() {
    if (!playing) return;
    cancelAnimationFrame(playing.raf); if (playing.src) { try { playing.src.stop(); } catch (e) {} }
    if (playing.el) { try { playing.el.pause(); } catch (e) {} }
    playing = null; const pb = $('play'); pb.classList.remove('on'); pb.setAttribute('aria-label', 'Watch a preview');
  }
  /* silence everything: the preview, its music and the finished film. Runs when you leave the screen, switch tabs,
     lock the phone or move to another step */
  function hush() {
    const was = !!playing; stopPreview();
    const v = $('vid'); if (v && !v.paused) { try { v.pause(); } catch (e) {} }
    if (was && R) poster();
  }
  function offScreen() {
    if (document.hidden) return true;
    try { const fe = window.frameElement; if (fe && !fe.getClientRects().length) return true; } catch (e) {}
    return false;
  }
  let watchT = 0;
  function watchOff(on) { clearInterval(watchT); watchT = on ? setInterval(() => { if (offScreen()) hush(); }, 600) : 0; }
  function poster() {
    if (!R || !P.spot) return; buildTimeline(); fitScreen();
    const t = TL.segs.length ? TL.segs[0].tArr + 1.6 * TL.b : 3;
    renderFrame(t, out, true); $('ov').hidden = true;
    $('play').disabled = !TL.segs.length; $('make').disabled = !TL.segs.length;
    $('how').textContent = TL.segs.length ? `${P.spot.name} · ${shortDay(P.date)} · ${Math.round(TL.dur)} seconds` : 'Tap Fix below and pick the target.';
  }
  function play() {
    const pb = $('play');
    if (playing) { stopPreview(); watchOff(false); poster(); return; }
    const v = $('vid'); if (v && !v.paused) { try { v.pause(); } catch (e) {} }
    buildTimeline(); if (!TL.segs.length) return; fitScreen(); const ready = P.music && MUS.buf && MUS.key === musicKey(), el = P.music ? (ready ? audioEl() : unlockAudio()) : null; const t0 = performance.now();
    if (ready) { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {} el.src = musicUrl(MUS.buf); try { const p0 = el.play(); if (p0 && p0.catch) p0.catch(() => {}); } catch (e) {} } /* music already made, so it starts right inside the tap */ pb.classList.add('on'); pb.setAttribute('aria-label', 'Stop the preview');
    const me = playing = { raf: 0, src: null, el: null }, meter = perfMeter(); watchOff(true);
    const viaCtx = buf => { /* the backup if the audio element is refused */
      const ac = liveCtx(); if (!ac || playing !== me) return;
      const off = (performance.now() - t0) / 1000; if (off >= buf.duration) return;
      const src = ac.createBufferSource(); src.buffer = buf; src.connect(ac.destination); src.start(0, off); me.src = src;
    };
    if (el) musicFor().then(buf => {
      if (!buf || playing !== me) return;
      const off = (performance.now() - t0) / 1000; if (off >= buf.duration) return;
      try {
        const u = musicUrl(buf); if (el.src !== u) el.src = u; me.el = el;
        const go = () => { if (playing !== me) return; try { el.currentTime = (performance.now() - t0) / 1000; } catch (e) {} };
        el.onloadedmetadata = go; const p = el.play(); go();
        if (p && p.catch) p.catch(() => { me.el = null; viaCtx(buf); });
      } catch (e) { me.el = null; viaCtx(buf); }
    });
    const step = now => {
      if (playing !== me) return;
      const t = (performance.now() - t0) / 1000; if (t > TL.dur) { stopPreview(); watchOff(false); poster(); return; }
      if (meter(now)) fitScreen();
      renderFrame(t, out, true); me.raf = requestAnimationFrame(step);
    };
    me.raf = requestAnimationFrame(step);
  }

  /* ---------- making the file ---------- */
  let stopFlag = false, lastBlob = null, lastName = '', REC = null;
  async function pickCodec(W, H) {
    if (!('VideoEncoder' in window) || !('VideoFrame' in window) || !window.Mp4Muxer) return null;
    for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.640032', 'avc1.640033', 'avc1.4d0033']) { /* level 4.0 first, it covers 1080p and plays on older iPhones and iPads */
      try { const r = await VideoEncoder.isConfigSupported({ codec, width: W, height: H, bitrate: 16e6, framerate: 30, avc: { format: 'avc' } }); if (r && r.supported) return codec; } catch (e) {}
    }
    return null;
  }
  async function pickAudio() {
    if (!('AudioEncoder' in window) || !('AudioData' in window)) return null;
    for (const [codec, mux] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) {
      try { const r = await AudioEncoder.isConfigSupported({ codec, sampleRate: SR, numberOfChannels: 2, bitrate: 160000 }); if (r && r.supported) return { codec, mux }; } catch (e) {}
    }
    return null;
  }
  async function makeWC(codec, W, H, mus, aud) {
    const fps = 30, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const useA = !!(mus && aud);
    const muxer = new Mp4Muxer.Muxer({ target: new Mp4Muxer.ArrayBufferTarget(), video: { codec: 'avc', width: W, height: H, frameRate: fps }, audio: useA ? { codec: aud.mux, numberOfChannels: 2, sampleRate: SR } : undefined, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
    let err = null;
    if (useA) {
      const ae = new AudioEncoder({ output: (c, m) => muxer.addAudioChunk(c, m), error: e => { err = e; } });
      ae.configure({ codec: aud.codec, sampleRate: SR, numberOfChannels: 2, bitrate: 160000 });
      const L = mus.getChannelData(0), Rr = mus.numberOfChannels > 1 ? mus.getChannelData(1) : L, n = Math.min(L.length, Math.ceil(TL.dur * SR)), step = 4800;
      for (let i = 0; i < n && !err; i += step) {
        const m = Math.min(step, n - i), buf = new Float32Array(m * 2); buf.set(L.subarray(i, i + m), 0); buf.set(Rr.subarray(i, i + m), m);
        const ad = new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfFrames: m, numberOfChannels: 2, timestamp: Math.round(i * 1e6 / SR), data: buf });
        ae.encode(ad); ad.close();
      }
      await ae.flush(); ae.close();
    }
    const enc = new VideoEncoder({ output: (c, m) => muxer.addVideoChunk(c, m), error: e => { err = e; } });
    enc.configure({ codec, width: W, height: H, bitrate: 16e6, framerate: fps, avc: { format: 'avc' } });
    const N = Math.ceil(TL.dur * fps);
    for (let i = 0; i < N; i++) {
      if (stopFlag || err) break;
      renderFrame(i / fps, cv);
      const vf = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) });
      enc.encode(vf, { keyFrame: i % 60 === 0 }); vf.close();
      while (enc.encodeQueueSize > 3) await new Promise(r => setTimeout(r, 2));
      if (i % 3 === 0) { progress(i / N, left(i / N)); await new Promise(r => setTimeout(r, 0)); if (i % 30 === 0) { const c = out.getContext('2d'); c.drawImage(cv, 0, 0, out.width, out.height); } }
    }
    if (err) throw err;
    if (stopFlag) { try { enc.close(); } catch (e) {} return null; }
    await enc.flush(); muxer.finalize(); enc.close();
    return new Blob([muxer.target.buffer], { type: 'video/mp4' });
  }
  let REC_A = false; /* true once the recording really carries a music track */
  async function makeRec(W, H, mus, ac) {
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    if (!cv.captureStream || !window.MediaRecorder) return null;
    const types = ['video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'], mime = types.find(m => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
    renderFrame(0, cv);
    const stream = cv.captureStream(30); let src = null; REC_A = false;
    if (mus && ac && ac.state !== 'running') { try { await Promise.race([ac.resume(), new Promise(r => setTimeout(r, 1500))]); } catch (e) {} }
    if (mus && ac && ac.state === 'running' && ac.createMediaStreamDestination) {
      try { const dst = ac.createMediaStreamDestination(); src = ac.createBufferSource(); src.buffer = mus; src.connect(dst); const tr = dst.stream.getAudioTracks(); tr.forEach(t => stream.addTrack(t)); REC_A = tr.length > 0; } catch (e) { src = null; REC_A = false; }
    }
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8e6, audioBitsPerSecond: 160000 } : { videoBitsPerSecond: 8e6 }), chunks = [];
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise(ok => { rec.onstop = ok; });
    rec.start(500); if (src) src.start();
    const t0 = performance.now(); let gone = 0, at = 0;
    /* if you leave the screen while it records, the recording waits for you, picture and music together */
    REC = {
      pause() { if (at) return; at = performance.now(); try { if (rec.state === 'recording') rec.pause(); } catch (e) {} try { ac && ac.suspend(); } catch (e) {} },
      resume() { if (!at) return; gone += performance.now() - at; at = 0; try { ac && ac.resume(); } catch (e) {} try { if (rec.state === 'paused') rec.resume(); } catch (e) {} }
    };
    await new Promise(ok => {
      const step = () => {
        if (at) { requestAnimationFrame(step); return; }
        const t = (performance.now() - t0 - gone) / 1000;
        if (stopFlag || t > TL.dur) { ok(); return; }
        renderFrame(t, cv); const c = out.getContext('2d'); c.drawImage(cv, 0, 0, out.width, out.height);
        progress(t / TL.dur, 'Keep this screen open while it plays through.'); requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    REC = null; try { if (rec.state === 'paused') rec.resume(); } catch (e) {}
    rec.stop(); if (src) { try { src.stop(); } catch (e) {} } await done; stream.getTracks().forEach(t => t.stop());
    if (stopFlag) return null;
    return new Blob(chunks, { type: (rec.mimeType || mime || 'video/mp4').split(';')[0] });
  }
  /* devices without a video encoder (iPad and iPhone on iOS 15) record the film as it plays, so the size has to be
     one this device can draw 30 times a second, or the file comes out choppy. Time a few frames of the busiest part
     and step down until it keeps up */
  async function recSize() {
    const base = sizes('rec'), sg = TL.segs[0], ts = sg ? [sg.a + (BEAT.A + BEAT.C * 0.5) * TL.b, sg.a + 1.0 * TL.b] : [3];
    for (const q of [1, 0.8, 0.66, 0.54]) {
      const W = Math.round(base[0] * q / 2) * 2, H = Math.round(base[1] * q / 2) * 2, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      renderFrame(ts[0], cv); await new Promise(r => setTimeout(r, 0));
      let worst = 0;
      for (const t0 of ts) { const a = performance.now(); for (let i = 0; i < 4; i++) renderFrame(t0 + i / 30, cv); worst = Math.max(worst, (performance.now() - a) / 4); await new Promise(r => setTimeout(r, 0)); }
      if (worst < 30 || q === 0.54) return [W, H];
    }
    return base;
  }
  function shortDay(ymd) { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }); }
  let t0Make = 0;
  function left(k) { if (k < 0.04) return 'Getting started'; const s = (performance.now() - t0Make) / 1000 * (1 - k) / k; return s < 8 ? 'Almost done' : `About ${s < 60 ? Math.ceil(s / 5) * 5 + ' seconds' : Math.ceil(s / 60) + ' minute' + (s > 60 ? 's' : '')} left`; }
  function go(n) { hush(); watchOff(false); ['s1', 's2', 's3'].forEach((id, i) => { $(id).hidden = i !== n - 1; }); window.scrollTo(0, 0); }
  function progress(k, msg) { $('bar').style.width = Math.round(clamp(k, 0, 1) * 100) + '%'; if (msg) $('busyMsg').textContent = msg; }
  async function make() {
    if (playing) play();
    buildTimeline(); if (!TL.segs.length) return;
    const ac = P.music ? liveCtx() : null; /* woken inside the tap, in case the recorder needs it */
    if (P.music) { try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {} }
    stopFlag = false; t0Make = performance.now(); go(3); $('busy').hidden = false; $('done').hidden = true; progress(0, 'Placing your stars in 3D');
    let blob = null, W = 0, H = 0, withMusic = false;
    try {
      await prepDeep((i, n) => progress(0, `Placing your stars in 3D, picture ${i} of ${n}`));
      t0Make = performance.now(); if (P.music) progress(0, 'Writing the music');
      const mus = P.music ? await musicFor() : null;
      [W, H] = sizes('full'); const codec = await pickCodec(W, H), aud = mus ? await pickAudio() : null;
      if (codec && (aud || !mus)) { blob = await makeWC(codec, W, H, mus, aud); withMusic = !!(mus && aud); }
      else if (window.MediaRecorder && out.captureStream) { progress(0, 'Checking how fast this device draws'); [W, H] = await recSize(); blob = await makeRec(W, H, mus, ac); withMusic = !!mus && REC_A; }
      else if (codec) { blob = await makeWC(codec, W, H, null, null); }
      if (!blob && !stopFlag) throw new Error('This browser can\'t make video files.');
    } catch (e) {
      blob = null; go(2); poster(); $('how').textContent = `This browser couldn't make the video. You can play the preview and use the screen recorder instead.`; return;
    }
    $('busy').hidden = true;
    if (blob) {
      lastBlob = blob; const ext = /webm/.test(blob.type) ? 'webm' : 'mp4'; lastName = `night-${P.date}.${ext}`;
      showVideo(blob);
      const shape = `${W} by ${H}, iPhone size`;
      $('doneMsg').textContent = `${shape}${P.music && !withMusic ? '. This browser couldn\'t add the music, so it is silent' : ''}. Save puts it in your Photos or Files.`;
    } else { go(2); }
    poster();
  }
  /* play the finished file right here. No time jump in the address, since iPhone and iPad can refuse that on a
     file made on the device. A still from the film stands in until you tap play. */
  function showVideo(blob) {
    const v = $('vid'), alt = $('vidAlt');
    if (v.dataset.u) URL.revokeObjectURL(v.dataset.u);
    alt.hidden = true; v.hidden = false;
    try { const c = document.createElement('canvas'), [w, h] = sizes('prev'); c.width = w; c.height = h; renderFrame(TL.segs[0].tArr + 1.6 * TL.b, c); v.poster = c.toDataURL('image/jpeg', 0.82); } catch (e) {}
    v.onerror = () => { v.hidden = true; alt.hidden = false; };
    v.dataset.u = URL.createObjectURL(blob);
    v.setAttribute('type', blob.type); v.src = v.dataset.u; v.load();
    $('done').hidden = false;
  }
  async function saveVid() {
    if (!lastBlob) return;
    const file = new File([lastBlob], lastName, { type: lastBlob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(lastBlob); a.download = lastName; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }

  /* ---------- picture list ---------- */
  function guess(ph) {
    if (!ph.tid) { const tg = findTarget(ph.nm.target) || findTarget(ph.nm.guess) || findTarget(parseName(ph.fname).guess); if (tg) { ph.tid = norm(tg.id); ph.tsrc = 'name'; } }
    if (typeof ph.t !== 'number' || !isFinite(ph.t)) { const r = photoTime(ph); ph.t = r.t; ph.how = r.how; }
  }
  function fromPlan(ph) {
    if (ph.tid) return; const bl = planBlocks(); if (!bl.length) return;
    let best = null, bd = Infinity; bl.forEach(b => { const dd = ph.t < b.a ? b.a - ph.t : ph.t > b.b ? ph.t - b.b : 0; if (dd < bd) { bd = dd; best = b; } });
    if (best && bd < 3 * 3600000) { ph.tid = norm(best.id); ph.tsrc = 'plan'; }
  }
  async function addFiles(list) {
    const files = Array.from(list || []).filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|heic|webp)$/i.test(f.name));
    if (!files.length) return;
    if (!P.spot || !R) { await ready; if (!P.spot || !R) return; }
    go(2); $('ov').hidden = false; $('ov').textContent = 'Reading your pictures';
    for (const f of files) { if (P.photos.length >= MAXPH) break; const ph = await loadPhoto(f); if (ph) { guess(ph); P.photos.push(ph); } }
    if (!P.dateTouched && P.photos.length) { const nights = P.photos.map(p => nightOf(P.spot.tz, p.t)); const n0 = nights[0]; if (nights.every(n => n === n0) && n0 !== P.date) { P.date = n0; $('date').value = n0; $('planNote').hidden = false; $('planNote').textContent = `Set to the night of ${fmtDay(n0)} from your pictures.`; } }
    if (!P.photos.length) go(1);
    P.photos.forEach(fromPlan);
    changed();
  }
  function sortPhotos() { P.photos.sort((a, b) => a.t - b.t); }
  /* the real 3D flight for each picture: its stars matched to Gaia and placed at their measured distances */
  let deepRun = 0;
  async function prepDeep(onStep) {
    if (!window.NDEEP || !window.Model3D) return;
    const items = P.photos.filter(ph => BYKEY[ph.tid]);
    for (let i = 0; i < items.length; i++) {
      const ph = items[i], tg = BYKEY[ph.tid];
      try { await NDEEP.prep(ph, tg, lyOf(aboutOf(tg).dist)); } catch (e) {}
      if (onStep) onStep(i + 1, items.length);
    }
  }
  function changed() {
    const run = ++deepRun; setTimeout(() => prepDeep().then(() => { if (run === deepRun && R && !playing) poster(); }), 400);
    sortPhotos(); renderList(); if (R) { R.me.coat.color.set(P.coat); if (R.ship3) R.ship3.trim.color.set(P.coat); buildPlanes(); poster(); }
    clearTimeout(MUS.warm); MUS.warm = setTimeout(() => { if (!playing && P.music && TL && TL.segs.length) { buildTimeline(); musicFor(); } }, 1500); /* have the music ready before Play is tapped */
  }
  /* target picker: a sheet with a tap list, so no keyboard is needed. Search only filters it. */
  const PIX = (typeof devicePixelRatio === 'number' && devicePixelRatio > 1.4) ? 2 : 1;
  const HIPS = 'https://alasky.cds.unistra.fr/hips-image-services/hips2fits?hips=CDS%2FP%2FDSS2%2Fcolor';
  function picUrl(tg, px) { /* same picture the app shows, so its offline copy can be reused */
    const w = Math.round(px * PIX), fov = clamp((tg.maj || 12) / 60 * 1.7, 0.25, 4.5);
    return HIPS + '&width=' + w + '&height=' + w + '&fov=' + fov.toFixed(3) + '&projection=TAN&coordsys=icrs&ra=' + (+tg.ra).toFixed(4) + '&dec=' + (+tg.dec).toFixed(4) + '&format=jpg';
  }
  let SH = null;
  function openPick(ph) {
    const f = frameAt(ph.t), alt = tg => altAzOf(dirOf(f, tg)).alt;
    const plan = planBlocks().map(b => BYKEY[norm(b.id)]).filter(Boolean);
    const up = CAT.filter(t => !t.same && alt(t) > 5).sort((a, b) => (b.maj || 0) - (a.maj || 0) || (a.mag == null ? 9 : a.mag) - (b.mag == null ? 9 : b.mag));
    SH = { ph, f, alt, plan, up };
    const cv = $('shCv'), c = cv.getContext('2d'), k = Math.max(cv.width / ph.w, cv.height / ph.h); c.clearRect(0, 0, cv.width, cv.height); c.drawImage(ph.cv, (cv.width - ph.w * k) / 2, (cv.height - ph.h * k) / 2, ph.w * k, ph.h * k);
    $('shWhen').textContent = `Taken at ${fmtTime(ph.t, P.spot.tz)}`;
    $('shQ').value = ''; PADSET(false); fillPick();
    /* the picker is part of the page, not a layer on top of it. iPad Safari can refuse the keyboard
       for a text box inside a fixed layer in an embedded page, so nothing here is fixed or locked. */
    SH.back = ['s1', 's2', 's3'].find(id => !$(id).hidden) || 's2'; SH.y = window.scrollY;
    $(SH.back).hidden = true; $('sheet').hidden = false; window.scrollTo(0, 0);
  }
  function closePick() {
    $('sheet').hidden = true;
    if (SH) { $(SH.back).hidden = false; const y = SH.y; requestAnimationFrame(() => window.scrollTo(0, y)); }
    SH = null;
  }
  function pickRow(tg) {
    const a = SH.alt(tg), b = document.createElement('button'); b.type = 'button'; b.className = 'tg';
    const im = document.createElement('img'); im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.src = picUrl(tg, 56); im.onerror = () => { im.style.visibility = 'hidden'; };
    const tx = document.createElement('span'), n = document.createElement('b'), d = document.createElement('span');
    n.textContent = nameOf(tg); d.textContent = (nameOf(tg) !== tg.id ? tg.id + ' · ' : '') + (NICKSHOW[tg.id] ? NICKSHOW[tg.id] + ' · ' : '') + (a > 0 ? `${Math.round(a)}° up then` : 'below the horizon then');
    tx.append(n, d); b.append(im, tx);
    b.onclick = () => { SH.ph.tid = norm(tg.id); SH.ph.tsrc = 'you'; SH.ph.open = false; closePick(); changed(); };
    return b;
  }
  function fillPick() {
    const box = $('shList'), q = norm($('shQ').value); box.innerHTML = '';
    const group = (title, list) => { if (!list.length) return; const h = document.createElement('p'); h.className = 'lbl'; h.textContent = title; box.appendChild(h); list.forEach(t => box.appendChild(pickRow(t))); };
    if (!q) {
      group('In your plan for this night', SH.plan);
      group(`Up at ${fmtTime(SH.ph.t, P.spot.tz)}`, SH.up.filter(t => SH.plan.indexOf(t) < 0));
      return;
    }
    const qz = fz($('shQ').value), has = (txt) => norm(txt).indexOf(q) >= 0 || (qz && fz(txt).indexOf(qz) >= 0);
    const hit = t => norm(t.id).indexOf(q) === 0 || has(t.name) || norm(t.id + t.name).indexOf(q) >= 0 || norm(t.type).indexOf(q) === 0 || (NICK[t.id] || []).some(has);
    const all = CAT.filter(t => !t.same && hit(t)), upHits = all.filter(t => SH.alt(t) > 0), down = all.filter(t => SH.alt(t) <= 0);
    group('Matches', upHits.concat(down).slice(0, 40));
    if (!all.length) { const p = document.createElement('p'); p.className = 'muted'; p.textContent = 'Nothing matches. Try a number like M42 or NGC 7000, or a name like Veil or Witch\'s Broom.'; box.appendChild(p); }
  }
  function problem(ph) {
    const tgt = BYKEY[ph.tid];
    if (!tgt) return 'Which target is this?';
    if (altAzOf(dirOf(frameAt(ph.t), tgt)).alt < 0) return `Below the horizon at ${fmtTime(ph.t, P.spot.tz)}. Check the time.`;
    if (nightOf(P.spot.tz, ph.t) !== P.date) return 'From another night';
    return '';
  }
  function renderList() {
    const box = $('list'); box.innerHTML = '';
    const n = P.photos.length; $('countH').textContent = n === 1 ? '1 picture' : `${n} pictures`;
    P.photos.forEach(ph => {
      const row = document.createElement('div'); row.className = 'ph';
      const th = document.createElement('canvas'); th.width = 128; th.height = 128; const c = th.getContext('2d'), s = Math.max(128 / ph.w, 128 / ph.h); c.drawImage(ph.cv, (128 - ph.w * s) / 2, (128 - ph.h * s) / 2, ph.w * s, ph.h * s);
      const tgt = BYKEY[ph.tid], bad = problem(ph);
      const txt = document.createElement('div');
      const t1 = document.createElement('div'); t1.className = 't' + (tgt ? '' : ' ask'); t1.textContent = tgt ? (nameOf(tgt) !== tgt.id ? `${nameOf(tgt)} (${tgt.id})` : tgt.id) : 'Which target is this?';
      const t2 = document.createElement('div'); t2.className = 's';
      if (bad && tgt) { t2.style.color = 'var(--warn)'; t2.textContent = bad; }
      else { const b = [fmtTime(ph.t, P.spot.tz)]; if (ph.nm.frames) b.push(`${ph.nm.frames} frames`); t2.textContent = b.join(' · '); }
      txt.append(t1, t2);
      const fix = document.createElement('button'); fix.type = 'button'; fix.textContent = bad ? 'Fix' : 'Edit'; if (bad) fix.className = 'pri';
      const ed = document.createElement('div'); ed.className = 'ed'; ed.hidden = !(bad && tgt && ph.open !== false);
      fix.onclick = () => { if (!tgt) { openPick(ph); return; } ed.hidden = !ed.hidden; ph.open = !ed.hidden; };
      txt.onclick = () => openPick(ph); txt.style.cursor = 'pointer';
      const two = document.createElement('div'); two.className = 'two';
      const pk = document.createElement('button'); pk.type = 'button'; pk.className = 'tsel'; pk.textContent = tgt ? nameOf(tgt) : 'Pick the target'; pk.onclick = () => openPick(ph);
      const tm = document.createElement('input'); tm.type = 'time'; tm.value = hhmm(ph.t, P.spot.tz); tm.setAttribute('aria-label', 'Time');
      tm.onchange = () => { const m = /^(\d\d):(\d\d)/.exec(tm.value); if (!m) return; const [y, mo, d] = P.date.split('-').map(Number); let t = localToUtc(y, mo, d, +m[1], +m[2], P.spot.tz); if (+m[1] < 12) t += 86400000; ph.t = t; ph.how = 'you'; ph.open = true; changed(); };
      two.append(pk, tm);
      const note = document.createElement('input'); note.type = 'text'; note.placeholder = 'Add your own line (optional)'; note.value = ph.note; note.maxLength = 140; note.setAttribute('aria-label', 'Your own line');
      note.onchange = () => { ph.note = note.value.trim(); poster(); };
      const acts = document.createElement('div'); acts.className = 'acts';
      const del = document.createElement('button'); del.textContent = 'Remove picture'; del.onclick = () => { P.photos = P.photos.filter(x => x !== ph); if (!P.photos.length) { go(1); } changed(); };
      acts.append(del); ed.append(two, note, acts);
      row.append(th, txt, fix, ed); box.appendChild(row);
    });
  }
  function fillSpots() {
    const sel = $('spot'); sel.innerHTML = '';
    const mine = SPOTS.filter(s => s.mine), ex = SPOTS.filter(s => !s.mine);
    [['Your spots', mine], ['Examples', ex]].forEach(([lab, arr]) => { if (!arr.length) return; const g = document.createElement('optgroup'); g.label = lab; arr.forEach(s => { const o = document.createElement('option'); o.value = s.id; o.textContent = s.name; g.appendChild(o); }); sel.appendChild(g); });
    sel.value = P.spot.id;
  }
  function setSpot(id) {
    const s = SPOTS.find(x => x.id === id) || SPOTS[0]; const tzCh = !P.spot || P.spot.tz !== s.tz; P.spot = s;
    if (!P.date || tzCh) { P.date = nightOf(s.tz, Date.now()); $('date').value = P.date; }
    if (R) buildSkyline(s);
    planNote(); P.photos.forEach(ph => { const r = photoTime(ph); if (ph.how !== 'you') { ph.t = r.t; ph.how = r.how; } fromPlan(ph); }); changed();
  }
  function planNote() { const b = planBlocks(), el = $('planNote'); if (b.length) { el.hidden = false; el.textContent = `Your saved plan for this night has ${b.length} target${b.length > 1 ? 's' : ''}. Pictures without a target in the name get matched to it by time.`; } }
  function bindUi() {
    $('files').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
    $('files2').onchange = e => { addFiles(e.target.files); e.target.value = ''; };
    $('shX').onclick = closePick; $('shQ').oninput = () => { if (SH) fillPick(); };
    /* focus the box inside the tap itself, so the keyboard is allowed to open. No preventDefault, the tap stays a normal tap. */
    const sq = $('shQ');
    /* iPad Safari 15 has a known bug where a box inside an embedded page gets the cursor but no keyboard
       (WebKit bug 243480). Our own letter keys always work, and open by themselves when no keyboard shows up. */
    const pad = $('pad'), pb = $('padBtn');
    const ROWS = ['QWERTYUIOP', "ASDFGHJKL'", 'ZXCVBNM', '1234567890'];
    ROWS.forEach((r, i) => { const row = document.createElement('div'); row.className = 'r'; [...r].forEach(ch => { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = ch.toLowerCase(); b.textContent = ch; row.appendChild(b); }); if (i === 2) { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = 'del'; b.className = 'w'; b.textContent = '⌫'; b.setAttribute('aria-label', 'Delete'); row.appendChild(b); } pad.appendChild(row); });
    const last = document.createElement('div'); last.className = 'r';
    [['clr', 'Clear'], [' ', 'Space'], ['hide', 'Hide']].forEach(([k, t]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.k = k; b.className = 'w'; b.textContent = t; last.appendChild(b); });
    pad.appendChild(last);
    PADSET = on => { pad.hidden = !on; pb.setAttribute('aria-expanded', on ? 'true' : 'false'); pb.textContent = on ? 'Hide' : 'ABC'; };
    pb.onclick = () => PADSET(pad.hidden);
    pad.addEventListener('click', e => {
      const b = e.target.closest('button[data-k]'); if (!b) return; const k = b.dataset.k;
      if (k === 'hide') { PADSET(false); return; }
      sq.value = k === 'del' ? sq.value.slice(0, -1) : k === 'clr' ? '' : (sq.value + k).replace(/^\s+/, '');
      if (SH) fillPick();
    });
    const topVV = () => { try { return window.top.visualViewport || window.visualViewport; } catch (e) { return window.visualViewport; } };
    sq.addEventListener('focus', () => {
      if (!matchMedia('(pointer: coarse)').matches || !pad.hidden) return;
      const vv = topVV(); if (!vv) return; const h0 = vv.height;
      setTimeout(() => { if (document.activeElement === sq && pad.hidden && vv.height > h0 - 120) PADSET(true); }, 900);
    });
    sq.parentNode.addEventListener('click', e => { if (e.target === sq.parentNode) sq.focus(); });
    sq.addEventListener('keydown', e => { if (e.key === 'Enter') sq.blur(); });
    $('sheet').addEventListener('keydown', e => { if (e.key === 'Escape') closePick(); });
    $('restart').onclick = () => { if (playing) play(); P.photos = []; P.dateTouched = false; go(1); changed(); };
    $('edit').onclick = () => { go(2); poster(); };
    const rb = $('redBtn'), setRed = on => { document.documentElement.classList.toggle('red', on); rb.setAttribute('aria-pressed', on ? 'true' : 'false'); const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = on ? '#060000' : '#08090b'; };
    setRed(document.documentElement.classList.contains('red'));
    rb.onclick = () => { const on = !document.documentElement.classList.contains('red'); setRed(on); store.set('red', on); };
    const drop = $('drop');
    drop.addEventListener('dragover', e => { e.preventDefault(); });
    drop.addEventListener('drop', e => { e.preventDefault(); addFiles(e.dataTransfer.files); });
    $('spot').onchange = e => setSpot(e.target.value);
    $('date').onchange = e => { if (!e.target.value) return; P.date = e.target.value; P.dateTouched = true; $('planNote').hidden = true; planNote(); P.photos.forEach(fromPlan); changed(); };
    $('title').oninput = e => { P.title = e.target.value.trim(); clearTimeout(bindUi.tt); bindUi.tt = setTimeout(poster, 250); };
    const seg = (a, b, key, va, vb) => { const set = v => { P[key] = v; store.set(key, v); $(a).setAttribute('aria-pressed', v === va); $(b).setAttribute('aria-pressed', v === vb); poster(); }; $(a).onclick = () => set(va); $(b).onclick = () => set(vb); $(a).setAttribute('aria-pressed', P[key] === va); $(b).setAttribute('aria-pressed', P[key] === vb); };
    seg('paceN', 'paceS', 'pace', 1, 1.3);
    const sw = $('coats'); COATS.forEach(c => { const b = document.createElement('button'); b.style.background = c; b.setAttribute('aria-label', 'Jacket colour'); b.setAttribute('aria-pressed', c === P.coat); b.onclick = () => { P.coat = c; store.set('coat', c); sw.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); changed(); }; sw.appendChild(b); });
    $('vidPlay').onclick = () => { go(2); play(); };
    const mu = $('musicOn'); if (mu) { mu.checked = !!P.music; mu.onchange = () => { P.music = mu.checked; store.set('music', P.music); }; }
    document.addEventListener('visibilitychange', () => { if (offScreen()) { hush(); if (REC) REC.pause(); } else if (REC && !document.hidden) REC.resume(); });
    /* Sky Planner sends these when you switch to another of its tabs: the preview stops so it never runs ahead of its music */
    window.addEventListener('app:pause', () => { hush(); if (REC) REC.pause(); });
    window.addEventListener('app:resume', () => { if (REC) REC.resume(); });
    window.addEventListener('pagehide', hush); window.addEventListener('blur', () => setTimeout(() => { if (offScreen()) hush(); }, 50));
    window.addEventListener('resize', () => { if (offScreen()) hush(); });
    const vid = $('vid'); vid.addEventListener('play', () => watchOff(true)); vid.addEventListener('pause', () => { if (!playing) watchOff(false); }); vid.addEventListener('ended', () => { if (!playing) watchOff(false); });
    $('play').onclick = play; $('make').onclick = make; $('stop').onclick = () => { stopFlag = true; }; $('save').onclick = saveVid;
  }
  function fail(m) { $('ov').textContent = m; $('ov').hidden = false; const e = $('err'); e.textContent = m; e.hidden = false; }
  async function boot() {
    bindUi();
    try {
      const [cat, stars, ex] = await Promise.all([getJ('../catalog.json'), getJ('../stars.json'), getJ('../spots/index.json').catch(() => [])]);
      CAT = cat.targets; CAT.forEach(t => { BYKEY[norm(t.id)] = t; if (t.name) BYKEY[norm(t.name)] = BYKEY[norm(t.name)] || t; });
      STARS = stars;
      const mine = await idbSpots();
      SPOTS = mine.filter(s => s && s.mask && isFinite(s.lat)).sort((a, b) => String(a.name).localeCompare(String(b.name))).map(s => Object.assign({ mine: true }, s)).concat(ex);
      for (const u of ['../about.json', '../descriptions.json', '../targets.json']) { try { absorbAbout(await getJ(u)); } catch (e) {} }
    } catch (e) { fail('The sky data didn\'t load. Check the signal and reload.'); return; }
    if (!SPOTS.length) { fail('No spots found.'); return; }
    const want = store.main('spot', null); P.spot = SPOTS.find(s => s.id === want) || SPOTS[0];
    P.date = nightOf(P.spot.tz, Date.now()); $('date').value = P.date;
    fillSpots();
    try { buildScene(); } catch (e) { fail('This device couldn\'t start the 3D view.'); return; }
    buildSkyline(P.spot); planNote(); changed();
    if (/#test/.test(location.hash)) window.__nreel = { P, TL: () => (buildTimeline(), TL), show: t => renderFrame(t, out), stateAt, pickCodec };
    if (window.NREEL_TEST) window.NREEL_TEST({ P, R, TL: () => TL, renderFrame, addFiles, make, pickCodec, stateAt, buildTimeline, BYKEY, changed });
  }
  const ready = boot();
})();
