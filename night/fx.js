/* Night Video: small motion touches on the controls around the film. Nothing here changes what the page does,
   only how it moves. All of it stays off when the device asks for reduced motion. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
  document.addEventListener('touchstart', () => {}, { passive: true }); /* lets iPhone show the pressed look */
  function replay(el, cls) { if (!el || calm) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

  function init() {
    /* 1 the music switch squashes as it flips */
    const mu = $('musicOn'), tog = document.querySelector('.sw .tog');
    if (mu && tog) mu.addEventListener('change', () => replay(tog, 'sq'));
    if (tog) tog.addEventListener('animationend', () => tog.classList.remove('sq'));

    /* 2 hold to start over. A quick tap does nothing, so photos aren't lost by accident. Keyboard still works */
    const rs = $('restart');
    if (rs) {
      rs.textContent = ''; const fill = document.createElement('i'); fill.className = 'hold'; const lab = document.createElement('span'); lab.textContent = 'Hold to start over';
      rs.append(fill, lab); rs.classList.add('holdbtn');
      let t = 0, raf = 0, armed = false;
      const MS = 800, stop = () => { cancelAnimationFrame(raf); raf = 0; t = 0; fill.style.transform = 'scaleX(0)'; rs.classList.remove('holding'); };
      rs.addEventListener('pointerdown', e => {
        if (e.button) return; stop(); t = performance.now(); rs.classList.add('holding');
        try { rs.setPointerCapture(e.pointerId); } catch (x) {}
        const step = now => { const k = Math.min(1, (now - t) / MS); fill.style.transform = `scaleX(${k})`; if (k < 1) raf = requestAnimationFrame(step); else { stop(); armed = true; rs.click(); armed = false; } };
        raf = requestAnimationFrame(step);
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(n => rs.addEventListener(n, () => { if (raf) stop(); }));
      document.addEventListener('click', e => { if (e.target && e.target.closest && e.target.closest('#restart') && !armed && e.detail > 0) { e.stopImmediatePropagation(); e.stopPropagation(); e.preventDefault(); replay(lab, 'nudge'); } }, true);
      rs.addEventListener('contextmenu', e => e.preventDefault());
    }

    /* 3 big buttons lean toward the pointer on a computer with a mouse */
    if (fine && !calm) ['make', 'save'].forEach(id => {
      const b = $(id); if (!b) return; b.classList.add('mag');
      b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(), x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2); b.style.transform = `translate(${(x * 7).toFixed(1)}px, ${(y * 4).toFixed(1)}px)`; });
      b.addEventListener('pointerleave', () => { b.style.transform = ''; });
    });

    /* 4 a pill glides under the chosen choice in two way switches */
    document.querySelectorAll('.seg').forEach(sg => {
      const btns = [...sg.querySelectorAll('button')]; if (btns.length < 2) return;
      sg.classList.add('glide'); const pill = document.createElement('i'); pill.className = 'pill'; sg.prepend(pill);
      const place = () => { const on = btns.find(b => b.getAttribute('aria-pressed') === 'true'); if (!on) { pill.style.opacity = 0; return; } pill.style.opacity = 1; pill.style.width = on.offsetWidth + 'px'; pill.style.transform = `translateX(${on.offsetLeft}px)`; };
      new MutationObserver(place).observe(sg, { attributes: true, subtree: true, attributeFilter: ['aria-pressed'] });
      place(); window.addEventListener('resize', place);
      const d = sg.closest('details'); if (d) d.addEventListener('toggle', place);
    });

    /* 5 skeleton while pictures load, handed off to the real rows */
    const ov = $('ov'), list = $('list'), scr = $('screen');
    let loading = false;
    if (ov && list) {
      const check = () => {
        const on = !ov.hidden && /Reading your pictures/.test(ov.textContent);
        if (on && !loading) {
          loading = true; if (scr) scr.classList.add('shim');
          if (!list.querySelector('.ph')) { list.innerHTML = ''; for (let i = 0; i < 3; i++) { const r = document.createElement('div'); r.className = 'ph skel'; r.innerHTML = '<b></b><div><b></b><b></b></div>'; list.append(r); } }
        } else if (!on && loading) { loading = false; if (scr) scr.classList.remove('shim'); }
      };
      new MutationObserver(check).observe(ov, { attributes: true, childList: true, characterData: true, subtree: true });
      new MutationObserver(() => {
        if (list.querySelector('.ph:not(.skel)') && (loading || list.dataset.wasSkel)) { list.dataset.wasSkel = ''; replay(list, 'handoff'); setTimeout(() => list.classList.remove('handoff'), 1200); }
        if (list.querySelector('.skel')) list.dataset.wasSkel = '1';
      }).observe(list, { childList: true });
    }

    /* 6 the Make button turns into the progress bar */
    const s3 = $('s3'), prog = document.querySelector('#busy .prog');
    if (s3 && prog) {
      let was = s3.hidden;
      new MutationObserver(() => {
        if (was && !s3.hidden && !$('busy').hidden && !calm) { prog.classList.add('morph'); requestAnimationFrame(() => requestAnimationFrame(() => prog.classList.remove('morph'))); }
        was = s3.hidden;
      }).observe(s3, { attributes: true, attributeFilter: ['hidden'] });
    }

    /* 7 menus grow out of what you tapped */
    let tapX = innerWidth / 2, tapY = innerHeight / 2;
    document.addEventListener('pointerdown', e => { tapX = e.clientX; tapY = e.clientY; }, true);
    const more = $('more');
    if (more) more.addEventListener('toggle', () => { if (more.open) replay(more.querySelector('.card'), 'pop'); });
    const sheet = $('sheet');
    if (sheet) {
      let was = sheet.hidden;
      new MutationObserver(() => {
        if (was && !sheet.hidden && !calm) { const r = sheet.getBoundingClientRect(); sheet.style.transformOrigin = `${Math.round(tapX - r.left)}px ${Math.round(Math.min(tapY, innerHeight) - r.top)}px`; replay(sheet, 'pop'); }
        was = sheet.hidden;
      }).observe(sheet, { attributes: true, attributeFilter: ['hidden'] });
    }
    document.addEventListener('animationend', e => { const t = e.target; if (t.classList && (t.classList.contains('pop') || t.classList.contains('nudge'))) t.classList.remove('pop', 'nudge'); });

    /* 9 pictures tip with how fast you scroll, then settle */
    if (!calm) {
      let lastY = scrollY, lastT = performance.now(), v = 0, raf = 0;
      const tick = () => { v *= 0.86; document.documentElement.style.setProperty('--vt', (Math.max(-9, Math.min(9, v))).toFixed(2) + 'deg'); raf = Math.abs(v) > 0.05 ? requestAnimationFrame(tick) : (document.documentElement.style.setProperty('--vt', '0deg'), 0); };
      addEventListener('scroll', () => { const now = performance.now(), dt = Math.max(8, now - lastT), dy = scrollY - lastY; lastY = scrollY; lastT = now; v = v * 0.5 + (dy / dt) * 3.2 * 0.5; if (!raf) raf = requestAnimationFrame(tick); }, { passive: true });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
