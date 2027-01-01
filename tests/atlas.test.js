import test, { after } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import { createServer } from "vite";

// Load the same texture manifest as the browser, without needing a GPU.
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});
after(() => vite.close());
const { catalog, address, byId } = await vite.ssrLoadModule("/src/catalog.js");
const { categories, scales, scaleFor } =
  await vite.ssrLoadModule("/src/atlas.js");
const { mapURL } = await vite.ssrLoadModule("/src/scene/materials.js");
const { study } = await vite.ssrLoadModule("/src/scene/models.js");
const { buildSpace, frameSpace, advanceSpace, projectTargets, objectAt } =
  await vite.ssrLoadModule("/src/scene/space.js");
const env = {
  sphere: new T.SphereGeometry(1, 12, 8),
  smallSphere: new T.SphereGeometry(1, 8, 6),
  uniforms: {
    time: { value: 0 },
    skyEnabled: { value: 1 },
    lightDir: { value: new T.Vector3(1, 0, 0) },
  },
  load(id) {
    assert.ok(mapURL(id), "Missing texture " + id);
    return new T.Texture();
  },
};

test("catalog IDs, categories, context links and simulation labels", () => {
  assert.equal(catalog.length, byId.size);
  assert.equal(categories.length, 15);
  assert.deepEqual(
    new Set(catalog.map((item) => item.category)),
    new Set(categories),
  );
  for (const item of catalog) {
    if (item.host) assert.ok(byId.has(item.host), item.id);
    if (item.region) assert.ok(scaleFor(item.region), item.id);
    if (item.category === "Exotic Objects" || item.id === "oort")
      assert.equal(item.kind, "Hypothetical");
    if (item.category === "Cosmic Events")
      assert.equal(item.kind, "Simulated event");
  }
});

test("each outer view exposes the next level of our cosmic address", () => {
  assert.deepEqual(
    address.map((it) => it.id),
    [
      "earth",
      "system",
      "spur",
      "milky",
      "local",
      "virgo",
      "laniakea",
      "web",
      "universe",
    ],
  );
  const targets = [];
  const scene = buildSpace(env, targets);
  const target = (id) => targets.find((t) => t.item.id === id);
  for (const [i, scale] of scales.entries()) {
    assert.equal(frameSpace(scene, targets, scale.radius).id, scale.id);
    const inner = target(address[i].id);
    assert.ok(inner.mesh.visible, scale.id);
    if (i) assert.ok(inner.pin, scale.id);
  }
  const disk = target("milky");
  frameSpace(scene, targets, scaleFor("milky").radius);
  assert.ok(target("system").pin);
  assert.deepEqual(target("system").mesh.position, target("sun").mesh.position);
  assert.deepEqual(target("spur").mesh.position, target("sun").mesh.position);
  assert.deepEqual(disk.mesh.position, target("sgr").mesh.position);
  assert.ok(
    Math.abs(
      disk.mesh.position.distanceTo(target("sun").mesh.position) / disk.radius -
        0.52,
    ) < 1e-6,
  );
  const camera = new T.PerspectiveCamera(42, 1, 0.01, 1000);
  camera.position.set(scaleFor("milky").x, 160, 110);
  camera.lookAt(disk.mesh.position);
  camera.updateMatrixWorld();
  projectTargets(targets, camera, 800, 800);
  const { x, y } = target("system");
  assert.equal(objectAt(targets, x, y).item.id, "system");
  for (const time of [0, 1, 50, 500]) {
    advanceSpace(targets, time);
    for (const [moon, planet] of [
      ["europa", "jupiter"],
      ["titan", "saturn"],
      ["moon", "earth"],
    ]) {
      const satellite = target(moon);
      const distance = satellite.mesh.position.distanceTo(
        target(planet).mesh.position,
      );
      assert.ok(
        Math.abs(distance - Math.hypot(satellite.moonOrbit ?? 0.059, 0.01)) <
          1e-6,
        moon,
      );
    }
  }
});

