/* Learn while I shoot. Videos and hands-on pieces.
   Loaded by learn/index.html with a plain script tag so the Sky Planner shell saves it for offline use.
   Everything here runs on the device. Nothing is sent anywhere except the video player and sky pictures,
   and those load only when tapped and only with a signal.  ES2017, works on iPad Mini 4 Safari 15. */
var LX = (function () {
'use strict';
var X = null; /* helpers handed over by index.html: h, get, set, toast, go, cat(), targets(), tName(id), kindLesson */
function init(ctx) { X = ctx; }
function isRed() { return document.documentElement.classList.contains('red'); }
function css(name) { return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#fff'; }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
var D2R = Math.PI / 180;

/* ---------- videos ----------
   Each one was checked on Dec 15 2026 as live and allowed to play inside other sites.
   Lengths come from the channel's own listing. start/end trim a longer video to the part that matters. */
var VIDEOS = {
  'k-emission': { id: '0MzWiKjSr9I', t: 'What Is a Nebula?', who: 'NASA Space Place' },
  'k-planetary': { id: 'Aikr9zYQdHE', t: 'Hubble’s Inside the Image, Cat’s Eye Nebula', who: 'NASA Goddard', len: '2 min 54 s' },
  'k-snr': { id: 'K-RHVKM6fOk', t: 'Hubble’s Inside the Image, the Veil Nebula', who: 'NASA Goddard', len: '3 min 27 s', why: 'The Veil is a supernova remnant, so it shows exactly this kind of object.' },
  'k-galaxy': { id: 'rqZGt97rGo8', t: 'Video tour of Hubble’s panoramic view of the Andromeda Galaxy', who: 'ESA Hubble', len: '2 min', why: 'The light in this tour left Andromeda about 2.5 million years ago.' },
  't-M1': { id: 'ZtjUPuc18kA', t: 'Hubble’s Inside the Image, Crab Nebula', who: 'NASA Goddard', len: '2 min 42 s' },
  't-M42': { id: 'xCFg5udYbAg', t: 'Flight Through Orion Nebula in Visible and Infrared Light', who: 'NASA', len: '3 min 4 s' },
  't-M31': { id: 'rqZGt97rGo8', t: 'Video tour of Hubble’s panoramic view of the Andromeda Galaxy', who: 'ESA Hubble', len: '2 min' },
  'n-polaris': { id: 'k0xVTMlJrH4', t: 'How To ALWAYS Find The North Star, the Big Dipper part', who: 'Ian Lauer Astro', len: 'about 1 and a half min', start: 123, end: 219 },
  'n-radec': { id: 'S0R8M7CQbVA', t: 'Where is it? Celestial coordinates explained', who: 'Nebula Photos', len: '5 min' }
};

function videoBlock(lid) {
  var v = VIDEOS[lid]; if (!v) return null;
  var h = X.h;
  var watchUrl = 'https://www.youtube.com/watch?v=' + v.id + (v.start ? '&t=' + v.start + 's' : '');
  var box = h('div', { class: 'vid' });
  var note = h('p', { class: 'fine' });
  function idle() {
    box.textContent = '';
    box.appendChild(h('div', { class: 'lbl', text: 'Watch, ' + (v.len || 'short video') }));
    box.appendChild(h('button', { type: 'button', class: 'vplay', 'aria-label': 'Play ' + v.t, onclick: play }, [
      h('span', { class: 'tri', 'aria-hidden': 'true' }),
      h('span', { class: 't' }, [h('b', { text: v.t }), h('small', { text: v.who })])
    ]));
    if (v.why) box.appendChild(h('p', { class: 'fine', text: v.why }));
    box.appendChild(note);
    box.appendChild(h('a', { href: watchUrl, target: '_blank', rel: 'noopener', class: 'fine', text: 'Open on YouTube instead' }));
    status();
  }
  function status() {
    if (!navigator.onLine) note.textContent = 'No signal right now, so the video can’t play. The rest of this lesson works offline.';
    else if (isRed()) note.textContent = 'Videos are bright. Red mode tints the player, but it’s still best watched before you head out.';
    else note.textContent = 'Plays here when you tap it. Needs a signal.';
  }
  function play() {
    if (!navigator.onLine) { status(); X.toast('This video needs internet'); return; }
    var src = 'https://www.youtube-nocookie.com/embed/' + v.id + '?rel=0&playsinline=1' + (v.start ? '&start=' + v.start : '') + (v.end ? '&end=' + v.end : '');
    var f = h('iframe', { src: src, title: v.t, allow: 'encrypted-media; picture-in-picture; fullscreen', allowfullscreen: 'allowfullscreen', referrerpolicy: 'strict-origin-when-cross-origin', loading: 'eager' });
    box.textContent = '';
    box.appendChild(h('div', { class: 'lbl', text: 'Watch, ' + (v.len || 'short video') }));
    box.appendChild(h('div', { class: 'frame' }, [f]));
    box.appendChild(h('p', { class: 'fine', text: v.who + '. Tap play in the player. If it won’t start, use the YouTube link.' }));
    box.appendChild(h('div', { class: 'btns' }, [
      h('a', { href: watchUrl, target: '_blank', rel: 'noopener', class: 'fine', text: 'Open on YouTube' }),
      h('button', { type: 'button', class: 'link', text: 'Close video', onclick: idle })
    ]));
  }
  window.addEventListener('online', function () { if (box.isConnected && !box.querySelector('iframe')) status(); });
  window.addEventListener('offline', function () { if (box.isConnected && !box.querySelector('iframe')) status(); });
  idle();
  return box;
}

/* ---------- tap to reveal the comparison ---------- */
function likeBlock(text) {
  var h = X.h;
  var box = h('div', { class: 'like' });
  box.appendChild(h('div', { class: 'lbl', text: 'Picture it' }));
  var p = h('p', { class: 'fine', text: 'Before you tap, think of something everyday that works the same way.', style: 'margin:6px 0' });
  var b = h('button', { type: 'button', text: 'Show the comparison', onclick: function () { p.textContent = text; p.className = ''; p.style.margin = '6px 0 0'; b.remove(); } });
  box.appendChild(p); box.appendChild(b);
  return box;
}

/* ---------- hands-on pieces by lesson ---------- */
function handsOn(l) {
  if (l.id === 'g-stack') return stackDemo();
  if (l.id === 'n-polaris') return skyTurn(false);
  if (l.id === 'n-sidereal') return skyTurn(true);
  if (l.id === 'n-latitude') return latDemo();
  if (l.id === 'n-altaz') return findBlock(null);
  if (l.track === 'spot' && l.target) return findBlock(l.target);
  return null;
}
function panel(title, sub, kids) {
  var h = X.h;
  return h('div', { class: 'play' }, [h('div', { class: 'lbl', text: 'Try it here' }), h('h3', { text: title, style: 'margin:6px 0 2px' }), sub ? h('p', { class: 'fine', text: sub }) : null].concat(kids));
}
function slider(min, max, step, val, label) {
  var r = X.h('input', { type: 'range', min: String(min), max: String(max), step: String(step), 'aria-label': label });
  r.value = String(val);
  return r;
}
function canvas(w, hgt, label) {
  var c = X.h('canvas', { role: 'img', 'aria-label': label, class: 'cv' });
  var s = (window.devicePixelRatio || 1) > 1.4 ? 2 : 1;
  c.width = w * s; c.height = hgt * s; c.style.aspectRatio = w + ' / ' + hgt;
  c._s = s; c._w = w; c._h = hgt;
  return c;
}
/* one shared watcher for red mode. Each drawing is dropped once its canvas leaves the page, so nothing piles up */
var RED_FNS = [], RED_MO = null;
function onRedChange(fn, el) {
  RED_FNS.push({ fn: fn, el: el });
  if (!RED_MO) {
    RED_MO = new MutationObserver(function () {
      RED_FNS = RED_FNS.filter(function (x) { return !x.el || x.el.isConnected; });
      RED_FNS.forEach(function (x) { x.fn(); });
    });
    RED_MO.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }
}
/* redraw at most once per screen frame while a slider moves */
function soon(fn) {
  var q = 0;
  return function () { if (!q) q = requestAnimationFrame(function () { q = 0; fn(); }); };
}

/* stacking: the same faint cloud with noise that shrinks with the square root of the frames */
function stackDemo() {
  var h = X.h, W = 200, H = 125;
  var c = canvas(W, H, 'A faint cloud under grain. More frames make the grain smaller.');
  c.width = W; c.height = H; /* drawn pixel by pixel, the browser scales it up */
  var steps = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512];
  var r = slider(0, steps.length - 1, 1, 0, 'Frames stacked');
  var out = h('p', { class: 'readout' });
  var sig = new Float32Array(W * H);
  (function () {
    var blobs = [[70, 60, 34, 0.30], [120, 72, 24, 0.22], [95, 50, 14, 0.18]];
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var v = 0.04;
      blobs.forEach(function (b) { var dx = x - b[0], dy = y - b[1]; v += b[3] * Math.exp(-(dx * dx + dy * dy) / (2 * b[2] * b[2])); });
      sig[y * W + x] = v;
    }
    [[30, 20], [160, 30], [150, 100], [40, 105], [100, 64], [180, 80], [20, 70]].forEach(function (s) {
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) { var i = (s[1] + dy) * W + s[0] + dx; sig[i] += (dx || dy) ? 0.25 : 0.7; }
    });
  })();
  function gauss() { return (Math.random() + Math.random() + Math.random() + Math.random() - 2) * 1.732; }
  function draw() {
    var n = steps[+r.value], sd = 0.28 / Math.sqrt(n), red = isRed();
    var ctx = c.getContext('2d'), img = ctx.createImageData(W, H), d = img.data;
    for (var i = 0; i < W * H; i++) {
      var v = clamp(sig[i] + gauss() * sd, 0, 1) * 255;
      d[i * 4] = red ? v : v; d[i * 4 + 1] = red ? v * 0.12 : v * 0.82; d[i * 4 + 2] = red ? v * 0.08 : v * 0.9; d[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    var mins = n * 10 / 60;
    var t = mins < 1 ? n * 10 + ' seconds' : (mins < 10 ? mins.toFixed(1) : Math.round(mins)) + ' minutes';
    out.textContent = n + (n === 1 ? ' frame' : ' frames') + ', about ' + t + ' at 10 seconds each. Grain is ' + (n === 1 ? 'full strength' : 'down to 1 in ' + (Math.sqrt(n) % 1 ? Math.sqrt(n).toFixed(1) : Math.sqrt(n)) + ' of one frame') + '.';
  }
  r.addEventListener('input', soon(draw));
  onRedChange(draw, c);
  draw();
  return panel('Stack it yourself', 'Slide to add frames. Watch how fast it cleans up at first, then how slowly later.', [c, r, out,
    h('p', { class: 'fine', text: 'Each jump doubles the frames. It takes 4 times the frames to halve the grain.' })]);
}

/* star positions, J2000, from the Yale Bright Star Catalogue via Wikipedia's star pages, rounded */
var DIPPER = [['Alkaid', 206.89, 49.31], ['Mizar', 200.98, 54.93], ['Alioth', 193.51, 55.96], ['Megrez', 183.86, 57.03], ['Dubhe', 165.93, 61.75], ['Merak', 165.46, 56.38], ['Phecda', 178.46, 53.69]];
var CASS = [['Caph', 2.29, 59.15], ['Schedar', 10.13, 56.54], ['Gamma Cas', 14.18, 60.72], ['Ruchbah', 21.45, 60.24], ['Segin', 28.6, 63.67]];

function jd(t) { return t / 86400000 + 2440587.5; }
function lstDeg(t, lon) { var d = jd(t) - 2451545.0; return ((280.46061837 + 360.98564736629 * d + lon) % 360 + 360) % 360; }
function altAz(ra, dec, lat, lst) {
  var ha = (lst - ra) * D2R, de = dec * D2R, la = lat * D2R;
  var alt = Math.asin(Math.sin(de) * Math.sin(la) + Math.cos(de) * Math.cos(la) * Math.cos(ha));
  var az = Math.atan2(-Math.cos(de) * Math.sin(ha), Math.sin(de) * Math.cos(la) - Math.cos(de) * Math.sin(la) * Math.cos(ha));
  return { alt: alt / D2R, az: ((az / D2R) % 360 + 360) % 360 };
}
function clock(t) { var d = new Date(t), hr = d.getHours(), m = d.getMinutes(); return ((hr % 12) || 12) + ':' + (m < 10 ? '0' : '') + m + (hr < 12 ? ' am' : ' pm'); }

/* the sky turning around Polaris, seen facing north */
function skyTurn(withNights) {
  var h = X.h, W = 300, H = 300;
  var c = canvas(W, H, 'The Big Dipper and Cassiopeia circling Polaris, seen facing north');
  var hr = slider(0, 12, 0.25, 0, 'Hours from now');
  var ng = withNights ? slider(0, 30, 1, 0, 'Nights later at the same clock time') : null;
  var out = h('p', { class: 'readout' });
  var base = Date.now(), lon = -75, spotName = '';
  getSpot().then(function (s) { if (s) { lon = s.lon; spotName = s.name; draw(); } });
  function draw() {
    var hrs = +hr.value, nights = ng ? +ng.value : 0;
    var t = base + hrs * 3600000 + nights * 86400000;
    var lst = lstDeg(t, lon), s = c._s, ctx = c.getContext('2d');
    var red = isRed(), fg = css('--text'), dim = css('--faint'), acc = css('--acc');
    ctx.setTransform(s, 0, 0, s, 0, 0); ctx.clearRect(0, 0, W, H);
    var cx = W / 2, cy = H / 2, k = 135 / 45;
    ctx.strokeStyle = dim; ctx.lineWidth = 1;
    [15, 30, 45].forEach(function (rr) { ctx.beginPath(); ctx.arc(cx, cy, rr * k, 0, 7); ctx.stroke(); });
    function pos(ra, dec) { var ha = (lst - ra) * D2R, r = (90 - dec) * k; return [cx - r * Math.sin(ha), cy - r * Math.cos(ha)]; }
    function group(list, col, lines) {
      var pts = list.map(function (st) { return pos(st[1], st[2]); });
      ctx.strokeStyle = col; ctx.globalAlpha = 0.6; ctx.beginPath();
      lines.forEach(function (i, j) { var p = pts[i]; if (j) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); });
      ctx.stroke(); ctx.globalAlpha = 1;
      pts.forEach(function (p) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(p[0], p[1], 3, 0, 7); ctx.fill(); });
      return pts;
    }
    var dp = group(DIPPER, fg, [0, 1, 2, 3, 4, 5, 6, 3]);
    var cp = group(CASS, fg, [0, 1, 2, 3, 4]);
    /* pointer line, Merak through Dubhe to Polaris */
    ctx.strokeStyle = acc; ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(dp[5][0], dp[5][1]); ctx.lineTo(cx, cy); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = acc; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, 7); ctx.fill();
    ctx.font = '12px -apple-system, system-ui, sans-serif'; ctx.fillStyle = css('--dim');
    ctx.fillText('Polaris', cx + 8, cy + 4);
    function tag(txt, pts) {
      /* put the name just outside the group, away from Polaris, and keep it inside the picture */
      var mx = 0, my = 0; pts.forEach(function (p) { mx += p[0]; my += p[1]; }); mx /= pts.length; my /= pts.length;
      var dx = mx - cx, dy = my - cy, d = Math.sqrt(dx * dx + dy * dy) || 1, far = 0;
      pts.forEach(function (p) { var q = ((p[0] - cx) * dx + (p[1] - cy) * dy) / d; if (q > far) far = q; });
      var w = ctx.measureText(txt).width, x = cx + dx / d * (far + 16) - w / 2, y = cy + dy / d * (far + 16) + 4;
      ctx.fillText(txt, Math.max(4, Math.min(W - w - 4, x)), Math.max(30, Math.min(H - 24, y)));
    }
    tag('Big Dipper', dp);
    tag('Cassiopeia', cp);
    ctx.fillText('Up', cx - 8, 14); ctx.fillText('Horizon side', cx - 34, H - 6);
    var when = clock(t) + (nights ? ', ' + nights + (nights === 1 ? ' night' : ' nights') + ' later' : hrs ? ', ' + hrs + (hrs === 1 ? ' hour' : ' hours') + ' from now' : ', now');
    var turned = hrs * 15.04 + nights * 0.986;
    out.textContent = when + '. The sky has turned ' + Math.round(turned) + ' degrees counterclockwise' + (nights ? '. Same clock time, but the stars are about ' + Math.round(nights * 3.94) + ' minutes ahead.' : '.');
    void red;
  }
  var dq = soon(draw); hr.addEventListener('input', dq); if (ng) ng.addEventListener('input', dq);
  onRedChange(draw, c); draw();
  var kids = [c, h('label', { class: 'fine', text: 'Hours from now' }), hr];
  if (ng) kids.push(h('label', { class: 'fine', text: 'Nights later, same clock time' }), ng);
  kids.push(out, h('p', { class: 'fine', text: 'You’re facing north. Real star positions, turned to your spot’s time. Polaris barely moves while everything else circles it.' }));
  return panel(withNights ? 'Same time, different night' : 'Watch the sky turn', withNights ? 'Slide the nights. At the same clock time the stars sit a little further around each night.' : 'Slide the hours. The pointer stars keep pointing at Polaris all night.', kids);
}

