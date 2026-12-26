import * as T from "three";
import { byId } from "../catalog";

// Illustrative orbital planes. Altitudes, marker sizes and time are exaggerated
// so the satellites remain distinct at the scale of the whole globe.
export const layers = [
  { id: "iss", label: "ISS", color: "#ffd181", size: 12 },
  { id: "hubble", label: "Hubble", color: "#ffd181", size: 12 },
  { id: "starlink", label: "Starlink", color: "#63e5ff", size: 7 },
  { id: "shower", label: "Meteors", color: "#ff9873", size: 9 },
];

const tau = Math.PI * 2;
const { degToRad } = T.MathUtils;
function plane(radius, inclination, node, tilt) {
  const rotation = new T.Euler(
    degToRad(inclination),
    node,
    -degToRad(tilt),
    "ZYX",
  );
  const u = new T.Vector3(radius, 0, 0).applyEuler(rotation);
  const v = new T.Vector3(0, 0, -radius).applyEuler(rotation);
  return (p, a) =>
    p.copy(u).multiplyScalar(Math.cos(a)).addScaledVector(v, Math.sin(a));
}

function markers(count, color, size) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute(
    "position",
    new T.BufferAttribute(new Float32Array(count * 3), 3),
  );
  const material = new T.ShaderMaterial({
    uniforms: { tint: { value: new T.Color(color) }, size: { value: size } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      uniform float size;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_PointSize = size;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      void main() {
        float r = length(gl_PointCoord - .5) * 2.;
        float core = 1. - smoothstep(.32, .57, r);
        vec3 light = mix(vec3(.004,.025,.06), tint, core);
        gl_FragColor = vec4(light, 1. - smoothstep(.57, 1., r));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new T.Points(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}

// Segment from camera to marker must clear the unit globe.
const delta = new T.Vector3();
export function obscured(camera, point) {
  delta.subVectors(point, camera);
  const along = -camera.dot(delta);
  return (
    along > 0 &&
    along < delta.lengthSq() &&
    camera.lengthSq() - (along * along) / delta.lengthSq() < 1
  );
}

export function nearEarth(tilt) {
  const group = new T.Group();
  const batches = layers.map(({ id, size, color }) => {
    const bodies = [],
      path = [];
    function orbit(radius, inc, node, phase, rate, count) {
      const at = plane(radius, inc, node, tilt);
      for (let i = 0; i < count; i++) {
        bodies.push({
          position: new T.Vector3(),
          move(p, t) {
            at(p, phase + (tau * i) / count + t * rate);
          },
        });
      }
      for (let j = 0; j <= 128; j++) {
        const p = at(new T.Vector3(), (tau * j) / 128);
        if (j) path.push(p);
        if (j < 128) path.push(p);
      }
    }
    if (id === "iss") orbit(1.1, 51.6, 0.45, -3.18, 0.055, 1);
    if (id === "hubble") orbit(1.14, 28.5, -0.42, -0.56, 0.052, 1);
    if (id === "starlink") {
      for (let i = 0; i < 8; i++)
        orbit(1.17, 53, (tau * i) / 8, i * 0.73, 0.048, 16);
    }
    if (id === "shower") {
      for (let i = 0; i < 12; i++) {
        const at = plane(1, 64, (tau * i) / 12, tilt);
        const tail = new T.Vector3(),
          head = new T.Vector3();
        path.push(tail, head);
        bodies.push({
          position: head,
          move(p, t) {
            const u = t * 0.38 + i / 12;
            const age = u % 1;
            const a = i * 2.4 + Math.floor(u) * 1.7;
            const start = Math.max(0, age - 0.32);
            at(p, a + age * 0.56).multiplyScalar(1.09 - 0.08 * age);
            at(tail, a + start * 0.56).multiplyScalar(1.09 - 0.08 * start);
          },
        });
      }
    }
    const dots = markers(bodies.length, color, size);
    const lines = new T.LineSegments(
      new T.BufferGeometry().setFromPoints(path),
      new T.LineBasicMaterial({
        color,
        transparent: true,
        depthWrite: false,
        opacity: id === "shower" ? 0.88 : id === "starlink" ? 0.16 : 0.36,
      }),
    );
    lines.frustumCulled = false;
    group.add(lines, dots);
    return { item: byId.get(id), bodies, dots, lines, size, path };
  });

  const screen = new T.Vector3();
  function update(time, options, camera, w, h, ratio, container) {
    const occupied = [];
    const portrait = w < 800 && h > w;
    batches.forEach((batch, index) => {
      const { item, bodies, dots, lines, size, path } = batch;
      const label = container?.children[index];
      dots.visible = lines.visible = options[item.id];
      if (!dots.visible) {
        if (label) label.hidden = true;
        return;
      }
      dots.material.uniforms.size.value = size * ratio;
      const attr = dots.geometry.attributes.position;
      let anchor;
      bodies.forEach((body, i) => {
        const p = body.position;
        body.move(p, time);
        attr.setXYZ(i, p.x, p.y, p.z);
        body.visible = !obscured(camera.position, p);
        if (!body.visible) return;
        screen.copy(p).project(camera);
        body.x = ((1 + screen.x) * w) / 2;
        body.y = ((1 - screen.y) * h) / 2;
        body.visible =
          Math.abs(screen.z) <= 1 &&
          Math.abs(screen.x) <= 1 &&
          Math.abs(screen.y) <= 1;
        if (!body.visible || !label || !options.labels) return;
        const { x, y } = body;
        if (
          x < (portrait ? 45 : w * 0.32) ||
          x > w - (portrait ? 80 : 130) ||
          y < (portrait ? 94 : 130) ||
          y > h * (portrait ? 0.49 : 0.73) ||
          occupied.some((a) => Math.abs(a.x - x) < 88 && Math.abs(a.y - y) < 32)
        )
          return;
        if (!anchor || body === batch.anchor) anchor = body;
      });
      attr.needsUpdate = true;
      if (item.id === "shower") {
        const trails = lines.geometry.attributes.position;
        path.forEach((p, i) => trails.setXYZ(i, p.x, p.y, p.z));
        trails.needsUpdate = true;
      }
      if (label) label.hidden = !anchor;
      if (anchor) {
        batch.anchor = anchor;
        occupied.push(anchor);
        label.style.transform = `translate3d(${anchor.x}px,${anchor.y + 7}px,0) translateX(-50%)`;
      }
    });
  }
  function hit(x, y, touch) {
    if (!group.visible) return;
    let result,
      best = Infinity;
    for (const { item, dots, bodies, size } of batches) {
      if (!dots.visible) continue;
      for (const b of bodies) {
        if (!b.visible) continue;
        const d = Math.hypot(b.x - x, b.y - y);
        if (d < best && d < (touch ? 17 : size)) {
          result = { item };
          best = d;
        }
      }
    }
    return result;
  }
  return { group, update, hit };
}
