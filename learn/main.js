(function () {
'use strict';

/* ---------- storage, this page's own keys only ---------- */
var P = 'learn1:';
function get(k, d) { try { var v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
function set(k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)); } catch (e) { toast('This device blocked saving. Private browsing can do that.'); } }
/* read only peek at Sky Planner's keys */
function peek(k) { try { var v = localStorage.getItem('smp3:' + k); return v == null ? null : JSON.parse(v); } catch (e) { return null; } }

/* ---------- dates. A night runs until 8 in the morning, same as Sky Planner ---------- */
function pad(n) { return (n < 10 ? '0' : '') + n; }
function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function nightKey() { var d = new Date(); if (d.getHours() < 8) d = new Date(d.getTime() - 12 * 3600000); return ymd(d); }
function addDays(s, n) { var p = s.split('-'); var d = new Date(+p[0], +p[1] - 1, +p[2] + n, 12); return ymd(d); }
function dayDiff(a, b) { var pa = a.split('-'), pb = b.split('-'); return Math.round((Date.UTC(+pb[0], +pb[1] - 1, +pb[2]) - Date.UTC(+pa[0], +pa[1] - 1, +pa[2])) / 86400000); }
var NIGHT = nightKey();

/* ---------- spacing. Nights until a question comes back, by box ---------- */
var GAPS = [1, 3, 7, 21, 60];
var MAX_REVIEW = 5;

var byId = {}; LESSONS.forEach(function (l) { byId[l.id] = l; });
var KIND_LESSON = {}; LESSONS.forEach(function (l) { if (l.track === 'kind') KIND_LESSON[l.kind] = l.id; });
var SPOT_LESSON = {}; LESSONS.forEach(function (l) { if (l.track === 'spot') SPOT_LESSON[l.target] = l.id; });
var KIND_WORD = { emission: 'Emission nebula', reflection: 'Reflection nebula', planetary: 'Planetary nebula', snr: 'Supernova remnant', cluster: 'Open cluster', globular: 'Globular cluster', galaxy: 'Galaxy' };

var CAT = null;         // catalog targets by id
var CAT_LIST = [];

/* ---------- state ---------- */
function seen() { return get('seen', {}); }
function cards() { return get('cards', {}); }
function cardId(lid, i) { return lid + '#' + i; }

function rateCard(id, how) {
  var c = cards(), x = c[id];
  if (!x) x = { b: -1, n: 0 };
  if (how === 'k') x.b = Math.min(x.b + 1, GAPS.length - 1);
  else if (how === 's') x.b = Math.max(x.b - 1, 0);
  else x.b = 0;
  if (x.b < 0) x.b = 0;
  x.due = addDays(NIGHT, how === 'k' ? GAPS[x.b] : 1);
  x.n = (x.n || 0) + 1; x.last = NIGHT; x.r = how;
  c[id] = x; set('cards', c);
  markNight();
}
function markNight() { var n = get('nights', []); if (n.indexOf(NIGHT) < 0) { n.push(NIGHT); if (n.length > 400) n = n.slice(-400); set('nights', n); } }
function dueCards() {
  var c = cards(), out = [];
  Object.keys(c).forEach(function (id) { var lid = id.split('#')[0]; if (byId[lid] && c[id].due && c[id].due <= NIGHT && c[id].last !== NIGHT) out.push(id); });
  out.sort(function (a, b) { return c[a].due < c[b].due ? -1 : c[a].due > c[b].due ? 1 : 0; });
  return out;
}

/* ---------- tonight's targets ---------- */
function planTargets() {
  var spot = peek('spot'), found = null, any = null;
  try {
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (!k || k.indexOf('smp3:plan:') !== 0) continue;
      if (k.slice(-NIGHT.length) !== NIGHT) continue;
      var v = JSON.parse(localStorage.getItem(k));
      if (!Array.isArray(v) || !v.length) continue;
      var ids = v.map(function (x) { return x && x.id; }).filter(Boolean);
      if (!ids.length) continue;
      if (spot != null && k === 'smp3:plan:' + spot + ':' + NIGHT) found = ids;
      else if (!any) any = ids;
    }
  } catch (e) {}
  return found || any || [];
}
function picked() { var p = get('pick', null); return p && p.night === NIGHT ? p : { night: NIGHT, ids: [], hidden: [] }; }
function tonightTargets() {
  var p = picked(), ids = planTargets().filter(function (id) { return p.hidden.indexOf(id) < 0; });
  p.ids.forEach(function (id) { if (ids.indexOf(id) < 0) ids.push(id); });
  return ids;
}
function fromPlanCount() { return planTargets().length; }
function tName(id) { var t = CAT && CAT[id]; return t && t.name && t.name !== id ? t.name + ' (' + id + ')' : id; }
function tKind(id) { var t = CAT && CAT[id]; return t ? t.kind : null; }

