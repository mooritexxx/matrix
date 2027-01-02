// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// Gas to the boiler, fire in it, and hot water from it to the baths.
import * as T from "three";
import { lit } from "./logic.js";
import { Kit, wall } from "./parts.js";
import { X, Y, Z } from "./map.js";
const GAS = "#c9a227", COPPER = "#b5683c", DARK = "#2b2e2d";
let clock = 0;
const at = {};
// A pipe through a list of corners, which may be inside walls.
export function run(k, points, thick, color, clip) {
  k.at(null);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], size = a.map((v, n) => Math.abs(v - b[n]) + thick), long = Math.max(...size), way = size.indexOf(long);
    k.box(...a.map((v, n) => (v + b[n]) / 2), ...size, color);
    for (let d = 1.5; d < long - 1; d += 3) { const p = a.map((v, n) => v + Math.sign(b[n] - v) * (n === way ? d : 0)); k.box(...p, ...[0, 1, 2].map((n) => (n === way ? 0.12 : thick + 0.06)), clip); }
  }
}
export function heating(add, k) {
  const high = Y(1) - 0.75, shaft = Z(6) - 2.78;
  // From the wheel, round the edge of the lift shaft, through the cellar, behind the tank and out over the boiler.
  run(k, [[X(0) - 2.8, Y(0) + 2.65, Z(6)], [X(0) - 2.8, high, Z(6)], [X(0) - 2.8, high, shaft], [X(3) - 2.7, high, shaft], [X(3) - 2.7, high, Z(8)], [X(8), high, Z(8)], [X(9) - 2.6, high, Z(8)], [X(9) - 2.6, high, Z(10) + 2.4], [X(9) - 2.6, Y(0) + 2.5, Z(10) + 2.4]], 0.13, GAS, "#8a6f1a");
  // Up through the gallery and the gantry to the taps.
  const px = X(9) - 0.9, back = Z(9) + 2.7, east = X(9) + 2.7, taps = -17.5;
  run(k, [[px, Y(0) + 3.8, Z(10) + 2.4], [px, Y(0) + 5.2, Z(10) + 2.4], [px, Y(0) + 5.2, back], [px, Y(3) - 0.6, back], [px, Y(3) - 0.6, Z(8)], [px, Y(3) + 0.3, Z(8)], [east, Y(3) + 0.3, Z(8)], [east, Y(3) + 0.3, taps], [east, Y(3) + 6, taps], [X(6) + 4.6, Y(3) + 6, taps]], 0.26, COPPER, "#7d4425");
  // The firebox.
  const f = wall(0, 9, 10, 2, 2.6, 1.3);
  k.at(f).box(0, 0, 0.4, 1.9, 2.6, 0.9, "#7c4a3c").box(0, 0.1, 0.85, 1.5, 1.3, 0.06, DARK).box(0, 0.1, 0.88, 1.3, 1.1, 0.04, "#0c0b0a");
  for (let i = 0; i < 5; i++) k.box(-0.52 + i * 0.26, 0.1, 1.02, 0.05, 1.1, 0.04, "#6c7370");
  k.box(0, 0.1, 1.02, 1.3, 0.05, 0.05, "#6c7370");
  const pilot = new Kit("Pilot");
  for (const x of [-0.39, -0.13, 0.13, 0.39]) pilot.box(x, 0.13, 0, 0.17, 0.26, 0.02, "#2f7fe0").box(x, 0.29, 0, 0.09, 0.1, 0.02, "#2f7fe0").box(x, 0.09, 0.015, 0.08, 0.16, 0.02, "#bfe2ff");
  const fire = new Kit("Fire");
  [0.45, 0.7, 0.95, 0.75, 0.5].forEach((h, i) => { const x = (i - 2) * 0.24; fire.box(x, h / 2, 0, 0.24, h, 0.02, "#e8641a").box(x, h * 0.32, 0.015, 0.16, h * 0.64, 0.02, "#ffb52e").box(x, h * 0.16, 0.03, 0.08, h * 0.32, 0.02, "#fff2a8"); });
  for (const [name, kit] of [["pilot", pilot], ["fire", fire]]) { const m = (at[name] = add(kit.mesh())); f.clone().multiply(new T.Matrix4().makeTranslation(0, -0.42, 0.93)).decompose(m.position, m.quaternion, new T.Vector3()); }
}
export function burn(dt, s) {
  clock += Math.min(dt, 0.2);
  const on = lit(s);
  at.pilot.visible = s.gas && !on;
  at.fire.visible = on;
  at.pilot.scale.y = 1 + Math.sin(clock * 9) * 0.12;
  // In jerks, like everything else here.
  const beat = Math.floor(clock * 8);
  at.fire.scale.set(beat % 2 ? 1 : -1, 0.86 + ((beat * 7) % 5) * 0.045, 1);
}
