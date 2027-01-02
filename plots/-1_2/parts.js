// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
import * as T from "three";
import { glyph } from "./font.js";
import { CELL, X, Y } from "./map.js";
// Flat colour, with a fixed shade for each way a face can point.
const block = new T.BoxGeometry(1, 1, 1);
block.setAttribute("color", new T.BufferAttribute(new Float32Array([0.8, 0.8, 1, 0.5, 0.66, 0.66].flatMap((v) => Array(12).fill(v))), 3));
const inks = new Map();
export function ink(hex) {
  if (!inks.has(hex)) inks.set(hex, new T.Color(hex).toArray().map((v) => Math.round(v * 256) / 256));
  return inks.get(hex);
}
const paint = () => new T.MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
const local = new T.Matrix4(), place = new T.Matrix4();
// Many boxes in one object. A frame is where a sign or fitting hangs.
export class Kit {
  constructor(name, collision = "passable") { Object.assign(this, { name, collision, cells: [], frame: null }); }
  at(frame) { this.frame = frame; return this; }
  // Centre and size.
  box(x, y, z, w, h, d, color, turn = 0) {
    local.makeRotationZ(turn).scale(new T.Vector3(w, h, d)).setPosition(x, y, z);
    this.cells.push([(this.frame ? place.multiplyMatrices(this.frame, local) : local).toArray(), color]);
    return this;
  }
  text(s, x, y, px, color, z = 0.03) {
    let left = x - (s.length * 6 - 1) * px * 0.5;
    for (const ch of s) {
      if (ch !== " ") for (const [gx, gy, w, h] of glyph(ch)) this.box(left + (gx + w / 2) * px, y + (3.5 - gy - h / 2) * px, z, w * px, h * px, 0.02, color);
      left += 6 * px;
    }
    return this;
  }
  // Pixel pictures, rows from the top.
  art(rows, x, y, px, color, z = 0.03) {
    rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === "#") { let n = 1; while (row[i + n] === "#") n++; this.box(x + (i + n / 2 - row.length / 2) * px, y + (rows.length / 2 - j - 0.5) * px, z, n * px, px, 0.02, color); i += n; } });
    return this;
  }
  // The works' own numerals: which edges of a square are drawn.
  numeral(n, x, y, size, color, z = 0.03, turn = 0) {
    for (const [ax, ay, w, h] of strokes(n)) {
      const c = Math.cos(turn), s = Math.sin(turn), px = ax * size, py = ay * size;
      this.box(x + px * c - py * s, y + px * s + py * c, z, w * size, h * size, 0.02, color, turn);
    }
    return this;
  }
  // Near enough round.
  disc(x, y, radius, d, color, z = 0) {
    for (let i = 0; i < 8; i++) this.box(x, y, z, 2 * radius * Math.cos(Math.PI / 16), 2 * radius * Math.sin(Math.PI / 16), d, color, (i * Math.PI) / 8);
    return this;
  }
  mesh() {
    const n = this.cells.length, m = new T.InstancedMesh(block, paint(), n), c = new Float32Array(n * 3);
    this.cells.forEach(([k, color], i) => { m.instanceMatrix.array.set(k.map((v) => Math.round(v * 1e4) / 1e4), i * 16); c.set(ink(color), i * 3); });
    m.instanceColor = new T.InstancedBufferAttribute(c, 3);
    m.name = this.name;
    m.userData.collision = this.collision;
    return m;
  }
}
const EDGES = { t: [0, 0.42, 1, 0.16], b: [0, -0.42, 1, 0.16], l: [-0.42, 0, 0.16, 1], r: [0.42, 0, 0.16, 1] };
export const strokes = (n) => [..."tblr lb rb tl tr lbr tlb trb ltr tb".split(" ")[n]].map((k) => EDGES[k]);
// The first four are on the drum, and the rest only on the lock that asks for them.
export const shapes = [
  ["...#...", "..###..", ".#####.", "#######", ".#####.", "..###..", "...#..."],
  ["..###..", "..###..", "#######", "#######", "#######", "..###..", "..###.."],
  ["#######", "#.....#", "#.....#", "#.....#", "#.....#", "#.....#", "#######"],
  ["...#...", "...#...", "..###..", "..###..", ".#####.", ".#####.", "#######"],
  ["#######", ".#####.", "..###..", "...#...", "..###..", ".#####.", "#######"],
  ["###.###", "###.###", "###.###", ".......", "###.###", "###.###", "###.###"],
  ["##.....", "##.....", "####...", "####...", "######.", "######.", "#######"],
  ["##.##.##", "##.##.##", "##.##.##", "##.##.##", "##.##.##", "##.##.##", "##.##.##"],
  ["##.....", "###....", ".###...", "..###..", "...###.", "....###", ".....##"],
  ["##...##", "##...##", "..###..", "..###..", "..###..", "##...##", "##...##"],
];
// A frame on a wall of a cell, facing into it: local x runs to the right as you look at it.
export function wall(l, c, r, side, offset = 0, height = 1.5, off = 0.16) {
  const m = new T.Matrix4().makeRotationY([0, -Math.PI / 2, Math.PI, Math.PI / 2][side]);
  const d = CELL / 2 - off, [ux, uz] = [[1, 0], [0, 1], [-1, 0], [0, -1]][side], [nx, nz] = [[0, -1], [1, 0], [0, 1], [-1, 0]][side];
  return m.setPosition(X(c) + nx * d + ux * offset, Y(l) + height, X(r) + nz * d + uz * offset);
}
export function hang(mesh, frame) {
  frame.decompose(mesh.position, mesh.quaternion, new T.Vector3());
  return mesh;
}
// One box that changes colour or moves by itself.
export function piece(name, w, h, d, color, collision = "passable") {
  const m = new T.Mesh(block, paint());
  m.material.color.setRGB(...ink(color));
  m.scale.set(w, h, d);
  m.name = name;
  m.userData.collision = collision;
  return m;
}
export function glass(list) {
  const m = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ color: 0x99ccdd, transparent: true, opacity: 0.18, depthWrite: false }), list.length);
  list.forEach(([x, y, z, w, h, d], i) => m.setMatrixAt(i, local.makeScale(w, h, d).setPosition(x, y, z)));
  m.name = "Glass";
  m.userData.collision = "solid";
  return m;
}
