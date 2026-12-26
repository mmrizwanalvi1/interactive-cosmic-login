import * as T from "three";
import { scales, scaleFor, scaleAt } from "../atlas";
import { particles, structure, debris, diskGalaxy } from "./structures";
import { catalog, planets, byId } from "../catalog";
import { makeBody } from "./materials";
import { blackHole, points, pulsar } from "./deepSpace";

export const overview = catalog.find((item) => item.id === "system");
export const mapPitch = 1.04;

// Layout in the default camera's right/up/depth axes. Distances and sizes
// are compressed for travel. These are display coordinates, not ephemerides.
const layout = {
  sirius: [-3, 1.9, 0.7, 0.11],
  vega: [4.3, 1.1, -1.1, 0.13],
  canopus: [2.9, -2.3, 0.6, 0.14],
  arcturus: [-3.6, -1.9, -0.5, 0.18],
  capella: [-1.6, 4.8, -2, 0.14],
  rigel: [-6.5, 0.3, 2.5, 0.18],
  procyon: [6.5, -1.2, 3, 0.09],
  betelgeuse: [6.5, 3.4, -2.9, 0.26],
  altair: [0.4, -4.8, -2.8, 0.1],
  aldebaran: [-7.8, -4.3, -3, 0.19],
  antares: [-9.6, 4, 1.9, 0.21],
  spica: [4.1, -5.3, 1.9, 0.09],
  pollux: [9, -4, 0.8, 0.17],
  fomalhaut: [-3, -5.6, 2, 0.11],
};

