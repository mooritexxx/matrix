// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// Only in Matrix, which has no ladder down from the room behind the five screens: there, a ceremony for the part of the works that is not built yet.
import * as T from "three";
import { run as cable } from "./heat.js";
import { X, Y } from "./map.js";
import { hang, Kit, piece, wall } from "./parts.js";
const DARK = "#2b2e2d", STEEL = "#6c7370", GRIP = "#d08a1e", BEIGE = "#b8b09c", RED = ["#8a2433", "#701b29"], BRASS = "#c2a14e", CARVED = "#2a2210", CHAIR = "#7f8a86", CARD = "#f2efe2";
const WIDE = 2.6, TALL = 4.5, RAIL = 4.65, BUNCHED = 0.13, TIME = 4; // of each curtain: its width, its height, where it hangs, how much of the width is left when it is open, and the seconds it takes
const WORDS = [["CONGRATULATIONS", 0.045, 1.2], ["YOU HAVE OPENED A ROOM", 0.027, 0.6], ["THAT IS NOT FINISHED.", 0.027, 0.3], ["THIS IS A DEMONSTRATION.", 0.027, -0.15], ["THE FULL WORKS ARE", 0.027, -0.45], ["STILL BEING BUILT.", 0.027, -0.75], ["THE BATHS ARE UPSTAIRS.", 0.027, -1.2]];
const at = { curtains: [] };
let open = false, v = 0;
export function unveiling(add, solid, k, spot) {
  at.curtains = []; open = false; v = 0;
  const f = wall(1, 3, 9, 3);
  f.setPosition(X(3) - 2.84, Y(1), X(9));
  k.at(f).box(0, 2.6, 0, 4.5, 3.2, 0.06, CARVED).box(0, 2.6, 0.03, 4.34, 3.04, 0.06, BRASS);
  for (const [text, size, y] of WORDS) k.text(text, 0, 2.6 + y, size, CARVED, 0.065);
  k.box(0, RAIL, 0.4, 2 * WIDE + 0.3, 0.14, 0.14, STEEL); for (const e of [-1, 0, 1]) k.box(e * (WIDE + 0.05), RAIL, 0.2, 0.12, 0.12, 0.4, STEEL);
  for (const e of [-1, 1]) {
    const q = new Kit("Curtain " + e), n = 9; for (let i = 0; i < n; i++) q.box(-e * ((i + 0.5) * WIDE) / n, -TALL / 2, i % 2 ? -0.04 : 0.04, WIDE / n, TALL, 0.1, RED[i % 2]);
    at.curtains.push(add(hang(q.mesh(), f.clone().multiply(new T.Matrix4().makeTranslation(e * WIDE, RAIL - 0.07, 0.4)))));
  }
  // The button is round the corner from them, on the side wall, with a cable up to the rail.
  const by = wall(1, 3, 9, 2, 1.55, 1.5), z = X(9) + 2.8, x = X(3) - 1.55;
  cable(k, [[x, Y(1) + 1.86, z], [x, Y(1) + RAIL, z], [X(3) - 2.44, Y(1) + RAIL, z]], 0.1, BEIGE, "#a39c86");
  k.at(by).box(0, 0, 0, 0.66, 0.66, 0.08, DARK).box(0, 0, 0.05, 0.46, 0.46, 0.06, STEEL);
  at.button = add(hang(piece("Curtain button", 0.28, 0.28, 0.12, GRIP), by.clone().multiply(new T.Matrix4().makeTranslation(0, 0, 0.12)))); at.out = at.button.position.clone(); at.inward = new T.Vector3(0, 0, -0.08).applyQuaternion(at.button.quaternion);
  spot("unveil", by, 0, 0, 0.4);
  // Chairs, in three rows, with a way up the middle. All taken, in front.
  [-0.3, 1.1, 2.5].forEach((d, row) => [-1.75, -1.02, 1.02, 1.75].forEach((side) => {
    const c = new T.Matrix4().makeRotationY(Math.PI / 2).setPosition(X(3) + d, Y(1), X(9) + side);
    solid.at(c).box(0, 0.45, 0, 0.54, 0.07, 0.5, CHAIR).box(0, 0.84, 0.23, 0.54, 0.42, 0.07, CHAIR);
    for (const e of [-1, 1]) solid.box(e * 0.22, 0.21, -0.2, 0.07, 0.42, 0.07, DARK).box(e * 0.22, 0.32, 0.23, 0.07, 0.64, 0.07, DARK);
    if (!row) for (const way of [0, Math.PI]) k.at(c.clone().multiply(new T.Matrix4().makeRotationY(way).setPosition(0, 0.88, way ? 0.185 : 0.275))).box(0, 0, 0, 0.48, 0.16, 0.02, CARD).text("RESERVED", 0, 0, 0.009, CARVED, 0.012);
  }));
  solid.at(null); k.at(null);
}
export const draw = () => (open = true);
export const shut = () => { open = false; v = 0; };
// True once, as they finish opening.
export function part(dt) {
  if (!at.curtains.length) return false;
  const was = v; if (open) v = Math.min(1, v + dt / TIME);
  for (const c of at.curtains) c.scale.x = 1 - (1 - BUNCHED) * v * v * (3 - 2 * v);
  at.button.position.copy(at.out); if (open && v < 1) at.button.position.add(at.inward);
  return was < 1 && v === 1;
}
