import { Vector3, MathUtils } from "three";

const { lerp, smootherstep } = MathUtils;
const flyby = 8;
const transit = 6;
const duration = flyby + transit;
const logMix = (a, b, t) => Math.exp(lerp(Math.log(a), Math.log(b), t));

// A leg is a close pass and a climbing turn toward the next encounter.
// Only real map targets participate. The path follows moving centers rather
// than a snapshot of their orbits at takeoff.
export function createFlight(targets, random = Math.random, previous = null) {
  const stops = targets.filter(
    (t) => t.level == null && t.item.kind !== "Hypothetical",
  );
  const regions = [...new Set(stops.map((t) => t.region))];
  const pick = (items) => items[Math.floor(random() * items.length)];
  const recent = previous ? [previous] : [];
  function waypoint(region) {
    const options = stops.filter((t) => t.region === region);
    const fresh = options.filter((t) => !recent.includes(t));
    const target = pick(
      fresh.length ? fresh : options.filter((t) => t !== recent.at(-1)),
    );
    recent.push(target);
    if (recent.length > 6) recent.shift();
    const { item } = target;
    let pitch = item.blackHole
      ? 0.11
      : item.id === "saturn"
        ? 0.28
        : 0.32 + random() * 0.38;
    if (["whirlpool", "cartwheel", "hltau", "trappist"].includes(item.id))
      pitch = 1.06;
    if (item.id === "andromeda") pitch = 0.94;
    // Approach the illuminated hemisphere of a planet.
    const sunward = target.orbit || target.parent;
    if (target.parent) pitch = 0.77;
    const p = target.mesh.position;
    const heading = sunward
      ? Math.atan2(-p.x, -p.z) + 0.6
      : (random() - 0.5) * 1.5;
    return {
      target,
      pitch,
      heading,
      sunward,
      width: item.id === "saturn" ? 1.82 : item.blackHole ? 1.28 : 1,
    };
  }
  let from = waypoint(pick(regions)),
    to = waypoint(from.target.region);
  let time = 0,
    count = 1;
  const focus = new Vector3();
  function heading(point) {
    const p = point.target.mesh.position;
    if (point.sunward) {
      // Unwrap angles so crossing ±π never reverses a turn.
      const delta = Math.atan2(-p.x, -p.z) + 0.6 - point.heading;
      point.heading += Math.atan2(Math.sin(delta), Math.cos(delta));
    }
    return point.heading;
  }
  function advance(dt, aspect) {
    time += dt;
    if (time >= duration) {
      time -= duration;
      count++;
      from = to;
      const region = from.target.region;
      const next =
        count % 3 === 0 ? pick(regions.filter((i) => i !== region)) : region;
      to = waypoint(next);
    }
    const a = from.target,
      b = to.target;
    const u = Math.min(time / flyby, 1);
    const v = Math.max(0, (time - flyby) / transit);
    const mix = smootherstep(v, 0.22, 0.78);
    const aPos = a.mesh.position,
      bPos = b.mesh.position;
    const fit = 5.65 * Math.max(1, 0.86 / aspect);
    const near = fit * a.radius * from.width,
      far = fit * b.radius * to.width;
    const lift = Math.max(near * 2, far * 2, aPos.distanceTo(bPos) * 1.28);
    const arc = Math.cos(Math.PI * u);
    // Logarithmic zoom keeps the flight readable across orders of magnitude.
    const distance =
      v === 0
        ? near * (1 + 1.2 * arc * arc)
        : v < 0.5
          ? logMix(near * 2.2, lift, smootherstep(v, 0, 0.5))
          : logMix(lift, far * 2.2, smootherstep(v, 0.5, 1));
    const start = heading(from),
      end = heading(to);
    if (v > 0 && !to.aligned) {
      to.heading =
        start +
        1.1 +
        Math.atan2(Math.sin(end - start - 1.1), Math.cos(end - start - 1.1));
      to.aligned = true;
    }
    const turn = to.heading - start;
    const yaw = start - 0.55 * arc + (turn - 1.1) * smootherstep(v, 0, 1);
    const pitch =
      lerp(from.pitch + 0.14 * (u - 0.5), to.pitch - 0.07, mix) +
      0.24 * Math.sin(v * Math.PI) ** 2;
    focus.lerpVectors(aPos, bPos, mix);
    const target = mix < 0.5 ? a : b;
    return { distance, focus, yaw, pitch, target, region: target.region };
  }
  return { advance };
}

// Use angular size and proximity to the viewing axis. During transit an
// incidental foreground object can outrank either waypoint.
export function encounter(targets, width, height, current) {
  let winner = null,
    best = 0;
  for (const t of targets) {
    if (
      !t.visible ||
      t.level != null ||
      t.pixels < Math.min(width, height) * 0.022
    )
      continue;
    const dx = t.x / width - 0.5,
      dy = t.y / height - 0.455;
    if (Math.abs(dx) > 0.35 || Math.abs(dy) > 0.295) continue;
    const score =
      (t.pixels * (t === current ? 1.22 : 1)) / (1 + 15 * (dx * dx + dy * dy));
    if (score > best) {
      winner = t;
      best = score;
    }
  }
  return winner;
}