export function buildSpace(env, targets) {
  const group = new T.Group();
  function add(item, mesh, radius, region = "system") {
    mesh.scale.setScalar(radius);
    group.add(mesh);
    const target = {
      mesh,
      item,
      radius,
      region: scales.findIndex((s) => s.id === region),
    };
    targets.push(target);
    return target;
  }
  const sun = catalog.find((o) => o.id === "sun");
  add(sun, makeBody(sun, env, true), 0.088);
  planets.forEach((item, i) => {
    const orbit = 0.16 + i * 0.115;
    const points = Array.from({ length: 192 }, (_, j) => {
      const a = (j * Math.PI) / 96;
      return new T.Vector3(orbit * Math.cos(a), 0, orbit * Math.sin(a));
    });
    group.add(
      new T.LineLoop(
        new T.BufferGeometry().setFromPoints(points),
        new T.LineBasicMaterial({
          color: 0x8cbbdf,
          transparent: true,
          opacity: 0.29,
        }),
      ),
    );
    const mesh = makeBody(item, env, item.id !== "earth");
    if (item.id === "earth") {
      mesh.rotation.order = "ZYX";
      mesh.rotation.y = -2.17;
    }
    const light = { value: new T.Vector3() };
    mesh.traverse((part) => {
      part.material.uniforms.lightDir = light;
    });
    mesh.rotation.z = -T.MathUtils.degToRad(item.tilt);
    const t = add(item, mesh, item.size * 0.046);
    t.orbit = orbit;
    t.phase = [0.46, 2.8, 5.37, 4.48, 3.6, 1.12, 2.52, 5.84][i];
  });
  const moon = catalog.find((o) => o.id === "moon");
  const satellite = add(moon, makeBody(moon, env, true), 0.0075);
  satellite.parent = targets.find((t) => t.item.id === "earth").mesh;
  satellite.mesh.material.uniforms.lightDir = { value: new T.Vector3() };

  // Solar companions use the same orbital clock as their parent planets.
  for (const [id, host, d, scale, rate] of [
    ["europa", "jupiter", 0.087, 0.011, 0.26],
    ["titan", "saturn", 0.127, 0.013, 0.17],
    ["starlink", "earth", 0.039, 0.0016, 0.59],
    ["iss", "earth", 0.035, 0.002, 0.72],
    ["webb", "earth", 0.079, 0.003, 0.14],
    ["hubble", "earth", 0.042, 0.002, 0.49],
    ["cassini", "saturn", 0.141, 0.004, 0.21],
  ]) {
    const t = add(byId.get(id), sphereMarker(0xd2dcf3), scale);
    t.parent = targets.find((other) => other.item.id === host).mesh;
    t.moonOrbit = d;
    t.rate = rate;
  }
  for (const [id, orbit, phase, radius] of [
    ["pluto", 1.18, 3.45, 0.016],
    ["ceres", 0.57, 1.47, 0.009],
    ["vesta", 0.554, 3.09, 0.007],
    ["halley", 1.21, 0.12, 0.01],
  ]) {
    const t = add(byId.get(id), sphereMarker(0xe7ceb7), radius);
    t.orbit = orbit;
    t.phase = phase;
  }
  for (const [id, radius] of [
    ["belt", 0.64],
    ["kuiper", 1.38],
    ["oort", 2.8],
  ]) {
    const cloud = debris(id, true);
    cloud.scale.setScalar(radius);
    cloud.userData.range = id === "oort" ? [1.45, 3.5] : [0.19, 3.3];
    group.add(cloud);
  }
  // All coordinates share one origin at the Sun. The disk's center is offset
  // from it by 52% of the galactic radius. The nearby stars occupy its spur.
  for (const [id, data] of Object.entries(layout)) {
    const [x, y, z, r] = data;
    const mesh = makeBody(byId.get(id), env, true);
    mesh.position.set(x, z * 0.31, -y);
    add(byId.get(id), mesh, r, "spur");
  }
  for (const [id, x, y, z, r] of [
    ["sgr", scaleFor("milky").x, 0, 0, 2.55],
    ["hole", 1350, 18, 90, 18],
    ["andromeda", -395, 12, 105, 82],
    ["pulsar", -6, 2, -18, 1.4],
  ]) {
    const mesh =
      id === "pulsar"
        ? pulsar()
        : id === "andromeda"
          ? diskGalaxy(2, true)
          : blackHole(env, id === "sgr");
    mesh.position.set(x, y, z);
    if (id === "andromeda") mesh.rotation.x = -0.6;
    add(
      byId.get(id),
      mesh,
      r,
      id === "hole" ? "virgo" : id === "andromeda" ? "local" : "milky",
    );
  }
  // Extended structures are visible at their own scale and in their parent's
  // view. Their pick targets shrink to navigable pins in the containing view.
  for (const [i, scale] of scales.entries()) {
    let mesh;
    switch (scale.id) {
      case "system":
        mesh = sphereMarker(0x8edfff);
        break;
      case "spur": {
        mesh = new T.Group();
        // The disk already contains this branch. Use the denser stellar
        // population only at the local scale.
        mesh.add(
          particles(36000, 17, (n, r, g) => {
            const z = r() * 2 - 1;
            const intensity = (0.012 + 0.43 * r() ** 6) * (1 - z * z);
            return [
              0.26 * z - 0.08 * z * z + g() * 0.24,
              0.095 * g(),
              z,
              intensity * (n % 9 === 0 ? 1.8 : 0.55),
              intensity * 0.85,
              intensity * 1.5,
            ];
          }),
        );
        break;
      }
      case "milky":
        mesh = diskGalaxy();
        break;
      default:
        mesh = structure(byId.get(scale.id).model);
    }
    mesh.position.x = scale.x;
    const t = add(
      byId.get(scale.id),
      mesh,
      scale.id === "system" ? 0.083 : scale.radius,
      scale.id,
    );
    t.level = i;
  }

  // Small map symbols keep catalog navigation lightweight. Full meshes
  // and animation are built only when a destination is opened.
  const spots = {
    voyager: [1.79, 0.14, -0.27],
    meteoroid: [-0.29, 0, -0.41],
    proxima: [-1.77, 0.24, 1.6],
    proximab: [-1.96, 0.25, 1.62],
    alpha: [-2.2, 0.19, 1.86],
    siriusb: [-3.33, 0.16, -1.78],
    binary: [-3.25, 0.27, -2.27],
    lmc: [43, -25, 70],
    draco: [-63, 43, -130],
    cluster: [1480, 0, 195],
    m87: [1350, 18, 90],
    whirlpool: [-885, 42, -172],
    ngc5866: [646, 30, -1103],
    centaurus: [-571, -72, 682],
    antennae: [1293, 0, 1440],
    cartwheel: [-7602, 211, 11500],
    blazar: [22570, 100, 12030],
    quasar: [-21500, 110, -8700],
    filament: [-12000, -2200, -16900],
    wall: [26800, 92, -19020],
    void: [6940, 110, 26500],
  };
  let angle = 0;
  for (const item of catalog) {
    if (
      !item.region ||
      targets.some((t) => t.item === item) ||
      ["belt", "oort", "kuiper", "rings", "crab"].includes(item.id)
    )
      continue;
    const scale = scaleFor(item.region);
    const [x, y, z] = spots[item.id] || [
      scale.x + Math.cos(angle) * scale.radius * 0.68,
      Math.sin(angle * 3) * scale.radius * 0.05,
      Math.sin(angle) * scale.radius * 0.66,
    ];
    angle += 2.39996;
    const r =
      scale.radius *
      (item.region === "system"
        ? 0.007
        : item.region === "spur"
          ? 0.011
          : item.region === "milky"
            ? 0.011
            : 0.019);
    const mesh = sphereMarker(
      item.color || (item.category === "Nebulae" ? 0xffaccf : 0xa4d6ff),
    );
    mesh.position.set(x, y, z);
    mesh.add(points([0, 0, 0], [0.42, 0.62, 1], 3100));
    add(item, mesh, r, item.region);
  }
  return group;
}

