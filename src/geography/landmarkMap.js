import { Matrix4, Vector3, MathUtils } from "three";
import { earthPoint } from "./earthPoint";

const projected = new Vector3();

function drawMarkers(ctx, visible, w, h, labels, selected) {
  const compact = w < 800;
  const portrait = compact && h > w;
  // Keep names out of the toolbar, object inspector, header and dock.
  const leftEdge = portrait ? 6 : Math.min(445, Math.max(350, w * 0.3));
  const rightEdge = w - (portrait ? 53 : Math.max(26, w * 0.033) + 55);
  const topEdge = compact || h <= 600 ? 66 : 94;
  const bottomEdge = h * (portrait ? 0.54 : 0.77);
  ctx.font = `700 ${compact ? 10 : 12}px "Manrope Variable", sans-serif`;
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  let popup;
  const occupied = [];
  if (selected && visible.includes(selected)) {
    const text = selected.name + " · " + selected.detail;
    const width = ctx.measureText(text).width + 22;
    const x = MathUtils.clamp(
      selected.x - width / 2,
      4,
      Math.max(4, rightEdge - width),
    );
    const y = selected.y < topEdge + 40 ? selected.y + 12 : selected.y - 40;
    popup = { x, y, width, text };
    occupied.push({ left: x, right: x + width, y: y + 14 });
  }
  for (const place of visible) {
    const { x, y } = place;
    ctx.beginPath();
    ctx.arc(x, y, place === selected ? 5 : compact ? 2 : 2.6, 0, Math.PI * 2);
    ctx.fillStyle = place.color;
    ctx.fill();
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = "#201702";
    ctx.stroke();
  }
  if (labels) {
    for (const place of visible) {
      const { x, y, name } = place;
      if (
        place === selected ||
        y < topEdge ||
        y > bottomEdge ||
        x < leftEdge ||
        x > rightEdge
      )
        continue;
      const width = ctx.measureText(name).width;
      // Reserve both labels and dots so a name never covers a nearby marker.
      const left = [x + 6, x - width - 6].find(
        (l) =>
          l > leftEdge &&
          l + width < rightEdge &&
          !occupied.some(
            (b) =>
              Math.abs(y - b.y) < 24 &&
              l < b.right + 16 &&
              l + width + 16 > b.left,
          ) &&
          !visible.some(
            (c) =>
              c !== place &&
              Math.abs(y - c.y) < 10 &&
              c.x > l - 5 &&
              c.x < l + width + 5,
          ),
      );
      if (left == null) continue;
      occupied.push({ left, right: left + width, y });
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#07121ee0";
      ctx.strokeText(name, left, y);
      ctx.fillStyle = "#fff6da";
      ctx.fillText(name, left, y);
      place.labelLeft = left;
      place.labelRight = left + width;
    }
  }
  if (popup) {
    const { x, y, width, text } = popup;
    ctx.beginPath();
    ctx.roundRect(x, y, width, 28, 10);
    ctx.fillStyle = "#07121ef5";
    ctx.fill();
    ctx.fillStyle = selected.color;
    ctx.fillText(text, x + 11, y + 14);
  }
}

export function landmarkMap(invalidate, rows, toggle, drawBase) {
  const places = rows.map(([name, detail, lat, lon, color = "#ffe599"]) => ({
    name,
    detail,
    color,
    position: earthPoint(lat, lon),
  }));
  const eye = new Vector3(),
    matrix = new Matrix4();
  let visible = [],
    selected;

  function reset() {
    visible = [];
    selected = null;
  }
  function draw(canvas, options, rotation, camera, w, h, ratio) {
    const ctx = canvas.getContext("2d");
    if (canvas.width !== Math.round(w * ratio))
      canvas.width = Math.round(w * ratio);
    if (canvas.height !== Math.round(h * ratio))
      canvas.height = Math.round(h * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, w, h);
    eye.copy(camera.position).applyQuaternion(rotation.clone().invert());
    matrix
      .makeRotationFromQuaternion(rotation)
      .premultiply(camera.matrixWorldInverse)
      .premultiply(camera.projectionMatrix);
    drawBase?.(ctx, options, eye, matrix, w, h);
    if (!options[toggle]) return reset();
    visible = [];
    for (const place of places) {
      if (place.position.dot(eye) <= 1) continue;
      projected.copy(place.position).applyMatrix4(matrix);
      if (Math.abs(projected.x) > 1 || Math.abs(projected.y) > 1) continue;
      place.x = ((1 + projected.x) * w) / 2;
      place.y = ((1 - projected.y) * h) / 2;
      place.labelLeft = place.labelRight = undefined;
      visible.push(place);
    }
    drawMarkers(ctx, visible, w, h, options.labels, selected);
  }
  function pick(x, y, touch) {
    let best = touch ? 14 : 7,
      hit;
    for (const c of visible) {
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < best) {
        hit = c;
        best = d;
      }
    }
    hit ||= visible.find(
      (c) => x >= c.labelLeft && x <= c.labelRight && Math.abs(c.y - y) <= 8,
    );
    selected = hit === selected ? null : hit;
    invalidate();
    return Boolean(hit);
  }
  return { draw, pick, reset };
}