/* Polaris height equals latitude */
function latDemo() {
  var h = X.h, NS = 'http://www.w3.org/2000/svg';
  function s(tag, a) { var e = document.createElementNS(NS, tag); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); return e; }
  var svg = s('svg', { viewBox: '0 0 320 200', class: 'fig', role: 'img', 'aria-label': 'Polaris height above the horizon at the chosen latitude' });
  var r = slider(0, 90, 1, 41, 'Latitude in degrees north');
  var out = h('p', { class: 'readout' });
  getSpot().then(function (sp) { if (sp) { r.value = String(Math.round(sp.lat)); draw(); } });
  function draw() {
    var lat = +r.value, ox = 40, oy = 180, L = 240;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    svg.appendChild(s('line', { x1: 10, y1: oy, x2: 310, y2: oy, stroke: 'var(--faint)', 'stroke-width': 1.5 }));
    for (var f = 1; f <= 9; f++) {
      var a = f * 10 * D2R, x1 = ox + 60 * Math.cos(a), y1 = oy - 60 * Math.sin(a), x2 = ox + 68 * Math.cos(a), y2 = oy - 68 * Math.sin(a);
      svg.appendChild(s('line', { x1: x1, y1: y1, x2: x2, y2: y2, stroke: f * 10 <= lat ? 'var(--acc)' : 'var(--line2)', 'stroke-width': 3, 'stroke-linecap': 'round' }));
    }
    var len = Math.min(L, 165 / Math.max(Math.sin(lat * D2R), 0.01)), px = ox + len * Math.cos(lat * D2R), py = oy - len * Math.sin(lat * D2R); /* true angle, so the line matches the fist ticks */
    svg.appendChild(s('line', { x1: ox, y1: oy, x2: px, y2: py, stroke: 'var(--acc)', 'stroke-width': 1.5, 'stroke-dasharray': '4 4' }));
    svg.appendChild(s('circle', { cx: ox, cy: oy - 4, r: 5, fill: 'var(--text)' }));
    svg.appendChild(s('circle', { cx: px, cy: py, r: 6, fill: 'var(--text)' }));
    var t = s('text', { x: Math.min(px + 10, 262), y: Math.max(py + 4, 12) }); t.textContent = 'Polaris'; svg.appendChild(t);
    var t2 = s('text', { x: 16, y: oy + 15 }); t2.textContent = 'You, facing north'; svg.appendChild(t2);
    var fists = lat / 10;
    out.textContent = lat + ' degrees north puts Polaris ' + lat + ' degrees up. That’s about ' + (fists < 0.5 ? 'right on the horizon' : (Math.round(fists * 2) / 2) + (fists >= 0.75 && fists < 1.25 ? ' fist' : ' fists') + ' at arm’s length') + '.';
  }
  r.addEventListener('input', draw); draw();
  return panel('Walk north, watch Polaris climb', 'Slide the latitude. Each tick is one fist, about 10 degrees.', [svg, r, out]);
}

