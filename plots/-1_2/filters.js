// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// Four settling tanks, a plan of them for the underside of the lift, and the pipe to the baths above.
import * as T from "three";
import { ARMS } from "./logic.js";
import { ink, Kit, piece, wall } from "./parts.js";
import { run as pipe } from "./heat.js";
import { TANKS, Y } from "./map.js";
const R = 3, FOOT = Y(2), DARK = "#2b2e2d", STEEL = "#6c7370", PALE = "#efece0", CONCRETE = "#a9a697", GREY = "#7f8f8c";
const BROWN = ink("#7a6236"), CLEAR = ink("#5fa9c4"), EIGHTH = Math.PI / 4;
const at = { water: [], arms: [] };
let sweep = 0, clean = 0;
// Eighths of a turn, clockwise from north.
const way = (n) => [Math.sin(n * EIGHTH), -Math.cos(n * EIGHTH)];
export function filters(add, k, spot) {
  const solid = new Kit("Settling tanks", "solid");
  TANKS.forEach(([x, z], t) => {
    // The bottom is raised, so that anybody who gets in can step up and out.
    for (const [w, d] of [[4, 4], [5.5, 2.4], [2.4, 5.5], [4.9, 3.2], [3.2, 4.9]]) solid.box(x, FOOT + 0.15, z, w, 0.3, d, "#6b5a3a");
    for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8; solid.at(new T.Matrix4().makeRotationY(-a).setPosition(x + Math.sin(a) * (R - 0.15), FOOT, z - Math.cos(a) * (R - 0.15))).box(0, 0.45, 0, 1.2, 0.9, 0.3, i % 2 ? CONCRETE : "#a19e8f"); }
    solid.at(null);
    for (let n = 0; n < 8; n++) {
      // A mark for each place the arm can stop.
      const [dx, dz] = way(n), frame = new T.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x + dx * (R - 0.15), FOOT + 0.9, z + dz * (R - 0.15));
      k.at(frame).box(0, 0, 0.01, 0.08, 0.3, 0.03, DARK, -n * EIGHTH);
    }
    // One button, on a post on the side that faces the room.
    const face = t === 3 ? 2 : 4, [bx, bz] = way(face);
    solid.box(x + bx * (R + 0.25), FOOT + 0.6, z + bz * (R + 0.25), 0.5, 1.2, 0.5, "#59615e");
    const front = new T.Matrix4().makeRotationY(Math.PI - face * EIGHTH).setPosition(x + bx * (R + 0.5), FOOT + 0.95, z + bz * (R + 0.5));
    k.at(front).box(0, 0, 0.01, 0.42, 0.42, 0.04, DARK).box(0, 0, 0.05, 0.28, 0.28, 0.1, "#d08a1e");
    spot("arm" + t, front, 0, 0, 0.5);
    const water = add(new Kit("Tank water " + t).at(new T.Matrix4().makeRotationX(-Math.PI / 2).setPosition(x, FOOT + 0.62, z)).disc(0, 0, R - 0.25, 0.04, "#ffffff").mesh());
    at.water.push(water);
    const arm = new Kit("Arm " + t);
    arm.box(0, 1.2, -1.3, 0.3, 0.14, 2.9, "#e0b020").box(0, 1.2, 0, 0.7, 0.3, 0.7, STEEL).box(0, 1.2, -2.75, 0.5, 0.2, 0.24, "#c22a1f");
    for (let i = 0; i < 5; i++) arm.box(0, 0.9, -0.6 - i * 0.45, 0.06, 0.6, 0.26, DARK, 0.5);
    const m = add(arm.mesh());
    m.position.set(x, FOOT, z);
    at.arms.push({ mesh: m, v: 0 });
    // Down from the main overhead.
    k.at(null).box(x, FOOT + 2.75, z, 0.24, 3, 0.24, GREY);
  });
  add(solid.mesh());
  const high = FOOT + 4.25, [[ax, az], , [cx], [dx, dz]] = TANKS, ux = -5.8, uz = -16.85, top = Y(3) + 2.5;
  pipe(k, [[ax, high, az], [cx, high, az]], 0.3, GREY, "#5c6a67");
  pipe(k, [[ax, high, az], [dx, high, dz]], 0.3, GREY, "#5c6a67");
  pipe(k, [[ux, high, az], [ux, high, uz], [ux, top, uz], [ux, top, uz + 1.4], [ux, top - 0.5, uz + 1.4]], 0.3, GREY, "#5c6a67");
  // A window in the pipe, beside the taps.
  k.at(null).box(ux, Y(3) + 1.85, uz, 0.62, 0.12, 0.62, DARK).box(ux, Y(3) + 1.05, uz, 0.62, 0.12, 0.62, DARK);
  for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(ux + i * 0.27, Y(3) + 1.45, uz + j * 0.27, 0.08, 0.8, 0.08, DARK);
  at.glass = add(piece("Filter window", 0.44, 0.74, 0.44, "#ffffff"));
  at.glass.position.set(ux, Y(3) + 1.45, uz);
  const f = wall(2, 6, 2, 0, 2.6, 2.7);
  k.at(f).box(0, 0, -0.02, 3.2, 0.8, 0.06, "#2f4a63").text("FILTERS", 0, 0, 0.055, PALE);
  k.at(null);
}
// The same tanks and arms, drawn small and dark as an ordinary plan with north at the top. It is made to be read
// from below, so it is not mirrored, and is the right way up for somebody walking in from the cellar.
export const SCALE = 0.085, MARK = "#3a3f3c";
export const drawn = (x, z) => [(x + 2) * SCALE, -(z + 21) * SCALE];
export function plan(kit, frame) {
  kit.at(frame);
  const line = (x0, z0, x1, z1, thick, d) => { const [a, b] = drawn(x0, z0), [c, e] = drawn(x1, z1); kit.box((a + c) / 2, (b + e) / 2, 0, Math.hypot(c - a, e - b) + thick * 0.4, thick, d, MARK, Math.atan2(e - b, c - a)); };
  TANKS.forEach(([x, z], t) => {
    for (let i = 0; i < 16; i++) { const p = (j) => [x + Math.sin((j * Math.PI) / 8) * R, z - Math.cos((j * Math.PI) / 8) * R]; line(...p(i), ...p(i + 1), 0.03, 0.02); }
    const [dx, dz] = way(ARMS[t]);
    line(x, z, x + dx * (R - 0.4), z + dz * (R - 0.4), 0.05, 0.03);
    kit.box(...drawn(x, z), 0, 0.1, 0.1, 0.04, MARK);
  });
}
export function sift(dt, s) {
  const snap = dt > 100, step = Math.min(dt, 0.2);
  clean = snap ? +s.filters : Math.max(0, Math.min(1, clean + (s.filters ? step : -step) / 2.5));
  const color = BROWN.map((v, i) => v + (CLEAR[i] - v) * clean);
  for (const w of [...at.water, at.glass]) w.material.color.setRGB(...color);
  if (s.filters && !snap) sweep += step * 0.4; else if (!s.filters) sweep = 0;
  at.arms.forEach((a, t) => {
    const goal = s.arms[t];
    // Always clockwise.
    const d = (((goal - a.v) % 8) + 8) % 8;
    a.v = snap || d < step * 6 ? goal : a.v + step * 6;
    a.mesh.rotation.y = -a.v * EIGHTH - sweep;
  });
}
