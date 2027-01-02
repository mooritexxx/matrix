// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// The building: everything that never moves.
import * as T from "three";
import { CELL, divided, HATCH, openings, OVERFLOW, PEEP, places, plateAt, room, stairs, WIRE, X, Y } from "./map.js";
import { glass, Kit, wall } from "./parts.js";
import { DRAINS } from "./logic.js";
// Wall, painted band, floor.
const paints = {
  H: ["#c9c3b0", "#7a4b3a", "#8d8a80"], A: ["#b9b9b0", "#444444", "#77776f"], G: ["#cfcab8", "#4f7a68", "#96938a"], T: ["#9fb0b0", "#7d9494", "#6d8080"],
  L: ["#cfcab8", "#b98a2e", "#96938a"], e: ["#cfcab8", "#8a5a7a", "#96938a"], S: ["#c4c8c4", "#39536e", "#7f8484"], V: ["#c9c3b0", "#a0522d", "#8d8a80"],
  D: ["#8f9490", "#5d625e", "#6b6f6b"], Q: ["#8f9490", "#5d625e", "#6b6f6b"], X: ["#7c7c78", "#5a5a56", "#55554f"], j: ["#a9a69a", "#77736a", "#87847a"],
  U: ["#a9ada6", "#4a6a8a", "#6f736d"], W: ["#aaa698", "#6b5b3a", "#6f6c62"], P: ["#8d8a7e", "#5c594e", "#5c594e"], E: ["#a9ada6", "#6a7f3f", "#6f736d"], B: ["#a8938a", "#6e3b2e", "#5e5650"],
  Y: ["#d6d2c4", "#b98a2e", "#a5a196"], F: ["#d3d8d6", "#3f8a8a", "#9aa19f"], b: ["#d6d2c4", "#8a5a7a", "#a5a196"], O: ["#d9cfae", "#6e5a3c", "#7d6a50"], N: ["#d6d2c4", "#4f7a68", "#a5a196"], M: ["#cdd0c4", "#a0522d", "#9a9d92"],
  R: ["#d6d2c4", "#b98a2e", "#a5a196"],
  Z: ["#e4e6e2", "#3f7fa8", "#c4d0d2"],
};
paints.g = paints.G; paints.K = paints.V; paints.J = paints.u = paints.U;
paints.h = ["#aaa698", "#5d5f6e", "#6f6c62"];
paints.i = paints.k = paints.m = paints.j;
const DOOR = 2.4, TALL = 3.1;
const SIDES = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const spec = new Map();
for (const [l, c, r, side, kind, name, offset = 0] of openings) {
  const [dc, dr] = SIDES[side], along = side % 2 ? "z" : "x", id = [l, 2 * c + dc, 2 * r + dr].join();
  spec.set(id, { kind, name, offset, along, l, x: X(c) + dc * CELL / 2, z: X(r) + dr * CELL / 2 });
}
export const doors = [...spec.values()].filter((o) => o.kind === "door");
export const width = (o) => (o.offset ? 1.8 : DOOR);
export function site(alone) {
  const solid = new Kit("Works", "solid"), extra = new Kit("Fittings"), panes = [];
  // Whatever the overflow and the ladder go through is cut into the pieces round them.
  const cuts = alone ? [OVERFLOW, HATCH] : [OVERFLOW];
  const cut = (low, high, color, n) => {
    if (n === cuts.length) return solid.box(...low.map((v, i) => (v + high[i]) / 2), ...low.map((v, i) => high[i] - v), color);
    const [from, to] = cuts[n];
    if (low.some((v, i) => v >= to[i] - 1e-6) || high.some((v, i) => v <= from[i] + 1e-6)) return cut(low, high, color, n + 1);
    low = [...low]; high = [...high];
    for (let i = 0; i < 3; i++) {
      if (low[i] < from[i]) { const b = [...high]; b[i] = from[i]; cut(low, b, color, n + 1); low[i] = from[i]; }
      if (high[i] > to[i]) { const a = [...low]; a[i] = to[i]; cut(a, high, color, n + 1); high[i] = to[i]; }
    }
  };
  const put = (x, y, z, w, h, d, color) => cut([x - w / 2, y - h / 2, z - d / 2], [x + w / 2, y + h / 2, z + d / 2], color, 0);
  for (let l = 0; l < 4; l++) for (let r = 0; r < 14; r++) for (let c = 0; c < 14; c++) {
    const k = room(l, c, r);
    if (!k || (k === "h" && !alone)) continue;
    const [face, band, floor] = paints[k], x = X(c), z = X(r), y = Y(l), above = room(l + 1, c, r), below = room(l - 1, c, r), high = l === 3 && k === "Z" ? 2.6 : above === k ? CELL : CELL - 0.03; // just under the floor above, or the two would flicker
    if (k === "T") { if (l === 0) put(x, 0.05, z, CELL, 0.1, CELL, floor); }
    else if (l === 0) put(x, y / 2, z, CELL, y, CELL, floor);
    else if (below !== k) put(x, y - 0.2, z, CELL, 0.4, CELL, floor);
    // One ceiling is thin, as the middle sluice's tunnel runs over it.
    if (!l && c === 5 && r === 4) put(x, y + CELL - 0.385, z, CELL, 0.03, CELL, face);
    else if (!above && k !== "Z") put(x, y + CELL - 0.2, z, CELL, 0.4, CELL, face);
    // Each room has its own half of every wall.
    SIDES.forEach(([dc, dr], side) => {
      if (room(l, c + dc, r + dr) === k && !divided(l, c, r, dc, dr)) return;
      const top3 = k === "Z" && room(l, c + dc, r + dr) === "R" ? CELL : high; // the lobby stands above the open baths
      const found = spec.get([l, 2 * c + dc, 2 * r + dr].join()), o = found?.kind === "wire" && !alone ? undefined : found, ex = x + dc * (CELL / 2 - 0.075), ez = z + dr * (CELL / 2 - 0.075);
      // A piece of wall from a to b along it, and from low to high.
      const slab = (a, b, low, top, color = face) => {
        if (b - a < 0.01 || top - low < 0.01) return;
        const m = (a + b) / 2;
        dr ? put(ex + m, y + (low + top) / 2, ez, b - a, top - low, 0.15, color) : put(ex, y + (low + top) / 2, ez + m, 0.15, top - low, b - a, color);
      };
      const run = (a, b, low, top) => { const cut = Math.min(top, Math.max(low, 1.1)); slab(a, b, low, cut, band); slab(a, b, cut, top); };
      const foot = l === 0 && k === "T" ? -0.5 : 0;
      if (!o) return run(-3, 3, foot, top3);
      const half = o.kind === "outlet" || o.kind === "notch" ? (l || o.kind === "notch" ? 1.25 : 1.15) : o.kind === "glass" ? (o.name === "tank" ? 2.2 : 2.5) : o.kind === "square" ? 0.75 : o.kind === "wire" ? WIRE.size / 2 : o.kind === "peep" ? PEEP.wide / 2 : o.kind === "arch" ? 1.25 : width(o) / 2, low = o.kind === "notch" ? 5.62 : o.kind === "outlet" ? -0.4 : o.kind === "glass" ? 0.9 : o.kind === "square" ? 3.25 : o.kind === "wire" ? WIRE.y - Y(0) - WIRE.size / 2 : o.kind === "peep" ? PEEP.y - PEEP.high / 2 : foot, top = o.kind === "notch" ? CELL : o.kind === "outlet" ? 1.2 : o.kind === "glass" ? 4.9 : o.kind === "square" ? 4.75 : o.kind === "wire" ? WIRE.y - Y(0) + WIRE.size / 2 : o.kind === "peep" ? PEEP.y + PEEP.high / 2 : o.kind === "arch" ? 4.7 : TALL;
      const a = Math.max(-3, o.offset - half), b = Math.min(3, o.offset + half);
      run(-3, a, foot, top3); run(b, 3, foot, top3); run(a, b, foot, low); run(a, b, Math.min(top, top3), top3);
      if (o.kind === "glass" && !panes.some((p) => p[0] === o.x + (dr ? o.offset : 0) && p[2] === o.z + (dr ? 0 : o.offset) && Math.abs(p[1] - y - 2.9) < 0.1)) panes.push([o.x + (dr ? o.offset : 0), y + 2.9, o.z + (dr ? 0 : o.offset), dr ? 2 * half : 0.06, 4, dr ? 0.06 : 2 * half]);
    });
  }
  // Stairs: two metres of landing, eight of steps, two of landing.
  for (const [l, c, r, way] of stairs) {
    const x0 = X(c) - way * 1, z = X(r), y = Y(l);
    for (let i = 0; i < 12; i++) put(x0 + way * (i + 0.5) * (8 / 12), y + (i + 1) / 4, z, 8 / 12, (i + 1) / 2, 5.7, i % 2 ? "#8b877c" : "#9b978b");
    put(x0 + way * 9, y + 3, z, 2, 6, 5.7, "#96938a");
  }
  // The corner that the corridor in the east cellar goes round, which would have a notch in it where the two walls meet.
  { const [face, band] = paints.E, x = X(12) - 2.925, z = X(6) + 2.925; put(x, Y(0) + 0.55, z, 0.15, 1.1, 0.15, band); put(x, Y(0) + (1.1 + CELL - 0.03) / 2, z, 0.15, CELL - 1.13, 0.15, face); }
  // The axle of the two drums.
  put(X(10), Y(0) + 3, X(6), 0.5, 6, 0.5, "#4a4f4c");
  // Depth staff, on the north side of the tank.
  const staff = wall(0, 7, 5, 0, 0.9, 0, 0.17);
  extra.at(staff).box(0, 6.6, 0, 2.1, 13.2, 0.03, "#f2efe2");
  for (let n = 0; n < 10; n++) { extra.box(-0.75, 0.62 + n * 1.2 - 0.45, 0.03, 0.55, 0.07, 0.03, "#222222"); extra.numeral(n, 0.35, 0.62 + n * 1.2, 0.72, "#222222", 0.03); }
  for (let n = 0; n < 50; n++) if (n % 5) extra.box(-0.88, 0.17 + n * 0.24, 0.03, 0.28, 0.04, 0.03, "#222222");
  // Drains.
  extra.at(null);
  places.forEach(([c, r], i) => { if (DRAINS & (1 << i)) grate(extra, X(c) + 1.6, Y(1) + 0.02, X(r) + 1.6); });
  for (let n = 0; n < 45; n++) { const [x, z] = plateAt(n); grate(extra, x, Y(3) + 0.03, z, 0.13, false); }
  panes.push([X(8) + 3, Y(1) + 4, X(5) - 3, 1.5, 1.5, 0.06]);
  return { solid, extra, panes: glass(panes) };
}
export const GRATE = ["#######", "#..#..#", "#..#..#", "#######", "#..#..#", "#..#..#", "#######"];
function grate(kit, x, y, z, unit = 0.16, back = true) {
  kit.at(new T.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x, y, z));
  if (back) kit.box(0, 0, 0, 1.2, 1.2, 0.03, "#1c1f1e");
  kit.art(GRATE, 0, 0, unit, "#6f7774", 0.02);
  kit.at(null);
}