/* ---------- your spot, read from Sky Planner on this device ---------- */
var SPOT_P = null;
function getSpot() {
  if (SPOT_P) return SPOT_P;
  var id = null; try { id = JSON.parse(localStorage.getItem('smp3:spot')); } catch (e) {}
  function fromIdb() {
    return new Promise(function (ok) {
      if (!id || !window.indexedDB) { ok(null); return; }
      var rq; try { rq = indexedDB.open('smp3', 1); } catch (e) { ok(null); return; }
      rq.onupgradeneeded = function () { rq.result.createObjectStore('spots', { keyPath: 'id' }); };
      rq.onerror = function () { ok(null); };
      rq.onsuccess = function () {
        try { var g = rq.result.transaction('spots').objectStore('spots').get(id); g.onsuccess = function () { ok(g.result || null); }; g.onerror = function () { ok(null); }; } catch (e) { ok(null); }
      };
    });
  }
  function fromPresets() {
    return fetch('../spots/index.json').then(function (r) { return r.ok ? r.json() : []; }).then(function (list) {
      var hit = null; (list || []).forEach(function (s) { if (s.id === id) hit = s; });
      return hit || (list && list[0] ? Object.assign({ fallback: true }, list[0]) : null);
    }).catch(function () { return null; });
  }
  SPOT_P = fromIdb().then(function (s) { return s && typeof s.lat === 'number' ? s : fromPresets(); })
    .then(function (s) { return s && typeof s.lat === 'number' ? { name: s.name || 'your spot', lat: s.lat, lon: s.lon, fallback: !!s.fallback } : null; });
  return SPOT_P;
}