test("all added close-ups build geometry and have finite animated transforms", () => {
  for (const item of catalog.filter(
    (item) => item.model && !scaleFor(item.id),
  )) {
    const root = study(item, env);
    assert.ok(
      new T.Box3().setFromObject(root).getSize(new T.Vector3()).length() > 0,
      item.id,
    );
    for (const time of [0.5, 50]) {
      root.traverse((node) => node.userData.tick?.(time));
      root.updateMatrixWorld();
      root.traverse((node) =>
        assert.ok(node.matrixWorld.elements.every(Number.isFinite), item.id),
      );
    }
  }
});

const { createFlight, encounter } = await vite.ssrLoadModule(
  "/src/scene/flight.js",
);

test("random flight follows moving targets, pauses and changes regions without repeating a stop", () => {
  const targets = [];
  buildSpace(env, targets);
  advanceSpace(targets, 0);
  const route = createFlight(targets, () => 0);
  const start = route.advance(0, 1.7);
  const position = start.focus.clone();
  const again = route.advance(0, 1.7);
  assert.equal(again.distance, start.distance);
  assert.ok(again.focus.equals(position));
  assert.notEqual(
    createFlight(targets, () => 0, start.target).advance(0, 1.7).target,
    start.target,
  );
  const visits = [start.target];
  const regions = new Set();
  for (let i = 1; i <= 900; i++) {
    advanceSpace(targets, i * 0.1);
    const state = route.advance(0.1, i % 2 === 0 ? 1.7 : 0.48);
    assert.ok(state.distance > 0);
    assert.ok(
      [state.yaw, state.pitch, state.distance, ...state.focus].every(
        Number.isFinite,
      ),
    );
    regions.add(state.region);
    if (state.target !== visits.at(-1)) visits.push(state.target);
    if (i % 140 === 40)
      assert.ok(state.focus.distanceTo(state.target.mesh.position) < 0.0001);
  }
  assert.ok(regions.size >= 2);
  assert.ok(visits.length >= 6);
  assert.equal(new Set(visits.slice(0, 6)).size, 6);
});

test("encounter information follows the most prominent visible body", () => {
  const near = { x: 480, y: 270, pixels: 53, visible: true };
  const distant = { ...near, pixels: 23 };
  const outOfView = { ...near, x: 1200, pixels: 125 };
  const hidden = { ...near, visible: false, pixels: 150 };
  const targets = [outOfView, hidden, distant, near];
  assert.equal(encounter(targets, 960, 600, distant), near);
  near.x = 30;
  assert.equal(encounter(targets, 960, 600, near), distant);
  distant.pixels = 2;
  assert.equal(encounter(targets, 960, 600), null);
});

const {
  constellations,
  stars,
  byCode,
  localFrame,
  aim,
  transit,
  horizontal,
  viewingAxes,
  direction,
} = await vite.ssrLoadModule("/src/sky/astronomy.js");

test("all 88 constellations have identified guide stars, boundaries and a finite Earth view", () => {
  assert.equal(constellations.length, 88);
  assert.equal(byCode.size, 88);
  assert.equal(byCode.get("Ser").boundaries.length, 2);
  for (const f of constellations) {
    assert.ok(
      f.keyStars.length >= 2 &&
        f.keyStars.every((s) => s.name && Number.isFinite(s.mag)),
      f.id,
    );
    assert.ok(f.boundaries.length && f.ids.every((id) => stars[id]), f.id);
    for (const lat of [-90, -30, 0, 45, 90]) {
      const site = { lat, lon: -78, time: Date.UTC(2026, 11, 13) };
      const frame = localFrame(site);
      const view = aim(f, frame);
      const { forward } = viewingAxes(frame, view.az, view.alt);
      assert.ok(forward.distanceTo(f.center) < 1e-7, f.id);
      assert.ok((f.radius * 360) / Math.PI < view.fov, f.id);
      const peak = transit(f, site);
      assert.ok(peak.time >= site.time && peak.time < site.time + 86400000);
      const alt = horizontal(
        f.center,
        localFrame({ ...site, time: peak.time }),
      ).alt;
      assert.ok(Math.abs(peak.altitude - alt) < 0.001, f.id);
    }
  }
});

