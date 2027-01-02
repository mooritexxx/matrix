// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// The three generators in the switch room, and their cables.
import * as T from "three";
import { Kit, wall } from "./parts.js";
import { run as cable } from "./heat.js";
import { running } from "./logic.js";
import { X, Y } from "./map.js";
const DARK = "#2b2e2d", STEEL = "#6c7370", PALE = "#efece0", BODY = "#6b7a45", RIB = "#56633a", BEIGE = "#b8b09c", CLIP = "#a39c86";
export const BOLT = ["...##", "..##.", ".##..", "#####", "..##.", ".##..", "##..."];
// Where each supply is on the switchboard, and how wide. The first is for the lift or the drum.
export const SUPPLIES = [[-1.05, 0.36], [0.525, 0.36], [1.575, 0.36]];
const wheels = [];
function machine(add, k, lamp, n, x, z, turn, on) {
  const frame = new T.Matrix4().makeRotationY(turn).setPosition(x, Y(1), z), body = new Kit("Generator " + n, "solid").at(frame);
  body.box(0, 0.2, 0, 4.8, 0.4, 1.8, "#8b887c").box(-1.2, 1.15, 0, 1.9, 1.5, 1.4, BODY).box(-1.2, 2, 0, 1.4, 0.2, 1, RIB);
  for (let i = 0; i < 4; i++) body.box(-1.95 + i * 0.5, 1.15, 0, 0.1, 1.6, 1.5, RIB);
  body.box(0.4, 1.25, 0, 1.6, 0.22, 0.22, "#c9ccc6").box(1.55, 1.1, 0, 1.1, 1.4, 1.2, BODY).box(1.55, 1.9, 0, 0.6, 0.2, 0.6, RIB);
  add(body.mesh());
  const face = frame.clone().multiply(new T.Matrix4().makeTranslation(-1.2, 1.25, 0.77));
  k.at(face).box(0, 0, 0, 1.5, 0.8, 0.05, DARK).art(BOLT, -0.32, 0.12, 0.06, "#f0c419", 0.035).text(String(n), 0.28, 0.12, 0.065, PALE, 0.035);
  lamp("generator " + n, face, 0, -0.26, on);
  const wheel = new Kit("Flywheel " + n);
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; wheel.box(Math.sin(a) * 0.72, Math.cos(a) * 0.72, 0, 0.42, 0.18, 0.24, i % 6 ? "#8d5a2b" : PALE, -a); }
  for (let i = 0; i < 3; i++) wheel.box(0, 0, 0, 1.4, 0.1, 0.1, "#6e4520", (i * Math.PI) / 3);
  const m = add(wheel.mesh());
  m.rotation.order = "YXZ";
  m.rotation.y = Math.PI / 2;
  m.position.set(0.4, 1.25, 0).applyMatrix4(frame);
  wheels.push({ m, n, turn: 0 });
}
export function generators(add, k, lamp, state) {
  const y = Y(1), north = -11.77, south = 5.77, east = 41.76, low = y + 0.3, mid = y + 0.52, board = y + 0.66, at = SUPPLIES.map(([x]) => X(6) + x);
  machine(add, k, lamp, 1, 38.6, -10.7, 0, () => state().gen1);
  machine(add, k, lamp, 2, 27.6, -10.7, 0, () => state().gen2);
  machine(add, k, lamp, 3, 27.6, 4.7, Math.PI, () => state().standby);
  const lay = (...points) => cable(k, points, 0.1, BEIGE, CLIP);
  // Each to its own supply on the switchboard.
  lay([40.7, mid, -10.7], [east, mid, -10.7], [east, mid, at[0]], [east, board, at[0]]);
  lay([30, low, -10.7], [30.25, low, -10.7], [30.25, low, north], [east, low, north], [east, low, at[1]], [east, board, at[1]]);
  lay([30, low, 4.7], [30.25, low, 4.7], [30.25, low, south], [east, low, south], [east, low, at[2]], [east, board, at[2]]);
  // Each to what starts it.
  lay([east, mid, -7.6], [east, y + 1.1, -7.6]);
  lay([33, low, north], [33, y + 0.5, north]);
  lay([33, low, south], [33, y + 0.75, south]);
  // From the shutter, along under the gantry's ceiling, through the floor and down to the keypad.
  const f = wall(2, 6, 8, 0, 2.95, 2.6), pad = X(12), over = Y(2) + 5.35, under = y + 5.45;
  lay([-0.05, Y(2) + 3, 6.24], [-0.05, over, 6.24], [pad, over, 6.24], [pad, under, 6.24], [pad, under, south], [pad, y + 2.45, south]);
  // To it from the plate in the floor, and from it to what winds the shutter.
  const flat = Y(2) + 0.02;
  lay([-3, flat, 14.3], [-3, flat, 6.24], [-0.05, flat, 6.24], [-0.05, Y(2) + 2.2, 6.24]);
  lay([-0.24, Y(2) + 3, 6.24], [-0.24, Y(2) + 5.24, 6.24], [-0.85, Y(2) + 5.24, 6.24]);
  k.at(f).box(0, 0, 0.03, 0.5, 0.7, 0.1, DARK).art(BOLT, 0, 0.12, 0.045, "#f0c419", 0.09);
  lamp("shutter", f.clone().multiply(new T.Matrix4().makeTranslation(0, 0, 0.06)), 0, -0.2, () => state().armed || state().standby);
  k.at(null);
}
export function whirr(dt, s) {
  const on = running(s);
  for (const w of wheels) { if (on[w.n - 1]) w.turn += Math.min(dt, 0.2) * 7; w.m.rotation.z = w.turn; }
}