/* ---------- find it tonight ---------- */
var DIRS = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
var GRID = ['northwest', 'north', 'northeast', 'west', null, 'east', 'southwest', 'south', 'southeast'];
function dirOf(az) { return DIRS[Math.round(az / 45) % 8]; }
function nightTimes() {
  var now = new Date(), out = [], hr = now.getHours();
  if (hr >= 18 || hr < 5) out.push(['Now', now.getTime()]);
  var base = new Date(now); if (hr < 12) base.setDate(base.getDate() - 1);
  [[21, '9 pm'], [23, '11 pm'], [25, '1 am'], [27, '3 am']].forEach(function (p) { var d = new Date(base); d.setHours(p[0], 0, 0, 0); if (d.getTime() > now.getTime() - 3600000) out.push([p[1], d.getTime()]); });
  if (!out.length) { var d = new Date(now); d.setHours(21, 0, 0, 0); out.push(['9 pm', d.getTime()]); }
  return out;
}
function findGame(ids, onDone) {
  var h = X.h, cat = X.cat();
  var byId = {}; cat.forEach(function (t) { byId[t.id] = t; });
  ids = ids.filter(function (id) { return byId[id]; });
  var box = h('div');
  if (!ids.length) { box.appendChild(h('p', { class: 'fine', text: 'The target list hasn’t loaded yet. Open Learn once with a signal so it can save the list.' })); return box; }
  var times = nightTimes(), ti = 0, i = 0, score = 0, spot = null;
  var head = h('div', { class: 'chips' });
  var where = h('p', { class: 'fine' });
  var stage = h('div');
  box.appendChild(where); box.appendChild(head); box.appendChild(stage);
  function drawTimes() {
    head.textContent = '';
    times.forEach(function (p, k) { head.appendChild(h('button', { type: 'button', class: 'chipb' + (k === ti ? ' on' : ''), 'aria-pressed': k === ti ? 'true' : 'false', text: p[0], onclick: function () { ti = k; drawTimes(); ask(); } })); });
  }
  function ask() {
    stage.textContent = '';
    var tg = byId[ids[i]], t = times[ti][1];
    var aa = altAz(+tg.ra, +tg.dec, spot.lat, lstDeg(t, spot.lon));
    var up = aa.alt > 0, dir = dirOf(aa.az);
    stage.appendChild(h('p', { class: 'q', text: 'Where do you look for ' + X.tName(tg.id) + (times[ti][0] === 'Now' ? ' right now?' : ' at ' + times[ti][0] + '?') }));
    stage.appendChild(h('p', { class: 'fine', text: 'Pick a direction. Pick the middle if you think it’s below the horizon.' }));
    var grid = h('div', { class: 'compass' });
    var fb = h('div');
    GRID.forEach(function (g) {
      grid.appendChild(h('button', { type: 'button', text: g ? g.charAt(0).toUpperCase() + g.slice(1) : 'Not up', onclick: function () {
        var bs = grid.querySelectorAll('button'); for (var j = 0; j < bs.length; j++) bs[j].disabled = true;
        var right = up ? g === dir : g === null;
        var near = up && g && Math.abs(((DIRS.indexOf(g) - DIRS.indexOf(dir)) + 12) % 8 - 4) === 3;
        this.className = right ? 'right' : near ? 'close' : 'wrong';
        if (right) score++;
        var fists = Math.max(0, aa.alt / 10);
        var ans = up ? 'It’s in the ' + dir + ', ' + Math.round(aa.alt) + ' degrees up, about ' + (fists < 1 ? 'less than a fist' : (Math.round(fists * 2) / 2) + ' fists') + ' above the horizon.' : 'It’s below the horizon then, ' + Math.round(-aa.alt) + ' degrees down. Try a later time.';
        if (up && aa.alt < 20) ans += ' That’s low, so trees and haze may block it.';
        fb.appendChild(h('p', { style: 'margin:12px 0 0', text: (right ? 'Right. ' : near ? 'Close, one step off. ' : 'Not quite. ') + ans }));
        if (ids.length > 1) fb.appendChild(h('div', { class: 'btns' }, [h('button', { type: 'button', class: 'pri', text: i + 1 < ids.length ? 'Next target' : 'See score', onclick: function () { i++; if (i < ids.length) ask(); else finish(); } })]));
        else fb.appendChild(h('p', { class: 'fine', text: 'Pick another time above to see how it moves.' }));
      } }));
    });
    stage.appendChild(grid); stage.appendChild(fb);
  }
  function finish() {
    stage.textContent = '';
    stage.appendChild(h('p', { class: 'q', text: score + ' of ' + ids.length + ' right' }));
    stage.appendChild(h('p', { class: 'muted', text: 'The answers come from where your spot is and the time you picked. Check one with your compass when you’re out.' }));
    stage.appendChild(h('div', { class: 'btns' }, [h('button', { type: 'button', text: 'Play again', onclick: function () { i = 0; score = 0; ask(); } })].concat(onDone ? [h('button', { type: 'button', class: 'pri', text: 'Done', onclick: onDone })] : [])));
  }
  getSpot().then(function (s) {
    spot = s || { name: 'Cherry Springs, PA', lat: 41.66, lon: -77.82, fallback: true };
    where.textContent = (spot.fallback ? 'No spot picked in Sky Planner, so this uses ' : 'Using your spot, ') + spot.name + '.';
    drawTimes(); ask();
  });
  return box;
}
function findBlock(targetId) {
  var h = X.h;
  var ids = targetId ? [targetId] : X.targets().slice(0, 5);
  if (!ids.length) ids = ['M31', 'M45', 'M42'];
  return panel(targetId ? 'Find it tonight' : 'Point at tonight’s targets', targetId ? 'Guess where to look, then see the real answer for your spot.' : 'A quick round with your real targets. Guess the direction, then check.', [findGame(ids, null)]);
}
function findView(main) {
  var h = X.h, ids = X.targets().slice(0, 8);
  var sec = h('section', { class: 'sect' }, [h('h1', { text: 'Find it tonight' }), h('p', { class: 'muted', text: ids.length ? 'Your targets for tonight, one at a time.' : 'No targets picked yet, so here are three easy ones.' })]);
  sec.appendChild(findGame(ids.length ? ids : ['M31', 'M45', 'M42'], function () { X.go('home'); }));
  main.appendChild(sec);
}

