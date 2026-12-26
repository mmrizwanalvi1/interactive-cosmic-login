import { Vector3, MathUtils } from "three";
import figures from "./figures.json";
import source from "./stars.json";

// The local data uses J2000 equatorial coordinates, in degrees.
export const rad = Math.PI / 180;
export const wrap = (d) => ((d % 360) + 360) % 360;
export function direction(ra, dec) {
  const r = Math.cos(dec * rad);
  return new Vector3(
    r * Math.cos(ra * rad),
    r * Math.sin(ra * rad),
    Math.sin(dec * rad),
  );
}
export const stars = source.map(([ra, dec, mag, bv, name]) => ({
  point: direction(ra, dec),
  mag,
  bv,
  name,
}));
// The 3D sky uses +Y for the north celestial pole and -Z for 6h RA.
export function domePoint(point) {
  return new Vector3(point.x, point.z, -point.y);
}
export const constellations = figures.map((f) => {
  const ids = [...new Set(f.lines.flat())];
  const points = ids.map((i) => stars[i].point);
  // The widest pair gives a useful frame even across 0h RA or the poles.
  let width = 0;
  const center = new Vector3();
  for (const p of points)
    for (const q of points) {
      const d = p.angleTo(q);
      if (d > width) {
        width = d;
        center.copy(p).add(q).normalize();
      }
    }
  const radius = Math.max(...points.map((p) => center.angleTo(p)));
  return {
    ...f,
    center,
    radius,
    width: width / rad,
    ids,
    boundaries: f.bounds.map((path) =>
      path.map(([ra, dec]) => direction(ra, dec)),
    ),
    ra: wrap(Math.atan2(center.y, center.x) / rad) / 15,
    dec: Math.asin(center.z) / rad,
    keyStars: f.keys.map((i) => stars[i]),
  };
});
export const byCode = new Map(constellations.map((f) => [f.id, f]));

// Approximate Greenwich mean sidereal time from days since J2000.0.
// Latitude is positive north, longitude positive east. UTC approximates UT1.
export function localFrame({ lat, lon, time }) {
  const days = (time - Date.UTC(2000, 0, 1, 12)) / 86400000;
  const lst = wrap(280.46061837 + 360.98564736629 * days + lon);
  return {
    lst,
    east: direction(lst + 90, 0),
    north: direction(lst, lat + 90),
    up: direction(lst, lat),
  };
}
export function horizontal(point, frame) {
  return {
    alt: Math.asin(MathUtils.clamp(point.dot(frame.up), -1, 1)) / rad,
    az: wrap(Math.atan2(point.dot(frame.east), point.dot(frame.north)) / rad),
  };
}
export function aim(figure, frame) {
  return {
    ...horizontal(figure.center, frame),
    fov: MathUtils.clamp((figure.radius / rad) * 3.25, 23, 172),
  };
}
export function viewingAxes(frame, az, alt) {
  const ahead = frame.north
    .clone()
    .multiplyScalar(Math.cos(az * rad))
    .addScaledVector(frame.east, Math.sin(az * rad));
  return {
    right: frame.east
      .clone()
      .multiplyScalar(Math.cos(az * rad))
      .addScaledVector(frame.north, -Math.sin(az * rad)),
    top: frame.up
      .clone()
      .multiplyScalar(Math.cos(alt * rad))
      .addScaledVector(ahead, -Math.sin(alt * rad)),
    forward: ahead
      .multiplyScalar(Math.cos(alt * rad))
      .addScaledVector(frame.up, Math.sin(alt * rad)),
  };
}
export const compass = (az) =>
  ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][Math.round(az / 45) % 8];
export function status(figure, frame) {
  let count = 0;
  for (const id of figure.ids) if (stars[id].point.dot(frame.up) >= 0) count++;
  return count === figure.ids.length
    ? "Above horizon"
    : count
      ? "Partly above horizon"
      : "Below horizon";
}

// Next upper culmination of the pattern center. This is geometric and
// can fall in daylight, just like the position shown in the chart.
export function transit(figure, observer) {
  const angle = wrap(figure.ra * 15 - localFrame(observer).lst);
  return {
    time: observer.time + (angle * 86400000) / 360.98564736629,
    altitude: 90 - Math.abs(observer.lat - figure.dec),
  };
}
