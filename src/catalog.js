import { additions, scales, scaleFor, categoryOf } from "./atlas";
const body = (
  id,
  name,
  type,
  description,
  diameter,
  distance,
  period,
  size,
  tilt,
) => ({
  id,
  name,
  type,
  description,
  size,
  tilt,
  stats: [
    ["Diameter", diameter + " km"],
    [
      id === "moon" ? "Distance from Earth" : "Distance from Sun",
      distance + " km",
    ],
    ["Orbital period", period],
  ],
});

export const objects = [
  {
    id: "sun",
    name: "Sun",
    type: "Main sequence star",
    size: 2,
    description:
      "Our star holds the solar system together. Light from its surface takes about eight minutes to reach Earth.",
    stats: [
      ["Diameter", "1.39 million km"],
      ["Surface temperature", "5,500 °C"],
      ["Age", "4.6 billion years"],
    ],
  },
  body(
    "mercury",
    "Mercury",
    "Terrestrial planet",
    "The smallest planet is also the fastest. It races around the Sun nearly four times in one Earth year.",
    "4,879",
    "57.9 million",
    "88 days",
    0.42,
    0,
  ),
  body(
    "venus",
    "Venus",
    "Terrestrial planet",
    "A thick blanket of carbon dioxide traps enough heat to melt lead beneath Venus’s bright clouds.",
    "12,104",
    "108.2 million",
    "224.7 days",
    0.57,
    177,
  ),
  body(
    "earth",
    "Earth",
    "Terrestrial planet",
    "The third planet from the Sun and the only known world to harbor life. Oceans cover about 71% of its surface.",
    "12,742",
    "149.6 million",
    "365.25 days",
    0.6,
    23.44,
  ),
  body(
    "moon",
    "Moon",
    "Natural satellite",
    "Earth’s only natural satellite keeps the same face turned toward us. Its dark plains are ancient lava flows.",
    "3,475",
    "384,400",
    "27.3 days",
    0.16,
    6.7,
  ),
  body(
    "mars",
    "Mars",
    "Terrestrial planet",
    "Iron minerals give the Red Planet its rusty color. Ancient river channels trace a wetter past across its surface.",
    "6,779",
    "227.9 million",
    "687 days",
    0.48,
    25,
  ),
  body(
    "jupiter",
    "Jupiter",
    "Gas giant",
    "The largest planet in our solar system is striped with powerful jet streams. Its Great Red Spot is a storm wider than Earth.",
    "139,820",
    "778.5 million",
    "11.86 years",
    1.28,
    3,
  ),
  body(
    "saturn",
    "Saturn",
    "Gas giant",
    "Countless pieces of water ice orbit Saturn in thin rings. The Cassini Division separates the two brightest bands.",
    "116,460",
    "1.43 billion",
    "29.45 years",
    1,
    26.7,
  ),
  body(
    "uranus",
    "Uranus",
    "Ice giant",
    "Uranus spins almost on its side. Each pole spends about 42 Earth years in sunlight, followed by 42 years of darkness.",
    "50,724",
    "2.87 billion",
    "84 years",
    0.8,
    97.8,
  ),
  body(
    "neptune",
    "Neptune",
    "Ice giant",
    "The most distant planet from the Sun has the fastest winds in the solar system, reaching over 2,000 km/h.",
    "49,244",
    "4.5 billion",
    "164.8 years",
    0.77,
    28,
  ),
  {
    id: "hole",
    blackHole: true,
    name: "M87*",
    short: "Black Hole",
    type: "Supermassive black hole",
    aliases: "event horizon photon ring shadow accretion disk messier 87",
    description:
      "Light bends around this black hole, bringing the far side of its hot disk into view. The dark shadow is larger than the event horizon inside it.",
    stats: [
      ["Mass", "6.5 billion Suns"],
      ["Distance", "54 million ly"],
      ["Constellation", "Virgo"],
    ],
  },
  {
    id: "sgr",
    blackHole: true,
    name: "Sagittarius A*",
    short: "Sgr A*",
    type: "Supermassive black hole",
    aliases: "event horizon galactic center sgr a*",
    description:
      "At the heart of the Milky Way, stars orbit an invisible mass. This view looks down on the glowing gas around our galaxy’s central black hole.",
    stats: [
      ["Mass", "4 million Suns"],
      ["Distance", "26,000 ly"],
      ["Galaxy", "Milky Way"],
    ],
  },
  {
    id: "pulsar",
    name: "Crab Pulsar",
    short: "Pulsar",
    type: "Neutron star",
    description:
      "A stellar core left behind by a supernova seen in 1054. Its twin beams sweep across the sky as it spins, shown here in slow motion.",
    stats: [
      ["Rotation", "30 turns/sec"],
      ["Distance", "6,500 ly"],
      ["Constellation", "Taurus"],
    ],
  },
  {
    id: "andromeda",
    name: "Andromeda",
    type: "Spiral galaxy",
    aliases: "M31",
    description:
      "Our nearest large galactic neighbor is visible to the naked eye under dark skies. Its light began this journey long before modern humans appeared.",
    stats: [
      ["Catalog", "Messier 31"],
      ["Distance", "2.5 million ly"],
      ["Group", "Local Group"],
    ],
  },
  {
    id: "milky",
    name: "Milky Way",
    type: "Barred spiral galaxy",
    description:
      "Our solar system lies in the Orion Spur, a small branch between two major spiral arms in our home galaxy.",
    stats: [
      ["Diameter", "≈ 100,000 ly"],
      ["Central black hole", "Sagittarius A*"],
      ["Group", "Local Group"],
    ],
  },
  {
    id: "system",
    name: "Solar System",
    type: "Orbital overview",
    aliases: "planets orbits overview sol",
    description:
      "Select a planet to fly closer. Sizes, spacing and orbital speeds are compressed to show all eight planets together.",
    stats: [
      ["Star", "Sun"],
      ["Planets", "8"],
      ["Galaxy", "Milky Way"],
    ],
  },
];

