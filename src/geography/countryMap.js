import { Vector3 } from "three";
import { landmarkMap } from "./landmarkMap";
import capitals from "./capitals.json";
import outlinesData from "./outlines.json";
import { earthPoint } from "./earthPoint";

// Each path stores alternating longitude and latitude in hundredths of a
// degree. Subdivide long straight borders so they follow the curved globe.
export function unpackPaths(paths) {
  return paths.map((path) => {
    const points = [earthPoint(path[1] / 100, path[0] / 100)];
    for (let i = 2; i < path.length; i += 2) {
      const x = path[i - 2],
        y = path[i - 1];
      const dx = path[i] - x,
        dy = path[i + 1] - y;
      const count = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 70));
      for (let j = 1; j <= count; j++) {
        points.push(
          earthPoint(
            (y + (dy * j) / count) / 100,
            (x + (dx * j) / count) / 100,
          ),
        );
      }
    }
    return points;
  });
}

const projected = new Vector3();
function drawPaths(ctx, paths, eye, matrix, w, h, coast) {
  ctx.beginPath();
  for (const path of paths) {
    let pen = false;
    for (const p of path) {
      // At the horizon the vector from the globe to the eye is tangent.
      if (p.dot(eye) <= 1) {
        pen = false;
        continue;
      }
      projected.copy(p).applyMatrix4(matrix);
      const x = ((1 + projected.x) * w) / 2,
        y = ((1 - projected.y) * h) / 2;
      if (pen) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
      pen = true;
    }
  }
  ctx.lineJoin = "round";
  ctx.lineWidth = coast ? 1.4 : 2;
  ctx.strokeStyle = coast ? "#06122355" : "#06122399";
  ctx.stroke();
  ctx.lineWidth = coast ? 0.65 : 1;
  ctx.strokeStyle = coast ? "#b4ecff99" : "#e0f6ffed";
  ctx.stroke();
}

export function countryMap(invalidate) {
  let outlines;
  function drawBoundaries(ctx, options, eye, matrix, w, h) {
    if (!options.countryBoundary) return;
    outlines ??= outlinesData.map(unpackPaths);
    drawPaths(ctx, outlines[1], eye, matrix, w, h, true);
    drawPaths(ctx, outlines[0], eye, matrix, w, h, false);
  }
  return landmarkMap(invalidate, capitals, "countryCapital", drawBoundaries);
}
