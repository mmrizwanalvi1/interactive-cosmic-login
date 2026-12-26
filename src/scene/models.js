import * as T from "three";
import { byId } from "../catalog";
import { makeBody } from "./materials";
import { blackHole, pulsar, points } from "./deepSpace";
import { particles, population, debris, structure } from "./structures";

const tau = 2 * Math.PI;
function sphere(env, color, r = 1) {
  const mesh = new T.Mesh(env.smallSphere, new T.MeshBasicMaterial({ color }));
  mesh.scale.setScalar(r);
  return mesh;
}
function hoop(radius, color, opacity = 0.7, thickness = 0.003) {
  const ring = new T.Mesh(
    new T.TorusGeometry(radius, thickness, 6, 140),
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  return ring;
}
function glow(color, size) {
  return points([0, 0, 0], color, size);
}
function world(model, env) {
  if (["pluto", "titan", "europa", "ceres"].includes(model))
    return makeBody(byId.get(model), env, true);
  const maps = {
    rogue: "neptune",
    exo: "mars",
    brown: "jupiter",
    rock: "mercury",
    vesta: "vesta",
  };
  const tints = {
    rogue: [0.32, 0.45, 0.68],
    exo: [0.66, 0.71, 0.69],
    brown: [0.87, 0.38, 0.14],
    rock: [0.76, 0.67, 0.6],
    vesta: [1, 0.97, 0.94],
  };
  const mesh = makeBody(byId.get(maps[model]), env, true);
  const mat = mesh.material;
  mat.uniforms.hue = { value: new T.Vector3(...tints[model]) };
  mat.fragmentShader =
    "uniform vec3 hue;\n" +
    mat.fragmentShader.replace("color *= .047", "color *= hue; color *= .047");
  if (["rock", "vesta"].includes(model)) {
    const geometry = new T.IcosahedronGeometry(1, 26);
    const attr = geometry.attributes.position;
    const v = new T.Vector3();
    for (let i = 0; i < attr.count; i++) {
      v.fromBufferAttribute(attr, i);
      const k =
        1 +
        (model === "vesta" ? 0.035 : 0.14) *
          Math.sin(v.x * 5) *
          Math.sin(v.y * 4) *
          Math.cos(v.z * 6) +
        0.012 * Math.sin(v.z * 18 + v.x * 17);
      attr.setXYZ(i, v.x * k, v.y * k * 0.76, v.z * k * 0.8);
    }
    geometry.computeVertexNormals();
    mesh.geometry = geometry;
  }
  return mesh;
}

function nebula(model) {
  const group = new T.Group();
  const blue = ["reflection", "cloud", "globule"].includes(model);
  const dark = ["dark", "globule", "pillars"].includes(model);
  const seed = Array.from(model).reduce((v, c) => v * 31 + c.charCodeAt(0), 7);
  for (const haze of [false, true]) {
    const dust = particles(
      haze ? 19000 : 52000,
      haze ? 88 : 17,
      (i, r, g) => {
        const a = r() * tau,
          d = r() ** 0.71;
        let x = d * Math.cos(a),
          y = d * Math.sin(a) * 0.85,
          z = g() * 0.33;
        if (model === "ring") {
          const rad = 0.61 + g() * 0.18;
          x = rad * Math.cos(a);
          y = rad * 0.8 * Math.sin(a);
          z = g() * 0.4;
        }
        if (model === "remnant") {
          const rad = 0.75 + g() * 0.3;
          z = r() * 2 - 1;
          x = rad * Math.cos(a) * Math.sqrt(1 - z * z);
          y = 0.8 * rad * Math.sin(a) * Math.sqrt(1 - z * z);
          z *= rad;
        }
        const density =
          0.5 +
          0.22 * Math.sin(16 * x + 5 * Math.cos(y * 6) + z * 2) +
          0.14 * Math.cos(35 * y + 19 * x) +
          0.11 * Math.sin(68 * x - 57 * y);
        x += 0.085 * Math.sin(9 * y + z * 3) + 0.017 * Math.cos(38 * x);
        y += 0.064 * Math.sin(9 * x + z) + 0.017 * Math.cos(24 * y);
        if (model === "reflection") y += x * 0.45;
        let mask = 1;
        if (dark) {
          const center = 0.1 * Math.sin(y * 8);
          if (model === "globule")
            mask = Math.hypot(x, y * 1.3) < 0.45 ? 0.006 : 1;
          else if (model === "dark")
            mask =
              (Math.abs(x - center) < 0.18 && y < 0.44) ||
              (x > -0.1 && x < 0.41 && Math.abs(y - 0.25) < 0.13)
                ? 0.014
                : 1;
          else
            mask =
              y < 0.39 - Math.abs(x) * 0.6 && Math.cos(x * 18 + y * 3) > 0.12
                ? 0.05
                : 1;
        }
        const c = (haze ? 0.035 : 0.19) * density ** 2 * (1.7 - d) * mask;
        if (model === "ring")
          return [x, y, z, c * 1.6 * d, c * 1.9, c * 2.2 * (1 - d)];
        if (model === "remnant")
          return [
            x,
            y,
            z,
            c * 1.5,
            c * (1.6 - density),
            c * (2.1 - density * 1.7),
          ];
        return [
          x,
          y,
          z,
          c * (blue ? 0.43 : 1.9),
          c * (blue ? 0.82 : 0.46 + d * 0.38),
          c * (blue ? 1.9 : 1.46 - d * 0.5),
        ];
      },
      seed + Number(haze),
    );
    group.add(dust);
  }
  if (!dark) group.add(glow([0.84, 0.92, 1], model === "ring" ? 24 : 113));
  group.add(
    particles(340, 13, (i, r, g) => [
      g() * 0.79,
      g() * 0.69,
      g() * 0.4,
      0.8,
      0.83,
      1,
    ]),
  );
  return group;
}

function planetarySystem(model, env) {
  const group = new T.Group();
  const planets = model === "system";
  if (planets) {
    const star = makeBody(byId.get("proxima"), env, true);
    star.scale.setScalar(0.102);
    group.add(star);
  }
  const count = planets ? 7 : model === "triple" ? 3 : 2;
  for (let i = 0; i < count; i++) {
    const r = planets
      ? 0.21 + i * 0.121
      : i === 0
        ? 0.16
        : i === 1
          ? 0.49
          : 0.95;
    const orbit = hoop(r, 0x9abedd, 0.28, 0.0017);
    orbit.rotation.x = Math.PI / 2;
    const planet = planets
      ? makeBody(
          byId.get(["venus", "mercury", "mars", "earth"][i % 4]),
          env,
          true,
        )
      : makeBody(
          byId.get(
            i === 0
              ? "sirius"
              : i === 2
                ? "proxima"
                : model === "binary"
                  ? "siriusb"
                  : "sun",
          ),
          env,
          true,
        );
    planet.scale.setScalar(
      planets
        ? 0.032
        : i === 0
          ? 0.182
          : i === 1 && model === "binary"
            ? 0.048
            : 0.097,
    );
    planet.userData.tick = (t) => {
      const a =
        t * (planets ? 0.09 / r ** 1.5 : i === 2 ? 0.08 : 0.34) +
        (planets ? i * 2.37 : i * Math.PI);
      planet.position.set(r * Math.cos(a), 0, r * Math.sin(a));
    };
    group.add(planet, orbit);
  }
  return group;
}

function craft(model) {
  const group = new T.Group();
  function piece(geo, color, x, y, z) {
    const mesh = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({
        color,
        metalness: 0.46,
        roughness: 0.39,
        side: T.DoubleSide,
      }),
    );
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }
  const box = (x, y, z, w, h, d, c) =>
    piece(new T.BoxGeometry(w, h, d), c, x, y, z);
  const silver = 0xc3c9d6,
    gold = 0xe0a644;
  if (model === "starlink") {
    // Flat bus, folding solar wing and phased-array antenna panels.
    box(0, -0.54, 0, 1.18, 0.46, 0.095, silver);
    for (const x of [-0.4, 0, 0.4]) {
      box(x, -0.54, 0.051, 0.36, 0.4, 0.012, 0x364561);
      box(x, -0.3, 0, 0.04, 0.14, 0.04, gold);
    }
    box(0, 0.33, 0, 1.03, 1.16, 0.023, 0x1b407f);
    for (let i = -4; i <= 4; i++)
      box(i * 0.127, 0.33, 0, 0.007, 1.16, 0.028, silver);
    for (let i = -5; i <= 5; i++)
      box(0, 0.33 + i * 0.114, 0, 1.03, 0.006, 0.028, 0x819cc7);
    group.rotation.y = -0.48;
  } else if (model === "webb") {
    for (let a = -2; a <= 2; a++)
      for (let b = -2; b <= 2; b++) {
        if (Math.abs(a + b) > 2 || (!a && !b)) continue;
        const m = piece(
          new T.CylinderGeometry(0.148, 0.148, 0.028, 6),
          gold,
          (a + b * 0.5) * 0.26,
          b * 0.225 + 0.22,
          0,
        );
        m.rotation.x = Math.PI / 2;
      }
    for (let j = 0; j < 5; j++)
      box(0, -0.49 - j * 0.03, 0, 1.36, 0.018, 1.18, silver).rotation.y = 0.73;
    box(0, 0.22, 0.58, 0.12, 0.12, 0.1, 0x24272e);
    for (let j = 0; j < 3; j++) {
      const arm = box(0, 0.22, 0, 0.012, 0.012, 0.85, silver);
      arm.position.set(
        0.31 * Math.sin((j * tau) / 3),
        0.22 + 0.31 * Math.cos((j * tau) / 3),
        0.29,
      );
      arm.lookAt(0, 0.22, 0.58);
    }
  } else if (model === "voyager" || model === "cassini") {
    const dish = piece(
      new T.SphereGeometry(0.72, 52, 26, 0, tau, 0, 0.99),
      silver,
      0,
      0,
      -0.61,
    );
    dish.rotation.x = Math.PI / 2;
    piece(new T.CylinderGeometry(0.24, 0.26, 0.52, 10), gold, 0, -0.22, -0.18);
    box(0, 0.02, 0, 0.035, 0.035, 1.2, silver);
    box(0, 0.02, 0.65, 0.105, 0.105, 0.14, gold);
    box(0.36, -0.21, 0, 1.51, 0.04, 0.04, silver);
    box(0.89, -0.21, 0, 0.23, 0.16, 0.19, 0x343842);
    group.rotation.y = -0.56;
  } else {
    const station = model === "iss";
    const core = piece(
      new T.CylinderGeometry(0.14, 0.14, station ? 0.62 : 1.18, 36),
      silver,
      0,
      0,
      0,
    );
    core.rotation.x = station ? Math.PI / 2 : 0.77;
    if (!station)
      piece(
        new T.CircleGeometry(0.124, 36),
        0x101624,
        0,
        0.43,
        0.417,
      ).rotation.x = -0.8;
    box(0, 0, 0, 1.75, 0.046, 0.055, silver);
    for (const s of [-1, 1])
      for (let j = 0; j < (station ? 4 : 1); j++) {
        const x = s * (station ? 0.32 + j * 0.196 : 0.61),
          w = station ? 0.145 : 0.65;
        box(x, 0, 0, w, 0.76, 0.021, 0x2457ad);
        for (let k = -4; k <= 4; k++)
          box(x, k * 0.09, 0.012, w, 0.007, 0.006, 0x8a9fc1);
      }
    if (station)
      for (let j = -1; j < 2; j++)
        piece(
          new T.CylinderGeometry(0.08, 0.08, 0.46, 20),
          silver,
          j * 0.15,
          0,
          0.18,
        );
  }
  group.rotation.z = -0.28;
  const sun = new T.DirectionalLight(0xfff4d9, 3.6);
  sun.position.set(-3, 3, 4);
  group.add(sun, new T.AmbientLight(0xa0bcef, 1.26));
  return group;
}

