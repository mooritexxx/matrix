// The Sovereign Spire · Matrix, 0,0
import * as T from "three";
import { court } from "./court.js";
export { advance } from "./court.js";

const { sin, cos, PI } = Math;
const turn = PI * 2,
  quarter = PI / 2,
  diagonal = PI / 4;
const signs = [-1, 1];
const ink = 0x0c0e1d,
  night = 0x16192e,
  basalt = 0x242842,
  slate = 0x424763,
  edge = 0x666c86;
const copper = 0x793912,
  bronze = 0xaf5b15,
  amber = 0xe58a20,
  gold = 0xffbb39,
  silk = 0xffdf77,
  light = 0xfff3bb;
const wine = 0x580d23,
  red = 0xb00929,
  scarlet = 0xeb1233,
  rose = 0xff5362;

let crown, jewel, dial, embers, wave, sparks, fire, rays, age;
let regalia, interior, leaves, nearby, invited, openAmount, pressed;
const entryWidth = 5,
  lintel = 26;

// Batch by finish and moving part. Flat faces, painted bevels and recess
// shadows keep the relief legible in the shared world's fixed lighting.
class Surface {
  positions = [];
  colors = [];
  indices = [];
  vertices = new Map();
  vertex([x, y, z], color) {
    // Snap coincident seams to the same sub-millimetre grid.
    x = Math.round(1024 * x) / 1024;
    y = Math.round(1024 * y) / 1024;
    z = Math.round(1024 * z) / 1024;
    const key = x + "," + y + "," + z + "," + color;
    let i = this.vertices.get(key);
    if (i === undefined) {
      i = this.positions.length / 3;
      this.vertices.set(key, i);
      this.positions.push(x, y, z);
      let rgb = palette.get(color);
      if (!rgb) {
        rgb = new T.Color(color)
          .toArray()
          .map((v) => Math.round(v * 4096) / 4096);
        palette.set(color, rgb);
      }
      this.colors.push(...rgb);
    }
    return i;
  }
  face(color, ...pts) {
    const ids = pts.map((p, i) =>
      this.vertex(p, Array.isArray(color) ? color[i] : color),
    );
    for (let i = 2; i < ids.length; i++)
      this.indices.push(ids[0], ids[i - 1], ids[i]);
  }
  finish(
    parent,
    lit = false,
    label = "Ornament",
    passable = false,
    copies = 1,
  ) {
    const geo = new T.BufferGeometry();
    geo.setAttribute(
      "position",
      new T.Float32BufferAttribute(this.positions, 3),
    );
    geo.setAttribute("color", new T.Float32BufferAttribute(this.colors, 3));
    geo.setIndex(this.indices);
    const mat = lit
      ? new T.MeshStandardMaterial({
          vertexColors: true,
          flatShading: true,
          roughness: 0.68,
        })
      : new T.MeshBasicMaterial({ vertexColors: true });
    const mesh =
      copies > 1 ? new T.InstancedMesh(geo, mat, copies) : new T.Mesh(geo, mat);
    if (copies > 1)
      for (let i = 0; i < copies; i++)
        mesh.setMatrixAt(i, new T.Matrix4().makeRotationY((turn * i) / copies));
    mesh.name = label;
    if (passable) mesh.userData.collision = "passable";
    parent.add(mesh);
    this.vertices.clear();
    return mesh;
  }
}
const palette = new Map();
let stone, enamel, glow;
let dx, dz, cs, sn;
function basis(angle = 0, x = 0, z = 0) {
  cs = cos(angle);
  sn = sin(angle);
  dx = x;
  dz = z;
}
function p(x, y, z) {
  return [dx + x * cs + z * sn, y, dz + z * cs - x * sn];
}
function polar(r, y, a) {
  return p(r * sin(a), y, r * cos(a));
}

// A tapered polygon course specified by its apothem.
function drum(s, n, b, t, y, h, c, cap = null, phase = 0) {
  const k = 1 / cos(PI / n),
    rim = [];
  for (let i = 0; i < n; i++) {
    const a = phase + ((i - 0.5) * turn) / n,
      u = a + turn / n;
    const l = polar(t * k, h, a),
      r = polar(t * k, h, u);
    s.face(c, polar(b * k, y, a), polar(b * k, y, u), r, l);
    rim.push(l);
  }
  if (cap !== null) s.face(cap, ...rim);
}

function block(s, x, z, w, d, y, h, c, cap = c) {
  const l = x - w / 2,
    r = x + w / 2,
    b = z - d / 2,
    f = z + d / 2;
  const a = p(l, h, f),
    e = p(r, h, f),
    g = p(r, h, b),
    j = p(l, h, b);
  const A = p(l, y, f),
    E = p(r, y, f),
    G = p(r, y, b),
    J = p(l, y, b);
  s.face(c, A, E, e, a);
  s.face(c, E, G, g, e);
  s.face(c, G, J, j, g);
  s.face(c, J, A, a, j);
  if (cap !== null) s.face(cap, a, e, g, j);
}
function panel(s, c, x, z, w, y, h) {
  s.face(
    c,
    p(x - w / 2, y, z),
    p(x + w / 2, y, z),
    p(x + w / 2, h, z),
    p(x - w / 2, h, z),
  );
}
function strip(s, c, z, width, ...path) {
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i - 1],
      [u, v] = path[i],
      k = width / (2 * Math.hypot(u - x, v - y));
    const a = (v - y) * k,
      b = (x - u) * k;
    s.face(
      c,
      p(x + a, y + b, z),
      p(u + a, v + b, z),
      p(u - a, v - b, z),
      p(x - a, y - b, z),
    );
  }
}
function lozenge(s, x, y, z, w, h, d, colors, seat = 0, slope = 0) {
  const pts = [
    p(x, y + h, z + h * slope),
    p(x + w, y, z),
    p(x, y - h, z - h * slope),
    p(x - w, y, z),
  ];
  for (let i = 0; i < 4; i++) {
    const a = pts[i],
      b = pts[(i + 1) % 4];
    s.face(colors[i], a, b, p(x, y, z + d));
    if (seat) {
      const inset = ([u, v, w]) => [u - sn * seat, v, w - cs * seat];
      s.face(
        i === 0 ? gold : i === 3 ? silk : bronze,
        a,
        b,
        inset(b),
        inset(a),
      );
    }
  }
}
const gilt = [gold, bronze, amber, silk],
  ruby = [scarlet, red, wine, rose];