test("the zenith, east and north pole agree with the Greenwich J2000 reference", () => {
  const frame = localFrame({ lat: 30, lon: 0, time: Date.UTC(2000, 0, 1, 12) });
  assert.ok(horizontal(direction(280.46061837, 30), frame).alt > 89.999);
  const east = horizontal(direction(10.46061837, 0), frame);
  assert.ok(Math.abs(east.alt) < 0.0001 && Math.abs(east.az - 90) < 0.0001);
  assert.ok(Math.abs(horizontal(direction(0, 90), frame).alt - 30) < 0.0001);
  assert.ok(viewingAxes(frame, 180, 90).right.dot(frame.east) < -0.999);
});

const { nearEarth, layers, obscured } = await vite.ssrLoadModule(
  "/src/scene/nearEarth.js",
);
test("near-Earth layers follow the clock, respect occlusion and only pick enabled markers", () => {
  const camera = new T.PerspectiveCamera(38, 1, 0.001, 800);
  camera.position.setFromSphericalCoords(5, Math.PI / 2 - 0.32, 0);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  assert.ok(obscured(camera.position, new T.Vector3(0, 0, -1.12)));
  assert.ok(!obscured(camera.position, new T.Vector3(0, 0, 1.12)));
  assert.ok(!obscured(camera.position, new T.Vector3(1.14, 0, 0)));

  const earth = byId.get("earth");
  const scene = nearEarth(earth.tilt);
  for (const [i, layer] of layers.entries()) {
    const update = (t, enabled) =>
      scene.update(t, { [layer.id]: enabled }, camera, 800, 800, 1);
    update(0, true);
    const points = scene.group.children.filter((child) => child.isPoints)[i];
    const attr = points.geometry.attributes.position;
    const start = attr.array.slice();
    let hit;
    for (let j = 0; j < attr.count; j++) {
      const pos = new T.Vector3().fromBufferAttribute(attr, j);
      assert.ok(pos.length() > 1 && pos.length() < 1.18);
      if (obscured(camera.position, pos)) continue;
      pos.project(camera);
      const args = [(1 + pos.x) * 400, (1 - pos.y) * 400];
      if (scene.hit(...args)) {
        hit = args;
        break;
      }
    }
    assert.ok(hit, layer.id);
    assert.equal(scene.hit(...hit).item.id, layer.id);
    update(0, false);
    assert.equal(scene.hit(...hit), undefined);
    assert.ok(!points.visible);
    update(1, true);
    assert.notDeepEqual(attr.array, start);
    update(0, true);
    assert.deepEqual(attr.array, start);
  }
});

test("Starlink is searchable and follows Earth in the Solar System", () => {
  const targets = [];
  buildSpace(env, targets);
  const satellite = targets.find((t) => t.item.id === "starlink");
  assert.equal(satellite.item.host, "earth");
  assert.equal(
    satellite.parent,
    targets.find((t) => t.item.id === "earth").mesh,
  );
  for (const t of [0, 100]) {
    advanceSpace(targets, t);
    assert.ok(
      satellite.mesh.position.distanceTo(satellite.parent.position) < 0.05,
    );
  }
});

const { countryMap, unpackPaths } = await vite.ssrLoadModule(
  "/src/geography/countryMap.js",
);
const { earthPoint } = await vite.ssrLoadModule("/src/geography/earthPoint.js");
const { default: capitals } = await vite.ssrLoadModule(
  "/src/geography/capitals.json",
);
const { default: outlines } = await vite.ssrLoadModule(
  "/src/geography/outlines.json",
);

test("country coordinates follow the globe's latitude and longitude convention", () => {
  assert.ok(earthPoint(0, 0).equals(new T.Vector3(1, 0, 0)));
  assert.ok(earthPoint(0, 90).z < -0.999);
  assert.ok(earthPoint(90, 0).y > 0.999);
  assert.ok(capitals.length >= 195);
  for (const [name, country, lat, lon] of capitals) {
    assert.ok(name && country && Math.abs(lat) <= 90 && Math.abs(lon) <= 180);
  }
  for (const lines of outlines) {
    assert.ok(lines.length > 0);
    for (const points of unpackPaths(lines)) {
      for (let i = 1; i < points.length; i++) {
        assert.ok(Math.abs(points[i].length() - 1) < 1e-8);
        assert.ok(points[i].angleTo(points[i - 1]) < 0.013);
      }
    }
  }
});

