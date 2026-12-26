import { Vector3 } from "three";
import { constellations, stars, rad, viewingAxes } from "./astronomy";

// A stereographic map preserves local angles. A 180° field looking
// straight up puts the entire local horizon on a circle.
export function drawSky(canvas, frame, view, selected, layers) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  const ratio = Math.min(window.devicePixelRatio, 2);
  if (
    canvas.width !== Math.round(w * ratio) ||
    canvas.height !== Math.round(h * ratio)
  ) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const ctx = canvas.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const { right, top, forward } = viewingAxes(frame, view.az, view.alt);
  const mobile = w < 740 && h > w;
  const panel = layers.details && !view.all;
  const cx = w * (panel && !mobile ? 0.594 : 0.5),
    cy = h * (panel && mobile ? 0.399 : 0.5);
  const span = Math.min(
    w * (mobile ? 0.9 : panel ? 0.615 : 0.88),
    h * (mobile && panel ? 0.51 : 0.72),
  );
  const focal = span / (2 * Math.tan((view.fov * rad) / 4));
  const project = (point) => {
    const z = point.dot(forward);
    if (z < -0.925 || (view.all && z < -0.00001)) return null;
    const scale = focal / (1 + z);
    return {
      x: cx + point.dot(right) * scale,
      y: cy - point.dot(top) * scale,
      above: point.dot(frame.up) >= 0,
    };
  };
  const onScreen = (p) =>
    p && p.x > -6 && p.y > -6 && p.x < w + 6 && p.y < h + 6;
  const hits = [];
  const light = ctx.createRadialGradient(
    cx,
    cy,
    0,
    cx,
    cy,
    Math.max(w, h) * 0.7,
  );
  light.addColorStop(0, "#0b192e");
  light.addColorStop(0.6, "#050d1b");
  light.addColorStop(1, "#02050b");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, w, h);

  // Soft unresolved starlight along the Galactic equator.
  ctx.globalCompositeOperation = "lighter";
  for (const p of dust) {
    const s = project(p);
    if (!onScreen(s)) continue;
    const radius = Math.min(300, focal * 0.23);
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, radius);
    g.addColorStop(0, "#4568a30b");
    g.addColorStop(1, "#17254100");
    ctx.fillStyle = g;
    ctx.fillRect(s.x - radius, s.y - radius, radius * 2, radius * 2);
  }
  ctx.globalCompositeOperation = "source-over";

  const coords = stars.map((star) => project(star.point));
  const active = new Set(layers.lines ? selected.ids : []);
  function path(points, color, width, figure) {
    ctx.beginPath();
    let prev;
    for (const p of points) {
      if (prev && p && Math.hypot(prev.x - p.x, prev.y - p.y) < focal * 2) {
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(p.x, p.y);
        if (figure) hits.push({ a: prev, b: p, figure });
      }
      prev = p;
    }
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  const ordered = [...constellations.filter((f) => f !== selected), selected];
  if (layers.bounds) {
    ctx.setLineDash([4, 5]);
    for (const f of ordered)
      for (const loop of f.boundaries)
        path(
          loop.map(project),
          f === selected ? "#efc383bc" : "#9db5cf4a",
          1,
          f,
        );
    ctx.setLineDash([]);
  }
  if (layers.lines) {
    for (const f of ordered) {
      const chosen = f === selected;
      for (const line of f.lines) {
        const points = line.map((i) => coords[i]);
        if (chosen) path(points, "#66caff1f", 6);
        path(points, chosen ? "#8edcff" : "#76a6d479", chosen ? 1.65 : 1, f);
      }
    }
  }
  for (let i = stars.length - 1; i >= 0; i--) {
    const p = coords[i];
    if (!onScreen(p)) continue;
    const { mag, bv } = stars[i];
    const bright = active.has(i);
    const color =
      bv > 1.25
        ? "#ffb780"
        : bv > 0.65
          ? "#ffe5c0"
          : bv < 0.05
            ? "#9cc9ff"
            : "#dceaff";
    const size = Math.max(bright ? 1.85 : 0.55, 3.2 - mag * 0.46);
    if (mag < 3 || bright) {
      const halo = size * (bright ? 6.5 : 5);
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, halo);
      g.addColorStop(0, color + "ad");
      g.addColorStop(0.26, color + "35");
      g.addColorStop(1, color + "00");
      ctx.fillStyle = g;
      ctx.fillRect(p.x - halo, p.y - halo, 2 * halo, 2 * halo);
    }
    ctx.fillStyle = color;
    ctx.globalAlpha = bright ? 1 : Math.min(1, 1.8 - mag * 0.22);
    ctx.beginPath();
    ctx.arc(p.x, p.y, size, 0, 2 * Math.PI);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (mag < 1.7 || bright) {
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(p.x, p.y, size * 0.57, 0, 2 * Math.PI);
      ctx.fill();
    }
  }

  // In projection, the horizon is a circle (a straight line at altitude 0).
  const sin = Math.sin(view.alt * rad);
  const horizon = new Path2D();
  if (Math.abs(sin) < 0.0001) horizon.rect(-2, cy, w + 4, h);
  else {
    if (sin > 0) horizon.rect(-1, -1, w + 2, h + 2);
    horizon.arc(
      cx,
      cy - focal / Math.tan(view.alt * rad),
      focal / Math.abs(sin),
      0,
      Math.PI * 2,
    );
  }
  ctx.fillStyle = view.all ? "#02060c" : "#090c1668";
  ctx.fill(horizon, "evenodd");
  ctx.beginPath();
  if (Math.abs(sin) < 0.0001) {
    ctx.moveTo(0, cy);
    ctx.lineTo(w, cy);
  } else
    ctx.arc(
      cx,
      cy - focal / Math.tan(view.alt * rad),
      focal / Math.abs(sin),
      0,
      Math.PI * 2,
    );
  ctx.strokeStyle = "#7ed2c5ad";
  ctx.lineWidth = 1.3;
  ctx.stroke();

  const boxes = [];
  function text(p, name, color, size, figure, offset = 0) {
    if (!onScreen(p)) return;
    ctx.font = "600 " + size + "px Manrope Variable, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const half = ctx.measureText(name).width / 2 + 6;
    const x = p.x,
      y = p.y + offset;
    if (
      panel &&
      (mobile
        ? y > h - 245
        : x - half < Math.max(250, w * 0.25) && Math.abs(y - h * 0.49) < 235)
    )
      return;
    if (
      x - half < 1 ||
      x + half > w ||
      y < 58 ||
      y > h - 68 ||
      (w > 860 &&
        h > 580 &&
        Math.abs(x - w * 0.5) < 185 + half &&
        Math.abs(y - (h * 0.966 - 69)) < 14) ||
      boxes.some(
        (b) => Math.abs(b.x - x) < half + b.half && Math.abs(b.y - y) < 18,
      )
    )
      return;
    boxes.push({ x, y, half });
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#030915dd";
    ctx.strokeText(name, x, y);
    ctx.fillStyle = color;
    ctx.fillText(name, x, y);
    if (figure)
      hits.push({ a: { x: x - half, y }, b: { x: x + half, y }, figure });
  }
  if (layers.names) {
    for (let n = 0; n < 8; n++) {
      const a = (n * Math.PI) / 4;
      const point = frame.north
        .clone()
        .multiplyScalar(Math.cos(a))
        .addScaledVector(frame.east, Math.sin(a));
      const p = project(point);
      if (p)
        text(
          p,
          ["N", "NE", "E", "SE", "S", "SW", "W", "NW"][n],
          "#86ebdf",
          12,
          null,
          -11,
        );
    }
    if (!view.all)
      for (const id of selected.keys)
        text(coords[id], stars[id].name, "#ffe3b1", 12, selected, 18);
    for (const f of ordered.reverse()) {
      const p = project(f.center);
      const chosen = f === selected;
      text(
        p,
        f.name,
        chosen ? "#b7ecff" : p?.above ? "#c2d5e9" : "#8492a8",
        chosen ? 16 : 12,
        f,
        -13,
      );
    }
  }
  return hits;
}

export function hitTest(hits, x, y, padding = 10) {
  let best = null;
  for (const { a, b, figure } of hits) {
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const t = Math.max(
      0,
      Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)),
    );
    const d = Math.hypot(x - a.x - t * dx, y - a.y - t * dy);
    if (d <= padding) {
      best = figure;
      padding = d;
    }
  }
  return best;
}

// Galactic-to-equatorial rotation, first two axes (J2000).
const dust = Array.from({ length: 230 }, (_, i) => {
  const t = (i * 2 * Math.PI) / 230,
    a = Math.cos(t),
    b = Math.sin(t);
  const p = new Vector3(
    -0.054876 * a + 0.494109 * b,
    -0.873437 * a - 0.44483 * b,
    -0.483835 * a + 0.746982 * b,
  );
  return p.addScalar(0.031 * Math.sin(i * 37)).normalize();
});
