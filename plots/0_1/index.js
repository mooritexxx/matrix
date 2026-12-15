/* Bronze Leaf design adapted from Celery Leaf Lab.
MIT License

Copyright (c) 2026 Celery contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
import * as T from "three";

const tau = Math.PI * 2;
const cube = new T.BoxGeometry(1, 1, 1);
const pebble = new T.DodecahedronGeometry(1, 0);
const diamond = new T.OctahedronGeometry(1, 0);
const disk = new T.CylinderGeometry(1, 1, 1, 48);
const ivory = 0xffefbe,
  gold = 0xffbf45,
  pine = 0x154f46,
  lime = 0xcdf565;
let scene, mascot, pollen;
const flowers = [];
function group(parent, x, y, z) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function part(parent, name, shape, color, x, y, z, w, h, d, lit = false) {
  const mat = lit
    ? new T.MeshBasicMaterial({ color })
    : new T.MeshStandardMaterial({ color, roughness: 0.83, flatShading: true });
  const m = new T.Mesh(shape, mat);
  m.name = name;
  m.position.set(x, y, z);
  m.scale.set(w, h, d);
  parent.add(m);
  return m;
}
function batch(parent, name, shape, list, pass = true, lit = false) {
  const mat = lit
    ? new T.MeshBasicMaterial()
    : new T.MeshStandardMaterial({ flatShading: true, roughness: 0.84 });
  const m = new T.InstancedMesh(shape, mat, list.length);
  m.name = name;
  if (pass) m.userData.collision = "passable";
  const tile = new T.Object3D();
  list.forEach(([color, x, y, z, w, h, d, rz = 0, ry = 0, rx = 0], i) => {
    tile.position.set(x, y, z);
    tile.scale.set(w, h, d);
    tile.rotation.set(rx, ry, rz);
    tile.updateMatrix();
    m.setMatrixAt(i, tile.matrix);
    m.setColorAt(i, new T.Color(color));
  });
  parent.add(m);
  return m;
}
function terrace(name, color, r, y, h, z = 0) {
  return part(scene, name, disk, color, 0, y + h / 2, z, r, h, r);
}
function garden() {
  terrace("Basalt rim", 0x13484a, 45, 0, 0.32);
  terrace("Pool", 0x20b5b1, 44, 0.32, 0.12);
  terrace("Shallows", 0x68e1ca, 37, 0.44, 0.07);
  terrace("Island", pine, 33, 0.51, 0.32);
  terrace("Grass", 0x91cf61, 32.7, 0.83, 0.12);
  terrace("Inner path", 0xffdb8c, 24, 0.95, 0.09);
  terrace("Meadow", 0x6ec665, 22.4, 1.04, 0.12);
  terrace("Flower bed", pine, 17, 1.16, 0.28, -2);
  terrace("Moss", 0xb9e46d, 16.6, 1.44, 0.13, -2);
  const pavers = [],
    branches = [],
    crowns = [],
    berries = [],
    ripples = [],
    dots = [];
  for (let i = 0; i < 10; i++) {
    const z = 47 - i * 3.4;
    const top = [0.33, 0.55, 0.7, 0.74, 0.8, 1.08, 1.13, 1.15, 1.29, 1.31][i];
    pavers.push([i % 2 ? ivory : 0xf9dda1, 0, top / 2, z, 8, top, 3.05]);
    dots.push([gold, 0, top + 0.045, z, 0.7, 0.09, 0.7, 0, 0.785]);
  }
  // Gaps in the orchard frame the entrance and the northward path.
  for (let i = 0; i < 40; i++) {
    const a = (i * tau) / 40,
      s = Math.sin(a),
      c = Math.cos(a);
    const x = s * 28,
      z = c * 28;
    if (Math.abs(x) < (c > 0 ? 12 : 6)) continue;
    const h = (c > 0 ? 3.1 : 5.5) + 2 * Math.sin(3 * i) ** 2;
    if (i % 2 === 0) {
      branches.push([0x8a5137, x, 1 + h / 2, z, 1.4, h, 1.4, 0, a]);
      crowns.push(
        [0x188355, x, 1 + h, z, 4.1, 3.6, 4.1],
        [0x48ad55, x, 2.9 + h, z, 3.6, 3.4, 3.6],
        [0xb1e558, x, 5 + h, z, 2.35, 2.8, 2.35],
      );
      for (let k = 0; k < 4; k++) {
        const b = a + 1.4 * k;
        berries.push([
          i % 4 ? 0xff8c5c : gold,
          x + 3.52 * Math.cos(b),
          1.3 + h + 0.7 * (k % 2),
          z + 3.52 * Math.sin(b),
          0.63,
          0.8,
          0.63,
        ]);
      }
    }
    for (let j = -1; j <= 1; j++) {
      const r = 20 + 1.3 * Math.cos(15 * i + j);
      const b = a + 0.058 * j;
      crowns.push([
        j ? 0x238454 : 0x46b34d,
        r * Math.sin(b),
        2,
        r * Math.cos(b),
        1.85,
        1.52 + 0.42 * j,
        1.85,
      ]);
      for (let k = 0; k < 2; k++)
        berries.push([
          [ivory, 0xff6884, 0xffc04c][j + 1],
          r * Math.sin(b) + k - 0.5,
          3.42 + j * 0.45,
          r * Math.cos(b) + 0.38 - k,
          0.42,
          0.51,
          0.42,
        ]);
    }
  }
  for (let i = 0; i < 80; i++) {
    const a = (i * tau) / 80,
      r = 34 + 8 * Math.sin(i * 37) ** 2;
    const x = Math.sin(a) * r,
      z = Math.cos(a) * r;
    if (Math.abs(x) < 5) continue;
    ripples.push([
      i % 2 ? 0x93f1d6 : 0x53d4ca,
      x,
      0.525,
      z,
      1 + 0.7 * (i % 3),
      0.04,
      0.28,
      0,
      a,
    ]);
    if (i % 4 === 0) {
      crowns.push([0x3eaf74, x, 0.61, z, 1.8, 0.14, 1.8]);
      berries.push([0xffb4c4, x, 0.99, z, 0.63, 0.69, 0.63]);
    }
  }
  batch(scene, "Honey steps", cube, pavers, false);
  batch(scene, "Path inlay", cube, dots);
  batch(scene, "Orchard trunks", cube, branches, false);
  batch(scene, "Topiary", pebble, crowns);
  batch(scene, "Apricots and buds", pebble, berries);
  batch(scene, "Reflections", cube, ripples, true, true);
}
function guardian() {
  mascot = group(scene, 0, 3.4, -10);
  const pixels = [];
  function pixel(c, x, y, w, h, depth = 0, back = -2) {
    pixels.push([
      c,
      x - 16 + w / 2,
      30 - y - h / 2,
      (depth + back) / 2,
      w,
      h,
      depth - back,
    ]);
  }
  const ink = 0x562c2b,
    ochre = 0xc77537,
    skin = 0xe99851,
    cream = 0xffdea0,
    coal = 0x23213c;
  pixel(ink, 10, 10, 12, 16);
  pixel(ink, 12, 26, 8, 2);
  pixel(skin, 11, 11, 10, 14, 0.25);
  pixel(cream, 13, 12, 2, 13, 0.42, 0.24);
  pixel(cream, 17, 12, 2, 13, 0.42, 0.24);
  for (const side of [-1, 1]) {
    const left = side < 0;
    pixel(ink, left ? 4 : 17, 7, 11, 4, 1, -3);
    pixel(ink, left ? 7 : 19, 11, 6, 3, 1, -3);
    pixel(ink, left ? 8 : 17, 4, 8, 4, 1, -3);
    pixel(ink, left ? 12 : 17, 3, left ? 3 : 4, 3, 1, -3);
    pixel(ink, left ? 4 : 21, 6, 7, 2, 1, -3);
    pixel(ochre, left ? 5 : 18, 8, 9, 2, 1.32, 0.95);
    pixel(ochre, left ? 8 : 20, 10, 4, 3, 1.32, 0.95);
    pixel(ochre, left ? 9 : 18, 5, 5, 4, 1.32, 0.95);
    pixel(ochre, left ? 12 : 18, 4, 2, 2, 1.32, 0.95);
    pixel(ochre, left ? 5 : 20, 7, left ? 6 : 5, 1, 1.32, 0.95);
    pixel(
      cream,
      left ? 9 : 20,
      left ? 6 : 7,
      left ? 2 : 3,
      left ? 2 : 1,
      1.54,
      1.3,
    );
    pixel(ink, left ? 10 : 17, 16, 5, 4, 1, 0.2);
    pixel(ivory, left ? 11 : 18, 17, 3, 2, 1.2, 0.99);
    pixel(coal, left ? 12 : 19, 17, 1, 2, 1.44, 1.18);
    pixel(0xff7883, left ? 11 : 19, 20, 2, 1, 0.66, 0.23);
    pixel(ink, left ? 7 : 18, 23, 7, 6, 1.22, -2);
    pixel(cream, left ? 8 : 19, 24, 5, 3, 1.55, 1.19);
    pixel(cream, left ? 13 : 17, 25, 2, 3, 1.55, 1.19);
  }
  pixel(ink, 15, 7, 2, 4, 1, -3);
  pixel(ink, 13, 10, 6, 2, 1, -3);
  pixel(ink, 15, 17, 2, 1, 1, 0.15);
  pixel(coal, 14, 21, 4, 1, 0.7, 0.26);
  pixel(coal, 15, 22, 2, 1, 0.7, 0.26);
  pixel(ink, 14, 24, 4, 6, 1.32, -1);
  pixel(skin, 15, 25, 2, 4, 1.81, 1.31);
  batch(mascot, "Bronze Leaf No. 2", cube, pixels);
  const outer = part(
    scene,
    "Sun disc",
    disk,
    0xffbb50,
    0,
    18,
    -15,
    17.5,
    1,
    17.5,
    true,
  );
  outer.rotation.x = Math.PI / 2;
  const inner = part(
    scene,
    "Inner sky",
    disk,
    0xffe594,
    0,
    18,
    -14.42,
    16.6,
    0.32,
    16.6,
    true,
  );
  inner.rotation.x = Math.PI / 2;
  outer.userData.collision = inner.userData.collision = "passable";
  const rays = [],
    motes = [];
  for (let i = 0; i < 36; i++) {
    const a = (tau * i) / 36;
    const r = 19.35;
    if (18 + r * Math.cos(a) > 4)
      rays.push([
        gold,
        r * Math.sin(a),
        18 + r * Math.cos(a),
        -15,
        0.71,
        i % 2 ? 1 : 2,
        0.45,
        -a,
      ]);
    const b = i * 3.39;
    motes.push([
      i % 3 ? ivory : gold,
      Math.sin(b) * (13 + (i % 5)),
      4 + ((i * 37) % 26),
      -5 + Math.cos(b) * 4,
      0.28,
      0.7,
      0.28,
    ]);
  }
  batch(scene, "Sun rays", diamond, rays, true, true);
  pollen = batch(scene, "Pollen", diamond, motes, true, true);
}
function flower(x, z, shade, tint) {
  const base = group(scene, x, 1.57, z);
  part(base, "Planter", disk, pine, 0, 0.28, 0, 3.3, 0.56, 3.3);
  part(base, "Rim", disk, ivory, 0, 0.62, 0, 3.05, 0.18, 3.05);
  part(base, "Soil", disk, 0x67412d, 0, 0.74, 0, 2.65, 0.15, 2.65);
  const sprout = group(base, 0, 0.815, 0);
  const stem = part(sprout, "Sprout", disk, 0x286f36, 0, 1, 0, 0.26, 2, 0.26);
  stem.userData.collision = "passable";
  const leaves = batch(sprout, "Leaves", pebble, [
    [0x38a750, -1, 1.31, 0, 1.6, 0.64, 0.66, -0.55],
    [lime, 1, 0.93, 0, 1.54, 0.63, 0.6, 0.59],
  ]);
  const head = group(sprout, 0, 2, 0);
  const petals = [];
  for (let i = 0; i < 10; i++) {
    const a = (i * tau) / 10;
    petals.push([
      i % 2 ? shade : tint,
      1.8 * Math.sin(a),
      1.8 * Math.cos(a),
      i % 2 ? 0 : 0.29,
      0.83,
      1.55,
      0.63,
      -a,
    ]);
  }
  const crown = batch(head, "Star petals", pebble, petals);
  const heart = part(
    head,
    "Flower centre",
    pebble,
    gold,
    0,
    0,
    0.68,
    1.08,
    1.08,
    0.65,
  );
  heart.userData.collision = "passable";
  const seeds = batch(head, "Freckles", pebble, [
    [ivory, -0.36, 0.22, 1.25, 0.16, 0.16, 0.11],
    [ivory, 0.36, 0.22, 1.25, 0.16, 0.16, 0.11],
    [ivory, 0, -0.31, 1.3, 0.16, 0.16, 0.11],
  ]);
  flowers.push({ sprout, stem, head, leaves, crown, heart, seeds, growth: 0 });
}
export function build() {
  scene = new T.Group();
  garden();
  guardian();
  flower(-10, 4, 0xff5370, 0xff9a76);
  flower(0, 8, 0x54c8ff, 0xdafbff);
  flower(10, 4, 0x945eff, 0xeeaeff);
  update(0, 0);
  return scene;
}
let stage = 0,
  moves = 0,
  hint = false,
  shake = 0;
export function update(t, dt) {
  mascot.position.y = 3.4 + 0.29 * Math.sin(t * 1.45);
  mascot.rotation.y = 0.075 * Math.sin(0.95 * t);
  pollen.position.y = 0.84 * Math.sin(t * 0.8);
  shake = Math.max(0, shake - dt);
  for (let i = 0; i < 3; i++) {
    const f = flowers[i];
    const open = i < stage;
    const active = stage === i;
    f.growth +=
      ((open ? 1 : 0) - f.growth) * (1 - Math.exp(-5 * Math.max(0, dt)));
    const g = f.growth;
    const h = 2.35 + (i === 1 ? 1.55 : 4.55) * g;
    f.stem.scale.y = h;
    f.stem.position.y = h / 2;
    f.leaves.position.y = g * 1.9;
    f.head.position.y = h;
    f.sprout.rotation.z =
      0.055 * Math.sin(t * 1.9 + i) +
      (active ? shake * 0.38 * Math.sin(t * 34) : 0);
    f.head.rotation.z = 0.09 * Math.sin(t * 2 + i) + g * 1.15;
    f.head.rotation.y = (1 - i) * 0.25;
    const size = (active ? 0.68 + 0.055 * Math.sin(4.2 * t) : 0.52) + g * 0.5;
    f.head.scale.setScalar(size);
    f.crown.scale.set(0.59 + g * 0.41, 0.59 + g * 0.41, 1.2 - 0.2 * g);
    f.heart.material.color.set(active ? ivory : gold);
  }
}

const rounds = [
  {
    q: "1/3 · 1000 points. Keep 594 speed and at least 200 defense. Max attack?",
    h: "1/3 · Try again. Subtract 594 speed and the smallest legal defense (200) from 1000.",
    a: ["250 attack", "206 attack", "196 attack"],
    key: 1,
  },
  {
    q: "2/3 · 1000 points. Keep 250 attack, 400+ defense and 300+ speed. Max speed?",
    h: "2/3 · Try again. Max speed leaves exactly 400 defense alongside 250 attack. Total 1000.",
    a: ["300 speed", "400 speed", "350 speed"],
    key: 2,
  },
  {
    q: "3/3 · 1000 points. Keep 156 defense. Attack must beat speed by 10 to 40. Max speed?",
    h: "3/3 · Try again. Of the 844 points left, give attack a 10 point lead. Split the rest evenly.",
    a: ["417 speed", "422 speed", "402 speed"],
    key: 0,
  },
];
export function play({ pressed }) {
  if (stage === 3 && pressed.includes("Plant again")) {
    moves = stage = shake = 0;
    hint = false;
  } else if (stage < 3) {
    const r = rounds[stage];
    const choice = r.a.findIndex((label) => pressed.includes(label));
    if (choice !== -1) {
      moves++;
      hint = choice !== r.key;
      if (hint) shake = 0.48;
      else {
        stage++;
        shake = 0;
      }
    }
  }
  if (stage === 3)
    return {
      actions: ["Plant again"],
      status:
        moves === 3
          ? "Perfect garden! 3 flowers in 3 moves. 427 attack + 156 defense + 417 speed."
          : "Full bloom in " +
            moves +
            " moves! 427 attack + 156 defense + 417 speed. Try for 3 moves.",
    };
  const r = rounds[stage];
  return { actions: r.a, status: hint ? r.h : r.q };
}
