// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// Generator 2's panel. It hangs back to front in the meter loft until a button lets it down through the floor, into its
// frame in the switch room. Nobody can see both rooms, so it is really two: the back, which goes into the slot, and the front.
import * as T from "three";
import { BOLT } from "./generator.js";
import { circle } from "./circles.js";
import { X, Y } from "./map.js";
import { Kit, piece, wall } from "./parts.js";
const DARK = "#2b2e2d", STEEL = "#6c7370", PALE = "#efece0", COPPER = "#b5794a", GRIP = "#d08a1e";
const W = 2.3, H = 2, HANG = 1.9; // its size, and the height of its middle upstairs
export const RING = [0, 1, 2, 3, 4, 5].map((i) => [Math.sin((i * Math.PI) / 3) * 0.52, Math.cos((i * Math.PI) / 3) * 0.52 - 0.2]);
const at = { dips: [0, 0, 0, 0, 0, 0], seen: "", wrong: 0 };
let gone = null; // how far down it has gone, in metres
export function panel({ add, k, lamp, spot, shift, hang, moving, ink, state }) {
  const up = wall(2, 12, 4, 2, 0, 0), down = wall(1, 12, 5, 0, 0, 0), far = HANG + H / 2;
  // Upstairs: rails into a slot in the floor, the wall behind, and the button.
  circle(k, shift(up, 0, HANG, 0), 1);
  k.at(up);
  for (const e of [-1, 1]) k.box(e * (W / 2 + 0.06), far / 2 + 0.05, 0.08, 0.12, far + 0.1, 0.24, STEEL);
  k.box(0, far + 0.14, 0.08, W + 0.24, 0.12, 0.24, STEEL).box(0, 0.02, 0.1, W + 0.24, 0.05, 0.3, "#0f1312");
  k.box(1.95, 1.45, 0, 0.6, 0.8, 0.06, DARK).box(1.95, 1.3, 0.05, 0.36, 0.36, 0.06, STEEL).art(["..#..", "..#..", "#.#.#", ".###.", "..#.."], 1.95, 1.68, 0.045, PALE, 0.04);
  at.button = add(hang(piece("Panel button", 0.26, 0.26, 0.12, GRIP), shift(up, 1.95, 1.3, 0.12)));
  spot("lower", up, 1.95, 1.4, 0.5);
  // The back has nothing on it that would show it being shortened as it goes into the floor.
  const back = new Kit("Panel back");
  back.box(0, 0, 0, W, 1, 0.08, "#59615e"); for (const x of [-0.7, 0, 0.7]) back.box(x, 0, 0.05, 0.12, 1, 0.05, "#4a514e");
  at.back = add(hang(back.mesh(), shift(up, 0, HANG, 0.12)));
  // Downstairs: rails out of the ceiling, an empty frame, and the end of the generator's cable.
  const low = 1.6, foot = low - H / 2;
  k.at(down); for (const e of [-1, 1]) k.box(e * (W / 2 + 0.06), (foot + 5.95) / 2, 0.06, 0.12, 5.95 - foot, 0.2, STEEL);
  k.box(0, foot - 0.06, 0.06, W + 0.24, 0.12, 0.24, STEEL).box(0, 5.93, 0.06, W, 0.06, 0.2, "#0f1312");
  for (const x of [-0.2, 0, 0.2]) k.box(x, foot + 0.05, 0.04, 0.08, 0.12, 0.05, COPPER);
  const f = shift(down, 0, low, 0), front = new Kit("Panel front");
  front.box(0, 0, 0.03, W, H, 0.08, DARK).text("GENERATOR 2", -0.15, 0.78, 0.024, PALE, 0.08).art(BOLT, 0.95, 0.78, 0.04, "#f0c419", 0.08);
  for (const [x, y] of RING) front.disc(x, y, 0.23, 0.03, STEEL, 0.08);
  at.front = [add(hang(front.mesh(), f))];
  at.keys = RING.map(([x, y], i) => { const b = new Kit("Ring " + i).disc(0, 0, 0.18, 0.1, "#ffffff"), m = add(hang(b.mesh(), shift(f, x, y, 0.14))); at.front.push(m); spot("ring" + i, f, x, y, 0.27); return { m, home: m.position.clone(), out: new T.Vector3(0, 0, 1).transformDirection(f) }; });
  // On the inner side of each button, whether it has been pressed. All six go red for a moment after a wrong order.
  RING.forEach((_, i) => { const a = (i * Math.PI) / 3, m = add(hang(piece("Pip " + i, 0.07, 0.07, 0.04, DARK), shift(f, Math.sin(a) * 0.2, Math.cos(a) * 0.2 - 0.2, 0.09))); at.front.push(m); moving.push(() => m.material.color.setRGB(...ink(at.wrong > 0 ? "#e02a1c" : state().gen2 || state().entry.includes(i) ? "#f0a020" : "#4a504d"))); });
  at.front.push(lamp("pad 2", shift(f, 0, 0, 0.04), 0, -0.2, () => state().gen2));
  moving.push((dt) => {
    const s = state(), goal = s.lowered ? far : 0;
    gone = gone === null || dt > 100 ? goal : goal > gone ? Math.min(goal, gone + Math.min(dt, 0.2) * 1.2) : goal;
    // Down to the floor, and then into it.
    const top = far - gone, bottom = Math.max(0, HANG - H / 2 - gone), tall = Math.max(0.001, top - bottom);
    at.back.visible = top > 0.01; at.back.scale.y = tall; at.back.position.y = Y(2) + bottom + tall / 2;
    for (const m of at.front) m.visible = fitted();
    at.button.scale.z = s.lowered ? 0.04 : 0.12;
    at.wrong = Math.max(0, at.wrong - dt);
    if (at.seen.length === 5 && !s.entry && !s.gen2) at.wrong = 0.5;
    if (s.entry !== at.seen) { if (s.entry.length > at.seen.length) at.dips[s.entry.at(-1)] = 1; at.seen = s.entry; }
    at.keys.forEach(({ m, home, out }, i) => { at.dips[i] = Math.max(0, at.dips[i] - dt * 4); m.position.copy(home).addScaledVector(out, -0.07 * at.dips[i]); m.material.color.setRGB(...ink(at.dips[i] ? "#f0a020" : "#d8d4c4")); });
  });
}
export const fitted = () => gone !== null && gone >= HANG + H / 2 - 0.001;