/* ---------- pick new lessons for tonight, mixed across tracks ---------- */
function newLessons() {
  var s = seen(), ts = tonightTargets(), lists = { spot: [], kind: [], gear: [], nav: [] };
  ts.forEach(function (id) {
    var sl = SPOT_LESSON[id]; if (sl && !s[sl] && lists.spot.indexOf(sl) < 0) lists.spot.push(sl);
    var k = tKind(id), kl = k && KIND_LESSON[k]; if (kl && !s[kl] && lists.kind.indexOf(kl) < 0) lists.kind.push(kl);
  });
  LESSONS.forEach(function (l) {
    if (s[l.id]) return;
    if (l.track === 'gear' || l.track === 'nav') lists[l.track].push(l.id);
    if (l.track === 'kind' && !ts.length && lists.kind.indexOf(l.id) < 0) lists.kind.push(l.id);
  });
  /* round robin so one night mixes kinds of lesson */
  var order = ['spot', 'kind', 'gear', 'nav'], out = [], more = true;
  while (more) { more = false; order.forEach(function (t) { if (lists[t].length) { out.push(lists[t].shift()); more = true; } }); }
  return out;
}

/* ---------- tiny DOM helper ---------- */
function h(tag, attrs, kids) {
  var e = document.createElement(tag);
  if (attrs) Object.keys(attrs).forEach(function (k) {
    var v = attrs[k];
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
    else if (v != null && v !== false) e.setAttribute(k, v === true ? '' : v);
  });
  (kids || []).forEach(function (c) { if (c == null || c === false) return; e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
  return e;
}
var main = document.getElementById('main');
function toast(msg) { var t = document.getElementById('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 2600); }

LX.init({ h: function () { return h.apply(null, arguments); }, get: get, set: set, toast: function (m) { toast(m); }, go: function (v, a) { go(v, a); }, cat: function () { return CAT_LIST; }, targets: function () { return tonightTargets(); }, tName: function (id) { return tName(id); }, kindLesson: KIND_LESSON });
MV.init({ h: function () { return h.apply(null, arguments); }, go: function (v, a) { go(v, a); }, cat: function () { return CAT_LIST; }, targets: function () { return tonightTargets(); }, spot: function () { return LX.getSpot(); } });

/* ---------- views ---------- */
var VIEW = 'home', VIEW_ARG = null;
function go(v, arg) { VIEW = v; VIEW_ARG = arg; render(); window.scrollTo(0, 0); }
document.getElementById('back').addEventListener('click', function () { if (VIEW === 'home') location.href = '../'; else if (VIEW === 'math' && VIEW_ARG) go('math'); else go('home'); });

function render() {
  document.getElementById('backTxt').textContent = VIEW === 'home' ? 'Sky Planner' : VIEW === 'math' && VIEW_ARG ? 'The math' : 'Tonight';
  main.textContent = '';
  if (VIEW === 'home') home();
  else if (VIEW === 'lesson') lessonView(VIEW_ARG);
  else if (VIEW === 'review') reviewView(VIEW_ARG);
  else if (VIEW === 'pick') pickView();
  else if (VIEW === 'all') allView();
  else if (VIEW === 'quiz') LX.quizView(main);
  else if (VIEW === 'find') LX.findView(main);
  else if (VIEW === 'math') { if (VIEW_ARG) MV.topic(main, VIEW_ARG); else MV.home(main); }
  else if (VIEW === 'first') FIRST.view(main, h, get, set, toast);
}

function home() {
  var ts = tonightTargets(), due = dueCards(), nl = newLessons(), s = seen(), nights = get('nights', []);
  var learned = Object.keys(s).filter(function (k) { return byId[k]; }).length;
  main.appendChild(h('section', { class: 'sect' }, [
    h('div', { class: 'lbl', text: 'Learn while I shoot' }),
    h('h1', { text: 'Tonight' }),
    h('p', { class: 'muted', text: 'A few minutes while the Seestar stacks. Old questions first, then something new.' }),
    h('div', { class: 'stat' }, [
      h('span', null, [h('b', { text: String(learned) }), ' of ' + LESSONS.length + ' lessons']),
      h('span', null, [h('b', { text: String(nights.length) }), nights.length === 1 ? ' night' : ' nights']),
      h('span', null, [h('b', { text: String(due.length) }), ' to review'])
    ]),
    h('div', { class: 'prog' }, [h('i', { style: 'width:' + Math.round(100 * learned / LESSONS.length) + '%' })])
  ]));

  /* first night guide: shown to anyone with beginner help on, and reachable from Sky Planner's Settings for everyone */
  if (peek('beginner')) {
    var fd = get('first:' + ((window.SCOPE || {}).key || 's30pro'), {}) || {}, fn = Object.keys(fd).length;
    main.appendChild(h('section', { class: 'sect' }, [
      h('h2', { text: 'Your first night' }),
      h('p', { class: 'muted', text: 'Step by step with your ' + ((window.SCOPE || {}).name || 'Seestar') + ', from charging it to saving your picture.' }),
      h('div', { class: 'list' }, [h('button', { type: 'button', class: 'row', onclick: function () { go('first'); } }, [h('span', { class: 't' }, ['First shoot guide', h('small', { text: fn ? fn + ' steps ticked so far' : 'With a checklist' })]), h('span', { class: 'mk', text: 'OPEN' })])])
    ]));
  }

  /* targets */
  var tsec = h('section', { class: 'sect' }, [h('div', { class: 'head' }, [h('h2', { text: 'Tonight’s targets' }), h('button', { type: 'button', class: 'link', text: ts.length ? 'Change' : 'Add targets', onclick: function () { go('pick'); } })])]);
  if (ts.length) {
    tsec.appendChild(h('div', { class: 'chips' }, ts.map(function (id) { return h('span', { class: 'chip' }, [h('b', { text: tName(id) })]); })));
    if (fromPlanCount()) tsec.appendChild(h('p', { class: 'fine', text: 'From your plan in Sky Planner.' }));
  } else {
    tsec.appendChild(h('p', { class: 'muted', text: 'No plan found for tonight on this device. Add the targets you’re shooting and the lessons will match them.' }));
  }
  main.appendChild(tsec);

  /* reviews */
  var rsec = h('section', { class: 'sect' }, [h('h2', { text: 'Warm up' })]);
  if (due.length) {
    var n = Math.min(due.length, MAX_REVIEW);
    rsec.appendChild(h('p', { class: 'muted', text: n === 1 ? 'One question from an earlier night.' : n + ' questions from earlier nights. Answer in your head first, then check.' }));
    rsec.appendChild(h('button', { type: 'button', class: 'pri', text: 'Start warm up', onclick: function () { go('review', { ids: due.slice(0, MAX_REVIEW), i: 0 }); } }));
    if (due.length > MAX_REVIEW) rsec.appendChild(h('p', { class: 'fine', text: (due.length - MAX_REVIEW) + ' more can wait for another night.' }));
  } else {
    rsec.appendChild(h('p', { class: 'muted', text: learned ? 'Nothing due tonight. Your next questions come back on their own.' : 'Questions show up here a night after you learn something.' }));
  }
  main.appendChild(rsec);

  /* new lessons */
  var nsec = h('section', { class: 'sect' }, [h('h2', { text: 'New tonight' })]);
  if (nl.length) {
    var first = nl.slice(0, 3);
    nsec.appendChild(h('p', { class: 'muted', text: 'Short ones. Do one per stack if that suits you.' }));
    nsec.appendChild(h('div', { class: 'list' }, first.map(lessonRow)));
    if (nl.length > 3) nsec.appendChild(h('button', { type: 'button', class: 'link', text: 'Browse all lessons', onclick: function () { go('all'); } }));
  } else {
    nsec.appendChild(h('p', { class: 'muted', text: 'You’ve gone through every lesson. Reviews keep it fresh.' }));
    nsec.appendChild(h('button', { type: 'button', class: 'link', text: 'Browse all lessons', onclick: function () { go('all'); } }));
  }
  main.appendChild(nsec);

  /* games */
  main.appendChild(h('section', { class: 'sect' }, [
    h('h2', { text: 'Quick games' }),
    h('p', { class: 'muted', text: 'A minute or two each. Good while a stack runs.' }),
    h('div', { class: 'list' }, [
      h('button', { type: 'button', class: 'row', onclick: function () { go('find'); } }, [h('span', { class: 't' }, ['Find it tonight', h('small', { text: ts.length ? 'Guess where your targets are, then check' : 'Guess where three easy targets are, then check' })]), h('span', { class: 'mk', text: 'PLAY' })]),
      h('button', { type: 'button', class: 'row', onclick: function () { go('quiz'); } }, [h('span', { class: 't' }, ['Name that kind', h('small', { text: 'Real sky pictures. Needs a signal.' })]), h('span', { class: 'mk', text: 'PLAY' })])
    ])
  ]));

  main.appendChild(h('section', { class: 'sect' }, [
    h('h2', { text: 'How the math works' }),
    h('p', { class: 'muted', text: 'Every data source and formula the app uses, with live numbers you can check.' }),
    h('div', { class: 'list' }, [h('button', { type: 'button', class: 'row', onclick: function () { go('math'); } }, [h('span', { class: 't' }, ['Open the math', h('small', { text: MV.topics.length + ' topics, from sunset to the GO call' })]), h('span', { class: 'mk', text: 'OPEN' })])])
  ]));

  main.appendChild(h('section', { class: 'sect' }, [
    h('p', { class: 'fine', text: 'Your progress stays on this device and is never sent anywhere.' }),
    h('button', { type: 'button', class: 'link', text: 'Start over', onclick: resetAll })
  ]));
}

function trackWord(t) { for (var i = 0; i < TRACKS.length; i++) if (TRACKS[i][0] === t) return TRACKS[i][1]; return ''; }
function lessonRow(id) {
  var l = byId[id], done = !!seen()[id];
  return h('button', { type: 'button', class: 'row', onclick: function () { go('lesson', id); } }, [
    h('span', { class: 't' }, [l.title, h('small', null, [trackWord(l.track), LX.hasVideo(id) ? h('i', { text: ' · video' }) : null, LX.hasPlay(id) ? h('i', { text: ' · hands-on' }) : null])]),
    h('span', { class: 'mk' + (done ? ' done' : ''), text: done ? 'DONE' : 'NEW' })
  ]);
}

function allView() {
  main.appendChild(h('section', { class: 'sect' }, [h('h1', { text: 'All lessons' })]));
  TRACKS.forEach(function (t) {
    var ids = LESSONS.filter(function (l) { return l.track === t[0]; }).map(function (l) { return l.id; });
    main.appendChild(h('section', { class: 'sect' }, [h('h2', { text: t[0] === 'spot' ? 'Famous targets' : t[1] }), h('div', { class: 'list', style: 'margin-top:10px' }, ids.map(lessonRow))]));
  });
}

/* ---------- a lesson ---------- */
function lessonView(id) {
  var l = byId[id]; if (!l) { go('home'); return; }
  var wrap = h('section', { class: 'sect' }, [h('span', { class: 'pill', text: trackWord(l.track) }), h('h1', { text: l.title, style: 'margin-top:8px' })]);
  main.appendChild(wrap);
  var body = h('div');
  function showBody() {
    body.appendChild(h('p', { class: 'big', text: l.big }));
    body.appendChild(LX.likeBlock(l.like));
    if (l.fig === 'dipper') body.appendChild(dipperFig());
    var hands = LX.handsOn(l); if (hands) body.appendChild(hands);
    body.appendChild(h('ul', { class: 'pts' }, l.points.map(function (p) { return h('li', { text: p }); })));
    if (l.terms && l.terms.length) body.appendChild(h('dl', { class: 'terms' }, [].concat.apply([], l.terms.map(function (t) { return [h('dt', { text: t[0] }), h('dd', { text: t[1] })]; }))));
    var vid = LX.videoBlock(l.id); if (vid) body.appendChild(vid);
    body.appendChild(h('div', { class: 'try' }, [h('div', { class: 'lbl', text: 'Try it tonight' }), h('p', { text: l.tryit, style: 'margin:6px 0 0' })]));
    body.appendChild(h('div', { class: 'src' }, [h('div', { class: 'lbl', text: 'Sources' })].concat(l.src.map(function (s) { return h('div', null, [h('a', { href: s[1], target: '_blank', rel: 'noopener', text: s[0] })]); }))));
    body.appendChild(h('p', { class: 'fine', text: 'Source links need a signal. The lesson itself works offline.' }));
    /* check yourself */
    var qs = h('div', { class: 'sect' }, [h('h2', { text: 'Check yourself' }), h('p', { class: 'muted', text: 'Say the answer in your head or out loud first. Then check and be honest about how it went.' })]);
    l.qs.forEach(function (q, i) { qs.appendChild(qCard(q[0], q[1], cardId(l.id, i), null)); });
    body.appendChild(qs);
    /* say it back */
    var notes = get('notes', {});
    var ta = h('textarea', { 'aria-label': 'Say it back in your own words', placeholder: 'Explain it like you’re telling a friend at the scope.' });
    ta.value = notes[l.id] || '';
    ta.addEventListener('input', function () { var n = get('notes', {}); if (ta.value.trim()) n[l.id] = ta.value; else delete n[l.id]; set('notes', n); });
    body.appendChild(h('div', { class: 'sect' }, [h('h2', { text: 'Say it back (optional)' }), h('p', { class: 'muted', text: 'One or two sentences in your own words. Saved on this device only.' }), ta]));
    body.appendChild(h('div', { class: 'btns' }, [h('button', { type: 'button', class: 'pri', text: 'Done, back to tonight', onclick: function () { var s = seen(); if (!s[l.id]) { s[l.id] = NIGHT; set('seen', s); markNight(); } go('home'); } })]));
  }
  if (l.pre && !seen()[id]) {
    var g = h('div', { class: 'card', style: 'margin-top:14px' }, [h('div', { class: 'lbl', text: 'Guess first' }), h('p', { class: 'q', text: l.pre.q }), h('p', { class: 'fine', text: 'A guess, even a wrong one, helps the lesson stick.' })]);
    var opts = h('div', { class: 'guess' });
    l.pre.o.forEach(function (o, i) {
      opts.appendChild(h('button', { type: 'button', text: o, onclick: function () {
        var bs = opts.querySelectorAll('button');
        for (var j = 0; j < bs.length; j++) { bs[j].disabled = true; if (j === l.pre.a) bs[j].className = 'right'; }
        if (i !== l.pre.a) this.className = 'wrong';
        g.appendChild(h('p', { style: 'margin:12px 0 0', text: (i === l.pre.a ? 'Right. ' : 'Not quite. ') + l.pre.why }));
        showBody();
      } }));
    });
    g.appendChild(opts);
    g.appendChild(h('button', { type: 'button', class: 'link', text: 'Skip the guess', onclick: function () { g.remove(); showBody(); } }));
    wrap.appendChild(g);
  } else showBody();
  wrap.appendChild(body);
}

/* one question with reveal and a self rating */
function qCard(q, a, cid, done) {
  var c = h('div', { class: 'card', style: 'margin-top:10px' }, [h('p', { class: 'q', text: q })]);
  var show = h('button', { type: 'button', text: 'Show answer', onclick: function () {
    show.remove();
    c.appendChild(h('div', { class: 'a', text: a }));
    var r = h('div', { class: 'rate' }, [
      h('button', { type: 'button', class: 'k', text: 'Knew it', onclick: function () { pick('k'); } }),
      h('button', { type: 'button', class: 's', text: 'Shaky', onclick: function () { pick('s'); } }),
      h('button', { type: 'button', class: 'm', text: 'Missed', onclick: function () { pick('m'); } })
    ]);
    c.appendChild(r);
    function pick(how) {
      rateCard(cid, how);
      var x = cards()[cid], n = dayDiff(NIGHT, x.due);
      r.remove();
      c.appendChild(h('p', { class: 'fine', text: n === 1 ? 'This comes back next night.' : 'This comes back in ' + n + ' nights.' }));
      if (done) done();
    }
  } });
  c.appendChild(show);
  return c;
}

function reviewView(arg) {
  var ids = arg.ids, i = arg.i;
  if (i >= ids.length) {
    main.appendChild(h('section', { class: 'sect' }, [h('h1', { text: 'Warm up done' }), h('p', { class: 'muted', text: 'Nice. Now pick something new, or just watch the stack come in.' }), h('button', { type: 'button', class: 'pri', text: 'Back to tonight', onclick: function () { go('home'); } })]));
    return;
  }
  var cid = ids[i], lid = cid.split('#')[0], qi = +cid.split('#')[1], l = byId[lid];
  if (!l || !l.qs[qi]) { go('review', { ids: ids, i: i + 1 }); return; }
  var sec = h('section', { class: 'sect' }, [h('div', { class: 'lbl', text: 'Warm up ' + (i + 1) + ' of ' + ids.length }), h('div', { class: 'prog' }, [h('i', { style: 'width:' + Math.round(100 * i / ids.length) + '%' })]), h('p', { class: 'fine', text: 'From ' + l.title })]);
  sec.appendChild(qCard(l.qs[qi][0], l.qs[qi][1], cid, function () {
    sec.appendChild(h('div', { class: 'btns' }, [
      h('button', { type: 'button', class: 'pri', text: i + 1 < ids.length ? 'Next' : 'Finish', onclick: function () { go('review', { ids: ids, i: i + 1 }); } }),
      h('button', { type: 'button', text: 'Reread the lesson', onclick: function () { go('lesson', lid); } })
    ]));
  }));
  main.appendChild(sec);
}

/* ---------- pick targets by hand ---------- */
function pickView() {
  var p = picked(), plan = planTargets();
  var sec = h('section', { class: 'sect' }, [h('h1', { text: 'Tonight’s targets' }), h('p', { class: 'muted', text: 'Lessons match what you’re shooting. Search by name or number, like M42 or Pleiades.' })]);
  var list = h('div', { class: 'chips' });
  function drawChips() {
    list.textContent = '';
    var ts = tonightTargets();
    if (!ts.length) list.appendChild(h('span', { class: 'fine', text: 'None yet.' }));
    ts.forEach(function (id) {
      list.appendChild(h('span', { class: 'chip' }, [h('b', { text: tName(id) }), h('button', { type: 'button', 'aria-label': 'Remove ' + id, text: '×', onclick: function () {
        p = picked();
        var k = p.ids.indexOf(id); if (k >= 0) p.ids.splice(k, 1);
        if (plan.indexOf(id) >= 0 && p.hidden.indexOf(id) < 0) p.hidden.push(id);
        set('pick', p); drawChips();
      } })]));
    });
  }
  drawChips();
  sec.appendChild(list);
  var input = h('input', { type: 'search', placeholder: 'Search targets', 'aria-label': 'Search targets', autocomplete: 'off', autocorrect: 'off', spellcheck: 'false' });
  var res = h('div', { class: 'results', hidden: true });
  input.addEventListener('input', function () {
    var q = input.value.trim().toLowerCase().replace(/\s+/g, ' ');
    res.textContent = '';
    if (!q || !CAT_LIST.length) { res.hidden = true; return; }
    var qn = q.replace(/\s/g, '');
    var hits = CAT_LIST.filter(function (t) { return t.id.toLowerCase().replace(/\s/g, '') === qn || t.id.toLowerCase().replace(/\s/g, '').indexOf(qn) === 0 || (t.name || '').toLowerCase().indexOf(q) >= 0; }).slice(0, 30);
    res.hidden = !hits.length;
    hits.forEach(function (t) {
      res.appendChild(h('button', { type: 'button', onclick: function () {
        p = picked();
        var k = p.hidden.indexOf(t.id); if (k >= 0) p.hidden.splice(k, 1);
        if (plan.indexOf(t.id) < 0 && p.ids.indexOf(t.id) < 0) p.ids.push(t.id);
        set('pick', p); input.value = ''; res.hidden = true; res.textContent = ''; drawChips();
      } }, [t.name && t.name !== t.id ? t.name + ' ' : '', h('small', { text: t.id + ' · ' + (KIND_WORD[t.kind] || t.type || '') })]));
    });
  });
  sec.appendChild(input); sec.appendChild(res);
  if (!CAT_LIST.length) sec.appendChild(h('p', { class: 'fine', text: 'The target list hasn’t loaded. Open this page once with a signal so it can save the list for offline use.' }));
  sec.appendChild(h('div', { class: 'btns' }, [h('button', { type: 'button', class: 'pri', text: 'Done', onclick: function () { go('home'); } })]));
  main.appendChild(sec);
}

function resetAll() {
  if (!confirm('Start over? This clears your lessons, notes and review schedule on this device.')) return;
  ['seen', 'cards', 'notes', 'nights', 'pick'].forEach(function (k) { try { localStorage.removeItem(P + k); } catch (e) {} });
  toast('Started over'); go('home');
}

/* ---------- Big Dipper to Polaris figure ---------- */
function dipperFig() {
  var NS = 'http://www.w3.org/2000/svg';
  function s(tag, a) { var e = document.createElementNS(NS, tag); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); return e; }
  var svg = s('svg', { viewBox: '0 90 320 225', class: 'fig', role: 'img', 'aria-label': 'Draw a line from Merak through Dubhe and go about five times that gap to reach Polaris' });
  /* handle end, handle, handle, Megrez, Dubhe, Merak, Phecda. Pointer gap Merak to Dubhe is the vector (6, -26). */
  var stars = [[40, 282], [80, 262], [110, 256], [145, 250], [206, 246], [200, 272], [150, 280]];
  svg.appendChild(s('polyline', { points: stars.map(function (p) { return p.join(','); }).join(' ') + ' 145,250', fill: 'none', stroke: 'var(--faint)', 'stroke-width': 1.2 }));
  svg.appendChild(s('line', { x1: 200, y1: 272, x2: 236, y2: 116, stroke: 'var(--acc)', 'stroke-width': 1.5, 'stroke-dasharray': '4 4' }));
  for (var k = 1; k < 5; k++) svg.appendChild(s('circle', { cx: 206 + 6 * k, cy: 246 - 26 * k, r: 1.8, fill: 'var(--acc)' }));
  stars.forEach(function (p, i) { svg.appendChild(s('circle', { cx: p[0], cy: p[1], r: (i === 4 || i === 5) ? 4.5 : 3.2, fill: (i === 4 || i === 5) ? 'var(--acc)' : 'var(--text)' })); });
  svg.appendChild(s('circle', { cx: 236, cy: 116, r: 5, fill: 'var(--text)' }));
  function t(x, y, str) { var e = s('text', { x: x, y: y }); e.textContent = str; svg.appendChild(e); }
  t(246, 120, 'Polaris'); t(210, 288, 'Merak'); t(216, 250, 'Dubhe'); t(30, 304, 'Big Dipper handle'); t(232, 186, 'about 5 gaps');
  return svg;
}

/* ---------- red mode ---------- */
var redBtn = document.getElementById('redBtn');
function setRed(on) { document.documentElement.classList.toggle('red', on); redBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); var m = document.querySelector('meta[name=theme-color]'); if (m) m.content = on ? '#060000' : '#08090b'; }
setRed(document.documentElement.classList.contains('red'));
redBtn.addEventListener('click', function () { var on = !document.documentElement.classList.contains('red'); setRed(on); set('red', on); });

/* ---------- start ---------- */
(function () { var m = /^#math(?:-([a-z]+))?$/.exec(location.hash || ''); if (m) { VIEW = 'math'; VIEW_ARG = m[1] || null; } else if (location.hash === '#first') VIEW = 'first'; })();
render();
fetch('../catalog.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (c) {
  CAT = {}; CAT_LIST = c.targets || [];
  CAT_LIST.forEach(function (t) { CAT[t.id] = t; });
  if (VIEW === 'home' || VIEW === 'pick' || (VIEW === 'math' && !VIEW_ARG)) render();
}).catch(function () {});
window.addEventListener('hashchange', function () { var m = /^#math(?:-([a-z]+))?$/.exec(location.hash || ''); if (m) go('math', m[1] || null); else if (location.hash === '#first') go('first'); });
window.addEventListener('pageshow', function (e) { if (e.persisted) { NIGHT = nightKey(); render(); } });
document.addEventListener('visibilitychange', function () { if (!document.hidden && nightKey() !== NIGHT) { NIGHT = nightKey(); if (VIEW === 'home') render(); } });
/* offline saving now comes from Sky Planner itself, so retire the old Learn-only worker */
if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) navigator.serviceWorker.getRegistrations().then(function (rs) { rs.forEach(function (r) { if (/\/learn\/$/.test(r.scope)) r.unregister(); }); }).catch(function () {});
})();
