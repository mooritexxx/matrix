// Offline orthographic proof of the validated frame. Uses only geometry and
// colour data from the sandbox, never imports or runs plot files in Node.
import { PNG } from "pngjs";
import { Box3, Color, Matrix4, Vector3 } from "three";

import { physics } from "../src/physics.js";
import { solidSurface } from "../src/walk.js";
import { size as plotSize } from "../src/config.js";
const size = 768;
export function preview(scene, angle = 32, overhead = false) {
  const image = new PNG({ width: size, height: size });
  const depth = new Float32Array(size * size).fill(-Infinity);
  const view = new Matrix4()
    .makeRotationX(overhead ? Math.PI / 2 : 0.36)
    .multiply(new Matrix4().makeRotationY((-angle * Math.PI) / 180));
  const bounds = new Box3();
  const draws = [];
  for (let i = 0; i < scene.parts.length; i++) {
    const p = scene.parts[i],
      m = scene.frame[i];
    const solid = p.kind === "mesh" && solidSurface(p.collision, p.wire, m[19]);
    if (!m[20] || (!m[19] && !(overhead && solid))) continue;
    const world = view.clone().multiply(new Matrix4().fromArray(m));
    for (let j = 0; j < (p.instances?.length ?? 16); j += 16) {
      const transform = p.instances
        ? world.clone().multiply(new Matrix4().fromArray(p.instances, j))
        : world;
      const color = new Color().fromArray(m, 16);
      if (p.instanceColors)
        color.multiply(new Color().fromArray(p.instanceColors, (j / 16) * 3));
      const vertices = [];
      for (let k = 0; k < p.positions.length; k += 3) {
        const v = new Vector3()
          .fromArray(p.positions, k)
          .applyMatrix4(transform);
        bounds.expandByPoint(v);
        vertices.push(v);
      }
      draws.push({ p, color, vertices, solid, opacity: overhead ? 1 : m[19] });
    }
  }
  if (!overhead && bounds.isEmpty())
    throw Error("Preview needs at least one visible object in build()");
  const center = bounds.getCenter(new Vector3()),
    span = bounds.getSize(new Vector3());
  if (overhead) center.set(0, 0, 0);
  const scale = overhead
    ? size / plotSize
    : (size * 0.88) / Math.max(span.x, span.y, 0.01);
  for (let n = 0; !overhead && n < depth.length; n++) {
    const light = 1 - Math.floor(n / size) / size;
    image.data.set(
      [15 + 20 * light, 27 + 28 * light, 38 + 35 * light, 255],
      4 * n,
    );
  }
  // Bound work even for degenerate plots with thousands of overlapping faces.
  let budget = 80000000;
  const paint = (x, y, z, c, alpha) => {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const idx = y * size + x;
    if (z < depth[idx]) return;
    if (overhead) image.data[4 * idx + 3] = 255;
    if (alpha >= 0.99) depth[idx] = z;
    for (let channel = 0; channel < 3; channel++) {
      const k = 4 * idx + channel;
      image.data[k] = image.data[k] * (1 - alpha) + c[channel] * alpha;
    }
  };
  function line(a, b, c, opacity) {
    const steps = Math.max(
      1,
      Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y))),
    );
    budget -= steps;
    if (budget < 0) throw Error("Preview too complex. Validation passed.");
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      paint(
        Math.round(a.x + (b.x - a.x) * f),
        Math.round(a.y + (b.y - a.y) * f),
        a.z + (b.z - a.z) * f,
        c,
        opacity,
      );
    }
  }
  const sun = new Vector3(-0.45, -0.76, 0.48).normalize();
  const u = new Vector3(),
    v = new Vector3(),
    tint = new Color(),
    shade = new Color();
  function triangle(a, b, d, c, opacity) {
    const left = Math.ceil(Math.min(a.x, b.x, d.x)),
      right = Math.floor(Math.max(a.x, b.x, d.x));
    const top = Math.ceil(Math.min(a.y, b.y, d.y)),
      bottom = Math.floor(Math.max(a.y, b.y, d.y));
    const ux = b.x - a.x,
      uy = b.y - a.y,
      vx = d.x - a.x,
      vy = d.y - a.y;
    const det = ux * vy - uy * vx;
    if (Math.abs(det) < 1e-9) return;
    budget -= (right - left + 1) * (bottom - top + 1);
    if (budget < 0) throw Error("Preview too complex. Validation passed.");
    for (let y = top; y <= bottom; y++)
      for (let x = left; x <= right; x++) {
        const s = ((x - a.x) * vy - (y - a.y) * vx) / det;
        const t = (ux * (y - a.y) - uy * (x - a.x)) / det;
        if (s >= -1e-7 && t >= -1e-7 && s + t <= 1.0000001)
          paint(x, y, a.z + s * (b.z - a.z) + t * (d.z - a.z), c, opacity);
      }
  }
  draws.sort((a, b) => b.opacity - a.opacity);
  for (const { p, color, vertices, solid, opacity } of draws) {
    for (const point of vertices) {
      point.sub(center);
      point.x = size / 2 + point.x * scale;
      point.y = size / 2 - point.y * scale;
    }
    const n = p.indices?.length ?? vertices.length;
    const at = (k) => (p.indices ? p.indices[k % n] : k % n);
    const step = p.kind === "mesh" ? 3 : p.kind === "segments" ? 2 : 1;
    const end = p.kind === "line" ? n - 1 : n;
    for (let i = 0; i + step <= end; i += step) {
      const index = at(i),
        a = vertices[index],
        b = vertices[at(i + 1)],
        d = vertices[at(i + 2)];
      if (overhead && p.kind === "mesh") {
        const normal = u.subVectors(b, a).cross(v.subVectors(d, a)).normalize();
        const steep =
          Math.abs(normal.z) < Math.cos((physics.maxSlope * Math.PI) / 180);
        const rgb = !solid
          ? [163, 177, 183]
          : steep
            ? [235, 104, 91]
            : [47, 141, 104];
        if (!p.wire || solid) triangle(a, b, d, rgb, 1);
        if (steep || (p.wire && !solid)) {
          line(a, b, rgb, 1);
          line(b, d, rgb, 1);
          line(d, a, rgb, 1);
        }
        continue;
      }
      shade.copy(color);
      if (p.colors) shade.multiply(tint.fromArray(p.colors, index * 3));
      if (p.kind === "mesh" && !p.basic) {
        const normal = u.subVectors(b, a).cross(v.subVectors(d, a)).normalize();
        if (normal.z < 0) normal.negate();
        shade
          .multiplyScalar(0.43 + 0.85 * Math.max(0, normal.dot(sun)))
          .add(tint.fromArray(p.emissive));
      }
      const rgb = overhead
        ? [163, 177, 183]
        : shade
            .convertLinearToSRGB()
            .toArray()
            .map((x) => Math.min(255, Math.round(x * 255)));
      if (p.kind === "points") {
        const r = Math.min(3, Math.round(p.size / 2));
        for (let x = -r; x <= r; x++)
          for (let y = -r; y <= r; y++)
            paint(Math.round(a.x) + x, Math.round(a.y) + y, a.z, rgb, opacity);
      } else if (p.kind !== "mesh") line(a, b, rgb, opacity);
      else if (p.wire) {
        line(a, b, rgb, opacity);
        line(b, d, rgb, opacity);
        line(d, a, rgb, opacity);
      } else triangle(a, b, d, rgb, opacity);
    }
  }
  return PNG.sync.write(image);
}
