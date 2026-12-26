// Each row links a catalog record to its renderer and its home in the atlas.
// The scales are display radii in scene units, not physical distance ratios.
export const scales = [
  {
    id: "system",
    radius: 1,
    x: 0,
    caption: "Eight planets orbit the Sun inside the Orion Spur.",
  },
  {
    id: "spur",
    radius: 10,
    x: 0,
    caption: "A short branch between the Sagittarius and Perseus arms.",
  },
  {
    id: "milky",
    radius: 76,
    x: -39.52,
    caption: "The Sun lies about 26,000 light-years from the galactic center.",
  },
  {
    id: "local",
    radius: 470,
    x: -185,
    caption: "The Milky Way and Andromeda dominate our group of galaxies.",
  },
  {
    id: "virgo",
    radius: 2400,
    x: 525,
    caption: "The Local Group lies on the outskirts of the Virgo Supercluster.",
  },
  {
    id: "laniakea",
    radius: 9600,
    x: 2100,
    caption: "Galaxy motions trace a vast region of shared gravitational flow.",
  },
  {
    id: "web",
    radius: 48000,
    x: 0,
    caption:
      "Gravity gathers galaxies along filaments and walls around immense voids.",
  },
  {
    id: "universe",
    radius: 200000,
    x: 0,
    caption:
      "The region from which light has had time to reach us. The sphere marks our observational horizon.",
  },
];
export const scaleFor = (id) => scales.find((s) => s.id === id);
// Switch views at the midpoint in logarithmic zoom space.
export function scaleAt(radius) {
  return scales.findLast(
    (s, i) => !i || radius >= Math.sqrt(s.radius * scales[i - 1].radius),
  );
}
export const categories = [
  "Planets & Moons",
  "Stars",
  "Asteroids & Comets",
  "Planetary Systems",
  "Nebulae",
  "Star Clusters",
  "Black Holes",
  "Galaxies",
  "Deep Space Objects",
  "Cosmic Structures",
  "Cosmic Events",
  "Exotic Objects",
  "Space Missions",
  "Artificial Satellites",
  "Cosmology & the Universe",
];

export function categoryOf(item) {
  if (item.category) return item.category;
  if (item.id === "system") return categories[3];
  if (item.blackHole) return categories[6];
  if (item.id === "milky" || item.id === "andromeda") return categories[7];
  if (item.color || item.id === "sun" || item.id === "pulsar")
    return categories[1];
  return categories[0];
}