function exotic(model, env) {
  const group = new T.Group();
  if (model === "primordial") return blackHole(env, false);
  if (model === "dyson") {
    const sun = makeBody(byId.get("sun"), env, true);
    sun.scale.setScalar(0.36);
    group.add(sun);
    for (let i = 0; i < 17; i++) {
      const orbit = hoop(0.65 + i * 0.02, 0x8ebeee, 0.69, 0.005);
      orbit.rotation.x = i * 0.34;
      orbit.rotation.y = i * 0.42;
      group.add(orbit);
      for (let k = 0; k < 14; k++) {
        const cell = new T.Mesh(
          new T.BoxGeometry(0.052, 0.023, 0.023),
          new T.MeshBasicMaterial({ color: 0x7091ba }),
        );
        cell.position
          .set(Math.cos((k * tau) / 14), Math.sin((k * tau) / 14), 0)
          .multiplyScalar(0.65 + i * 0.02);
        orbit.add(cell);
      }
    }
  } else if (model === "string") {
    group.add(
      particles(24000, 17, (i, r, g) => {
        const y = 2 * r() - 1;
        return [
          0.19 * Math.sin(6 * y) + g() * 0.016,
          y,
          0.3 * Math.cos(y * 4) + g() * 0.01,
          0.03,
          0.14,
          0.24,
        ];
      }),
    );
  } else if (model === "parallel") {
    const bubbles = particles(38, 56, (i, r, g) => [
      g() * 0.6,
      g() * 0.58,
      g() * 0.46,
      0.38,
      0.68,
      1,
    ]);
    group.add(bubbles);
    const p = bubbles.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const orb = new T.Mesh(
        new T.SphereGeometry(0.085 + (i % 4) * 0.035, 26, 16),
        new T.MeshBasicMaterial({
          color: i % 2 ? 0x71cfff : 0xe99eff,
          wireframe: true,
          transparent: true,
          opacity: 0.16,
        }),
      );
      orb.position.fromBufferAttribute(p, i);
      group.add(orb);
    }
  } else if (model === "tunnel") {
    const throat = new T.Mesh(
      new T.LatheGeometry(
        Array.from({ length: 81 }, (_, i) => {
          const y = i / 40 - 1;
          return new T.Vector2(0.16 + 0.7 * y ** 4, y);
        }),
        64,
      ),
      new T.MeshBasicMaterial({
        wireframe: true,
        color: 0x549dff,
        transparent: true,
        opacity: 0.45,
      }),
    );
    throat.rotation.z = 0.83;
    group.add(throat, glow([0.34, 0.68, 1], 430));
  } else {
    const color = {
      quark: 0x5fffee,
      strange: 0xd474ff,
      darkstar: 0xff7663,
      boson: 0x6494ff,
      whitehole: 0xfffbdf,
    }[model];
    const c = new T.Color(color);
    if (model === "boson")
      group.add(
        particles(28000, 14, (i, r, g) => [
          g() * 0.56,
          g() * 0.56,
          g() * 0.56,
          0.05,
          0.12,
          0.4,
        ]),
      );
    else {
      const sphereBody = makeBody(byId.get("sun"), env, true);
      sphereBody.material.uniforms.tint.value.copy(c);
      sphereBody.scale.setScalar(model === "whitehole" ? 0.28 : 0.64);
      group.add(sphereBody);
    }
    group.add(glow(c.toArray(), 1380));
    for (let i = 0; i < 7; i++) {
      const band = hoop(0.67 + i * 0.047, color, 0.54, 0.002);
      band.rotation.x = 0.72 + i * 0.27;
      band.rotation.y = 0.34 * i;
      group.add(band);
    }
  }
  return group;
}

