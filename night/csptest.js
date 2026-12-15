/* temporary: runs Night Video inside this page with its own security rule on, reports in the tab title */
(async () => {
  const R = {}; const say = () => { document.title = 'CSP ' + JSON.stringify(R); };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  try {
    const f = document.getElementById('f');
    await new Promise(r => f.addEventListener('load', r, { once: true }));
    const w = f.contentWindow, d = f.contentDocument; w.__v = [];
    d.addEventListener('securitypolicyviolation', e => w.__v.push(e.violatedDirective.split('-')[0] + ':' + String(e.blockedURI || '').slice(0, 20)));
    await sleep(2500);
    R.load = [!!w.THREE, !!w.NDEEP, !!w.__nreel].map(Number).join('');
    const s = d.createElement('script'); s.textContent = 'window.__ran=1'; d.body.appendChild(s);
    const im = d.createElement('img'); im.src = 'https://example.com/p.png'; d.body.appendChild(im);
    let ev = 'ran'; try { w.eval('1'); } catch (e) { ev = 'blocked'; }
    await sleep(800); R.inline = w.__ran ? 'RAN' : 'blocked'; R.eval = ev; R.neg = w.__v.slice(); w.__v.length = 0; s.remove(); im.remove(); say();
    const j = await (await w.fetch('/horizon-tracer/mysky/fields/M42.json')).json();
    const W = 1920, H = 1080, sc = 7.48 / 3600 * Math.PI / 180, D = Math.PI / 180, ra0 = j.ra * D, de0 = j.dec * D;
    const c = d.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.fillStyle = '#07080c'; x.fillRect(0, 0, W, H);
    const g = x.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 520); g.addColorStop(0, 'rgba(255,190,200,0.85)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const ci = j.cols.indexOf('ra'), di = j.cols.indexOf('dec'), gi = j.cols.indexOf('g'); x.fillStyle = '#fff';
    j.s.forEach(r => { const a = r[ci] * D, b = r[di] * D, cc = Math.sin(de0) * Math.sin(b) + Math.cos(de0) * Math.cos(b) * Math.cos(a - ra0); const X = Math.cos(b) * Math.sin(a - ra0) / cc, Y = (Math.cos(de0) * Math.sin(b) - Math.sin(de0) * Math.cos(b) * Math.cos(a - ra0)) / cc; const px = W / 2 - X / sc, py = H / 2 - Y / sc; if (px < 0 || py < 0 || px > W || py > H) return; x.beginPath(); x.arc(px, py, 1.5 + Math.max(0, 12 - r[gi]) * 0.3, 0, 7); x.fill(); });
    const b1 = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.92));
    const c2 = d.createElement('canvas'); c2.width = 1080; c2.height = 1920; const y = c2.getContext('2d'); y.fillStyle = '#05060a'; y.fillRect(0, 0, 1080, 1920); y.fillStyle = '#9bf'; y.beginPath(); y.arc(540, 960, 200, 0, 7); y.fill();
    const b2 = await new Promise(r => c2.toBlob(r, 'image/jpeg', 0.9));
    const dt = new w.DataTransfer(); dt.items.add(new w.File([b1], 'Stacked_60_M 42_10.0s_LP_20261214-221500.jpg', { type: 'image/jpeg' })); dt.items.add(new w.File([b2], 'Stacked_40_M 45_10.0s_LP_20261214-231000.jpg', { type: 'image/jpeg' }));
    const inp = d.getElementById('files'); inp.files = dt.files; inp.dispatchEvent(new w.Event('change', { bubbles: true }));
    await sleep(15000); const tl = w.__nreel.TL(); R.dur = tl && tl.dur; say();
    d.getElementById('screen').click(); await sleep(5000);
    const gl = d.querySelector('#screen canvas'); R.play = gl ? gl.width + 'x' + gl.height : 'none'; say();
    d.getElementById('make').click(); const t0 = performance.now(); let v;
    for (let i = 0; i < 300; i++) { await sleep(1000); v = d.getElementById('vid'); if (v && v.src && v.src.startsWith('blob:')) break; if (i % 10 === 0) { R.making = i; say(); } }
    delete R.making; await sleep(2000);
    R.vid = v && [v.videoWidth, v.videoHeight, Math.round(v.duration), v.poster.slice(0, 10), v.error ? v.error.code : 0].join(' ');
    R.secs = Math.round((performance.now() - t0) / 1000);
    try { v.muted = true; v.currentTime = 20; await new Promise(r => v.addEventListener('seeked', r, { once: true })); await v.play(); await sleep(2500); v.pause(); R.audio = v.webkitAudioDecodedByteCount; } catch (e) { R.audio = 'err'; }
    R.v = w.__v.slice(); R.done = 1;
  } catch (e) { R.err = String(e.message || e).slice(0, 80); }
  say();
})();
