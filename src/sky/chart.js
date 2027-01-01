import { Vector3 } from "three";
import { constellations, stars, rad, viewingAxes } from "./astronomy";

// A stereographic map preserves local angles. A 180° field looking
// straight up puts the entire local horizon on a circle.
export function drawSky(canvas, frame, view, selected, layers, camera = null) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return [];
  // Bound backing-store memory on high-DPI phones and large monitors.
  const ratio = Math.min(
    window.devicePixelRatio || 1,
    2,
    Math.sqrt(4000000 / (w * h)),
  );
  if (
    canvas.width !== Math.round(w * ratio) ||
    canvas.height !== Math.round(h * ratio)
  ) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Star chart canvas unavailable");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  const { right, top, forward } =
    camera?.axes ?? viewingAxes(frame, view.az, view.alt);
  const mobile = w < 740 && h > w;
  const panel = !camera && layers.details && !view.all;
  const cx = w * (panel && !mobile ? 0.594 : 0.5),
    cy = h * (panel && mobile ? 0.399 : 0.5);
  const span = Math.min(
    w * (mobile ? 0.9 : panel ? 0.615 : 0.88),
    h * (mobile && panel ? 0.51 : 0.72),
  );
  const focal = camera?.focal ?? span / (2 * Math.tan((view.fov * rad) / 4));
  const project =
    camera?.project ??
    ((point) => {
      const z = point.dot(forward);
      if (z < -0.925 || (view.all && z < -0.00001)) return null;
      const scale = focal / (1 + z);
      return {
        x: cx + point.dot(right) * scale,
        y: cy - point.dot(top) * scale,
        above: point.dot(frame.up) >= 0,
      };
    });
  const onScreen = (p) =>
    p && p.x > -6 && p.y > -6 && p.x < w + 6 && p.y < h + 6;
  const hits = [];
  if (camera) {
    ctx.clearRect(0, 0, w + 1, h + 1);
    if (!layers.lines && !layers.names && !layers.bounds) return [];
  } else {
    const light = ctx.createRadialGradient(
      cx,
      cy,
      0,
      cx,
      cy,
      Math.max(w, h) * 0.77,
    );
    light.addColorStop(0, "#10223a");
    light.addColorStop(0.55, "#060f21");
    light.addColorStop(1, "#02050e");
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, w + 1, h + 1);
    // Reuse a small, textured cloud of unresolved light. Rebuilding hundreds
    // of large radial gradients would block input during a drag.
    const radius = Math.min(310, focal * 0.27);
    ctx.globalCompositeOperation = "lighter";
    for (const point of dust) {
      const p = project(point);
      if (
        !p ||
        p.x < -radius ||
        p.y < -radius ||
        p.x > w + radius ||
        p.y > h + radius
      )
        continue;
      ctx.drawImage(
        stamp("galaxy"),
        p.x - radius,
        p.y - radius,
        radius * 2,
        radius * 2,
      );
    }
    ctx.globalCompositeOperation = "source-over";
  }

  const coords = stars.map((star, i) =>
    camera && star.mag > 2.6 && !endpoints.has(i) ? null : project(star.point),
  );
  const active = new Set(layers.lines ? selected.ids : []);
  function path(points, color, width, figure) {
    ctx.beginPath();
    let prev;
    for (const p of points) {
      if (
        prev &&
        p &&
        Math.max(prev.x, p.x) >= 0 &&
        Math.min(prev.x, p.x) <= w &&
        Math.max(prev.y, p.y) >= 0 &&
        Math.min(prev.y, p.y) <= h &&
        Math.hypot(prev.x - p.x, prev.y - p.y) < focal * 2
      ) {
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
      ctx.lineJoin = ctx.lineCap = "round";
      for (const line of f.lines) {
        const points = line.map((i) => coords[i]);
        if (camera) path(points, "#001023aa", chosen ? 5 : 3);
        if (chosen) path(points, "#5bdcff28", 7);
        path(
          points,
          chosen ? "#96ebff" : camera ? "#b5e2ffc9" : "#82aed368",
          chosen ? 1.7 : 1,
          f,
        );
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
    const size = Math.max(
      bright ? 2.05 : camera ? 1.4 : 0.48,
      3.25 - mag * 0.47,
    );
    if (camera) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, size + 1.4, 0, 2 * Math.PI);
      ctx.fillStyle = "#021125ce";
      ctx.fill();
    }
    if (mag < 3 || bright) {
      const halo = size * (bright ? 6.5 : 5);
      ctx.drawImage(stamp(color), p.x - halo, p.y - halo, halo * 2, halo * 2);
      if (bright && selected.keys.includes(i)) {
        ctx.strokeStyle = "#ffe5af9c";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, size + 4, 0, 2 * Math.PI);
        ctx.stroke();
      }
    }
    ctx.fillStyle = color;
    ctx.globalAlpha =
      bright || camera ? 1 : Math.max(0.18, Math.min(1, 1.78 - mag * 0.23));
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

  if (!camera) {
    // Near the horizon the projected circle can be millions of pixels wide.
    // Trace only its visible edge in that case, avoiding an oversized path.
    const sin = Math.sin(view.alt * rad);
    const radius = focal / Math.abs(sin);
    ctx.strokeStyle = "#7ed2c5ad";
    ctx.lineWidth = 1.3;
    ctx.fillStyle = view.all ? "#02060c" : "#090c1668";
    ctx.beginPath();
    if (radius > Math.max(w, h) * 4) {
      const middle = cy + focal * Math.tan((view.alt * rad) / 2);
      for (let i = 0; i <= 32; i++) {
        const x = (i * w) / 32;
        const square = (x - cx) ** 2;
        const sag = square / (radius + Math.sqrt(radius ** 2 - square));
        ctx.lineTo(x, middle - Math.sign(sin) * sag);
      }
      ctx.stroke();
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.fill();
    } else {
      ctx.arc(
        cx,
        cy - focal / Math.tan(view.alt * rad),
        radius,
        0,
        2 * Math.PI,
      );
      ctx.stroke();
      if (sin > 0) ctx.rect(-1, -1, w + 2, h + 2);
      ctx.fill("evenodd");
    }
  }
  const boxes = [];
  if (!camera && !view.all) {
    // Leave room for the zoom and re-center controls.
    const toolX = w - (mobile ? 28 : Math.max(26, w * 0.033) + 24);
    for (let i = -4; i <= 4; i++)
      boxes.push({ x: toolX, y: h * (mobile ? 0.35 : 0.5) + 20 * i, half: 27 });
  }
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
      y < (Math.abs(w / 2 - x) < 184 + half ? 111 : 68) ||
      y > h - (camera ? 115 : 72) ||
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
    if (camera || !view.all)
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
const dust = Array.from({ length: 54 }, (_, i) => {
  const t = (i * 2 * Math.PI) / 54,
    a = Math.cos(t),
    b = Math.sin(t);
  const p = new Vector3(
    -0.054876 * a + 0.494109 * b,
    -0.873437 * a - 0.44483 * b,
    -0.483835 * a + 0.746982 * b,
  );
  return p.addScalar(0.031 * Math.sin(i * 37)).normalize();
});

const endpoints = new Set(constellations.flatMap((figure) => figure.ids));
const stamps = new Map();

function stamp(color) {
  if (stamps.has(color)) return stamps.get(color);
  const sprite = document.createElement("canvas");
  const galaxy = color === "galaxy";
  const r = galaxy ? 128 : 32;
  sprite.width = sprite.height = r * 2;
  const ctx = sprite.getContext("2d");
  const glow = ctx.createRadialGradient(r, r, 0, r, r, r);
  glow.addColorStop(0, galaxy ? "#5365971e" : color + "b0");
  glow.addColorStop(0.32, galaxy ? "#66589712" : color + "32");
  glow.addColorStop(1, galaxy ? "#1a254000" : color + "00");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 2 * r, 2 * r);
  if (galaxy) {
    // Deterministic grain keeps the band stable while panning.
    for (let i = 1; i <= 1600; i++) {
      const d = Math.sqrt(i / 1600);
      const a = i * 2.39996 + Math.sin(i * 134.16);
      ctx.fillStyle = "rgba(170,194,229," + 0.26 * (1 - d) + ")";
      ctx.fillRect(
        r + r * d * Math.cos(a),
        r + r * d * Math.sin(a),
        0.65,
        0.65,
      );
    }
  }
  stamps.set(color, sprite);
  return sprite;
}
