import * as T from "three";
import { solarLook } from "./solarLook";
import { earthPoint } from "../geography/earthPoint";
import { nearEarth } from "./nearEarth";
import { skyDome } from "../sky/dome";
import { scales, scaleFor, scaleAt } from "../atlas";
import { createFlight, encounter } from "./flight";
import { study } from "./models";
import { catalog } from "../catalog";
import { textureCache, background, makeBody } from "./materials";
import { blackHole, pulsar, starfield } from "./deepSpace";

import { diskGalaxy } from "./structures";
import {
  frameSpace,
  overview,
  mapPitch,
  buildSpace,
  advanceSpace,
  projectTargets,
  objectAt,
  drawLabels,
} from "./space";

const { clamp, degToRad, radToDeg, lerp } = T.MathUtils;
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));

export function createViewer(
  canvas,
  {
    select,
    label,
    mapLabels,
    earthLabels,
    mapOverlay,
    onMapError,
    tooltip,
    location,
    exitSurface,
    onScale,
    onEncounter,
    onFlightEnd,
    onInspect,
    video,
    readout,
  },
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(38, 1, 0.001, 800);
  let look, observed;
  const textures = textureCache(() => {
    dirty = true;
  });
  const uniforms = {
    lightDir: { value: new T.Vector3(-0.89, 0.46, 0.24).normalize() },
    skyEnabled: { value: 1 },
    time: { value: 0 },
    atmosphere: { value: 1 },
    cloudCover: { value: 1 },
    daylight: { value: 0 },
    lights: { value: 1 },
  };
  const env = {
    uniforms,
    load: textures.load,
    sphere: new T.SphereGeometry(1, 192, 128),
    smallSphere: new T.SphereGeometry(1, 96, 64),
  };
  const sky = new T.Mesh(env.smallSphere, background(env.load));
  sky.scale.setScalar(680);
  const stars = starfield();
  let dome,
    suspended = false;
  scene.add(sky, stars);
  const ray = new T.Raycaster();
  const pointers = new Map();
  const events = new AbortController();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let terrainGeometry, terrainMap;
  let active,
    subject,
    moon,
    lowOrbit,
    settings = {},
    surface = false,
    running = !reduced,
    speed = 1,
    auto = true;
  let yaw, pitch, distance, toYaw, toPitch, toDistance, homeDistance;
  let lastTime = 0,
    elapsed = 0,
    frame,
    lastCoords = "";
  let start,
    pinch,
    moved,
    dirty = true,
    viewWidth,
    viewHeight;
  // Load only the data for the requested body. A late import must not
  // replace another body's markers if the user switches views meanwhile.
  const maps = new Map();
  const loadingMaps = new Set();
  async function loadMap(id) {
    if (maps.has(id) || loadingMaps.has(id)) return;
    loadingMaps.add(id);
    try {
      const createMap =
        id === "moon"
          ? (await import("../geography/moonMap")).moonMap
          : (await import("../geography/countryMap")).countryMap;
      if (events.signal.aborted) return;
      maps.set(
        id,
        createMap(() => {
          dirty = true;
        }),
      );
      dirty = true;
    } catch (error) {
      console.error(error);
      if (!events.signal.aborted) onMapError(id);
    } finally {
      loadingMaps.delete(id);
    }
  }
  const targets = [];
  const tmp = new T.Vector3();
  const focus = new T.Vector3(),
    goal = new T.Vector3();
  const held = new Set();
  let entry,
    tracking,
    hover,
    opening = false,
    panning = false,
    labels = true;
  let frameId,
    ticks = [];
  const inSpace = () => Boolean(scaleFor(active?.id));
  const destination = (item) => targets.find((t) => t.item === item);
  const mapMax = () => homeDistance * scales.at(-1).radius * 1.5;

  function release(root) {
    scene.remove(root);
    root.traverse((child) => {
      if (
        child.geometry !== env.sphere &&
        child.geometry !== env.smallSphere &&
        child.geometry !== terrainGeometry
      )
        child.geometry?.dispose();
      child.material?.dispose();
    });
  }

  let flight,
    nearby,
    flightPaused = false,
    orbitTime = 0;
  const models = new Map();

  // Replace lightweight map dots with their full 3D models for the pass.
  // Use separate load/unload thresholds so a marker at the boundary
  // does not keep rebuilding its geometry as the camera moves.
  function detailFor(target) {
    const { mesh, item } = target;
    if (
      !item.model ||
      !mesh.material?.isMeshBasicMaterial ||
      models.has(target)
    )
      return;
    const detail = study(item, env);
    mesh.material.visible = false;
    for (const child of mesh.children) child.visible = false;
    mesh.add(detail);
    if (target.orbit || target.parent) {
      const light = { value: new T.Vector3() };
      detail.traverse((node) => {
        if (node.material?.uniforms?.lightDir)
          node.material.uniforms.lightDir = light;
      });
    }
    models.set(target, detail);
  }
  function dropDetail(target) {
    const detail = models.get(target);
    target.mesh.remove(detail);
    release(detail);
    target.mesh.material.visible = true;
    for (const child of target.mesh.children) child.visible = true;
    models.delete(target);
  }
  function stopFlight() {
    if (!flight) return;
    flight = null;

    tracking = nearby;
    nearby = null;
    onEncounter(null);
    onFlightEnd();
    dirty = true;
  }
  function startFlight() {
    if (!inSpace()) return;
    flight = createFlight(targets, Math.random, nearby);
    flightPaused = false;
    tracking = null;
    opening = false;
    held.clear();
    hideTooltip();
    dirty = true;
  }
  function updateFlight(dt) {
    const pass = flight.advance(dt, camera.aspect);
    distance = toDistance = pass.distance;
    pitch = toPitch = pass.pitch;
    yaw = toYaw = pass.yaw;
    goal.copy(pass.focus);
    focus.copy(goal);
    return pass;
  }
  function updateDetails() {
    for (const t of targets) {
      if (t.level != null || !t.item.model) continue;
      const inFrame =
        t.visible &&
        t.x >= -t.pixels &&
        t.x <= viewWidth + t.pixels &&
        t.y >= -t.pixels &&
        t.y <= viewHeight + t.pixels;
      if (inFrame && t.pixels > 11) detailFor(t);
      else if (models.has(t) && (!inFrame || t.pixels < 6)) dropDetail(t);
    }
    for (const [target, detail] of models) {
      detail.traverse((node) => {
        node.userData.tick?.(elapsed);
        const light = node.material?.uniforms?.lightDir;
        if (light && (target.parent || target.orbit))
          light.value.copy(target.mesh.position).normalize().negate();
      });
    }
  }

  function spaceView(id = "system") {
    stopFlight();
    if (!inSpace()) return;
    tracking = null;
    opening = false;
    const scale = scaleFor(id);
    goal.set(scale.x, 0, 0);
    toYaw = yaw ? yaw + wrap(-yaw) : 0;
    toPitch = mapPitch;
    toDistance = homeDistance * scale.radius;
    dirty = true;
  }

  function approach(item) {
    stopFlight();
    if (scaleFor(item.id)) return spaceView(item.id);
    if (!inSpace()) return;
    tracking = destination(item);
    if (!tracking) return;
    opening = true;
    toDistance = tracking.radius * 6;
    dirty = true;
  }

  function enterLook(ar, update) {
    if (look || !inSpace() || frameId !== "system" || flight) return;
    opening = false;
    held.clear();
    hideTooltip();
    const invalidate = () => {
      dirty = true;
    };
    const session = solarLook(window, {
      ar,
      video: video.current,
      update,
      invalidate,
    });
    look = session;
    renderer.clear();
    import("./observedSky")
      .then(({ observedSky }) => {
        if (look !== session) return;
        observed = observedSky(env, session, update, readout);
        invalidate();
      })
      .catch((error) => {
        if (look !== session) return;
        console.error(error);
        session.dispose();
        update({
          error: "Sky data failed to load. Close this view and try again.",
        });
      });
    return session;
  }

  function exitLook() {
    if (!look) return;
    look.dispose();
    if (observed) release(observed.scene);
    observed = null;
    look = null;
    hideTooltip();
    dirty = true;
  }

  function visit(item) {
    exitLook();
    stopFlight();
    if (inSpace() && scaleFor(item.id)) {
      active = item;
      spaceView(item.id);
      return;
    }
    ticks = [];
    frameId = null;
    if (surface) releaseTerrain();
    if (subject) release(subject);
    if (moon) release(moon);
    if (lowOrbit) release(lowOrbit.group);
    lowOrbit = null;
    maps.get(active?.id)?.reset();
    moon = null;
    models.clear();
    targets.length = 0;
    tooltip.hidden = true;
    active = item;
    tracking = null;
    opening = false;
    held.clear();
    focus.set(0, 0, 0);
    goal.set(0, 0, 0);
    surface = false;
    elapsed = 0;
    switch (inSpace() ? "system" : item.id) {
      case "hole":
      case "sgr":
        subject = blackHole(env, item.id === "sgr");
        break;
      case "system":
        subject = buildSpace(env, targets);
        targets.forEach((t) => {
          t.index = catalog.indexOf(t.item);
        });
        advanceSpace(targets, orbitTime);
        break;
      case "pulsar":
        subject = pulsar();
        break;
      case "andromeda":
        subject = diskGalaxy(2);
        break;
      default: {
        if (item.model) {
          subject = study(item, env);
          subject.traverse((child) => {
            if (child.userData.tick) ticks.push(child.userData.tick);
          });
          break;
        }
        subject = makeBody(item, env);
        subject.rotation.order = "ZYX";
        subject.rotation.z = -degToRad(item.tilt || 0);
        subject.rotation.y = initialSpin();
        if (item.id === "earth") {
          const satellite = catalog.find((o) => o.id === "moon");
          moon = makeBody(satellite, env, true);
          moon.scale.setScalar(0.273);
          moon.rotation.y = 1.57;
          scene.add(moon);
          lowOrbit = nearEarth(item.tilt);
          scene.add(lowOrbit.group);
          targets.push({ mesh: moon, item: satellite, radius: 0.273 });
        }
      }
    }
    if (!inSpace()) targets.push({ mesh: subject, item, radius: 1 });
    scene.add(subject);
    resize();
    reset();
    if (inSpace()) focus.copy(goal);
    yaw = toYaw;
    pitch = toPitch;
    distance = toDistance * (reduced ? 1 : 1.42);
    if (inSpace() && entry && !destination(entry.item)) {
      spaceView(entry.item.region || "system");
      distance = toDistance;
      focus.copy(goal);
    }
    if (inSpace() && entry && destination(entry.item)) {
      tracking = destination(entry.item);
      focus.copy(tracking.mesh.position);
      goal.copy(focus);
      distance = entry.distance * tracking.radius;
      toDistance = Math.min(mapMax(), entry.next * tracking.radius);
      toPitch = pitch = entry.pitch;
      yaw = toYaw = entry.yaw;
    }
    entry = null;
    dirty = true;
  }

  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    viewWidth = w;
    viewHeight = h;
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, 1.75, Math.sqrt(3600000 / (w * h))),
    );
    renderer.setSize(w, h, false);
    const portrait = w < 800 && h > w;
    const compact = h < 640;
    const span = inSpace()
      ? Math.min(w * 0.76, h * (portrait ? 0.48 : 0.64))
      : Math.min(
          w * (portrait ? 0.72 : w < 1050 ? 0.435 : 0.48),
          h * (portrait ? 0.39 : compact ? 0.54 : 0.64),
        );
    const scale = inSpace()
      ? 1
      : {
          earth: portrait ? 1 : 1.09,
          saturn: 1.71,
          hole: portrait ? 1.24 : 1.09,
          sgr: 1.39,
          rings: 1.71,
          wormhole: 1.38,
          andromeda: 0.82,
        }[active.id] || 1;
    const fit = (scale * h) / (span * Math.tan(degToRad(camera.fov / 2)));
    const prev = homeDistance;
    homeDistance = Math.hypot(1, fit);
    if (prev && !surface)
      toDistance = clamp(
        (toDistance * homeDistance) / prev,
        minimum(),
        inSpace() ? mapMax() : homeDistance * 3,
      );
    const centerX =
      inSpace() || !labels || portrait
        ? 0.5
        : surface
          ? 0.56
          : w < 1050
            ? 0.64
            : 0.607;
    const centerY =
      inSpace() || !labels
        ? 0.455
        : portrait
          ? surface
            ? 0.34
            : 0.32
          : compact
            ? 0.445
            : 0.45;
    camera.aspect = w / h;
    camera.setViewOffset(w, h, w * (0.5 - centerX), h * (0.5 - centerY), w, h);
    dirty = true;
  }

  function initialSpin() {
    // Start facing Africa on Earth and the Great Red Spot on Jupiter.
    return (
      { earth: -2.17, jupiter: -1.09, moon: -1.57, pluto: -1.57 }[active.id] ??
      Math.PI / 2
    );
  }

  function reset() {
    if (inSpace()) return spaceView(frameId || active.id);
    toYaw = yaw ? yaw + wrap(-yaw) : 0;
    toPitch =
      {
        rings: 0.32,
        belt: 0.67,
        kuiper: 0.67,
        hltau: 0.92,
        trappist: 0.73,
        alpha: 0.65,
        binary: 0.65,
        whirlpool: 1.15,
        cartwheel: 1.12,
        antennae: 0.67,
        ngc5866: 0.1,
        pluto: 0.37,
        "solar-eclipse": 0,
        "lunar-eclipse": 0,
        earth: 0.32,
        jupiter: -0.08,
        hole: 0.16,
        sgr: 1.13,
        andromeda: 0.39,
        saturn: 0.32,
      }[active.id] ?? 0.16;
    toDistance = surface ? 1.76 : homeDistance;
    if (!surface && (active.size || active.color || active.id === "pluto")) {
      subject.rotation.y = initialSpin();
      elapsed = 0;
    }
    dirty = true;
  }

  function releaseTerrain() {
    // The 8K map alone occupies ~171 MiB on the GPU with mipmaps.
    textures.release("terrain");
    terrainMap = null;
    terrainGeometry?.dispose();
    terrainGeometry = null;
    subject.geometry = env.sphere;
    subject.material.uniforms.surface.value = env.load("earth");
  }

  function setSurface(open) {
    if (surface === open) return;
    surface = open;
    if (open) {
      terrainGeometry = new T.SphereGeometry(1, 768, 384);
      subject.geometry = terrainGeometry;
      if (renderer.capabilities.maxTextureSize >= 8192)
        terrainMap = env.load("terrain");
    } else releaseTerrain();
    subject.material.uniforms.terrainMode.value = Number(open);
    resize();
    toDistance = open ? 1.76 : homeDistance;
    if (!open) reset();
    lastCoords = "";
  }

  function pointAt(dir) {
    toYaw = yaw + wrap(Math.atan2(dir.x, dir.z) - yaw);
    toPitch = Math.asin(clamp(dir.y, -0.99999, 0.99999));
    dirty = true;
  }

  function flyTo(lat, lon) {
    pointAt(earthPoint(lat, lon).applyQuaternion(subject.quaternion));
    toDistance = 1.56;
  }

  function minimum() {
    if (inSpace()) return 0.012;
    if (active.id === "saturn" || active.id === "rings") return 2.54;
    if (active.blackHole) return 1.65;
    return 1.18;
  }
  function zoom(factor, x, y, item) {
    if (look) return;
    stopFlight();
    dirty = true;
    if (inSpace()) {
      opening = false;
      const hovered = item
        ? destination(item)
        : x == null
          ? null
          : objectAt(targets, x, y);
      if (factor < 1 && hovered?.pin) {
        spaceView(hovered.item.id);
        return;
      }
      if (factor < 1 && hovered && hovered !== tracking) {
        tracking = hovered;
        toDistance = hovered.depth;
      }
      const next = clamp(toDistance * factor, 0.012, mapMax());
      if (tracking && factor < 1 && next <= tracking.radius * 9) {
        approach(tracking.item);
        return;
      }
      // As we pull back, frame the home structure rather than accumulating
      // enough cursor drift to lose the smaller nested frames entirely.
      const level = scaleAt(next / homeDistance);
      const crossing = level !== scaleAt(toDistance / homeDistance);
      const pullBack = tracking
        ? next >= homeDistance * scales[tracking.region].radius
        : crossing;
      if (
        (factor > 1 && pullBack) ||
        (factor < 1 && crossing && !tracking && !hovered)
      ) {
        tracking = null;
        goal.set(level.x, 0, 0);
        toPitch = mapPitch;
      } else if (!tracking && x != null) {
        // Keep the point beneath the cursor fixed on the current focal plane.
        const dx = x - viewWidth * 0.5,
          dy = y - viewHeight * 0.455;
        translate(dx, dy, toDistance - next);
      }
      toDistance = next;
      return;
    }
    const next = 1 + (toDistance - 1) * factor;
    if (surface && next > 3.5) {
      exitSurface();
      return;
    }
    if (!surface && next > homeDistance * 2.2) {
      entry = { item: active, distance, next, pitch, yaw };
      select(overview);
      return;
    }
    toDistance = clamp(next, minimum(), surface ? 3.5 : homeDistance * 2.2);
  }

  function translate(dx, dy, depth) {
    const units =
      (2 * depth) / (viewHeight * camera.projectionMatrix.elements[5]);
    tmp.set(dx * units, -dy * units, 0).applyQuaternion(camera.quaternion);
    goal.add(tmp);
  }
  function freePan(dx, dy) {
    if (tracking) goal.copy(focus);
    tracking = null;
    opening = false;
    translate(dx, dy, toDistance);
    dirty = true;
  }
  function hideTooltip() {
    hover = null;
    tooltip.hidden = true;
    canvas.style.cursor = "";
  }
  function refreshTooltip() {
    if (!hover || surface || look) {
      tooltip.hidden = true;
      return;
    }
    const { x, y } = hover;
    const hit = lowOrbit?.hit(x, y) || objectAt(targets, x, y);
    tooltip.hidden = !hit;
    canvas.style.cursor = hit && hit.item !== active ? "pointer" : "";
    if (!hit) return;
    if (tooltip.textContent !== hit.item.name)
      tooltip.textContent = hit.item.name;
    const left = clamp(x, 75, viewWidth - 75);
    tooltip.style.transform = `translate(${left}px,${y < 56 ? y + 60 : y - 18}px) translate(-50%,-100%)`;
  }
  function pick(x, y, touch) {
    if (look) {
      if (observed && look.ready) {
        const target = objectAt(observed.targets, x, y, touch);
        if (target) onInspect(target.item);
      }
      return;
    }
    if (mapOverlay.current && maps.get(active.id)?.pick(x, y, touch)) return;
    if (surface) {
      ray.setFromCamera(
        { x: (x / viewWidth) * 2 - 1, y: 1 - (y / viewHeight) * 2 },
        camera,
      );
      const point = ray.ray.intersectSphere(
        new T.Sphere(new T.Vector3(), 1),
        tmp,
      );
      if (point) pointAt(point);
      return;
    }
    const target = lowOrbit?.hit(x, y, touch) || objectAt(targets, x, y, touch);
    if (!target) return;
    if (inSpace()) approach(target.item);
    else if (target.item !== active) select(target.item);
  }
  const separation = () => {
    const [a, b] = pointers.values();
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };
  function listen(type, fn) {
    canvas.addEventListener(type, fn, { signal: events.signal });
  }
  listen("pointerleave", hideTooltip);
  listen("contextmenu", (e) => {
    if (inSpace()) e.preventDefault();
  });
  window.addEventListener(
    "keydown",
    (e) => {
      if (
        !inSpace() ||
        look ||
        suspended ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.target.matches("input") ||
        document.querySelector(".backdrop")
      )
        return;
      if (["w", "a", "s", "d", "q", "e"].includes(e.key.toLowerCase())) {
        stopFlight();
        held.add(e.key.toLowerCase());
        dirty = true;
      }
    },
    { signal: events.signal },
  );
  window.addEventListener("keyup", (e) => held.delete(e.key.toLowerCase()), {
    signal: events.signal,
  });
  window.addEventListener("blur", () => held.clear(), {
    signal: events.signal,
  });
  listen("pointerdown", (e) => {
    hideTooltip();
    if (e.button !== 0 && !(inSpace() && e.button === 2)) return;
    stopFlight();
    panning = inSpace() && !e.shiftKey && e.button === 0;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, e);
    start = e;
    moved = pointers.size > 1 || e.button !== 0;
    if (pointers.size > 1) pinch = separation();
  });
  listen("pointermove", (e) => {
    const last = pointers.get(e.pointerId);
    if (!last) {
      if (e.pointerType !== "touch" && !surface) {
        hover = { x: e.clientX, y: e.clientY };
        refreshTooltip();
      }
      return;
    }
    pointers.set(e.pointerId, e);
    if (pointers.size > 1) {
      const next = separation();
      if (next && pinch) {
        const [a, b] = pointers.values();
        zoom(
          pinch / next,
          (a.clientX + b.clientX) / 2,
          (a.clientY + b.clientY) / 2,
        );
      }
      pinch = next;
    } else {
      moved ||=
        Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > 4;
      if (look) {
        look.drag(e.clientX - last.clientX, e.clientY - last.clientY);
        return;
      }
      if (panning) {
        freePan(last.clientX - e.clientX, last.clientY - e.clientY);
        return;
      }
      const factor = inSpace()
        ? 0.006
        : Math.min(0.009, ((toDistance - 1) * 1.65) / viewHeight);
      toYaw -= (e.clientX - last.clientX) * factor;
      toPitch = clamp(
        toPitch + (e.clientY - last.clientY) * factor,
        -1.566,
        1.566,
      );
    }
    dirty = true;
  });
  function end(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (!moved && e.type === "pointerup")
      pick(e.clientX, e.clientY, e.pointerType === "touch");
  }
  listen("pointercancel", end);
  listen("lostpointercapture", end);
  listen("pointerup", end);
  // WebKit may synthesize a click on a nearby label after a touch was
  // already handled at the exact pointer position on the canvas.
  listen("touchend", (e) => {
    if (look && e.cancelable) e.preventDefault();
  });
  function wheel(e, item) {
    if (e.cancelable && !e.nativeEvent) e.preventDefault();
    zoom(
      Math.exp(clamp(e.deltaY * (e.deltaMode ? 0.04 : 0.0015), -0.6, 0.6)),
      e.clientX,
      e.clientY,
      item,
    );
  }
  listen("wheel", (e) => wheel(e));
  listen("dblclick", (e) => {
    if (!opening) zoom(0.54, e.clientX, e.clientY);
  });

  function updateMoon() {
    const portrait = viewWidth < 800 && viewHeight > viewWidth;
    const a = elapsed * 0.0015 - (portrait ? 0.27 : 0.53);
    moon.position.set(
      -5.9 * Math.sin(a),
      (portrait && viewHeight < 760 ? -0.28 : portrait ? 0.29 : 0.12) *
        Math.cos(a),
      -5.9 * Math.cos(a),
    );
    moon.rotation.y = -1.57 - a;
    moon.visible = !surface;
    tmp.copy(moon.position).project(camera);
    const behind =
      moon.position.dot(camera.position) < 0 &&
      moon.position.clone().cross(camera.position).length() /
        moon.position.distanceTo(camera.position) <
        1.25;
    label.hidden =
      !labels ||
      surface ||
      behind ||
      tmp.z > 1 ||
      tmp.z < 0 ||
      Math.abs(tmp.x) > 0.91 ||
      Math.abs(tmp.y) > 0.68;
    if (!label.hidden) {
      const r =
        (0.273 * viewHeight) /
        (0.688 * moon.position.distanceTo(camera.position));
      label.style.transform = `translate3d(${((tmp.x + 1) * viewWidth) / 2}px,${((1 - tmp.y) * viewHeight) / 2 + r + 7}px,0) translateX(-50%)`;
    }
  }
  function observer() {
    tmp
      .copy(camera.position)
      .normalize()
      .applyQuaternion(subject.quaternion.clone().invert());
    const lat = radToDeg(Math.asin(tmp.y)),
      lon = radToDeg(Math.atan2(-tmp.z, tmp.x));
    return { lat: +lat.toFixed(2), lon: +lon.toFixed(2) };
  }
  function updateCoords() {
    const { lat, lon } = observer();
    const coords = `${Math.abs(lat).toFixed(2)}° ${lat < 0 ? "S" : "N"}   ${Math.abs(lon).toFixed(2)}° ${lon < 0 ? "W" : "E"}`;
    if (coords !== lastCoords) location(coords);
    lastCoords = coords;
  }

  function draw(now) {
    frame = requestAnimationFrame(draw);
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;
    if (suspended) return;
    // Neither camera mode advances the map clock, camera easing or shaders.
    if (look) {
      if (dirty && observed) {
        dirty = false;
        observed.draw(
          renderer,
          viewWidth,
          viewHeight,
          mapLabels.current,
          settings,
        );
      }
      return;
    }
    const animated =
      auto ||
      moon ||
      active.blackHole ||
      inSpace() ||
      ticks.length ||
      active.id === "pulsar";
    const flying = flight && !flightPaused;
    const moving =
      running && !pointers.size && !surface && animated && (!flight || flying);
    if (inSpace() && held.size) {
      const axis = (a, b) => Number(held.has(a)) - Number(held.has(b));
      freePan(axis("d", "a") * viewHeight * dt * 0.6, 0);
      goal.add(
        tmp
          .set(0, axis("e", "q"), axis("s", "w"))
          .applyQuaternion(camera.quaternion)
          .multiplyScalar(dt * distance * 0.72),
      );
    }
    if (!dirty && !moving && !flying) return;
    const step = moving ? dt * speed : 0;
    elapsed += step;
    uniforms.time.value += step;
    // Keep the camera stable when the simulation clock is set to 50×.
    orbitTime += flight ? Math.min(dt, step) : step;
    let pass;
    const ease = reduced ? 1 : 1 - Math.exp(-dt * 8.8);
    if (inSpace()) {
      // Ease in the destination's moving frame, even at 50x speed.
      if (tracking) tmp.copy(tracking.mesh.position);
      advanceSpace(targets, orbitTime);
      if (flight) pass = updateFlight(flying ? dt : 0);
      if (tracking) {
        goal.copy(tracking.mesh.position);
        focus.add(goal).sub(tmp);
      }
      focus.lerp(goal, ease);
      if (
        opening &&
        Math.abs(distance - toDistance) < toDistance * 0.18 &&
        focus.distanceTo(goal) < toDistance * 0.15
      ) {
        opening = false;
        select(tracking.item);
        return;
      }
    }
    yaw = lerp(yaw, toYaw, ease);
    pitch = lerp(pitch, toPitch, ease);
    distance = lerp(distance, toDistance, ease);
    dirty =
      Math.abs(distance - toDistance) +
        Math.abs(yaw - toYaw) +
        Math.abs(pitch - toPitch) +
        focus.distanceTo(goal) +
        Number(opening) >
      0.00001;
    if (inSpace()) {
      // A distant object can fill the viewport before the camera reaches
      // its home scale. Keep its surroundings visible while approaching it.
      const radius = distance / homeDistance;
      const current = frameSpace(
        subject,
        targets,
        pass
          ? scales[pass.region].radius
          : tracking
            ? Math.max(radius, scales[tracking.region].radius)
            : radius,
      );
      if (pass) {
        // Suppress map guides and oversized background particles up close.
        for (const t of targets) {
          if (t.level != null) t.mesh.visible = false;
          if (t.item.id === "m87" && pass.target.item.id === "hole")
            t.mesh.visible = false;
        }
        pass.target.mesh.visible = true;
        for (const child of subject.children)
          if (child.isLineLoop || child.userData.range) child.visible = false;
      } else if (tracking) tracking.mesh.visible = true;
      if (frameId !== current.id) {
        frameId = current.id;
        onScale(frameId);
      }
    }
    const extent = inSpace() ? Math.max(1, distance / 12) : 1;
    if (camera.far !== extent * 800) {
      camera.near = 0.001 * extent;
      camera.far = extent * 800;
      camera.updateProjectionMatrix();
      stars.scale.setScalar(extent);
      sky.scale.setScalar(680 * extent);
    }

    camera.position.setFromSphericalCoords(distance, Math.PI / 2 - pitch, yaw);
    camera.position.add(focus);
    camera.lookAt(focus);
    camera.updateMatrixWorld();
    if (dome?.visible) {
      dome.position.copy(camera.position);
      dome.scale.setScalar(extent);
    }
    sky.position.copy(camera.position);
    stars.position.copy(camera.position);
    for (const tick of ticks) tick(elapsed);
    if (["pulsar", "vela", "magnetar"].includes(active.id))
      subject.rotation.y += step * 0.95;
    else if (
      auto &&
      !surface &&
      !active.blackHole &&
      !inSpace() &&
      active.category !== "Cosmic Events"
    )
      subject.rotation.y += step * 0.012;
    if (mapOverlay.current)
      maps
        .get(active.id)
        ?.draw(
          mapOverlay.current,
          settings,
          subject.quaternion,
          camera,
          viewWidth,
          viewHeight,
          renderer.getPixelRatio(),
        );
    if (lowOrbit) {
      lowOrbit.group.visible = !surface;
      if (!surface)
        lowOrbit.update(
          elapsed,
          settings,
          camera,
          viewWidth,
          viewHeight,
          renderer.getPixelRatio(),
          earthLabels.current,
        );
    }
    if (moon) updateMoon();
    else label.hidden = true;
    if (surface) {
      if (terrainMap?.image)
        subject.material.uniforms.surface.value = terrainMap;
      updateCoords();
    }
    projectTargets(targets, camera, viewWidth, viewHeight);
    if (inSpace()) updateDetails();
    if (flight) {
      const hit = encounter(targets, viewWidth, viewHeight, nearby);
      if (hit !== nearby) {
        nearby = hit;
        onEncounter(nearby?.item || null);
      }
    }
    if (inSpace() && labels && mapLabels.current)
      drawLabels(
        targets,
        mapLabels.current,
        viewWidth,
        viewHeight,
        Boolean(flight),
      );
    refreshTooltip();
    renderer.render(scene, camera);
  }

  window.addEventListener("resize", resize, { signal: events.signal });
  frame = requestAnimationFrame(draw);
  return {
    visit,
    enterLook,
    exitLook,
    observer,
    suspend(value) {
      suspended = value;
      held.clear();
      hideTooltip();
      dirty = true;
    },
    startFlight,
    pauseFlight(value) {
      flightPaused = value;
      dirty = true;
    },
    spaceView,
    approach,
    wheel,
    reset,
    zoom,
    flyTo,
    setSurface,
    configure(options) {
      settings = options;
      if (options.countryBoundary || options.countryCapital) loadMap("earth");
      if (options.moonLandmarks) loadMap("moon");
      if (!options.countryCapital) maps.get("earth")?.reset();
      if (!options.moonLandmarks) maps.get("moon")?.reset();
      ({ running, speed, auto } = options);
      if (labels !== options.labels) {
        labels = options.labels;
        lastCoords = "";
        resize();
      }
      if (options.constellations && !dome) {
        dome = skyDome();
        scene.add(dome);
      }
      if (dome) dome.visible = options.constellations;
      stars.visible = options.stars && !options.constellations;
      sky.visible = options.stars;
      uniforms.skyEnabled.value = Number(options.stars);
      for (const key of ["atmosphere", "cloudCover", "lights", "daylight"])
        uniforms[key].value = Number(options[key]);
      dirty = true;
    },
    dispose() {
      exitLook();
      events.abort();
      cancelAnimationFrame(frame);
      for (const child of [...scene.children]) release(child);
      terrainGeometry?.dispose();
      env.sphere.dispose();
      env.smallSphere.dispose();
      textures.dispose();
      renderer.dispose();
    },
  };
}
