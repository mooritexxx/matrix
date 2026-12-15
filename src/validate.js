function check(ok, msg) {
  if (!ok) throw Error(msg);
}

// Plot output is plain data. Only Matrix creates controls or handles input.
export function validateGame(game) {
  const text = (s, limit) =>
    typeof s === "string" &&
    s.length <= limit &&
    !/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/.test(s);
  check(
    game &&
      typeof game === "object" &&
      !Array.isArray(game) &&
      Object.keys(game).every((k) => ["actions", "status", "walk"].includes(k)),
    "play() may return only actions, status and walk",
  );
  const { actions = [], status = "", walk = true } = game;
  check(
    Array.isArray(actions) &&
      actions.length <= 3 &&
      actions.every((s) => text(s, 18) && s.trim() && s === s.trim()) &&
      new Set(actions).size === actions.length,
    "play() actions must be up to 3 unique labels of 1–18 characters",
  );
  check(
    text(status, 96),
    "play() status must be one line of up to 96 characters",
  );
  check(typeof walk === "boolean", "play() walk must be true or false");
  return { actions, status, walk };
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
  check(s.game === undefined || s.game === true, "Invalid game flag");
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
    const label =
      typeof p.label === "string"
        ? p.label.slice(0, 84).replace(/[\u0000-\u001f\u007f]/g, " ")
        : p.kind;
    check(
      p.collision === undefined ||
        (p.kind === "mesh" && ["solid", "passable"].includes(p.collision)),
      "Invalid collision on " + label + '. Use "solid" or "passable".',
    );
    check(
      p.walkAction === undefined ||
        (p.kind === "mesh" &&
          !p.instances &&
          ["kite", "lift", "call"].includes(p.walkAction)),
      "Invalid Walk action on " + label,
    );
    return {
      ...box,
      label,
      positions: a,
      instances: p.instances,
      dynamic: p.dynamic ? n : 0,
    };
  });
}
// Rotating the corners of a local bounding box can overestimate the size
// of a ring or diagonal mesh. Only scan real vertices on a suspect axis.
function extent(m, axis, positions, instances) {
  let low = Infinity,
    high = -Infinity;
  const x = m[axis],
    y = m[4 + axis],
    z = m[8 + axis],
    offset = m[12 + axis];
  for (let i = 0; i < (instances?.length ?? 16); i += 16) {
    // Compose this row with the instance transform once per copy.
    const row = (k) =>
      x * instances[i + k] +
      y * instances[i + k + 1] +
      z * instances[i + k + 2];
    const a = instances ? row(0) : x,
      b = instances ? row(4) : y,
      c = instances ? row(8) : z,
      d = instances ? row(12) + offset : offset;
    for (let j = 0; j < positions.length; j += 3) {
      const value =
        a * positions[j] + b * positions[j + 1] + c * positions[j + 2] + d;
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
  }
  return [low, high];
}
export function validateFrame(
  frame,
  boxes,
  positions = null,
  phase = "Live frame",
) {
  check(
    Array.isArray(frame) && frame.length === boxes.length,
    "Unexpected frame length",
  );
  frame.forEach((m, i) => {
    vector(m, 21, -1000, 1000);
    vector(m.slice(16), 5, 0, 1);
    const shape = boxes[i];
    const moving = positions && shape.dynamic;
    const points = moving ? positions[i] : shape.positions;
    if (moving) vector(points, shape.dynamic * 3, -500, 500);
    const { min, max } = transformed(m, moving ? bounds(points) : shape);
    for (let j = 0; j < 3; j++) {
      const floor = j === 1 ? 0 : -50,
        ceiling = j === 1 ? 256 : 50;
      if (min[j] >= floor - 0.001 && max[j] <= ceiling + 0.001) continue;
      const [lo, hi] = extent(m, j, points, shape.instances);
      if (lo < floor - 0.001 || hi > ceiling + 0.001) {
        const axis = "XYZ"[j];
        const fix = lo < floor - 0.001 ? "increase" : "decrease";
        const by =
          Math.ceil(1000 * (fix === "increase" ? floor - lo : hi - ceiling)) /
          1000;
        const tip =
          hi - lo > ceiling - floor + 0.002
            ? "reduce its span"
            : fix + " " + axis + " by " + by + " m";
        throw Error(
          phase +
            " · Object " +
            i +
            " (" +
            shape.label +
            ") exceeds plot bounds. " +
            axis +
            " spans " +
            lo.toFixed(3) +
            " to " +
            hi.toFixed(3) +
            " m, allowed " +
            floor +
            " to " +
            ceiling +
            " m. " +
            tip +
            ".",
        );
      }
    }
  });
  return frame;
}
