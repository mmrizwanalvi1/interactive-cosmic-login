import * as T from "three";
import { points } from "./deepSpace";

// Repeatable 3D distributions keep the same landmarks when revisiting a scene.
export function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
const tau = 2 * Math.PI;
export function particles(count, size, sample, seed = 74) {
  const positions = [],
    colors = [],
    random = randomSource(seed);
  const scatter = () => random() + random() + random() - 1.5;
  for (let i = 0; i < count; i++) {
    const [x, y, z, r, g, b] = sample(i, random, scatter);
    positions.push(x, y, z);
    colors.push(r, g, b);
  }
  return points(positions, colors, size);
}

export function diskGalaxy(arms = 4, compact = false) {
  const group = new T.Group();
  // The bar, tapered spiral arms, inter-arm stars and diffuse light are
  // separate populations. The local spur is anchored halfway out in +X.
  function population(diffuse) {
    return particles(
      compact ? 8500 : diffuse ? 32000 : 128000,
      diffuse ? 61 : 15,
      (i, r, g) => {
        const bar = i % 9 === 0 && arms === 4;
        const radius = 0.112 + 0.89 * r() ** 0.86;
        const phase =
          (tau * (i % arms)) / arms +
          2.52 * Math.log((radius + 0.22) / 0.74) +
          0.48;
        const a =
          phase +
          g() * (0.085 + 0.055 / (radius + 0.1)) +
          (i % 5 === 0 ? tau * r() : 0) +
          0.02 * Math.sin(radius * 50);
        const x = bar ? g() * 0.26 : radius * Math.cos(a),
          z = bar ? g() * 0.047 : radius * Math.sin(a);
        const y = g() * (0.028 + 0.07 * Math.exp(-radius * 5));
        const h = Math.exp(-Math.hypot(x, z) * 5.4);
        const b =
          (1 - radius ** 3) *
          (0.055 + r() ** 6) *
          (diffuse ? 0.042 : 0.54) *
          (compact ? 2 : 1);
        const pink = i % 29 === 0;
        return [
          x,
          y,
          z,
          b * (pink ? 2.6 : 0.46 + h * 2.45),
          b * (0.68 + h * 0.5),
          b * (1.3 - 0.87 * h),
        ];
      },
      diffuse ? 57 : 71,
    );
  }
  group.add(population(true), population(false));
  group.add(
    particles(compact ? 1600 : 9500, 21, (i, r, g) => {
      const d = r() ** 1.9 * 0.2,
        c = 0.018 + r() ** 6 * 0.095;
      return [g() * d, g() * d * 0.64, g() * d, c * 1.5, c, c * 0.62];
    }),
  );
  group.add(points([0, 0, 0], [1, 0.7, 0.4], 335));
  if (arms === 4) {
    group.add(
      particles(3100, 14, (i, r, g) => {
        const z = (r() - 0.5) * 0.47,
          c = 0.021 + 0.13 * r();
        return [
          0.52 + 0.32 * z - 0.73 * z * z + g() * 0.033,
          0.012 * g(),
          z,
          c * 0.56,
          c * 0.9,
          c * 1.45,
        ];
      }),
    );
  }
  return group;
}

export function population(model, compact = false) {
  if (model === "spiral") return diskGalaxy(2, compact);
  if (model === "interacting") {
    const pair = new T.Group();
    for (const side of [-1, 1]) {
      const d = diskGalaxy(2, true);
      d.position.set(0.28 * side, 0.08 * side, 0);
      d.scale.setScalar(0.48);
      d.rotation.x = side * 0.6;
      pair.add(d);
    }
    pair.add(
      particles(13000, 12, (i, r, g) => {
        const t = r() * 2.2,
          s = i % 2 ? 1 : -1;
        return [
          s * (0.3 + 0.45 * Math.sin(t)) + 0.03 * g(),
          s * (0.16 + 0.6 * Math.cos(t) - 0.6) + 0.05 * g(),
          g() * 0.08,
          0.18,
          0.27,
          0.5,
        ];
      }),
    );
    return pair;
  }
  const sparse = ["open", "association", "dwarf"].includes(model);
  const count =
    { open: 1400, association: 340, dwarf: 8000, globular: 46000 }[model] ||
    65000;
  return particles(
    compact ? Math.min(count, 3200) : count,
    sparse ? 18 : 13,
    (i, r, g) => {
      const a = r() * tau;
      const d =
        model === "cartwheel" && i % 4 !== 0
          ? 0.86 + 0.08 * g()
          : r() ** (sparse ? 0.76 : 1.55);
      const disk = ["cartwheel", "lenticular"].includes(model);
      const width =
        model === "lenticular"
          ? 0.085
          : disk
            ? 0.14
            : model === "irregular"
              ? 0.52
              : 0.74;
      const x = d * Math.cos(a),
        z = d * Math.sin(a) * (disk ? 1 : 0.81);
      const y = g() * d * width;
      const warm = ["elliptical", "lenticular", "globular", "dwarf"].includes(
        model,
      );
      const knot = model === "irregular" ? 0.25 * Math.sin(x * 5) : 0;
      const lane =
        (model === "active" || model === "lenticular") &&
        Math.abs(y + x * 0.19) < 0.047;
      const lum = (sparse ? 0.18 : 0.028) + r() ** 8 * (sparse ? 1.36 : 0.46);
      const c = lum * (lane ? 0.14 : 1) * (compact ? 2.4 : 1);
      return [
        x,
        y + knot,
        z,
        c * (warm ? 1.18 : 0.75),
        c,
        c * (warm ? 0.79 : 1.45),
      ];
    },
  );
}