const records = [];
function add(category, region, rows) {
  for (const [
    id,
    name,
    type,
    model,
    description,
    aliases = "",
    host = "",
    color,
  ] of rows) {
    const hypothetical = category === 11 || id === "oort";
    const kind = hypothetical
      ? "Hypothetical"
      : category === 10
        ? "Simulated event"
        : category === 14
          ? "Conceptual model"
          : "Illustration";
    records.push({
      id,
      name,
      type,
      model,
      description,
      aliases,
      region,
      host,
      color,
      kind,
      category: categories[category],
    });
  }
}
add(0, "system", [
  [
    "pluto",
    "Pluto",
    "Dwarf planet",
    "pluto",
    "A heart-shaped plain of nitrogen ice spans Pluto’s encounter hemisphere. Its largest moon is Charon.",
    "kuiper belt",
  ],
  [
    "ceres",
    "Ceres",
    "Dwarf planet",
    "ceres",
    "The largest body in the main asteroid belt has bright salt deposits inside Occator crater.",
    "asteroid belt",
  ],
  [
    "europa",
    "Europa",
    "Icy moon",
    "europa",
    "Reddish cracks cross Europa’s icy crust. A saltwater ocean likely lies beneath it.",
    "jovian moon",
    "jupiter",
  ],
  [
    "titan",
    "Titan",
    "Hazy moon",
    "titan",
    "Saturn’s largest moon has a thick nitrogen atmosphere and lakes of liquid methane and ethane.",
    "",
    "saturn",
  ],
  [
    "rings",
    "Saturn’s Rings",
    "Planetary rings",
    "rings",
    "Ice particles circle Saturn in thousands of bands. The Cassini Division separates the broad A and B rings.",
    "saturn rings ring system",
    "saturn",
  ],
]);
add(0, "spur", [
  [
    "proximab",
    "Proxima Centauri b",
    "Exoplanet",
    "exo",
    "This planet orbits a red dwarf in about eleven days. Its surface and atmosphere remain unknown.",
    "proxima b",
    "proxima",
  ],
  [
    "rogue",
    "Rogue Planet",
    "Free-floating planet",
    "rogue",
    "A world traveling without a host star may have formed alone or been ejected from a planetary system.",
    "orphan planet",
  ],
]);
add(1, "spur", [
  [
    "proxima",
    "Proxima Centauri",
    "Red dwarf",
    "star",
    "The nearest star beyond the Sun is a faint, flaring member of the Alpha Centauri system.",
    "alpha centauri c",
    "alpha",
    "#ff633c",
  ],
  [
    "siriusb",
    "Sirius B",
    "White dwarf",
    "star",
    "The dense, Earth-sized remnant of a star orbits the much brighter Sirius A.",
    "dog star",
    "binary",
    "#dbefff",
  ],
  [
    "luhman",
    "Luhman 16A",
    "Brown dwarf",
    "brown",
    "This nearby brown dwarf is part of a binary pair. Its mass is too low for sustained hydrogen fusion.",
    "luhman 16 a",
  ],
]);
add(1, "milky", [
  [
    "vela",
    "Vela Pulsar",
    "Pulsar",
    "vela",
    "A spinning neutron star sends regular pulses toward Earth from the Vela supernova remnant.",
    "psr b0833-45",
  ],
  [
    "magnetar",
    "SGR 1806−20",
    "Magnetar",
    "magnetar",
    "This intensely magnetized neutron star produced a giant flare detected across the Solar System in 2004.",
    "sgr 1806-20 neutron star",
  ],
]);
add(2, "system", [
  [
    "vesta",
    "Vesta",
    "Asteroid",
    "vesta",
    "An enormous impact basin at Vesta’s south pole records a collision that scattered rocky fragments.",
    "4 vesta",
  ],
  [
    "halley",
    "Halley’s Comet",
    "Periodic comet",
    "comet",
    "Sunlight and the solar wind draw two tails from this icy visitor. Its orbit brings it back roughly every 76 years.",
    "1p halley halleys comet",
  ],
  [
    "meteoroid",
    "Meteoroid",
    "Rocky fragment",
    "rock",
    "A small piece of asteroid or comet material becomes a meteor when it lights up in an atmosphere.",
    "small rocky fragments",
  ],
  [
    "belt",
    "Asteroid Belt",
    "Main belt",
    "belt",
    "Between Mars and Jupiter, most main-belt asteroids follow separate paths through largely empty space.",
  ],
  [
    "kuiper",
    "Kuiper Belt",
    "Trans-Neptunian belt",
    "kuiper",
    "Beyond Neptune, a broad population of icy bodies includes Pluto and many other small worlds.",
  ],
  [
    "oort",
    "Oort Cloud",
    "Proposed comet reservoir",
    "oort",
    "Long-period comet orbits suggest a distant, nearly spherical reservoir of icy bodies around the Sun.",
    "hypothesized",
  ],
]);
add(3, "spur", [
  [
    "trappist",
    "TRAPPIST-1",
    "Planetary system",
    "system",
    "Seven known Earth-sized planets orbit this cool red dwarf in a compact chain.",
    "trappist 1 exoplanets",
  ],
  [
    "binary",
    "Sirius A and B",
    "Binary star system",
    "binary",
    "A bright main sequence star and a white dwarf orbit their common center of mass.",
    "sirius binary star",
  ],
  [
    "alpha",
    "Alpha Centauri",
    "Multiple star system",
    "triple",
    "Alpha Centauri A and B form a close pair. Proxima Centauri is a much more distant third member.",
    "triple star",
  ],
]);
add(4, "milky", [
  [
    "orion",
    "Orion Nebula",
    "Emission nebula",
    "emission",
    "Ultraviolet light from young stars in the Trapezium makes surrounding hydrogen glow.",
    "m42 messier 42",
  ],
  [
    "witch",
    "Witch Head Nebula",
    "Reflection nebula",
    "reflection",
    "Dust scatters blue light from the supergiant Rigel, illuminating a faint cloud in Eridanus.",
    "ic 2118",
  ],
  [
    "horsehead",
    "Horsehead Nebula",
    "Dark nebula",
    "dark",
    "A column of cold dust silhouettes itself against a bright curtain of hydrogen in Orion.",
    "barnard 33",
  ],
  [
    "ring",
    "Ring Nebula",
    "Planetary nebula",
    "ring",
    "A dying star cast off its outer layers. Looking down the hollow gas shell produces a bright ring.",
    "m57 messier 57",
  ],
  [
    "crab",
    "Crab Nebula",
    "Supernova remnant",
    "remnant",
    "Expanding filaments surround a pulsar in the debris of a stellar explosion recorded in 1054.",
    "m1 messier 1",
  ],
  [
    "taurus",
    "Taurus Molecular Cloud",
    "Molecular cloud",
    "cloud",
    "Cold lanes of gas and dust in Taurus break into dense cores where new stars form.",
    "interstellar cloud",
  ],
  [
    "eagle",
    "Eagle Nebula",
    "Stellar nursery",
    "pillars",
    "Radiation from young stars sculpts dense columns of gas and dust called the Pillars of Creation.",
    "pillars of creation m16",
  ],
  [
    "barnard",
    "Barnard 68",
    "Bok globule",
    "globule",
    "This compact cold cloud blocks visible light from background stars. Infrared observations reveal its interior.",
    "b68",
  ],
  [
    "hltau",
    "HL Tauri Disk",
    "Protoplanetary disk",
    "disk",
    "Gaps and rings in a young star’s dusty disk reveal fine structure where planets may be forming.",
    "hl tau disk",
  ],
]);
add(5, "milky", [
  [
    "pleiades",
    "Pleiades",
    "Open star cluster",
    "open",
    "Hot blue stars illuminate passing dust in this young cluster in Taurus.",
    "seven sisters m45",
  ],
  [
    "omega",
    "Omega Centauri",
    "Globular cluster",
    "globular",
    "Millions of stars crowd together in a nearly spherical cluster in the Milky Way’s halo.",
    "ngc 5139",
  ],
  [
    "ob1",
    "Orion OB1",
    "Stellar association",
    "association",
    "Several loose groups of young, massive stars trace successive episodes of star formation in Orion.",
    "orion association",
  ],
]);
add(7, "local", [
  [
    "lmc",
    "Large Magellanic Cloud",
    "Irregular galaxy",
    "irregular",
    "A prominent bar and scattered star-forming regions shape this satellite of the Milky Way.",
    "lmc",
  ],
  [
    "draco",
    "Draco Dwarf",
    "Dwarf galaxy",
    "dwarf",
    "This faint satellite of the Milky Way contains mostly old stars and very little gas.",
    "dwarf spheroidal",
  ],
]);
add(7, "virgo", [
  [
    "whirlpool",
    "Whirlpool Galaxy",
    "Spiral galaxy",
    "spiral",
    "A smaller companion tugs on this face-on galaxy, helping to shape its prominent spiral arms.",
    "m51 messier 51",
  ],
  [
    "m87",
    "Messier 87",
    "Elliptical galaxy",
    "elliptical",
    "This giant elliptical galaxy in the Virgo Cluster hosts the supermassive black hole M87* and a powerful jet.",
    "m87 virgo a",
    "cluster",
  ],
  [
    "ngc5866",
    "NGC 5866",
    "Lenticular galaxy",
    "lenticular",
    "An edge-on disk and a narrow lane of dust cut across this galaxy’s luminous central bulge.",
    "spindle galaxy",
  ],
  [
    "antennae",
    "Antennae Galaxies",
    "Interacting galaxies",
    "interacting",
    "Two colliding galaxies have pulled out long tidal tails and compressed gas into brilliant star-forming regions.",
    "ngc 4038 4039",
  ],
  [
    "centaurus",
    "Centaurus A",
    "Active galactic nucleus",
    "active",
    "A broad dust lane crosses this galaxy. Jets emerge from the region around its central black hole.",
    "agn ngc 5128",
  ],
]);
add(7, "web", [
  [
    "cartwheel",
    "Cartwheel Galaxy",
    "Ring galaxy",
    "cartwheel",
    "A collision drove a wave of star formation outward through the disk, leaving a bright outer ring.",
  ],
]);
add(8, "web", [
  [
    "quasar",
    "3C 273",
    "Quasar",
    "quasar",
    "Hot gas falling toward a supermassive black hole powers this bright galactic nucleus in Virgo.",
    "3c273",
  ],
  [
    "blazar",
    "BL Lacertae",
    "Blazar",
    "blazar",
    "One jet from this active galactic nucleus points nearly toward us, making its light appear exceptionally bright.",
    "bl lac",
  ],
]);
add(9, "spur", [
  [
    "spur",
    "Orion Spur",
    "Local spiral arm",
    "spur",
    "Our Sun occupies a short branch of the Milky Way between its Sagittarius and Perseus arms.",
    "orion arm local arm",
  ],
]);
add(9, "local", [
  [
    "local",
    "Local Group",
    "Galaxy group",
    "group",
    "The Milky Way, Andromeda and their smaller neighbors form our gravitationally bound group of galaxies.",
    "galaxy groups",
  ],
]);
add(9, "virgo", [
  [
    "cluster",
    "Virgo Cluster",
    "Galaxy cluster",
    "cluster",
    "A rich collection of galaxies near the heart of the Virgo Supercluster includes Messier 87.",
    "galaxy clusters",
  ],
  [
    "virgo",
    "Virgo Supercluster",
    "Galaxy supercluster",
    "supercluster",
    "The Local Group lies toward the edge of this larger concentration of galaxies.",
    "local supercluster galaxy superclusters",
  ],
]);
add(9, "laniakea", [
  [
    "laniakea",
    "Laniakea Supercluster",
    "Basin of attraction",
    "flow",
    "The motions of nearby galaxies trace a vast region of shared gravitational flow that includes the Virgo Supercluster.",
    "galaxy supercluster",
  ],
]);
add(9, "web", [
  [
    "filament",
    "Cosmic Filament",
    "Galaxy filament",
    "filament",
    "Long strands of matter link massive clusters across intergalactic space.",
    "cosmic filaments",
  ],
  [
    "wall",
    "Cosmic Wall",
    "Sheet of galaxies",
    "wall",
    "Vast sheets of galaxies form boundaries between less populated regions.",
    "cosmic walls",
  ],
  [
    "void",
    "Cosmic Void",
    "Underdense region",
    "void",
    "Voids contain fewer galaxies than average. Matter collects more densely along their edges.",
    "cosmic voids",
  ],
  [
    "web",
    "Cosmic Web",
    "Large-scale structure",
    "web",
    "Galaxies trace a network of filaments and walls surrounding enormous voids.",
    "universe structure",
  ],
]);
add(11, null, [
  [
    "wormhole",
    "Wormhole",
    "Spacetime tunnel",
    "tunnel",
    "A mathematical connection between distant regions of spacetime. Traversable examples have never been observed.",
    "wormholes",
  ],
  [
    "whitehole",
    "White Hole",
    "Time-reversed black hole",
    "whitehole",
    "A theoretical region from which matter could emerge but nothing could enter.",
    "white holes",
  ],
  [
    "primordial",
    "Primordial Black Hole",
    "Early universe candidate",
    "primordial",
    "Dense fluctuations in the early universe might have collapsed into black holes before stars formed.",
    "primordial black holes",
  ],
  [
    "quark",
    "Quark Star",
    "Compact star candidate",
    "quark",
    "Extreme pressure might free quarks from individual protons and neutrons inside a compact star.",
    "quark stars",
  ],
  [
    "strange",
    "Strange Star",
    "Strange matter candidate",
    "strange",
    "One proposal suggests that up, down and strange quarks could form stable bulk matter.",
    "strange stars",
  ],
  [
    "darkstar",
    "Dark Star",
    "Theoretical early star",
    "darkstar",
    "Some models propose early stars powered by energy from annihilating dark matter.",
    "dark stars",
  ],
  [
    "boson",
    "Boson Star",
    "Quantum object",
    "boson",
    "A self-gravitating collection of bosons could resemble a compact star without a solid surface.",
    "boson stars",
  ],
  [
    "string",
    "Cosmic String",
    "Topological defect",
    "string",
    "Some early-universe theories predict thin, extraordinarily dense defects stretched across space.",
    "cosmic strings",
  ],
  [
    "dyson",
    "Dyson Sphere",
    "Artificial structure",
    "dyson",
    "An imagined swarm of orbiting collectors could intercept a large fraction of a star’s light.",
    "dyson spheres megastructure",
  ],
  [
    "parallel",
    "Parallel Universes",
    "Multiverse proposal",
    "parallel",
    "Several speculative models allow other universes. The bubbles shown here are a visual analogy.",
    "multiverse",
  ],
]);
add(10, null, [
  [
    "supernova",
    "Supernova",
    "Stellar explosion",
    "supernova",
    "A star’s violent explosion launches an expanding shock and scatters elements into space.",
  ],
  [
    "hypernova",
    "Hypernova",
    "High-energy supernova",
    "hypernova",
    "An unusually energetic stellar explosion can drive jets along the rotation axis.",
  ],
  [
    "kilonova",
    "Kilonova",
    "Compact object collision",
    "kilonova",
    "Neutron-rich matter ejected in a merger glows as newly formed heavy elements decay.",
  ],
  [
    "nova",
    "Nova",
    "Thermonuclear outburst",
    "nova",
    "Hydrogen accumulating on a white dwarf can ignite in a runaway burst while the star survives.",
  ],
  [
    "grb",
    "Gamma-Ray Burst",
    "Relativistic jets",
    "grb",
    "A brief, intense flash of gamma rays can come from a collapsing massive star or a compact-object merger.",
    "gamma ray burst",
  ],
  [
    "waves",
    "Gravitational Waves",
    "Spacetime ripples",
    "waves",
    "Orbiting compact objects produce distortions that travel outward at the speed of light.",
    "gravitational wave",
  ],
  [
    "flare",
    "Solar Flare",
    "Magnetic energy release",
    "flare",
    "A rapid rearrangement of magnetic fields above the Sun releases a burst of radiation.",
    "",
    "sun",
  ],
  [
    "cme",
    "Coronal Mass Ejection",
    "Solar eruption",
    "cme",
    "A great cloud of magnetized plasma erupts from the Sun’s outer atmosphere.",
    "cme",
    "sun",
  ],
  [
    "aurora",
    "Aurora",
    "Atmospheric light",
    "aurora",
    "Charged particles excite atoms high in Earth’s atmosphere, producing luminous curtains near the poles.",
    "northern lights",
    "earth",
  ],
  [
    "shower",
    "Meteor Shower",
    "Atmospheric streaks",
    "shower",
    "Many fragments entering Earth’s atmosphere along parallel paths appear to radiate from one point.",
    "shooting stars",
    "earth",
  ],
  [
    "solar-eclipse",
    "Solar Eclipse",
    "Lunar occultation",
    "solar-eclipse",
    "The Moon passes between Earth and the Sun. At totality the solar corona becomes visible.",
    "",
    "earth",
  ],
  [
    "lunar-eclipse",
    "Lunar Eclipse",
    "Earth’s shadow",
    "lunar-eclipse",
    "The Moon passes through Earth’s shadow. Sunlight filtered through our atmosphere gives it a copper tint.",
    "",
    "moon",
  ],
  [
    "lens",
    "Gravitational Lensing",
    "Bent light",
    "lens",
    "A foreground mass curves light from a distant source into magnified arcs and sometimes an Einstein ring.",
    "einstein ring",
  ],
  [
    "frb",
    "Fast Radio Burst",
    "Radio transient",
    "frb",
    "An intense pulse of radio waves lasts only milliseconds. Some bursts originate from magnetars.",
    "frb",
  ],
  [
    "merger",
    "Black Hole Merger",
    "Binary coalescence",
    "merger",
    "Two black holes spiral together and form a single remnant, releasing energy as gravitational waves.",
    "binary black holes",
  ],
]);
add(12, "system", [
  [
    "voyager",
    "Voyager 1",
    "Interstellar probe",
    "voyager",
    "After encounters with Jupiter and Saturn, Voyager 1 crossed the heliopause into interstellar space.",
    "voyager mission",
  ],
  [
    "cassini",
    "Cassini",
    "Saturn mission",
    "cassini",
    "Cassini studied Saturn, its rings and moons before a planned plunge into the atmosphere in 2017.",
    "cassini huygens",
    "saturn",
  ],
  [
    "webb",
    "James Webb Space Telescope",
    "Space observatory",
    "webb",
    "A segmented gold mirror and a large sunshield let Webb observe the infrared universe near Sun–Earth L2.",
    "jwst",
    "earth",
  ],
]);
add(13, "system", [
  [
    "starlink",
    "Starlink",
    "Low Earth orbit constellation",
    "starlink",
    "Thousands of SpaceX satellites relay internet traffic. Each flat spacecraft uses a solar array for power. The blue dots around Earth show a sample of their orbits.",
    "spacex broadband internet satellites leo",
    "earth",
  ],
  [
    "iss",
    "International Space Station",
    "Crewed orbital laboratory",
    "iss",
    "An assembly of pressurized modules and solar arrays orbits Earth in roughly ninety minutes.",
    "iss space station",
    "earth",
  ],
  [
    "hubble",
    "Hubble Space Telescope",
    "Orbiting observatory",
    "hubble",
    "Hubble observes visible, ultraviolet and near-infrared light above most of Earth’s atmosphere.",
    "hst",
    "earth",
  ],
]);
add(14, "universe", [
  [
    "universe",
    "Observable Universe",
    "Cosmological horizon",
    "universe",
    "The observable universe is the region whose light can reach us. Its horizon is not a physical wall.",
    "cosmology cosmic horizon",
  ],
]);
export const additions = records;