function foundation() {
  basis();
  // Cut corners leave a narrow reveal for the site's selection border.
  for (const [w, k, y, h, side, top] of [
    [48.52, 8, 0, 0.57, ink, slate],
    [48, 8, 0.57, 1.1, ink, slate],
    [47.4, 8, 1.1, 1.45, bronze, gold],
    [46.9, 8, 1.45, 1.8, basalt, basalt],
  ]) {
    const rim = [];
    for (let i = 0; i < 4; i++) {
      basis(i * quarter);
      const a = p(k - w, h, w),
        b = p(w - k, h, w),
        c = p(w, h, w - k);
      stone.face(side, p(k - w, y, w), p(w - k, y, w), b, a);
      stone.face(side, p(w - k, y, w), p(w, y, w - k), c, b);
      rim.push(a, b);
    }
    stone.face(top, ...rim);
  }
  basis(diagonal);
  drum(stone, 8, 32, 31, 1.8, 3, night, slate);
  drum(enamel, 8, 31, 31, 3, 3.4, amber, gold);
  drum(stone, 8, 30.7, 29.5, 3.4, 9.7, basalt);
  drum(stone, 8, 30, 30, 9.7, 10.4, slate, edge);
  drum(enamel, 8, 30.3, 30.3, 10.4, 10.78, amber, silk);
  drum(stone, 8, 30.6, 30.6, 10.78, 11.5, basalt, slate);
  drum(stone, 8, 26, 26, 11.5, 11.58, night, night);
  drum(enamel, 8, 25.7, 25.7, 11.58, 11.67, gold, gold);
  drum(stone, 8, 25.4, 25.4, 11.67, 11.75, basalt, basalt);
}

function approach(a) {
  basis(a);
  // Carpet down the steps, with paired narrow gilt selvedges.
  for (let i = 0; i < 16; i++) {
    const h = 1.8 + ((11.5 - 1.8) * (i + 1)) / 16,
      z = 52 - i * 1.4;
    block(
      stone,
      0,
      z,
      17,
      1.42,
      h - 0.62,
      h,
      basalt,
      i % 2 ? 0x8589a0 : 0x9698ad,
    );
    const y = h + 0.04;
    enamel.face(
      red,
      p(-3.8, y, z + 0.73),
      p(3.8, y, z + 0.73),
      p(3.8, y, z - 0.7),
      p(-3.8, y, z - 0.7),
    );
    panel(enamel, wine, 0, z + 0.73, 7.6, h - 0.61, y);
    for (const k of signs) {
      const x = k * 3.37;
      enamel.face(
        gold,
        p(x - 0.09, y + 0.02, z + 0.74),
        p(x + 0.09, y + 0.02, z + 0.74),
        p(x + 0.09, y + 0.02, z - 0.7),
        p(x - 0.09, y + 0.02, z - 0.7),
      );
    }
  }
  block(enamel, 0, 26, 7.6, 9.8, 11.5, 11.8, wine, red);
  for (const k of signs) {
    const x = k * 9;
    // Fine gold inlay turns down the matching edges of the landing.
    block(enamel, k * 3.37, 26.4, 0.18, 9.5, 11.8, 11.82, amber, gold);
    enamel.face(
      gold,
      p(0, 1.87, 59.4),
      p(k * 3.2, 1.87, 55.85),
      p(0, 1.87, 53.4),
    );
    enamel.face(
      night,
      p(0, 1.89, 58.42),
      p(k * 2.28, 1.89, 55.85),
      p(0, 1.89, 54.2),
    );
    enamel.face(
      amber,
      p(0, 1.91, 57.75),
      p(k * 0.87, 1.91, 55.85),
      p(0, 1.91, 54.8),
    );
    for (let j = 0; j < 4; j++) {
      const z = 49.9 - j * 5.6,
        h = 5.3 + 2.42 * j;
      block(stone, x, z, 2.2, 5.6, 1.81, h, night, slate);
      block(enamel, x, z, 2.45, 5.63, h, h + 0.32, bronze, gold);
      block(stone, x, z, 1.84, 5.62, h + 0.32, h + 0.52, basalt, slate);
      const side = k * 10.12;
      for (let u = -2; u <= 2; u += 2) {
        enamel.face(
          ink,
          p(side, 2.4, z + u - 0.78),
          p(side, 2.4, z + u + 0.78),
          p(side, h - 0.84, z + u + 0.78),
          p(side, h - 0.84, z + u - 0.78),
        );
        enamel.face(
          amber,
          p(side + k * 0.04, 2.49, z + u - 0.12),
          p(side + k * 0.04, 2.49, z + u + 0.12),
          p(side + k * 0.04, h - 0.98, z + u + 0.12),
          p(side + k * 0.04, h - 0.98, z + u - 0.12),
        );
      }
    }
    // Segmented reflecting basins in the spaces between stairways.
    const pool = [
      [11, 34],
      [28, 34],
      [11, 51],
    ];
    for (const [scale, y, c] of [
      [1, 1.92, gold],
      [0.94, 1.95, ink],
      [0.82, 1.98, 0x0d7989],
    ]) {
      enamel.face(
        c,
        ...pool.map(([u, v]) =>
          p(k * (16.67 + (u - 16.67) * scale), y, 39.67 + (v - 39.67) * scale),
        ),
      );
    }
    for (let i = 0; i < 5; i++) {
      const z = 36 + 2 * i,
        x = k * (14 + (i % 2) * 1.8);
      enamel.face(
        0x45c2bb,
        p(x, 2, z),
        p(x + k * (8 - i * 1.8), 2, z + 0.12),
        p(x, 2, z + 0.29),
      );
    }
    for (const z of [49, 34]) {
      const [u, , v] = p(x, 0, z);
      basis(a, u, v);
      const h = z === 49 ? 6 : 13;
      drum(stone, 8, 1.9, 1.6, h - 2, h + 2, basalt);
      drum(enamel, 8, 1.6, 2.1, h + 2, h + 3, bronze, silk);
      drum(enamel, 8, 2.16, 2.16, h + 2.8, h + 3.08, gold, ink);
      drum(enamel, 8, 1.85, 1.88, h + 3.08, h + 3.26, amber, gold);
      drum(glow, 8, 1.55, 0.92, h + 3.26, h + 5, [amber, amber, light, light]);
      drum(glow, 8, 0.92, 0.01, h + 5, h + 7.5, [light, light, gold, gold]);
      for (let i = 0; i < 5; i++) {
        basis(a + (i * turn) / 5, u, v);
        glow.face(
          [scarlet, gold, light],
          p(-0.63, h + 3.28, 1.45),
          p(0.63, h + 3.28, 1.45),
          p(0.42, h + 5.15 + (i % 3), 1.75),
        );
        enamel.face(
          amber,
          p(-0.32, h + 3, 1.88),
          p(0.32, h + 3, 1.88),
          p(0, h + 4.29, 2.14),
        );
      }
      basis(a);
    }
  }
}

