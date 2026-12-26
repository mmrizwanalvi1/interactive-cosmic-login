import test from "node:test";
import assert from "node:assert/strict";
import { PerspectiveCamera, MathUtils } from "three";
import { skyPosition } from "../src/scene/ephemeris.js";
import {
  directionCue,
  canGuide,
  searchObjects,
} from "../src/scene/guidance.js";

function view(azimuth = 0, altitude = 0, roll = 0, manual = false) {
  const camera = new PerspectiveCamera(60, 390 / 844, 0.1, 800);
  camera.lookAt(skyPosition(azimuth, altitude));
  camera.rotateZ(MathUtils.degToRad(roll));
  camera.updateMatrixWorld();
  return (az, alt = 0, previous) => {
    const position = skyPosition(az, alt).multiplyScalar(90);
    const ndc = position.clone().project(camera);
    const target = {
      altitude: alt,
      mesh: { position },
      visible: [ndc.x, ndc.y, ndc.z].every((v) => Math.abs(v) <= 1),
      x: (ndc.x + 1) * 195,
      y: (1 - ndc.y) * 422,
    };
    return directionCue(camera, target, 390, 844, previous, manual);
  };
}

test("guidance follows screen axes, including diagonal turns and phone roll", () => {
  const cue = view();
  assert.equal(cue(30).horizontal, "right");
  assert.equal(cue(-30).horizontal, "left");
  assert.equal(cue(0, 45).vertical, "up");
  assert.equal(cue(0, -45).vertical, "down");
  const diagonal = cue(30, 30);
  assert.equal(diagonal.horizontal, "right");
  assert.equal(diagonal.vertical, "up");
  assert.equal(view(0, 0, 90)(30).vertical, "down");
  assert.equal(view(0, 0, -90)(30).vertical, "up");
  assert.equal(view(355)(5).horizontal, "right");
  assert.equal(view(5)(355).horizontal, "left");
});

test("behind-camera guidance never inverts and stays stable near 180 degrees", () => {
  const cue = view();
  const left = cue(220);
  assert.equal(left.horizontal, "left");
  assert.equal(cue(140).horizontal, "right");
  assert.equal(cue(180).horizontal, "right");
  assert.equal(cue(179, 0, left).horizontal, "left");
  assert.equal(cue(180).found, false);
  assert.equal(cue(180).x, null);
  assert.equal(view(0, 80, 0, true)(180, 80).vertical, undefined);
});

test("arrival requires centering, holds through small tremors, then resumes guidance", () => {
  const cue = view();
  const near = cue(3);
  assert.ok(!near.found && near.x > 0);
  const centered = cue(0);
  assert.ok(centered.found);
  assert.equal(centered.horizontal, undefined);
  assert.equal(centered.vertical, undefined);
  assert.equal(cue(3, 0, centered).found, true);
  const drift = cue(-6, 0, centered);
  assert.ok(!drift.found && drift.horizontal === "left");
});

test("AR limits guidance to above-horizon targets and keeps the Sun details-only", () => {
  assert.ok(canGuide({ id: "moon", altitude: 10 }, true));
  assert.ok(!canGuide({ id: "moon", altitude: -10 }, true));
  assert.ok(!canGuide({ id: "sun", altitude: 10 }, true));
  assert.ok(canGuide({ id: "moon", altitude: -10 }, false));
  assert.ok(canGuide({ id: "sun", altitude: 10 }, false));
});

test("sky search matches object names, aliases and accent-insensitive constellations", () => {
  const list = [
    { item: { name: "Moon" } },
    { item: { name: "Polaris (North Star)", constellation: "Ursa Minor" } },
    { item: { name: "Arcturus", constellation: "Boötes" } },
    { item: { name: "Sirius", aliases: "Sirius A" } },
  ];
  assert.deepEqual(searchObjects(list, "  MOOn "), [list[0]]);
  assert.deepEqual(searchObjects(list, "North Star"), [list[1]]);
  assert.deepEqual(searchObjects(list, "ursa polaris"), [list[1]]);
  assert.deepEqual(searchObjects(list, "bootes"), [list[2]]);
  assert.deepEqual(searchObjects(list, "Sirius A"), [list[3]]);
  assert.deepEqual(searchObjects(list, ""), list);
});