function mapHarness(createMap, lat, lon) {
  const camera = new T.PerspectiveCamera(38, 1, 0.001, 800);
  camera.position.copy(earthPoint(lat, lon)).multiplyScalar(5);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const text = [];
  let segments = 0;
  const noop = () => {};
  const ctx = {
    setTransform: noop,
    clearRect: noop,
    beginPath: noop,
    moveTo: noop,
    lineTo() {
      segments++;
    },
    stroke: noop,
    fill: noop,
    arc: noop,
    roundRect: noop,
    strokeText: noop,
    measureText: () => ({ width: 40 }),
    fillText(value) {
      text.push(value);
    },
  };
  const map = createMap(noop);
  const rotation = new T.Quaternion();
  function draw(options) {
    text.length = segments = 0;
    map.draw(
      { getContext: () => ctx },
      options,
      rotation,
      camera,
      1000,
      1000,
      1,
    );
  }
  return {
    map,
    draw,
    rotation,
    text,
    get segments() {
      return segments;
    },
  };
}

test("capital selection follows rotation, hides the far side, and works independently of outlines", () => {
  const [, , lat, lon] = capitals.find(([name]) => name === "Riyadh");
  const harness = mapHarness(countryMap, lat, lon);
  const { map, draw, rotation, text } = harness;
  draw({ countryCapital: true });
  assert.equal(harness.segments, 0);
  assert.ok(map.pick(500, 500, true));
  draw({ countryCapital: true });
  assert.deepEqual(text, ["Riyadh · Saudi Arabia"]);
  rotation.setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI);
  draw({ countryCapital: true, countryBoundary: true });
  assert.ok(harness.segments > 0);
  assert.deepEqual(text, []);
  rotation.identity();
  draw({ countryBoundary: true });
  assert.ok(harness.segments > 0);
  assert.equal(map.pick(500, 500, true), false);
});

const { moonMap } = await vite.ssrLoadModule("/src/geography/moonMap.js");

test("lunar markers track both hemispheres and remain selectable without labels", () => {
  for (const [lat, lon, details] of [
    [0.67416, 23.47314, "Apollo 11 · Landed 20 Jul 1969"],
    [-43.2958, -11.2153, "Tycho · Crater · 85 km"],
    [-20.3789, 128.9715, "Tsiolkovskiy · Crater · 184 km"],
  ]) {
    const { map, draw, rotation, text } = mapHarness(moonMap, lat, lon);
    const options = { moonLandmarks: true, labels: false };
    draw({ countryCapital: true });
    assert.equal(map.pick(500, 500, true), false);
    draw(options);
    assert.deepEqual(text, []);
    assert.ok(map.pick(500, 500, true));
    draw(options);
    assert.deepEqual(text, [details]);
    rotation.setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI);
    draw(options);
    assert.deepEqual(text, []);
    rotation.identity();
    draw(options);
    assert.deepEqual(text, [details]);
    draw({ moonLandmarks: false });
    assert.equal(map.pick(500, 500, true), false);
  }
});

const { observedSky } = await vite.ssrLoadModule("/src/scene/observedSky.js");
const { guideStars, skyObjects } = await vite.ssrLoadModule(
  "/src/sky/guideStars.js",
);
const { skyPosition } = await vite.ssrLoadModule("/src/scene/ephemeris.js");

function motionScene(ar) {
  const ui = {};
  const look = {
    ar,
    ready: true,
    time: Date.UTC(2026, 11, 26, 18),
    site: { lat: 25, lon: 48 },
    videoSize: [720, 1280],
    lens: 67,
    initialView() {},
    aim(camera) {
      camera.lookAt(this.direction);
    },
    direction: skyPosition(0, 25),
  };
  const scene = observedSky(env, look, (patch) => Object.assign(ui, patch), {});
  const labels = {
    children: skyObjects.map(() => ({ hidden: true, style: {} })),
  };
  function draw() {
    scene.draw({ render() {} }, 390, 844, labels, {
      stars: true,
      constellations: true,
    });
  }
  draw();
  return { look, ui, labels, targets: scene.targets, draw };
}

