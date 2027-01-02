// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// The third floor, and what it is for.
import * as T from "three";
import { Kit, piece } from "./parts.js";
import { X, Y } from "./map.js";
const CX = X(6), CZ = -6, FLOOR = Y(3), WIDE = 13, LONG = 21, HIGH = 2.2;
const ENAMEL = "#f4f3ec", PIPE = "#8d9693";
export const front = new T.Matrix4().makeRotationY(Math.PI).setPosition(CX, FLOOR + 1.12, CZ - LONG / 2 - 0.08);
const LOW = -8.6, HIGHEST = 1.6; // where the bather's underside begins, with his head just under the bottom of the tub, and where it ends
const at = {};
let full = 0, clock = 0, over = false;
export const line = () => (!over ? null : clock < 7 ? "Keith: You have been a long time." : "Keith: That will be all. Thank you.");
export function bathroom(add) {
  const tub = new Kit("Tub", "solid");
  for (const side of [-1, 1]) {
    tub.box(CX + (side * (WIDE - 0.5)) / 2, FLOOR + HIGH / 2, CZ, 0.5, HIGH, LONG, ENAMEL).box(CX, FLOOR + HIGH / 2, CZ + (side * (LONG - 0.5)) / 2, WIDE, HIGH, 0.5, ENAMEL);
    tub.box(CX + side * 4.6, FLOOR + 3, CZ - LONG / 2 - 1, 0.5, 6, 0.5, PIPE);
  }
  tub.box(CX, FLOOR + 0.1, CZ, WIDE - 0.6, 0.2, LONG - 0.6, ENAMEL);
  tub.box(CX, FLOOR + 6, CZ - LONG / 2 - 1, 9.7, 0.5, 0.5, PIPE).box(CX, FLOOR + 6, CZ - LONG / 2 + 0.6, 0.7, 0.7, 3.2, PIPE).box(CX, FLOOR + 5.6, CZ - LONG / 2 + 1.9, 0.9, 0.7, 0.9, PIPE);
  add(tub.mesh());
  const sign = new T.Matrix4().makeRotationY(Math.PI).setPosition(CX, FLOOR + 5.1, CZ - LONG / 2 - 1);
  for (const [name, text, color] of [["vacant", "VACANT", "#2f9e3f"], ["engaged", "ENGAGED", "#c22a1f"]]) {
    at[name] = add(new Kit("Sign " + text).at(sign).box(0, 0, 0, 3.4, 1, 0.12, color).text(text, 0, 0, 0.07, "#f4f3ec", 0.09).mesh());
  }
  at.engaged.visible = false;
  at.water = add(piece("Bath water", WIDE - 1, 1, LONG - 1, "#5fb4cf"));
  at.stream = add(piece("Stream", 0.6, 1, 0.6, "#8fd0e2"));
  at.guest = add(duck());
  at.water.position.set(CX, FLOOR + 0.2, CZ); at.stream.position.set(CX, FLOOR + 3, CZ - LONG / 2 + 1.9); at.guest.position.set(CX, FLOOR + LOW, CZ + 1);
  at.guest.rotation.y = Math.PI;
  run(0, false);
}
// The water rises, and the bather comes up out of it, however shallow it is.
export function run(dt, on) {
  if (on && full < 1) full = Math.min(1, full + dt / 11);
  else if (on) { over = true; clock += dt; }
  const depth = 0.02 + full * 1.6;
  at.water.visible = full > 0; at.water.scale.y = depth; at.water.position.y = FLOOR + 0.2 + depth / 2;
  at.stream.visible = on && full < 1;
  const top = FLOOR + 5.3, low = FLOOR + 0.2 + depth;
  at.stream.scale.y = top - low; at.stream.position.y = (top + low) / 2;
  at.guest.visible = full > 0;
  at.guest.position.y = FLOOR + LOW + (HIGHEST - LOW) * full * full * (3 - 2 * full) + Math.sin(clock * 0.9) * 0.08;
  at.vacant.visible = !over; at.engaged.visible = over;
}
function duck() {
  const parts = [[0, 3.7, 0, 4.7, 3.7, 5.9, 0, 0], [0, 5.9, -5, 1.9, 1.1, 2.7, 0.75, 0], [4.2, 4.3, -0.7, 0.9, 1.9, 3.3, 0.25, 0], [-4.2, 4.3, -0.7, 0.9, 1.9, 3.3, 0.25, 0], [0, 10.2, 2.5, 3.5, 3.4, 3.5, 0, 0], [0, 9.3, 6.2, 2.2, 0.75, 1.7, 0, 1]];
  const inks = [["#ffff66", "#ffdd00", "#ffbb00", "#cc8800"], ["#ff9933", "#ff6600", "#ff6600", "#cc3300"]], unit = 1 / 1.4, B = 0.44, cells = new Map(), key = (...k) => k.join();
  for (const [x, y, z, w, h, l, tilt, stuff] of parts) {
    const c = Math.cos(tilt), s = Math.sin(tilt);
    for (let i = -9; i <= 9; i++) for (let j = 0; j < 21; j++) for (let k = -12; k <= 12; k++) {
      const dy = (j + 0.5) * unit - y, dz = k * unit - z, p = [(i * unit - x) / w, (dy * c + dz * s) / h, (dz * c - dy * s) / l];
      if (Math.hypot(...p) > 1) continue;
      const n = [p[0] / w, p[1] / h, p[2] / l], light = (-0.35 * n[0] + 0.8 * n[1] + 0.45 * n[2]) / (Math.hypot(...n) || 1) + ((i + j + k) % 2 ? 0.14 : -0.14);
      cells.set(key(i, j, k), [i, j, k, inks[stuff][light > 0.75 ? 0 : light > 0.15 ? 1 : light > -0.4 ? 2 : 3]]);
    }
  }
  for (const side of [-1, 1]) for (const [i, j, color] of [[2, 15, "#000000"], [3, 15, "#000000"], [2, 16, "#000000"], [3, 16, "#000000"], [side < 0 ? 3 : 2, 16, "#ffffff"]])
    for (let k = 12; k > 0; k--) { const cell = cells.get(key(side * i, j, k)); if (cell) { cell[3] = color; break; } }
  const kit = new Kit("Keith");
  for (const [i, j, k, color] of cells.values())
    if (![[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].every(([a, c, d]) => cells.has(key(i + a, j + c, k + d)))) kit.box(i * B, (j + 0.5) * B, k * B, B, B, B, color);
  kit.box(0, 4.5 * B, 8.4 * B, (35 / 12) * B, (13 / 12) * B, 0.8 * B, "#cc0000").text("KEITH", 0, 4.5 * B, B / 12, "#ffffff", 8.85 * B);
  return kit.mesh();
}
