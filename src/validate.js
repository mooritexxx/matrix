function check(ok, msg) {
  if (!ok) throw Error(msg);
}
function vector(a, n, min, max) {
  check(
    Array.isArray(a) &&
      a.length === n &&
      a.every((v) => Number.isFinite(v) && v >= min && v <= max),
    "Invalid or oversized numeric buffer",
  );
}
function bounds(a) {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < a.length; i++) {
    const j = i % 3;
    min[j] = Math.min(min[j], a[i]);
    max[j] = Math.max(max[j], a[i]);
  }
  return { min, max };
}
function transformed(m, { min, max }) {
  check(
    m[3] === 0 && m[7] === 0 && m[11] === 0 && m[15] === 1,
    "Expected affine transform",
  );
  const lo = m.slice(12, 15),
    hi = lo.slice();
  for (let axis = 0; axis < 3; axis++)
    for (let k = 0; k < 3; k++) {
      const a = m[4 * k + axis];
      lo[axis] += a * (a < 0 ? max : min)[k];
      hi[axis] += a * (a < 0 ? min : max)[k];
    }
  return { min: lo, max: hi };
}
export function shapes(s) {
  check(
    typeof s.live === "boolean" &&
      Array.isArray(s.parts) &&
      s.parts.length > 0 &&
      s.parts.length <= 384,
    "Expected 1–384 renderable objects",
  );
  if (s.clickTone !== undefined) vector([s.clickTone], 1, 80, 1200);
  const lights = s.lights ?? [];
  check(Array.isArray(lights) && lights.length <= 2, "Up to two lights");
  for (const l of lights) {
    vector(l, 8, -50, 256);
    vector(
      l.slice(0, 3).filter((_, i) => i !== 1),
      2,
      -50,
      50,
    );
    vector(l.slice(3, 6), 3, 0, 1);
    check(
      l[1] >= 0 &&
        l[6] >= 0 &&
        l[7] > 0 &&
        l[7] <= 40 &&
        Math.abs(l[0]) + l[7] <= 50 &&
        Math.abs(l[2]) + l[7] <= 50,
      "Keep point light range in plot",
    );
  }
  let count = 0,
    pixels = 0,
    dynamic = 0;
  return s.parts.map((p) => {
    check(
      ["mesh", "line", "loop", "segments", "points"].includes(p.kind),
      "Unknown primitive",
    );
    const a = p.positions,
      n = a.length / 3;
    check(n > 0 && Number.isInteger(n), "Expected xyz coordinates");
    vector(a, n * 3, -500, 500);
    if (p.indices !== null) {
      vector(p.indices, p.indices.length, 0, n - 1);
      check(p.indices.every(Number.isInteger), "Invalid index");
    }
    let box = bounds(a);
    if (p.texture) {
      const { width, height, rgba, uv, flip } = p.texture;
      check(
        Number.isInteger(width) &&
          Number.isInteger(height) &&
          width > 0 &&
          height > 0 &&
          width <= 256 &&
          height <= 256 &&
          typeof flip === "boolean" &&
          (pixels += width * height) <= 262144,
        "Texture budget exceeded",
      );
      vector(rgba, width * height * 4, 0, 255);
      vector(uv, n * 2, -1000, 1000);
    }
    let copies = 1;
    if (p.instances) {
      copies = p.instances.length / 16;
      check(
        Number.isInteger(copies) &&
          copies > 0 &&
          copies <= 4096 &&
          p.kind === "mesh" &&
          !p.dynamic,
        "Invalid instances",
      );
      vector(p.instances, copies * 16, -500, 500);
      if (p.instanceColors) vector(p.instanceColors, copies * 3, 0, 1);
      const corners = [];
      for (let i = 0; i < copies; i++) {
        const b = transformed(p.instances.slice(i * 16, i * 16 + 16), box);
        corners.push(...b.min, ...b.max);
      }
      box = bounds(corners);
    }
    count += Math.max(n, p.indices?.length ?? 0) * copies;
    check(count <= 600000, "Over 600,000 vertices/indices including instances");
    if (p.dynamic) check((dynamic += n) <= 1000, "Up to 1000 dynamic vertices");
    if (p.normals !== null) vector(p.normals, n * 3, -2, 2);
    if (p.colors !== null) vector(p.colors, n * 3, 0, 1);
    vector(p.emissive, 3, 0, 1);
    vector([p.roughness, p.metalness], 2, 0, 1);
    vector([p.size], 1, 0, 4);
    for (const k of ["basic", "wire", "flat"])
      check(typeof p[k] === "boolean", "Invalid material");
    return { ...box, dynamic: p.dynamic ? n : 0 };
  });
}
export function validateFrame(frame, boxes, positions = null) {
  check(
    Array.isArray(frame) && frame.length === boxes.length,
    "Unexpected frame length",
  );
  frame.forEach((m, i) => {
    vector(m, 21, -1000, 1000);
    vector(m.slice(16), 5, 0, 1);
    let box = boxes[i];
    if (positions && box.dynamic) {
      vector(positions[i], box.dynamic * 3, -500, 500);
      box = bounds(positions[i]);
    }
    const { min, max } = transformed(m, box);
    for (let j = 0; j < 3; j++)
      check(
        min[j] >= (j === 1 ? -0.001 : -50.001) &&
          max[j] <= (j === 1 ? 256.001 : 50.001),
        "Object " + i + " exceeds plot bounds (±50 x/z, 0–256 y)",
      );
  });
  return frame;
}
