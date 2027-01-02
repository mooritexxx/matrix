// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// What the circuit in the east landing looks like. Only the relays and the control box show where the current is.
import * as T from "three";
import { run } from "./heat.js";
import { Y } from "./map.js";
import { Kit, piece, wall } from "./parts.js";
import { circuit as trace } from "./logic.js";
import { CABLES, RELAYS } from "./wires.js";
const DARK = "#2b2e2d", STEEL = "#6c7370", PALE = "#efece0", COPPER = "#b5794a", BEIGE = "#b8b09c", CLIP = "#a39c86", LIVE = "#ffd84a", HIGH = 1.7;
const y0 = Y(1);
// Points on each wall, and frames there: how far along, and how high.
const N = (x, y) => [x, y0 + y, -11.77], E = (z, y) => [17.77, y0 + y, z], S = (x, y) => [x, y0 + y, 5.77], W = (z, y) => [6.23, y0 + y, z], at = (x, y, z) => [x, y0 + y, z];
const on = { N: (x, y) => wall(1, 8, 5, 0, x - 9, y), E: (z, y) => wall(1, 9, 6, 1, z + 3, y), S: (x, y) => wall(1, 8, 7, 2, 9 - x, y), W: (z, y) => wall(1, 8, 6, 3, -3 - z, y) };
const BOXES = [["N", 8.2], ["N", 15.8], ["E", -8.4], ["E", 2.2], ["S", 15.5], ["S", 8.5], ["W", -0.65], ["W", -5.35]];
// The way each cable goes, in the order of CABLES. Those with a relay are in two halves.
const ROUTES = [
  [[N(8.85, 1.7), N(9.6, 1.7), N(9.6, 0.6), N(14.6, 0.6), N(14.6, 1.7), N(15.15, 1.7)]],
  [[N(16.45, 1.7), at(17.77, 1.7, -11.77), E(-9.05, 1.7)]],
  [[E(-7.75, 1.7), E(-4.2, 1.7)], [E(-1.8, 1.7), E(1.55, 1.7)]], // to the drum's doorway, and on from the other side of it
  [[E(2.85, 1.7), E(4, 1.7)], [E(4.6, 1.7), at(17.77, 1.7, 5.77), S(16.15, 1.7)]],
  [[S(14.85, 1.7), S(12.3, 1.7)], [S(11.7, 1.7), S(9.15, 1.7)]],
  [[S(7.85, 1.7), S(6.9, 1.7), S(6.9, 0.5), at(6.23, 0.5, 5.77), W(0.25, 0.5), W(0.25, 1.7), W(0, 1.7)]], // under the window
  [[W(-1.3, 1.7), W(-1.55, 1.7), W(-1.55, 3.9), W(-2.7, 3.9)], [W(-3.3, 3.9), W(-4.45, 3.9), W(-4.45, 1.7), W(-4.7, 1.7)]], // over the door
  [[W(-6, 1.7), W(-6.25, 1.7), W(-6.25, 0.5), W(-8.7, 0.5)], [W(-9.3, 0.5), at(6.23, 0.5, -11.77), N(6.9, 0.5), N(6.9, 1.7), N(7.55, 1.7)]],
  [[N(8.2, 2.35), N(8.2, 5.6), at(6.23, 5.6, -11.77), W(-5.35, 5.6), W(-5.35, 2.35)]],
  [[E(-8.4, 2.35), E(-8.4, 5.6), at(12, 5.6, -8.4), at(12, 5.6, -0.65), W(-0.65, 5.6), W(-0.65, 2.35)]], // across the ceiling
  [[S(15.5, 2.35), S(15.5, 4.2), S(8.5, 4.2), S(8.5, 2.35)]],
  [[E(-8.4, 1.05), E(-8.4, 0.06), at(13, 0.06, -8.4), at(13, 0.06, -5.35), W(-5.35, 0.06), W(-5.35, 1.05)]], // across the floor
  [[E(2.2, 1.05), E(2.2, 0.2), at(17.77, 0.2, 5.77), S(15.5, 0.2), S(15.5, 1.05)]],
  [[N(8.2, 1.05), N(8.2, 0.45)]], [[N(15.8, 1.05), N(15.8, 0.45)]], [[S(8.5, 1.05), S(8.5, 0.45)]], [[W(-0.65, 1.05), W(-0.65, 0.45)]],
  [[E(2.2, 2.35), E(2.2, 5.45)]],
  [[N(15.8, 2.35), N(15.8, 3.3), N(13.7, 3.3), N(13.7, 1.95)]],
];
const RELAY = { 3: on.E(4.3, HIGH), 4: on.S(12, HIGH), 6: on.W(-3, 3.9), 7: on.W(-9, 0.5) };
// Where the two jumpers lie for each way of joining: middle, angle, length and depth. The first has the top terminal.
const LIE = [[[0, 0, 0, 0.92, 0.1], [0, 0, Math.PI / 2, 0.92, 0.17]], [[0.23, 0.23, Math.PI / 4, 0.65, 0.1], [-0.23, -0.23, Math.PI / 4, 0.65, 0.1]], [[-0.23, 0.23, -Math.PI / 4, 0.65, 0.1], [0.23, -0.23, -Math.PI / 4, 0.65, 0.1]]];
export function circuit({ add, k, lamp, spot, hang, moving, ink, state }) {
  let now = null, was = "";
  const look = () => { const s = state(), id = [...s.wires, s.on[0], s.drum].join(); if (id !== was) { was = id; now = trace(s); } return now; };
  const kit = new Kit("Circuit");
  for (const points of ROUTES.flat()) run(kit, points, 0.11, BEIGE, CLIP);
  add(kit.mesh());
  // Contacts in the sides of the doorway, that touch the cable on the drum.
  for (const z of [-4.13, -1.87]) k.at(null).box(18.06, y0 + HIGH, z, 0.7, 0.2, 0.12, COPPER);
  BOXES.forEach(([side, along], b) => {
    const f = on[side](along, HIGH);
    k.at(f).box(0, 0, 0, 1.3, 1.3, 0.08, DARK).box(0, 0, 0.03, 1.12, 1.12, 0.04, "#1a1d1c");
    for (const [x, y] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) k.box(x * 0.53, y * 0.53, 0.07, 0.2, 0.2, 0.08, COPPER);
    k.box(0, 0, 0.2, 0.2, 0.2, 0.1, "#d08a1e");
    spot("wire" + b, f, 0, 0, 0.85);
    const lie = [0, 1].map((j) => ({ m: add(piece(`Jumper ${b}${"ab"[j]}`, 1, 1, 1, BEIGE)), v: null }));
    const q = new T.Quaternion(), turn = new T.Quaternion(), forward = new T.Vector3(0, 0, 1), from = new T.Quaternion().setFromRotationMatrix(f);
    moving.push((dt) => lie.forEach((o, j) => {
      const how = state().wires[b], goal = LIE[how][j];
      o.v = o.v && dt < 100 ? o.v.map((v, n) => v + (goal[n] - v) * Math.min(1, dt * 14)) : [...goal];
      const [x, y, a, long, z] = o.v;
      o.m.position.set(x, y, z).applyMatrix4(f); o.m.quaternion.copy(from).multiply(turn.setFromAxisAngle(forward, a)); o.m.scale.set(0.12, long, 0.06);
    }));
  });
  for (const i of RELAYS) {
    k.at(RELAY[i]).box(0, 0, 0.05, 0.9, 0.5, 0.2, DARK).art(CABLES[i].relay > 0 ? ["..#..", "...#.", "#####", "...#.", "..#.."] : ["..#..", ".#...", "#####", ".#...", "..#.."], -0.2, 0, 0.07, PALE, 0.16);
    lamp("relay " + i, RELAY[i].clone().multiply(new T.Matrix4().makeTranslation(0, 0, 0.1)), 0.22, 0, () => look().relays[i]);
  }
  // Earth: where the current is lost.
  for (const f of [on.N(8.2, 0.32), on.N(15.8, 0.32), on.S(8.5, 0.32), on.W(-0.65, 0.32)]) k.at(f).box(0, 0, 0, 0.6, 0.44, 0.06, DARK).box(0, 0.1, 0.04, 0.4, 0.05, 0.03, PALE).box(0, 0, 0.04, 0.26, 0.05, 0.03, PALE).box(0, -0.1, 0.04, 0.12, 0.05, 0.03, PALE);
  // The tap on the lift's cable, and the control box: a square for each relay, lit only if the current gets this far, and the button.
  k.at(null).box(17.72, y0 + 5.45, 2.2, 0.26, 0.26, 0.36, STEEL);
  const f = on.N(13.7, 1.5);
  k.at(f).box(0, 0.1, 0, 0.7, 0.9, 0.06, DARK).box(-0.44, -0.15, 0.04, 0.3, 0.1, 0.08, STEEL);
  RELAYS.forEach((i, n) => { const m = add(hang(piece("Relay mark " + n, 0.12, 0.12, 0.04, DARK), f.clone().multiply(new T.Matrix4().makeTranslation((n - 1.5) * 0.16, 0.3, 0.04)))); moving.push(() => m.material.color.setRGB(...ink(look().motor && look().relays[i] ? LIVE : "#4a504d"))); });
  k.at(f).box(0, -0.08, 0.05, 0.34, 0.34, 0.04, STEEL).box(0, -0.08, 0.1, 0.26, 0.26, 0.1, "#d08a1e");
  spot("cover", f, 0, -0.08, 0.36);
}
