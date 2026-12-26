import test from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera, Vector3 } from "three";
import { devicePose, solarLook } from "../src/scene/solarLook.js";
import {
  cameraFov,
  inFrame,
  localSky,
  skyPosition,
} from "../src/scene/ephemeris.js";

const sample = { alpha: 0, beta: 90, gamma: 0 };
const site = { lat: 32.78, lon: -96.8, height: 150 };
const eclipse = Date.UTC(2024, 3, 8, 18, 42);
const tick = () => new Promise((resolve) => setImmediate(resolve));

function phone(
  t,
  {
    ar = false,
    permission = async () => "granted",
    geolocate,
    media,
    play,
  } = {},
) {
  const track = Object.assign(new EventTarget(), {
    stop: t.mock.fn(),
    getSettings: () => ({ facingMode: "environment" }),
  });
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  const video = Object.assign(new EventTarget(), {
    play: play || (async () => {}),
    videoWidth: 720,
    videoHeight: 1280,
  });
  const getUserMedia = t.mock.fn(media || (async () => stream));
  const host = Object.assign(new EventTarget(), {
    isSecureContext: true,
    orientation: 0,
    screen: { orientation: { angle: 90 } },
    DeviceOrientationEvent: { requestPermission: permission },
    navigator: {
      mediaDevices: { getUserMedia },
      geolocation: {
        getCurrentPosition:
          geolocate ||
          ((done) =>
            done({
              coords: {
                latitude: site.lat,
                longitude: site.lon,
                altitude: site.height,
              },
            })),
      },
    },
  });
  const send = (data, type = "deviceorientation") =>
    host.dispatchEvent(Object.assign(new Event(type), sample, data));
  const ui = {};
  const invalidate = t.mock.fn();
  const look = solarLook(host, {
    ar,
    video,
    invalidate,
    update: (patch) => Object.assign(ui, patch),
  });
  t.after(() => look.dispose());
  const camera = new PerspectiveCamera();
  const direction = () => {
    look.aim(camera);
    return camera.getWorldDirection(new Vector3());
  };
  return { look, ui, video, track, getUserMedia, send, direction, invalidate };
}

test("orientation rejects missing axes and accounts for landscape screens", () => {
  assert.equal(devicePose({ ...sample, beta: null }, 0), null);
  const up = new Vector3(0, 1, 0);
  assert.ok(
    up.clone().applyQuaternion(devicePose(sample, 0)).distanceTo(up) < 1e-8,
  );
  assert.ok(up.clone().applyQuaternion(devicePose(sample, 90)).x > 0.999);
});

test("Virtual Mode freezes at entry before permissions and Find only changes the viewing direction", async (t) => {
  const clock = t.mock.method(Date, "now", () => eclipse);
  const { look, send, direction, getUserMedia, ui, invalidate } = phone(t);
  clock.mock.mockImplementation(() => eclipse + 86400000);
  await tick();
  assert.equal(look.time, eclipse);
  assert.equal(getUserMedia.mock.callCount(), 0);
  assert.ok(look.ready);
  send({ alpha: 117, webkitCompassHeading: 90 });
  assert.equal(ui.sensor, "compass");
  assert.ok(direction().x > 0.999);
  send({ alpha: 207, webkitCompassHeading: 0 });
  assert.ok(direction().z < -0.999);
  look.point(180, 30);
  assert.ok(direction().distanceTo(skyPosition(180, 30)) < 1e-8);
  look.followPhone();
  assert.ok(direction().z < -0.999);
  look.dispose();
  const before = invalidate.mock.callCount();
  send({ alpha: 125 });
  assert.equal(invalidate.mock.callCount(), before);
});

test("manual location and drag work if motion and location are denied", async (t) => {
  const { look, ui, direction } = phone(t, {
    permission: async () => "denied",
    geolocate: (_, fail) => fail(),
  });
  await tick();
  assert.equal(ui.sensor, "denied");
  assert.equal(ui.needsLocation, true);
  look.location({ lat: 91, lon: 5 });
  assert.equal(look.ready, false);
  look.location(site);
  assert.equal(look.ready, true);
  look.drag(160, 0);
  assert.ok(direction().x < -0.5);
});

