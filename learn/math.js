/* How the math works. Every data source and every calculation Sky Planner uses, in plain words,
   with the formula and where it comes from. The live numbers at the top run the app's own code
   (../core.js and ../wmm.js are built from the same source as the app), so what you see here is
   exactly what the app computes. */
var MV = (function () {
'use strict';

var USNO_SUN = ['USNO, Computing approximate solar coordinates', 'https://aa.usno.navy.mil/faq/sun_approx'];
var USNO_ST = ['USNO, Computing approximate sidereal time', 'https://aa.usno.navy.mil/faq/GAST'];
var USNO_RST = ['USNO, Rise, set and twilight definitions', 'https://aa.usno.navy.mil/faq/RST_defs'];
var MEEUS = ['Jean Meeus, Astronomical Algorithms, 2nd edition (book, Willmann-Bell 1998)', null];
var WMM_SRC = ['NOAA NCEI, World Magnetic Model', 'https://www.ncei.noaa.gov/products/world-magnetic-model'];
var OM = ['Open-Meteo, weather forecast API', 'https://open-meteo.com/en/docs'];
var OMAQ = ['Open-Meteo, air quality API', 'https://open-meteo.com/en/docs/air-quality-api'];
var SIMBAD = ['SIMBAD astronomical database, CDS Strasbourg', 'https://simbad.cds.unistra.fr/'];
var ONGC = ['OpenNGC catalog (CC BY-SA 4.0)', 'https://github.com/mattiaverga/OpenNGC'];
var H2F = ['CDS hips2fits picture service', 'https://alasky.cds.unistra.fr/hips-image-services/hips2fits'];
var D3C = ['d3-celestial by Olaf Frohn (BSD 3-clause)', 'https://github.com/ofrohn/d3-celestial'];
var IANA = ['IANA time zone database', 'https://www.iana.org/time-zones'];
var KARNEY = ['C. F. F. Karney, Transverse Mercator with an accuracy of a few nanometers (2011)', 'https://arxiv.org/abs/1002.1417'];
var SC = window.SCOPE || { name: 'Seestar S30 Pro', fl: 160, w: 3840, h: 2160, px: 2.9, sensor: 'Sony IMX585', maker: '4.6° corner to corner', src: 'https://eu.seestar.com/collections/seestar-smart-telescope/products/seestar-s30-pro' };
var SC_W = SC.w * SC.px / 1000, SC_H = SC.h * SC.px / 1000, SC_FW = 2 * Math.atan(SC_W / 2 / SC.fl) * 180 / Math.PI, SC_FH = 2 * Math.atan(SC_H / 2 / SC.fl) * 180 / Math.PI;
var SEESTAR = [SC.name + ' specs from ZWO (' + SC.fl + ' mm, ' + SC.sensor + ', ' + SC.w + ' x ' + SC.h + ')', SC.src];

/* Each topic: what it is in plain words, the formulas exactly as the code runs them, where you see the
   result in the app, how far to trust it, and the sources. */
var T = [
  { id: 'data', title: 'Where every number comes from', sub: 'The data sources, and what leaves your device',
    body: [
      'Sky Planner does its math on your device. It only reaches out for three things, and none of them carries your name or your saved spots.',
      'Target positions come from SIMBAD, the reference database at the Strasbourg observatory. They are J2000 coordinates, meaning where each target sat on January 1, 2000. Sizes and brightness come from the OpenNGC catalog and were checked against SIMBAD. The list has 171 targets and was built on December 11, 2026.',
      'The star map uses Hipparcos stars down to magnitude 5.6 and the constellation lines from d3-celestial. Target pictures are the DSS2 sky survey, cut out by the CDS hips2fits service. The facts on each target (distance, who found it, and so on) name the paper they came from right on the target.',
      'Weather comes from Open-Meteo, hour by hour. Compass correction comes from the NOAA World Magnetic Model 2025, which is built into the app, so it works with no signal. Time zones come from the time zone database inside your browser.'
    ],
    f: [
      'Sent to Open-Meteo     your spot rounded to 2 decimals (about 1 km), nothing else',
      'Sent to CDS            the target’s sky position, to fetch its picture',
      'Read from this site    the catalog, star map and app files',
      'Never sent anywhere    your spots, skylines, plans, photos and progress'
    ],
    where: 'Every tab.', sure: 'Positions are reference grade. Sizes vary between catalogs by 10 to 20 percent for faint edges, so treat framing advice as an estimate.',
    src: [SIMBAD, ONGC, D3C, H2F, OM, WMM_SRC, IANA] },

  { id: 'time', title: 'Clock time to sky time', sub: 'Julian date and sidereal time',
    body: [
      'Astronomy counts days in one long run called the Julian date, so any two moments are just a subtraction apart. The app turns your device clock (milliseconds since 1970) into a Julian date.',
      'The sky turns once every 23 hours 56 minutes, not 24, because Earth also moves along its orbit. Sidereal time is the clock that keeps pace with the stars. It tells you which part of the sky is due south right now. Add your longitude and you get your local sidereal time.'
    ],
    f: [
      'JD = ms ÷ 86,400,000 + 2,440,587.5',
      'D = JD − 2,451,545.0            days since noon, Jan 1 2000 (J2000)',
      'GMST = 280.46061837° + 360.98564736629° × D + 0.000387933° × (D ÷ 36525)²',
      'LST = GMST + longitude          east is plus, west is minus',
      'USNO writes the same rate in hours, 1.0027379 sidereal days per solar day'
    ],
    where: 'Inside every position the app works out.', sure: 'Good to well under a second of time. It skips the leap second difference between atomic and Earth time (under 1 second), which moves a target by less than 0.004°.',
    src: [USNO_ST, MEEUS] },

  { id: 'pos', title: 'Where a target is in your sky', sub: 'Precession, height and compass direction',
    body: [
      'Catalog positions are for the year 2000. Earth’s axis wobbles slowly like a spinning top, so every target drifts about 50 arcseconds a year. The app moves each position from 2000 to tonight using the standard yearly rates.',
      'Then it turns sky coordinates into what you see. The hour angle says how far the target has turned past due south. Your latitude tilts the sky. Out come height above the horizon and compass direction from true north.',
      'The app does not add refraction to targets. Air bends light up by about half a degree at the horizon, but above 20°, where you shoot, it is under 3 arcminutes.'
    ],
    f: [
      'years = (date − Jan 1 2000, noon) ÷ 365.25 days',
      'RA  += (3.07496 + 1.33621 × sin RA × tan Dec) × 15″ × years',
      'Dec += 20.0431″ × cos RA × years',
      'H = LST − RA                     hour angle',
      'height = asin(sin Dec × sin lat + cos Dec × cos lat × cos H)',
      'direction = atan2(−cos Dec × sin H, sin Dec × cos lat − cos Dec × sin lat × cos H)',
      '            measured from true north, through east'
    ],
    where: 'Plan, Sky, Point to find, Build my night, My Sky.', sure: 'Within about 1 arcminute for these years. The Seestar frame is at least 76 arcminutes wide, so this is far finer than you need.',
    src: [MEEUS, SIMBAD] },

  { id: 'sun', title: 'Sunset, twilight and real dark', sub: 'The Sun’s position and the night grid',
    body: [
      'The Sun’s position uses the short formula the US Naval Observatory publishes for this. The app then finds its height the same way as any target.',
      'Sunset and sunrise are when the Sun’s center is 0.833° below the horizon. That allows for the Sun’s size and for the air bending its light. Twilight ends and real dark starts when the Sun is 18° below. The shaded band on the timeline is twilight, between 6° and 18° below.',
      'The night is worked out every 5 minutes from 4 pm to 8 am at the spot, 192 steps. Exact times like sunset come from drawing a straight line between the two steps on either side.'
    ],
    f: [
      'n = D (days since J2000)',
      'L = 280.460° + 0.9856474° × n          mean longitude',
      'g = 357.528° + 0.9856003° × n          mean anomaly',
      'λ = L + 1.915° × sin g + 0.020° × sin 2g',
      'ε = 23.439° − 0.0000004° × n           tilt of Earth’s axis',
      'RA = atan2(cos ε × sin λ, cos λ)     Dec = asin(sin ε × sin λ)',
      'sunset, sunrise at −0.833°   twilight band −6° to −18°   dark below −18°',
      't = t1 + (level − h1) ÷ (h2 − h1) × 5 min   (crossing between two steps)'
    ],
    where: 'Plan tab times, timeline shading, and which hours count as dark everywhere else.', sure: 'USNO rates this formula at about 1 arcminute. Times come out within about a minute of the Naval Observatory’s tables. Their current page lists coefficients a hair different in the last digits, which changes the answer by under 0.01°.',
    src: [USNO_SUN, USNO_RST] },

  { id: 'moon', title: 'The Moon', sub: 'Position, moonrise and how lit it is',
    body: [
      'The Moon moves fast and wobbles, so it needs a longer formula. The app uses the main terms of the Meeus lunar series: 28 for its longitude, 13 for its latitude and 13 for its distance. The Sun’s pull on the Moon changes slightly over the centuries, which is the E factor.',
      'The Moon is close enough that where you stand on Earth matters. Seen from the ground it sits up to about 1° lower than seen from Earth’s center, so the app lowers it by that amount (parallax).',
      'How lit it is comes from the angle between the Sun and Moon as seen from Earth.'
    ],
    f: [
      'longitude = L′ + Σ (term × E^k × sin(a×D + b×M + c×M′ + d×F)) ÷ 1,000,000',
      'E = 1 − 0.002516 × T      T = centuries since 2000',
      'parallax drop = asin(6378.14 km ÷ distance) × cos(height)',
      'lit = (1 + cos i) ÷ 2      i = phase angle from the Moon to Sun elongation',
      'gap to a target: cos s = sin d1 × sin d2 + cos d1 × cos d2 × cos(RA1 − RA2)',
      'moonrise and moonset = the Moon’s center crossing 0°'
    ],
    where: 'Plan tab Moon line, moon gap on each target, the score.', sure: 'About 0.05° in position, plenty for planning. Moonrise uses the center at 0° rather than the almanac’s exact edge rule, so it can differ from a printed table by a few minutes.',
    src: [MEEUS] },

  { id: 'mask', title: 'Your skyline', sub: 'How a trace becomes the blocked part of your sky',
    body: [
      'Your skyline is stored as 720 slices, one every half degree of compass direction. Each slice holds how high the trees or roof reach in that direction.',
      'Between two traced points, the app joins them along the shortest path across the sky (a great circle), like a string pulled tight between two treetops. If two points are more than 60° apart, the gap is filled flat at the higher of the two, to stay on the safe side.',
      'The safety margin pads the skyline. Small raises it 2° and widens it 1° each side. Large raises it 3° and widens it 2°. Widening means each slice takes the highest skyline next to it.',
      'Open sky percent weighs each slice by how much sky it really covers, like the bands on a globe. A degree near the horizon covers more sky than a degree near overhead.'
    ],
    f: [
      'slice = round(direction ÷ 0.5°)       720 slices',
      'between points: height follows the great circle through both points',
      'margin: slice = max(skyline within ±side) + up      Small 2° up, 1° side; Large 3°, 2°',
      'open % = Σ (sin top − sin bottom of open sky) ÷ Σ (sin 90° − sin lowest height)'
    ],
    where: 'Spots tab, the skyline on the Sky tab, every blocked or clear call.', sure: 'As good as the trace. A trace taken in the dark at 25 m from the trees is usually within 1 to 2°. The margin covers that.',
    src: [MEEUS] },

  { id: 'trace', title: 'Tracing standing up', sub: 'Compass, declination and the eye-level fix',
    body: [
      'Your iPhone and iPad compass points to magnetic north. The app adds the magnetic declination for your spot and today’s date, from the World Magnetic Model 2025. In the northeast US that is around 12 to 14° west. The live check on the math page shows yours.',
      'The compass is only trusted while the device is within 15° of level. When you tilt up, the gyro carries the heading, and the compass gently corrects it, 5 percent per reading. Each saved point is the average of the last 0.6 seconds, averaged as directions so 359° and 1° average to 0° and not 180°. It counts as steady when it wobbled less than 2°.',
      'Because you trace standing with the iPad at eye level, you see over the trees a little more than the scope on its tripod does. The app lowers your view to the scope with the eye-level fix. Tap the foot of a tree to measure how far away the trees are.',
      'The north check lets you aim at one of 16 bright stars. Their positions are moved to tonight with the full precession formula, and the average miss becomes a correction for the whole trace.'
    ],
    f: [
      'true direction = magnetic + declination + north check offset',
      'eye = your height × 0.936         eyes sit about 6.4% below the top of the head',
      'true height = atan(tan(measured) + (eye − scope lens height) ÷ distance)',
      'distance = near 10 m, mid 25 m, far 60 m, or from a foot tap',
      'foot tap: distance = eye ÷ tan(angle down to the foot), kept between 2 and 500 m',
      'steady = average of 0.6 s, wobble under 2°      north check shown as good within 3°'
    ],
    where: 'Trace steps 1 to 4, the spot editor, Guided 360.', sure: 'Compass accuracy is the weak point, usually 2 to 5° on a phone and worse near cars or metal. The north check is the fix. Declination from the model is good to under half a degree.',
    src: [WMM_SRC, MEEUS] },

  { id: 'find', title: 'Point to find', sub: 'How the arrow knows where to go',
    body: [
      'The motion sensors report many times a second. The app only keeps the newest reading and does all the math once per screen refresh, so nothing stacks up and lags.',
      'It smooths the direction the camera faces. When you hold still, it averages over about a quarter second so the picture is calm. When you sweep fast, it drops to a few hundredths of a second so it keeps up. Shakes smaller than 0.08° are ignored.',
      'The compass only sets north. It is trusted when the device is near level, held still and the compass says it is accurate, and even then it eases in over about 1.5 seconds so it cannot jerk the view.',
      'The target’s place on screen comes from projecting its direction onto the camera’s right and up directions, then turning for how you hold the device.'
    ],
    f: [
      'turn speed w = 0.7 × w + 0.3 × (angle moved ÷ time)',
      'smoothing time = 220 ms when w < 4°/s, 35 ms when w > 60°/s, sliding between',
      'k = 1 − e^(−dt ÷ smoothing time)       new view = blend(old, newest, k)',
      'compass used when height within 20°, w < 10°/s and accuracy ≤ 25°',
      'on screen: x = target · right, y = target · up, then rotate by screen angle'
    ],
    where: 'Point to find on the Night tab.', sure: 'As good as the compass, usually within a few degrees. Run the north check in Trace first and it gets tighter.',
    src: [WMM_SRC] },

  { id: 'score', title: 'Ranking tonight’s targets', sub: 'Clear, blocked, the score and the best window',
    body: [
      'Every 5 minutes each target gets one of four states. Below the horizon. Blocked, if it is behind your skyline or under your lowest height (20° unless you changed it). Too high, over 85°, where the Seestar mount struggles to track straight overhead. Or clear.',
      'Only clear steps in real dark count. Each one adds to the score. Higher targets score more because you look through less air. The Moon takes points off when it is up, lit, and close to the target. Targets the Seestar’s light pollution filter helps (emission nebulas, supernova remnants, planetary nebulas) lose less to the Moon.',
      'The best window is the longest unbroken run of clear dark steps. These weights are my own judgment calls tuned for the S30 Pro, not from a paper. The app uses the same weights for every Seestar model.'
    ],
    f: [
      'each clear dark step adds (0.45 + 0.55 × sin height) × (1 − moon) × 5 min',
      'moon = lit × close × filter       only while the Moon is up',
      'close = 1 under 25° away, 0.25 over 90° away, sliding between',
      'filter = 0.4 if the light pollution filter helps, 0.85 if not',
      'sorted by score, then by clear dark hours'
    ],
    where: 'Plan tab order, Build my night, Random and Swap one.', sure: 'The clear or blocked call is as good as your skyline. The score itself is a ranking aid (estimate), so use it to compare targets, not as a promise.',
    src: [USNO_RST] },

  { id: 'scope', title: 'Seestar framing and time', sub: 'Field of view, pixel scale, mosaics and minutes',
    body: [
      'The ' + SC.name.replace('Seestar ', '') + ' has a ' + SC.fl + ' mm lens and a ' + SC.sensor + ' sensor, ' + SC.w + ' by ' + SC.h + ' pixels at ' + SC.px + ' microns each. From that the app works out the frame and how much sky each pixel covers. You can pick your model in Sky Planner’s Settings.',
      'Then it compares the target’s size from the catalog. Under 7.5% of the frame height reads as small. Over 85% reads as tight. Longer than the frame height but shorter than its width fits only when turned right. Bigger than that gets a mosaic estimate, assuming 15% overlap between panels.',
      'The minutes are rules of thumb for this scope from experience, not from a paper, so they are labelled as estimates in the app.'
    ],
    f: [
      'sensor = ' + SC.w + ' × ' + SC.px + ' µm = ' + SC_W.toFixed(2) + ' mm by ' + SC.h + ' × ' + SC.px + ' µm = ' + SC_H.toFixed(2) + ' mm',
      'field = 2 × atan(size ÷ (2 × ' + SC.fl + ' mm)) = ' + SC_FW.toFixed(2) + '° × ' + SC_FH.toFixed(2) + '° (ZWO lists ' + SC.maker + ')',
      'pixel scale = 206.265 × ' + SC.px + ' ÷ ' + SC.fl + ' = ' + (206.265 * SC.px / SC.fl).toFixed(2) + ' arcsec per pixel',
      'mosaic panels = ceil(long side ÷ (width × 0.85)) × ceil(short side ÷ (height × 0.85))',
      'minutes (least, good): emission 60, 120   remnant 90, 150   planetary 30, 60',
      '   galaxy 90, 150 (60, 120 if bright and big)   cluster 20, 45   reflection 60, 120',
      '   own picks: M42 and M45 20, 45   M31 40, 90   M27 30, 60'
    ],
    where: 'Target cards, Build my night, the Sky tab frame box.', sure: 'Field of view matches the maker’s figure of ' + SC.maker + '. Minutes are estimates (6/10), tuned for the S30 Pro, and sky darkness changes them a lot.',
    src: [SEESTAR, ONGC] },

  { id: 'wx', title: 'GO, MAYBE or NO', sub: 'How the weather call is made',
    body: [
      'The app asks Open-Meteo for 7 days of hourly forecasts and the air quality model for haze. It keeps the answer for 30 minutes so it does not ask over and over.',
      'Clouds are combined layer by layer. High thin clouds only count half, since some starlight gets through them. Haze (transparency) comes from aerosol optical depth, how much dust and smoke is in the air. Seeing comes from the jet stream wind at 250 hPa, about 34,000 ft, since fast winds up there make stars shimmer.',
      'Each hour gets its own call. Then the night gets one call from its dark hours.'
    ],
    f: [
      'cloud = 1 − (1 − low) × (1 − mid) × (1 − 0.5 × high)',
      'haze 1 to 4 from aerosol < 0.08, < 0.15, < 0.25, else 4; at least 3 if high cloud > 40%, humidity ≥ 90% or visibility < 15 km',
      'seeing 1 to 4 from jet < 35, < 70, < 105 mph, else 4; one worse if gusts > 20 mph',
      'wind 1 to 4 from gusts < 10, < 16, < 22 mph, else 4     dew risk when air minus dew point < 8°F',
      'hour NO if rain chance ≥ 50%, cloud ≥ 65%, wind level 4 or visibility < 1 km',
      'hour GO if cloud < 20%, rain < 20%, wind level ≤ 2 and haze ≤ 2, otherwise MAYBE',
      'night GO if 2 or more GO hours in a row, or half the dark hours are GO',
      'night MAYBE if at least 2 dark hours are GO or MAYBE, otherwise NO',
      'dark hours = Sun below −18° (below −12° if no hour gets that dark)'
    ],
    where: 'The weather strip and the GO word on the Plan tab, the hour colors on the timeline.', sure: 'As good as the forecast, which is usually solid for tonight and loose past 3 days. The cut-off numbers are my judgment calls for a small scope (estimate).',
    src: [OM, OMAQ] },

  { id: 'grid', title: 'Grids and coordinates', sub: 'MGRS from MilGPS to latitude and longitude',
    body: [
      'An MGRS grid like 18T WL 8007 7606 is a UTM position written short. The zone and band say which slice of the world. The two letters say which 100 km square. The digits are easting then northing inside that square.',
      'The app turns the square letters back into full UTM meters, then converts UTM to latitude and longitude on the WGS84 Earth shape using the Krüger series, the same method GPS software uses.',
      'It puts the point in the middle of the square your digits describe. Ten digits is a 1 m square, eight is 10 m, six is 100 m.'
    ],
    f: [
      'WGS84: a = 6,378,137 m, f = 1 ÷ 298.257223563, scale k0 = 0.9996',
      'column letters repeat every 3 zones; row letters shift by 5 in even zones',
      'easting = (column + 1) × 100 km + digits + half a square',
      'latitude, longitude from Krüger series to 4th order (n, n², n³, n⁴)'
    ],
    where: 'Adding a spot, and the grid shown on each spot.', sure: 'The math itself is good to well under a millimeter. Your answer is only as fine as the digits you type.',
    src: [KARNEY] },

  { id: 'tz', title: 'Time zones', sub: 'Why times show in the spot’s own time',
    body: [
      'Times show in the time zone of the spot, so a dark site in another state reads right. The browser’s built-in time zone database handles daylight saving.',
      'For a new spot with no zone set, the app guesses. Inside the lower 48 it uses longitude bands. Otherwise it uses your device’s zone if it is close, or a plain whole-hour zone from the longitude. You can change it on the spot.'
    ],
    f: [
      'US guess: west of 114.5°W Pacific, 102°W Mountain, 87°W Central, else Eastern',
      'fallback = whole hours of longitude ÷ 15'
    ],
    where: 'Every time shown in the app.', sure: 'The longitude bands are rough near zone lines (Arizona, parts of Indiana and the Dakotas), so check the zone on a new spot there.',
    src: [IANA] }
];

/* ---------- small formatting ---------- */
function fx(n, d) { return (n < 0 ? '−' : '') + Math.abs(n).toFixed(d); }
function deg(n, d) { return fx(n, d == null ? 2 : d) + '°'; }
function w360(a) { return ((a % 360) + 360) % 360; }
function dirWord(az) { return ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'][Math.round(az / 45) % 8]; }
function hms(degs) { var hrs = w360(degs) / 15, hh = Math.floor(hrs), mm = Math.floor((hrs - hh) * 60), ss = Math.round(((hrs - hh) * 60 - mm) * 60); if (ss === 60) { ss = 0; mm++; } if (mm === 60) { mm = 0; hh = (hh + 1) % 24; } return hh + 'h ' + (mm < 10 ? '0' : '') + mm + 'm ' + (ss < 10 ? '0' : '') + ss + 's'; }

var X = null;
function init(ctx) { X = ctx; }

function srcBlock(list) {
  var h = X.h;
  return h('div', { class: 'src' }, [h('div', { class: 'lbl', text: 'Sources' })].concat(list.map(function (s) {
    return h('div', null, [s[1] ? h('a', { href: s[1], target: '_blank', rel: 'noopener', text: s[0] }) : h('span', { class: 'muted', text: s[0] })]);
  })));
}

function home(main) {
  var h = X.h;
  main.appendChild(h('section', { class: 'sect' }, [
    h('div', { class: 'lbl', text: 'Learn' }),
    h('h1', { text: 'How the math works' }),
    h('p', { class: 'muted', text: 'Where each number in Sky Planner comes from, the formula it runs, and how far to trust it. The live numbers below run the app’s own code at your spot, right now.' })
  ]));
  main.appendChild(live());
  main.appendChild(h('section', { class: 'sect' }, [
    h('h2', { text: 'Every piece, one at a time' }),
    h('div', { class: 'list', style: 'margin-top:10px' }, T.map(function (t) {
      return h('button', { type: 'button', class: 'row', onclick: function () { X.go('math', t.id); } }, [h('span', { class: 't' }, [t.title, h('small', { text: t.sub })]), h('span', { class: 'mk', text: 'OPEN' })]);
    }))
  ]));
  main.appendChild(h('section', { class: 'sect' }, [h('p', { class: 'fine', text: 'Source links need a signal. Everything else here works offline.' })]));
}

function topic(main, id) {
  var h = X.h, t = null; T.forEach(function (x) { if (x.id === id) t = x; });
  if (!t) { home(main); return; }
  var i = T.indexOf(t), nx = T[(i + 1) % T.length];
  main.appendChild(h('section', { class: 'sect' }, [h('span', { class: 'pill', text: 'How the math works' }), h('h1', { text: t.title, style: 'margin-top:8px' }), h('p', { class: 'muted', text: t.sub })]));
  var body = h('section', { class: 'sect' });
  t.body.forEach(function (p) { body.appendChild(h('p', { text: p })); });
  body.appendChild(h('div', { class: 'lbl', text: 'The formulas', style: 'margin-top:14px' }));
  body.appendChild(h('pre', { class: 'fm' }, [t.f.join('\n')]));
  body.appendChild(h('dl', { class: 'terms' }, [h('dt', { text: 'Where you see it' }), h('dd', { text: t.where }), h('dt', { text: 'How far to trust it' }), h('dd', { text: t.sure })]));
  body.appendChild(srcBlock(t.src));
  main.appendChild(body);
  main.appendChild(h('section', { class: 'sect' }, [h('div', { class: 'btns' }, [
    h('button', { type: 'button', text: 'All topics', onclick: function () { X.go('math'); } }),
    h('button', { type: 'button', class: 'pri', text: 'Next, ' + nx.title, onclick: function () { X.go('math', nx.id); } })
  ])]));
}

/* ---------- live check, using the app's own code ---------- */
function live() {
  var h = X.h, box = h('section', { class: 'sect' }, [h('div', { class: 'head' }, [h('h2', { text: 'Check it live' })])]);
  var C = window.Core;
  if (!C) { box.appendChild(h('p', { class: 'muted', text: 'The live numbers need the app’s math file, which hasn’t loaded. Open this once with a signal.' })); return box; }
  var sel = h('select', { class: 'mpick', 'aria-label': 'Target' }), out = h('div', { class: 'play' }), spot = null;
  var list = (X.cat() || []).slice().sort(function (a, b) { return String(a.id).localeCompare(String(b.id), undefined, { numeric: true }); });
  var first = (X.targets() || [])[0] || 'M42';
  list.forEach(function (t) { var o = h('option', { value: t.id, text: t.id + (t.name && t.name !== t.id ? ', ' + t.name : '') }); if (t.id === first) o.selected = true; sel.appendChild(o); });
  box.appendChild(h('label', { class: 'mlab' }, ['Target ', sel]));
  box.appendChild(out);
  function line(lbl, val, work) {
    return h('div', { class: 'mrow' }, [h('div', { class: 'ml' }, [h('span', { text: lbl }), h('b', { text: val })]), work ? h('code', { text: work }) : null]);
  }
  function draw() {
    out.textContent = '';
    if (!spot) { out.appendChild(h('p', { class: 'muted', text: 'Looking for your spot…' })); return; }
    var now = Date.now(), j = C.jd(now), D = j - 2451545, g = C.gmst(j), lst = w360(g + spot.lon);
    var tg = null; list.forEach(function (t) { if (t.id === sel.value) tg = t; });
    out.appendChild(h('p', { class: 'fine', text: (spot.fallback ? 'No saved spot on this device yet, so this uses ' : 'At ') + spot.name + ', ' + spot.lat.toFixed(4) + ', ' + spot.lon.toFixed(4) + ', ' + new Date(now).toLocaleString([], { hour: 'numeric', minute: '2-digit', month: 'short', day: 'numeric' }) + '. Tap Refresh to run it again.' }));
    out.appendChild(line('Julian date', j.toFixed(5), now + ' ms ÷ 86,400,000 + 2,440,587.5'));
    out.appendChild(line('Local sidereal time', hms(lst), 'GMST ' + deg(g, 3) + ' + longitude ' + deg(spot.lon, 3) + ' = ' + deg(lst, 3)));
    var se = C.sunEcl(j), sq = C.sunEq(j), sa = C.altAz(sq.ra, sq.dec, spot.lat, spot.lon, j);
    out.appendChild(line('Sun height', deg(sa.alt, 1), 'λ ' + deg(w360(se.lam), 3) + ', RA ' + deg(sq.ra, 3) + ', Dec ' + deg(sq.dec, 3) + ' → ' + (sa.alt <= -18 ? 'real dark' : sa.alt <= -6 ? 'twilight' : sa.alt <= -0.833 ? 'early twilight' : 'daytime')));
    var m = C.moonPos(j, spot.lat, spot.lon);
    out.appendChild(line('Moon', deg(m.alt, 1) + ' up, ' + Math.round(m.illum * 100) + '% lit', 'RA ' + deg(m.ra, 2) + ', Dec ' + deg(m.dec, 2) + ', ' + (m.waxing ? 'waxing' : 'waning') + ', parallax applied'));
    if (tg) {
      var yrs = (now - Date.UTC(2000, 0, 1, 12)) / 3.15576e10, pr = C.precess(tg.ra, tg.dec, yrs), a = C.altAz(pr[0], pr[1], spot.lat, spot.lon, j);
      var H = w360(lst - pr[0]); if (H > 180) H -= 360;
      out.appendChild(line(tg.id + ' position', 'RA ' + deg(pr[0], 3) + ', Dec ' + deg(pr[1], 3), 'J2000 ' + deg(tg.ra, 3) + ', ' + deg(tg.dec, 3) + ' moved ' + yrs.toFixed(2) + ' years'));
      out.appendChild(line(tg.id + ' in your sky', deg(a.alt, 1) + ' up, ' + deg(a.az, 1) + ' (' + dirWord(a.az) + ')', 'hour angle H = ' + deg(lst, 2) + ' − ' + deg(pr[0], 2) + ' = ' + deg(H, 2)));
      if (m.alt > 0) out.appendChild(line('Moon gap', deg(C.sepDeg(pr[0], pr[1], m.ra, m.dec), 1), 'great circle between the two'));
      var f = C.frameFit(tg.maj, tg.min), S = C.SEESTAR;
      out.appendChild(line('Seestar frame', deg(S.fovW, 2) + ' × ' + deg(S.fovH, 2), tg.maj == null ? 'size not listed' : tg.id + ' is ' + tg.maj + '′' + (tg.min ? ' × ' + tg.min + '′' : '') + ', about ' + f.px + ' px long, ' + ({ small: 'small in frame', fits: 'fits', tight: 'tight fit', long: 'fits only turned', big: 'mosaic of about ' + f.tiles })[f.tier]));
    }
    if (typeof WMM !== 'undefined' && WMM.valid()) {
      var dc = WMM.decl(spot.lat, spot.lon);
      out.appendChild(line('Compass correction', Math.abs(dc).toFixed(1) + '° ' + (dc < 0 ? 'west' : 'east'), 'true = magnetic ' + (dc < 0 ? '− ' : '+ ') + Math.abs(dc).toFixed(2) + '° (World Magnetic Model 2025)'));
    }
  }
  sel.addEventListener('change', draw);
  box.querySelector('.head').appendChild(h('button', { type: 'button', class: 'link', text: 'Refresh', onclick: draw }));
  X.spot().then(function (s) { spot = s || { name: 'Cherry Springs (example)', lat: 41.6628, lon: -77.8155, fallback: true }; draw(); });
  draw();

  /* grid converter */
  var gi = h('input', { type: 'search', placeholder: 'MGRS grid, like 18T WL 8007 7606', autocapitalize: 'characters', autocomplete: 'off', spellcheck: 'false', enterkeyhint: 'go' }), go = h('div', { class: 'readout' });
  function conv() {
    var v = gi.value.trim(); go.textContent = '';
    if (!v) return;
    var r = C.parsePlace(v);
    if (r.error) { go.textContent = r.error + '.'; return; }
    go.textContent = r.lat.toFixed(6) + ', ' + r.lon.toFixed(6) + (r.zone ? ', zone ' + r.zone + r.band + ', easting ' + Math.round(r.e) + ' m, northing ' + Math.round(r.n) + ' m, center of a ' + r.precision + ' m square' : '');
  }
  gi.addEventListener('input', conv);
  box.appendChild(h('div', { class: 'play' }, [h('div', { class: 'lbl', text: 'Try a grid' }), gi, go]));
  return box;
}

return { init: init, home: home, topic: topic, topics: T };
})();
