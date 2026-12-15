/* My Sky. Your own pictures, placed at their real direction and distance in a 3D map of space.
   Everything runs on the device. Pictures are read with a file picker and kept in this browser's
   own storage. Nothing is uploaded. */
(function () {
  'use strict';
  const T = window.THREE, D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const $ = id => document.getElementById(id);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
  const ease = k => { k = clamp(k, 0, 1); return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const TEST = /#test/.test(location.hash);

  /* Seestar S30 Pro telephoto field in degrees (160 mm, IMX585), same numbers the planner uses */
  const SEESTAR = { w: 3.99, h: 2.24 };
  /* Sun to galactic center, 8.178 kpc (GRAVITY Collaboration 2019) */
  const SUN_GC = 26700;

  const store = {
    get(k, d) { try { const v = JSON.parse(localStorage.getItem('mysky:' + k)); return v == null ? d : v; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('mysky:' + k, JSON.stringify(v)); } catch (e) {} }
  };

  const KIND = {
    galaxy: { name: 'Galaxy', css: '--k-galaxy', rgb: [1.0, 0.78, 0.42] },
    cluster: { name: 'Open cluster', css: '--k-cluster', rgb: [0.56, 0.78, 1.0] },
    globular: { name: 'Globular cluster', css: '--k-globular', rgb: [1.0, 0.84, 0.6] },
    emission: { name: 'Emission nebula', css: '--k-emission', rgb: [1.0, 0.42, 0.54] },
    planetary: { name: 'Planetary nebula', css: '--k-planetary', rgb: [0.37, 0.88, 0.78] },
    snr: { name: 'Supernova remnant', css: '--k-snr', rgb: [0.77, 0.55, 1.0] },
    reflection: { name: 'Reflection nebula', css: '--k-reflection', rgb: [0.44, 0.66, 1.0] },
    planet: { name: 'Planet', css: '--k-planet', rgb: [1.0, 0.72, 0.45] },
    moon: { name: 'Moon', css: '--k-moon', rgb: [0.86, 0.86, 0.8] }
  };
  const NEB = ['emission', 'planetary', 'snr', 'reflection'];
  const cssv = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim() || '#fff';
  const isRed = () => document.documentElement.classList.contains('red');

  /* ---------- light lite mode for older devices (iPad Mini 4 on Safari 15) ---------- */
  function guessLite() {
    const ua = navigator.userAgent, v = /Version\/(\d+)/.exec(ua);
    const oldSafari = /Safari/.test(ua) && !/Chrome|CriOS|FxiOS/.test(ua) && v && +v[1] < 16;
    return (navigator.hardwareConcurrency || 4) <= 2 || (navigator.deviceMemory && navigator.deviceMemory <= 2) || !!oldSafari;
  }
  let LITE = store.get('lite', null); if (LITE == null) LITE = guessLite();
  const COARSE = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches); /* a phone or tablet */

  /* ---------- the catalog ---------- */
  let CAT = [], BY = {}, ABOUT = {}, KINDTXT = {};
  const GM = [[-0.0548755604, -0.8734370902, -0.4838350155], [0.4941094279, -0.4448296300, 0.7469822445], [-0.8676661490, -0.1980763734, 0.4559837762]];
  /* equatorial J2000 to the map's frame: x toward the galactic center, y toward galactic north */
  function eqVec(ex, ey, ez) { const g = GM.map(r => r[0] * ex + r[1] * ey + r[2] * ez); return new T.Vector3(g[0], g[2], -g[1]); }
  function dirOf(ra, dec) { const a = ra * D2R, d = dec * D2R; return eqVec(Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)); }
  function northOf(ra, dec) { const a = ra * D2R, d = dec * D2R; return eqVec(-Math.sin(d) * Math.cos(a), -Math.sin(d) * Math.sin(a), Math.cos(d)); }

  /* "about 6,500 light years", "23 to 31 million light years, sources differ" */
  function parseDist(s) {
    if (!s) return null;
    const re = /(\d[\d,]*(?:\.\d+)?)(?:\s*(million|billion))?/gi; let m; const n = [];
    while ((m = re.exec(s))) n.push({ v: parseFloat(m[1].replace(/,/g, '')), u: (m[2] || '').toLowerCase() });
    if (!n.length) return null;
    const last = n.slice().reverse().find(x => x.u), mul = u => u === 'million' ? 1e6 : u === 'billion' ? 1e9 : 1;
    const vals = n.slice(0, 2).map(x => x.v * mul(x.u || (last ? last.u : ''))).filter(x => x > 0);
    if (!vals.length) return null;
    const lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    return { lo, hi, mid: (lo + hi) / 2, range: vals.length > 1 && hi > lo };
  }
  function lyShort(v) {
    if (v < 0.05) { const s = v * 31557600; return s < 120 ? +s.toPrecision(2) + ' light seconds' : s < 7200 ? Math.round(s / 60) + ' light minutes' : +(s / 3600).toPrecision(2) + ' light hours'; }
    if (v >= 1e9) return +(v / 1e9).toPrecision(2) + ' billion ly';
    if (v >= 1e6) return +(v / 1e6).toPrecision(v >= 1e8 ? 3 : 2) + ' million ly';
    return Math.round(v).toLocaleString('en-US') + ' ly';
  }
  /* small spans read in km or light minutes, so the Earth view makes sense */
  function spanWords(ly) {
    const km = ly * 9460730472580.8, lmin = ly * 525960;
    if (km < 2e7) return Math.round(km).toLocaleString('en-US') + ' km';
    if (lmin < 120) return Math.round(lmin) + ' light minutes';
    if (lmin < 60 * 48) return Math.round(lmin / 60) + ' light hours';
    if (ly < 0.5) return Math.round(ly * 365.25) + ' light days';
    return lyShort(ly).replace(' ly', ' light years');
  }
  function yearsWords(v) {
    if (v >= 1e9) return +(v / 1e9).toPrecision(2) + ' billion';
    if (v >= 1e6) return +(v / 1e6).toPrecision(v >= 1e8 ? 3 : 2) + ' million';
    return Math.round(v).toLocaleString('en-US');
  }
  async function getJ(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); }
  async function loadCatalog() {
    const [c, a] = await Promise.all([getJ('../catalog.json'), getJ('../about.json').catch(() => ({}))]);
    CAT = (c.targets || c).filter(t => KIND[t.kind]);
    if (a && a._ && a._.kinds) KINDTXT = a._.kinds;
    CAT.forEach(t => {
      const ab = a[t.id] || {}; ABOUT[t.id] = ab;
      t.key = norm(t.id); t.nkey = norm(t.name); t.dist = parseDist(ab.d);
      t.dir = dirOf(t.ra, t.dec); t.north = northOf(t.ra, t.dec);
      t.pos = t.dist ? t.dir.clone().multiplyScalar(t.dist.mid) : null;
      t.isM = /^M\d+$/.test(t.id); t.mnum = t.isM ? +t.id.slice(1) : 999;
      BY[t.key] = t;
    });
    addSolar();
    /* common names also find a target, but ids win. A few well known second names are searchable too */
    CAT.forEach(t => { if (t.nkey && !BY[t.nkey]) BY[t.nkey] = t; t.also = ALSO[t.key] || []; t.akey = t.also.map(norm).join('|'); t.also.forEach(a => { if (!BY[norm(a)]) BY[norm(a)] = t; }); });
  }
  /* the planets and the Moon move, so each one is placed where it was when you took your newest picture of it,
     from NASA JPL's orbit table (solar.js). Before you have a picture, it shows where it is now */
  const SOLAR_ORDER = ['Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'];
  const SOLAR_KM = { Moon: 3475, Mercury: 4879, Venus: 12104, Mars: 6779, Jupiter: 139822, Saturn: 116464, Uranus: 50724, Neptune: 49244 };
  function addSolar() {
    const SS = window.MySkySolar; if (!SS) return;
    SS.BODIES.forEach(b => {
      if (BY[norm(b.id)]) return;
      const t = { id: b.id, name: b.id, kind: b.kind, type: b.type, solar: true, mag: null };
      t.key = norm(t.id); t.nkey = t.key; t.isM = false; t.mnum = 999;
      ABOUT[t.id] = { s: 'About ' + SOLAR_KM[b.id].toLocaleString('en-US') + ' km across (NASA planetary fact sheet)' };
      CAT.push(t); BY[t.key] = t;
      solarPlace(t, null);
    });
  }
  function solarPlace(t, p) {
    const SS = window.MySkySolar; if (!SS) return;
    let ms = p && p.taken ? Date.parse(p.taken) : NaN; if (!isFinite(ms)) ms = p && p.added ? Date.parse(p.added) : Date.now(); if (!isFinite(ms)) ms = Date.now();
    const r = SS.at(t.id, ms); if (!r) return;
    const AUL = SS.AU_KM / SS.LY_KM;
    t.ra = r.ra; t.dec = r.dec; t.when = ms; t.km = r.km;
    t.dir = dirOf(t.ra, t.dec); t.north = northOf(t.ra, t.dec);
    t.dist = { lo: r.ly, hi: r.ly, mid: r.ly, range: false };
    if (t.id === 'Moon') { const en = SS.at('Mars', Date.now()).earth; t.pos = eqVec(en[0], en[1], en[2]).multiplyScalar(AUL).addScaledVector(t.dir, r.ly); } /* beside Earth as it is drawn now, in the direction you saw it */
    else t.pos = eqVec(r.helio[0], r.helio[1], r.helio[2]).multiplyScalar(AUL);
    const a = ABOUT[t.id]; if (a) { a.d = Math.round(r.km).toLocaleString('en-US') + ' km from Earth'; a.ds = p ? 'when you took this, from NASA JPL\'s orbit table' : 'right now, from NASA JPL\'s orbit table'; }
  }
  const ALSO = { NGC6960: ["Witch's Broom"], NGC6992: ['Network Nebula'], M45: ['Seven Sisters'], M17: ['Swan Nebula'], M16: ['Pillars of Creation'], M42: ['Great Orion Nebula'], M44: ['Praesepe'], M27: ['Apple Core Nebula'] };
  const label = t => t.name && norm(t.name) !== t.key ? t.name : t.id;
  /* the Caldwell list (Patrick Moore, Sky and Telescope, 1995), number by number, for Seestar names like "C 34".
     Only the first object is kept where Caldwell lists a pair. "-" means no catalog number. */
  const CALDWELL = ('NGC 188,NGC 40,NGC 4236,NGC 7023,IC 342,NGC 6543,NGC 2403,NGC 559,Sh2 155,NGC 663,NGC 7635,NGC 6946,NGC 457,NGC 869,NGC 6826,NGC 7243,NGC 147,NGC 185,IC 5146,NGC 7000,' +
    'NGC 4449,NGC 7662,NGC 891,NGC 1275,NGC 2419,NGC 4244,NGC 6888,NGC 752,NGC 5005,NGC 7331,IC 405,NGC 4631,NGC 6992,NGC 6960,NGC 4889,NGC 4559,NGC 6885,NGC 4565,NGC 2392,NGC 3626,' +
    'Mel 25,NGC 7006,NGC 7814,NGC 7479,NGC 5248,NGC 2261,NGC 6934,NGC 2775,NGC 2237,NGC 2244,IC 1613,NGC 4697,NGC 3115,NGC 2506,NGC 7009,NGC 246,NGC 6822,NGC 2360,NGC 3242,NGC 4038,' +
    'NGC 4039,NGC 247,NGC 7293,NGC 2362,NGC 253,NGC 5694,NGC 1097,NGC 6729,NGC 6302,NGC 300,NGC 2477,NGC 55,NGC 1851,NGC 3132,NGC 6124,NGC 6231,NGC 5128,NGC 6541,NGC 3201,NGC 5139,' +
    'NGC 6352,NGC 6193,NGC 4945,NGC 5286,IC 2391,NGC 6397,NGC 1261,NGC 5823,NGC 6087,NGC 2867,NGC 3532,NGC 3372,NGC 6752,NGC 4755,NGC 6025,NGC 2516,NGC 3766,NGC 4609,-,IC 2944,' +
    'NGC 6744,IC 2602,NGC 2070,NGC 362,NGC 4833,NGC 104,NGC 6101,NGC 4372,NGC 3195').split(',');
  function findTarget(s) {
    if (!s) return null;
    const k = norm(s); if (BY[k]) return BY[k];
    const m = /^(M|NGC|IC|CR|SH2|MEL)0*(\d+)$/.exec(k); if (m && BY[m[1] + m[2]]) return BY[m[1] + m[2]];
    const c = /^(?:C|CALDWELL)0*(\d{1,3})$/.exec(k); if (c && +c[1] >= 1 && +c[1] <= 109 && CALDWELL[+c[1] - 1] !== '-') return findTarget(CALDWELL[+c[1] - 1]);
    return null;
  }

  /* ---------- pictures on this device (IndexedDB) ---------- */
  /* the big picture bytes live in their own store and load only when a picture is shown big,
     so opening My Sky reads small records, not every photo in full */
  const DB = {
    db: null,
    open() {
      return new Promise((ok, no) => {
        let r; try { r = indexedDB.open('mysky', 2); } catch (e) { no(e); return; }
        r.onupgradeneeded = e => {
          const d = r.result, t = r.transaction;
          if (!d.objectStoreNames.contains('pics')) d.createObjectStore('pics', { keyPath: 'id' });
          if (!d.objectStoreNames.contains('full')) d.createObjectStore('full', { keyPath: 'id' });
          if (e.oldVersion >= 1) { /* one time: move the full pictures saved before this into their own store. It all happens or none of it does */
            const ps = t.objectStore('pics'), fs = t.objectStore('full');
            ps.openCursor().onsuccess = ev => { const c = ev.target.result; if (!c) return; const v = c.value; if (v.full) { fs.put({ id: v.id, b: v.full }); delete v.full; c.update(v); } c.continue(); };
          }
        };
        r.onblocked = () => { try { toast('Close any other My Sky tab so it can finish updating', 6000); } catch (e) {} };
        r.onsuccess = () => { this.db = r.result; this.db.onversionchange = () => this.db.close(); ok(); };
        r.onerror = () => no(r.error);
      });
    },
    tx(names, mode, fn) {
      return new Promise((ok, no) => {
        const t = this.db.transaction(names, mode); let out;
        const q = fn(t); if (q) q.onsuccess = () => { out = q.result; };
        t.oncomplete = () => ok(out); t.onerror = () => no(t.error); t.onabort = () => no(t.error);
      });
    },
    all() { return this.tx(['pics'], 'readonly', t => t.objectStore('pics').getAll()); },
    full(id) { return this.tx(['full'], 'readonly', t => t.objectStore('full').get(id)).then(r => r ? r.b : null); },
    async put(o) {
      const b = o.full, rec = Object.assign({}, o); delete rec.full;
      await this.tx(['pics', 'full'], 'readwrite', t => { if (b) t.objectStore('full').put({ id: o.id, b }); t.objectStore('pics').put(rec); });
      if (b && o.full === b) delete o.full; /* saved, so the bytes leave memory */
    },
    del(id) { return this.tx(['pics', 'full'], 'readwrite', t => { t.objectStore('full').delete(id); t.objectStore('pics').delete(id); }); },
    clear() { return this.tx(['pics', 'full'], 'readwrite', t => { t.objectStore('full').clear(); t.objectStore('pics').clear(); }); }
  };
  let PICS = []; /* records without the big bytes kept small: we keep everything, pictures are a few hundred KB each */
  const urls = new Map();
  function urlOf(p, which) {
    const k = p.id + ':' + which; if (urls.has(k)) return urls.get(k);
    if (!p[which]) return '';
    const u = URL.createObjectURL(new Blob([p[which]], { type: 'image/jpeg' })); urls.set(k, u); return u;
  }
  /* a full picture's address, read from the device when it is needed. Only the last few stay ready */
  const fulls = [];
  async function fullUrl(p) {
    const k = p.id + ':full'; if (urls.has(k)) return urls.get(k);
    const b = p.full || await DB.full(p.id).catch(() => null); if (!b) return null;
    if (urls.has(k)) return urls.get(k);
    const u = URL.createObjectURL(new Blob([b], { type: 'image/jpeg' })); urls.set(k, u); fulls.push(k);
    while (fulls.length > 12) { const o = fulls.shift(); if (urls.has(o)) { URL.revokeObjectURL(urls.get(o)); urls.delete(o); } }
    return u;
  }
  /* a panel shows the small picture at once and swaps in the full one when it is read */
  function fillFull(root) { root.querySelectorAll('img[data-full]').forEach(im => { const p = PICS.find(x => x.id === im.dataset.full); if (p) fullUrl(p).then(u => { if (u && im.isConnected) im.src = u; }); }); }
  function dropUrls(p) { ['full', 'thumb'].forEach(w => { const k = p.id + ':' + w; if (urls.has(k)) { URL.revokeObjectURL(urls.get(k)); urls.delete(k); } }); }

  /* ---------- reading picture files (same reading rules as Night Reel) ---------- */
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
    try {
      const le = v.getUint16(t) === 0x4949, u16 = o => v.getUint16(t + o, le), u32 = o => v.getUint32(t + o, le);
      const str = (o, n) => { let s = ''; for (let i = 0; i < n; i++) { const c = v.getUint8(t + o + i); if (!c) break; s += String.fromCharCode(c); } return s; };
      const ifd = (o, cb) => { if (!o || t + o + 2 > v.byteLength) return; const n = u16(o); for (let i = 0; i < n; i++) { const e = o + 2 + i * 12; if (t + e + 12 > v.byteLength) return; const tag = u16(e), type = u16(e + 2), cnt = u32(e + 4), vo = cnt * ([0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8][type] || 1) > 4 ? u32(e + 8) : e + 8; cb(tag, type, cnt, vo); } };
      let ex = 0;
      ifd(u32(4), (tag, type, cnt, vo) => { if (tag === 0x8769) ex = u32(vo); if (tag === 0x0132) out.dt0 = str(vo, cnt); });
      ifd(ex, (tag, type, cnt, vo) => { if (tag === 0x9003) out.dt = str(vo, cnt); });
    } catch (e) {}
  }
  /* Seestar names look like Stacked_210_M 42_10.0s_IRCUT_20261215-214233.jpg */
  function parseName(n) {
    const b = String(n || '').replace(/\.[a-z0-9]+$/i, '').replace(/_thn$/i, ''), o = {};
    const m = /(?:^|[^A-Za-z])(?:Stacked_(\d+)_|Light_|DSO_Stacked_(\d+)_)(.+?)_(\d+(?:\.\d+)?)s_([A-Za-z0-9]+)_(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)/.exec(b);
    if (m) {
      o.frames = +(m[1] || m[2]) || null; o.target = m[3]; o.exp = +m[4]; o.filter = m[5];
      o.taken = m[6] + '-' + m[7] + '-' + m[8] + 'T' + m[9] + ':' + m[10]; if (isNaN(new Date(o.taken + ':00Z'))) o.taken = null;
    }
    const t = /(?:^|[^A-Za-z0-9])(M|NGC|IC|Cr|CR|Sh2|SH2|Mel|C)[ _-]?(\d{1,4})(?![0-9])/.exec(o.target || b);
    if (t) o.guess = t[1] + ' ' + t[2];
    else if (o.target) o.guess = o.target;
    return o;
  }
  /* a name the phone or a photo app made up, like 84CDAF0A-BC17-... or IMG_1234, says nothing about the target.
     Letters and numbers in it can look like a catalog number by chance, so it is not read for one */
  const madeUpName = n => /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}/i.test(n) || /^(IMG|DSC|DSCF|PXL|Photo|image|Screenshot)[_ -]?\d/i.test(n);
  function targetFromName(fname) {
    const nm = parseName(fname);
    if (!nm.target && madeUpName(String(fname || ''))) return null;
    return findTarget(nm.guess) || findTarget(nm.target);
  }
  /* the words the Seestar app prints on the picture come first. Reading stops at the first piece that names a target */
  let ocrUsers = 0;
  async function markOf(src, w, h) {
    const S = window.MySkySort; if (!S) return null;
    let r = null; try { r = await S.readMark(src, w, h, t => S.targetsIn(t, findTarget, CAT)); } catch (e) { r = null; }
    if (!r) return null;
    return { hits: r.hits || [], unsure: !!r.unsure, date: S.dateIn(r.text) };
  }
  function canvasBlob(c, q) { return new Promise(ok => { if (c.toBlob) c.toBlob(b => ok(b), 'image/jpeg', q); else { const d = c.toDataURL('image/jpeg', q); fetch(d).then(r => r.blob()).then(ok); } }); }
  function loadImg(src) { return new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; }); }
  /* opts.buf the file's bytes, opts.read true to read the words the Seestar app prints when the name doesn't say */
  async function readFile(file, opts) {
    opts = opts || {};
    const buf = opts.buf || await file.arrayBuffer().catch(() => null);
    const u = URL.createObjectURL(file), img = await loadImg(u); URL.revokeObjectURL(u);
    if (!img || !img.naturalWidth) return null;
    const W = img.naturalWidth, H = img.naturalHeight, sc = Math.min(1, 2048 / Math.max(W, H));
    const c = document.createElement('canvas'); c.width = Math.round(W * sc); c.height = Math.round(H * sc);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const full = await canvasBlob(c, 0.9);
    const s = Math.min(W, H), t = document.createElement('canvas'); t.width = t.height = 256;
    t.getContext('2d').drawImage(img, (W - s) / 2, (H - s) / 2, s, s, 0, 0, 256, 256);
    const thumb = await canvasBlob(t, 0.85); t.width = 0;
    const ex = buf ? readExif(buf) : {}, nm = parseName(file.name);
    let taken = nm.taken || null, how = taken ? 'name' : '';
    const em = /^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/.exec(ex.dt || ex.dt0 || '');
    if (!taken && em) { taken = em[1] + '-' + em[2] + '-' + em[3] + 'T' + em[4] + ':' + em[5]; how = 'photo'; }
    const fileT = targetFromName(file.name);
    let tg = null, by = '', readOk = !opts.read;
    const S = window.MySkySort;
    const sg = S ? S.sig(c, c.width, c.height) : null;
    let pts = null; try { pts = window.Model3D ? Model3D.points(c, 40) : null; } catch (e) { pts = null; }
    if (opts.read) {
      const mk = await markOf(c, c.width, c.height);
      if (mk) {
        readOk = true;
        if (mk.hits.length === 1 && !mk.unsure) { tg = mk.hits[0]; by = 'mark'; }
        else if (mk.hits.length) { opts.hits = mk.hits; if (fileT && mk.hits.includes(fileT)) { tg = fileT; by = 'mark'; } }
        if (!taken && mk.date) { taken = mk.date; how = 'mark'; }
      }
    }
    if (!tg && fileT && !opts.hits) { tg = fileT; by = 'name'; } /* no printed name could be read: the file name, when it is a real one */
    c.width = 0;
    return {
      id: newId(), fname: file.name, size: file.size,
      tid: tg ? tg.id : null, by, guess: opts.hits && opts.hits.length ? opts.hits.map(x => x.id).join(' or ') : (madeUpName(file.name) ? '' : nm.guess || ''), hits: opts.hits && opts.hits.length ? opts.hits.map(x => x.id) : null, idv: readOk ? NAMES_V : 0, taken, how,
      frames: nm.frames || null, exp: nm.exp || null, filter: nm.filter || '',
      w: Math.round(W * sc), h: Math.round(H * sc), rot: 0, added: new Date().toISOString(), sig: sg, pts, sha: opts.sha || null,
      full: await full.arrayBuffer(), thumb: await thumb.arrayBuffer()
    };
  }

  /* ---------- what's in your sky ---------- */
  function mine() {
    const g = {};
    PICS.forEach(p => { if (p.tid && BY[norm(p.tid)]) (g[p.tid] = g[p.tid] || []).push(p); });
    Object.values(g).forEach(a => a.sort((x, y) => (y.pin ? 1 : 0) - (x.pin ? 1 : 0) || String(y.taken || y.added).localeCompare(String(x.taken || x.added))));
    return g;
  }
  let MINE = {};
  const nightOf = s => { if (!s) return null; const d = new Date(s + ':00Z'); if (isNaN(d)) return null; if (+s.slice(11, 13) < 12) d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); };

  /* ---------- paths ---------- */
  const TIERS = [
    { lo: 0, hi: 1e3, name: 'Under 1,000 ly', hint: 'The Sun\'s neighborhood' },
    { lo: 1e3, hi: 1e4, name: '1,000 to 10,000 ly', hint: 'Our spiral arm and the next' },
    { lo: 1e4, hi: 1e5, name: '10,000 to 100,000 ly', hint: 'Across the Milky Way and its halo' },
    { lo: 1e5, hi: 1e7, name: '100,000 to 10 million ly', hint: 'The Local Group' },
    { lo: 1e7, hi: 1e8, name: '10 to 100 million ly', hint: 'Galaxies beyond our group' },
    { lo: 1e8, hi: Infinity, name: 'Over 100 million ly', hint: 'Light that left while dinosaurs were alive' }
  ];
  const tierOf = t => t.dist && !t.solar ? TIERS.findIndex(x => t.dist.mid >= x.lo && t.dist.mid < x.hi) : -1;
  const PATHS = [
    { id: 'ladder', name: 'Light ladder', blurb: 'One target in every ring, from the Sun\'s backyard out to the deepest light in the catalog.', tiers: true },
    { id: 'nebula', name: 'Nebula hunter', blurb: 'Catch one of each kind of glowing cloud: a star nursery, a dying star\'s shell, a supernova wreck and a dusty mirror.', kinds: NEB },
    { id: 'local', name: 'Local Group', blurb: 'Our galaxy\'s nearest big neighbors. Andromeda, its two little companions, and the Triangulum Galaxy.', ids: ['M31', 'M32', 'M110', 'M33'] },
    { id: 'veil', name: 'Cygnus Loop', blurb: 'The three bright pieces of the Veil, all one bubble from a star that blew up thousands of years ago.', ids: ['NGC 6960', 'NGC 6992', 'NGC 6995'] },
    { id: 'leo', name: 'Leo Triplet', blurb: 'Three spirals in one Seestar frame, about 35 million light years out.', ids: ['M65', 'M66', 'NGC 3628'] },
    { id: 'clusters', name: 'Cluster collector', blurb: 'Five open clusters and five globular clusters. Young families of stars and ancient swarms.', count: { cluster: 5, globular: 5 } },
    { id: 'messier', name: 'Messier list', blurb: 'Every Messier object in the Sky Planner catalog. A lifetime path.', messier: true }
  ];
  function pathState(p) {
    const have = id => !!MINE[id];
    if (p.tiers) {
      const steps = TIERS.map((tr, i) => {
        const got = Object.keys(MINE).map(id => BY[norm(id)]).filter(t => tierOf(t) === i).sort((a, b) => a.dist.mid - b.dist.mid);
        const sug = CAT.filter(t => tierOf(t) === i && !have(t.id)).sort((a, b) => a.mag - b.mag).slice(0, 3);
        return { title: tr.name, sub: got.length ? 'Done with ' + label(got[0]) : tr.hint + '. Try ' + sug.map(label).join(', '), done: !!got.length, t: got[0] || null, ghosts: got.length ? [] : sug };
      });
      return { steps, done: steps.filter(s => s.done).length, total: steps.length };
    }
    if (p.kinds) {
      const steps = p.kinds.map(k => {
        const got = Object.keys(MINE).map(id => BY[norm(id)]).filter(t => t.kind === k);
        const sug = CAT.filter(t => t.kind === k && !have(t.id)).sort((a, b) => (a.mag == null ? 99 : a.mag) - (b.mag == null ? 99 : b.mag)).slice(0, 3);
        return { title: KIND[k].name, sub: got.length ? 'Done with ' + label(got[0]) : 'Try ' + sug.map(label).join(', '), done: !!got.length, t: got[0] || null, ghosts: got.length ? [] : sug };
      });
      return { steps, done: steps.filter(s => s.done).length, total: steps.length };
    }
    if (p.count) {
      const steps = []; let done = 0, total = 0;
      Object.keys(p.count).forEach(k => {
        const n = p.count[k], got = Object.keys(MINE).map(id => BY[norm(id)]).filter(t => t.kind === k);
        const sug = CAT.filter(t => t.kind === k && !have(t.id)).sort((a, b) => a.mag - b.mag);
        for (let i = 0; i < n; i++) {
          const t = got[i]; total++; if (t) done++;
          steps.push({ title: KIND[k].name + ' ' + (i + 1), sub: t ? label(t) : 'Not yet', done: !!t, t: t || null, ghosts: t ? [] : (sug[i - got.length] ? [sug[i - got.length]] : []) });
        }
      });
      return { steps, done, total };
    }
    const ids = p.messier ? CAT.filter(t => t.isM).sort((a, b) => a.mnum - b.mnum).map(t => t.id) : p.ids;
    const steps = ids.filter(id => BY[norm(id)]).map(id => { const t = BY[norm(id)]; return { title: label(t), sub: t.id !== label(t) ? t.id + ', ' + KIND[t.kind].name.toLowerCase() : KIND[t.kind].name, done: have(t.id), t, ghosts: have(t.id) ? [] : [t] }; });
    return { steps, done: steps.filter(s => s.done).length, total: steps.length };
  }

  /* ---------- badges ---------- */
  const BADGES = [
    { id: 'first', name: 'First light', how: 'Place your first picture', icon: 'spark', test: s => s.n >= 1 },
    { id: 'galaxy', name: 'Island universe', how: 'Shoot your first galaxy', icon: 'spiral', test: s => s.kinds.galaxy },
    { id: 'nebula', name: 'Cloud catcher', how: 'Shoot your first nebula', icon: 'cloud', test: s => NEB.some(k => s.kinds[k]) },
    { id: 'globular', name: 'Ancient swarm', how: 'Shoot your first globular cluster', icon: 'ball', test: s => s.kinds.globular },
    { id: 'n10', name: 'Ten in the sky', how: 'Place 10 different targets', icon: 'n10', test: s => s.n >= 10 },
    { id: 'n25', name: 'Quarter century', how: 'Place 25 different targets', icon: 'n25', test: s => s.n >= 25 },
    { id: 'n50', name: 'Fifty', how: 'Place 50 different targets', icon: 'n50', test: s => s.n >= 50 },
    { id: 'n100', name: 'The hundred', how: 'Place 100 different targets', icon: 'n100', test: s => s.n >= 100 },
    { id: 'near', name: 'Next door', how: 'Shoot something closer than 1,000 light years', icon: 'home', test: s => s.near < 1000 },
    { id: 'deep', name: 'Deep time', how: 'Catch light that left its galaxy over 10 million years ago', icon: 'clock', test: s => s.far >= 1e7 },
    { id: 'ancient', name: 'Dinosaur light', how: 'Catch light that set out over 100 million years ago', icon: 'fossil', test: s => s.far >= 1e8 },
    { id: 'halo', name: 'Halo walker', how: 'Shoot a globular cluster more than 50,000 light years away', icon: 'ball', test: s => s.haloFar },
    { id: 'marathon', name: 'Marathon night', how: 'Shoot 5 different targets in one night', icon: 'moon', test: s => s.bestNight >= 5 },
    { id: 'owl', name: 'Night owl', how: 'Take a picture between 2 and 5 am', icon: 'owl', test: s => s.owl },
    { id: 'revisit', name: 'Old friend', how: 'Shoot the same target on two different nights', icon: 'repeat', test: s => s.revisit },
    { id: 'patience', name: 'Patience', how: 'Stack 300 or more frames in one picture', icon: 'stack', test: s => s.maxFrames >= 300 },
    { id: 'm10', name: 'Messier 10', how: 'Shoot 10 Messier objects', icon: 'm', test: s => s.messier >= 10 },
    { id: 'm50', name: 'Messier 50', how: 'Shoot 50 Messier objects', icon: 'm', test: s => s.messier >= 50 },
    { id: 'p-ladder', name: 'Light ladder', how: 'Finish the Light ladder path', icon: 'ladder', path: 'ladder' },
    { id: 'p-nebula', name: 'Nebula hunter', how: 'Finish the Nebula hunter path', icon: 'cloud', path: 'nebula' },
    { id: 'p-local', name: 'Local Group', how: 'Finish the Local Group path', icon: 'spiral', path: 'local' },
    { id: 'p-veil', name: 'Cygnus Loop', how: 'Finish the Cygnus Loop path', icon: 'loop', path: 'veil' },
    { id: 'p-leo', name: 'Leo Triplet', how: 'Finish the Leo Triplet path', icon: 'trio', path: 'leo' },
    { id: 'p-clusters', name: 'Cluster collector', how: 'Finish the Cluster collector path', icon: 'ball', path: 'clusters' },
    { id: 'p-messier', name: 'Messier master', how: 'Finish the whole Messier list', icon: 'm', path: 'messier' }
  ];
  function sums() {
    const ids = Object.keys(MINE), ts = ids.map(id => BY[norm(id)]), s = { n: ids.length, kinds: {}, near: Infinity, far: 0, farT: null, haloFar: false, bestNight: 0, owl: false, revisit: false, maxFrames: 0, messier: 0 };
    ts.forEach(t => {
      s.kinds[t.kind] = (s.kinds[t.kind] || 0) + 1; if (t.isM) s.messier++;
      if (t.dist) { if (t.dist.lo < s.near) s.near = t.dist.lo; if (t.dist.mid > s.far) { s.far = t.dist.mid; s.farT = t; } if (t.kind === 'globular' && t.dist.mid > 5e4) s.haloFar = true; }
    });
    const nights = {};
    ids.forEach(id => {
      const ns = new Set();
      MINE[id].forEach(p => {
        if (p.frames > s.maxFrames) s.maxFrames = p.frames;
        if (p.taken) { const h = +p.taken.slice(11, 13); if (h >= 2 && h < 5) s.owl = true; const n = nightOf(p.taken); ns.add(n); (nights[n] = nights[n] || new Set()).add(id); }
      });
      if (ns.size >= 2) s.revisit = true;
    });
    Object.values(nights).forEach(x => { if (x.size > s.bestNight) s.bestNight = x.size; });
    return s;
  }
  function earnedNow() {
    const s = sums(), out = {};
    BADGES.forEach(b => {
      if (b.path) { const st = pathState(PATHS.find(p => p.id === b.path)); if (st.total && st.done >= st.total) out[b.id] = 1; }
      else if (b.test(s)) out[b.id] = 1;
    });
    return { s, out };
  }
  const RANKS = [[0, 'Stargazer'], [1, 'Observer'], [5, 'Explorer'], [10, 'Voyager'], [25, 'Navigator'], [50, 'Pathfinder'], [100, 'Star admiral'], [150, 'Keeper of the catalog']];

  /* medals are drawn, not loaded, so they work offline and in red light */
  let mid = 0;
  function medal(icon, on) {
    const i = ++mid, g1 = on ? cssv('--gold1') : '#5a5f68', g2 = on ? cssv('--gold2') : '#2c3036';
    const ink = on ? '#3a2405' : '#1a1c20', red = isRed();
    const P = {
      spark: '<path d="M32 16l3.5 11 11 3.5-11 3.5L32 45l-3.5-11-11-3.5 11-3.5z"/>',
      spiral: '<path d="M32 32c0-3 4-4 6-2 3 3 1 9-4 10-7 2-12-4-11-10 2-8 11-12 18-8" fill="none" stroke-width="3.2" stroke-linecap="round"/>',
      cloud: '<path d="M22 40c-5 0-7-6-3-9-1-6 7-9 10-5 2-5 11-5 12 2 6 0 7 9 1 12z"/>',
      ball: '<circle cx="32" cy="32" r="9"/><circle cx="20" cy="26" r="2"/><circle cx="44" cy="24" r="2"/><circle cx="43" cy="40" r="2"/><circle cx="22" cy="41" r="2"/>',
      n10: '<text x="32" y="39" text-anchor="middle" font-size="18" font-weight="800" font-family="system-ui">10</text>',
      n25: '<text x="32" y="39" text-anchor="middle" font-size="18" font-weight="800" font-family="system-ui">25</text>',
      n50: '<text x="32" y="39" text-anchor="middle" font-size="18" font-weight="800" font-family="system-ui">50</text>',
      n100: '<text x="32" y="38" text-anchor="middle" font-size="15" font-weight="800" font-family="system-ui">100</text>',
      home: '<path d="M20 33l12-11 12 11v11H20z"/>',
      clock: '<circle cx="32" cy="32" r="11" fill="none" stroke-width="3"/><path d="M32 25v8l5 3" fill="none" stroke-width="3" stroke-linecap="round"/>',
      fossil: '<path d="M24 42c-2-8 3-17 12-17 5 0 8 4 8 8 0 3-2 5-5 5s-4-2-4-4" fill="none" stroke-width="3" stroke-linecap="round"/><circle cx="23" cy="43" r="2.5"/>',
      moon: '<path d="M38 22a11 11 0 1 0 4 18 9 9 0 0 1-4-18z"/>',
      owl: '<circle cx="27" cy="32" r="4.5"/><circle cx="37" cy="32" r="4.5"/><path d="M22 24l5 3M42 24l-5 3M32 37l-2 4h4z"/>',
      repeat: '<path d="M22 30a10 10 0 0 1 18-5M42 34a10 10 0 0 1-18 5" fill="none" stroke-width="3" stroke-linecap="round"/><path d="M41 20v6h-6M23 44v-6h6" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
      stack: '<path d="M32 20l12 6-12 6-12-6zM20 32l12 6 12-6M20 38l12 6 12-6" fill="none" stroke-width="2.6" stroke-linejoin="round"/>',
      m: '<text x="32" y="40" text-anchor="middle" font-size="22" font-weight="800" font-family="Georgia,serif">M</text>',
      ladder: '<path d="M26 20v24M38 20v24M26 26h12M26 32h12M26 38h12" fill="none" stroke-width="3" stroke-linecap="round"/>',
      loop: '<circle cx="32" cy="32" r="10" fill="none" stroke-width="3.5" stroke-dasharray="14 4"/>',
      trio: '<circle cx="25" cy="27" r="4"/><circle cx="39" cy="27" r="4"/><circle cx="32" cy="40" r="4"/>'
    }[icon] || '';
    return `<defs><radialGradient id="mg${i}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="${g1}"/><stop offset="1" stop-color="${g2}"/></radialGradient></defs>` +
      `<circle cx="32" cy="32" r="29" fill="url(#mg${i})"/><circle cx="32" cy="32" r="24.5" fill="none" stroke="${red ? '#120000' : ink}" stroke-opacity=".35" stroke-width="1.5"/>` +
      `<g fill="${ink}" stroke="${ink}" stroke-width="0" fill-opacity=".85" stroke-opacity=".85">${P}</g>`;
  }

  /* ---------- the 3D scene ---------- */
  let R = null, EARTH = null; const EARTH_N = { x: 0, y: 0, z: 0 };
  const cam = { F: new T.Vector3(), r: 120000, rT: 120000, yaw: 0.9, pitch: 0.75, fly: null, idle: 0, touched: false, roll: 0, vy: 0, vp: 0 };
  const sel = { id: null, path: store.get('path', null) };

  function softDot() {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64); const t = new T.CanvasTexture(c); return t;
  }
  function ringTex() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.strokeStyle = '#fff'; g.lineWidth = 5; g.setLineDash([12, 9]); g.beginPath(); g.arc(64, 64, 52, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]); g.fillStyle = 'rgba(255,255,255,.9)'; g.font = '800 46px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', 64, 68);
    const t = new T.CanvasTexture(c); return t;
  }

  function initGL() {
    const host = $('stage');
    let renderer;
    try { renderer = new T.WebGLRenderer({ antialias: !LITE, alpha: false, powerPreference: LITE ? 'low-power' : 'high-performance' }); }
    catch (e) { const d = document.createElement('div'); d.className = 'nogl'; d.id = 'flat'; host.insertBefore(d, host.firstChild); return false; }
    const prMax = LITE ? 1 : Math.min(window.devicePixelRatio || 1, 2), prKept = +store.get('pr', 0);
    renderer.setPixelRatio(prKept > 0 && prKept < prMax ? prKept : prMax);
    renderer.setClearColor(0x000000, 0); renderer.autoClear = false;
    host.insertBefore(renderer.domElement, host.firstChild);
    const vig = document.createElement('div'); vig.className = 'vig'; host.insertBefore(vig, renderer.domElement.nextSibling);
    const scene = new T.Scene(), bg = new T.Scene();
    const camera = new T.PerspectiveCamera(55, 1, 1, 1e12), bgCam = new T.PerspectiveCamera(55, 1, 0.1, 10);
    R = { renderer, scene, bg, camera, bgCam, dot: softDot(), ring: ringTex(), objs: {}, big: new Map(), loading: false, px: 1, fov: 55 };
    buildStars(); buildGalaxy(); buildRings(); buildHome(); buildDust();
    resize(); addEventListener('resize', resize);
    EARTH = window.MySkyEarth && window.NSKY ? window.MySkyEarth : null;
    { const n = eqVec(0, 0, 1); EARTH_N.x = n.x; EARTH_N.y = n.y; EARTH_N.z = n.z; }
    if (EARTH) {
      try {
        EARTH.init({ T, renderer, scene, eqVec, dot: R.dot, lite: LITE, px: () => R.px, toast, label, fieldOf, urlOf: (p, w) => w === 'full' ? fullUrl(p) : urlOf(p, w), stars: starsJ,
          targets: () => Object.keys(MINE).map(id => ({ t: BY[norm(id)], p: MINE[id][0] })).filter(x => x.t && isFinite(x.t.ra)),
          onPick: id => openTarget(id), onExit: () => leaveEarth() });
      } catch (e) { EARTH = null; }
    }
    return true;
  }
  function resize() {
    if (!R) return;
    const el = $('stage'), w = el.clientWidth, h = el.clientHeight;
    R.renderer.setSize(w, h, false); R.camera.aspect = R.bgCam.aspect = w / Math.max(1, h);
    R.camera.updateProjectionMatrix(); R.bgCam.updateProjectionMatrix();
    R.w = w; R.h = h; R.px = h / (2 * Math.tan(R.camera.fov * D2R / 2)); /* pixels per unit at distance 1 */
    if (R.galaxy) R.galaxy.material.uniforms.uScale.value = R.px * R.renderer.getPixelRatio();
    if (R.stars) R.stars.material.uniforms.uPR.value = R.renderer.getPixelRatio();
  }

  /* the star list is read once and shared with the From Earth view */
  let starsP = null; const starsJ = () => starsP || (starsP = getJ('../stars.json').catch(e => { starsP = null; throw e; }));
  /* real stars to magnitude 5.6, drawn at infinity: what the sky looks like from home */
  async function buildStars() {
    let j; try { j = await starsJ(); } catch (e) { return; }
    const s = j.s, n = s.length / 4, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), sz = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const v = dirOf(s[i * 4], s[i * 4 + 1]), m = s[i * 4 + 2], bv = s[i * 4 + 3];
      pos[i * 3] = v.x * 5; pos[i * 3 + 1] = v.y * 5; pos[i * 3 + 2] = v.z * 5;
      const c = bv < 0 ? [0.72, 0.82, 1] : bv < 0.6 ? [1, 0.98, 0.94] : bv < 1.2 ? [1, 0.88, 0.7] : [1, 0.76, 0.56];
      col.set(c, i * 3); sz[i] = clamp(4.2 - m * 0.62, 0.9, 4.4);
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('sz', new T.BufferAttribute(sz, 1));
    const mat = new T.ShaderMaterial({
      uniforms: { uA: { value: 1 }, uPR: { value: R.renderer.getPixelRatio() } }, transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending, vertexColors: true,
      vertexShader: 'attribute float sz; varying vec3 vC; uniform float uPR; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=sz*uPR*1.4; }',
      fragmentShader: 'varying vec3 vC; uniform float uA; void main(){ vec2 d=gl_PointCoord-0.5; float a=exp(-dot(d,d)*18.0); gl_FragColor=vec4(vC*a*uA,1.0); }'
    });
    R.stars = new T.Points(g, mat); R.stars.frustumCulled = false; R.bg.add(R.stars);
  }

  /* the Milky Way, as a sketch built from its known shape: bar, four arms, the Sun 26,700 ly out */
  function buildGalaxy() {
    let seed = 20261215; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const gauss = () => { let u = 0, v = 0; while (u === 0) u = rnd(); v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    const N = LITE ? 18000 : COARSE ? 40000 : 70000, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), sz = new Float32Array(N);
    const k = Math.tan(12 * D2R), r0 = 13000, th0 = Math.log(22600 / r0) / k, ph0 = Math.PI - th0; /* one arm passes inside the Sun at about 22,600 ly */
    const bar = 27 * D2R, CX = SUN_GC;
    for (let i = 0; i < N; i++) {
      const q = rnd(); let x, y, z, c, s;
      if (q < 0.1) { /* bar and bulge */
        const a = gauss() * 9000, b = gauss() * 3200; y = gauss() * 1600;
        x = -Math.cos(bar) * a - Math.sin(bar) * b; z = -Math.sin(bar) * a + Math.cos(bar) * b;
        c = [1, 0.82, 0.58]; s = 260 + rnd() * 260;
      } else if (q < 0.82) { /* arms */
        const arm = Math.floor(rnd() * 4), th = rnd() * 2.6 * Math.PI, r = r0 * Math.exp(k * th) * (1 + gauss() * 0.06);
        if (r > 52000) { i--; continue; }
        const ph = ph0 + arm * Math.PI / 2 + th + gauss() * 0.035, sp = 500 + r * 0.022;
        x = Math.cos(ph) * r + gauss() * sp; z = Math.sin(ph) * r + gauss() * sp; y = gauss() * 280;
        const knot = rnd() < 0.07; c = knot ? [1, 0.42, 0.58] : [0.72, 0.82, 1]; s = knot ? 260 : 200 + rnd() * 180;
      } else { /* smooth disk */
        const r = -Math.log(1 - rnd() * 0.995) * 10500, ph = rnd() * Math.PI * 2;
        if (r > 55000) { i--; continue; }
        x = Math.cos(ph) * r; z = Math.sin(ph) * r; y = gauss() * 450;
        c = [0.62, 0.58, 0.55]; s = 150 + rnd() * 120;
      }
      pos[i * 3] = x + CX; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; col.set(c, i * 3); sz[i] = s;
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('sz', new T.BufferAttribute(sz, 1));
    const mat = new T.ShaderMaterial({
      uniforms: { uScale: { value: 800 }, uA: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending, vertexColors: true,
      vertexShader: 'attribute float sz; varying vec3 vC; varying float vF; uniform float uScale; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_Position=projectionMatrix*mv; float d=-mv.z; vF=smoothstep(600.0,5000.0,d); gl_PointSize=clamp(sz*uScale/max(d,1.0),0.6,' + (LITE ? '5.0' : '7.0') + '); }',
      fragmentShader: 'varying vec3 vC; varying float vF; uniform float uA; void main(){ vec2 d=gl_PointCoord-0.5; float a=exp(-dot(d,d)*14.0)*vF*uA*' + (LITE ? '0.42' : COARSE ? '0.4' : '0.3') + '; gl_FragColor=vec4(vC*a,1.0); }'
    });
    R.galaxy = new T.Points(g, mat); R.galaxy.frustumCulled = false; R.scene.add(R.galaxy);
    const core = new T.Sprite(new T.SpriteMaterial({ map: R.dot, color: 0xffd89a, transparent: true, opacity: 0.55, depthTest: false, depthWrite: false, blending: T.AdditiveBlending }));
    core.position.set(CX, 0, 0); core.scale.set(30000, 30000, 1); R.scene.add(core); R.core = core;
  }
  /* space dust: faint specks that sit still in space and slide past as you move, at whatever scale you're at.
     They are only there to show motion. They are not real stars. */
  const DUST_L = 5;
  function buildDust() {
    let seed = 99; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const n = LITE ? 80 : 200, N = DUST_L * n;
    const pP = new Float32Array(N * 3), pL = new Float32Array(N), pB = new Float32Array(N);
    const lP = new Float32Array(N * 6), lL = new Float32Array(N * 2), lB = new Float32Array(N * 2), lE = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) {
      const x = rnd() * 2 - 1, y = rnd() * 2 - 1, z = rnd() * 2 - 1, l = Math.floor(i / n), b = 0.35 + rnd() * 0.65;
      pP.set([x, y, z], i * 3); pL[i] = l; pB[i] = b;
      lP.set([x, y, z, x, y, z], i * 6); lL[i * 2] = lL[i * 2 + 1] = l; lB[i * 2] = lB[i * 2 + 1] = b; lE[i * 2] = 0; lE[i * 2 + 1] = 1;
    }
    const uni = { uS: { value: [1, 1, 1, 1, 1] }, uOff: { value: [0, 1, 2, 3, 4].map(() => new T.Vector3()) }, uW: { value: [0, 0, 0, 0, 0] }, uD: { value: new T.Vector3() }, uPR: { value: R.renderer.getPixelRatio() } };
    const head = 'attribute float lay; attribute float b; attribute float e; uniform float uS[5]; uniform vec3 uOff[5]; uniform float uW[5]; uniform vec3 uD; uniform float uPR; varying float vA;' +
      'void main(){ float S=1.0; vec3 off=vec3(0.0); float w=0.0; for(int k=0;k<5;k++){ if(float(k)==lay){ S=uS[k]; off=uOff[k]; w=uW[k]; } }' +
      ' vec3 rel=mod(position*S-off+S,2.0*S)-S; float r=max(max(abs(rel.x),abs(rel.y)),abs(rel.z))/S; float edge=1.0-smoothstep(0.7,1.0,r);';
    const gP = new T.BufferGeometry(); gP.setAttribute('position', new T.BufferAttribute(pP, 3)); gP.setAttribute('lay', new T.BufferAttribute(pL, 1)); gP.setAttribute('b', new T.BufferAttribute(pB, 1)); gP.setAttribute('e', new T.BufferAttribute(new Float32Array(N), 1));
    const gL = new T.BufferGeometry(); gL.setAttribute('position', new T.BufferAttribute(lP, 3)); gL.setAttribute('lay', new T.BufferAttribute(lL, 1)); gL.setAttribute('b', new T.BufferAttribute(lB, 1)); gL.setAttribute('e', new T.BufferAttribute(lE, 1));
    const common = { uniforms: uni, transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending };
    const mP = new T.ShaderMaterial(Object.assign({}, common, {
      vertexShader: head + ' float near=1.0-clamp(length(rel)/S,0.0,1.0); vA=w*edge*b*(0.12+0.3*near); vec4 mv=modelViewMatrix*vec4(rel,1.0); gl_Position=projectionMatrix*mv; gl_PointSize=(1.0+1.8*near)*uPR; }',
      fragmentShader: 'varying float vA; void main(){ vec2 d=gl_PointCoord-0.5; float a=exp(-dot(d,d)*10.0)*vA; gl_FragColor=vec4(vec3(0.78,0.84,0.95)*a,1.0); }'
    }));
    const mL = new T.ShaderMaterial(Object.assign({}, common, {
      vertexShader: head + ' vec3 d=uD; float dl=length(d), mx=0.4*S; if(dl>mx) d*=mx/dl; float spd=clamp(dl/S*5.0,0.0,1.0); vA=w*edge*b*spd*0.45*(1.0-0.7*e); vec4 mv=modelViewMatrix*vec4(rel+d*e,1.0); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'varying float vA; void main(){ gl_FragColor=vec4(vec3(0.8,0.86,1.0)*vA,1.0); }'
    }));
    const sc = new T.Scene(), pts = new T.Points(gP, mP), lin = new T.LineSegments(gL, mL);
    pts.frustumCulled = lin.frustumCulled = false; sc.add(pts); sc.add(lin);
    R.dust = { sc, uni, cam: new T.PerspectiveCamera(55, 1, 0.01, 10), prev: null };
  }
  const fmod = (x, m) => ((x % m) + m) % m;
  function stepDust(c, dt) {
    const D = R.dust, u = D.uni, P = c.position;
    const m = Math.log2(Math.max(cam.r, 1e-6)), base = Math.floor(m), fr = m - base;
    for (let l = 0; l < DUST_L; l++) {
      const S = Math.pow(2, base - 2 + l), C = 2 * S, t = l - fr;
      u.uS.value[l] = S; u.uOff.value[l].set(fmod(P.x, C), fmod(P.y, C), fmod(P.z, C));
      u.uW.value[l] = t <= 0 || t >= 4 ? 0 : Math.sin(Math.PI * t / 4);
    }
    if (D.prev && dt > 0) u.uD.value.subVectors(D.prev, P).multiplyScalar(0.06 / dt); else u.uD.value.set(0, 0, 0);
    D.prev = (D.prev || new T.Vector3()).copy(P);
    const dc = D.cam; dc.quaternion.copy(c.quaternion); dc.fov = c.fov; dc.aspect = c.aspect;
    dc.near = u.uS.value[0] * 0.004; dc.far = u.uS.value[DUST_L - 1] * 4; dc.updateProjectionMatrix();
  }
  const RINGS = [1e3, 1e4, 1e5, 1e6, 1e7, 1e8];
  function buildRings() {
    R.rings = RINGS.map(rad => {
      const pts = []; for (let i = 0; i <= 128; i++) { const a = i / 128 * Math.PI * 2; pts.push(new T.Vector3(Math.cos(a) * rad, 0, Math.sin(a) * rad)); }
      const l = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0x8a8f99, transparent: true, opacity: 0.3, depthTest: false, depthWrite: false }));
      l.frustumCulled = false; R.scene.add(l); return { rad, l };
    });
  }
  function buildHome() {
    const s = new T.Sprite(new T.SpriteMaterial({ map: R.dot, color: 0xffe7a8, transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: false }));
    s.renderOrder = 5; R.scene.add(s); R.home = s;
    const ln = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(1, 0, 0)]), new T.LineBasicMaterial({ color: 0xf2a93b, transparent: true, opacity: 0.5, depthTest: false, depthWrite: false }));
    ln.frustumCulled = false; ln.visible = false; R.scene.add(ln); R.thread = ln;
    R.pathLine = null;
  }

  /* one target: a glow and a round thumbnail that you see from far away, and your picture at its true size up close */
  const PLANE_V = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
  const PLANE_F = 'uniform sampler2D map; uniform float op; uniform float rot; varying vec2 vUv; void main(){ vec2 u=vUv-0.5; float c=cos(rot), s=sin(rot); u=vec2(c*u.x+s*u.y,-s*u.x+c*u.y)+0.5; vec3 t=texture2D(map,u).rgb; vec2 e=min(vUv,1.0-vUv); float f=smoothstep(0.0,0.07,e.x)*smoothstep(0.0,0.07,e.y); t=max(t-0.015,0.0)*1.04; gl_FragColor=vec4(t,f*op); }';
  async function thumbTex(p, kind) {
    const img = await loadImg(urlOf(p, 'thumb')); const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.save(); g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.clip(); if (img) { g.translate(64, 64); g.rotate((p.rot || 0) * D2R); g.drawImage(img, -64, -64, 128, 128); } g.restore();
    g.lineWidth = 7; g.strokeStyle = cssv(KIND[kind].css); g.beginPath(); g.arc(64, 64, 58, 0, Math.PI * 2); g.stroke();
    const t = new T.CanvasTexture(c); return t;
  }
  function fieldOf(p) {
    const W = p.w || 16, H = p.h || 9, lng = Math.max(W, H), sh = Math.min(W, H), ar = lng / sh;
    const fl = SEESTAR.w, fs = Math.abs(ar - 16 / 9) < 0.09 ? SEESTAR.h : SEESTAR.w / ar; /* uncropped frame, or the long side kept */
    let aw = W >= H ? fl : fs, ah = W >= H ? fs : fl;
    if ((p.rot || 0) % 180) { const x = aw; aw = ah; ah = x; }
    return { aw, ah };
  }
  async function placeTarget(t, list) {
    const p = list[0], o = R.objs[t.id] || (R.objs[t.id] = { t });
    if (t.solar && (o.p !== p || !o.plane)) { solarPlace(t, p); if (o.plane) { const u = t.dir, N = t.north.clone(), W = new T.Vector3().crossVectors(u, N).normalize(); o.basis = new T.Matrix4().makeBasis(W, N, u.clone().negate()); } if (o.glow) o.glow.position.copy(t.pos); if (o.thumb) o.thumb.position.copy(t.pos); }
    o.p = p;
    const kc = new T.Color().setRGB(KIND[t.kind].rgb[0], KIND[t.kind].rgb[1], KIND[t.kind].rgb[2]);
    if (!o.glow) {
      o.glow = new T.Sprite(new T.SpriteMaterial({ map: R.dot, color: kc, transparent: true, depthTest: false, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: false }));
      o.glow.position.copy(t.pos); o.glow.renderOrder = 6; R.scene.add(o.glow);
    }
    if (!o.halo) { /* a soft colored haze around your picture, so arriving feels like flying into it */
      let h = 0; for (const ch of t.id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
      const rnd = () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296 - 0.5; };
      o.halo = [0, 1, 2].map(i => {
        const sp = new T.Sprite(new T.SpriteMaterial({ map: R.dot, color: kc, transparent: true, opacity: 0, depthTest: false, depthWrite: false, blending: T.AdditiveBlending }));
        sp.renderOrder = 3; sp.userData = { off: new T.Vector3(rnd(), rnd(), rnd()).multiplyScalar(i ? 0.7 : 0), k: i ? 1.3 + Math.abs(rnd()) * 0.6 : 1.9 };
        R.scene.add(sp); return sp;
      });
    }
    const tx = await thumbTex(p, t.kind);
    if (!o.thumb) { o.thumb = new T.Sprite(new T.SpriteMaterial({ map: tx, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false })); o.thumb.position.copy(t.pos); o.thumb.renderOrder = 8; R.scene.add(o.thumb); }
    else { if (o.thumb.material.map) o.thumb.material.map.dispose(); o.thumb.material.map = tx; o.thumb.material.needsUpdate = true; }
    /* the picture plane faces home, north up, west to the right, as the Seestar saw it */
    const f = fieldOf(p), d = t.dist.mid, wly = 2 * d * Math.tan(f.aw * D2R / 2), hly = 2 * d * Math.tan(f.ah * D2R / 2);
    if (!o.plane) {
      o.plane = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ uniforms: { map: { value: null }, op: { value: 0 }, rot: { value: 0 } }, vertexShader: PLANE_V, fragmentShader: PLANE_F, transparent: true, depthTest: false, depthWrite: false, blending: T.NormalBlending, side: T.DoubleSide }));
      const u = t.dir, N = t.north.clone(), W = new T.Vector3().crossVectors(u, N).normalize(), Z = u.clone().negate();
      o.plane.matrixAutoUpdate = false; o.basis = new T.Matrix4().makeBasis(W, N, Z); o.plane.visible = false; o.plane.renderOrder = 4; o.plane.frustumCulled = false; R.scene.add(o.plane);
    }
    o.size = { w: wly, h: hly }; o.plane.material.uniforms.rot.value = (p.rot || 0) * D2R;
    o.plane.matrix.copy(o.basis).scale(new T.Vector3(wly, hly, 1)).setPosition(t.pos);
    const big = Math.max(wly, hly); o.halo.forEach(sp => { sp.position.copy(t.pos).addScaledVector(sp.userData.off, big); sp.scale.setScalar(big * sp.userData.k); });
    if (o.bigFor && o.bigFor !== p.id) unloadBig(t.id);
    R.ver = (R.ver || 0) + 1;
  }
  function removeTarget(id) {
    const o = R && R.objs[id]; if (!o) return;
    ['glow', 'thumb', 'plane'].forEach(k => { if (o[k]) { R.scene.remove(o[k]); if (o[k].material.map && k !== 'glow') o[k].material.map.dispose(); o[k].material.dispose(); } });
    (o.halo || []).forEach(sp => { R.scene.remove(sp); sp.material.dispose(); });
    unloadBig(id); delete R.objs[id]; R.ver = (R.ver || 0) + 1;
  }
  function unloadBig(id) { const o = R.objs[id]; if (o && o.big) { o.big.dispose(); o.big = null; o.bigFor = null; o.plane.material.uniforms.map.value = null; } R.big.delete(id); }
  async function loadBig(o) {
    R.loading = true;
    try {
      const u = await fullUrl(o.p), img = u && await loadImg(u); if (!img) return;
      if (img.decode) { try { await img.decode(); } catch (e) {} } /* unpack the picture off to the side so the flight never stalls */
      let src = img;
      const cap = LITE ? 1024 : COARSE ? 2048 : 4096; /* a smaller picture on older iPads and phones keeps memory and upload time low */
      if (Math.max(img.width, img.height) > cap) { const s = cap / Math.max(img.width, img.height), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); src = c; }
      const tx = new T.Texture(src); tx.generateMipmaps = false; tx.minFilter = T.LinearFilter; tx.needsUpdate = true;
      if (!R.objs[o.t.id]) { tx.dispose(); return; }
      o.big = tx; o.bigFor = o.p.id; o.plane.material.uniforms.map.value = tx; R.big.set(o.t.id, performance.now()); R.ver = (R.ver || 0) + 1;
      const keep = LITE || COARSE ? 4 : 10;
      if (R.big.size > keep) { const old = [...R.big.entries()].filter(x => x[0] !== o.t.id && !(R.objs[x[0]] && R.objs[x[0]].hpx > 45)).sort((a, b) => a[1] - b[1]).slice(0, R.big.size - keep); old.forEach(x => unloadBig(x[0])); }
    } finally { R.loading = false; }
  }

  /* ghosts: targets on the path you're following that aren't in your sky yet */
  function setGhosts() {
    if (!R) return;
    (R.ghosts || []).forEach(g => { R.scene.remove(g.s); g.s.material.dispose(); });
    R.ghosts = [];
    if (R.pathLine) { R.scene.remove(R.pathLine); R.pathLine.geometry.dispose(); R.pathLine.material.dispose(); R.pathLine = null; }
    const p = PATHS.find(x => x.id === sel.path); if (!p) return;
    const st = pathState(p), seen = new Set(), line = [new T.Vector3()];
    st.steps.forEach(s => {
      if (s.t && s.t.pos) line.push(s.t.pos);
      s.ghosts.forEach(t => {
        if (!t.pos || seen.has(t.id) || MINE[t.id]) return; seen.add(t.id);
        const sp = new T.Sprite(new T.SpriteMaterial({ map: R.ring, color: new T.Color(cssv(KIND[t.kind].css)), transparent: true, opacity: 0.6, depthTest: false, depthWrite: false, sizeAttenuation: false }));
        sp.position.copy(t.pos); sp.renderOrder = 7; R.scene.add(sp); R.ghosts.push({ t, s: sp });
      });
    });
    if (p.tiers && line.length > 1) {
      R.pathLine = new T.Line(new T.BufferGeometry().setFromPoints(line), new T.LineBasicMaterial({ color: 0xffe29a, transparent: true, opacity: 0.55, depthTest: false, depthWrite: false }));
      R.pathLine.frustumCulled = false; R.scene.add(R.pathLine);
    }
  }

  /* ---------- camera ---------- */
  const camDir = (yaw, pitch) => new T.Vector3(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw));
  function angOf(v) { const n = v.clone().normalize(); return { yaw: Math.atan2(n.x, n.z), pitch: Math.asin(clamp(n.y, -1, 1)) }; }
  function flyTo(F, r, yaw, pitch, ms, done) {
    const a = { F: cam.F.clone(), r: cam.r, yaw: cam.yaw, pitch: cam.pitch };
    let dy = yaw - a.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const span = a.F.distanceTo(F), peak = Math.max(a.r, r, span * 1.15), decades = Math.abs(Math.log10(peak / Math.max(1e-3, Math.min(a.r, r))));
    const dur = ms || clamp(1400 + 300 * decades, 1400, 4600);
    cam.vy = cam.vp = 0; hideCap();
    cam.fly = { a, F: F.clone(), r, yaw: a.yaw + dy, pitch, peak, t0: performance.now(), dur, kick: clamp(decades * 3.5, 0, 16), done };
  }
  function stepFly(now) {
    const f = cam.fly; if (!f) return;
    const k = clamp((now - f.t0) / f.dur, 0, 1), e = ease(k);
    const mv = smooth(0.15, 0.85, k);
    cam.F.lerpVectors(f.a.F, f.F, mv);
    const l0 = Math.log(f.a.r), l1 = Math.log(f.r), lp = Math.log(f.peak), base = lerp(l0, l1, e);
    const bump = Math.max(0, lp - Math.max(l0, l1)) * Math.sin(Math.PI * k);
    cam.r = Math.exp(base + bump);
    cam.yaw = lerp(f.a.yaw, f.yaw, e); cam.pitch = lerp(f.a.pitch, f.pitch, e);
    cam.rT = cam.r;
    if (k >= 1) { cam.fly = null; if (f.done) f.done(); }
  }
  /* tapping one of your targets: fly there, then its facts open on their own */
  function visit(t) {
    peek(t);
    viewTarget(t, null, () => { if (sel.id === t.id && !sheetOpen()) openTarget(t.id); });
  }
  function viewTarget(t, fill, after) {
    if (!R) return;
    const o = R && R.objs[t.id];
    const hsz = o ? Math.max(o.size.w / (R.camera.aspect || 1), o.size.h) : t.dist.mid * 0.05;
    const r = hsz / 2 / Math.tan(55 * D2R / 2) / (fill || 0.62);
    const a = angOf(t.dir.clone().negate());
    const close = cam.F.distanceTo(t.pos) < hsz && Math.abs(Math.log(cam.r / r)) < 1.2;
    flyTo(t.pos, r, a.yaw, a.pitch, close ? 1500 : 0, () => { if (sel.id === t.id) showCap(t); if (after) after(); });
    if (close && cam.fly) cam.fly.peak = r * 4; /* already there: pull back and swoop in so the tap always shows a flight */
  }
  function zoomTo(z, done) {
    if (z === 'earth') {
      if (!EARTH) return;
      const v = EARTH.overSpot(), a = angOf(v);
      if (!EARTH.spot) toast('Earth is about 8 light minutes from the Sun, too close to tell apart from far out.', 5000);
      return flyTo(EARTH.pos.clone(), EARTH.RE * 3.4, a.yaw, a.pitch, 0, done);
    }
    const ids = Object.keys(MINE).filter(id => BY[norm(id)].pos);
    if (z === 'mine') {
      if (!ids.length) return zoomTo('galaxy');
      let far = 0; ids.forEach(id => { far = Math.max(far, BY[norm(id)].pos.length()); });
      return flyTo(new T.Vector3(), far * 2.4, cam.yaw, 0.6);
    }
    const P = { near: [new T.Vector3(), 4500, 0.45], galaxy: [new T.Vector3(SUN_GC * 0.55, 0, 0), 150000, 1.0], local: [new T.Vector3(), 7e6, 0.55], deep: [new T.Vector3(), 4.5e8, 0.6] }[z];
    if (P) flyTo(P[0], P[1], cam.yaw, P[2]);
  }

  /* ---------- drawing a frame ---------- */
  const V = new T.Vector3(), PJ = new T.Vector3(), QI = new T.Quaternion();
  let labPool = [], last = performance.now(), dirty = true;
  /* targets sit light years away, so when Earth fills part of the view, the ones behind its disc are hidden by it */
  const EV = { a: null };
  function behindEarth(p, c) {
    if (!EARTH || EARTH.px < 6) return 0;
    if (!EV.a) { EV.a = new T.Vector3(); EV.b = new T.Vector3(); }
    const e = EV.a.copy(EARTH.pos).sub(c.position), q = EV.b.copy(p).sub(c.position), de = e.length();
    if (q.length() < de) return 0;
    const ang = e.angleTo(q), rad = Math.asin(Math.min(1, EARTH.RE / de));
    return 1 - smooth(rad * 0.97, rad * 1.06, ang);
  }
  /* the list of your targets, rebuilt only when it changes rather than every frame */
  function objList() { if (R.olv !== R.ver || !R.ol) { R.ol = Object.values(R.objs); R.olv = R.ver; } return R.ol; }
  function screenOf(p) { PJ.copy(p).applyMatrix4(R.camera.matrixWorldInverse); if (PJ.z >= 0) return null; PJ.applyMatrix4(R.camera.projectionMatrix); /* far targets behind you used to get a label on screen */ return { x: (PJ.x + 1) / 2 * R.w, y: (1 - PJ.y) / 2 * R.h }; }
  function frame(now) {
    requestAnimationFrame(frame);
    if (!R) return;
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (document.hidden || asleep()) return;
    /* the 3D picture view has the screen: the sky behind it waits, so only one scene draws */
    if (window.MySkyDepth && MySkyDepth.isOpen && MySkyDepth.isOpen()) { R.depthWas = true; return; }
    if (R.depthWas) { R.depthWas = false; dirty = true; }
    if (EARTH && EARTH.on) { EARTH.frame(now, dt); return; }
    stepFly(now);
    if (drag.pz !== 1) pinchStep();
    if (!cam.fly && !drag.on) {
      if (Math.abs(cam.vy) + Math.abs(cam.vp) > 1e-3) { /* a flick keeps turning and slows down, like a globe */
        cam.yaw += cam.vy * dt; cam.pitch = clamp(cam.pitch + cam.vp * dt, -1.52, 1.52);
        const k = Math.exp(-dt * 4.5); cam.vy *= k; cam.vp *= k; dirty = true;
      }
      const lr = Math.log(cam.r), lt = Math.log(cam.rT);
      if (Math.abs(lt - lr) > 1e-4) { cam.r = Math.exp(lr + (lt - lr) * (1 - Math.exp(-dt * 9))); dirty = true; }
    }
    const c = R.camera, dir = camDir(cam.yaw, cam.pitch);
    const fov = 55 + (cam.fly ? cam.fly.kick * Math.sin(Math.PI * clamp((now - cam.fly.t0) / cam.fly.dur, 0, 1)) : 0); /* the view widens as you speed up */
    if (Math.abs(fov - R.fov) > 0.01) {
      R.fov = c.fov = R.bgCam.fov = fov; R.bgCam.updateProjectionMatrix();
      R.px = R.h / (2 * Math.tan(fov * D2R / 2)); R.galaxy.material.uniforms.uScale.value = R.px * R.renderer.getPixelRatio();
    }
    c.position.copy(cam.F).addScaledVector(dir, cam.r); c.up.set(0, 1, 0); c.lookAt(cam.F);
    /* close to your picture, turn the view so the sky's north is up, as the telescope saw it */
    let rollT = 0; const so = sel.id && R.objs[sel.id];
    if (so && so.hpx > 60) { c.updateMatrixWorld(); const e = c.matrixWorld.elements, N = so.t.north; rollT = -Math.atan2(N.x * e[0] + N.y * e[1] + N.z * e[2], N.x * e[4] + N.y * e[5] + N.z * e[6]); }
    else if (EARTH && EARTH.px > 40) { c.updateMatrixWorld(); const e = c.matrixWorld.elements, N = EARTH_N; rollT = -Math.atan2(N.x * e[0] + N.y * e[1] + N.z * e[2], N.x * e[4] + N.y * e[5] + N.z * e[6]); } /* close to Earth, its north pole is up */
    /* the north-up turn waits until you let go and the flight ends, so the sky never twists under your finger */
    if (!drag.on && !cam.fly) { let dr = rollT - cam.roll; dr = Math.atan2(Math.sin(dr), Math.cos(dr)); if (Math.abs(dr) < 2e-4) cam.roll = rollT; else { cam.roll += dr * Math.min(1, dt * 3); dirty = true; } }
    if (Math.abs(cam.roll) > 1e-4) c.rotateZ(cam.roll);
    /* draw only when something changed. Nothing moving means nothing to draw, so a still screen costs almost nothing,
       the panels stay quick and an older iPad stays cool. A slow refresh once a second catches anything missed */
    const q = c.quaternion, P0 = c.position;
    const SG = R.sg || (R.sg = new Float64Array(14)), nv = [P0.x, P0.y, P0.z, q.x, q.y, q.z, q.w, R.fov, R.w, R.h, R.ver || 0, R.scene.children.length, R.big.size];
    let changed = sel.id !== R.sgSel; R.sgSel = sel.id;
    for (let i = 0; i < 13; i++) if (SG[i] !== nv[i]) { SG[i] = nv[i]; changed = true; }
    const active = changed || dirty || !!cam.fly || drag.on || Math.abs((R.fk || 0) - (R.fkGoal || 0)) > 2e-3;
    if (active) R.tail = 3; else if (R.tail > 0) R.tail--; else if (now - (R.drawn || 0) < 1000) return;
    R.drawn = now;
    /* when moving stays slow on this device, draw fewer pixels. The choice is kept for next time */
    if (active) {
      R.slow = (R.slow || 0) * 0.95 + (dt > 0.034 ? 0.05 : 0);
      if (R.slow > 0.6 && now - (R.prT || 0) > 4000) {
        const pr = R.renderer.getPixelRatio(), floor = LITE ? 0.75 : 1;
        if (pr > floor + 0.01) { const np = Math.max(floor, Math.round((pr - 0.25) * 4) / 4); R.renderer.setPixelRatio(np); resize(); store.set('pr', np); R.slow = 0; R.prT = now; }
      }
    }
    c.near = Math.max(cam.r * 0.002, 1e-14); c.far = cam.r * 1e4 + 1e10; c.updateProjectionMatrix();
    R.bgCam.quaternion.copy(c.quaternion);
    const camD = c.position.length();
    /* how much one of your pictures fills the view. As it grows, the Milky Way sketch, the motion specks and the
       far stars fade back, so nothing streaks across your picture */
    c.getWorldDirection(V); let fk = 0;
    objList().forEach(o => { if (!o.size || !o.hpx || o.hpx < 30) return; PJ.copy(o.t.pos).sub(c.position); if (PJ.dot(V) <= 0) return; fk = Math.max(fk, smooth(40, 200, o.hpx)); });
    if (EARTH && EARTH.px > 30) { PJ.copy(EARTH.pos).sub(c.position); if (PJ.dot(V) > 0) fk = Math.max(fk, smooth(30, 160, EARTH.px)); } /* Earth up close calms the band too */
    R.fkGoal = fk; R.fk = lerp(R.fk || 0, fk, 1 - Math.exp(-dt * 4)); if (Math.abs(R.fk - fk) < 2e-3) R.fk = fk;
    const calm = 1 - R.fk * 0.94;
    if (R.stars) R.stars.material.uniforms.uA.value = (1 - smooth(3000, 40000, camD)) * (1 - R.fk * 0.55);
    R.galaxy.material.uniforms.uA.value = (1 - smooth(4e6, 6e7, camD) * 0.85) * calm;
    R.core.material.opacity = 0.55 * smooth(20000, 90000, camD) * calm;
    const pxScale = 2 * Math.tan(c.fov * D2R / 2) / R.h; /* sprite scale for one screen pixel */
    R.home.scale.setScalar((LITE ? 16 : 22) * pxScale);
    R.rings.forEach(g => { const vis = g.rad / Math.max(cam.r, camD * 0.5); g.l.material.opacity = 0.32 * smooth(0.05, 0.25, vis) * (1 - smooth(2.5, 6, vis)); g.l.visible = g.l.material.opacity > 0.01; });
    let want = null, nb = 0;
    const capB = LITE || COARSE ? 4 : 10;
    objList().forEach(o => {
      if (!o.size || !o.thumb) return; /* still being set up */
      const d = c.position.distanceTo(o.t.pos), hpx = o.size.h / d * R.px, isSel = sel.id === o.t.id;
      const big = smooth(70, 150, hpx), tA = 1 - smooth(110, 190, hpx);
      const hid = behindEarth(o.t.pos, c); o.hid = hid;
      o.thumb.material.opacity = tA * (1 - hid); o.thumb.visible = o.thumb.material.opacity > 0.01;
      const ts = (isSel ? 54 : 44) * (LITE ? 0.9 : 1); o.thumb.scale.setScalar(ts * pxScale);
      o.glow.scale.setScalar(ts * 2.1 * pxScale); o.glow.material.opacity = (0.55 * tA + 0.1) * (1 - big) * (1 - hid); o.glow.visible = o.glow.material.opacity > 0.01;
      o.plane.visible = big > 0.01 && !!o.big; o.plane.material.uniforms.op.value = big;
      if (hpx > 45 && !o.big && (!want || hpx > want.h)) want = { o, h: hpx };
      if (o.big) { R.big.set(o.t.id, hpx > 45 ? now : R.big.get(o.t.id)); if (hpx > 45) nb++; }
      o.hpx = hpx; o.tA = tA;
    });
    /* a big picture waits until the last fifth of a flight, so reading it never stalls the move */
    const flyLate = !cam.fly || (now - cam.fly.t0) / cam.fly.dur > 0.8;
    if (want && !R.loading && nb < capB && flyLate) loadBig(want.o); /* never swap out a picture you can see for another one, which made pictures blink */
    (R.ghosts || []).forEach(g => g.s.scale.setScalar(30 * pxScale));
    /* the thin orange line from the Sun (you) to the picture you picked shows its distance from far out. It fades as you arrive */
    if (sel.id && R.objs[sel.id]) { const so2 = R.objs[sel.id], ta = 0.5 * (1 - smooth(30, 110, so2.hpx)); const tp = R.thread.geometry.attributes.position; if (tp.getX(1) !== so2.t.pos.x || tp.getY(1) !== so2.t.pos.y || tp.getZ(1) !== so2.t.pos.z) { tp.setXYZ(1, so2.t.pos.x, so2.t.pos.y, so2.t.pos.z); tp.needsUpdate = true; } R.thread.material.opacity = ta; R.thread.visible = ta > 0.01; } else R.thread.visible = false;
    for (const o of objList()) { /* the haze shows as you come in and thins once you're inside it */
      if (!o.halo || o.hpx == null) continue;
      const a = smooth(6, 50, o.hpx) * (1 - smooth(260, 900, o.hpx)) * (sel.id === o.t.id ? 0.085 : 0.05);
      o.halo.forEach(sp => { sp.material.opacity = a; sp.visible = a > 0.004; });
    }
    if (EARTH) EARTH.spaceFrame(now, c, pxScale, cam.r);
    if (R.dust) { stepDust(c, dt); const dk = calm * smooth(1e-4, 1e-2, cam.r); if (dk < 0.999) R.dust.uni.uW.value = R.dust.uni.uW.value.map(w => w * dk); }
    R.renderer.clear(); R.renderer.render(R.bg, R.bgCam); if (R.dust) R.renderer.render(R.dust.sc, R.dust.cam); R.renderer.render(R.scene, c);
    if (dirty || !active || now - (R.lastLab || 0) > (LITE ? 66 : 40)) { R.lastLab = now; dirty = false; drawLabels(camD); }
  }
  function drawLabels(camD) {
    const out = [], boxes = [];
    const fits = (x, y, w, h) => { for (const b of boxes) if (x < b[2] && x + w > b[0] && y < b[3] && y + h > b[1]) return false; boxes.push([x, y, x + w, y + h]); return true; };
    const h0 = screenOf(new T.Vector3());
    const close = EARTH && cam.r <= 3e-4;
    if (h0) out.push({ x: h0.x + 12, y: h0.y - 8, html: close ? 'Sun' : EARTH ? 'Sun and Earth<small>you are here</small>' : 'Sun<small>you are here</small>', cls: 'home', pri: 1e9 });
    if (close) EARTH.spaceLabels(screenOf, cam.r).forEach(l => out.push(l));
    const items = objList().map(o => ({ o, pri: (sel.id === o.t.id ? 1e8 : 0) + o.hpx }));
    items.sort((a, b) => b.pri - a.pri);
    items.forEach(({ o }) => {
      const s = screenOf(o.t.pos); if (!s || o.hid > 0.5) return;
      const off = o.tA > 0.3 ? 30 : Math.min(o.hpx / 2, R.h * 0.4) + 6;
      out.push({ x: s.x - 40, y: s.y + off, w: 80, html: esc(label(o.t)) + '<small>' + lyShort(o.t.dist.mid) + '</small>', cls: sel.id === o.t.id ? 'sel' : '', center: true });
    });
    (R.ghosts || []).forEach(g => { const s = screenOf(g.t.pos); if (s) out.push({ x: s.x - 40, y: s.y + 18, w: 80, html: esc(label(g.t)), cls: 'ghost', center: true }); });
    if (R.galaxy.material.uniforms.uA.value > 0.3 && camD > 25000) { const s = screenOf(new T.Vector3(SUN_GC, 0, 0)); if (s) out.push({ x: s.x + 10, y: s.y + 10, html: 'Centre of the Milky Way', cls: 'ring' }); }
    R.rings.forEach(g => { if (!g.l.visible || g.l.material.opacity < 0.08) return; const p = new T.Vector3(g.rad * Math.sin(cam.yaw + 0.6), 0, g.rad * Math.cos(cam.yaw + 0.6)); const s = screenOf(p); if (s && s.x > 0 && s.x < R.w && s.y > 60 && s.y < R.h - 80) out.push({ x: s.x + 4, y: s.y - 14, html: lyShort(g.rad).replace(' ly', ' light years'), cls: 'ring' }); });
    let n = 0;
    out.forEach(l => {
      const w = l.w || 110, x = l.center ? l.x : l.x, y = l.y;
      if (x > R.w || y > R.h || x + w < 0 || y < -20) return;
      if (!fits(x, y, w, 30) && l.cls !== 'home' && l.cls !== 'sel') return;
      let el = labPool[n]; if (!el) { el = document.createElement('div'); el.className = 'lab'; $('labels').appendChild(el); labPool.push(el); }
      el.className = 'lab ' + (l.cls || ''); if (el._h !== l.html) { el.innerHTML = l.html; el._h = l.html; }
      el.style.textAlign = l.center ? 'center' : 'left'; el.style.width = l.center ? w + 'px' : '';
      el.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)'; el.hidden = false; n++;
    });
    for (let i = n; i < labPool.length; i++) labPool[i].hidden = true;
    const span = 2 * cam.r * Math.tan(R.camera.fov * D2R / 2) * (R.camera.aspect || 1);
    $('scale').textContent = 'Screen is about ' + spanWords(span) + ' across';
  }

  /* ---------- touch, mouse ---------- */
  const drag = { on: false, pts: new Map(), sx: 0, sy: 0, t0: 0, moved: false, pinch: 0, pz: 1, mid: null, hist: [], lastTap: null };
  const midOf = () => { const [a, b] = [...drag.pts.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; };
  function bindInput() {
    const el = R.renderer.domElement;
    el.addEventListener('pointerdown', e => {
      if (EARTH && EARTH.on) { try { el.setPointerCapture(e.pointerId); } catch (x) {} return; }
      try { el.setPointerCapture(e.pointerId); } catch (x) {}
      drag.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag.on = true; cam.idle = performance.now(); cam.fly = null; cam.vy = cam.vp = 0; cam.rT = cam.r; hideTip();
      if (drag.pts.size === 1) { drag.sx = e.clientX; drag.sy = e.clientY; drag.t0 = performance.now(); drag.moved = false; drag.hist = []; }
      if (drag.pts.size === 2) { const m = midOf(); drag.pinch = m.d; drag.mid = m; drag.moved = true; }
    });
    el.addEventListener('pointermove', e => {
      if (EARTH && EARTH.on) return;
      const p = drag.pts.get(e.pointerId); if (!p) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (drag.pts.size === 1) {
        if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 7) drag.moved = true;
        if (!drag.moved) return;
        const k = 2.9 / Math.max(320, Math.min(R.w, R.h)); /* one full screen drag turns you about 170 degrees */
        const cr = Math.cos(cam.roll), sr = Math.sin(cam.roll), ux = dx * cr + dy * sr, uy = -dx * sr + dy * cr; /* the view may be turned so north is up: the sky still follows your finger */
        cam.yaw -= ux * k; cam.pitch = clamp(cam.pitch + uy * k, -1.52, 1.52);
        const now = performance.now(); drag.hist.push({ t: now, yaw: cam.yaw, pitch: cam.pitch }); if (drag.hist.length > 8) drag.hist.shift();
      } else if (drag.pts.size === 2) {
        const m = midOf();
        /* both fingers move in their own events, so the zoom is gathered here and applied once per frame */
        if (drag.pinch > 0) drag.pz *= drag.pinch / Math.max(1, m.d);
        drag.pinch = m.d; drag.mid = m;
      }
      cam.idle = performance.now(); dirty = true;
    });
    const up = e => {
      if (!drag.pts.has(e.pointerId)) return;
      const was = drag.pts.size, now = performance.now(); drag.pts.delete(e.pointerId);
      if (was === 1 && !drag.moved && now - drag.t0 < 450) tap(e.clientX, e.clientY);
      if (was === 1 && drag.moved && drag.hist.length > 1) { /* keep the spin you flicked */
        const h = drag.hist, last = h[h.length - 1]; let first = h[0];
        for (const x of h) if (last.t - x.t <= 90) { first = x; break; }
        const span = (last.t - first.t) / 1000;
        if (span > 0.01 && now - last.t < 70) { cam.vy = clamp((last.yaw - first.yaw) / span, -5, 5); cam.vp = clamp((last.pitch - first.pitch) / span, -3, 3); }
      }
      if (drag.pts.size === 1) { const [p] = [...drag.pts.values()]; drag.sx = p.x; drag.sy = p.y; drag.hist = []; }
      if (!drag.pts.size) drag.on = false; drag.pinch = 0; drag.mid = null; cam.idle = now;
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', e => { if (EARTH && EARTH.on) return; e.preventDefault(); cam.fly = null; cam.rT = clamp(cam.rT * Math.exp(clamp(e.deltaY, -120, 120) * 0.0024), minR(), 2e9); cam.idle = performance.now(); dirty = true; }, { passive: false });
    el.addEventListener('gesturestart', e => e.preventDefault());
  }
  /* pinching in near one of your pictures also slides the view toward it, so you zoom into what is under your fingers */
  function pinchStep() {
    const z = drag.pz; drag.pz = 1;
    const r0 = cam.r, r1 = clamp(cam.r * z, minR(), 2e9); cam.r = cam.rT = r1;
    if (r1 < r0 && drag.mid) {
      const rc = R.renderer.domElement.getBoundingClientRect(), x = drag.mid.x - rc.left, y = drag.mid.y - rc.top;
      let best = null, bd = 1e9;
      for (const id in R.objs) { const o = R.objs[id], sc = screenOf(o.t.pos); if (!sc) continue; const d = Math.hypot(sc.x - x, sc.y - y); if (d < Math.max(90, o.hpx * 0.6) && d < bd) { bd = d; best = o; } }
      if (best) cam.F.lerp(best.t.pos, clamp((1 - r1 / r0) * 1.6, 0, 1));
    }
    dirty = true;
  }
  function minR() {
    if (EARTH && cam.F.distanceTo(EARTH.pos) < EARTH.RE * 50) return EARTH.RE * 1.25;
    const o = sel.id && R.objs[sel.id]; return o ? Math.max(o.size.h * 0.25, 0.5) : 2;
  }
  function tap(cx, cy) {
    const rc = R.renderer.domElement.getBoundingClientRect(), x = cx - rc.left, y = cy - rc.top;
    let best = null, bd = 1e9;
    objList().forEach(o => { const s = screenOf(o.t.pos); if (!s) return; const d = Math.hypot(s.x - x, s.y - y), lim = Math.max(34, o.hpx * 0.5); if (d < lim && d < bd) { bd = d; best = { t: o.t, ghost: false }; } });
    (R.ghosts || []).forEach(g => { const s = screenOf(g.t.pos); if (!s) return; const d = Math.hypot(s.x - x, s.y - y); if (d < 26 && d < bd) { bd = d; best = { t: g.t, ghost: true }; } });
    const now = performance.now(), lt = drag.lastTap, dbl = lt && now - lt.t < 340 && Math.hypot(lt.x - x, lt.y - y) < 40;
    drag.lastTap = dbl ? null : { t: now, x, y };
    if (dbl) { /* double tap: right up to your picture, or zoom in on empty space */
      if (best && !best.ghost) { peek(best.t); viewTarget(best.t, 1.15); } else { cam.fly = null; cam.rT = clamp(cam.rT / 2.6, minR(), 2e9); }
      return;
    }
    if (!best && EARTH && cam.r > 3e-4) { const h = screenOf(new T.Vector3()); if (h && Math.hypot(h.x - x, h.y - y) < 30 && !sheetOpen()) { if (sel.id) unpeek(); zoomTo('earth'); return; } }
    if (!best) { if (sheetOpen()) closeSheet(); else if (sel.id) unpeek(); return; }
    if (best.ghost) openGhost(best.t); else if (sel.id === best.t.id && !cam.fly) openTarget(best.t.id); else visit(best.t);
  }

  /* ---------- sheets ---------- */
  let sheetKind = null;
  const sheetOpen = () => !$('sheet').classList.contains('off');
  function openSheet(title, html, kind, full) {
    $('shTitle').textContent = title; $('shBody').innerHTML = html; $('shBody').scrollTop = 0; fillFull($('shBody'));
    $('shPill').hidden = true; $('sheet').classList.remove('off'); fullSheet(!!full); $('sheet').setAttribute('aria-hidden', 'false'); sheetKind = kind;
  }
  function tuckSheet() { $('sheet').classList.add('off'); $('sheet').setAttribute('aria-hidden', 'true'); $('shPill').textContent = $('shTitle').textContent; $('shPill').hidden = false; }
  function untuckSheet() { $('shPill').hidden = true; $('sheet').classList.remove('off'); $('sheet').setAttribute('aria-hidden', 'false'); }
  function fullSheet(on) { $('sheet').classList.toggle('full', on); $('shFull').setAttribute('aria-pressed', String(on)); $('shFull').setAttribute('aria-label', on ? 'Make the panel smaller' : 'Make the panel full screen'); }
  function closeSheet() { $('shPill').hidden = true; $('sheet').classList.add('off'); $('sheet').setAttribute('aria-hidden', 'true'); sheetKind = null; if (sel.id && $('peek').classList.contains('off')) sel.id = null; }

  /* the small card at the bottom: what you're looking at, and a way to hop to the next one */
  const tour = () => Object.keys(MINE).map(id => BY[norm(id)]).filter(t => t.pos).sort((a, b) => a.dist.mid - b.dist.mid);
  function peek(t) {
    sel.id = t.id; dirty = true;
    const list = MINE[t.id]; if (!list) return;
    const tr = tour(), i = tr.findIndex(x => x.id === t.id);
    $('pkImg').src = urlOf(list[0], 'thumb'); $('pkImg').style.transform = 'rotate(' + (list[0].rot || 0) + 'deg)';
    $('pkName').textContent = label(t);
    $('pkSub').textContent = (t.type || KIND[t.kind].name) + ', ' + lyShort(t.dist.mid).replace(' ly', ' light years') + ' away';
    $('pkN').textContent = (i + 1) + ' of ' + tr.length;
    $('pkPrev').disabled = i <= 0; $('pkNext').disabled = i >= tr.length - 1;
    $('peek').classList.remove('off'); $('peek').setAttribute('aria-hidden', 'false'); $('stage').classList.add('peeking');
  }
  function unpeek() {
    $('peek').classList.add('off'); $('peek').setAttribute('aria-hidden', 'true'); $('stage').classList.remove('peeking');
    sel.id = null; hideCap(); dirty = true;
  }
  function hop(step) {
    const tr = tour(), i = tr.findIndex(x => x.id === sel.id), t = tr[i + step]; if (!t) return;
    closeSheet(); visit(t);
  }
  /* arriving: the name and how long its light traveled, then it fades */
  let capT = 0;
  function showCap(t) {
    const d = t.dist; if (!d) return;
    const yrs = d.range ? 'between ' + yearsWords(d.lo) + ' and ' + yearsWords(d.hi) + ' years ago' : 'about ' + yearsWords(d.mid) + ' years ago';
    $('capName').textContent = label(t);
    $('capSub').textContent = 'The light in your picture left here ' + yrs + '.';
    $('cap').classList.add('on'); clearTimeout(capT); capT = setTimeout(hideCap, 5200);
  }
  function hideCap() { const c = $('cap'); if (c) c.classList.remove('on'); clearTimeout(capT); }

  /* From Earth: fly down to your spot, then stand there under the real sky */
  let earthBusy = false;
  const fadeTo = on => new Promise(ok => { $('fade').classList.toggle('on', on); setTimeout(ok, 380); });
  async function goEarth() {
    if (!EARTH || earthBusy) { if (!EARTH) toast("This browser can't draw the From Earth view.", 4000); return; }
    if (!EARTH.spot) { toast('Save a spot in Sky Planner first, then you can stand there under your sky.', 5000); return; }
    earthBusy = true;
    const far = cam.F.distanceTo(EARTH.pos) > EARTH.RE * 40 || cam.r > EARTH.RE * 40;
    await new Promise(ok => { if (far) zoomTo('earth', ok); else ok(); });
    await fadeTo(true);
    const ok = await EARTH.open();
    if (ok) document.body.classList.add('earth');
    await fadeTo(false);
    earthBusy = false;
  }
  async function leaveEarth() {
    if (earthBusy) return; earthBusy = true;
    await fadeTo(true);
    EARTH.close(); document.body.classList.remove('earth');
    const a = angOf(EARTH.overSpot()); cam.fly = null; cam.F.copy(EARTH.pos); cam.r = cam.rT = EARTH.RE * 3.4; cam.yaw = a.yaw; cam.pitch = a.pitch; dirty = true;
    await fadeTo(false);
    earthBusy = false;
    setTimeout(() => zoomTo('mine'), 500);
  }
  function shotLine(p) {
    const bits = [];
    if (p.taken) { const d = new Date(p.taken + ':00Z'); bits.push(new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' }).format(d) + ' at ' + new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', hour: 'numeric', minute: '2-digit' }).format(d).replace(' AM', ' am').replace(' PM', ' pm')); }
    if (p.frames && p.exp) { const s = p.frames * p.exp; bits.push(p.frames + ' frames of ' + p.exp + ' s, ' + (s >= 3600 ? (s / 3600).toFixed(1) + ' h' : Math.round(s / 60) + ' min') + ' total'); }
    if (p.filter) bits.push(p.filter === 'IRCUT' ? 'no filter' : p.filter === 'LP' ? 'light pollution filter' : p.filter);
    return bits.join(', ') || 'Time not found in the file';
  }
  function openTarget(id, showPid) {
    const t = BY[norm(id)], list = MINE[t.id]; if (!list) return;
    sel.id = t.id; dirty = true;
    const a = ABOUT[t.id] || {}, p = list.find(x => x.id === showPid) || list[0];
    const dist = t.dist, years = t.solar && dist ? 'about ' + lyShort(dist.mid).replace('light ', '') + ' before it reached you' : dist ? (dist.range ? 'between ' + yearsWords(dist.lo) + ' and ' + yearsWords(dist.hi) + ' years ago' : 'about ' + yearsWords(dist.mid) + ' years ago') : '';
    const f = fieldOf(p);
    let h = `<span class="chip" style="color:var(${KIND[t.kind].css})"><i></i>${esc(t.type || KIND[t.kind].name)}</span> <span class="chip">${esc(t.id)}</span>`;
    h += `<div class="hero" id="hero"><img src="${urlOf(p, 'thumb')}" data-full="${esc(p.id)}" alt="Your picture of ${esc(label(t))}" style="transform:rotate(${+p.rot || 0}deg)"></div>`;
    if (list.length > 1) h += '<div class="shots">' + list.map(x => `<button type="button" data-shot="${esc(x.id)}" class="${x.id === p.id ? 'on' : ''}" aria-label="Show this shot"><img class="thumb" src="${urlOf(x, 'thumb')}" alt=""></button>`).join('') + '</div>';
    h += `<p class="fine">${esc(shotLine(p))}${list.length > 1 ? '. You have shot it ' + list.length + ' times.' : ''}</p>`;
    h += '<dl class="facts">';
    if (a.d) h += `<dt>Distance</dt><dd>${esc(a.d)}${a.ds ? '<small>' + esc(a.ds) + '</small>' : ''}</dd>`;
    if (years) h += `<dt>Its light left</dt><dd>${years}</dd>`;
    if (a.s) h += `<dt>Size</dt><dd>${esc(a.s)}</dd>`;
    if (a.m) h += `<dt>Mass</dt><dd>${esc(a.m)}</dd>`;
    if (a.a) h += `<dt>Age</dt><dd>${esc(a.a)}</dd>`;
    h += '</dl>';
    if (a.l) h += `<span class="lbl">What it is</span><p class="txt">${esc(a.l)}</p>`;
    if (KINDTXT[t.kind]) h += `<p class="txt" style="color:var(--dim)">${esc(KINDTXT[t.kind])}</p>`;
    if (a.f) h += `<span class="lbl">Found by</span><p class="txt">${esc(a.f)}</p>`;
    if (a.x && a.x.length) h += '<span class="lbl">Worth knowing</span><ul class="x">' + a.x.map(x => '<li>' + esc(x) + '</li>').join('') + '</ul>';
    h += `<div class="acts">${t.solar ? '' : '<button type="button" class="pri" data-act="d3">See it in 3D</button>'}<button type="button" ${t.solar ? 'class="pri" ' : ''}data-act="fly">Fly to it</button><button type="button" data-act="rot">Turn picture</button><button type="button" data-act="retarget">Wrong target?</button><button type="button" class="dang" data-act="del">Remove this shot</button></div>`;
    if (t.solar) h += `<p class="note">${t.id === 'Moon' ? 'The Moon goes around Earth, so it is drawn beside Earth, in the direction you saw it when you took this picture.' : 'Planets move, so this one is drawn where it was when you took this picture, from NASA JPL\'s orbit table, and your picture faces Earth.'} The picture is drawn at its real size out there, as a Seestar S30 Pro frame of ${f.aw.toFixed(2)} by ${f.ah.toFixed(2)} degrees.</p>`;
    else h += `<p class="note">Placed at its measured distance and true direction. Your picture is drawn at its real size out there, as a Seestar S30 Pro frame of ${f.aw.toFixed(2)} by ${f.ah.toFixed(2)} degrees. If you cropped it, the size will be off. Seestar pictures aren't always north up, so use Turn picture if it looks rotated.</p>`;
    openSheet(label(t), h, 'target');
    $('shBody').dataset.pid = p.id; $('shBody').dataset.tid = t.id;
  }
  function openGhost(t) {
    const a = ABOUT[t.id] || {};
    let h = `<span class="chip" style="color:var(${KIND[t.kind].css})"><i></i>${esc(t.type || KIND[t.kind].name)}</span> <span class="chip">${esc(t.id)}</span>`;
    h += '<p class="muted" style="margin-top:12px">Not in your sky yet. Shoot it and add the picture to light it up.</p>';
    h += '<dl class="facts">';
    if (a.d) h += `<dt>Distance</dt><dd>${esc(a.d)}${a.ds ? '<small>' + esc(a.ds) + '</small>' : ''}</dd>`;
    if (t.mag != null) h += `<dt>Brightness</dt><dd>magnitude ${t.mag}</dd>`;
    if (t.maj) h += `<dt>Size in the sky</dt><dd>${t.maj >= 60 ? (t.maj / 60).toFixed(1) + ' degrees' : Math.round(t.maj) + ' arcminutes'}${t.maj >= 31 ? ', bigger than the full Moon' : ''}</dd>`;
    h += '</dl>';
    if (a.l) h += `<span class="lbl">What it is</span><p class="txt">${esc(a.l)}</p>`;
    h += '<p class="note">Tonight in Sky Planner shows when it clears your trees.</p>';
    openSheet(label(t), h, 'ghost');
  }
  function openPaths() {
    let h = '<p class="muted">Pick a path to follow. Targets you still need show on the map as dashed rings.</p>';
    PATHS.forEach(p => {
      const st = pathState(p), pct = st.total ? Math.round(st.done / st.total * 100) : 0, b = BADGES.find(x => x.path === p.id), on = sel.path === p.id;
      h += `<div class="path ${on ? 'on' : ''}" data-path="${esc(p.id)}"><div class="ph"><svg class="medal" viewBox="0 0 64 64">${medal(b.icon, st.done >= st.total)}</svg><div><h3>${esc(p.name)}</h3></div></div>`;
      h += `<p>${esc(p.blurb)}</p><div class="prog"><i style="width:${pct}%"></i></div><div class="meta"><span>${st.done} of ${st.total}</span><span>${st.done >= st.total ? 'Complete' : pct + '%'}</span></div>`;
      h += `<div class="row"><button type="button" data-follow="${esc(p.id)}" class="${on ? '' : 'pri'}">${on ? 'Stop following' : 'Follow on the map'}</button><button type="button" data-open="${esc(p.id)}">Steps</button></div><div class="tg">`;
      st.steps.forEach(s => { h += `<button type="button" class="step ${s.done ? 'done' : ''}" data-step="${s.t ? s.t.id : (s.ghosts[0] ? s.ghosts[0].id : '')}" data-done="${s.done ? 1 : 0}"><span class="ck">${s.done ? '&#10003;' : ''}</span><span><b>${esc(s.title)}</b><span>${esc(s.sub)}</span></span></button>`; });
      h += '</div></div>';
    });
    openSheet('Paths', h, 'paths');
  }
  function openBadges(focus) {
    const got = store.get('badges', {}), { s } = earnedNow(), n = s.n;
    const ri = RANKS.reduce((a, r, i) => n >= r[0] ? i : a, 0), nx = RANKS[ri + 1];
    let h = `<div class="bdetail"><svg class="medal" viewBox="0 0 64 64">${medal('spark', n > 0)}</svg><div><b>${RANKS[ri][1]}</b><p>${n} target${n === 1 ? '' : 's'} in your sky. ${nx ? (nx[0] - n) + ' more to ' + nx[1] + '.' : 'Top rank.'}</p></div></div>`;
    if (s.farT) h += `<p class="muted">Your oldest light is from ${esc(label(s.farT))}. It set out ${s.farT.dist.range ? 'between ' + yearsWords(s.farT.dist.lo) + ' and ' + yearsWords(s.farT.dist.hi) : 'about ' + yearsWords(s.farT.dist.mid)} years ago.</p>`;
    const earned = BADGES.filter(b => got[b.id]).length;
    h += `<span class="lbl">${earned} of ${BADGES.length} badges</span><div class="bgrid">`;
    BADGES.forEach(b => {
      const on = !!got[b.id], when = on ? new Date(got[b.id]).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
      h += `<button type="button" class="badge ${on ? '' : 'lock'}" data-badge="${esc(b.id)}"><svg class="medal" viewBox="0 0 64 64">${medal(b.icon, on)}</svg><b>${esc(b.name)}</b><span>${on ? when : esc(b.how)}</span></button>`;
    });
    h += '</div>';
    openSheet('Badges', h, 'badges');
    store.set('seen', Object.keys(got).length); $('badgeDot').hidden = true;
  }
  function openMore() {
    let h = '<span class="lbl">Keep your sky safe</span><p class="muted">Your pictures live only in this browser. Deleting the home screen icon or clearing website data erases them. Save a backup file now and then.</p>';
    h += '<div class="acts"><button type="button" class="pri" data-act="backup">Save a backup</button><button type="button" data-act="restore">Restore a backup</button></div>';
    const loose = PICS.filter(p => !p.tid && !p.nt).length, aside = PICS.filter(p => !p.tid && p.nt).length;
    if (loose) h += `<span class="lbl">Waiting for a target</span><p class="muted">${loose} picture${loose === 1 ? '' : 's'} saved here without a target yet.</p><div class="acts"><button type="button" class="pri" data-act="match">Match them now</button></div>`;
    if (aside) h += `<p class="muted">${aside} picture${aside === 1 ? '' : 's'} set aside as not a target.</p><div class="acts"><button type="button" data-act="unaside">Sort them again</button></div>`;
    h += `<span class="lbl">Graphics</span><div class="acts"><button type="button" data-act="lite" aria-pressed="${LITE}">${LITE ? 'Lighter graphics is on' : 'Use lighter graphics'}</button></div><p class="fine">Lighter graphics draws fewer stars and smaller pictures. It's on by default for older iPads.</p>`;
    h += '<span class="lbl">How this map works</span>';
    h += '<p class="txt">Each target sits in its true direction from the Sun, at its measured distance in light years. Distances come from the Sky Planner target notes. Where sources disagree, the target sits at the middle of the range and the range is shown.</p>';
    h += '<p class="txt">The map uses one true scale throughout. Zooming out from the Sun to the farthest galaxy covers a range of almost a million times, so labels and round thumbnails stay readable at any zoom, and your real picture takes over as you get close.</p>';
    h += '<p class="txt">The Milky Way is a sketch built from its known shape: a central bar, four spiral arms and the Sun about 26,700 light years from the center (GRAVITY Collaboration 2019). It isn\'t a map of real stars. The background stars near home are real, from the Hipparcos catalog to magnitude 5.6.</p>';
    h += '<p class="txt">See it in 3D, on any one picture, finds the real stars in your picture and lifts each one out to its measured distance. Star positions, brightness and colour come from Gaia DR3 (ESA). Distances come from Bailer-Jones and others, 2021. Star names come from SIMBAD (CDS, Strasbourg). Cluster members come from Hunt and Reffert, 2023. Glowing gas and galaxies stay a flat layer at their measured distance, because their true 3D shape is not known.</p>';
    h += '<p class="fine">3D drawing by three.js (MIT license). Background star data from d3-celestial, copyright 2015 Olaf Frohn (BSD 3-clause). Reading the words printed on pictures uses Tesseract.js (Apache 2.0), on this device only.</p>';
    h += '<span class="lbl">Start over</span><div class="acts"><button type="button" class="dang" data-act="erase">Erase My Sky</button></div>';
    openSheet('More', h, 'more');
  }

  /* target picker, a tap list so no keyboard is needed */
  let pickCb = null;
  function openPicker(title, guess, cb) {
    pickCb = cb;
    let h = '<input type="search" id="pq" placeholder="Search, like M42 or Veil" aria-label="Search targets" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"><div class="plist" id="plist"></div>';
    openSheet(title, h, 'picker', true);
    const g = findTarget(guess);
    const draw = q => {
      const k = norm(q);
      let L = CAT.slice().sort((a, b) => (a.solar ? 0 : a.isM ? 1 : 2) - (b.solar ? 0 : b.isM ? 1 : 2) || (a.solar && b.solar ? SOLAR_ORDER.indexOf(a.id) - SOLAR_ORDER.indexOf(b.id) : 0) || a.mnum - b.mnum || a.id.localeCompare(b.id, 'en', { numeric: true }));
      if (k) L = L.filter(t => t.key.indexOf(k) >= 0 || t.nkey.indexOf(k) >= 0 || t.akey.indexOf(k) >= 0);
      let out = '';
      if (g && !k) out += row(g, true);
      out += L.slice(0, 80).map(t => row(t, false)).join('');
      if (!out) out = '<p class="muted">Nothing matches. Try the catalog number, like NGC 7000.</p>';
      $('plist').innerHTML = out;
    };
    const row = (t, best) => `<button type="button" class="prow ${best ? 'best' : ''}" data-pick="${esc(t.id)}"><i style="background:var(${KIND[t.kind].css})"></i><span><b>${esc(label(t))}</b><span>${esc(t.id !== label(t) ? t.id : KIND[t.kind].name)}${t.also.length ? ', also called ' + esc(t.also.join(', ')) : ''}${best ? ', best guess from the file name' : ''}</span></span></button>`;
    $('pq').addEventListener('input', e => draw(e.target.value)); draw('');
  }

  /* pictures that need a target. Look-alikes are asked about together, with the closest sorted targets as quick picks.
     Pictures matched only by how they look are listed for a quick check. */
  let pending = [];
  const SOLO = new Set(), UNDO = [], OPENG = new Set(); /* pictures you took out of a group, steps you can undo, groups showing every picture */
  function groupsOf(list) {
    const S = window.MySkySort, gs = [];
    starGroups.forEach(g => { const m = g.filter(p => list.includes(p) && !SOLO.has(p)); if (m.length) gs.push(m); });
    list.filter(p => !gs.some(g => g.includes(p))).forEach(p => {
      const g = S && p.sig && !SOLO.has(p) ? gs.find(g => !SOLO.has(g[0]) && g.some(o => o.sig && S.alike(p.sig, o.sig) >= GROUP)) : null;
      if (g) g.push(p); else gs.push([p]);
    });
    return gs;
  }
  const snap = ps => ps.map(p => ({ p, tid: p.tid || null, by: p.by || null, nt: p.nt || 0, m3d: p.m3d || null }));
  function remember(what, ps) { UNDO.push({ what, s: snap(ps) }); if (UNDO.length > 30) UNDO.shift(); }
  async function undoLast() {
    const u = UNDO.pop(); if (!u) return;
    for (const x of u.s) { x.p.tid = x.tid; x.p.by = x.by; x.p.nt = x.nt; x.p.m3d = x.m3d; if (!x.tid) delete x.p.tid; if (!x.nt) delete x.p.nt; await DB.put(x.p); if (!x.tid && !x.nt && !pending.includes(x.p)) pending.push(x.p); }
    await sync(true); toast('Undone. ' + u.what); openMatch();
  }
  function guessesFor(g) {
    const S = window.MySkySort, sc = {};
    if (S) g.forEach(p => PICS.forEach(o => { if (o.tid && o.sig && p.sig) { const v = S.alike(p.sig, o.sig); if (v >= MAYBE && v > (sc[o.tid] || 0)) sc[o.tid] = v; } }));
    g.forEach(p => String(p.guess || '').split(' or ').forEach(x => { const t = findTarget(x); if (t && !sc[t.id]) sc[t.id] = 0.69; }));
    return Object.keys(sc).sort((a, b) => sc[b] - sc[a]).slice(0, 3).map(id => BY[norm(id)]).filter(Boolean);
  }
  let groups = [], matchFull = false;
  function openMatch() {
    pending = pending.filter(p => !p.tid);
    const look = lastSort ? lastSort.look.filter(p => p.by === 'look' && PICS.includes(p)) : [];
    if (!pending.length && !look.length) { closeSheet(); lastSort = null; return; }
    let h = '';
    if (lastSort) {
      const bits = [];
      if (lastSort.name) bits.push(lastSort.name + ' by the file name');
      if (lastSort.mark) bits.push(lastSort.mark + ' by the words printed on the picture');
      if (lastSort.look.length) bits.push(lastSort.look.length + ' by stars that line up with a picture already sorted');
      if (bits.length) h += '<p class="muted">Sorted ' + bits.join(', ') + (lastSort.skipped ? '. Skipped ' + lastSort.skipped + ' exact repeats.' : '.') + '</p>';
    }
    if (UNDO.length) h += `<div class="undo"><span>${esc(UNDO[UNDO.length - 1].what)}</span><button type="button" data-undo>Undo</button></div>`;
    groups = groupsOf(pending);
    if (groups.length) {
      h += '<span class="lbl">Which target is this?</span><p class="fine">Tap a picture to see it big. Tap the small &times; to take it out of a group. Planets and the Moon are in the list too.</p>';
      groups.forEach((g, gi) => {
        const gu = guessesFor(g), all = OPENG.has(g[0].id) || g.length <= 8, show = all ? g : g.slice(0, 7);
        h += `<div class="mgrp"><div class="mthumbs">${show.map(p => `<span class="tb"><button type="button" class="tv" data-view="${esc(p.id)}" aria-label="See this picture big"><img class="thumb" src="${urlOf(p, 'thumb')}" alt=""></button>${g.length > 1 ? `<button type="button" class="tx" data-solo="${esc(p.id)}" aria-label="Take this picture out of the group">&times;</button>` : ''}</span>`).join('')}${all ? '' : `<button type="button" class="more" data-gall="${gi}">+${g.length - show.length} more</button>`}</div>`;
        h += `<p>${g.length > 1 ? g.length + ' pictures that look alike' : esc(g[0].fname)}</p><div class="acts">`;
        gu.forEach(t => { h += `<button type="button" data-gpick="${gi}" data-tid="${esc(t.id)}">${esc(label(t))}</button>`; });
        h += `<button type="button" class="pri" data-gsearch="${gi}">${gu.length ? 'Something else' : 'Pick'}</button></div>`;
        h += `<div class="acts sm">${g.length > 1 ? `<button type="button" data-gsplit="${gi}">Split up</button>` : ''}<button type="button" data-gskip="${gi}">Skip for now</button><button type="button" data-gnt="${gi}">Not a target</button></div></div>`;
      });
    }
    if (look.length) {
      h += '<span class="lbl">Matched by their stars, please check</span>';
      look.forEach(p => {
        const o = PICS.find(x => x.id === p.like), t = BY[norm(p.tid)];
        h += `<div class="mrow lk"><img class="thumb" src="${urlOf(p, 'thumb')}" alt="">${o ? `<img class="thumb" src="${urlOf(o, 'thumb')}" alt="">` : ''}<div><b>${esc(t ? label(t) : p.tid)}</b><span>${esc(p.fname)}</span></div><button type="button" data-lookok="${esc(p.id)}">Right</button><button type="button" data-match="${esc(p.id)}">Change</button></div>`;
      });
    }
    h += '<div class="acts"><button type="button" data-act="skipmatch">Done for now</button></div>';
    const keep = sheetKind === 'match' && !$('sheet').classList.contains('off') ? $('shBody').scrollTop : 0;
    openSheet(pending.length ? 'Sort ' + pending.length + ' picture' + (pending.length === 1 ? '' : 's') : 'Check the matches', h, 'match', matchFull);
    if (keep) $('shBody').scrollTop = keep;
  }
  async function setGroup(g, id) {
    remember((g.length === 1 ? 'Put 1 picture' : 'Put ' + g.length + ' pictures') + ' in ' + label(BY[norm(id)]) + '.', g);
    for (const p of g) { p.tid = id; p.by = 'you'; p.m3d = null; await DB.put(p); }
    pending = pending.filter(p => !g.includes(p));
    await sync(true); toast(g.length + ' picture' + (g.length === 1 ? '' : 's') + ' in ' + label(BY[norm(id)]));
    openMatch();
  }

  /* when the 3D view can't start, your sky still shows as a list, nearest first */
  function drawFlat() {
    const el = $('flat'); if (!el) return;
    const ids = Object.keys(MINE).map(id => BY[norm(id)]).sort((a, b) => (a.dist ? a.dist.mid : 1e12) - (b.dist ? b.dist.mid : 1e12));
    let h = '<p>This device couldn\'t start the 3D view, so your sky shows as a list, nearest first.</p>';
    if (ids.length) h += '<div class="flat">' + ids.map(t => `<button type="button" data-flat="${esc(t.id)}"><img class="thumb" src="${urlOf(MINE[t.id][0], 'thumb')}" alt=""><b>${esc(label(t))}</b><span>${t.dist ? lyShort(t.dist.mid) : ''}</span></button>`).join('') + '</div>';
    el.innerHTML = ids.length ? h : ''; el.classList.toggle('has', !!ids.length);
  }

  /* ---------- small UI bits ---------- */
  let toastT = 0;
  function toast(s, ms) { const el = $('toast'); el.textContent = s; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), ms || 2800); }
  function ask(title, text, yes, no) {
    return new Promise(ok => {
      const d = document.createElement('div'); d.className = 'dlg';
      d.innerHTML = `<div class="box" role="alertdialog"><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="acts"><button type="button" data-a="0">${esc(no || 'Cancel')}</button><button type="button" class="pri" data-a="1">${esc(yes)}</button></div></div>`;
      d.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (b || e.target === d) { d.remove(); ok(b && b.dataset.a === '1'); } });
      $('stage').appendChild(d);
    });
  }
  function busy(txt, k) { if (txt == null) { $('busy').hidden = true; return; } $('busy').hidden = false; $('busyTxt').textContent = txt; $('busyBar').style.width = Math.round((k || 0) * 100) + '%'; }
  let tipShown = false;
  function showTip() { if (tipShown || store.get('tipDone', false)) return; tipShown = true; $('tip').hidden = false; setTimeout(hideTip, 7000); }
  function hideTip() { if ($('tip').hidden) return; $('tip').style.opacity = 0; setTimeout(() => { $('tip').hidden = true; }, 600); store.set('tipDone', true); }

  /* badge celebration, one after another */
  const queue = []; let celebrating = false;
  function celebrate(b) { queue.push(b); if (!celebrating) nextCelebration(); }
  function nextCelebration() {
    const b = queue.shift(); if (!b) { celebrating = false; return; }
    celebrating = true;
    const d = document.createElement('div'); d.className = 'celebrate';
    d.innerHTML = `<div class="box"><div class="rays"><svg class="medal" viewBox="0 0 64 64">${medal(b.icon, true)}</svg></div><div class="k">${b.rank ? 'New rank' : 'Badge earned'}</div><h2>${esc(b.name)}</h2><p>${esc(b.how)}</p><button type="button" class="pri">Nice</button></div>`;
    $('stage').appendChild(d); requestAnimationFrame(() => d.classList.add('on'));
    for (let i = 0; i < (LITE ? 14 : 28); i++) { const s = document.createElement('i'); s.className = 'spark'; const a = Math.random() * Math.PI * 2, r = 90 + Math.random() * 140; s.style.left = '50%'; s.style.top = '42%'; s.style.setProperty('--dx', Math.cos(a) * r + 'px'); s.style.setProperty('--dy', Math.sin(a) * r + 'px'); s.style.animationDelay = (Math.random() * 0.25) + 's'; d.appendChild(s); }
    const close = () => { d.classList.remove('on'); setTimeout(() => { d.remove(); nextCelebration(); }, 300); };
    d.addEventListener('click', close);
  }

  /* ---------- keeping everything in step ---------- */
  function refreshHud() {
    const { s, out } = earnedNow(), n = s.n;
    $('stats').hidden = n === 0; $('empty').hidden = n > 0;
    $('nTargets').textContent = n;
    $('nFar').textContent = s.farT ? 'farthest ' + lyShort(s.farT.dist.mid) : '';
    const ri = RANKS.reduce((a, r, i) => n >= r[0] ? i : a, 0), nx = RANKS[ri + 1];
    $('rankName').textContent = RANKS[ri][1];
    $('rankNext').textContent = nx ? (nx[0] - n) + ' to ' + nx[1] : 'Top rank';
    $('rankBar').style.width = nx ? Math.round((n - RANKS[ri][0]) / (nx[0] - RANKS[ri][0]) * 100) + '%' : '100%';
    $('rankMedal').innerHTML = medal('spark', n > 0);
    return { s, out, ri };
  }
  async function sync(celebrateNew) {
    MINE = mine();
    if (R) {
      Object.keys(R.objs).forEach(id => { if (!MINE[id]) removeTarget(id); });
      for (const id of Object.keys(MINE)) { const t = BY[norm(id)]; if (t.pos) await placeTarget(t, MINE[id]); }
      setGhosts();
      if (EARTH) EARTH.refresh();
    }
    const before = store.get('rank', 0), { out, ri } = refreshHud(), got = store.get('badges', {}), now = new Date().toISOString();
    let fresh = [];
    Object.keys(out).forEach(id => { if (!got[id]) { got[id] = now; fresh.push(id); } });
    store.set('badges', got);
    if (celebrateNew) {
      if (ri > before && ri > 0) celebrate({ name: RANKS[ri][1], how: 'You reached a new rank with ' + Object.keys(MINE).length + ' targets in your sky.', icon: 'spark', rank: true });
      if (fresh.length > 2) celebrate({ name: fresh.length + ' new badges', how: fresh.map(id => BADGES.find(b => b.id === id).name).join(', '), icon: 'spark' });
      else fresh.forEach(id => celebrate(BADGES.find(b => b.id === id)));
    }
    store.set('rank', ri);
    if (sel.id && !MINE[sel.id] && R) unpeek(); else if (sel.id && R) peek(BY[norm(sel.id)]);
    drawFlat();
    if (Object.keys(got).length > store.get('seen', 0)) $('badgeDot').hidden = false;
    dirty = true;
  }

  /* many pictures at once. Order of clues: the file name, the words the Seestar app prints on the picture,
     then how much it looks like a picture already sorted. Anything still unclear is asked about, alike ones together. */
  const MAYBE = 0.8, GROUP = 0.9;
  async function addFiles(files) {
    files = [...files].filter(f => /^image\//.test(f.type) || /\.(jpe?g|png|tiff?|heic|webp)$/i.test(f.name));
    if (!files.length) return;
    const S = window.MySkySort, M3 = window.Model3D;
    const known = new Set(PICS.map(p => p.fname + '|' + p.size)), shas = new Set(PICS.map(p => p.sha).filter(Boolean)), had = new Set(Object.keys(MINE));
    let i = 0, skipped = 0, bad = 0; const added = [];
    const tick = () => new Promise(r => setTimeout(r, 0));
    /* 1. read each picture once: its file name, an exact fingerprint for repeats, a look fingerprint and its brightest stars */
    ocrUsers++;
    for (const f of files) {
      busy('Reading the name on picture ' + (i + 1) + ' of ' + files.length, i / files.length * 0.8); i++;
      if (known.has(f.name + '|' + f.size)) { skipped++; continue; }
      const buf = await f.arrayBuffer().catch(() => null), h = buf && S ? await S.sha(buf) : null;
      if (h && shas.has(h)) { skipped++; continue; }
      let p = null; try { p = await readFile(f, { buf, sha: h, read: true }); } catch (e) { p = null; }
      if (!p) { bad++; continue; }
      try { await DB.put(p); } catch (e) { ocrUsers--; busy(null); toast('This browser would not save the picture. Storage may be full.', 5000); return; }
      PICS.push(p); added.push(p); known.add(f.name + '|' + f.size); if (h) shas.add(h);
    }
    /* 2. group by stars. A picture whose stars line up with another's shows the same patch of sky,
          whatever the turn, flip, crop or edit. Each picture is checked against the closest looking few groups. */
    const groupsT = {}, loose = [];
    PICS.forEach(p => { if (p.tid && !added.includes(p)) { const g = groupsT[p.tid] = groupsT[p.tid] || { tid: p.tid, m: [], reps: [] }; if (p.pts && g.reps.length < 2) g.reps.push(p); } });
    added.filter(p => p.tid).forEach(p => { const g = groupsT[p.tid] = groupsT[p.tid] || { tid: p.tid, m: [], reps: [] }; g.m.push(p); if (p.pts && g.reps.length < 3) g.reps.push(p); });
    const all = () => Object.values(groupsT).concat(loose);
    const unk = added.filter(p => !p.tid);
    for (let j = 0; j < unk.length; j++) {
      const p = unk[j]; busy('Matching stars, ' + (j + 1) + ' of ' + unk.length, 0.8 + j / unk.length * 0.2); await tick();
      let home = null;
      if (M3 && S && p.pts && p.pts.length >= 10) {
        /* when the printed words named two targets, only those two are tried */
        const cand = all().filter(g => g.reps.length && (!p.hits || (g.tid && p.hits.includes(g.tid)))).map(g => [g, Math.max(...g.reps.map(o => S.alike(p.sig, o.sig)))]).sort((a, b) => b[1] - a[1]).slice(0, 8);
        for (const [g] of cand) { const o = g.reps.find(o => M3.sameStars(p.pts, o.pts)); if (o) { home = g; p.like = o.id; break; } }
      }
      if (home) { home.m.push(p); if (home.reps.length < 3) home.reps.push(p); }
      else loose.push({ tid: null, m: [p], reps: p.pts && p.pts.length >= 10 ? [p] : [] });
    }
    Object.values(groupsT).forEach(g => g.m.forEach(p => { if (!p.tid) { p.tid = g.tid; p.by = 'look'; } }));
    ocrUsers--; if (S && !ocrUsers) S.done();
    for (const p of added) await DB.put(p);
    busy(null);
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
    await sync(true);
    const newT = Object.keys(MINE).filter(id => !had.has(id));
    const cnt = k => added.filter(p => p.by === k).length;
    let msg = added.length + ' picture' + (added.length === 1 ? '' : 's') + ' added';
    if (newT.length) msg += ', ' + newT.length + ' new in your sky';
    if (skipped) msg += '. ' + skipped + ' already here';
    if (bad) msg += '. ' + bad + ' could not be read';
    toast(msg, 4000);
    pending = added.filter(p => !p.tid);
    starGroups = loose.filter(g => !g.tid).map(g => g.m);
    lastSort = { n: added.length, name: cnt('name'), mark: cnt('mark'), look: added.filter(p => p.by === 'look'), skipped };
    if (pending.length || lastSort.look.length) openMatch();
    else if (newT.length) { const t = BY[norm(newT[newT.length - 1])]; if (t.pos && R) { peek(t); viewTarget(t); } else if (t.pos) openTarget(t.id); }
  }
  /* the words printed on a saved picture, read on this device. null when the reader could not start */
  async function readWords(p) {
    const u = await fullUrl(p), img = u && await loadImg(u); if (!img) return { hits: [] };
    const mk = await markOf(img, img.naturalWidth, img.naturalHeight); if (!mk) return null;
    if (!p.taken && mk.date) { p.taken = mk.date; p.how = 'mark'; }
    return mk;
  }
  let starGroups = [];
  let lastSort = null;
  /* Version 4: the name printed on the picture comes first, and is taken only when two reads of it agree.
     Every picture you didn't name yourself is read once more, quietly, one at a time. When the reads differ the
     picture waits for you to pick. Names a phone made up, like 84CDAF0A-BC17, are not read for a catalog number.
     Anything you picked yourself stays as you set it. */
  const NAMES_V = 4;
  let checking = false;
  /* out of view, whether another tab of the app or the whole page: sensors and the name check stop, and pick up on return */
  const awake = { app: false, doc: false, q: [] };
  const asleep = () => awake.app || awake.doc;
  const untilAwake = () => asleep() ? new Promise(r => awake.q.push(r)) : null;
  function setSleep(k, on) {
    const was = asleep(); awake[k] = on; const now = asleep(); if (was === now) return;
    if (EARTH && EARTH.pause) { if (now) EARTH.pause(); else EARTH.resume(); }
    if (!now) { awake.q.splice(0).forEach(r => r()); dirty = true; }
  }
  addEventListener('app:pause', () => setSleep('app', true)); addEventListener('app:resume', () => setSleep('app', false));
  document.addEventListener('visibilitychange', () => setSleep('doc', document.hidden));
  async function recheckNames() {
    if (checking) return;
    const old = PICS.filter(p => (p.idv || 0) < NAMES_V && p.by !== 'you' && !p.nt);
    PICS.forEach(p => { if ((p.idv || 0) < NAMES_V && (p.by === 'you' || p.nt)) { p.idv = NAMES_V; DB.put(p).catch(() => {}); } });
    if (!old.length) return;
    checking = true; ocrUsers++;
    const moved = [], unsure = [];
    let n = 0;
    for (const p of old) {
      n++; if (!PICS.includes(p)) continue;
      if (asleep()) { busy(null); await untilAwake(); }
      busy('Checking the printed name on picture ' + n + ' of ' + old.length, n / old.length);
      let mk; try { mk = await readWords(p); } catch (e) { mk = null; }
      if (mk === null) break; /* the reader didn't start; try again next time */
      const hit = mk.hits || [], two = hit.length > 1 || (hit.length && mk.unsure);
      let t = null;
      if (hit.length === 1 && !mk.unsure) t = hit[0];
      else if (two) { const cur = p.tid && BY[norm(p.tid)]; if (cur && hit.includes(cur)) t = cur; else { p.guess = hit.map(x => x.id).join(' or '); p.hits = hit.map(x => x.id); } }
      if (t) { if (t.id !== p.tid) { moved.push([p, p.tid]); p.tid = t.id; p.m3d = null; } p.by = 'mark'; }
      else if (two || (p.by === 'name' && !targetFromName(p.fname))) { /* two names, or a name read from a made-up file name: ask */
        if (p.tid) unsure.push(p); p.tid = null; p.by = ''; p.m3d = null;
      }
      p.idv = NAMES_V;
      try { await DB.put(p); } catch (e) {}
    }
    busy(null);
    ocrUsers--; if (window.MySkySort && !ocrUsers) window.MySkySort.done();
    checking = false;
    if (!moved.length && !unsure.length) return;
    await sync(false);
    if (moved.length) {
      const t = BY[norm(moved[0][0].tid)], f = BY[norm(moved[0][1])];
      toast(moved.length === 1 ? 'I read the name printed on your picture. It is ' + label(t) + (f ? ', not ' + label(f) : '') + '. Moved it.' : 'I read the names printed on your pictures and moved ' + moved.length + ' of them to the right targets.', 6000);
      if (moved.length === 1 && t && t.pos && R && !sheetOpen()) { peek(t); viewTarget(t); }
    }
    if (unsure.length) { pending = unsure; starGroups = []; openMatch(); }
  }

  /* backup: one file with your pictures and badges, to move to another device or keep safe */
  const b64 = buf => { let s = ''; const a = new Uint8Array(buf); for (let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
  const unb64 = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; };
  async function backup() {
    if (!PICS.length) { toast('Nothing to back up yet'); return; }
    busy('Packing your sky', 0.3);
    const pics = [];
    for (const p of PICS) { const b = p.full || await DB.full(p.id).catch(() => null); if (b) pics.push(Object.assign({}, p, { full: b64(b), thumb: b64(p.thumb) })); }
    const data = { app: 'mysky', v: 1, made: new Date().toISOString(), badges: store.get('badges', {}), pics };
    const blob = new Blob([JSON.stringify(data)], { type: 'application/json' }), name = 'my-sky-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    busy(null);
    const file = new File([blob], name, { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'My Sky backup' }); return; } catch (e) { if (e && e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    toast('Backup saved as ' + name, 4000);
  }
  const IDOK = /^[a-z0-9]{6,24}$/;
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  function cleanPic(q) {
    if (!q || typeof q !== 'object' || typeof q.full !== 'string' || typeof q.thumb !== 'string') return null;
    let full, thumb; try { full = unb64(q.full); thumb = unb64(q.thumb); } catch (e) { return null; }
    /* My Sky only ever saves JPEG pictures, so anything else in a backup is not one of yours */
    const isJpg = b => { const a = new Uint8Array(b, 0, Math.min(3, b.byteLength)); return a.length === 3 && a[0] === 0xFF && a[1] === 0xD8 && a[2] === 0xFF; };
    if (!isJpg(full) || !isJpg(thumb) || full.byteLength > 40e6) return null;
    const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : null, num = v => typeof v === 'number' && isFinite(v) ? v : 0;
    const nums = v => Array.isArray(v) ? v.filter(x => typeof x === 'number' && isFinite(x)) : null;
    const p = {};
    ['fname', 'added', 'taken', 'guess', 'sha', 'how', 'filter', 'like'].forEach(k => { const v = str(q[k], 200); if (v != null) p[k] = v; });
    const known = v => typeof v === 'string' && BY[norm(v)] ? BY[norm(v)].id : null; /* only targets in the app's own catalog */
    p.tid = known(q.tid); p.by = p.tid && ['you', 'mark', 'name', 'look'].includes(q.by) ? q.by : '';
    ['size', 'w', 'h', 'idv'].forEach(k => { p[k] = num(q[k]); }); if (q.nt) p.nt = 1;
    ['frames', 'exp'].forEach(k => { p[k] = typeof q[k] === 'number' && isFinite(q[k]) ? q[k] : null; });
    if (Array.isArray(q.hits)) { p.hits = q.hits.map(known).filter(Boolean).slice(0, 8); if (!p.hits.length) delete p.hits; }
    if (Array.isArray(q.sig)) p.sig = nums(q.sig);
    if (Array.isArray(q.pts)) p.pts = q.pts.filter(a => Array.isArray(a)).map(nums);
    p.m3d = null; /* worked out again on the device the first time you open it in 3D */
    p.id = typeof q.id === 'string' && IDOK.test(q.id) ? q.id : newId();
    p.rot = [0, 90, 180, 270].includes(+q.rot) ? +q.rot : 0;
    p.full = full; p.thumb = thumb;
    return p;
  }
  function restore() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return;
      if (f.size > 800e6) { toast('That file is too big to be a My Sky backup'); return; }
      busy('Reading the backup', 0.2);
      let d; try { d = JSON.parse(await f.text()); } catch (e) { busy(null); toast('That file is not a My Sky backup'); return; }
      if (!d || d.app !== 'mysky' || !Array.isArray(d.pics)) { busy(null); toast('That file is not a My Sky backup'); return; }
      const have = new Set(PICS.map(p => p.id)); let n = 0;
      /* a backup file can come from anywhere, so only plain, checked values go into your sky */
      for (const q of d.pics) {
        const p = cleanPic(q); if (!p || have.has(p.id)) continue;
        have.add(p.id); await DB.put(p); PICS.push(p); n++; if (!p.tid && !p.nt && !pending.includes(p)) pending.push(p); /* unknown target: you pick it */
      }
      const got = store.get('badges', {}), known = new Set(BADGES.map(b => b.id)), bd = d.badges && typeof d.badges === 'object' ? d.badges : {};
      Object.keys(bd).forEach(k => { const v = bd[k]; if (known.has(k) && !got[k] && typeof v === 'string' && !isNaN(Date.parse(v))) got[k] = new Date(v).toISOString(); });
      store.set('badges', got);
      busy(null); await sync(false); closeSheet(); toast(n + ' picture' + (n === 1 ? '' : 's') + ' restored'); zoomTo('mine');
    };
    inp.click();
  }

  /* ---------- wiring ---------- */
  function bindUi() {
    document.querySelectorAll('input[data-add]').forEach(inp => inp.addEventListener('change', () => { const f = inp.files; addFiles(f).finally(() => { inp.value = ''; }); }));
    $('zooms').addEventListener('click', e => { const b = e.target.closest('[data-z]'); if (!b) return; closeSheet(); if (sel.id) unpeek(); zoomTo(b.dataset.z); hideTip(); });
    $('pathsBtn').addEventListener('click', openPaths);
    $('badgesBtn').addEventListener('click', () => openBadges());
    $('rankBtn').addEventListener('click', () => openBadges());
    $('moreBtn').addEventListener('click', openMore);
    $('shClose').addEventListener('click', closeSheet);
    $('shFull').addEventListener('click', () => { const on = !$('sheet').classList.contains('full'); fullSheet(on); if (sheetKind === 'match') matchFull = on; });
    $('shMin').addEventListener('click', tuckSheet);
    $('shPill').addEventListener('click', untuckSheet);
    $('pkMain').addEventListener('click', () => { if (sel.id) openTarget(sel.id); });
    $('pkX').addEventListener('click', () => { closeSheet(); unpeek(); });
    $('pkPrev').addEventListener('click', () => hop(-1));
    $('pkNext').addEventListener('click', () => hop(1));
    $('fromEarthBtn').addEventListener('click', () => { closeSheet(); if (sel.id) unpeek(); hideTip(); goEarth(); });
    $('stage').addEventListener('click', e => { const b = e.target.closest('[data-flat]'); if (b) openTarget(b.dataset.flat); });
    $('shBody').addEventListener('click', async e => {
      const q = s => e.target.closest(s), body = $('shBody');
      let b;
      if ((b = q('[data-shot]'))) { openTarget(body.dataset.tid, b.dataset.shot); return; }
      if (q('#hero')) { viewer(body.dataset.pid); return; }
      if ((b = q('[data-pick]'))) { const cb = pickCb; pickCb = null; cb && cb(b.dataset.pick); return; }
      if ((b = q('[data-match]'))) { const p = PICS.find(x => x.id === b.dataset.match); openPicker('Which target is this?', p.guess, async id => { remember('Changed ' + p.fname + '.', [p]); p.tid = id; p.by = 'you'; p.m3d = null; await DB.put(p); pending = pending.filter(x => x !== p); await sync(true); toast(label(BY[norm(id)]) + ' is in your sky'); openMatch(); }); return; }
      if ((b = q('[data-gpick]'))) { const g = groups[+b.dataset.gpick]; if (g) await setGroup(g, b.dataset.tid); return; }
      if ((b = q('[data-view]'))) { viewer(b.dataset.view); return; }
      if (q('[data-undo]')) { await undoLast(); return; }
      if ((b = q('[data-solo]'))) { const p = PICS.find(x => x.id === b.dataset.solo); if (p) { SOLO.add(p); toast('Taken out of the group. It has its own row now.'); openMatch(); } return; }
      if ((b = q('[data-gall]'))) { const g = groups[+b.dataset.gall]; if (g) { OPENG.add(g[0].id); openMatch(); } return; }
      if ((b = q('[data-gsplit]'))) { const g = groups[+b.dataset.gsplit]; if (g) { g.forEach(p => SOLO.add(p)); toast('Split into ' + g.length + ' rows'); openMatch(); } return; }
      if ((b = q('[data-gskip]'))) { const g = groups[+b.dataset.gskip]; if (g) { remember('Skipped ' + g.length + ' picture' + (g.length === 1 ? '' : 's') + '.', g); pending = pending.filter(p => !g.includes(p)); toast('Skipped. Match them any time from More.'); openMatch(); } return; }
      if ((b = q('[data-gnt]'))) { const g = groups[+b.dataset.gnt]; if (g) { remember('Set ' + g.length + ' picture' + (g.length === 1 ? '' : 's') + ' aside as not a target.', g); for (const p of g) { p.nt = 1; await DB.put(p); } pending = pending.filter(p => !g.includes(p)); toast('Set aside. They stay saved, out of your sky.'); openMatch(); } return; }
      if ((b = q('[data-gsearch]'))) { const g = groups[+b.dataset.gsearch]; if (g) openPicker('Which target is this?', g[0].guess, id => setGroup(g, id)); return; }
      if ((b = q('[data-lookok]'))) { const p = PICS.find(x => x.id === b.dataset.lookok); if (p) { p.by = 'you'; await DB.put(p); } openMatch(); return; }
      if ((b = q('[data-follow]'))) { sel.path = sel.path === b.dataset.follow ? null : b.dataset.follow; store.set('path', sel.path); setGhosts(); openPaths(); if (sel.path) { closeSheet(); zoomTo('mine'); toast('Dashed rings are the targets this path still needs'); } return; }
      if ((b = q('[data-open]'))) { const el = b.closest('.path'); el.classList.toggle('open'); b.textContent = el.classList.contains('open') ? 'Hide steps' : 'Steps'; return; }
      if ((b = q('[data-step]'))) { const id = b.dataset.step; if (!id) return; const t = BY[norm(id)]; if (b.dataset.done === '1') { closeSheet(); peek(t); viewTarget(t); } else openGhost(t); return; }
      if ((b = q('[data-badge]'))) { const bd = BADGES.find(x => x.id === b.dataset.badge), got = store.get('badges', {}); toast(got[bd.id] ? bd.name + ', earned' : 'To earn it: ' + bd.how.charAt(0).toLowerCase() + bd.how.slice(1), 3500); return; }
      if (!(b = q('[data-act]'))) return;
      const act = b.dataset.act, p = PICS.find(x => x.id === body.dataset.pid);
      if (act === 'd3') {
        const t = BY[norm(body.dataset.tid)];
        if (!window.MySkyDepth || !window.Model3D) { toast('The 3D picture view did not load. Check your connection and reopen My Sky.'); return; }
        MySkyDepth.open({ url: await fullUrl(p), lite: LITE, target: t, label: label(t), saved: p.m3d || null, taken: p.taken ? Date.parse(p.taken) || null : null,
          save: async sv => { p.m3d = sv; try { await DB.put(p); } catch (e) { } } });
        return;
      }
      if (act === 'fly') { const t = BY[norm(body.dataset.tid)]; if (!R) { toast('This device could not start the 3D view'); return; } if (!t || !t.pos) { toast('No measured distance for this one, so it has no place in space yet'); return; } peek(t); closeSheet(); viewTarget(t); } /* the side panel covers the middle on an iPad, so it closes too */
      else if (act === 'rot') { p.rot = ((p.rot || 0) + 90) % 360; await DB.put(p); await sync(false); openTarget(p.tid, p.id); }
      else if (act === 'retarget') { openPicker('Which target is this?', p.guess, async id => { p.tid = id; p.m3d = null; await DB.put(p); await sync(true); const t = BY[norm(id)]; toast('Moved to ' + label(t)); if (t.pos) { viewTarget(t); openTarget(t.id, p.id); } else closeSheet(); }); }
      else if (act === 'del') { if (!(await ask('Remove this shot?', 'It is deleted from this device. Badges you already earned stay.', 'Remove'))) return; await DB.del(p.id); dropUrls(p); PICS = PICS.filter(x => x !== p); await sync(false); closeSheet(); toast('Removed'); }
      else if (act === 'backup') backup();
      else if (act === 'restore') restore();
      else if (act === 'lite') { LITE = !LITE; store.set('lite', LITE); toast('Reloading with the new setting'); setTimeout(() => location.reload(), 700); }
      else if (act === 'erase') { if (!(await ask('Erase My Sky?', 'This deletes every picture and badge in My Sky on this device. Save a backup first if you might want them back.', 'Erase'))) return; await DB.clear(); PICS.forEach(dropUrls); PICS = []; ['badges', 'rank', 'seen', 'path'].forEach(k => localStorage.removeItem('mysky:' + k)); sel.path = null; await sync(false); closeSheet(); zoomTo('galaxy'); toast('My Sky is empty'); }
      else if (act === 'skipmatch') { const left = pending.length; pending = []; lastSort = null; closeSheet(); if (!left) return; toast('They stay saved. Match them any time from More.', 4000); }
      else if (act === 'match') { pending = PICS.filter(x => !x.tid && !x.nt); starGroups = []; openMatch(); }
      else if (act === 'unaside') { const ps = PICS.filter(x => !x.tid && x.nt); for (const p of ps) { delete p.nt; await DB.put(p); } pending = ps; starGroups = []; openMatch(); }
    });
    const rb = $('redBtn');
    const paintRed = () => { rb.setAttribute('aria-pressed', String(isRed())); dirty = true; if (R) Object.keys(MINE).forEach(id => { const t = BY[norm(id)]; if (t.pos) placeTarget(t, MINE[id]); }); };
    rb.addEventListener('click', () => { const on = !isRed(); document.documentElement.classList.toggle('red', on); store.set('red', on); });
    new MutationObserver(paintRed).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    rb.setAttribute('aria-pressed', String(isRed()));
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { if (sheetOpen()) closeSheet(); else if (sel.id) unpeek(); }
      if (sel.id && !sheetOpen() && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) hop(e.key === 'ArrowRight' ? 1 : -1);
    });
  }
  function viewer(pid) {
    const p = PICS.find(x => x.id === pid); if (!p) return;
    const d = document.createElement('div'); d.className = 'viewer';
    d.innerHTML = `<img src="${urlOf(p, 'thumb')}" data-full="${esc(p.id)}" alt="" style="rotate:${+p.rot || 0}deg"><button type="button" class="x" aria-label="Close">&times;</button><p>Tap the picture to zoom</p>`;
    d.querySelector('img').addEventListener('click', e => { e.stopPropagation(); e.target.classList.toggle('z'); });
    d.addEventListener('click', () => d.remove());
    $('stage').appendChild(d); fillFull(d);
  }

  /* ---------- test hook, only with #test in the address: made-up pictures, nothing private ---------- */
  const errs = [];
  if (TEST) { addEventListener('error', e => errs.push(String(e.message))); addEventListener('unhandledrejection', e => errs.push(String(e.reason && e.reason.message || e.reason))); }
  async function fakeFiles(n) {
    const ids = ['M 42', 'M 31', 'M 13', 'NGC 6992', 'M 1', 'M 57', 'M 45', 'M 101', 'NGC 7000', 'M 51', 'M 81', 'M 65', 'M 66', 'NGC 3628', 'M 27', 'M 33', 'M 92', 'M 8'];
    const out = [];
    for (let i = 0; i < n; i++) {
      const c = document.createElement('canvas'); c.width = 1920; c.height = 1080; const g = c.getContext('2d');
      g.fillStyle = '#05060a'; g.fillRect(0, 0, 1920, 1080);
      for (let k = 0; k < 400; k++) { g.fillStyle = 'rgba(255,255,255,' + Math.random() + ')'; g.fillRect(Math.random() * 1920, Math.random() * 1080, 2, 2); }
      const gr = g.createRadialGradient(960, 540, 0, 960, 540, 380), h = (i * 47) % 360;
      gr.addColorStop(0, 'hsla(' + h + ',80%,75%,1)'); gr.addColorStop(0.4, 'hsla(' + (h + 40) + ',70%,45%,.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 1920, 1080);
      g.fillStyle = '#fff'; g.font = '700 90px sans-serif'; g.fillText('TEST ' + (i + 1), 70, 140);
      const b = await canvasBlob(c, 0.85), day = 10 + (i % 4), hr = 20 + (i % 7);
      const stamp = '202612' + day + '-' + String(hr % 24).padStart(2, '0') + '1500';
      out.push(new File([b], 'Stacked_' + (60 + i * 37) + '_' + ids[i % ids.length] + '_10.0s_IRCUT_' + stamp + '.jpg', { type: 'image/jpeg' }));
    }
    return out;
  }
  function testPanel() {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:8px;top:110px;z-index:99;display:flex;flex-direction:column;gap:6px;font:12px system-ui;max-width:60vw';
    const gl = (() => { try { const c = document.createElement('canvas'); return c.getContext('webgl2') ? 'webgl2' : c.getContext('webgl') ? 'webgl1' : 'none'; } catch (e) { return 'err'; } })();
    d.innerHTML = '<button type="button" data-t="add">Add 14 test pictures</button><button type="button" data-t="one">Add 1 unknown picture</button><button type="button" data-t="far">Show far stats</button><div id="tinfo" style="background:#000c;color:#9f9;padding:4px;white-space:pre-wrap"></div>';
    const info = () => { $('tinfo').textContent = 'gl ' + gl + ', lite ' + LITE + ', pics ' + PICS.length + ', targets ' + Object.keys(MINE).length + ', r ' + Math.round(cam.r) + (errs.length ? '\nerrors ' + errs.join(' | ') : ''); };
    d.addEventListener('click', async e => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      if (b.dataset.t === 'add') await addFiles(await fakeFiles(14));
      if (b.dataset.t === 'one') { const c = document.createElement('canvas'); c.width = 1600; c.height = 1600; const g = c.getContext('2d'); g.fillStyle = '#123'; g.fillRect(0, 0, 1600, 1600); await addFiles([new File([await canvasBlob(c, 0.8)], 'IMG_test_unknown.jpg', { type: 'image/jpeg' })]); }
      if (b.dataset.t === 'far') { const s = sums(); errs.push('far ' + (s.farT && s.farT.id) + ' near ' + s.near); }
      info();
    });
    $('stage').appendChild(d); info(); setInterval(info, 1500);
  }

  /* ---------- start ---------- */
  async function start() {
    bindUi();
    try { await loadCatalog(); } catch (e) { $('stage').insertAdjacentHTML('beforeend', '<div class="nogl">The target list didn\'t load. Open Sky Planner once with a signal so it can save it for offline use.</div>'); return; }
    try { await DB.open(); PICS = await DB.all(); } catch (e) { PICS = []; toast('This browser is blocking saved pictures, so My Sky can\'t keep them.', 6000); }
    const ok = initGL();
    if (ok) bindInput();
    await sync(false);
    if (ok) {
      const has = Object.keys(MINE).length;
      if (has) { cam.r = 9e8; cam.pitch = 0.6; zoomTo('mine'); showTip(); }
      else { cam.F.set(SUN_GC * 0.55, 0, 0); cam.r = 5e6; flyTo(new T.Vector3(SUN_GC * 0.55, 0, 0), 150000, 0.9, 1.0, 2600); }
      requestAnimationFrame(frame);
    }
    setTimeout(recheckNames, 2500);
    if (TEST) testPanel();
    if (TEST) window.__mysky = { cam, R: () => R, MINE: () => MINE, CAT: () => CAT, BY: () => BY, sums, pathState, PATHS, addFiles, zoomTo, viewTarget, openTarget, openPaths, openBadges, parseDist, DB, sync, PICS: () => PICS };
  }
  start();
})();
