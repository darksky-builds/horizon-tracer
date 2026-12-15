/* Learn while I shoot. Lesson content.
   Every fact links to the page it came from. Plain words, one idea per lesson.
   Fields
   id, track (kind | gear | nav | spot), kind (catalog kind, for kind lessons), target (catalog id, for spotlights)
   title, big (the one idea), like (an analogy), points, terms [[word, meaning]], tryit, src [[name, url]]
   pre (guess first) {q, o: [choices], a: index of right one, why}
   qs [[question, answer]]  */
var LESSONS = [

/* ---------- What you're shooting ---------- */
{ id: "k-emission", track: "kind", kind: "emission", title: "Why emission nebulas glow red",
  big: "Hot young stars hit nearby hydrogen gas with ultraviolet light, and the gas lights up on its own.",
  like: "Think of a neon sign. Energy goes in, and the gas gives off its own colored glow.",
  points: [
    "Ultraviolet light from very hot stars knocks electrons off hydrogen atoms.",
    "When the electrons settle back, the gas gives off light in a few set colors.",
    "The strongest visible color from hydrogen is hydrogen alpha, a deep red at 656 nanometers. That's why these clouds photograph red.",
    "These clouds are usually places where new stars are being born."
  ],
  terms: [["Ionize", "knock electrons off an atom"], ["Hydrogen alpha (Ha)", "hydrogen's strong red glow at 656 nanometers"], ["Nanometer", "a billionth of a meter, used to name colors of light"]],
  tryit: "Leave the light pollution filter on for this one. Watch the red cloud get smoother as the frame count climbs.",
  src: [["NASA, Hubble's Nebulae", "https://science.nasa.gov/mission/hubble/science/universe-uncovered/hubble-nebulae"], ["Penn State ASTRO 801, the interstellar medium", "https://courses.ems.psu.edu/astro801/content/l5_p2.html"], ["ESA CESAR, The Interstellar Medium (PDF)", "https://cesar.esa.int/upload/201807/ism_booklet.pdf"]],
  pre: { q: "Where does an emission nebula's light come from?", o: ["Starlight bouncing off dust", "The gas glowing on its own"], a: 1, why: "The gas makes its own light after a hot star energizes it." },
  qs: [
    ["What makes an emission nebula glow?", "Ultraviolet light from hot stars energizes the hydrogen gas, and the gas gives off its own light."],
    ["Why do emission nebulas usually show up red?", "Hydrogen's strongest visible glow, hydrogen alpha at 656 nanometers, is red."],
    ["What's usually happening inside these clouds?", "New stars are forming."]
  ] },

{ id: "k-reflection", track: "kind", kind: "reflection", title: "Why reflection nebulas look blue",
  big: "A reflection nebula is dust lit up by a nearby star, like fog under a streetlight.",
  like: "NASA compares it to a flashlight beam shining on mist in the dark.",
  points: [
    "The star nearby isn't hot enough to make the gas glow on its own. The dust just scatters its light.",
    "Fine dust scatters blue light more than red, so these clouds look bluish.",
    "The haze around the Pleiades is this kind of nebula."
  ],
  terms: [["Scatter", "bounce light off in many directions"]],
  tryit: "The Seestar normally keeps the light pollution filter off for these. The blue is broad starlight, and the filter would cut most of it.",
  src: [["NASA, Hubble's Nebulae", "https://science.nasa.gov/mission/hubble/science/universe-uncovered/hubble-nebulae"], ["NASA, Decoding Nebulae", "https://science.nasa.gov/universe/decoding-nebulae"], ["Britannica, reflection nebula", "http://www.britannica.com/science/reflection-nebula"], ["ZWO, Seestar LP filter guide", "https://www.seestar.com/blogs/tutorial/seestar-light-pollution-filter-guide"]],
  pre: { q: "Should the light pollution filter be on for a reflection nebula?", o: ["On", "Off"], a: 1, why: "Off. ZWO's guide lists reflection nebulas as a filter off target." },
  qs: [
    ["What lights up a reflection nebula?", "Dust scattering the light of a nearby star."],
    ["Why are reflection nebulas usually blue?", "The fine dust scatters blue light more than red."],
    ["Filter on or off for a reflection nebula?", "Off."]
  ] },

{ id: "k-planetary", track: "kind", kind: "planetary", title: "Planetary nebulas have nothing to do with planets",
  big: "A planetary nebula is the shell of gas a dying sun-like star throws off near the end of its life.",
  like: "The name is a leftover mistake, like calling a whale a fish because it lives in water.",
  points: [
    "Early telescopes showed some of these as small round disks that looked like planets, and the name stuck.",
    "The star sheds its outer layers, and the hot leftover core makes that gas glow.",
    "They glow in emission colors like emission nebulas do, so the light pollution filter can help.",
    "Many are tiny next to the Seestar's 4.6 degree view, so expect a small ring or dot."
  ],
  terms: [["Sun-like star", "a star around the mass of our Sun"]],
  tryit: "Zoom into the stacked picture. Look for a ring or bubble shape and a faint star in the middle.",
  src: [["NASA, Hubble's Nebulae", "https://science.nasa.gov/mission/hubble/science/universe-uncovered/hubble-nebulae"], ["Britannica, nebula", "https://www.britannica.com/science/nebula"], ["Penn State ASTRO 801, the interstellar medium", "https://courses.ems.psu.edu/astro801/content/l5_p2.html"], ["ZWO, Seestar S30 Pro specs", "https://www.seestar.com/products/seestar-s30-pro"]],
  pre: { q: "Where did the name planetary nebula come from?", o: ["They form around planets", "They looked like planets in old telescopes"], a: 1, why: "It's only about looks. Early observers saw small round disks." },
  qs: [
    ["What is a planetary nebula?", "Gas thrown off by a dying sun-like star."],
    ["Why are they called planetary?", "In early telescopes they looked like small round planet disks."],
    ["Why can the light pollution filter help with them?", "They glow in emission colors, which the filter lets through."]
  ] },

{ id: "k-snr", track: "kind", kind: "snr", title: "Supernova remnants are leftovers of exploded stars",
  big: "A supernova remnant is the gas cloud still spreading out from a star that blew up.",
  like: "Like the smoke shell that hangs in the air after a big firework goes off.",
  points: [
    "The Crab Nebula (M1) comes from a supernova that Chinese astronomers saw in 1054. It was visible in daylight for nearly a month.",
    "At its center is a neutron star, the crushed core of the star. It spins and flashes about 30 times a second.",
    "Its glowing threads hold hydrogen and oxygen thrown out by the blast, so the light pollution filter helps."
  ],
  terms: [["Supernova", "the explosion of a massive star"], ["Neutron star", "the tiny, super dense core left after a supernova"], ["Pulsar", "a spinning neutron star that flashes like a lighthouse"]],
  tryit: "If the Veil Nebula is on tonight's list, it's another supernova remnant. Compare its thin threads with the Crab's blob shape.",
  src: [["NASA, Messier 1", "https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-1"], ["Britannica, nebula", "https://www.britannica.com/science/nebula"]],
  pre: { q: "When did people see the star that made the Crab Nebula explode?", o: ["1054", "1754", "1954"], a: 0, why: "Chinese astronomers recorded a guest star in 1054." },
  qs: [
    ["What is a supernova remnant?", "The spreading gas cloud left after a star exploded."],
    ["Who saw the Crab Nebula's supernova, and when?", "Chinese astronomers, in 1054."],
    ["What sits at the Crab Nebula's center?", "A spinning neutron star (a pulsar) that flashes about 30 times a second."]
  ] },

{ id: "k-cluster", track: "kind", kind: "cluster", title: "Open clusters are young star families",
  big: "An open cluster is a loose group of stars born together from the same cloud.",
  like: "Like siblings who grew up in one house and slowly move away over the years.",
  points: [
    "They hold from a few dozen to a few thousand stars.",
    "Their stars are usually young, and over time passing objects pull them apart.",
    "The Milky Way has more than a thousand of them. Our Sun may have formed in one."
  ],
  terms: [["Milky Way", "our home galaxy"]],
  tryit: "Keep the filter off for star clusters. Count the brightest stars in the stacked picture and look for color differences.",
  src: [["NASA, Hubble's Star Clusters", "https://science.nasa.gov/mission/hubble/science/universe-uncovered/hubble-star-clusters"], ["ZWO, Seestar LP filter guide", "https://www.seestar.com/blogs/tutorial/seestar-light-pollution-filter-guide"]],
  pre: { q: "Are open cluster stars usually young or old?", o: ["Young", "Old"], a: 0, why: "Young. They drift apart before they get very old." },
  qs: [
    ["What is an open cluster?", "A loose group of stars born together from the same cloud."],
    ["Are open cluster stars usually young or old?", "Young."],
    ["Filter on or off for star clusters?", "Off."]
  ] },

{ id: "k-globular", track: "kind", kind: "globular", title: "Globular clusters are ancient star cities",
  big: "A globular cluster is a tight ball of tens of thousands to millions of very old stars.",
  like: "If an open cluster is a small town, a globular cluster is a packed old city.",
  points: [
    "They hold some of the oldest known stars in a galaxy.",
    "They sit out in the edges of the galaxy, not in the spiral arms.",
    "The stars are packed so tight near the center that they're hard to tell apart, even in big telescopes."
  ],
  terms: [["Galaxy", "a huge system of stars, gas and dust"]],
  tryit: "Filter off. As the stack grows, see how far out from the bright core you can pick out single stars.",
  src: [["NASA, Hubble's Star Clusters", "https://science.nasa.gov/mission/hubble/science/universe-uncovered/hubble-star-clusters"], ["NASA, Star Clusters", "https://science.nasa.gov/universe/star-clusters-inside-the-universes-stellar-collections"]],
  pre: { q: "Which holds older stars?", o: ["Open cluster", "Globular cluster"], a: 1, why: "Globular clusters hold some of the oldest stars known." },
  qs: [
    ["How is a globular cluster different from an open cluster?", "It's much bigger and tighter, with older stars."],
    ["Where in a galaxy do globular clusters sit?", "Out in the edges (the halo), not in the spiral arms."]
  ] },

{ id: "k-galaxy", track: "kind", kind: "galaxy", title: "Galaxy light is old light",
  big: "When you shoot a galaxy, you catch light that left it millions of years ago.",
  like: "Like reading a letter that took millions of years to arrive. You see the sender as they were when they wrote it.",
  points: [
    "A light-year is the distance light travels in one year.",
    "The Andromeda Galaxy (M31) is about 2.5 million light-years away, so its light left about 2.5 million years ago.",
    "Andromeda is the nearest major galaxy to our Milky Way.",
    "Galaxies shine in broad starlight, so the filter normally stays off."
  ],
  terms: [["Light-year", "how far light goes in a year. It's a distance, not a time."]],
  tryit: "Check the distance of tonight's galaxy in Sky Planner. That number in light-years is also how many years ago its light left.",
  src: [["NASA, Messier 31", "https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-31"], ["ZWO, Seestar LP filter guide", "https://www.seestar.com/blogs/tutorial/seestar-light-pollution-filter-guide"]],
  pre: { q: "Is a light-year a time or a distance?", o: ["Time", "Distance"], a: 1, why: "Distance. It's how far light goes in a year." },
  qs: [
    ["Is a light-year a time or a distance?", "A distance, how far light travels in a year."],
    ["About how far is the Andromeda Galaxy?", "About 2.5 million light-years."],
    ["Filter on or off for galaxies, normally?", "Off."]
  ] },

/* ---------- Your Seestar ---------- */
{ id: "g-stack", track: "gear", title: "Why stacking cleans up the picture",
  big: "Each short frame is noisy, but the noise is random. Averaging many frames keeps the real signal and smooths the noise.",
  like: "Ask one person to guess a jar of beans and they're way off. Average 100 guesses and the random misses cancel out.",
  points: [
    "The Seestar takes short exposures, often about 10 seconds each, and stacks them live. It throws out bad frames on its own.",
    "The picture's cleanness (signal to noise) grows with the square root of the frames.",
    "So 4 times the frames gives about 2 times cleaner. 100 times the frames gives about 10 times cleaner.",
    "That's why the first few minutes improve fast and later gains come slower."
  ],
  terms: [["Sub or frame", "one single exposure"], ["Signal to noise ratio (SNR)", "how much real light there is compared to grain"]],
  tryit: "Note the frame count when the picture first looks decent. Check again at 4 times that count and compare.",
  src: [["Astropix, Signals and Noise", "https://www.astropix.com/html/theory/signal.html"], ["Sky and Telescope, stacking", "https://skyandtelescope.org/astronomy-resources/astrophotography-tips/astrophotography-stacking-signal"], ["Space.com, Seestar S30 Pro review", "https://www.space.com/stargazing/skywatching-kit/zwo-seestar-s30-pro-smart-telescope-review"]],
  pre: { q: "If you stack 4 times as many frames, about how much cleaner is the picture?", o: ["2 times", "4 times", "16 times"], a: 0, why: "2 times. Cleanness grows with the square root of the frames." },
  qs: [
    ["Why does stacking reduce noise?", "Noise is random from frame to frame, so averaging cancels it while the real signal stays."],
    ["How much cleaner is 4 times the frames?", "About 2 times, the square root of 4."],
    ["How much cleaner is 100 times the frames?", "About 10 times."]
  ] },

{ id: "g-filter", track: "gear", title: "When the light pollution filter helps",
  big: "The filter only lets through two narrow colors that glowing gas gives off, and blocks most city light.",
  like: "Like headphones that block the crowd but let two voices through. Great if those voices are what you came for.",
  points: [
    "It passes hydrogen alpha (around 656 nanometers, 20 nanometers wide) and oxygen III (around 500 nanometers, 30 nanometers wide).",
    "ZWO says use it for emission nebulas and very light polluted skies.",
    "ZWO says leave it off for galaxies, reflection nebulas and star clusters.",
    "The Seestar app usually picks the right setting for the target you choose."
  ],
  terms: [["Oxygen III (OIII)", "a blue green glow from oxygen in hot gas"], ["Dual band", "a filter that passes two narrow colors"]],
  tryit: "Check the filter icon in the Seestar app. Red means on, gray means off. See if it matches this lesson for tonight's target.",
  src: [["ZWO, Seestar LP filter guide", "https://www.seestar.com/blogs/tutorial/seestar-light-pollution-filter-guide"], ["ZWO, Seestar S30 Pro specs", "https://www.seestar.com/products/seestar-s30-pro"]],
  pre: { q: "Filter on or off for the Andromeda Galaxy?", o: ["On", "Off"], a: 1, why: "Off. Galaxies give off broad starlight that the filter would mostly block." },
  qs: [
    ["Which two colors does the light pollution filter pass?", "Hydrogen alpha (red) and oxygen III (blue green)."],
    ["Name a target type where the filter should be on.", "Emission nebulas."],
    ["Name three target types where it should be off.", "Galaxies, reflection nebulas and star clusters."]
  ] },

{ id: "g-rotation", track: "gear", title: "Why the Seestar shoots short exposures",
  big: "The Seestar's mount moves up, down, left and right, so over time the stars seem to turn in the frame. Short frames keep each one sharp.",
  like: "Like taking a panorama while slowly turning your phone. Short snaps stay sharp even though the whole scene rotates.",
  points: [
    "This kind of mount is called alt-az (altitude and azimuth). It doesn't tilt to match Earth's axis.",
    "Tracking that way makes the field slowly rotate, which smears long exposures.",
    "The Seestar keeps each frame short and turns each one to line up as it stacks.",
    "In equatorial (EQ) mode on a tilted mount, ZWO says exposures can go up to 60 seconds."
  ],
  terms: [["Field rotation", "the stars slowly turning in the frame"], ["Equatorial mount", "a mount tilted to line up with Earth's axis"]],
  tryit: "After a long session, look at the edges of the stacked picture. Uneven or cropped corners can come from frames being turned to line up.",
  src: [["ZWO, Seestar S30 Pro page and FAQ", "https://www.seestar.com/products/seestar-s30-pro"], ["ZWO, a veteran's review of the S30 Pro", "https://www.seestar.com/blogs/review/a-veteran-s-review-of-the-zwo-seestar-s30-pro-smart-telescope"]],
  pre: { q: "Why are the Seestar's frames short in its normal mode?", o: ["To save battery", "To keep stars sharp as the field rotates"], a: 1, why: "Field rotation smears long frames on an alt-az mount." },
  qs: [
    ["What is field rotation?", "The stars slowly turning in the frame when an alt-az mount tracks."],
    ["How does the Seestar deal with it in normal mode?", "Short frames, each turned to line up while stacking."]
  ] },

{ id: "g-platesolve", track: "gear", title: "How the Seestar knows where it's pointing",
  big: "It takes a picture of the stars and matches the pattern against a star map. That's called plate solving.",
  like: "Like knowing exactly which street you're on from one photo of the buildings around you.",
  points: [
    "Star patterns are unique, so a small patch of sky is enough to find the exact spot.",
    "Once it knows where it's pointing, it can slew to your target and keep it framed.",
    "The S30 Pro also has a wide camera (63 degree view) that helps it find its place in the sky."
  ],
  terms: [["Plate solving", "matching a star picture to a map to find the exact pointing"], ["Slew", "move the scope to a new spot"]],
  tryit: "Watch the app when you pick a target. Before it starts stacking, it plate solves to lock on.",
  src: [["Space.com, Seestar S30 Pro review", "https://www.space.com/stargazing/skywatching-kit/zwo-seestar-s30-pro-smart-telescope-review"], ["Live Science, Seestar S30 Pro review", "https://www.livescience.com/products/optics/zwo-seestar-s30-pro-smart-telescope-review"], ["ZWO, a veteran's review of the S30 Pro", "https://www.seestar.com/blogs/review/a-veteran-s-review-of-the-zwo-seestar-s30-pro-smart-telescope"]],
  pre: null,
  qs: [
    ["What is plate solving?", "Matching a picture of the stars against a star map to find exactly where the scope points."]
  ] },

/* ---------- Finding your way by the stars ---------- */
{ id: "n-polaris", track: "nav", title: "Find north with the Big Dipper", fig: "dipper",
  big: "The two stars at the end of the Big Dipper's cup point to Polaris, the North Star.",
  like: "The cup's edge is an arrow the sky draws for you.",
  points: [
    "Find the Big Dipper. Take the two stars at the end of the cup, Merak and Dubhe.",
    "Draw a line through them and go about five times that gap. The next fairly bright star is Polaris.",
    "Polaris is the end of the Little Dipper's handle.",
    "Facing Polaris means facing true north, not magnetic north."
  ],
  terms: [["Pointer stars", "Merak and Dubhe, the two stars on the cup's outer edge"], ["True north", "toward Earth's north pole, which a compass doesn't show exactly"]],
  tryit: "While the Seestar stacks, find Polaris this way. Then check it with your phone's compass set to true north.",
  src: [["NASA, What is the North Star", "https://science.nasa.gov/solar-system/what-is-the-north-star-and-how-do-you-find-it"], ["astroEDU (IAU), Navigating with the Kamal", "http://astroedu.iau.org/en/activities/navigating-with-the-kamal-northern-hemisphere"], ["British Astronomical Association, the Pole Star", "https://britastro.org/journal_contents_ite/absolute-beginners-no-13-the-pole-star"]],
  pre: { q: "Is Polaris the brightest star in the sky?", o: ["Yes", "No"], a: 1, why: "No. NASA notes it isn't the brightest, but it's easy to find." },
  qs: [
    ["Which stars point to Polaris?", "The two stars at the end of the Big Dipper's cup, Merak and Dubhe."],
    ["About how far along that line is Polaris?", "About five times the gap between the pointer stars."],
    ["Does Polaris show true north or magnetic north?", "True north."]
  ] },

{ id: "n-latitude", track: "nav", title: "Polaris tells you your latitude",
  big: "How high Polaris sits above the horizon, in degrees, equals your latitude.",
  like: "Walk north and Polaris climbs. Stand at the North Pole and it's straight overhead at 90 degrees.",
  points: [
    "At the equator Polaris sits on the horizon, 0 degrees. At the North Pole it's overhead, 90 degrees.",
    "A fist at arm's length covers about 10 degrees of sky.",
    "Stack fists from a flat horizon up to Polaris and you have a rough latitude."
  ],
  terms: [["Latitude", "how far north or south of the equator you are, in degrees"], ["Altitude", "angle above the horizon"]],
  tryit: "Count fists from the horizon up to Polaris. Compare your count times 10 with your latitude in your phone's compass app.",
  src: [["British Astronomical Association, the Pole Star", "https://britastro.org/journal_contents_ite/absolute-beginners-no-13-the-pole-star"], ["Highline College, Navigation notes", "https://people.highline.edu/iglozman/classes/astronotes/sky.htm"], ["Sky and Telescope, terms for beginners", "https://skyandtelescope.org/astronomy-resources/words-ya-gotta-know"]],
  pre: { q: "If Polaris is 41 degrees up, what's your latitude?", o: ["41 degrees north", "49 degrees north", "Can't tell"], a: 0, why: "Polaris's height equals your latitude." },
  qs: [
    ["How does Polaris tell you your latitude?", "Its height above the horizon in degrees equals your latitude."],
    ["About how many degrees does a fist at arm's length cover?", "About 10."],
    ["Where would Polaris be from the equator?", "On the horizon, 0 degrees."]
  ] },

{ id: "n-altaz", track: "nav", title: "Altitude and azimuth, the local sky grid",
  big: "Altitude is how high something is. Azimuth is which compass direction it's in.",
  like: "Like telling a friend where a plane is. Look northeast, about halfway up.",
  points: [
    "Altitude runs from 0 degrees at the horizon to 90 degrees straight overhead.",
    "Azimuth starts at north as 0 degrees and goes clockwise. East is 90, south is 180, west is 270.",
    "These numbers change with your spot and the time, because the sky turns.",
    "Sky Planner's Trace tab and horizon mask use this grid."
  ],
  terms: [["Zenith", "the point straight overhead, 90 degrees altitude"], ["Azimuth", "compass direction measured clockwise from north"]],
  tryit: "Read tonight's target's altitude in Sky Planner. Check it with fists from the horizon.",
  src: [["timeanddate, the horizontal coordinate system", "https://www.timeanddate.com/astronomy/horizontal-coordinate-system.html"], ["University of Nebraska NAAP, the observer", "https://astro.unl.edu/naap/motion2/observer.html"]],
  pre: { q: "What azimuth is due south?", o: ["90", "180", "270"], a: 1, why: "180. Count clockwise from north at 0." },
  qs: [
    ["What does altitude measure?", "Angle above the horizon, 0 at the horizon to 90 overhead."],
    ["What azimuth is east? South? West?", "90, 180 and 270."],
    ["Why do a target's altitude and azimuth keep changing?", "The sky turns as Earth rotates."]
  ] },

{ id: "n-radec", track: "nav", title: "Right ascension and declination, the sky's map grid",
  big: "Declination and right ascension are the sky's latitude and longitude. They stay fixed to the stars.",
  like: "Altitude and azimuth are like saying the store is to your left. RA and Dec are its street address.",
  points: [
    "Declination is like latitude. 0 degrees is the celestial equator and the poles are plus or minus 90. Polaris is close to plus 90.",
    "Right ascension is like longitude, but counted in hours from 0 to 24.",
    "One hour of right ascension equals 15 degrees of sky.",
    "Unlike altitude and azimuth, RA and Dec don't change with your spot or the time."
  ],
  terms: [["Celestial equator", "Earth's equator projected onto the sky"], ["Dec", "declination"], ["RA", "right ascension"]],
  tryit: "Note a target's altitude and azimuth in Sky Planner now and again in an hour. They change, but its RA and Dec stay the same.",
  src: [["NASA, Basics of Space Flight, reference systems", "https://science.nasa.gov/learn/basics-of-space-flight/chapter2-2"], ["OpenStax Astronomy 4.1, Earth and Sky", "http://openstax.org/books/astronomy/pages/4-1-earth-and-sky"]],
  pre: { q: "Which is the sky's version of latitude?", o: ["Right ascension", "Declination"], a: 1, why: "Declination. Right ascension is the sky's longitude." },
  qs: [
    ["Which is the sky's latitude, and which is its longitude?", "Declination is latitude. Right ascension is longitude."],
    ["How many degrees is one hour of right ascension?", "15 degrees."],
    ["Which grid stays fixed to the stars, RA and Dec or altitude and azimuth?", "RA and Dec."]
  ] },

{ id: "n-sidereal", track: "nav", title: "Why stars rise 4 minutes earlier each night",
  big: "Earth turns once against the stars every 23 hours 56 minutes, so each star rises about 4 minutes earlier each night.",
  like: "Like a clock that runs 4 minutes fast every day. By a month it's about 2 hours ahead.",
  points: [
    "A day by the Sun is 24 hours. A day by the stars, the sidereal day, is about 23 hours 56 minutes.",
    "The difference comes from Earth moving along its orbit while it spins.",
    "So a star rises, peaks and sets about 4 minutes earlier each night. That adds up to about 2 hours a month.",
    "That's why winter targets move into evening hours as the season goes on."
  ],
  terms: [["Sidereal", "measured against the stars"]],
  tryit: "Note when tonight's target crosses its highest point. About a month from now, it'll be there roughly 2 hours earlier.",
  src: [["British Astronomical Association, the turning sky", "https://britastro.org/2017/the-turning-sky"], ["OpenStax Astronomy 4.3, Keeping Time", "http://openstax.org/books/astronomy/pages/4-3-keeping-time"], ["US Naval Observatory, Sidereal Time", "https://aa.usno.navy.mil/data/siderealtime"]],
  pre: { q: "A month from now, will tonight's target be in the same spot earlier or later in the evening?", o: ["Earlier", "Later"], a: 0, why: "Earlier, by about 2 hours." },
  qs: [
    ["How long is a sidereal day?", "About 23 hours 56 minutes."],
    ["How much earlier does a star rise each night?", "About 4 minutes."],
    ["About how much earlier is that after a month?", "About 2 hours."]
  ] },

{ id: "n-messier", track: "nav", title: "Why Messier made his list",
  big: "Charles Messier hunted comets, and he listed fuzzy things that could be mistaken for comets.",
  like: "A list of decoys, written so he wouldn't fall for them twice. It became a favorite list of things to look at.",
  points: [
    "Messier was an astronomer in the 1700s.",
    "He mistook the Crab Nebula (M1) for Halley's Comet. NASA says that inspired his catalog.",
    "Many targets in Sky Planner have an M number from his list, which runs up to M110."
  ],
  terms: [["Catalog", "a numbered list of sky objects"], ["M number", "an object's number in Messier's list"]],
  tryit: "Count how many of tonight's targets have M numbers.",
  src: [["NASA, Messier 1", "https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-1"], ["NASA, Hubble's Messier Catalog", "https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/"]],
  pre: { q: "What was Charles Messier mainly hunting for?", o: ["Galaxies", "Comets", "Planets"], a: 1, why: "Comets. His list was of things that weren't comets." },
  qs: [
    ["Why did Messier make his list?", "To keep track of fuzzy objects that could be mistaken for comets."],
    ["Which object did he mistake for Halley's Comet?", "The Crab Nebula, M1."]
  ] },

/* ---------- Spotlights on famous targets ---------- */
{ id: "t-M42", track: "spot", target: "M42", title: "Orion Nebula (M42)",
  big: "The Orion Nebula is the closest large star-forming region to Earth, about 1,500 light-years away.",
  like: "A star nursery close enough to see without a telescope from a dark site.",
  points: [
    "It sits just below Orion's belt.",
    "At its heart is the Trapezium, a group of bright young stars named for their shape.",
    "The Maya of Mesoamerica saw it as the cosmic fire of creation, NASA notes."
  ],
  terms: [["Trapezium", "the bright young stars at the core, named for their trapezoid shape"]],
  tryit: "The bright core burns out fast in a long stack. Compare the core early in the stack with later.",
  src: [["NASA, Messier 42", "https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-42"]],
  pre: null,
  qs: [
    ["About how far is the Orion Nebula?", "About 1,500 light-years."],
    ["What's the star group at its heart called?", "The Trapezium."]
  ] },

{ id: "t-M45", track: "spot", target: "M45", title: "Pleiades (M45)",
  big: "The Pleiades, or Seven Sisters, is an open cluster of over a thousand stars about 445 light-years away.",
  like: "A family photo where only a few siblings are standing in the light.",
  points: [
    "A handful of bright stars stand out, but the cluster has over a thousand.",
    "Nobody knows who first noticed it. Galileo was the first to look at it through a telescope.",
    "The blue haze around it is a reflection nebula, dust lit by the stars.",
    "NASA notes the distance isn't fully agreed on."
  ],
  terms: [],
  tryit: "Filter off. Watch the blue haze get stronger as the stack builds.",
  src: [["NASA, Messier 45", "https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-45"], ["Britannica, reflection nebula", "http://www.britannica.com/science/reflection-nebula"]],
  pre: null,
  qs: [
    ["Who first looked at the Pleiades through a telescope?", "Galileo."],
    ["What is the blue haze around the Pleiades?", "A reflection nebula, dust lit by the stars."]
  ] },

{ id: "t-M1", track: "spot", target: "M1", title: "Crab Nebula (M1)",
  big: "The Crab Nebula is what's left of a supernova seen from Earth in 1054. It's about 6,500 light-years away.",
  like: "Smoke still spreading from a blast nearly a thousand years old.",
  points: [
    "English astronomer John Bevis found it in 1731.",
    "Messier later mistook it for Halley's Comet, which led to his catalog.",
    "It's about six light-years across."
  ],
  terms: [],
  tryit: "It's small in the Seestar's view. Zoom in on the stack to see its shape.",
  src: [["NASA, Messier 1", "https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-1"]],
  pre: null,
  qs: [
    ["Who discovered the Crab Nebula, and when?", "John Bevis, in 1731."],
    ["About how far is the Crab Nebula?", "About 6,500 light-years."]
  ] },

{ id: "t-M57", track: "spot", target: "M57", title: "Ring Nebula (M57)",
  big: "The Ring Nebula is the glowing leftover of a sun-like star, about 2,000 light-years away in Lyra.",
  like: "A smoke ring seen from straight on. It's really a more complex shape seen end on.",
  points: [
    "Antoine Darquier de Pellepoix discovered it in 1779.",
    "It sits about halfway between Sheliak and Sulafat, the two stars at the bottom of Lyra.",
    "Hubble showed a football shaped core of gas poking through a red ring."
  ],
  terms: [["Lyra", "a small constellation, the lyre"]],
  tryit: "It's tiny in a 4.6 degree view. Zoom in on the stack and look for the ring.",
  src: [["NASA, Messier 57", "https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-57"]],
  pre: null,
  qs: [
    ["What kind of object is the Ring Nebula?", "A planetary nebula, gas from a dying sun-like star."],
    ["Which two stars is it between?", "Sheliak and Sulafat, at the bottom of Lyra."]
  ] },

{ id: "t-M13", track: "spot", target: "M13", title: "Hercules Cluster (M13)",
  big: "M13 is a globular cluster of over 100,000 stars about 25,000 light-years away.",
  like: "A snow globe of stars, in NASA's words.",
  points: [
    "Edmond Halley, of Halley's Comet, discovered it in 1714.",
    "Messier thought it had no stars. Its stars weren't seen one by one until 1779.",
    "Near its core, stars are crowded about a hundred times tighter than around our Sun."
  ],
  terms: [],
  tryit: "Filter off. See how far into the core you can pick out single stars.",
  src: [["NASA, Messier 13", "https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-13"]],
  pre: null,
  qs: [
    ["Who discovered M13?", "Edmond Halley, in 1714."],
    ["About how many stars are in M13?", "Over 100,000."]
  ] },

{ id: "t-M31", track: "spot", target: "M31", title: "Andromeda Galaxy (M31)",
  big: "Andromeda is the nearest major galaxy to ours, about 2.5 million light-years away.",
  like: "Our next door neighbor, if the street were 2.5 million light-years long.",
  points: [
    "Its brightness is magnitude 3.1.",
    "It's tilted nearly edge on to us, so it looks like a long oval.",
    "Hubble's biggest mosaic of it shows over 100 million stars in just part of its disk."
  ],
  terms: [["Magnitude", "a brightness scale where smaller numbers are brighter"]],
  tryit: "Andromeda is wider than many targets. Check how much of it fits in the 4.6 degree view.",
  src: [["NASA, Messier 31", "https://science.nasa.gov/mission/hubble/science/explore-the-night-sky/hubble-messier-catalog/messier-31"]],
  pre: null,
  qs: [
    ["About how far is Andromeda?", "About 2.5 million light-years."],
    ["Why does Andromeda look like a long oval?", "It's tilted nearly edge on to us."]
  ] }
];

var TRACKS = [
  ["spot", "Tonight's targets"],
  ["kind", "What you're shooting"],
  ["gear", "Your Seestar"],
  ["nav", "Finding your way by the stars"]
];
