import * as T from "three";
import { guideStars, skyObjects } from "../sky/guideStars";
import { skyDome } from "../sky/dome";
import { compass, wrap } from "../sky/astronomy";
import { makeBody } from "./materials";
import { drawLabels, projectTargets } from "./space";
import { directionCue } from "./guidance";
import { localSky, cameraFov, inFrame } from "./ephemeris";

// A bright core and a dark rim keep the marker visible against the
// virtual sky and against light areas of the camera feed.
function starMarker(geometry, bv) {
  const tint = bv > 1 ? 0xffb47c : bv > 0.5 ? 0xffe3ab : 0xb3daff;
  return new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { tint: { value: new T.Color(tint).convertLinearToSRGB() } },
      vertexShader: `
        varying vec2 offset;
        void main() {
          offset = position.xy;
          vec4 center = modelViewMatrix[3];
          center.xy += offset * length(modelMatrix[0].xyz);
          gl_Position = projectionMatrix * center;
        }`,
      fragmentShader: `
        uniform vec3 tint;
        varying vec2 offset;
        void main() {
          float d = length(offset);
          float rays = exp(-abs(offset.x * offset.y) * 46.);
          float glow = (1. - smoothstep(.15, 1., d)) * (.35 + .65 * rays);
          float core = 1. - smoothstep(.23, .34, d);
          vec3 color = mix(vec3(.03, .06, .12), tint, max(core, glow));
          gl_FragColor = vec4(color, max(glow, 1. - smoothstep(.31, .52, d)));
        }`,
    }),
  );
}

function bearing(direction) {
  return wrap(T.MathUtils.radToDeg(Math.atan2(direction.x, -direction.z)));
}

function elevation(direction) {
  return T.MathUtils.radToDeg(Math.asin(T.MathUtils.clamp(direction.y, -1, 1)));
}

function horizon() {
  return new T.Mesh(
    new T.SphereGeometry(600, 32, 16),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `
      varying vec3 dir;
      void main(){
        dir=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
      fragmentShader: `
      varying vec3 dir;
      void main(){
        float h=normalize(dir).y;
        vec3 base=mix(vec3(.018,.046,.072),vec3(.007,.013,.04),step(0.,h));
        vec3 haze=vec3(.06,.15,.23)*exp(-abs(h)*6.);
        vec3 line=vec3(.34,.65,.82)*(1.-smoothstep(.0,.003,abs(h)));
        gl_FragColor=vec4(base+haze+line,1.);
      }`,
    }),
  );
}

export function observedSky(env, look, update, readout) {
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(60, 1, 0.1, 800);
  const dome = look.ar ? null : skyDome();
  if (dome) scene.add(dome, horizon());
  const plane = new T.PlaneGeometry(2, 2);
  const targets = skyObjects.map((item, index) => {
    if (item.constellation) {
      const mesh = starMarker(plane, item.bv);
      scene.add(mesh);
      return { mesh, item, index, pixelsAtCenter: 9 - item.magnitude };
    }
    const light = { value: new T.Vector3() };
    const mesh = makeBody(
      item,
      { ...env, uniforms: { ...env.uniforms, lightDir: light } },
      true,
    );
    scene.add(mesh);
    const large = item.id === "sun" || item.id === "moon";
    return {
      mesh,
      item,
      index,
      light,
      pixelsAtCenter: (large ? 19 : 11) * (look.ar ? 0.72 : 1),
    };
  });
  let lastTime, lastSite, lastCount;
  const forward = new T.Vector3();
  function positionObjects(time) {
    lastTime = time;
    lastSite = look.site;
    const { positions, stars } = localSky(look.site, time);
    if (dome) {
      dome.setRotationFromMatrix(stars);
      // A screen without a motion sensor starts on the highest body.
      look.initialView(
        positions.reduce((a, b) => (a.altitude > b.altitude ? a : b)),
      );
    }
    // Apply the very same J2000 rotation as the constellation lines.
    // Stars have no Solar System distance, phase or parallax calculation.
    for (const item of guideStars) {
      const direction = item.point.clone().applyMatrix4(stars);
      positions.push({
        id: item.id,
        direction,
        azimuth: bearing(direction),
        altitude: elevation(direction),
      });
    }
    const sun = positions[0];
    for (const [i, t] of targets.entries()) {
      const p = positions[i];
      p.item = t.item;
      t.altitude = p.altitude;
      if (t.item.constellation) {
        t.mesh.position.copy(p.direction).multiplyScalar(390);
        continue;
      }
      // Preserve apparent direction and depth ordering while making very
      // small discs large enough to identify. Never displace a marker.
      t.mesh.position
        .copy(p.direction)
        .multiplyScalar(90 + 8 * Math.log10(p.distance));
      t.mesh.lookAt(0, 0, 0);
      t.mesh.rotateY(t.item.id === "moon" ? -Math.PI / 2 : Math.PI / 2);
      t.mesh.rotateZ(-T.MathUtils.degToRad(t.item.tilt || 0));
      t.light.value
        .copy(sun.direction)
        .multiplyScalar(sun.distance)
        .addScaledVector(p.direction, -p.distance)
        .normalize();
    }
    update({ positions, time });
  }
  function draw(renderer, w, h, labels, options) {
    if (!look.ready) {
      renderer.clear();
      if (readout.current) readout.current.textContent = "";
      for (const t of targets) {
        t.visible = false;
        if (labels) labels.children[t.index].hidden = true;
      }
      return;
    }
    const time = look.time;
    if (
      lastSite !== look.site ||
      (look.ar && Math.abs(time - lastTime) >= 14000)
    )
      positionObjects(time);
    camera.aspect = w / h;
    camera.fov = look.ar
      ? cameraFov(w, h, ...look.videoSize, look.lens)
      : h > w
        ? 84
        : 62;
    camera.updateProjectionMatrix();
    look.aim(camera);
    camera.updateMatrixWorld();
    if (dome) {
      dome.visible = options.stars || options.constellations;
      dome.children[0].visible = options.constellations;
    }
    const focal = (h * camera.projectionMatrix.elements[5]) / 2;
    for (const t of targets) {
      t.radius = (t.pixelsAtCenter * t.mesh.position.length()) / focal;
      t.mesh.scale.setScalar(t.radius);
      t.mesh.visible = true;
    }
    projectTargets(targets, camera, w, h);
    let count = 0;
    for (const t of targets) {
      t.mesh.visible = t.visible = inFrame(t, w, h, look.ar);
      if (t.visible) count++;
    }
    if (count !== lastCount) {
      lastCount = count;
      update({ count });
    }
    if (readout.current) {
      camera.getWorldDirection(forward);
      const az = bearing(forward);
      const alt = Math.round(elevation(forward));
      const text =
        compass(az) +
        " " +
        (Math.round(az) % 360) +
        "° · " +
        (alt > 0 ? "+" : "") +
        alt +
        "°";
      if (readout.current.textContent !== text)
        readout.current.textContent = text;
    }
    if (labels) drawLabels(targets, labels, w, h, false, true);
    const guide = look.guide;
    if (guide) {
      const target = targets.find((t) => t.item.id === guide.id);
      const cue = directionCue(camera, target, w, h, guide.cue, look.manual);
      if (labels && target.visible) labels.children[target.index].hidden = true;
      guide.cue = cue;
      guide.report(cue);
    }
    renderer.render(scene, camera);
  }
  return { scene, targets, draw };
}