// Four watchtowers standing on the compass axes.
function sentinel(a) {
  const r = 38;
  basis(a, sin(a) * r, cos(a) * r);
  drum(stone, 8, 7.6, 7.6, 1.8, 4, night, edge);
  drum(enamel, 8, 7.3, 7.3, 4, 4.64, bronze, silk);
  drum(stone, 8, 7, 5.6, 4.64, 10, basalt, slate);
  drum(stone, 8, 5.4, 5.4, 10, 30, night);
  drum(enamel, 8, 5.5, 6.2, 30, 32, copper, gold);
  drum(stone, 8, 6.4, 6.4, 32, 33.3, slate, edge);
  drum(enamel, 8, 6.5, 6.5, 33.3, 33.95, amber, silk);
  drum(stone, 8, 5.7, 4.25, 33.95, 36, basalt, night);
  drum(glow, 8, 3.45, 3.45, 36, 41, [amber, amber, light, light]);
  drum(enamel, 8, 4.7, 4.7, 41, 41.9, amber, light);
  drum(stone, 8, 4.65, 1.25, 41.9, 51, basalt);
  drum(enamel, 8, 1.3, 0.06, 51, 59, [amber, gold, light, silk], gold);
  for (let i = 0; i < 8; i++) {
    basis(a + i * diagonal, sin(a) * r, cos(a) * r);
    block(stone, 2.25, 5.25, 1.18, 1.75, 10, 31, slate);
    panel(enamel, amber, 2.25, 6.14, 0.36, 10, 31);
    panel(enamel, ink, 0, 5.43, 2.5, 12, 29);
    panel(enamel, [wine, wine, scarlet, scarlet], 0, 5.46, 1.45, 13.5, 28);
    lozenge(enamel, 0, 26, 5.52, 1.05, 2.9, 0.32, gilt, 0.16);
    block(stone, 0, 3.96, 0.73, 0.9, 36, 41, night);
    lozenge(enamel, 0, 38.65, 4.46, 0.74, 2.28, 0.25, gilt);
    panel(enamel, amber, 0, 6.48, 3.6, 32.55, 32.84);
    lozenge(enamel, 0, 32.7, 6.52, 0.82, 0.72, 0.21, gilt);
    enamel.face(
      night,
      p(-1.84, 4.67, 7.03),
      p(1.84, 4.67, 7.03),
      p(1.29, 9.96, 5.66),
      p(-1.29, 9.96, 5.66),
    );
    lozenge(enamel, 0, 7.2, 6.44, 0.92, 2.4, 0.28, gilt, 0.15, -0.255);
    enamel.face(
      gold,
      p(-0.28, 41.9, 4.68),
      p(0.28, 41.9, 4.68),
      p(0.06, 51, 1.29),
      p(-0.06, 51, 1.29),
    );
  }
}

// Build each course around four through passages. A solid drum cap here
// would seal the hall even after the doors had slid aside.
function portalCourse(s, b, t, y, h, c, cap) {
  for (let i = 0; i < 8; i++) {
    basis(diagonal + i * diagonal);
    const w = b * Math.tan(PI / 8),
      v = t * Math.tan(PI / 8),
      cut = i % 2 ? 0 : entryWidth;
    for (const k of signs) {
      s.face(
        c,
        p(k * cut, y, b),
        p(k * w, y, b),
        p(k * v, h, t),
        p(k * cut, h, t),
      );
      if (cap)
        s.face(
          cap,
          p(k * cut, h, t),
          p(k * v, h, t),
          p(k * (v - 0.85), h, t - 2),
          p(k * cut, h, t - 2),
        );
    }
  }
  basis(diagonal);
}
function keep() {
  portalCourse(stone, 22, 22, 11.5, 16, night, slate);
  portalCourse(enamel, 22.35, 22.35, 16, 16.7, amber, silk);
  portalCourse(stone, 21.5, 19, 16.7, 23, basalt);
  portalCourse(stone, 19, 19, 23, lintel, night);
  drum(stone, 8, 19, 19, lintel, 92, night);
  drum(enamel, 8, 19.2, 20, 92, 94, bronze);
  drum(stone, 8, 20, 22, 94, 98, slate);
  drum(enamel, 8, 22, 22, 98, 99.2, amber);
  drum(stone, 8, 22.5, 22.5, 99.2, 101, night);
  // The open crown terrace and lift opening share the same deck in court.js.
}

// The founder's mark: an M cut into the silhouette of a three-point crown.
function seal(x, y, z, k) {
  const mark = [
    [-5, 3.5],
    [-2.3, 0.9],
    [0, 5],
    [2.3, 0.9],
    [5, 3.5],
    [3.8, -2],
    [2.2, -2],
    [2.8, 0],
    [0, -3],
    [-2.8, 0],
    [-2.2, -2],
    [-3.8, -2],
  ];
  for (const s of signs) {
    const pts = mark
      .slice(2, 9)
      .map(([u, v]) => p(x + s * u * k, y + v * k, z));
    for (const [a, b, c] of [
      [0, 1, 6],
      [1, 5, 6],
      [1, 2, 5],
      [2, 3, 5],
      [3, 4, 5],
    ])
      enamel.face(a === 0 ? light : gold, pts[a], pts[b], pts[c]);
  }
  lozenge(enamel, x, y + 1.7 * k, z + 0.06, 0.87 * k, 1.43 * k, 0.1, ruby);
  panel(enamel, silk, x, z, 7.7 * k, y - 4 * k, y - 3.4 * k);
}