/* ---------- picture quiz ---------- */
var KIND_NAME = { galaxy: 'Galaxy', cluster: 'Open cluster', globular: 'Globular cluster', emission: 'Emission nebula', planetary: 'Planetary nebula', snr: 'Supernova remnant', reflection: 'Reflection nebula' };
var HIPS = 'https://alasky.cds.unistra.fr/hips-image-services/hips2fits?hips=CDS%2FP%2FDSS2%2Fcolor';
function picUrl(t) {
  var px = (window.devicePixelRatio || 1) > 1.4 ? 600 : 300;
  var fov = clamp((t.maj || 12) / 60 * 1.7, 0.25, 4.5);
  return HIPS + '&width=' + px + '&height=' + px + '&fov=' + fov.toFixed(3) + '&projection=TAN&coordsys=icrs&ra=' + (+t.ra).toFixed(4) + '&dec=' + (+t.dec).toFixed(4) + '&format=jpg';
}
function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function quizView(main) {
  var h = X.h, ROUNDS = 5;
  var sec = h('section', { class: 'sect' }, [h('h1', { text: 'Name that kind' }), h('p', { class: 'muted', text: 'Real survey pictures of real targets. Say what kind of object it is.' })]);
  main.appendChild(sec);
  var stage = h('div'); sec.appendChild(stage);
  var pool = X.cat().filter(function (t) { return KIND_NAME[t.kind] && t.ra != null && t.dec > -30 && (t.mag == null || t.mag < 10); });
  if (!pool.length) { stage.appendChild(h('p', { class: 'fine', text: 'The target list hasn’t loaded yet. Open Learn once with a signal so it can save the list.' })); return; }
  if (!navigator.onLine) { stage.appendChild(h('p', { class: 'muted', text: 'No signal right now. The pictures come from the CDS sky survey server, so this quiz needs internet. Try it before you head out.' })); }
  var picks = shuffle(pool.slice()), r = 0, score = 0, used = {};
  function next() {
    stage.textContent = '';
    var t = null; while (picks.length && !t) { var c = picks.pop(); if (!used[c.kind] || picks.length < 10) t = c; }
    if (!t || r >= ROUNDS) { finish(); return; }
    used[t.kind] = 1;
    var kinds = shuffle(Object.keys(KIND_NAME).filter(function (k) { return k !== t.kind; })).slice(0, 2).concat([t.kind]);
    shuffle(kinds);
    stage.appendChild(h('div', { class: 'lbl', text: 'Picture ' + (r + 1) + ' of ' + ROUNDS }));
    var img = h('img', { class: 'qimg', alt: 'Survey picture of a mystery target', src: picUrl(t), width: '300', height: '300' });
    var miss = h('p', { class: 'fine', hidden: 'hidden', text: 'The picture didn’t load. It needs a signal.' });
    img.addEventListener('error', function () { img.hidden = true; miss.hidden = false; });
    stage.appendChild(img); stage.appendChild(miss);
    var opts = h('div', { class: 'guess' }), fb = h('div');
    kinds.forEach(function (k) {
      opts.appendChild(h('button', { type: 'button', text: KIND_NAME[k], onclick: function () {
        var bs = opts.querySelectorAll('button'); for (var j = 0; j < bs.length; j++) { bs[j].disabled = true; if (kinds[j] === t.kind) bs[j].className = 'right'; }
        if (k !== t.kind) this.className = 'wrong'; else score++;
        fb.appendChild(h('p', { style: 'margin:12px 0 0', text: (k === t.kind ? 'Right. ' : 'Not quite. ') + 'That’s ' + X.tName(t.id) + ', ' + (/^[aeiou]/i.test(KIND_NAME[t.kind]) ? 'an ' : 'a ') + KIND_NAME[t.kind].toLowerCase() + '.' }));
        var row = [h('button', { type: 'button', class: 'pri', text: r + 1 < ROUNDS ? 'Next picture' : 'See score', onclick: function () { r++; next(); } })];
        if (X.kindLesson[t.kind]) row.push(h('button', { type: 'button', text: 'Learn this kind', onclick: function () { X.go('lesson', X.kindLesson[t.kind]); } }));
        fb.appendChild(h('div', { class: 'btns' }, row));
      } }));
    });
    stage.appendChild(opts); stage.appendChild(fb);
    stage.appendChild(h('p', { class: 'fine', text: 'Pictures from the Digitized Sky Survey through CDS Strasbourg.' }));
  }
  function finish() {
    stage.textContent = '';
    stage.appendChild(h('p', { class: 'q', text: score + ' of ' + ROUNDS + ' right' }));
    stage.appendChild(h('p', { class: 'muted', text: 'Look for the clues. Red glow means hydrogen gas. Blue haze is dust lit by stars. A tight round ball of stars is a globular.' }));
    stage.appendChild(h('div', { class: 'btns' }, [h('button', { type: 'button', text: 'Play again', onclick: function () { picks = shuffle(pool.slice()); r = 0; score = 0; used = {}; next(); } }), h('button', { type: 'button', class: 'pri', text: 'Done', onclick: function () { X.go('home'); } })]));
  }
  next();
}

return { init: init, getSpot: getSpot, videoBlock: videoBlock, likeBlock: likeBlock, handsOn: handsOn, findView: findView, quizView: quizView, hasVideo: function (id) { return !!VIDEOS[id]; }, hasPlay: function (id) { return /^(g-stack|n-polaris|n-sidereal|n-latitude|n-altaz|t-)/.test(id); } };
})();
