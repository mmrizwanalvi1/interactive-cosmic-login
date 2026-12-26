import * as T from "three";
import { constellations, stars, domePoint } from "./astronomy";
import { points } from "../scene/deepSpace";

// Map the pole to +Y in the space viewer. Seen from inside the sphere,
// right ascension increases to the left when facing the celestial equator.
export function skyDome() {
  const positions = [],
    colors = [],
    segments = [];
  const group = new T.Group();
  const vectors = stars.map(({ point, mag, bv }) => {
    const v = domePoint(point).multiplyScalar(400);
    const light = 2.9 * Math.pow(0.72, mag);
    positions.push(v.x, v.y, v.z);
    colors.push(
      light * (bv > 0.65 ? 1 : 0.72),
      light * 0.91,
      light * (bv > 1 ? 0.59 : 1),
    );
    return v;
  });
  for (const f of constellations) {
    for (const path of f.lines) {
      for (let i = 1; i < path.length; i++)
        segments.push(vectors[path[i - 1]], vectors[path[i]]);
    }
  }
  const lines = new T.LineSegments(
    new T.BufferGeometry().setFromPoints(segments),
    new T.LineBasicMaterial({
      color: 0x80caff,
      transparent: true,
      opacity: 0.43,
      depthWrite: false,
    }),
  );
  const field = points(positions, colors, 1020);
  lines.renderOrder = -2;
  field.renderOrder = -1;
  group.add(lines, field);
  return group;
}
