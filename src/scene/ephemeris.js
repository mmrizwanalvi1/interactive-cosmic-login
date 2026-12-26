import { Equator, Horizon, Observer, Rotation_EQJ_HOR } from "astronomy-engine";
import { MathUtils, Vector3, Matrix4 } from "three";
import { bodies } from "./bodies.js";

export { bodies };

export function skyPosition(azimuth, altitude) {
  return new Vector3().setFromSphericalCoords(
    1,
    MathUtils.degToRad(90 - altitude),
    MathUtils.degToRad(180 - azimuth),
  );
}

export function localSky(site, time) {
  const observer = new Observer(site.lat, site.lon, site.height ?? 0);
  const date = new Date(time);
  const positions = bodies.map((name) => {
    // Equator of date with light travel, aberration and observer parallax.
    const eq = Equator(name, date, observer, true, true);
    const { azimuth, altitude } = Horizon(
      date,
      observer,
      eq.ra,
      eq.dec,
      "normal",
    );
    return {
      id: name.toLowerCase(),
      azimuth,
      altitude,
      distance: eq.dist,
      direction: skyPosition(azimuth, altitude),
    };
  });
  // The star dome stores J2000 (x,z,-y). Astronomy Engine returns basis
  // columns in north, west, up order; the camera uses east, up, south.
  const [x, y, z] = Rotation_EQJ_HOR(date, observer).rot.map(
    ([north, west, up]) => new Vector3(-west, up, -north),
  );
  return { positions, stars: new Matrix4().makeBasis(x, z, y.negate()) };
}

// An estimated longer-axis field of view, corrected for the crop applied
// by object-fit: cover. Mobile browsers generally omit lens intrinsics.
export function cameraFov(w, h, videoWidth, videoHeight, lens) {
  const vw = videoWidth || w,
    vh = videoHeight || h;
  const scale = Math.max(w / vw, h / vh);
  return MathUtils.radToDeg(
    2 *
      Math.atan(
        (Math.tan(MathUtils.degToRad(lens / 2)) * h) /
          (scale * Math.max(vw, vh)),
      ),
  );
}

export function inFrame(target, w, h, ar) {
  return (
    target.visible &&
    target.x >= 0 &&
    target.y >= 0 &&
    target.x < w &&
    target.y < h &&
    (!ar || target.altitude >= 0)
  );
}