function facade(a, root) {
  basis(a);
  for (let i = -2; i <= 2; i++) {
    const x = i * 3.1;
    enamel.face(
      ink,
      p(x - 1.22, 94.15, 20.14),
      p(x + 1.22, 94.15, 20.14),
      p(x + 1.22, 97.9, 22),
      p(x - 1.22, 97.9, 22),
    );
    enamel.face(
      [red, red, silk, light, silk],
      p(x - 0.55, 94.4, 20.31),
      p(x + 0.55, 94.4, 20.31),
      p(x + 0.55, 97, 21.61),
      p(x, 97.8, 22.01),
      p(x - 0.55, 97, 21.61),
    );
    lozenge(enamel, x, 100.1, 22.54, 0.83, 0.68, 0.25, gilt);
  }
  // Layered lancet portal, doors and fan lights.
  block(stone, 0, 19.3, 16.2, 6, lintel, 34, basalt, slate);
  for (const k of signs) {
    block(stone, k * 6.55, 19.3, 3.1, 6, 11.75, lintel, basalt, slate);
    for (let i = 0; i < 5; i++) {
      const z = 16.9 + i * 1.2;
      panel(enamel, i % 2 ? bronze : amber, k * 5.17, z, 0.31, 11.78, lintel);
      block(enamel, k * 4.96, z, 0.12, 0.15, 11.75, lintel, bronze);
      block(enamel, 0, z, 10, 0.15, lintel - 0.17, lintel, gold);
    }
  }
  // Return the stone vault into the wall.
  for (const k of signs) {
    enamel.face(
      slate,
      p(0, 45, 22.32),
      p(k * 7.9, 31.96, 22.32),
      p(k * 7.9, 31.96, 19),
      p(0, 45, 19),
    );
  }
  for (const [w, z, peak, c] of [
    [7.9, 22.32, 45, ink],
    [7.2, 22.37, 43.8, gold],
    [6.7, 22.42, 42.7, copper],
    [6.15, 22.5, 41.8, ink],
    [5.35, 22.55, 40, silk],
    [5, 22.6, 39, wine],
  ]) {
    enamel.face(
      c,
      p(-w, lintel, z),
      p(w, lintel, z),
      p(w, peak - w * 1.65, z),
      p(0, peak, z),
      p(-w, peak - w * 1.65, z),
    );
  }
  for (const k of signs) {
    // The decorated lower leaves retract into the flanking piers.
    const door = new Surface();
    block(door, 2.5 * k, 22.18, 5, 0.91, 11.76, lintel, wine);
    for (const [w, z, c] of [
      [7.9, 22.32, ink],
      [7.2, 22.37, gold],
      [6.7, 22.42, copper],
      [6.15, 22.5, ink],
      [5.35, 22.55, silk],
    ])
      panel(
        enamel,
        c,
        (k * (w + entryWidth)) / 2,
        z,
        w - entryWidth,
        11.72,
        lintel,
      );
    for (let j = 0; j < 4; j++) {
      panel(
        door,
        j % 2 ? 0x710e24 : 0x600c21,
        k * (0.68 + 1.21 * j),
        22.65,
        1.12,
        11.82,
        lintel,
      );
      panel(
        enamel,
        j % 2 ? 0x710e24 : 0x600c21,
        k * (0.68 + 1.21 * j),
        22.65,
        1.12,
        lintel,
        37 - j * 2,
      );
    }
    panel(door, gold, k * 0.18, 22.69, 0.2, 11.9, lintel);
    panel(door, amber, k * 0.18, 21.69, 0.28, 11.9, lintel);
    panel(enamel, gold, k * 0.18, 22.69, 0.2, lintel, 32);
    for (const y of [14, 24.6, 29])
      panel(y < lintel ? door : enamel, amber, k * 2.6, 22.7, 4.7, y, y + 0.32);
    lozenge(door, k * 0.8, 21, 22.73, 0.56, 1.4, 0.4, gilt);
    // Heavy strap hinges and a pair of engraved door leaves.
    for (const y of [14, 24.6, 29]) {
      for (const x of [1, 2, 3, 4])
        lozenge(
          y < lintel ? door : enamel,
          x * k,
          y + 0.16,
          22.72,
          0.13,
          0.15,
          0.09,
          gilt,
        );
      lozenge(
        y < lintel ? door : enamel,
        4.52 * k,
        y + 0.16,
        22.72,
        0.52,
        1.28,
        0.21,
        gilt,
      );
    }
    for (const y of [15, 26]) {
      const b = y === 15 ? 24.45 : 28.48;
      strip(
        y < lintel ? door : enamel,
        bronze,
        22.71,
        0.14,
        [k * 1.34, y],
        [k * 3.28, y],
        [k * 3.88, y + 0.64],
        [k * 3.88, b - 0.64],
        [k * 3.28, b],
        [k * 1.34, b],
      );
    }
    lozenge(door, k * 2.6, 19.7, 22.74, 0.95, 3.75, 0.15, [
      bronze,
      copper,
      bronze,
      gold,
    ]);
    lozenge(door, k * 2.6, 19.7, 22.92, 0.62, 2.7, 0.13, [
      wine,
      night,
      wine,
      red,
    ]);
    const leaf = door.finish(root, false, "Sliding gate");
    for (let i = 0; i < 4; i++) {
      const part = i ? leaf.clone() : leaf;
      if (i) root.add(part);
      part.rotation.y = i * quarter;
      leaves.push({
        leaf: part,
        x: k * cos(a + i * quarter),
        z: -k * sin(a + i * quarter),
      });
    }
    strip(
      enamel,
      gold,
      22.76,
      0.22,
      [k * 5.6, 11.9],
      [k * 5.6, 31.2],
      [0, 40.99],
    );
    for (let i = 0; i < 7; i++) {
      const x = 0.9 * i,
        y = 43.46 - x * 1.65;
      strip(
        enamel,
        i % 2 ? bronze : gold,
        22.82,
        0.49,
        [x * k, y],
        [(x + 0.8) * k, y - 1.32],
      );
    }
    for (let i = 0; i < 5; i++) {
      const x = k * (0.85 + i * 0.85);
      strip(
        enamel,
        amber,
        22.84,
        0.13,
        [0, 32],
        [x, 38.33 - 1.55 * Math.abs(x)],
      );
    }
  }
  lozenge(enamel, 0, 33, 22.75, 2.25, 4, 0.5, gilt, 0.18);
  lozenge(
    glow,
    0,
    33,
    23.28,
    1.3,
    2.6,
    0.65,
    [scarlet, red, scarlet, light],
    0.5,
  );

  lozenge(enamel, 0, 42.8, 22.84, 1.35, 2.9, 0.78, gilt, 0.56);
  // Crimson standards. Each fold carries its own highlights and border.
  block(enamel, 0, 21, 17.2, 1.5, 88, 89.5, bronze, silk);
  const fold = [
    wine,
    red,
    scarlet,
    0xbe0b28,
    red,
    0xa1092b,
    0xce0b2b,
    scarlet,
    red,
    wine,
  ];
  for (let i = 0; i < 10; i++) {
    const u = (i - 5) * 1.4,
      v = u + 1.4;
    const start = 46 + Math.abs(u) * 1.38,
      end = 46 + Math.abs(v) * 1.38;
    const z = 21 + (i % 2) * 0.57,
      w = 21.57 - (i % 2) * 0.57;
    enamel.face(
      [wine, wine, fold[i], fold[i]],
      p(u, start, z),
      p(v, end, w),
      p(v, 88.7, w),
      p(u, 88.7, z),
    );
    enamel.face(
      gold,
      p(u, start, z + 0.01),
      p(v, end, w + 0.01),
      p(v, end + 0.85, w + 0.01),
      p(u, start + 0.85, z + 0.01),
    );
  }
  seal(0, 74, 21.67, 1.04);
  for (let i = -5; i <= 5; i++) {
    const x = i * 0.93;
    strip(
      enamel,
      amber,
      21.68,
      0.16,
      [x * 0.55, 79.3 - Math.abs(x) * 0.54],
      [x, 85.5 - Math.abs(x) * 0.69],
    );
  }
  lozenge(enamel, 0, 85.5, 21.74, 0.68, 1.14, 0.22, gilt);
  lozenge(enamel, 0, 60, 21.7, 1.75, 6, 0.42, gilt);
  lozenge(enamel, 0, 60, 22.14, 0.73, 3, 0.3, ruby, 0.41);
  for (const k of signs) {
    panel(enamel, amber, k * 6.44, 21.64, 0.28, 55.1, 88.6);
    strip(
      enamel,
      gold,
      21.67,
      0.18,
      [k * 5.94, 86],
      [k * 5.94, 56],
      [0, 48.07],
    );
    for (let i = 0; i < 3; i++) {
      const x = k * (4.86 - 0.9 * i);
      strip(
        enamel,
        i === 0 ? gold : amber,
        21.71,
        0.25,
        [x, 66 - i],
        [x, 58.5 + 0.75 * i],
        [k * 0.15, 51 + 2 * i],
      );
    }
    lozenge(enamel, k * 4.86, 66.35, 21.75, 0.51, 1.15, 0.1, gilt);
    for (const x of [3.6, 5.7])
      block(enamel, k * x, 21.18, 0.77, 1.65, 86, 90, copper, gold);
  }
}

