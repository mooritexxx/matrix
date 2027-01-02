// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// The switchboard: a changeover for the lift or the drum, a throw-switch each for the pump and the baths, and the cables
// that leave for what they work.
import * as T from "three";
import { SUPPLIES } from "./generator.js";
import { run as cable } from "./heat.js";
import { LOADS } from "./logic.js";
import { X, Y, Z } from "./map.js";
import { wall } from "./parts.js";
const COPPER = "#b5794a", BLADE = "#d8d4c4", GRIP = "#d08a1e", PALE = "#efece0", BEIGE = "#b8b09c", CLIP = "#a39c86", BASE = "#4a504d";
const PIVOT = -0.42, HINGE = -0.12, THROW = 0.9; // heights on the board, and how far over the changeover goes
export function switchboard({ k, lamp, part, shift, spot, turning, state }) {
  const f = wall(1, 13, 6, 1, 0, 1.6), across = (i) => (i - 1.5) * 1.05, x0 = SUPPLIES[0][0];
  k.at(f).box(0, 0, -0.02, 4.6, 2.2, 0.06, "#1f2423");
  LOADS.forEach((name, i) => {
    const x = across(i);
    k.text(name.toUpperCase(), x, 0.8, 0.03, PALE);
    lamp("load" + i, f, x, 0.5, () => state().on[i]);
  });
  // The changeover: its supply comes up the stem, and leaves by whichever arm the blade is lying on. Upright is off, which it only is until it is first thrown.
  k.box(x0, (PIVOT - 0.8) / 2, 0.02, 0.07, PIVOT + 0.8, 0.03, COPPER).box(x0, PIVOT, 0.05, 0.24, 0.24, 0.08, BASE);
  for (const e of [-1, 1]) {
    const x = x0 + e * Math.sin(THROW) * 0.52, y = PIVOT + Math.cos(THROW) * 0.52, end = x0 + e * 0.525;
    k.box(x, y, 0.05, 0.2, 0.2, 0.08, COPPER, -e * THROW).box(end, (y + 0.36) / 2, 0.02, 0.07, 0.36 - y, 0.03, COPPER).box((x + end) / 2, y, 0.02, Math.abs(end - x) + 0.07, 0.07, 0.03, COPPER);
    spot(e < 0 ? "load0" : "load1", f, x0 + e * 0.46, -0.05, 0.5);
  }
  turning(part("Changeover", shift(f, x0, PIVOT, 0.12), (q) => q.box(0, 0.28, 0, 0.09, 0.6, 0.06, BLADE).box(0, 0, 0.02, 0.13, 0.13, 0.1, BLADE).box(0, 0.62, 0.02, 0.17, 0.24, 0.15, GRIP)), () => (state().on[0] ? THROW : state().on[1] ? -THROW : 0), 7);
  // The throw-switches: up is off, and down closes the gap to the supply below.
  for (const i of [2, 3]) {
    const x = across(i);
    k.box(x, -0.7, 0.02, 0.07, 0.2, 0.03, COPPER).box(x, HINGE - 0.46, 0.05, 0.3, 0.14, 0.08, COPPER).box(x, HINGE, 0.05, 0.36, 0.14, 0.08, BASE).box(x, (HINGE + 0.36) / 2, 0.02, 0.07, 0.36 - HINGE, 0.03, COPPER);
    turning(part("Throw-switch " + i, shift(f, x, HINGE, 0.12), (q) => q.box(-0.1, 0.22, 0, 0.06, 0.48, 0.05, BLADE).box(0.1, 0.22, 0, 0.06, 0.48, 0.05, BLADE).box(0, 0.48, 0, 0.34, 0.09, 0.09, GRIP)), () => (state().on[i] ? Math.PI : 0.45), 9, new T.Vector3(1, 0, 0));
    spot("load" + i, f, x, -0.12, 0.66); // the handle too, up or down
  }
  // Out of the top, and off through the works. Each goes the way its machine is.
  const y = Y(1), top = y + 2.62, roof = y + 5.45, east = 41.76, west = 24.24, z = (i) => X(6) + across(i), lay = (...points) => cable(k, points, 0.1, BEIGE, CLIP);
  const gland = (x, h, d, w, t, l) => k.at(null).box(x, h, d, w, t, l, BASE);
  // The lift's stays on this floor: over the drum, round the landing, along the gallery, and in above the lift's door.
  const door = X(3) - 2.76, inside = X(3) + 0.5, // clear of the pipes to the gauge
     bend = X(9) + 2.7, front = Z(8) - 2.76, back = Z(7) + 2.76;
  lay([east, top, z(0)], [east, roof, z(0)], [bend, roof, z(0)], [bend, roof, front], [inside, roof, front], [inside, roof, Z(6)], [door, roof, Z(6)], [door, y + 3.5, Z(6)]);
  for (const x of [west, X(10) + 2.76, X(10) - 2.76, bend]) gland(x, roof, z(0), 0.14, 0.3, 0.3);
  for (const [x, h] of [[bend, back], [bend, front], [inside, front], [inside, back]]) gland(x, roof, h, 0.3, 0.3, 0.14);
  gland(door, y + 3.5, Z(6), 0.24, 0.3, 0.6);
  lay([east, top, z(1)], [east, roof, z(1)], [west, roof, z(1)], [west, y + 4.75, z(1)]); gland(west, y + 4.78, z(1), 0.2, 0.2, 0.34); // to the drum, over its doorway
  // The pump's goes down through the floor, across the cellar's ceiling and into the pump room, to the top of its motor.
  const under = Y(0) + 5.45, side = Z(5) - 2.76, over = Z(4) + 2.76, turn = X(9), motor = [X(5) - 1, -20];
  lay([east, top, z(2)], [east, roof, z(2)], [west + 1, roof, z(2)], [west + 1, roof, 1.6], [west, roof, 1.6], [west, y, 1.6]); gland(west, y + 0.08, 1.6, 0.3, 0.14, 0.3);
  lay([west, Y(0) + 5.6, 1.6], [west, under, 1.6], [west, under, side], [turn, under, side], [turn, under, motor[1]], [motor[0], under, motor[1]], [motor[0], Y(0) + 2.3, motor[1]]);
  gland(west, Y(0) + 5.54, 1.6, 0.3, 0.12, 0.3); gland(turn, under, side, 0.3, 0.3, 0.14); gland(turn, under, over, 0.3, 0.3, 0.14); gland(motor[0], Y(0) + 2.3, motor[1], 0.5, 0.24, 0.5);
  lay([east, top, z(3)], [east, y + 5.6, z(3)]); gland(east, y + 5.5, z(3), 0.3, 0.14, 0.3); // up to the baths
  k.at(null);
}
