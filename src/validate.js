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
export function shapes(s) {
  check(
    typeof s.live === "boolean" &&
      Array.isArray(s.parts) &&
      s.parts.length > 0 &&
      s.parts.length <= 256,
    "Expected 1–256 renderable objects",
  );
  let count = 0;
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
    count += Math.max(n, p.indices?.length ?? 0);
    check(count <= 300000, "Over 300,000 vertices/indices");
    if (p.normals !== null) vector(p.normals, n * 3, -2, 2);
    if (p.colors !== null) vector(p.colors, n * 3, 0, 1);
    vector(p.emissive, 3, 0, 1);
    vector([p.roughness, p.metalness], 2, 0, 1);
    vector([p.size], 1, 0, 4);
    for (const k of ["basic", "wire", "flat"])
      check(typeof p[k] === "boolean", "Invalid material");
    const min = [Infinity, Infinity, Infinity],
      max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < a.length; i++) {
      const j = i % 3;
      min[j] = Math.min(min[j], a[i]);
      max[j] = Math.max(max[j], a[i]);
    }
    return { min, max };
  });
}
export function validateFrame(frame, boxes) {
  check(
    Array.isArray(frame) && frame.length === boxes.length,
    "Unexpected frame length",
  );
  frame.forEach((m, i) => {
    vector(m, 21, -1000, 1000);
    vector(m.slice(16), 5, 0, 1);
    check(
      m[3] === 0 && m[7] === 0 && m[11] === 0 && m[15] === 1,
      "Expected affine transform",
    );
    const { min, max } = boxes[i];
    for (let axis = 0; axis < 3; axis++) {
      let lo = m[12 + axis],
        hi = lo;
      for (let k = 0; k < 3; k++) {
        const a = m[4 * k + axis];
        lo += a * (a < 0 ? max : min)[k];
        hi += a * (a < 0 ? min : max)[k];
      }
      check(
        lo >= (axis === 1 ? -0.001 : -50.001) &&
          hi <= (axis === 1 ? 256.001 : 50.001),
        "Object " + i + " exceeds plot bounds (±50 x/z, 0–256 y)",
      );
    }
  });
  return frame;
}