function buttress(a) {
  basis(a);
  // Recessed fluting and slivers of light between the banners.
  for (const k of signs) {
    block(stone, k * 4, 19.4, 3, 3, 16, 93, basalt, slate);
    panel(enamel, ink, k * 4, 20.94, 1.8, 23, 92);
    panel(glow, [red, red, light, light], k * 4, 21, 0.58, 31, 90);
  }
  block(stone, 0, 20, 4.8, 4.6, 16, 93, slate, edge);
  panel(enamel, night, 0, 22.35, 2.3, 19, 93);
  panel(enamel, gold, 0, 22.39, 0.68, 19, 92);
  lozenge(enamel, 0, 83, 22.5, 2.45, 9, 1.2, gilt, 0.29);
  // The four pinnacles frame the levitating heart.
  const x = sin(a) * 23,
    z = cos(a) * 23;
  basis(a, x, z);
  drum(stone, 8, 3.9, 3.9, 92, 100, night, edge);
  drum(enamel, 8, 4.25, 4.25, 100, 101.4, amber, silk);
  drum(stone, 8, 4.15, 2.45, 101.4, 113, basalt);
  drum(enamel, 8, 2.55, 2.55, 113, 114, amber, silk);
  drum(enamel, 8, 2.55, 0.03, 114, 130, [bronze, amber, light, gold], gold);
  for (let i = 0; i < 8; i++) {
    basis(a + i * diagonal, x, z);
    panel(enamel, ink, 0, 3.93, 2.34, 92.3, 99.76);
    panel(glow, [red, red, silk, silk], 0, 3.96, 1.13, 93.16, 98.71);
    lozenge(enamel, 0, 98.34, 3.98, 0.95, 1.3, 0.4, gilt);
    enamel.face(
      gold,
      p(-0.34, 101.4, 4.19),
      p(0.34, 101.4, 4.19),
      p(0, 113, 2.54),
    );
  }
}

