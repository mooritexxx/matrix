// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// The six clues to generator 2: a button of its panel, drawn large, with its little square beside it and a number for when.
import { ORDER } from "./logic.js";
import * as T from "three";
import { run as cable } from "./heat.js";
import { grid } from "./jigsaw.js";
import { X, Y } from "./map.js";
import { Kit, wall } from "./parts.js";
import { WINDOW } from "./tee.js";
const DARK = "#2b2e2d", STEEL = "#6c7370", GRIP = "#d08a1e", BEIGE = "#b8b09c";
// Clockwise from the top. The squares are on the inside of the ring of buttons, so the bottom button's is above it.
export const square = (n) => (ORDER[n - 1] + 3) % 6;
export function circle(k, frame, n, size = 1) {
  const a = (square(n) * Math.PI) / 3;
  k.at(frame).box(0, 0, 0, 1.74 * size, 1.74 * size, 0.05, DARK).disc(0, 0, 0.5 * size, 0.03, STEEL, 0.03).disc(0, 0, 0.39 * size, 0.03, "#d8d4c4", 0.045);
  k.text(String(n), 0, 0, 0.078 * size, "#1f2423", 0.065).box(Math.sin(a) * 0.7 * size, Math.cos(a) * 0.7 * size, 0.035, 0.16 * size, 0.16 * size, 0.04, "#f0a020");
  return k;
}
export function circles({ add, k, spot, shift, hang, moving, state }) {
  // Something that goes straight up out of the way, on rails, and what lets it go.
  const slide = (name, frame, w, rise, open, speed, draw, out = 0.115) => { // out: how far from the wall
    k.at(frame); for (const e of [-1, 1]) k.box(e * (w / 2 + 0.06), rise / 2, out / 2 + 0.02, 0.1, w + rise, out + 0.05, STEEL);
    const kit = new Kit(name); draw(kit, w);
    const base = shift(frame, 0, 0, out), m = add(hang(kit.mesh(), base)), y0 = m.position.y; let v = null;
    moving.push((dt) => { const goal = open() ? rise : 0; v = v === null || dt > 100 ? goal : v + Math.sign(goal - v) * Math.min(Math.abs(goal - v), Math.min(dt, 0.2) * speed); m.position.y = y0 + v; });
  };
  const steel = (kit, w) => { kit.box(0, 0, 0, w, w, 0.04, "#59615e"); for (const y of [-0.3, 0.3]) kit.box(0, y * w, 0.02, w, 0.1, 0.02, "#d8d4c4"); };
  // Seven boards, two battens across the back of them, and nails.
  const wood = (kit, w) => {
    kit.box(0, 0, -0.005, w, w, 0.02, "#4a3018");
    for (let i = 0; i < 7; i++) kit.box((i - 3) * (w / 7), 0, 0.01, w / 7 - 0.025, w, 0.02, ["#9a6b3c", "#8c5f33", "#a27341", "#935f35", "#9d7040", "#865a30", "#976839"][i]);
    for (const y of [-0.27, 0.27]) { kit.box(0, y * w, 0.03, w, 0.2, 0.02, "#7b5129"); for (let i = 0; i < 7; i++) kit.box((i - 3) * (w / 7), y * w, 0.042, 0.035, 0.035, 0.01, "#2f2417"); }
  };
  // 1 is behind the panel, in the meter loft: see panel.js.
  circle(k, wall(1, 5, 5, 0, 0, 1.95), 2, 0.8); // in the tank, above the middle sluice, where its gate goes when it is open
  circle(k, wall(0, 10, 9, 0, 0, 1.9), 3); // in the boiler cupboard, on the same wall as the door
  // 4 is on the back of the shutter in the east cellar, seen only from beyond the north gate: see trap.js.
  // The cover in the east landing, worked by the circuit there: see circuit.js. Behind it is the breaker: see breaker.js.
  const plum = wall(1, 8, 5, 0, 3, 1.9);
  slide("Cover", plum, 1.9, 2.1, () => state().cover, 1.6, (kit, w) => {
    steel(kit, w);
    // On the back of it, a grid like those on the doors, but smaller: seen from the valves, through the small window, once it is up.
    kit.box(0, 0, -0.025, 1.3, 1.3, 0.01, "#7f8a86");
    grid(kit, new T.Matrix4().makeRotationY(Math.PI).scale(new T.Vector3(0.6, 0.6, 0.6)).setPosition(0, 0, -0.03), [[3, 3], [4, 1], [4, 2], [4, 3], [4, 4]], 3, [[4, 2], 4]); // a Y down the right, with a triangle
  }, 0.3);
  circle(k, wall(2, 3, 8, 3, 0, 2.5), 5, 1.3); // at the end of the gantry, seen through the window of the lift's landing
  // In the lift shaft at the third floor, behind a hatch that goes down to the second and back. Its button is in the lobby there.
  circle(k, wall(3, 2, 6, 2, 0, WINDOW.y), 6, 0.84);
  slide("Hatch", wall(2, 2, 6, 2, 0, WINDOW.y), 1.9, 6, () => !state().hatch, 2.4, wood);
  const by = wall(3, 3, 7, 3, 0, 1.5);
  k.at(by).box(0, 0, 0, 0.6, 0.6, 0.06, DARK).box(0, 0, 0.05, 0.36, 0.36, 0.06, STEEL).box(0, 0, 0.12, 0.26, 0.26, 0.12, GRIP);
  spot("hatch", by, 0, 0, 0.5);
  const x = X(3) - 2.8, y = Y(3) + 1.5;
  cable(k, [[x, y, 2.75], [x, y, -0.5]], 0.1, BEIGE, "#a39c86");
  k.at(null).box(x, y, -0.5, 0.14, 0.3, 0.3, "#4a504d");
}