function event(model, env) {
  const group = new T.Group();
  if (["flare", "cme", "aurora", "shower"].includes(model)) {
    const solar = model === "flare" || model === "cme";
    const body = makeBody(byId.get(solar ? "sun" : "earth"), env);
    body.scale.setScalar(solar ? 0.63 : 0.83);
    body.rotation.y = -2.17;
    if (!solar)
      body.material.uniforms.lightDir = {
        value: new T.Vector3(-0.8, 0.18, -0.5).normalize(),
      };
    group.add(body);
    const cloud = particles(22000, 12, (i, r, g) => {
      const a = tau * r(),
        p = r();
      if (model === "aurora") {
        const h = 0.57 + 0.17 * p + 0.041 * Math.cos(8 * a);
        const radius =
          Math.sqrt(0.83 ** 2 - 0.58 ** 2) + 0.025 * Math.cos(8 * a);
        return [
          radius * Math.cos(a),
          h,
          radius * Math.sin(a),
          p * 0.09,
          0.34 * (1 - p),
          0.13,
        ];
      }
      if (model === "shower") {
        const lane = i % 37;
        return [
          Math.sin(lane * 783) + 0.27 * p,
          Math.cos(lane * 462) - 0.22 * p,
          0.87 + 0.05 * Math.sin(lane),
          0.21 * p,
          0.26 * p,
          0.31 * p,
        ];
      }
      if (model === "cme")
        return [
          0.46 + 0.5 * p,
          0.23 + g() * 0.6 * p,
          0.22 + g() * 0.48 * p,
          0.19,
          0.082,
          0.012,
        ];
      const t = p * Math.PI;
      return [
        0.5 + 0.38 * Math.sin(t) + g() * 0.022,
        0.14 + 0.24 * Math.cos(t) + g() * 0.022,
        0.3 + g() * 0.026,
        0.48,
        0.17,
        0.02,
      ];
    });
    cloud.userData.tick = (t) => {
      if (model === "shower")
        cloud.position.set(((t * 0.33) % 1) - 0.5, 0.5 - ((t * 0.33) % 1), 0);
      else if (model === "aurora") cloud.rotation.y = t * 0.3;
      else cloud.scale.setScalar(1 + 0.13 * Math.sin(2 * t));
    };
    group.add(cloud);
  } else if (model.includes("eclipse")) {
    const solar = model === "solar-eclipse";
    const source = makeBody(byId.get(solar ? "sun" : "moon"), env, true);
    source.scale.setScalar(0.63);
    const mask = sphere(env, solar ? 0x010207 : 0x8a230b, 0.57);
    mask.position.z = 0.78;
    if (!solar) {
      mask.material.transparent = true;
      mask.material.opacity = 0.76;
    }
    mask.userData.tick = (t) => (mask.position.x = 0.92 * Math.sin(t * 0.35));
    group.add(source, mask);
  } else if (["merger", "waves", "lens", "kilonova"].includes(model)) {
    const lens = model === "lens";
    for (const s of lens ? [1] : [-1, 1]) {
      const m =
        model === "kilonova"
          ? sphere(env, 0xb2eaff, 0.12)
          : blackHole(env, false);
      if (model !== "kilonova") m.scale.setScalar(lens ? 0.76 : 0.27);
      m.userData.tick = (t) => {
        if (lens) return;
        const phase = (t * 0.15) % 1,
          a = phase * 18,
          d = 0.64 * Math.max(0, 1 - phase * 1.36);
        m.position.set(s * d * Math.cos(a), s * d * Math.sin(a), 0);
        m.visible = phase < 0.74 || s > 0;
      };
      group.add(m);
    }
    for (let i = 0; i < 9; i++) {
      const wave = hoop(
        1,
        model === "kilonova" ? 0xffb341 : 0x87d4ff,
        0.4,
        0.008,
      );
      wave.userData.tick = (t) => {
        const r = lens
          ? 0.68 + 0.035 * Math.sin(t + i)
          : (t * 0.45 + i / 9) % 1;
        wave.scale.setScalar(r);
        wave.material.opacity = lens ? 0.33 : 0.7 * (1 - r);
      };
      group.add(wave);
    }
  } else {
    const jet = ["hypernova", "grb", "frb"].includes(model);
    // Filamentary ejecta expand around a fading core. Keep the shock
    // slightly asymmetric and the bipolar jets aligned with the spin axis.
    const cloud = particles(51000, 24, (i, r, g) => {
      const a = tau * r(),
        y = r() * 2 - 1;
      const clumps = Math.sin(8 * a + 6 * y) + 0.37 * Math.sin(21 * a - y * 10);
      const radius = 0.82 + 0.08 * clumps + 0.12 * g();
      const d = Math.sqrt(1 - y * y) * radius;
      if (jet && i % 2)
        return [g() * 0.14 * y, y * 1.27, g() * 0.12 * y, 0.18, 0.53, 0.99];
      const b = 0.045 + r() ** 4 * 0.52;
      return [
        Math.cos(a) * d,
        y * radius * 0.92,
        Math.sin(a) * d,
        b,
        b * (model === "nova" ? 0.28 : 0.58),
        b * (jet ? 1.65 : 0.24),
      ];
    });
    const flare = glow([1, 0.84, 0.73], 1050);
    cloud.userData.tick = (t) => {
      const phase = (0.65 + t * (model === "frb" ? 0.91 : 0.23)) % 1;
      cloud.scale.setScalar(0.04 + phase);
      flare.material.uniforms.size.value = 1450 * Math.exp(-phase * 4) + 90;
    };
    group.add(cloud, flare);
    if (model === "nova")
      group.add(sphere(env, 0xff9955, 0.14).translateX(0.41));
  }
  return group;
}

