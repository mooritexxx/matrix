// Keith.
import * as T from "three";
import { Batch } from "./draw.js";

// [x, y, z, width, height, length, tilt, material], facing +Z. Later ones win.
const parts = [
  [0, 3.7, 0, 4.7, 3.7, 5.9, 0, 0],
  [0, 5.9, -5, 1.9, 1.1, 2.7, 0.75, 0],
  [4.2, 4.3, -0.7, 0.9, 1.9, 3.3, 0.25, 0],
  [-4.2, 4.3, -0.7, 0.9, 1.9, 3.3, 0.25, 0],
  [0, 10.2, 2.5, 3.5, 3.4, 3.5, 0, 0],
  [0, 9.3, 6.2, 2.2, 0.75, 1.7, 0, 1],
];
const inks = [["#ffff66", "#ffdd00", "#ffbb00", "#cc8800"], ["#ff9933", "#ff6600", "#ff6600", "#cc3300"]];
const TALL = 2.1, // times the size of the figures above
  BLOCK = 1.5,
  unit = BLOCK / TALL;
export const REACH = 16.5; // how far any of Keith gets from the middle
export const HEIGHT = 30;
const group = new T.Group();
let clock = 0,
  yaw = 0;
export const keith = { group, x: 0, z: 0 };
export function hatch() {
  const cells = new Map();
  const key = (i, j, k) => i + "," + j + "," + k;
  for (const [x, y, z, w, h, l, tilt, stuff] of parts) {
    const c = Math.cos(tilt),
      s = Math.sin(tilt);
    for (let i = -9; i <= 9; i++)
      for (let j = 0; j < 21; j++)
        for (let k = -12; k <= 12; k++) {
          const dy = (j + 0.5) * unit - y,
            dz = k * unit - z;
          const p = [(i * unit - x) / w, (dy * c + dz * s) / h, (dz * c - dy * s) / l];
          if (Math.hypot(...p) > 1) continue;
          // Lit from the upper left, in four shades and a dither.
          const n = [p[0] / w, p[1] / h, p[2] / l],
            size = Math.hypot(...n) || 1;
          const light = (-0.35 * n[0] + 0.8 * n[1] + 0.45 * n[2]) / size + ((i + j + k) % 2 ? 0.14 : -0.14);
          cells.set(key(i, j, k), [i, j, k, inks[stuff][light > 0.75 ? 0 : light > 0.15 ? 1 : light > -0.4 ? 2 : 3]]);
        }
  }
  // Eyes go on whichever block is outermost.
  for (const side of [-1, 1])
    for (const [i, j, ink] of [[2, 15, "#000000"], [3, 15, "#000000"], [2, 16, "#000000"], [3, 16, "#000000"], [side < 0 ? 3 : 2, 16, "#ffffff"]])
      for (let k = 12; k > 0; k--) {
        const cell = cells.get(key(side * i, j, k));
        if (!cell) continue;
        cell[3] = ink;
        break;
      }
  const b = new Batch("Keith", true);
  for (const [i, j, k, ink] of cells.values()) {
    const buried = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].every(([a, c, d]) => cells.has(key(i + a, j + c, k + d)));
    if (!buried) b.box(i, j + 0.5, k, 1, 1, 1, ink);
  }
  group.add(b.mesh(BLOCK));
  leave();
  return group;
}
export function leave() {
  group.visible = false;
  group.position.set(0, 4, 0);
}
const toward = (at) => Math.atan2(at.x - keith.x, at.z - keith.z);
export function stand(x, z, at) {
  Object.assign(keith, { x, z });
  group.position.set(x, 0.5, z);
  yaw = toward(at);
  group.visible = true;
  sway(0, null);
}
// Keith does not hurry.
export function sway(dt, at) {
  if (!group.visible) return;
  clock += dt;
  if (at && Math.hypot(at.x - keith.x, at.z - keith.z) > REACH) {
    const off = toward(at) - yaw,
      turn = Math.atan2(Math.sin(off), Math.cos(off));
    if (Math.abs(turn) > 0.1) yaw += Math.sign(turn) * Math.min(0.3 * dt, Math.abs(turn));
  }
  group.rotation.set(0, yaw, Math.sin(clock * 0.9) * 0.015);
}