function sphereMarker(color) {
  return new T.Mesh(
    new T.SphereGeometry(1, 12, 8),
    new T.MeshBasicMaterial({ color }),
  );
}

export function frameSpace(group, targets, radius) {
  const level = scales.indexOf(scaleAt(radius));
  for (const child of group.children) {
    if (child.isLineLoop) child.visible = level === 0;
    if (child.userData.range) {
      const [lo, hi] = child.userData.range;
      child.visible = radius >= lo && radius <= hi;
    }
  }
  for (const t of targets) {
    if (t.level != null) {
      const delta = level - t.level;
      t.mesh.visible =
        delta === 0 || delta === 1 || (level === 2 && t.level === 0);
      t.pin = delta === 1 || (level === 2 && t.level === 0);
      if (t.level === 0) t.mesh.visible = t.pin;
      if (t.item.id === "spur") t.mesh.children[0].visible = delta === 0;
    } else {
      t.mesh.visible = level === t.region;
      // M87* is embedded in the host galaxy and accessed from its close-up.
      if (t.item.id === "hole") t.mesh.visible = false;
    }
  }
  return scales[level];
}
export function advanceSpace(targets, time) {
  for (const {
    mesh,
    orbit,
    phase,
    parent,
    item,
    moonOrbit = 0.059,
    rate = 0.22,
  } of targets) {
    if (orbit) {
      const a = phase + (time * 0.024) / orbit ** 1.5;
      mesh.position.set(orbit * Math.cos(a), 0, orbit * Math.sin(a));
    } else if (parent) {
      mesh.position
        .set(
          moonOrbit * Math.cos(time * rate),
          0.01,
          moonOrbit * Math.sin(time * rate),
        )
        .add(parent.position);
    } else if (item.id === "pulsar") mesh.rotation.y = time * 0.95;
    if ((orbit || parent) && mesh.material.uniforms)
      mesh.material.uniforms.lightDir.value
        .copy(mesh.position)
        .normalize()
        .negate();
  }
}

// Project each catalog object once per frame for both labels and picking.
// A minimum hit radius keeps small, distant bodies selectable.
const projected = new T.Vector3();
export function projectTargets(targets, camera, w, h) {
  const focal = (h * camera.projectionMatrix.elements[5]) / 2;
  for (const t of targets) {
    projected.copy(t.mesh.position).applyMatrix4(camera.matrixWorldInverse);
    t.depth = -projected.z;
    projected.applyMatrix4(camera.projectionMatrix);
    t.x = ((projected.x + 1) * w) / 2;
    t.y = ((1 - projected.y) * h) / 2;
    if (t.level != null) {
      t.visible = t.pin && t.mesh.visible && t.depth > 0 && projected.z <= 1;
      t.pixels = t.item.id === "system" ? 6 : 10;
      continue;
    }
    const radius = t.radius / t.depth;
    t.pixels =
      (focal * radius) / Math.sqrt(Math.max(0.001, 1 - radius * radius));
    t.visible = t.mesh.visible && t.depth > t.radius && projected.z <= 1;
  }
}