test("Virtual Mode centers constellation stars on their dome positions and picks the matching label", () => {
  const { look, ui, targets, draw, labels } = motionScene(false);
  assert.equal(new Set(skyObjects.map((o) => o.id)).size, skyObjects.length);
  assert.deepEqual(
    ui.positions.map((p) => p.id),
    skyObjects.map((o) => o.id),
  );
  const frame = localFrame({ ...look.site, time: look.time });
  for (const item of guideStars) {
    const p = ui.positions.find((p) => p.id === item.id);
    const figure = constellations.find((f) => f.name === item.constellation);
    const star = figure.ids
      .map((i) => stars[i])
      .find((s) => s.name.toLowerCase() === item.id);
    const { az, alt } = horizontal(star.point, frame);
    // The chart uses approximate sidereal time, the dome includes precession.
    assert.ok(p.direction.angleTo(skyPosition(az, alt)) < 0.01, item.name);
    assert.equal(item.magnitude, star.mag);
  }
  for (const [id, name] of [
    ["capella", "Auriga"],
    ["polaris", "Ursa Minor"],
    ["sirius", "Canis Major"],
  ]) {
    const p = ui.positions.find((p) => p.id === id);
    assert.equal(p.item.constellation, name);
    look.direction = skyPosition(p.azimuth, p.altitude);
    draw();
    const hit = objectAt(targets, 195, 422, true);
    assert.equal(hit.item, p.item);
    assert.equal(labels.children[hit.index].hidden, false);
    assert.equal(skyObjects[hit.index], p.item);
  }
});

test("AR places the North Star near true north and hides it below the southern horizon", () => {
  const { look, ui, targets, labels, draw } = motionScene(true);
  const polaris = targets.find((t) => t.item.id === "polaris");
  assert.match(polaris.item.name, /North Star/);
  assert.ok(Math.abs(polaris.altitude - look.site.lat) < 1);
  assert.equal(objectAt(targets, 195, 422, true), polaris);
  assert.equal(labels.children[polaris.index].hidden, false);
  const capella = () => ui.positions.find((p) => p.id === "capella");
  assert.ok(capella().altitude > 0);
  look.direction = capella().direction;
  draw();
  assert.equal(objectAt(targets, 195, 422, true).item.id, "capella");
  look.time += 3600000;
  draw();
  assert.ok(capella().direction.angleTo(look.direction) > 0.1);
  look.site = { lat: -25, lon: 48 };
  look.direction = skyPosition(0, -25);
  draw();
  assert.ok(polaris.altitude < 0 && polaris.depth > 0);
  assert.equal(polaris.visible, false);
  assert.equal(polaris.mesh.visible, false);
  assert.equal(labels.children[polaris.index].hidden, true);
  assert.notEqual(objectAt(targets, 195, 422, true), polaris);
});

test("Moon guidance follows the active sky camera, then restores its label when stopped", () => {
  for (const ar of [true, false]) {
    const { look, ui, targets, labels, draw } = motionScene(ar);
    const moon = targets.find((t) => t.item.id === "moon");
    const p = ui.positions.find((p) => p.id === "moon");
    assert.ok(p.altitude > 0);
    let cue;
    look.guide = {
      id: "moon",
      report: (next) => {
        cue = next;
      },
    };
    look.direction = p.direction.clone().negate();
    draw();
    assert.equal(cue.degrees, 180);
    assert.equal(cue.found, false);
    assert.ok(cue.horizontal);
    look.direction = p.direction;
    draw();
    assert.equal(cue.found, true);
    assert.equal(labels.children[moon.index].hidden, true);
    look.guide = null;
    draw();
    assert.equal(labels.children[moon.index].hidden, false);
  }
});

const { cameraProjection, cameraBearing } =
  await vite.ssrLoadModule("/src/sky/camera.js");
const { drawSky, hitTest } = await vite.ssrLoadModule("/src/sky/chart.js");

