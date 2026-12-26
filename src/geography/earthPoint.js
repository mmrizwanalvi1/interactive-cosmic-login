import { Vector3, MathUtils } from "three";

export function earthPoint(lat, lon) {
  const a = MathUtils.degToRad(lat),
    b = MathUtils.degToRad(lon);
  return new Vector3(
    Math.cos(a) * Math.cos(b),
    Math.sin(a),
    -Math.cos(a) * Math.sin(b),
  );
}