export function objectAt(targets, x, y, touch = false) {
  let closest,
    near = Infinity,
    padding = touch ? 21 : 12;
  for (const t of targets) {
    if (
      !t.visible ||
      (t.pin &&
        t.item.id === "spur" &&
        targets.some((a) => a.pin && a.item.id === "system"))
    )
      continue;
    const dx = x - t.x,
      dy = y - t.y;
    const d = Math.hypot(dx, dy);
    let inside = d <= t.pixels;
    if (t.item.blackHole)
      inside =
        d < t.pixels * 0.83 ||
        (Math.abs(dx) < t.pixels * 1.85 && Math.abs(dy) < t.pixels * 0.18);
    if (t.item.id === "saturn")
      inside ||=
        Math.hypot(0.89 * dx + 0.45 * dy, (-0.45 * dx + 0.89 * dy) * 3) <
        2.32 * t.pixels;
    if (inside && t.depth < near) {
      closest = t;
      near = t.depth;
    } else if (near === Infinity && d < padding) {
      closest = t;
      padding = d;
    }
  }
  return closest;
}

export function drawLabels(
  targets,
  container,
  w,
  h,
  flying = false,
  look = false,
) {
  const occupied = [];
  // Match the responsive address rail and the right-side toolbar.
  const rail = w > 950 && h > 680 ? Math.min(76, w * 0.033) + 213 : 0;
  const underPanel = (x, y, half) => {
    if (!flying)
      return rail && x - half < rail && Math.abs(y - h * 0.46) < h * 0.24 + 55;
    if (w < 800 && h > w) return y > h * 0.95 - 289;
    return (
      x - half <
        Math.max(16, w * 0.033) + T.MathUtils.clamp(w * 0.21, 222, 330) &&
      Math.abs(y - h * 0.45) < 130
    );
  };
  const underControls = (x, y, half) =>
    !look &&
    (underPanel(x, y, half) ||
      (x + half > w - Math.max(26, w * 0.033) - 52 &&
        Math.abs(y - h * 0.46) < 160));
  // Reserve the address pins first, including the connecting lines.
  for (const t of targets) {
    if (t.pin && t.visible) {
      for (const dy of [-16, 2, 21, t.item.id === "spur" ? -57 : 42]) {
        occupied.push({ x: t.x + 20, y: t.y + dy, half: 62 });
      }
    }
  }
  for (const t of targets) {
    const label = container.children[t.index];
    if (!label) continue;
    if (t.pin && t.visible) {
      const upper = t.item.id === "spur";
      label.hidden =
        t.x < 0 ||
        t.x > w ||
        t.y < 66 ||
        t.y > h * 0.8 ||
        underControls(t.x + 28, t.y + (upper ? -55 : 45), 61);
      label.className = upper ? "map-pin upper" : "map-pin";
      label.style.transform = `translate3d(${t.x}px,${t.y}px,0)`;
      occupied.push({ x: t.x, y: t.y + (upper ? -55 : 42), half: 78 });
      continue;
    }
    if (label.className) label.className = "";
    const half = t.item.name.length * (w < 800 ? 2.8 : 3.4) + 9;
    let x = T.MathUtils.clamp(t.x, half, w - half);
    let y;
    const detailed =
      t.region !== 2 ||
      ["sgr", "omega", "ring", "vela", "orion", "eagle"].includes(t.item.id) ||
      t.pixels > 8;
    if (detailed && t.visible && t.pixels >= 1.3 && t.x >= 0 && t.x <= w) {
      // Try both sides rather than obscuring an adjacent planet or its name.
      const gap = t.pixels * (t.item.id === "saturn" ? 1.55 : 1) + 5;
      const fits = (x, top) =>
        x >= half &&
        x <= w - half &&
        top > 70 &&
        top < (look ? h - 106 : h * 0.8) &&
        !underControls(x, top, half) &&
        !(top < (look ? 100 : 135) && Math.abs(x - w / 2) < 148) &&
        !occupied.some(
          (box) =>
            Math.abs(box.y - top) < 22 && Math.abs(box.x - x) < half + box.half,
        ) &&
        !targets.some(
          (other) =>
            other !== t &&
            other.visible &&
            Math.hypot(
              Math.max(0, Math.abs(other.x - x) - half * 0.7),
              other.y - top - 10,
            ) <
              other.pixels + 7,
        );
      y = [t.y + gap, t.y - gap - 20].find((top) => fits(x, top));
      if (look && y === undefined) {
        const offset = half + gap + 4;
        const side = [t.x - offset, t.x + offset].find((left) =>
          fits(left, t.y - 10),
        );
        if (side !== undefined) {
          x = side;
          y = t.y - 10;
        }
      }
    }
    if (label.hidden !== (y === undefined)) label.hidden = y === undefined;
    if (y !== undefined) {
      label.style.transform = `translate3d(${x}px,${y}px,0) translateX(-50%)`;
      occupied.push({ x, y, half });
    }
  }
}
