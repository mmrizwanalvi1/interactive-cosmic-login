import { Vector3 } from "three";
import { cameraFov } from "../scene/solarLook";
import { rad, stars } from "./astronomy";

// The rear camera faces -Z. Keep all three axes, including roll in landscape.
export function cameraAxes(frame, pose) {
  function axis(x, y, z) {
    const v = new Vector3(x, y, z).applyQuaternion(pose);
    return frame.east
      .clone()
      .multiplyScalar(v.x)
      .addScaledVector(frame.up, v.y)
      .addScaledVector(frame.north, -v.z);
  }
  return { right: axis(1, 0, 0), top: axis(0, 1, 0), forward: axis(0, 0, -1) };
}

export function cameraProjection(frame, camera, width, height) {
  const axes = cameraAxes(frame, camera.quaternion);
  const fov = cameraFov(width, height, ...camera.videoSize, camera.lens);
  const focal = height / (2 * Math.tan((fov * rad) / 2));
  function project(point) {
    const z = point.dot(axes.forward);
    if (z < 0.05 || point.dot(frame.up) < -1e-6) return null;
    return {
      x: width / 2 + (point.dot(axes.right) * focal) / z,
      y: height / 2 - (point.dot(axes.top) * focal) / z,
      above: true,
    };
  }
  return { project, focal, axes };
}

// A selected pattern may straddle the horizon even when its center is below it.
export function cameraBearing(figure, frame, axes) {
  let point = figure.center;
  if (point.dot(frame.up) < 0) {
    const highest = figure.ids.reduce((best, id) =>
      stars[id].point.dot(frame.up) > stars[best].point.dot(frame.up)
        ? id
        : best,
    );
    point = stars[highest].point;
    if (point.dot(frame.up) < 0) return null;
  }
  const x = point.dot(axes.right),
    y = point.dot(axes.top);
  const z = point.dot(axes.forward);
  const angle = Math.acos(Math.max(-1, Math.min(z, 1))) / rad;
  return { angle, turn: angle > 178 ? 90 : Math.atan2(x, y) / rad };
}
