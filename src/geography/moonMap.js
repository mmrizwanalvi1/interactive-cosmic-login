import { landmarkMap } from "./landmarkMap";
import features from "./lunarFeatures.json";

// Lunar module locations in east-positive longitude, from NASA's Apollo
// landing site coordinates. List these first when allocating label space.
const landings = [
  [11, "20 Jul 1969", 0.67416, 23.47314],
  [12, "19 Nov 1969", -3.0128, -23.4219],
  [14, "5 Feb 1971", -3.64589, -17.47194],
  [15, "30 Jul 1971", 26.13239, 3.6333],
  [16, "20 Apr 1972", -8.9734, 15.5011],
  [17, "11 Dec 1972", 20.1911, 30.7723],
];

export function moonMap(invalidate) {
  const landmarks = [
    ...landings.map(([mission, date, lat, lon]) => [
      "Apollo " + mission,
      "Landed " + date,
      lat,
      lon,
      "#86eaff",
    ]),
    ...features.map(([name, type, size, lat, lon]) => [
      name,
      type + " · " + size + " km",
      lat,
      lon,
    ]),
  ];
  return landmarkMap(invalidate, landmarks, "moonLandmarks");
}
