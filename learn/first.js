/* First shoot: a step by step guide to a first night with a Seestar, with a checklist kept on this device.
   Seestar app steps are taken from ZWO's own guides (named under each step). Where ZWO wrote a guide for one
   model only, the step says so. Nothing here is sent anywhere. */
var FIRST = (function () {
  'use strict';
  var SRC = {
    quick: ['ZWO, Quick Guide to the Seestar App', 'https://www.seestar.com/blogs/seestar-guide/quick-guide-to-the-seestar-app'],
    first: ['ZWO, Quick guide for first time users', 'https://www.seestar.com/blogs/tutorial/quick-guide-to-the-seestar-app-for-first-time-users-get-started-in-just-3-minutes'],
    level: ['ZWO, Seestar S50 Quickly Adjust Levels', 'https://www.seestar.com/blogs/tutorial/seestar-s50-quickly-adjust-levels'],
    lp: ['ZWO, Seestar LP filter guide', 'https://www.seestar.com/blogs/tutorial/seestar-light-pollution-filter-guide'],
    stack: ['ZWO, How to use Deep Sky Stack', 'https://www.seestar.com/blogs/tutorial/deep-sky-stack'],
    s50: ['ZWO, Seestar S50 FAQ', 'https://www.seestar.com/blogs/faq/s50'],
    app: ['Sky Planner, this app', null]
  };
  function scope() { var S = window.SCOPE || {}; return S; }
  function phases() {
    var S = scope(), nm = S.name || 'Seestar', model = S.src ? [nm + ' specs from ZWO', S.src] : null;
    return [
      { id: 'home', t: 'Before the night, at home', steps: [
        ['charge', 'Charge the ' + nm + ' all the way.', S.hours ? 'ZWO lists ' + S.hours + ' hours on a full battery.' : 'A full charge covers a normal night.', model ? [model] : []],
        ['app', 'Install the Seestar app from the App Store and sign in.', 'The first time, the telescope needs an internet connection to activate, so do this at home.', [SRC.s50, SRC.quick]],
        ['fw', 'Update the telescope when the Seestar app asks.', 'ZWO says the battery should be over 30% for an update. Let it finish before you unplug.', [SRC.s50]],
        ['spot', 'In Sky Planner, add your spot and trace your skyline in daylight.', 'Spots tab, then Trace. Four steps, phone at eye level, no bending.', [SRC.app]],
        ['go', 'On the night, open Tonight and look for GO.', 'Pick one or two targets from What’s up tonight. Note when each is clear and which way to face.', [SRC.app]]
      ] },
      { id: 'spot', t: 'At your spot', steps: [
        ['tripod', 'Set the tripod on firm ground with a clear view toward your target.', 'Grass or a deck can wobble. Pavement is steadier.', [SRC.app]],
        ['power', 'Press the power button.', 'ZWO says it focuses by itself when it starts up.', [SRC.s50]],
        ['wifi', 'Connect your phone to the telescope’s Wi-Fi.', 'Follow the Wi-Fi guide in the Seestar app. Wi-Fi settings are under Me.', [SRC.quick]],
        ['level', 'Level it.', 'In the Seestar app, open Seestar settings, then Advanced Functions, then Adjust Level, and tap Adjust. Tilt the tripod legs until the two circles overlap. ZWO wrote this guide for the S50, so the menu may look a little different on other models.', [SRC.level]]
      ] },
      { id: 'shoot', t: 'Shoot', steps: [
        ['mode', 'On the Seestar app’s Home tab, tap Stargazing.', 'Stargazing mode is for stars, nebulae and galaxies.', [SRC.quick]],
        ['find', 'Find your target in SkyAtlas.', 'Search its name, like M42, or look at Best Tonight.', [SRC.quick, SRC.first]],
        ['goto', 'Tap GoTo.', 'It finds the target, centers it and starts taking pictures by itself. Don’t touch the tripod while it works.', [SRC.quick, SRC.first]],
        ['lp', 'Leave the LP filter to the Seestar app.', 'It picks the filter for each target. A red icon means on, gray means off. Sky Planner’s target card says which to expect.', [SRC.lp]],
        ['wait', 'Let it stack.', 'The picture gets smoother the longer it runs. Aim for the minutes on the target card in Sky Planner. Those minutes are estimates.', [SRC.app]],
        ['sun', 'Never point it at the Sun without the solar filter.', 'ZWO says always use the solar filter for the Sun.', [SRC.first]]
      ] },
      { id: 'save', t: 'Save and finish', steps: [
        ['save', 'Save your picture to your phone.', 'Open the gallery from the Seestar app’s Home tab and save it.', [SRC.quick]],
        ['dss', 'Later, add up more shots with Deep Sky Stack.', 'In the gallery, tap Deep Sky Stack, then Add Images, pick the frames, tap OK, then Stack.', [SRC.stack]],
        ['off', 'Shut the telescope down from the Me tab.', 'Let it fold back before you pick it up.', [SRC.quick]],
        ['mine', 'Add your picture to Photos in Sky Planner.', 'It builds a video of your night and a 3D map of what you’ve shot. Your pictures stay on your phone.', [SRC.app]]
      ] }
    ];
  }
  function view(main, h, get, set, toast) {
    var S = scope(), key = 'first:' + (S.key || 's30pro'), done = get(key, {}) || {}, ph = phases();
    var total = 0, n = 0; ph.forEach(function (p) { p.steps.forEach(function (s) { total++; if (done[s[0]]) n++; }); });
    var prog = h('div', { class: 'prog' }, [h('i', { style: 'width:' + Math.round(100 * n / total) + '%' })]);
    var cnt = h('span', { text: n + ' of ' + total + ' done' });
    main.appendChild(h('section', { class: 'sect' }, [
      h('div', { class: 'lbl', text: 'First shoot' }),
      h('h1', { text: 'Your first night' }),
      h('p', { class: 'muted', text: 'Step by step with your ' + (S.name || 'Seestar') + '. Tick each step as you go. Your ticks stay on this device.' }),
      h('div', { class: 'stat' }, [cnt]), prog
    ]));
    ph.forEach(function (p) {
      main.appendChild(h('section', { class: 'sect' }, [h('h2', { text: p.t }), h('div', { class: 'list' }, p.steps.map(function (s, i) {
        var box = h('input', { type: 'checkbox', id: 'f-' + s[0] }); box.checked = !!done[s[0]];
        box.addEventListener('change', function () {
          if (box.checked) done[s[0]] = 1; else delete done[s[0]]; set(key, done);
          var m = Object.keys(done).length; cnt.textContent = m + ' of ' + total + ' done'; prog.firstChild.style.width = Math.round(100 * m / total) + '%';
          if (m === total) toast('That’s the whole first night. Nice work.');
        });
        var srcs = (s[3] || []).map(function (x) { return x[1] ? h('a', { href: x[1], target: '_blank', rel: 'noopener noreferrer', text: x[0] }) : h('span', { text: x[0] }); });
        var src = srcs.length ? h('small', { class: 'src' }, ['From ', srcs[0]].concat(srcs.slice(1).reduce(function (a, e) { return a.concat([', ', e]); }, []))) : null;
        return h('div', { class: 'fstep' }, [h('label', { for: 'f-' + s[0], class: 'fchk' }, [box, h('span', null, [h('b', { text: s[1] }), h('span', { class: 'fd', text: s[2] })])]), src]);
      }))]));
    });
    main.appendChild(h('section', { class: 'sect' }, [
      h('p', { class: 'fine', text: 'The Seestar app changes with updates. If a button has moved, the guides above are ZWO’s own and get updated there first.' }),
      h('button', { type: 'button', class: 'link', text: 'Clear my ticks', onclick: function () { done = {}; set(key, done); main.textContent = ''; view(main, h, get, set, toast); } })
    ]));
  }
  return { view: view };
})();