function pier(a) {
  const x = sin(a) * 22.9,
    z = cos(a) * 22.9;
  basis(a, x, z);
  drum(stone, 8, 3.72, 3.72, 11.75, 16, night, slate);
  drum(enamel, 8, 3.74, 3.74, 16, 17.2, bronze, gold);
  drum(stone, 8, 3.67, 2.8, 17.2, 35, slate, edge);
  drum(enamel, 8, 2.9, 2.9, 35, 36.2, amber, silk);
  drum(stone, 8, 2.76, 2.76, 36.2, 96, basalt);
  drum(enamel, 8, 2.93, 3.52, 96, 99, copper, silk);
  drum(stone, 8, 3.52, 3.52, 99, 102, night, slate);
  drum(enamel, 8, 3.2, 0.02, 102, 115, [bronze, amber, silk, gold], silk);
  drum(enamel, 8, 3.46, 3.46, 22, 22.46, bronze, gold);
  drum(stone, 8, 3.24, 3.24, 30.9, 31.6, night, edge);
  drum(enamel, 8, 3.14, 3.14, 32, 32.45, amber, gold);
  for (let i = -2; i <= 2; i++) {
    basis(a + i * diagonal, x, z);
    enamel.face(
      night,
      p(-1.08, 17.2, 3.71),
      p(1.08, 17.2, 3.71),
      p(0.83, 34.95, 2.85),
      p(-0.83, 34.95, 2.85),
    );
    enamel.face(
      amber,
      p(-0.18, 17.2, 3.75),
      p(0.18, 17.2, 3.75),
      p(0.16, 34.95, 2.88),
      p(-0.16, 34.95, 2.88),
    );
    lozenge(enamel, 0, 27, 3.36, 0.99, 3.82, 0.53, gilt, 0.25, -0.05);
    panel(enamel, ink, 0, 2.8, 1.7, 36.2, 96);
    panel(enamel, slate, 0, 3.55, 1.64, 99.3, 101.73);
    lozenge(enamel, 0, 100.5, 3.58, 0.64, 1.02, 0.3, gilt);
    enamel.face(gold, p(-0.26, 102, 3.25), p(0.26, 102, 3.25), p(0, 115, 0.05));
    panel(
      enamel,
      i % 2 ? bronze : gold,
      0,
      2.85,
      i % 2 ? 0.45 : 0.84,
      36.2,
      96,
    );
    lozenge(enamel, 0, 92, 2.9, 1.25, 4.4, 0.35, gilt, 0.18);
  }
}

// A flight feather is a swept, ridged blade. Both faces are chased so
// the back of the tower has the same silhouette and relief as the front.
function feather(side, rootY, tipX, tipY, width, offset, bow, high) {
  const start = 18;
  for (const f of signs) {
    let prev;
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      const x = start + (tipX - start) * (t + 0.105 * sin(t * PI));
      const y = rootY + (tipY - rootY) * t - bow * sin(PI * t);
      const w = width * (1 - 0.99 * t * t);
      const d =
        offset * (1 - (offset > 2 ? 0.18 : 0.85) * t ** 4) + (1 - t) * 1.32;
      const row = [
        p(side * x, y + w * 0.54, f * d),
        p(side * x, y + w * 0.43, f * (d + 0.24)),
        p(side * x, y - w * 0.03, f * (d + w * 0.22)),
        p(side * x, y - w * 0.13, f * (d + w * 0.19)),
        p(side * x, y - w * 0.43, f * (d + 0.2)),
        p(side * x, y - w * 0.51, f * d),
      ];
      if (prev) {
        const hues = high
          ? [light, silk, gold, amber, bronze]
          : [silk, gold, amber, 0xbd6116, 0x783311];
        const tone = (j) =>
          j < 2
            ? [gold, amber, bronze, copper, 0x562517]
            : j > 5
              ? [light, silk, gold, amber, bronze]
              : hues;
        const base = tone(i - 1),
          tip = tone(i);
        for (let k = 0; k < 5; k++)
          enamel.face(
            [base[k], tip[k], tip[k], base[k]],
            prev[k],
            row[k],
            row[k + 1],
            prev[k + 1],
          );
        if (f === 1) {
          for (const k of [0, 5]) {
            const a = prev[k],
              b = row[k];
            enamel.face(k ? copper : gold, a, b, mirror(b), mirror(a));
          }
        }
      }
      prev = row;
    }
    if (f === 1)
      enamel.face(silk, ...prev, ...prev.slice().reverse().map(mirror));
  }
}
// In the 45° wing frame z reflection interchanges the negated world axes.
function mirror([x, y, z]) {
  return [-z, y, -x];
}

function wings() {
  basis(diagonal);
  for (const k of signs) {
    for (let j = 0; j < 8; j++)
      feather(
        k,
        89 - j * 4.7,
        64 - j * 2.35 - j * j * 0.19,
        134 - 10.65 * j,
        6.1 - j * 0.38,
        0.45 + (7 - j) * 0.09,
        5.7 - j * 0.56,
        j === 0,
      );
    for (let j = 0; j < 6; j++)
      feather(
        k,
        85 - j * 4.6,
        48 - j * 1.86 - j * j * 0.23,
        105 - j * 8.6,
        5.8 - j * 0.32,
        3.38,
        4.8,
        true,
      );
    for (const f of signs) {
      lozenge(enamel, k * 24, 77, f * 5.25, 7, 21, f * 2, gilt, f * 4);
      lozenge(
        enamel,
        k * 24,
        77,
        f * 7.3,
        5.35,
        16,
        f * 1,
        [basalt, ink, night, slate],
        f * 1.72,
      );
      lozenge(enamel, k * 24, 77, f * 8.4, 3.6, 10, f * 0.85, gilt, f);
      lozenge(enamel, k * 24, 77, f * 9.3, 2.65, 7, f * 1.28, ruby, f * 0.75);
    }
  }
}

function heart(parent) {
  const s = new Surface(),
    n = 10;
  for (let i = 0; i < n; i++) {
    const a = (i * turn) / n,
      b = ((i + 1) * turn) / n;
    const l = polar(9.3, 2, a),
      r = polar(9.3, 2, b),
      m = polar(6.5, 9, (a + b) / 2);
    const t = polar(6.5, 9, a - PI / n),
      d = polar(6.6, -5, (a + b) / 2);
    s.face(i % 2 ? scarlet : rose, l, r, m);
    s.face(i % 3 === 1 ? light : 0xff8792, t, l, m);
    s.face(rose, t, m, p(0, 12, 0));
    s.face(i % 2 ? 0xbd0323 : 0xff1133, l, r, d);
    s.face([wine, red, scarlet], l, d, polar(6.6, -5, a - PI / n));
    s.face(
      [0xff792e, 0xed062d, 0xff323b],
      p(0, -14, 0),
      d,
      polar(6.6, -5, a - PI / n),
    );
  }
  return s.finish(parent);
}