export function study(item, env) {
  const m = item.model;
  if (item.category === "Cosmic Events") return event(m, env);
  if (item.category === "Exotic Objects") return exotic(m, env);
  if (["Space Missions", "Artificial Satellites"].includes(item.category))
    return craft(m);
  if (m === "star") return makeBody(item, env, true);
  if (m === "rings") return makeBody(byId.get("saturn"), env);
  if (["belt", "kuiper", "oort"].includes(m)) return debris(m);
  if (m === "comet") {
    const group = new T.Group(),
      head = world("rock", env);
    head.scale.setScalar(0.12);
    head.position.x = -0.73;
    group.add(
      head,
      particles(28000, 15, (i, r, g) => {
        const t = r(),
          ion = i % 2;
        return [
          -0.73 + 1.68 * t,
          0.19 * t + g() * t * (ion ? 0.06 : 0.24) - (ion ? 0 : 0.37 * t * t),
          g() * 0.2 * t,
          0.2 * (1 - t),
          0.25 * (1 - t),
          ion ? 0.53 : 0.18,
        ];
      }),
    );
    return group;
  }
  if (["system", "binary", "triple"].includes(m))
    return planetarySystem(m, env);
  if (["vela", "magnetar"].includes(m)) {
    const star = pulsar();
    if (m === "magnetar") {
      star.children[1].rotation.z = 1;
      star.children[0].material.color.set(0xffcd9b);
      star.add(glow([1, 0.27, 0.04], 770));
    }
    return star;
  }
  if (["quasar", "blazar", "disk", "active"].includes(m)) {
    const group = new T.Group();
    if (m === "active") group.add(population(m));
    const disk = particles(48000, 13, (i, r, g) => {
      const a = tau * r(),
        d = 0.1 + 0.89 * r(),
        b = 0.28 * (0.65 + 0.5 * Math.cos(d * 62));
      return [
        Math.cos(a) * d,
        g() * 0.025,
        Math.sin(a) * d,
        b,
        b * 0.62,
        b * 0.31,
      ];
    });
    group.add(disk, glow([1, 0.72, 0.46], 450));
    if (m !== "disk")
      group.add(
        particles(13000, 16, (i, r, g) => {
          const y = r() * 2 - 1;
          return [g() * 0.079 * y, y, g() * 0.06 * y, 0.26, 0.5, 0.94];
        }),
      );
    if (m === "blazar") group.rotation.x = 1.05;
    return group;
  }
  if (item.category === "Nebulae") return nebula(m);
  if (["Star Clusters", "Galaxies"].includes(item.category))
    return population(m);
  if (item.category === "Cosmic Structures") return structure(m);
  return world(m, env);
}
