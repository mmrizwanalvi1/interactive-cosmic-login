import { Euler, Quaternion, Vector3, MathUtils } from "three";

const { degToRad, clamp } = MathUtils;
const upright = new Quaternion().setFromAxisAngle(
  new Vector3(1, 0, 0),
  -Math.PI / 2,
);
const screenAxis = new Vector3(0, 0, 1);
const up = new Vector3(0, 1, 0);

// Local horizon coordinates: east +X, up +Y, north -Z. Compensate for
// the rear-facing lens and the rotation of the screen in landscape.
export function devicePose({ alpha, beta, gamma }, angle) {
  if (![alpha, beta, gamma].every(Number.isFinite)) return null;
  return new Quaternion()
    .setFromEuler(
      new Euler(degToRad(beta), degToRad(alpha), -degToRad(gamma), "YXZ"),
    )
    .multiply(upright)
    .multiply(new Quaternion().setFromAxisAngle(screenAxis, -degToRad(angle)));
}

function heading(pose) {
  const forward = new Vector3(0, 0, -1).applyQuaternion(pose);
  if (Math.hypot(forward.x, forward.z) < 0.15) return null;
  return Math.atan2(forward.x, -forward.z);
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

export function solarLook(host, { ar, video, update, invalidate }) {
  const entered = Date.now();
  let pose, headingOffset, manualNorth, calibration, stream, timer, refresh;
  let disposed = false,
    absoluteEvents = false,
    lastStatus,
    yaw = 0,
    pitch = 0;
  const alignment = new Quaternion();
  const angles = new Euler(0, 0, 0, "YXZ");
  const state = {
    ar,
    entered,
    site: null,
    cameraReady: false,
    lens: 67,
    get time() {
      return ar ? Date.now() : entered;
    },
    get videoSize() {
      return [video.videoWidth, video.videoHeight];
    },
    get ready() {
      return Boolean(
        state.site &&
        !disposed &&
        (!ar ||
          (state.cameraReady &&
            pose &&
            (headingOffset != null || manualNorth != null))),
      );
    },
    get manual() {
      return !ar && !pose;
    },
    track(id, report, cancel) {
      const guide = { id, report, cancel };
      state.guide = guide;
      invalidate();
      return () => {
        if (state.guide !== guide) return;
        state.guide = null;
        invalidate();
      };
    },
    location,
    alignNorth,
    point,
    followPhone() {
      calibration = null;
      notify({ offsetView: false });
    },
    initialView(position) {
      if (ar || calibration || pose) return;
      yaw = -degToRad(position.azimuth);
      pitch = degToRad(position.altitude);
    },
    aim,
    drag(dx, dy) {
      if (ar) return;
      if (!calibration) {
        if (pose) {
          const a = new Euler().setFromQuaternion(pose, "YXZ");
          point(-MathUtils.radToDeg(a.y), MathUtils.radToDeg(a.x));
        } else {
          calibration = {};
          notify({ offsetView: true });
        }
      }
      yaw += dx * 0.005;
      pitch = clamp(pitch + dy * 0.005, -Math.PI / 2, Math.PI / 2);
      invalidate();
    },
    setLens(value) {
      state.lens = value;
      invalidate();
    },
    dispose,
  };
  function notify(patch) {
    if (!disposed) {
      update(patch);
      invalidate();
    }
  }
  function status(value) {
    if (value === lastStatus) return;
    lastStatus = value;
    notify({ sensor: value });
  }
  function location(site) {
    if (
      disposed ||
      !Number.isFinite(site.lat) ||
      !Number.isFinite(site.lon) ||
      Math.abs(site.lat) > 90 ||
      Math.abs(site.lon) > 180
    )
      return;
    state.site = site;
    notify({ site, needsLocation: false });
  }
  function locate() {
    const fail = () => {
      if (!state.site) notify({ needsLocation: true });
    };
    if (!host.navigator.geolocation || !host.isSecureContext) return fail();
    try {
      host.navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          if (!state.site)
            location({
              lat: coords.latitude,
              lon: coords.longitude,
              height: coords.altitude ?? 0,
            });
        },
        fail,
        { maximumAge: 60000, timeout: 10000 },
      );
    } catch {
      fail();
    }
  }
  function orient(event) {
    const next = devicePose(
      event,
      host.orientation ?? host.screen.orientation?.angle ?? 0,
    );
    if (!next || disposed) return;
    if (event.absolute || event.type === "deviceorientationabsolute") {
      if (!absoluteEvents) {
        // A new sensor reference invalidates a relative north correction.
        manualNorth = null;
        absoluteEvents = true;
      }
      headingOffset = 0;
    } else if (absoluteEvents) {
      // Chrome may emit both relative and absolute events.
      return;
    } else if (
      headingOffset == null &&
      Number.isFinite(event.webkitCompassHeading) &&
      event.webkitCompassHeading >= 0 &&
      event.webkitCompassAccuracy !== -1
    ) {
      // WebKit alpha is relative. Anchor its yaw once to the compass, then
      // follow the gyro through tilt/roll without jumping at the zenith.
      const bearing = heading(next);
      if (bearing != null) {
        headingOffset = bearing - degToRad(event.webkitCompassHeading);
      }
    }
    clearTimeout(timer);
    pose = next;
    if (manualNorth == null && headingOffset != null)
      pose.premultiply(alignment.setFromAxisAngle(up, headingOffset));
    else if (manualNorth != null)
      pose.premultiply(alignment.setFromAxisAngle(up, manualNorth));
    if (calibration && !calibration.reference)
      calibration.reference = pose.clone().invert();
    status(
      manualNorth != null
        ? "aligned"
        : headingOffset != null
          ? "compass"
          : "relative",
    );
    invalidate();
  }
  function alignNorth() {
    if (!pose) return;
    const bearing = heading(pose);
    if (bearing == null) return status("level");
    manualNorth = (manualNorth ?? headingOffset ?? 0) + bearing;
    pose.premultiply(alignment.setFromAxisAngle(up, bearing));
    state.followPhone();
    status("aligned");
  }
  // A virtual-only jump changes the viewing direction, never the object positions.
  function point(azimuth, altitude) {
    if (ar) return;
    calibration = { reference: pose?.clone().invert() };
    yaw = -degToRad(azimuth);
    pitch = degToRad(altitude);
    notify({ offsetView: true });
  }
  function aim(camera) {
    if (!calibration && pose) camera.quaternion.copy(pose);
    else {
      camera.quaternion.setFromEuler(angles.set(pitch, yaw, 0));
      if (calibration?.reference)
        camera.quaternion.multiply(calibration.reference).multiply(pose);
    }
  }
  function stopCamera() {
    clearInterval(refresh);
    state.cameraReady = false;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.removeEventListener("ended", cameraFailure);
        track.stop();
      }
      stream = null;
    }
    if (video) {
      video.removeEventListener("resize", invalidate);
      video.srcObject = null;
    }
  }
  function cameraFailure(error) {
    if (disposed) return;
    stopCamera();
    notify({
      cameraReady: false,
      cameraError:
        error?.name === "NotAllowedError"
          ? "Camera access denied. Allow camera access and reopen Augmented Reality."
          : "Rear camera unavailable. Check camera access or try Virtual Mode.",
    });
  }
  async function camera() {
    try {
      const media = await host.navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { exact: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
        audio: false,
      });
      if (disposed) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = media;
      const track = stream.getVideoTracks()[0];
      if (!track || track.getSettings?.().facingMode === "user")
        return cameraFailure();
      track.addEventListener("ended", cameraFailure);
      video.addEventListener("resize", invalidate);
      video.srcObject = stream;
      await video.play();
      if (disposed || stream !== media) return;
      state.cameraReady = true;
      notify({ cameraReady: true });
      refresh = setInterval(invalidate, 15000);
    } catch (error) {
      cameraFailure(error);
    }
  }
  async function start() {
    const sensor = host.DeviceOrientationEvent;
    try {
      // Keep the iOS permission call inside the initiating tap.
      if (!host.isSecureContext || !sensor) status("unavailable");
      else if (
        sensor.requestPermission &&
        (await sensor.requestPermission()) !== "granted"
      )
        status("denied");
      else if (!disposed) {
        timer = setTimeout(() => status("unavailable"), 3500);
        host.addEventListener("deviceorientation", orient);
        host.addEventListener("deviceorientationabsolute", orient);
      }
    } catch {
      status("denied");
    }
    if (disposed) return;
    if (ar && (lastStatus === "denied" || lastStatus === "unavailable")) {
      notify({
        error: !host.isSecureContext
          ? "Augmented Reality requires HTTPS."
          : lastStatus === "denied"
            ? "Motion access denied. Allow motion and reopen AR."
            : "Orientation unavailable. Use a phone with motion sensors.",
      });
      return;
    }
    locate();
    if (ar) camera();
  }
  function dispose() {
    disposed = true;
    state.guide = null;
    clearTimeout(timer);
    host.removeEventListener("deviceorientation", orient);
    host.removeEventListener("deviceorientationabsolute", orient);
    if (ar) stopCamera();
  }
  start();
  return state;
}