function coronet(parent) {
  const s = new Surface();
  const band = (r, t, y, h, c) => drum(s, 32, r, t, y, h, c);
  band(20, 22, 0, 1.5, [copper, bronze, gold, amber]);
  band(22, 22, 1.5, 2.5, silk);
  band(22, 21.3, 2.5, 3.5, bronze);
  band(21.3, 22.3, 3.5, 9, [wine, wine, red, red]);
  band(22.3, 23.4, 9, 10.15, [amber, gold, light, silk]);
  band(23.4, 23.4, 10.15, 11, bronze);
  band(23.4, 22, 11, 11.6, silk);
  band(22, 21.8, 11.6, 10.6, amber);
  band(21.8, 21.3, 10.6, 9.3, bronze);
  band(21.3, 20.1, 9.3, 3.1, [wine, red, wine, wine]);
  band(20.1, 19.7, 3.1, 2.6, gold);
  band(19.7, 19.5, 2.6, 0, bronze);
  band(19.5, 20, 0, 0.01, amber);
  for (let i = 0; i < 16; i++) {
    const a = (i * turn) / 16;
    basis(a);
    lozenge(s, 0, 6.35, 22.5, 3.65, 3.23, 1.05, gilt, 1.5, 0.16);
    lozenge(
      s,
      0,
      6.35,
      23.6,
      2.16,
      1.96,
      0.8,
      i % 2 ? ruby : [light, gold, silk, 0xffffff],
      1.3,
      0.16,
    );
    for (const k of signs)
      lozenge(s, k * 3.94, 6.4, 22.08, 0.54, 0.83, 0.4, gilt, 1.1, 0.16);
  }

  // Eight high fleurons with folded gold faces and garnet settings.
  for (let i = 0; i < 8; i++) {
    const a = i * diagonal;
    basis(a);
    const h = i % 2 ? 25.8 : 31.7;
    const outline = [
      [-9.1, 10.9, 21.2],
      [-5.8, 13, 22.35],
      [-3.4, 17, 24.2],
      [-4.35, h - 7, 26.2],
      [0, h, 30],
      [4.35, h - 7, 26.2],
      [3.4, 17, 24.2],
      [5.8, 13, 22.35],
      [9.1, 10.9, 21.2],
    ];
    const ridge = p(0, 15, 26.4),
      foot = p(0, 10.85, 23.35);
    const back = p(0, 13, 21.45);
    const tones = [amber, gold, silk, light, gold, amber, bronze, amber];
    for (let j = 0; j < 8; j++) {
      const [x, y, z] = outline[j],
        [u, v, w] = outline[j + 1];
      const l = p(x, y, z),
        r = p(u, v, w),
        b = p(x, y, z - 1.5),
        c = p(u, v, w - 1.5);
      s.face(tones[j], l, r, ridge);
      s.face(j < 4 ? bronze : gold, b, c, back);
      s.face(j < 4 ? gold : bronze, l, r, c, b);
    }
    for (const k of signs) {
      s.face(k > 0 ? bronze : gold, p(9.1 * k, 10.9, 21.2), ridge, foot);
      s.face(copper, p(9.1 * k, 10.9, 19.7), back, p(0, 10.85, 21.85));
    }
    const y = h - 7;
    for (const k of signs) {
      s.face(
        k === 1 ? amber : light,
        p(0, h, 30.05),
        p(k * 1.25, y, 26.9),
        p(0, y, 28.6),
      );
      s.face(
        k === 1 ? bronze : gold,
        p(0, 11, 23.6),
        p(k * 2, 14, 25.85),
        p(0, 15, 26.6),
      );
    }
    lozenge(
      s,
      0,
      y,
      27.77,
      2.76,
      4.9,
      0.96,
      [amber, bronze, copper, light],
      2.22,
      0.32,
    );
    lozenge(s, 0, y, 28.79, 1.95, 3.67, 0.94, ruby, 1.06, 0.32);
    basis(a + PI / 8);
    lozenge(s, 0, 13, 23.65, 2.45, 5.1, 1, gilt, 1.7, 0.22);
  }
  basis();
  return s.finish(parent);
}

function halo(parent, r, n) {
  const s = new Surface();
  for (let i = 0; i < n; i++) {
    const a = (i * turn) / n,
      b = a + turn / n;
    s.face(
      i % 2 ? gold : silk,
      polar(r, 0, a),
      polar(r, 0, b),
      polar(r - 0.76, 0, b),
      polar(r - 0.76, 0, a),
    );
    s.face(
      amber,
      polar(r, 0, a),
      polar(r, 0, b),
      polar(r, -0.65, b),
      polar(r, -0.65, a),
    );
    basis(a);
    const w = i % 4 === 0 ? 1.8 : 0.7,
      h = i % 4 === 0 ? 4 : 1.85;
    s.face(
      light,
      p(-w, 0, r + 0.85),
      p(0, 0, r + h),
      p(w, 0, r + 0.85),
      p(0, 0, r - 0.43),
    );
    basis();
  }
  return s.finish(parent);
}

function stardust(parent) {
  const s = new Surface();
  for (let i = 0; i < 56; i++) {
    const r = 11 + 8 * (0.5 + 0.5 * sin(i * 29)),
      y = 112 + ((i * 13.43) % 30);
    basis(i * 2.4);
    const w = 0.13 + (i % 5) * 0.056;
    lozenge(s, 0, y, r, w, 3.7 * w, w, [gold, light, silk, light]);
    lozenge(s, 0, y, r, w, 3.7 * w, -w, [gold, light, silk, light]);
  }
  basis();
  return s.finish(parent);
}

// During the coronation a sun wheel unfolds in the plane of the wings.
// Both sides have a raised ridge. The wave and sparks travel independently.
function sunWheel(parent) {
  const s = new Surface();
  const n = 40;
  const ray = (r, a, z = 0) => [r * cos(a), r * sin(a), z];
  for (let i = 0; i < n; i++) {
    const a = (i * turn) / n,
      b = a + turn / n,
      mid = (a + b) / 2;
    const r = i % 4 === 0 ? 43 : i % 2 === 0 ? 36 : 30;
    const l = ray(24, a),
      u = ray(24, b),
      v = ray(r, mid);
    for (const k of signs) {
      const m = ray(26, mid, k * 1.4);
      s.face([amber, gold, light], l, m, v);
      s.face([bronze, amber, gold], u, m, v);
      s.face(silk, l, m, u);
    }
    for (const [r, w, c] of [
      [24, 0.82, silk],
      [22.6, 0.37, gold],
    ]) {
      s.face(c, ray(r, a), ray(r, b), ray(r - w, b), ray(r - w, a));
    }
    if (i % 2 === 0) s.face(light, ray(21.8, a), ray(20, mid), ray(21.8, b));
  }
  return s.finish(parent);
}
function procession(parent) {
  const s = new Surface();
  for (let i = 0; i < 72; i++) {
    basis((i * turn) / 72);
    const y = 4 * sin(i * 25.9),
      r = 29 + 2 * cos(i * 9);
    const w = i % 3 === 0 ? 0.82 : 0.33;
    lozenge(s, 0, y, r, w, w * 6.7, 0.44, [light, amber, gold, light]);
    lozenge(s, 0, y, r, w, w * 6.7, -0.44, gilt);
  }
  basis();
  return s.finish(parent);
}

