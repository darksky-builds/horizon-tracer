/* Typing on touch screens, one fix for every text box in every tab.
   Older iPad Safari can give a box the cursor without the keyboard. Two causes are handled here.
   1. A box focused by code instead of by a finger. Safari then shows the cursor and refuses the keyboard,
      and a second tap does nothing because the box already has focus. Code focus on a text box is skipped
      unless it happens inside a tap, and a tap on a box that already has focus refocuses it inside the tap.
   2. A box inside an embedded page (Learn, Night Video, My Sky). Safari 15 sometimes never opens the keyboard there.
   As a backup, letter keys open at the bottom when no keyboard shows up, and a small ABC button opens them any time.
   A box can opt out with data-own-keys on it or on a parent. Add ?keys=1 to the address to try it on a computer. */
function typeFix(win) {
  let d; try { d = win && win.document; if (!d || win.__typefix) return; win.__typefix = 1; } catch (e) { return; }
  const T = (() => { try { return win.top; } catch (e) { return win; } })();
  let force = false; try { force = /[?&]keys=1\b/.test(T.location.search) || /[?&]keys=1\b/.test(win.location.search); } catch (e) {}
  const touch = force || (win.matchMedia && win.matchMedia('(pointer: coarse)').matches);
  if (!touch) return;
  const TEXT = /^(text|search|number|email|url|tel|password|)$/;
  const isText = el => !!el && el.nodeType === 1 && !el.disabled && !el.readOnly &&
    (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && TEXT.test((el.getAttribute('type') || '').toLowerCase())));
  const own = el => !!(el.closest && (el.closest('[data-own-keys]') || (el.id === 'shQ' && d.getElementById('padBtn'))));
  const vv = () => { try { return T.visualViewport || win.visualViewport; } catch (e) { return win.visualViewport; } };
  const vh = () => { const v = vv(); return v ? v.height : (T.innerHeight || win.innerHeight); };
  let calm = vh(), calmW = T.innerWidth || win.innerWidth; /* the screen height with no keyboard up, for this width */
  const watch = () => { const w = T.innerWidth || win.innerWidth; if (w !== calmW && !isText(d.activeElement)) { calmW = w; calm = vh(); return; } /* turned the device: start over */ if (!isText(d.activeElement)) calm = Math.max(calm, vh()); };
  try { (vv() || win).addEventListener('resize', watch); } catch (e) {}
  const kbUp = () => vh() < calm - 120;

  /* boxes can always be selected, even inside pages that turn selection off */
  const css = d.createElement('style'); css.id = 'typeFixCss';
  css.textContent = 'input,textarea{-webkit-user-select:text!important;user-select:text!important}' +
    '.tfpad{position:fixed;left:0;right:0;bottom:0;z-index:2147483000;background:#15171c;border-top:1px solid #333;padding:6px 4px calc(6px + env(safe-area-inset-bottom));font:600 18px/1 -apple-system,system-ui,sans-serif;-webkit-user-select:none;user-select:none;touch-action:manipulation}' +
    '.tfpad .r{display:flex;gap:4px;justify-content:center;margin:4px 0}' +
    '.tfpad button{flex:1 1 0;max-width:64px;min-height:44px;border:0;border-radius:7px;background:#2a2d35;color:#f1f1f1;font:inherit;padding:0;margin:0;-webkit-appearance:none;appearance:none}' +
    '.tfpad button.w{max-width:none;flex:1.6 1 0;font-size:15px}.tfpad button.go{background:#3a6df0}' +
    '.tfpad button.sh.on{background:#e8e8e8;color:#111}.tfpad button.sh.lock{background:#e8e8e8;color:#111;box-shadow:inset 0 -3px 0 #3a6df0}' +
    '.tfpad .tfh{display:block;text-align:center;font:400 12px/1.3 -apple-system,system-ui,sans-serif;color:#9aa;margin:0 0 2px}' +
    '.tfabc{position:fixed;right:10px;bottom:calc(10px + env(safe-area-inset-bottom));z-index:2147483000;min-width:56px;min-height:44px;border-radius:22px;border:1px solid #444;background:#2a2d35;color:#f1f1f1;font:600 15px -apple-system,system-ui,sans-serif;padding:0 14px}' +
    '.tfred.tfpad,.tfred.tfabc{background:#120000;border-color:#400}.tfred button,.tfred.tfabc{background:#2a0000!important;color:#f33!important}.tfred .tfh{color:#c22}' +
    '.sheet{padding-bottom:var(--tfpad,0px)!important}' +
    '.tfnudge{outline:3px solid #3a6df0!important;outline-offset:2px}';
  (d.head || d.documentElement).appendChild(css);

  /* 1. code focus outside a tap is skipped on text boxes */
  const TAP = /^(click|touchend|touchstart|pointerup|pointerdown|mouseup|mousedown|keydown|keyup|submit|change|input)$/;
  const P = win.HTMLElement.prototype, nativeFocus = P.focus;
  P.focus = function () {
    if (isText(this) && !own(this) && d.activeElement !== this) {
      let ev = win.event; if (!ev || !TAP.test(ev.type)) { try { ev = T.event || ev; } catch (e) {} }
      if (!ev || !TAP.test(ev.type)) { /* show where to tap instead */
        const el = this; el.classList.add('tfnudge'); setTimeout(() => el.classList.remove('tfnudge'), 1600);
        try { el.scrollIntoView({ block: 'nearest' }); } catch (e) {}
        return;
      }
    }
    return nativeFocus.apply(this, arguments);
  };

  /* 2. a tap on a box that already has the cursor but no keyboard tries again inside the tap */
  d.addEventListener('touchend', e => {
    const el = e.target; if (!isText(el) || own(el) || d.activeElement !== el || kbUp()) return;
    try { el.blur(); nativeFocus.call(el); } catch (x) {}
  }, true);

  /* 3. backup letter keys */
  let pad = null, abc = null, cur = null, tapPad = 0, gone = false, timer = 0;
  const red = () => { try { return T.document.documentElement.classList.contains('red') || d.documentElement.classList.contains('red'); } catch (e) { return false; } };
  const mk = (k, t, c) => { const b = d.createElement('button'); b.type = 'button'; b.dataset.k = k; b.textContent = t; if (c) b.className = c; return b; };
  function build() {
    pad = d.createElement('div'); pad.className = 'tfpad'; pad.hidden = true; pad.setAttribute('role', 'group'); pad.setAttribute('aria-label', 'Letter keys');
    const h = d.createElement('span'); h.className = 'tfh'; h.textContent = 'Backup keys, for when the keyboard does not show up'; pad.appendChild(h);
    ['QWERTYUIOP', "ASDFGHJKL'", 'ZXCVBNM', '1234567890'].forEach((r, i) => {
      const row = d.createElement('div'); row.className = 'r';
      [...r].forEach(ch => row.appendChild(mk(ch.toLowerCase(), ch)));
      if (i === 2) {
        const sh = mk('shift', '⇧', 'w sh'); sh.setAttribute('aria-label', 'Capital letters. Tap once for one capital, twice to keep capitals on'); row.insertBefore(sh, row.firstChild);
        const b = mk('del', '⌫', 'w'); b.setAttribute('aria-label', 'Delete'); row.appendChild(b);
      }
      pad.appendChild(row);
    });
    const last = d.createElement('div'); last.className = 'r';
    [['-', '-', ''], ['.', '.', ''], ['clr', 'Clear', 'w'], [' ', 'Space', 'w'], ['hide', 'Hide', 'w'], ['go', 'Done', 'w go']].forEach(([k, t, c]) => last.appendChild(mk(k, t, c)));
    pad.appendChild(last);
    abc = d.createElement('button'); abc.type = 'button'; abc.className = 'tfabc'; abc.textContent = 'ABC'; abc.hidden = true; abc.setAttribute('aria-label', 'Show letter keys');
    d.body.appendChild(pad); d.body.appendChild(abc);
    const hold = e => { tapPad = Date.now(); if (e.type === 'mousedown') e.preventDefault(); };
    [pad, abc].forEach(x => { x.addEventListener('mousedown', hold); x.addEventListener('touchstart', hold, { passive: true }); });
    abc.addEventListener('click', () => { gone = false; show(true); });
    pad.addEventListener('click', e => { const b = e.target.closest && e.target.closest('button[data-k]'); if (b) key(b.dataset.k); });
  }
  function setVal(el, v) {
    const proto = el.tagName === 'TEXTAREA' ? win.HTMLTextAreaElement.prototype : win.HTMLInputElement.prototype;
    const set = Object.getOwnPropertyDescriptor(proto, 'value').set; set.call(el, v);
    el.dispatchEvent(new win.Event('input', { bubbles: true }));
  }
  /* capitals: a Shift key (twice keeps capitals on), and the first letter goes capital the way the box asks for,
     like the start of a name. The keys show the case they will type. */
  let shift = 0, shiftAt = 0;
  function autoCap(el) {
    if (!el) return false;
    const ty = (el.getAttribute('type') || 'text').toLowerCase(); if (/^(email|url|password|number)$/.test(ty)) return false;
    const mode = (el.getAttribute('autocapitalize') || (ty === 'search' ? 'none' : 'sentences')).toLowerCase();
    let v = el.value || '', a = v.length; try { if (d.activeElement === el && typeof el.selectionStart === 'number') a = el.selectionStart; } catch (e) {}
    const before = v.slice(0, a);
    if (mode === 'characters') return true;
    if (mode === 'words') return !before || /\s$/.test(before);
    if (mode === 'sentences' || mode === 'on') return !before.trim() || /[.!?]\s+$/.test(before);
    return false;
  }
  function caps() {
    if (!pad) return;
    const up = shift > 0 || autoCap(cur);
    pad.querySelectorAll('button[data-k]').forEach(b => { const k = b.dataset.k; if (k.length === 1 && /[a-z]/.test(k)) b.textContent = up ? k.toUpperCase() : k; });
    const sb = pad.querySelector('button[data-k="shift"]'); if (sb) { sb.classList.toggle('on', up && shift !== 2); sb.classList.toggle('lock', shift === 2); }
  }
  function key(k) {
    const el = cur; if (!el || !el.isConnected) { show(false); return; }
    if (k === 'shift') { const now = Date.now(); shift = shift === 2 ? 0 : shift === 1 && now - shiftAt < 450 ? 2 : shift === 1 ? 0 : 1; shiftAt = now; caps(); return; }
    if (k.length === 1 && /[a-z]/.test(k) && (shift > 0 || autoCap(el))) { k = k.toUpperCase(); if (shift === 1) shift = 0; }
    if (k === 'hide') { gone = true; show(false); abc.hidden = false; return; }
    if (k === 'go') {
      ['keydown', 'keypress', 'keyup'].forEach(t => el.dispatchEvent(new win.KeyboardEvent(t, { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true })));
      el.dispatchEvent(new win.Event('change', { bubbles: true }));
      show(false); cur = null; abc.hidden = true; try { el.blur(); } catch (e) {} return;
    }
    let v = el.value, a = v.length, b = v.length;
    try { if (typeof el.selectionStart === 'number' && d.activeElement === el) { a = el.selectionStart; b = el.selectionEnd; } } catch (e) {}
    if (k === 'clr') { v = ''; a = 0; }
    else if (k === 'del') { if (a === b && a > 0) a--; v = v.slice(0, a) + v.slice(b); }
    else {
      if ((el.getAttribute('type') || '') === 'number' && !/[0-9.\-]/.test(k)) return;
      const ml = el.maxLength; if (ml > 0 && v.length - (b - a) >= ml) return;
      v = v.slice(0, a) + k + v.slice(b); a += k.length;
    }
    setVal(el, v);
    try { if (d.activeElement === el) el.setSelectionRange(a, a); } catch (e) {}
    caps();
  }
  function show(on) {
    if (!pad) build();
    const r = red(); pad.classList.toggle('tfred', r); abc.classList.toggle('tfred', r);
    pad.hidden = !on; if (on) { abc.hidden = true; shift = 0; caps(); }
    d.body.style.paddingBottom = on ? pad.offsetHeight + 'px' : '';
    d.documentElement.style.setProperty('--tfpad', on ? pad.offsetHeight + 'px' : '0px'); /* sheets sit above the keys */
    if (on && cur) { try { const pr = pad.getBoundingClientRect(), fr = cur.getBoundingClientRect(); if (fr.bottom > pr.top - 8) cur.scrollIntoView({ block: 'center' }); } catch (e) {} }
  }
  d.addEventListener('focusin', e => {
    const el = e.target; if (!isText(el) || own(el)) return;
    cur = el; if (!pad) build();
    if (!pad.hidden) return;
    abc.hidden = false; abc.classList.toggle('tfred', red());
    clearTimeout(timer);
    timer = setTimeout(() => { if (d.activeElement === el && pad.hidden && !gone && !kbUp()) show(true); }, 900);
  });
  d.addEventListener('focusout', e => {
    if (e.target !== cur) return;
    setTimeout(() => {
      if (Date.now() - tapPad < 700) return; /* a tap on our own keys */
      if (isText(d.activeElement)) return;
      if (pad) { show(false); abc.hidden = true; } cur = null;
    }, 250);
  });
  /* a real keyboard key means the keyboard works, so the backup steps aside */
  d.addEventListener('keydown', e => { if (e.isTrusted && pad && !pad.hidden && e.key && e.key.length === 1) { gone = true; show(false); abc.hidden = false; } }, true);
}
typeFix(window);