const stars = [
  ["Sirius", "Main sequence star", 8.6, "#bad9ff"],
  ["Canopus", "Bright giant", 310, "#fff6dd"],
  ["Arcturus", "Red giant", 36.7, "#ff9b58"],
  ["Vega", "Main sequence star", 25, "#a9cfff"],
  ["Capella", "Giant star", 43, "#ffd994"],
  ["Rigel", "Blue supergiant", 860, "#80bcff"],
  ["Procyon", "Subgiant", 11.5, "#ffedcb"],
  ["Betelgeuse", "Red supergiant", 548, "#ff7039"],
  ["Altair", "Main sequence star", 16.7, "#d8ebff"],
  ["Aldebaran", "Red giant", 65, "#ff9467"],
  ["Antares", "Red supergiant", 550, "#ff7745"],
  ["Spica", "Binary star system", 250, "#98c8ff"],
  ["Pollux", "Giant star", 34, "#ffbc77"],
  ["Fomalhaut", "Main sequence star", 25, "#cfdeff"],
];

export const catalog = [
  ...objects,
  ...stars.map(([name, type, distance, color]) => ({
    id: name.toLowerCase(),
    name,
    type,
    color,
    description: `The light reaching Earth today left ${name} about ${distance} years ago. This close-up illustrates its stellar color using the Sun’s surface as a reference.`,
    stats: [
      ["Distance", distance + " ly"],
      ["Galaxy", "Milky Way"],
    ],
  })),
  ...additions,
];
for (const item of catalog) {
  item.category = categoryOf(item);
  if (!item.model && !scaleFor(item.id)) {
    item.region = item.size
      ? "system"
      : item.color
        ? "spur"
        : item.id === "hole"
          ? "virgo"
          : item.id === "andromeda"
            ? "local"
            : "milky";
  }
  if (item.id === "moon") item.host = "earth";
  if (item.id === "sirius") {
    item.aliases = "Sirius A";
    item.host = "binary";
  }
  if (item.id === "pulsar") item.host = "crab";
  if (item.id === "hole") item.host = "m87";
  if (item.model) {
    const parent = catalog.find((o) => o.id === (item.host || item.region));
    item.stats = [["View", item.kind]];
    if (parent && parent !== item) item.stats.push(["Context", parent.name]);
  }
}

export const home = catalog.find((item) => item.id === "earth");
export const planets = objects.filter(
  (item) => item.size && item.id !== "moon" && item.id !== "sun",
);

export const byId = new Map(catalog.map((item) => [item.id, item]));
export const address = [home, ...scales.map((scale) => byId.get(scale.id))];