export function build(world = {}) {
  leaves = [];
  nearby = invited = pressed = false;
  openAmount = 0;
  const root = new T.Group();
  stone = new Surface();
  enamel = new Surface();
  glow = new Surface();
  foundation();
  keep();
  wings();
  stone.finish(root, true, "Citadel stonework");
  enamel.finish(root, false, "Gilded masonry and wings");

  // The four compass faces share their immutable geometry. Each gate leaf
  // remains independent because per-instance motion is not streamed.
  stone = new Surface();
  enamel = new Surface();
  approach(diagonal);
  sentinel(0);
  buttress(0);
  facade(diagonal, root);
  pier(PI / 8);
  pier((3 * PI) / 8);
  stone.finish(root, true, "Approaches and turrets", false, 4);
  enamel.finish(root, false, "Heraldry and inlay", false, 4);
  fire = glow.finish(root, false, "Lanterns", true, 4);
  basis();
  interior = court(root, world, {
    Surface,
    basis,
    p,
    polar,
    drum,
    block,
    panel,
    strip,
    lozenge,
    ink,
    night,
    basalt,
    slate,
    edge,
    copper,
    bronze,
    amber,
    gold,
    silk,
    light,
    wine,
    red,
    scarlet,
    rose,
    gilt,
    ruby,
  });
  jewel = heart(root);
  crown = coronet(root);
  dial = halo(root, 16, 32);
  embers = stardust(root);
  wave = halo(root, 24, 48);
  sparks = procession(root);
  rays = sunWheel(root);
  for (const [mesh, name] of [
    [jewel, "Sovereign Heart"],
    [crown, "Crown"],
    [dial, "Orbital dial"],
    [embers, "Sparks"],
    [wave, "Coronation wave"],
    [sparks, "Procession"],
    [rays, "Solar halo"],
  ]) {
    mesh.name = name;
    mesh.userData.collision = "passable";
  }
  // Echo the outdoor coronation at eye level inside the throne hall.
  regalia = crown.clone();
  regalia.name = "Coronation above the throne";
  root.add(regalia);
  stone = enamel = glow = null;
  age = duration;
  update(0, 0);
  return root;
}

const duration = 7;
// In older viewers a click on the arch or the red approach opens all gates.
export function onVisit(near) {
  nearby = near;
  invited = false;
}
export function onKeys(keys) {
  if (keys.includes(" ") && !pressed) invited = true;
  pressed = keys.includes(" ");
}
export function onClick(x, y, z) {
  const u = (x - z) * Math.SQRT1_2,
    v = (x + z) * Math.SQRT1_2;
  if (interior.activate(u, y, v)) return;
  if (
    y < 44 &&
    Math.max(Math.abs(u), Math.abs(v)) > 15 &&
    Math.min(Math.abs(u), Math.abs(v)) < 7
  ) {
    invited = true;
    return;
  }
  if (age >= duration) age = 0;
}

function ease(u) {
  const t = Math.min(1, Math.max(0, u));
  return t * t * (3 - 2 * t);
}

export function update(t, dt) {
  const direction = invited || nearby ? 1 : -1;
  openAmount = Math.max(0, Math.min(1, openAmount + (direction * dt) / 1.1));
  for (const { leaf, x, z } of leaves) {
    const distance = 5.08 * ease(openAmount);
    leaf.position.set(distance * x, 0, distance * z);
  }
  age = Math.min(duration, age + dt);
  const lift = ease(age / 2.25);
  const power = ease((age - 1.25) / 1.8) * ease((duration - age) / 1.95);
  crown.position.y = 143 + 1.2 * sin(t * 0.79) + 4 * power;
  crown.rotation.y = diagonal + t * 0.081 + quarter * ease(age / duration);
  jewel.position.y = 126 + 1.45 * sin(t * 0.79) + 2 * power;
  jewel.rotation.y = -t * 0.35 - turn * ease(age / duration);
  jewel.scale.setScalar(1 + 0.15 * power);
  dial.position.y = 112 + 0.45 * cos(t);
  dial.rotation.y = t * 0.22;
  embers.rotation.y = -0.15 * t;
  embers.position.y = 1.6 * sin(1.26 * t) + power * 3;
  fire.material.color.setRGB(
    1,
    0.87 + sin(4 * t) * 0.09,
    0.81 + 0.1 * cos(5 * t),
  );

  wave.visible = age < duration;
  wave.position.y = 13 + lift * 96;
  wave.rotation.y = -t * 0.28;
  wave.scale.setScalar(
    (1.21 + 0.04 * sin(age * 4)) * ease((duration - age) / 1.8),
  );
  sparks.position.y = wave.position.y + 2 + ease((age - 1.75) / 2.8) * 65;
  sparks.scale.set(1, 0.48 + power * 1.4, 1);
  sparks.rotation.y = t * 0.15;
  sparks.material.opacity = ease(age / 0.3) * ease((3.85 - age) / 1.12);
  sparks.visible = sparks.material.opacity > 0;
  rays.visible = power > 0;
  rays.position.y = jewel.position.y;
  rays.rotation.set(0, diagonal, t * 0.14, "YXZ");
  rays.scale.setScalar(power);
  regalia.position.set(-1.47, 15.1 + 1.39 * power, -1.47);
  regalia.scale.setScalar(0.043 * power);
  regalia.rotation.y = crown.rotation.y + age * 0.53;
  regalia.visible = power > 0;
  interior.update(t, dt, power);
}
