/* My Sky, sorting many pictures at once.
   Everything here runs on this device. Pictures are never sent anywhere.
   sig()      a tiny fingerprint of how a picture looks, kept with the picture, used to suggest and to group
   alike()    how alike two fingerprints are, 0 to 1, trying turns and flips so other edits of the same shot still match
   sha()      an exact fingerprint of the file, to spot true repeats
   readMark() reads the words the Seestar app prints on a picture, using Tesseract (Apache 2.0) from ./ocr
   targetsIn() finds catalog names and numbers in a piece of text */
(function () {
  'use strict';
  const N = 32;
  const BASE = (document.currentScript && document.currentScript.src || location.href).replace(/[^/]*$/, '');

  /* the square middle of the picture, without the bottom strip where the app prints its words, as 32 by 32 grey levels.
     The broad glow is taken away so the shape of the detail counts, and each level becomes its rank,
     so a darker or brighter edit of the same shot gives the same fingerprint. */
  function sig(src, w, h) {
    const M = 96, c = document.createElement('canvas'); c.width = c.height = M;
    const g = c.getContext('2d');
    const H = h * 0.88, s = Math.min(w, H), x0 = (w - s) / 2, y0 = (H - s) / 2;
    g.drawImage(src, x0, y0, s, s, 0, 0, M, M);
    const d = g.getImageData(0, 0, M, M).data; c.width = 0;
    const v = new Float32Array(N * N), f = M / N;
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
      const i = (y * M + x) * 4; v[((y / f) | 0) * N + ((x / f) | 0)] += 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2];
    }
    /* minus a 9 by 9 local average */
    const hp = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let a = 0, n = 0;
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < N && Y < N) { a += v[Y * N + X]; n++; } }
      hp[y * N + x] = v[y * N + x] - a / n;
    }
    const idx = Array.from(hp.keys()).sort((a, b) => hp[a] - hp[b]), out = new Uint8Array(N * N);
    idx.forEach((k, r) => { out[k] = Math.round(r / (N * N - 1) * 255); });
    return Array.from(out);
  }
  function orient(a, k) { /* k 0..7, four turns, then the same mirrored */
    const o = new Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let X = x, Y = y;
      if (k & 4) X = N - 1 - X;
      for (let r = 0; r < (k & 3); r++) { const t = X; X = N - 1 - Y; Y = t; }
      o[Y * N + X] = a[y * N + x];
    }
    return o;
  }
  function corr(a, b) {
    let sa = 0, sb = 0, n = a.length; for (let i = 0; i < n; i++) { sa += a[i]; sb += b[i]; }
    sa /= n; sb /= n; let num = 0, da = 0, db = 0;
    for (let i = 0; i < n; i++) { const x = a[i] - sa, y = b[i] - sb; num += x * y; da += x * x; db += y * y; }
    return da && db ? num / Math.sqrt(da * db) : 0;
  }
  function alike(a, b) {
    if (!a || !b || a.length !== b.length) return 0; let best = 0;
    for (let k = 0; k < 8; k++) best = Math.max(best, corr(a, orient(b, k)));
    return best;
  }
  async function sha(buf) {
    try { const h = await crypto.subtle.digest('SHA-256', buf); return Array.from(new Uint8Array(h)).map(x => x.toString(16).padStart(2, '0')).join(''); } catch (e) { return null; }
  }

  /* ---------- reading the printed words ---------- */
  let worker = null, loading = null, broken = false;
  function loadScript(u) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
  async function ready() {
    if (broken) return null; if (worker) return worker;
    if (!loading) loading = (async () => {
      if (!window.Tesseract) await loadScript(BASE + 'ocr/tesseract.min.js');
      const w = await Tesseract.createWorker('eng', 1, {
        workerPath: BASE + 'ocr/worker.min.js', corePath: BASE + 'ocr/tesseract-core-lstm.wasm.js',
        langPath: BASE + 'ocr', gzip: true, workerBlobURL: false
      });
            return w;
    })().then(w => (worker = w)).catch(() => { broken = true; return null; });
    return loading;
  }
  /* pieces of the picture where the Seestar app prints its words, made dark text on white and larger, so the small print reads well.
     The target name sits at the bottom right, the scope's name at the bottom left, so the bottom right is read first */
  const PIECES = [[0.5, 0.84, 0.5, 0.16], [0, 0.84, 1, 0.16], [0, 0.84, 0.55, 0.16], [0, 0, 1, 0.10], [0.5, 0, 0.5, 0.10]];
  function piece(src, w, h, f) {
    const x0 = Math.round(w * f[0]), y0 = Math.round(h * f[1]), pw = Math.round(w * f[2]), ph = Math.round(h * f[3]);
    const sc = Math.min(3, Math.max(1, 170 / ph));
    const c = document.createElement('canvas'); c.width = Math.round(pw * sc); c.height = Math.round(ph * sc);
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, x0, y0, pw, ph, 0, 0, c.width, c.height);
    const im = g.getImageData(0, 0, c.width, c.height), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const v = 255 - Math.max(d[i], d[i + 1], d[i + 2]); d[i] = d[i + 1] = d[i + 2] = v > 150 ? 255 : v < 90 ? 0 : v; }
    g.putImageData(im, 0, 0);
    const boxes = clean(c, Math.max(6, Math.round(Math.min(w, h) * 0.014 * sc)));
    return { c, boxes };
  }
  /* true when every row and every column of the blob is one unbroken run of ink, as in a star's disc. Letters have gaps */
  function solid(px, n, W, x0, y0, bw, bh) {
    const rl = new Int32Array(bh).fill(1e9), rh = new Int32Array(bh).fill(-1), rn = new Int32Array(bh);
    const cl = new Int32Array(bw).fill(1e9), ch = new Int32Array(bw).fill(-1), cn = new Int32Array(bw);
    for (let k = 0; k < n; k++) {
      const x = px[k] % W - x0, y = ((px[k] / W) | 0) - y0;
      if (x < rl[y]) rl[y] = x; if (x > rh[y]) rh[y] = x; rn[y]++;
      if (y < cl[x]) cl[x] = y; if (y > ch[x]) ch[x] = y; cn[x]++;
    }
    for (let y = 0; y < bh; y++) if (rn[y] && rn[y] !== rh[y] - rl[y] + 1) return false;
    for (let x = 0; x < bw; x++) if (cn[x] && cn[x] !== ch[x] - cl[x] + 1) return false;
    return true;
  }
  /* how many closed holes a letter has: 8 has two, 0 6 9 and e have one, 1 3 7 M C have none */
  function holes(px, n, W, x0, y0, bw, bh) {
    const gw = bw + 2, gh = bh + 2, g = new Uint8Array(gw * gh), st = new Int32Array(gw * gh);
    for (let k = 0; k < n; k++) g[((px[k] / W | 0) - y0 + 1) * gw + (px[k] % W - x0 + 1)] = 1;
    const fill = s0 => { let sp = 0, c = 0; st[sp++] = s0; g[s0] = 2;
      while (sp) { const p = st[--sp]; c++; const x = p % gw, y = p / gw | 0;
        if (x > 0 && !g[p - 1]) { g[p - 1] = 2; st[sp++] = p - 1; } if (x < gw - 1 && !g[p + 1]) { g[p + 1] = 2; st[sp++] = p + 1; }
        if (y > 0 && !g[p - gw]) { g[p - gw] = 2; st[sp++] = p - gw; } if (y < gh - 1 && !g[p + gw]) { g[p + gw] = 2; st[sp++] = p + gw; } }
      return c; };
    fill(0);
    let h = 0; const min = Math.max(2, bh * bh / 400);
    for (let p = 0; p < gw * gh; p++) if (!g[p] && fill(p) >= min) h++;
    return h;
  }
  /* stars and nebula would read as letters, so ink blobs that are too short or too big to be a letter are wiped.
     A flat wide blob stays, it is the dash in Sh2-155. Returns the letter boxes that stay */
  function clean(c, minH) {
    const W = c.width, H = c.height, g = c.getContext('2d'), im = g.getImageData(0, 0, W, H), d = im.data;
    const ink = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) ink[i] = d[i * 4] < 140 ? 1 : 0;
    const seen = new Uint8Array(W * H), st = new Int32Array(W * H), px = new Int32Array(W * H), keep = [];
    for (let s = 0; s < W * H; s++) {
      if (!ink[s] || seen[s]) continue;
      let sp = 0, n = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; st[sp++] = s; seen[s] = 1;
      while (sp) {
        const p = st[--sp]; px[n++] = p; const x = p % W, y = (p / W) | 0;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const q = yy * W + xx; if (ink[q] && !seen[q]) { seen[q] = 1; st[sp++] = q; }
        }
      }
      const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
      const round = bw > bh * 0.7 && bw < bh * 1.4 && n > bw * bh * 0.6 && solid(px, n, W, x0, y0, bw, bh); /* a filled disc is a star, not a letter */
      const letter = bh >= minH && bh <= minH * 4.5 && bw <= bh * 2.2 && !round;
      const dash = bw >= minH * 0.5 && bh * 2 <= bw && bh <= minH && bw <= minH * 2;
      if (letter) keep.push([x0, y0, x1, y1, holes(px, n, W, x0, y0, bw, bh)]);
      else if (!dash) for (let k = 0; k < n; k++) { const o = px[k] * 4; d[o] = d[o + 1] = d[o + 2] = 255; }
    }
    g.putImageData(im, 0, 0); return keep;
  }
  /* the printed lines, each cut out and drawn again with letters of one height, stacked into one picture */
  function group(boxes) {
    boxes = boxes.slice().sort((a, b) => a[1] - b[1]);
    const ls = [];
    boxes.forEach(b => {
      const l = ls.find(l => b[1] <= l[3] && b[3] >= l[1] && Math.abs((b[3] - b[1]) - (l[3] - l[1])) < (l[3] - l[1]) * 0.8);
      if (l) { l[0] = Math.min(l[0], b[0]); l[1] = Math.min(l[1], b[1]); l[2] = Math.max(l[2], b[2]); l[3] = Math.max(l[3], b[3]); l[4]++; l[5].push(b); }
      else ls.push([b[0], b[1], b[2], b[3], 1, [b]]);
    });
    ls.forEach(l => l[5].sort((a, b) => a[0] - b[0]));
    return ls;
  }
  /* A catalog name read from the text is checked against the shapes printed on the picture: the letters of one printed word,
     left to right, must have the holes its characters have. So an 8 read as a 3 is caught, since 8 has two holes and 3 none */
  const HOLES = { 0: [1], 4: [0, 1], 6: [1], 8: [2], 9: [1], e: [1], R: [1] };
  function printed(tok, ls) {
    const ch = tok.replace(/[^A-Za-z0-9]/g, '').split('');
    /* the name is printed in the largest letters, so a run of the smaller date and time digits can't stand in for it */
    const hs = [].concat.apply([], ls.map(l => l[5].map(b => b[3] - b[1] + 1))).sort((a, b) => b - a), cap = hs[1] || hs[0] || 0;
    for (const l of ls) {
      const cs = l[5], hgt = l[3] - l[1] + 1;
      for (let i = 0; i + ch.length <= cs.length; i++) {
        const gapL = i === 0 || cs[i][0] - cs[i - 1][2] > hgt * 0.3, j = i + ch.length - 1;
        const gapR = j === cs.length - 1 || cs[j + 1][0] - cs[j][2] > hgt * 0.3;
        if (!gapL || !gapR) continue;
        let ok = true;
        for (let k = 0; k < ch.length && ok; k++) {
          const b = cs[i + k], want = HOLES[ch[k]] || [0], asp = (b[2] - b[0] + 1) / (b[3] - b[1] + 1);
          if (want.indexOf(b[4]) < 0 || b[3] - b[1] + 1 < cap * 0.85) ok = false;
          else if (ch[k] === '1' && asp > 0.75) ok = false;
          else if (/[2-9MNGCS]/.test(ch[k]) && asp < 0.3) ok = false;
        }
        if (ok) return true;
      }
    }
    return false;
  }
  /* the text with every catalog name the printed shapes don't bear out taken away */
  const TOK = /(?:^|[^A-Za-z0-9])((?:M|NGC|IC|Cr|CR|Sh ?2|SH ?2|Mel|C)[ .\-]?\d{1,4})(?![0-9])/g;
  function checked(text, ls) {
    return String(text || '').replace(TOK, (all, tok) => printed(tok, ls) ? all : all.replace(tok, ' '));
  }
  function lines(c, boxes, lh) {
    const ls = group(boxes);
    const use = ls.filter(l => l[4] >= 2).slice(0, 4); if (!use.length) return null;
    const pad = lh * 0.6, parts = use.map(l => { const s = lh / (l[3] - l[1] + 1); return { l, s, w: (l[2] - l[0] + 1) * s + pad * 2, h: lh + pad * 2 }; });
    const out = document.createElement('canvas'); out.width = Math.ceil(Math.max.apply(null, parts.map(p => p.w))); out.height = Math.ceil(parts.reduce((a, p) => a + p.h, 0));
    const g = out.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height);
    let y = 0; parts.forEach(p => { const l = p.l; g.drawImage(c, l[0], l[1], l[2] - l[0] + 1, l[3] - l[1] + 1, pad, y + pad, (l[2] - l[0] + 1) * p.s, lh); y += p.h; });
    return out;
  }
  async function rd(wk, c, psm) {
    if (!c) return '';
    try { await wk.setParameters({ tessedit_pageseg_mode: psm }); const r = await wk.recognize(c); return (r && r.data && r.data.text) || ''; } catch (e) { return ''; }
  }
  /* A name is taken only when two reads agree: the whole piece, and its printed lines cut out and drawn the same size.
     When they differ a third read decides. When no two agree, every name read is kept, so the picture is asked about
     rather than filed wrong. namesIn(text) gives the targets named in a text. Returns { text, hits } */
  async function readMark(src, w, h, namesIn) {
    const wk = await ready(); if (!wk) return null;
    const ids = t => (namesIn ? namesIn(t) : []), key = l => l.map(x => x.id).sort().join('|');
    let all = '';
    for (const f of PIECES) {
      const p = piece(src, w, h, f), reads = [], ls = group(p.boxes);
      const a = await rd(wk, p.c, '11'); reads.push(ids(checked(a, ls))); all += ' ' + a;
      const l1 = lines(p.c, p.boxes, 40), b = await rd(wk, l1, '6'); reads.push(ids(checked(b, ls))); all += ' ' + b;
      if (reads[0].length && key(reads[0]) === key(reads[1])) { p.c.width = 0; return { text: all, hits: reads[0] }; }
      if (reads[0].length || reads[1].length) {
        const l2 = lines(p.c, p.boxes, 64), c3 = await rd(wk, l2, '11'); reads.push(ids(checked(c3, ls))); all += ' ' + c3;
        p.c.width = 0;
        const k = reads.map(key), win = k.findIndex((x, i) => x && k.filter(y => y === x).length >= 2);
        if (win >= 0) return { text: all, hits: reads[win] };
        const seen = {}, any = [];
        reads.forEach(r => r.forEach(t => { if (!seen[t.id]) { seen[t.id] = 1; any.push(t); } }));
        return { text: all, hits: any, unsure: true };
      }
      p.c.width = 0;
    }
    return { text: all.replace(/\s+/g, ' ').trim(), hits: [] };
  }
  async function done() { if (worker) { try { await worker.terminate(); } catch (e) {} } worker = null; loading = null; }

  /* catalog numbers first, then common names, longest name first */
  function targetsIn(text, find, cat) {
    const out = [], seen = new Set(), add = t => { if (t && !seen.has(t.id)) { seen.add(t.id); out.push(t); } };
    const s = ' ' + String(text || '').replace(/[|_]/g, ' ') + ' ';
    /* capitals only, as the Seestar prints them, so stray small letters the reader picks up, like an m before a 7, don't count */
    const re = /(?:^|[^A-Za-z0-9])(M|NGC|IC|Cr|CR|Sh ?2|SH ?2|Mel|C)[ .\-]?(\d{1,4})(?![0-9])/g; let m;
    while ((m = re.exec(s))) add(find(m[1].replace(/\s/g, '') + ' ' + m[2]));
    const low = s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ');
    (cat || []).filter(t => t.name && (t.name.length >= 6 || t.solar)).sort((a, b) => b.name.length - a.name.length)
      .forEach(t => { const n = ' ' + t.name.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim() + ' '; if (low.indexOf(n) >= 0) add(t); });
    return out;
  }
  function dateIn(text) {
    const m = /(20\d\d)[.\-/](\d\d)[.\-/](\d\d)(?:[ T]+(\d\d):(\d\d))?/.exec(text || '');
    return m ? m[1] + '-' + m[2] + '-' + m[3] + (m[4] ? 'T' + m[4] + ':' + m[5] : 'T21:00') : null;
  }

  window.MySkySort = { sig, alike, sha, readMark, done, targetsIn, dateIn };
})();
