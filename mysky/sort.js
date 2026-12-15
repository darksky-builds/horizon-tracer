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
      try { await w.setParameters({ tessedit_pageseg_mode: '11' }); } catch (e) {} /* scattered words, as printed on a picture */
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
    const g = c.getContext('2d'); g.drawImage(src, x0, y0, pw, ph, 0, 0, c.width, c.height);
    const im = g.getImageData(0, 0, c.width, c.height), d = im.data;
    for (let i = 0; i < d.length; i += 4) { const v = 255 - Math.max(d[i], d[i + 1], d[i + 2]); d[i] = d[i + 1] = d[i + 2] = v > 150 ? 255 : v < 90 ? 0 : v; }
    g.putImageData(im, 0, 0); return c;
  }
  /* reads piece after piece until enough(text) says a name was found, so most pictures need one read */
  async function readMark(src, w, h, enough) {
    const wk = await ready(); if (!wk) return null;
    let text = '';
    for (const f of PIECES) {
      const c = piece(src, w, h, f);
      try { const r = await wk.recognize(c); text += ' ' + (r && r.data && r.data.text || ''); } catch (e) {}
      c.width = 0;
      if (enough && enough(text)) break;
    }
    return text.replace(/\s+/g, ' ').trim();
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