test("AR needs camera, location and a known heading, and ignores virtual navigation", async (t) => {
  const { look, ui, send, direction, video, getUserMedia, track } = phone(t, {
    ar: true,
  });
  await tick();
  const [constraints] = getUserMedia.mock.calls[0].arguments;
  assert.equal(constraints.audio, false);
  assert.equal(constraints.video.facingMode.exact, "environment");
  assert.ok(look.cameraReady);
  send({ alpha: 55 });
  assert.equal(look.ready, false);
  look.alignNorth();
  assert.equal(ui.sensor, "aligned");
  assert.equal(look.ready, true);
  assert.ok(direction().z < -0.999);
  send({ alpha: 325 });
  look.drag(400, 300);
  look.point(0, 0);
  assert.ok(direction().x > 0.999);
  send({ alpha: 0, beta: 120 }, "deviceorientationabsolute");
  send({ alpha: 95 });
  assert.ok(direction().distanceTo(skyPosition(0, 30)) < 1e-8);
  track.dispatchEvent(new Event("ended"));
  assert.equal(look.ready, false);
  assert.ok(ui.cameraError);
  assert.equal(video.srcObject, null);
  assert.equal(track.stop.mock.callCount(), 1);
});

test("a late motion permission cannot start a camera after exit", async (t) => {
  let grant;
  const { look, getUserMedia } = phone(t, {
    ar: true,
    permission: () => new Promise((resolve) => (grant = resolve)),
  });
  look.dispose();
  grant("granted");
  await tick();
  assert.equal(getUserMedia.mock.callCount(), 0);
});

test("a camera resolving after exit is stopped before attaching", async (t) => {
  let resolve;
  const { look, track, video } = phone(t, {
    ar: true,
    media: () => new Promise((done) => (resolve = done)),
  });
  await tick();
  look.dispose();
  resolve({ getTracks: () => [track] });
  await tick();
  assert.equal(track.stop.mock.callCount(), 1);
  assert.equal(video.srcObject, null);
});

test("denied camera and denied motion never enable AR", async (t) => {
  const motion = phone(t, { ar: true, permission: async () => "denied" });
  const camera = phone(t, {
    ar: true,
    media: async () => {
      throw new DOMException("blocked", "NotAllowedError");
    },
  });
  await tick();
  camera.send({ absolute: true });
  assert.equal(camera.look.ready, false);
  assert.match(camera.ui.cameraError, /denied/);
  assert.equal(motion.getUserMedia.mock.callCount(), 0);
  assert.match(motion.ui.error, /denied/);
});

test("Dallas April 2024 eclipse places the Moon in front of the Sun only for the local observer", () => {
  const { positions, stars } = localSky(site, eclipse);
  assert.equal(positions.length, 10);
  const [sun, moon] = positions;
  assert.ok(Math.abs(sun.azimuth - 187.64) < 0.1);
  assert.ok(Math.abs(sun.altitude - 64.64) < 0.1);
  assert.ok(sun.direction.angleTo(moon.direction) < 0.001);
  assert.ok(moon.distance < sun.distance);
  const [otherSun, otherMoon] = localSky(
    { lat: -site.lat, lon: site.lon + 180 },
    eclipse,
  ).positions;
  assert.ok(otherSun.altitude < 0);
  assert.ok(otherSun.direction.angleTo(otherMoon.direction) > 0.01);
  const pole = new Vector3(0, 1, 0).applyMatrix4(stars);
  assert.ok(pole.distanceTo(skyPosition(0, site.lat)) < 0.01);
});

test("AR projection accounts for cover cropping, horizon and all four screen edges", () => {
  assert.ok(Math.abs(cameraFov(390, 844, 720, 1280, 67) - 67) < 1e-8);
  assert.ok(cameraFov(844, 390, 1280, 720, 67) < 35);
  const target = { visible: true, x: 195, y: 422, altitude: 25 };
  assert.ok(inFrame(target, 390, 844, true));
  for (const patch of [
    { visible: false },
    { x: -1 },
    { y: -1 },
    { x: 390 },
    { y: 844 },
    { altitude: -1 },
  ]) {
    assert.equal(inFrame({ ...target, ...patch }, 390, 844, true), false);
  }
  assert.ok(inFrame({ ...target, altitude: -1 }, 390, 844, false));
});

test("tracking never reorients the camera and stale cleanup cannot remove a newer guide", async (t) => {
  const { look, send, direction, invalidate } = phone(t);
  await tick();
  send({ absolute: true, alpha: 90 });
  const before = direction();
  const calls = invalidate.mock.callCount();
  const stop = look.track(
    "moon",
    () => {},
    () => {},
  );
  assert.ok(invalidate.mock.callCount() > calls);
  assert.equal(look.guide.id, "moon");
  assert.ok(before.distanceTo(direction()) < 1e-8);
  const stopNew = look.track(
    "polaris",
    () => {},
    () => {},
  );
  stop();
  assert.equal(look.guide.id, "polaris");
  stopNew();
  assert.equal(look.guide, null);
});