test("the constellation camera matches the lens center, screen roll and horizon", () => {
  const frame = localFrame({
    lat: 25,
    lon: 48,
    time: Date.UTC(2026, 11, 26, 18),
  });
  const pose = new T.Quaternion().setFromAxisAngle(
    new T.Vector3(1, 0, 0),
    Math.PI / 6,
  );
  const camera = { quaternion: pose, videoSize: [720, 1280], lens: 67 };
  const { forward, right, top } = viewingAxes(frame, 0, 30);
  const { project, axes } = cameraProjection(frame, camera, 390, 844);
  const center = project(forward);
  assert.ok(Math.abs(center.x - 195) < 1e-6 && Math.abs(center.y - 422) < 1e-6);
  const east = forward.clone().addScaledVector(right, 0.1).normalize();
  assert.ok(project(east).x > 195);
  assert.ok(
    project(forward.clone().addScaledVector(top, 0.1).normalize()).y < 422,
  );
  assert.equal(project(viewingAxes(frame, 0, -1).forward), null);
  assert.equal(project(viewingAxes(frame, 180, 10).forward), null);
  assert.ok(
    Math.abs(cameraBearing({ center: east }, frame, axes).turn - 90) < 1e-6,
  );
  pose.multiply(
    new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI / 2),
  );
  const landscape = cameraProjection(frame, camera, 844, 390);
  assert.ok(landscape.project(east).y > 195);
  assert.ok(Math.abs(landscape.project(forward).x - 422) < 1e-6);
  for (const f of constellations) {
    const cue = cameraBearing(f, frame, axes);
    if (cue)
      assert.ok(
        Number.isFinite(cue.angle) && Number.isFinite(cue.turn),
        f.name,
      );
    else
      assert.ok(
        f.ids.every((i) => stars[i].point.dot(frame.up) < 0),
        f.name,
      );
  }
});

test("the sky canvas reuses glow textures, keeps the horizon bounded and clears the camera overlay", (t) => {
  const frame = localFrame({
    lat: 25,
    lon: 48,
    time: Date.UTC(2026, 11, 26, 18),
  });
  const selected = byCode.get("Ori");
  const layers = { lines: true, names: true, bounds: true, details: true };
  let gradients = 0,
    clears = 0;
  const ctx = {
    setTransform() {},
    beginPath() {},
    stroke() {},
    fill() {},
    moveTo() {},
    rect() {},
    drawImage() {},
    fillRect() {},
    fillText() {},
    strokeText() {},
    setLineDash() {},
    measureText(name) {
      return { width: name.length * 6 };
    },
    lineTo(x, y) {
      assert.ok(Number.isFinite(x + y));
    },
    arc(x, y, r) {
      assert.ok(Number.isFinite(x + y + r) && r <= 4 * 1280);
    },
    clearRect() {
      clears++;
    },
    createRadialGradient() {
      gradients++;
      return { addColorStop() {} };
    },
  };
  const canvas = {
    clientWidth: 1280,
    clientHeight: 720,
    getContext: () => ctx,
  };
  globalThis.window = { devicePixelRatio: 3 };
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
  });
  const view = aim(selected, frame);
  const hits = drawSky(canvas, frame, view, selected, layers);
  assert.ok(canvas.width * canvas.height <= 4005000);
  const hit = hits.find(({ figure }) => figure === selected);
  assert.equal(hitTest(hits, hit.a.x, hit.a.y), selected);
  assert.ok(gradients <= 6);
  const before = gradients;
  drawSky(canvas, frame, view, selected, layers);
  assert.equal(gradients - before, 1);
  for (const alt of [0, 0.01, -0.01, 90, -90])
    drawSky(canvas, frame, { ...view, alt, fov: 8 }, selected, layers);
  const lens = cameraProjection(
    frame,
    { quaternion: new T.Quaternion(), videoSize: [1280, 720], lens: 67 },
    1280,
    720,
  );
  const count = gradients;
  drawSky(canvas, frame, view, selected, layers, lens);
  assert.deepEqual(drawSky(canvas, frame, view, selected, {}, lens), []);
  assert.equal(clears, 2);
  assert.equal(gradients, count);
});
