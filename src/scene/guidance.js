import { MathUtils, Vector3 } from "three";

const local = new Vector3();
const forward = new Vector3();

// Work in camera space, before perspective division. A projected point
// flips across the screen when it passes behind the viewer.
export function directionCue(camera, target, width, height, previous, manual) {
  local
    .copy(target.mesh.position)
    .transformDirection(camera.matrixWorldInverse);
  const angle = MathUtils.radToDeg(Math.acos(MathUtils.clamp(-local.z, -1, 1)));
  const dx = target.x - width / 2;
  const dy = target.y - height / 2;
  // A little hysteresis keeps hand tremor from replaying the arrival.
  const found =
    target.visible &&
    angle <= (previous?.found ? 4.5 : 2.5) &&
    Math.hypot(dx, dy) <= (previous?.found ? 44 : 28);
  const cue = {
    found,
    degrees: Math.round(angle),
    x: target.visible ? Math.round(dx) : null,
    y: target.visible ? Math.round(dy) : null,
  };
  if (found) return cue;

  let x = local.x,
    y = local.y;
  if (manual) {
    // Dragging has a pitch limit. Guide around the pole instead of
    // asking the user to drag through the zenith or nadir.
    camera.getWorldDirection(forward);
    const p = target.mesh.position;
    const yaw = Math.atan2(p.x, -p.z) - Math.atan2(forward.x, -forward.z);
    x =
      Math.atan2(Math.sin(yaw), Math.cos(yaw)) *
      Math.cos(MathUtils.degToRad(target.altitude));
    y =
      MathUtils.degToRad(target.altitude) -
      Math.asin(MathUtils.clamp(forward.y, -1, 1));
  }
  // At the antipode both routes are equally short. Keep the last turn
  // until the direction is unambiguous, even if the compass jitters.
  if (angle > 175 && (!manual || Math.abs(x) >= Math.abs(y))) {
    cue.horizontal = previous?.horizontal || (x < -0.001 ? "left" : "right");
    return cue;
  }
  if (Math.abs(x) >= Math.abs(y) * 0.35)
    cue.horizontal = x < 0 ? "left" : "right";
  if (Math.abs(y) > Math.abs(x) * 0.35) cue.vertical = y < 0 ? "down" : "up";
  return cue;
}

export function canGuide(position, ar) {
  return !ar || (position.altitude >= 0 && position.id !== "sun");
}

export function searchObjects(positions, query) {
  const normalize = (s) =>
    s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const terms = normalize(query.trim()).split(/\s+/);
  return positions.filter(({ item }) => {
    const text = normalize(
      [item.name, item.constellation, item.aliases, item.type].join(" "),
    );
    return terms.every((word) => text.includes(word));
  });
}
