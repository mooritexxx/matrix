// Building kit. Fixtures of one type share geometry and draw in a single batch.
import * as T from "three";
export const { sin, cos, PI } = Math,
  tau = 2 * PI,
  sides = [-1, 1],
  top = 226,
  lobby = 12;
export const snow = 0xf2f4f0,
  silver = 0xb9cbd2,
  steel = 0x52697a,
  night = 0x152837,
  ink = 0x091c29,
  teal = 0x36e6e1,
  ice = 0xdbffff,
  brass = 0xd79454,
  copper = 0x985234,
  orange = 0xff5623,
  amber = 0xffc172;
export const arc = (a, r, y) => [r * sin(a), y, r * cos(a)];
const vec = (p) => new T.Vector3(...p);
function material({ shine = 0, lit = false, alpha = 1 }) {
  const opts = { color: 0xffffff, opacity: alpha };
  return lit
    ? new T.MeshBasicMaterial(opts)
    : new T.MeshStandardMaterial({
        ...opts,
        metalness: shine,
        roughness: 0.42,
      });
}
function finish(group, obj, label, { solid = false, action }) {
  obj.name = label;
  obj.userData.collision = solid ? "solid" : "passable";
  if (action) obj.userData.walkAction = action;
  group.add(obj);
  return obj;
}
export class Batch {
  constructor(parent, label, opts = {}) {
    this.parent = parent;
    this.label = label;
    this.opts = opts;
    this.parts = new Map();
  }
  put(shape, c, p, s, q) {
    if (!this.parts.has(shape)) this.parts.set(shape, []);
    this.parts
      .get(shape)
      .push([new T.Matrix4().compose(vec(p), q, vec(s)), new T.Color(c)]);
  }
  box(c, x, y, z, w, h, d, yaw = 0, tilt = 0, roll = 0) {
    this.put(
      "box",
      c,
      [x, y, z],
      [w, h, d],
      new T.Quaternion().setFromEuler(new T.Euler(tilt, yaw, roll, "YXZ")),
    );
  }
  drum(c, x, y, z, r, h, n = 48, ratio = 1, length = r) {
    this.put(n + "," + ratio, c, [x, y, z], [r, h, length], new T.Quaternion());
  }
  stone(c, x, y, z, w, h, d, yaw = 0) {
    this.put(
      "stone",
      c,
      [x, y, z],
      [w, h, d],
      new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), yaw),
    );
  }
  bar(c, a, b, w, d = w, round = false) {
    const v = vec(b).sub(vec(a)),
      len = v.length();
    if (len < 0.0001) return;
    const q = new T.Quaternion().setFromUnitVectors(
      new T.Vector3(0, 1, 0),
      v.normalize(),
    );
    this.put(
      round ? "10,1" : "box",
      c,
      vec(a).lerp(vec(b), 0.5).toArray(),
      [w, len, d],
      q,
    );
  }
  ring(c, y, r, w, h, n = 80, start = 0, end = tau) {
    const step = (end - start) / n;
    for (let i = 0; i < n; i++) {
      const a = start + step * (i + 0.5);
      this.box(
        c,
        ...arc(a, r, y),
        2 * (r + w * 0.5) * Math.tan(step / 2) + 0.002,
        h,
        w,
        a,
      );
    }
  }
  finish() {
    for (const [key, items] of this.parts) {
      const [n, t] = key.split(",").map(Number);
      const g =
        key === "box"
          ? new T.BoxGeometry()
          : key === "stone"
            ? new T.DodecahedronGeometry()
            : new T.CylinderGeometry(t, 1, 1, n);
      const mesh = new T.InstancedMesh(g, material(this.opts), items.length);
      items.forEach(([m, c], i) => {
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, c);
      });
      finish(this.parent, mesh, this.label, this.opts);
    }
  }
}
// Skins have independent panel normals and baked shades along their edges.
export class Skin {
  constructor(parent, label, opts = {}) {
    this.parent = parent;
    this.label = label;
    this.opts = opts;
    this.p = [];
    this.c = [];
    this.ids = [];
  }
  face(c, a, b, d, e, shades = [1, 1, 1, 1]) {
    const ix = this.p.length / 3,
      col = new T.Color(c);
    for (const [i, v] of [a, b, d, e].entries()) {
      this.p.push(...v.map((n) => Math.round(n * 10000) / 10000));
      this.c.push(
        ...col.toArray().map((n) => Math.round(n * shades[i] * 1e5) / 1e5),
      );
    }
    this.ids.push(ix, ix + 1, ix + 2, ix, ix + 2, ix + 3);
  }
  finish() {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.ids);
    g.computeVertexNormals();
    const m = material(this.opts);
    m.vertexColors = true;
    return finish(this.parent, new T.Mesh(g, m), this.label, this.opts);
  }
}
const glyphs = {
  A: "00 24 40/12 32",
  C: "44 14 03 01 10 40",
  D: "00 04 24 43 41 20 00",
  E: "44 04 00 40/02 32",
  F: "44 04 00/02 32",
  G: "44 14 03 01 10 40 42 22",
  H: "00 04/40 44/02 42",
  I: "10 30/20 24/14 34",
  L: "04 00 40",
  N: "00 04 40 44",
  O: "10 01 03 14 34 43 41 30 10",
  P: "00 04 34 43 32 02",
  R: "00 04 34 43 32 02/22 40",
  S: "43 34 14 03 12 32 41 30 10 01",
  T: "04 44/24 20",
  U: "04 01 10 30 41 44",
  V: "04 20 44",
  W: "04 10 22 30 44",
  Y: "04 22 44/22 20",
  0: "10 01 03 14 34 43 41 30 10",
  1: "13 24 20/10 30",
  2: "03 14 34 43 00 40",
  3: "04 44 22 41 30 00",
  4: "34 02 42/34 30",
  5: "44 04 02 32 41 30 00",
  6: "44 14 03 01 10 30 41 32 02",
  7: "04 44 10",
  8: "12 03 14 34 43 32 12 01 10 30 41 32",
  9: "34 43 32 12 03 14 34 43 40",
};
Object.assign(glyphs, {
  B: "00 04 34 43 32 02/32 41 30 00",
  K: "00 04/10 10/01 44/22 40",
  M: "00 04 22 44 40",
  X: "04 40/00 44",
  Z: "04 44 00 40",
  J: "04 44/34 31 20 10 01",
  D: "00 04 34 43 41 30 00",
});
export function sign(batch, word, x, y, z, h, c = ice, angle = 0) {
  const s = h / 4,
    start = (word.length * 6 - 2) / 2;
  for (let i = 0; i < word.length; i++) {
    const line = glyphs[word[i]];
    if (!line) continue;
    for (const stroke of line.split("/")) {
      let last;
      for (const p of stroke.split(" ")) {
        const dx = (i * 6 + Number(p[0]) - start) * s;
        const end = [
          x + dx * cos(angle),
          y + Number(p[1]) * s,
          z - dx * sin(angle),
        ];
        if (last) batch.bar(c, last, end, s * 0.36);
        last = end;
      }
    }
  }
}
