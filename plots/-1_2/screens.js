// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// The lock on the door at the west end of the gallery: five screens, each with a button above for its symbol and one below for its colour.
import { run as cable } from "./heat.js";
import { STORE } from "./logic.js";
import { X, Y } from "./map.js";
import { Kit, ink, piece, wall } from "./parts.js";
const DARK = "#1f2423", STEEL = "#6c7370", GLASS = "#0e1312", GRIP = "#d08a1e", BEIGE = "#b8b09c", CLIP = "#a39c86";
// In the order in which the buttons go through them. The first symbol is nothing at all.
export const SIGNS = [
  null,
  ["...###...", ".#######.", ".##...##.", "##.....##", "##.....##", "##.....##", ".##...##.", ".#######.", "...###..."], // hollow circle
  ["...###...", "...###...", "...###...", "...###...", "...###...", "...###...", "#########", "#########", "#########"], // upside-down T
  ["...###...", "...###...", "...###...", "#########", "#########", "#########", "...###...", "...###...", "...###..."], // plus
  ["#########", "#########", ".#######.", ".#######.", "..#####..", "..#####..", "...###...", "...###...", "....#...."], // triangle, pointing down
  ["##.....##", "###...###", ".###.###.", "..#####..", "...###...", "..#####..", ".###.###.", "###...###", "##.....##"], // cross
];
export const TINTS = ["#f4f3ec", "#d8301f", "#f4d63a", "#2f6fe0", "#c79af0"]; // white, red, yellow, blue, purple
const APART = 0.5, HIGH = 1.7, FROM = 4.2, BUTTON = 1.9; // the last two: how far to the right of the door
const WIDE = 5 * APART + 0.14;
export function screens({ add, k, spot, shift, hang, moving, state }) {
  const f = wall(1, 5, 9, 3, FROM, HIGH), by = wall(1, 5, 9, 3, BUTTON, HIGH);
  k.at(f).box(0, 0, 0, WIDE, 3 * APART + 0.14, 0.05, DARK);
  STORE.forEach((_, n) => {
    const x = (n - 2) * APART;
    k.at(f).box(x, 0, 0.04, 0.34, 0.34, 0.06, STEEL).box(x, 0, 0.05, 0.28, 0.28, 0.06, GLASS);
    for (const e of [1, -1]) k.box(x, e * APART, 0.04, 0.34, 0.34, 0.06, STEEL);
    k.box(x, APART, 0.09, 0.24, 0.24, 0.1, GRIP);
    spot("sign" + n, f, x, APART, 0.24); spot("tint" + n, f, x, -APART, 0.24);
    // The button for the colour is always that colour, so that it can be told even when the screen is blank.
    const cap = add(hang(piece("Tint " + n, 0.24, 0.24, 0.1, TINTS[0]), shift(f, x, -APART, 0.09)));
    const signs = SIGNS.map((rows, i) => rows && add(hang(new Kit(`Sign ${n} ${i}`).art(rows, 0, 0, 0.025, "#ffffff", 0).mesh(), shift(f, x, 0, 0.08))));
    moving.push(() => { const s = state(), color = ink(TINTS[s.tints[n]]); cap.material.color.setRGB(...color); signs.forEach((m, i) => { if (m) { m.visible = s.signs[n] === i; m.material.color.setRGB(...color); } }); });
  });
  const x = X(5) - 2.8, y = Y(1) + HIGH, z = X(9);
  cable(k, [[x, y, z - FROM + WIDE / 2 + 0.03], [x, y, z - BUTTON - 0.35]], 0.1, BEIGE, CLIP);
  k.at(by).box(0, 0, 0, 0.6, 0.6, 0.06, DARK).box(0, 0, 0.05, 0.36, 0.36, 0.06, STEEL).box(0, 0, 0.12, 0.26, 0.26, 0.12, GRIP);
  spot("store", by, 0, 0, 0.5);
}
