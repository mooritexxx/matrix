// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// Only in Matrix, where the works can be seen from outside, and are before anybody goes in: concrete over everything.
import * as T from "three";
import { CELL, openings, room, X, Y } from "./map.js";
const FACE = "#b9b2a6", LEDGE = "#c9c2b5", RIB = "#aaa397", DARK = "#8b8479", STAIN = "#a69f92", JOINT = "#958e82", LETTER = "#e6e0d2", ROOF = "#a8a195";
const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]], HALF = CELL / 2;
const W = 0.35; // how thick it is: in the still pictures that Matrix takes, whatever is much nearer than this to the wall behind shows through
// The room down the ladder is not built here.
const built = (l, c, r) => { const k = room(l, c, r); return k === "h" ? null : k; };
// The two sluices' tunnels (tank.js) run out of the building, each across the cell beside the tank, and are cast into a block that fills it:
// the cell, which end of it is the far one, and the sides and the top of the tunnel, with a little to spare.
const TUNNELS = [[0, 5, 8, 1, -10, -7.2, 1.95], [1, 5, 4, -1, -10.5, -7.5, 7.95]];
const SIGN = { text: "DISTRICT WATERWORKS", l: 2, r: 9, from: 3, to: 8 }; // along the south wall of the gantry room
export function outside(k, solid) {
  const open = new Map(openings.map(([l, c, r, side, kind]) => [[l, c, r, side].join(), kind]));
  let n = 0;
  for (let l = 0; l < 4; l++) for (let r = 0; r < 14; r++) for (let c = 0; c < 14; c++) {
    const key = built(l, c, r); if (!key) continue;
    const y = Y(l), above = built(l + 1, c, r), below = l > 0 && built(l - 1, c, r), pool = key === "Z", high = pool ? 2.6 : CELL;
    if (!above && !pool && !TUNNELS.some((t) => t[0] === l + 1 && t[1] === c && t[2] === r)) k.at(null).box(X(c), y + CELL + W / 2, X(r), CELL, W, CELL, ROOF);
    // Under whatever hangs in the air, a pier, as wide as it dares.
    if (l && !below) {
      if (!TUNNELS.some((t) => t[0] === l - 1 && t[1] === c && t[2] === r)) k.at(null).box(X(c), y - 0.43, X(r), CELL, 0.06, CELL, DARK);
      if (![...Array(l).keys()].some((d) => built(d, c, r) || TUNNELS.some((t) => t[0] === d && t[1] === c && t[2] === r))) solid.at(null).box(X(c), (y - 0.4) / 2, X(r), 1.5, y - 0.4, 1.5, FACE).box(X(c), y - 0.85, X(r), 3, 0.8, 3, RIB).box(X(c), 0.2, X(r), 2.1, 0.4, 2.1, DARK);
    }
    SIDES.forEach(([dc, dr], side) => {
      if (built(l, c + dc, r + dr)) return;
      const kind = open.get([l, c, r, side].join()); if (kind && kind !== "glass" && kind !== "wire") return; // where the tank lets its water out
      // Local x to the right, seen from outside, and z outwards from the face of the wall. No box is turned: they are shaded
      // by which of their own faces it is, and those that overlap at the corners would not match.
      const [ux, ur] = [[-1, 0], [0, -1], [1, 0], [0, 1]][side];
      const box = (x, h, z, w, t, d, color) => { k.box(X(c) + dc * (HALF + z) + ux * x, y + h, X(r) + dr * (HALF + z) + ur * x, ux ? w : d, t, ux ? d : w, color); return { box }; };
      k.at(null);
      // Round an outer corner each piece goes on as far as it stands out.
      const clear = (d, e) => !built(l + d, c + e * ux + dc, r + e * ur + dr), ends = [-1, 1].map((e) => !built(l, c + e * ux, r + e * ur) && clear(0, e)); // whether anything is in the way outside, on the floor above or below
      // Under a room that hangs over it, it stops below that room's floor.
      const top = clear(1, 0) ? high : 5.56;
      const along = (low, top, z, deep, color) => {
        const upto = (low, top, ends) => { const a = -HALF - (ends[0] ? z + deep : 0), b = HALF + (ends[1] ? z + deep : 0); box((a + b) / 2, (low + top) / 2, z + deep / 2, b - a, top - low, deep, color); };
        if (top <= 5.56 || (clear(1, -1) && clear(1, 1))) return upto(low, top, ends);
        if (low < 5.56) upto(low, 5.56, ends);
        upto(Math.max(low, 5.56), top, ends.map((e, i) => e && clear(1, i * 2 - 1)));
      };
      const foot = below || !l ? 0 : [-1, 0, 1].some((e) => !clear(-1, e)) ? -0.38 : -0.46, sign = l === SIGN.l && r === SIGN.r && side === 2, tower = "ijkmX".includes(key);
      if (kind === "glass") {
        // A deep hood round each window.
        for (const [a, b, low, up] of [[-3, -2.56, foot, top], [2.56, 3, foot, top], [-2.56, 2.56, foot, 0.84], [-2.56, 2.56, 4.96, top]]) { const p = a === -3 && ends[0] ? a - W : a, q = b === 3 && ends[1] ? b + W : b; box((p + q) / 2, (low + up) / 2, W / 2, q - p, up - low, W, FACE); }
        for (const e of [-1, 1]) box(e * 2.65, 2.9, 0.5, 0.3, 4.5, 1, RIB);
        box(0, 5.05, 0.6, 5.7, 0.3, 1.2, LEDGE).box(0, 0.75, 0.52, 5.7, 0.3, 1.04, LEDGE);
      } else {
        along(foot, top, 0, W, tower ? RIB : FACE);
        if (pool) { /* nothing on it */ }
        else if (tower) { box(0, top / 2, W, 0.7, top, 0.06, DARK); for (const e of [-1, 1]) box(e * 0.75, top / 2, W + 0.2, 0.5, top, 0.5, FACE); } // one long slit, all the way up
        else if (sign) { /* kept clear for the name */ }
        else if (l === 2) for (const x of [-2.25, -0.75, 0.75, 2.25]) box(x, top / 2, W + 0.2, 0.4, top, 0.5, RIB);
        else {
          for (const h of l ? [1.5, 3, 4.5] : [3, 4.5]) box(0, h, W, CELL, 0.07, 0.03, JOINT); // as the boards left it
          for (let i = 0; i < 2; i++) { const x = ((n * 7 + i * 11) % 10) * 0.5 - 2.3, h = 1 + ((n * 5 + i * 3) % 7) * 0.35; box(x, 5.5 - h / 2, W, 0.22, h, 0.04, STAIN); }
        }
      }
      n++;
      if (!l) along(0, 1.1, W, 0.3, DARK); else if (!tower) along(foot, 0.3, W, 0.3, LEDGE);
      if (pool) along(2.3, 3, 0, 0.65, LEDGE); else if (!above) along(5.4, clear(1, 0) ? 6.8 : 5.55, 0, 0.65, LEDGE);
    });
  }
  for (const [l, c, r, way, left, right, over] of TUNNELS) {
    const low = l ? Y(l) : 0, top = Y(l) + 5.6, far = X(r) + way * (HALF + 0.35), near = X(r) - way * HALF, end = X(r) + way * (HALF + 0.02);
    const block = (x0, x1, y0, y1, z0, z1) => k.box((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, x1 - x0, y1 - y0, Math.abs(z1 - z0), FACE);
    k.at(null); block(X(c) - HALF, left, low, top, near, far); block(right, X(c) + HALF, low, top, near, far); // The overflow's pipe comes down into the nearer end of the upper one.
    if (l) { block(left, right, over, 9.05, near, far); block(left, right, 9.05, top, -13.05, far); } else block(left, right, over, top, near, far);
    block(left, right, low, over, end, far);
  }
  // The name, as deep as it is thick, and short enough for the chimney not to hide the end of it in the view that Matrix opens with.
  { const a = X(SIGN.from) - HALF + 0.8, b = X(SIGN.to) + 0.3, px = (b - a) / (SIGN.text.length * 6 - 1);
    k.at(new T.Matrix4().makeScale(1, 1, 30).setPosition((a + b) / 2, Y(SIGN.l) + 2.95, X(SIGN.r) + HALF + W)).text(SIGN.text, 0, 0, px, LETTER, 0.01); }
  k.at(null);
  // The boiler's chimney, up through nothing in particular, and the head of the lift.
  { const x = X(9), z = X(10), low = Y(1), top = 41;
    solid.at(null).box(x, low + 1, z, 4.6, 2, 4.6, DARK); k.box(x, (low + top) / 2, z, 3, top - low, 3, FACE);
    for (const e of [-1, 1]) for (const d of [-1, 1]) k.box(x + e * 1.35, (low + top) / 2 - 1, z + d * 1.35, 0.9, top - low - 2, 0.9, RIB);
    for (const h of [18, 26, 34]) k.box(x, h, z, 4, 0.6, 4, LEDGE);
    k.box(x, top, z, 4.2, 1.6, 4.2, DARK).box(x, top + 0.9, z, 2, 0.3, 2, "#1f2221"); }
  { const x = X(2), z = X(6), y = Y(4); k.box(x, y + 1.6, z, 7.4, 2.6, 7.4, FACE).box(x, y + 3.2, z, 8.4, 0.7, 8.4, LEDGE); for (const e of [-2, 0, 2]) k.box(x + e, y + 1.6, z, 0.5, 1.4, 7.6, DARK).box(x, y + 1.6, z + e, 7.6, 1.4, 0.5, DARK); }
}