export function debris(model, compact = false) {
  return particles(compact ? 2200 : 19000, compact ? 6 : 12, (i, r, g) => {
    const a = r() * tau;
    const spherical = model === "oort";
    const d = spherical ? 0.38 + 0.62 * r() : 0.83 + 0.16 * g();
    const y = spherical
      ? r() * 2 - 1
      : g() * (model === "kuiper" ? 0.15 : 0.055);
    const q = Math.sqrt(Math.max(0, 1 - y * y)) * d;
    const s = (0.1 + r() ** 4 * 0.42) * (compact ? 0.62 : 1);
    return [
      q * Math.cos(a),
      d * y,
      q * Math.sin(a),
      s * (model === "belt" ? 1.35 : 0.64),
      s,
      s * (model === "belt" ? 0.7 : 1.43),
    ];
  });
}

// A synthetic network of knots, walls and thin curved bridges. No survey
// coordinates or hard physical supercluster boundaries are implied.
export function structure(model) {
  const rng = randomSource(827);
  const shells = model === "universe";
  const count =
    { group: 22, cluster: 45, supercluster: 80, filament: 14, flow: 85 }[
      model
    ] || 210;
  const nodes = [];
  while (nodes.length < count) {
    const p = new T.Vector3(rng() * 2 - 1, rng() * 2 - 1, rng() * 2 - 1);
    if (p.length() > 1 || (model === "void" && p.length() < 0.64)) continue;
    if (model === "wall") p.z *= 0.06;
    if (model === "filament") {
      p.y = p.y * 0.09 + 0.23 * Math.cos(p.x * 3);
      p.z *= 0.09;
    }
    if (model === "supercluster") p.y *= 0.4;
    nodes.push(p);
  }
  const edges = nodes.flatMap((p) =>
    nodes
      .slice()
      .sort((a, b) => p.distanceToSquared(a) - p.distanceToSquared(b))
      .slice(1, 5)
      .map((q) => [p, q]),
  );
  const group = new T.Group();
  group.add(
    particles(
      model === "group" ? 3600 : model === "cluster" ? 16000 : 59000,
      model === "group" ? 22 : 11,
      (i, r, g) => {
        const [p, q] = edges[Math.floor(r() * edges.length)];
        const knot = i % 4 === 0,
          t = knot ? 0 : r();
        const pos = p.clone().lerp(q, t);
        const bend = Math.sin(t * Math.PI);
        pos.y += bend * 0.052;
        pos.z += bend * 0.035;
        if (model === "flow")
          pos.applyAxisAngle(new T.Vector3(0, 0, 1), pos.length() * 1.85);
        const spread = (knot ? 0.034 : 0.011) + r() ** 4 * 0.08;
        const c = 0.028 + r() ** 5 * (knot ? 0.79 : 0.39);
        return [
          pos.x + spread * g(),
          pos.y + spread * g(),
          pos.z + spread * g(),
          c * (knot ? 1.3 : 0.47),
          c * (knot ? 0.92 : 0.68),
          c * (knot ? 0.62 : 1.4),
        ];
      },
    ),
  );
  if (shells)
    group.add(
      particles(48000, 10, (i, r) => {
        const a = r() * tau,
          b = r() * 2 - 1,
          q = Math.sqrt(1 - b * b),
          k = 0.065 + 0.11 * Math.sin(a * 25 + b * 55) ** 2;
        return [q * Math.sin(a), b, q * Math.cos(a), k * 0.66, k, k * 1.5];
      }),
    );
  return group;
}
