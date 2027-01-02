// District Waterworks. Copyright (c) 2027 Honk. All rights reserved.
//
// This is a demonstration of a game that is still being made. You are welcome to play it, and to read this to see how it works,
// though it gives away every answer. Please do not copy, adapt, republish or sell it, or any part of it, without permission.
// Matrix may host, show, archive and share it, as its contributing guide sets out. That this can be seen in public gives no
// other rights. It comes as it is, without any warranty. three.js is not part of it, and has its own authors and licence.

import * as T from "three";
import * as L from "./logic.js";
import { divided, HATCH, LADDER, places, plateAt, plateUnder, room, whereabouts, WIRE, X, Y } from "./map.js";
import { doors, GRATE, site, width } from "./site.js";
import { glass, hang, ink, Kit, piece, shapes, strokes, wall } from "./parts.js";
import { KEYS, LENGTH, open, save } from "./save.js";
import { picture, plant, run as flow } from "./tank.js";
import { burn, heating, run as cable } from "./heat.js";
import * as cage from "./trap.js";
import * as ceremony from "./unveiling.js";
import { outside } from "./outside.js";
import { filters, plan, sift } from "./filters.js";
import { BOLT, generators, SUPPLIES, whirr } from "./generator.js";
import { breaker } from "./breaker.js";
import { circuit } from "./circuit.js";
import { screens } from "./screens.js";
import { grid, lines, outline, symbols } from "./jigsaw.js";
import { circles } from "./circles.js";
import { panel } from "./panel.js";
import { switchboard } from "./switches.js";
import { clues, COLOURS, SQUARES, tee, WINDOW } from "./tee.js";
import { bathroom, front, line, run } from "./end.js";
const RED = "#c22a1f", GREEN = "#2f9e3f", DARK = "#2b2e2d", PALE = "#efece0", STEEL = "#6c7370";
const PIPES = ["#2f63b8", "#e0b020", "#f2f2ea", "#1d1d1d"];
let s = L.fresh(), alone = false, root, clock = 0, note = "", until = 0, pose = null, here = null, typed = "", clicks = [], holding = false, ending = 0, trail = [], last = null;
let loaded = false; // a kept place has just been put back
let pushed = -1, pushing = false; // when the button by the board of four by four was last pressed, and whether it is still held
let swept = null; // when the button by the empty grid was pressed
let began = null, touched = { n: null, until: 0 }; // when the valve room's lock began to show its lights, and the last of its buttons to be pressed
const TREAD = 1.1; // the plate that works the gantry shutter
const BEAT = 0.6; // seconds from one of those lights to the next
const LIT = "#fff3c4"; // a gauge with its light on
const at = {}, spots = [], moving = []; // named objects, controls, animations
const add = (mesh) => (root.add(mesh), mesh);
// A control is clicked near a point, from the right room and within reach.
const spot = (id, frame, x = 0, y = 0, size = 0.45, reach = 3.6) => { const p = new T.Vector3(x, y, 0.1).applyMatrix4(frame); spots.push({ id, p, size, reach, room: L.controls[id]?.[0] ?? "H" }); };
const part = (name, frame, draw) => { const k = new Kit(name); draw(k); return add(hang(k.mesh(), frame)); };
const shift = (frame, x, y, z = 0) => frame.clone().multiply(new T.Matrix4().makeTranslation(x, y, z));

function lamp(id, frame, x, y, on) {
  const m = add(hang(piece("Lamp " + id, 1, 1, 1, RED), shift(frame, x, y, 0.06)));
  m.scale.set(0.26, 0.1, 0.05);
  m.userData.on = on;
  (at.lamps ??= []).push(m);
  return m;
}
function lever(id, frame, x, y, tilt) {
  const m = part("Lever " + id, shift(frame, x, y, 0.1), (k) => k.box(0, 0.22, 0.05, 0.09, 0.44, 0.09, "#d8d4c4").box(0, 0.42, 0.05, 0.2, 0.16, 0.16, "#d08a1e"));
  turning(m, () => tilt() * 0.9, 9);
  spot(id, frame, x, y + 0.1);
}
function wheel(id, frame, x, y, size, color, angle, kit) {
  const m = part("Wheel " + id, shift(frame, x, y, 0.12), (k) => {
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; const t = i ? 0.12 : 0.14; k.box(Math.sin(a) * size, Math.cos(a) * size, 0.06, size * 0.84, t, t, i ? color : PALE, -a); } // the pale one a little stouter, or it would flicker where it meets the next
    k.box(0, 0, 0.05, size * 2, 0.09, 0.06, color).box(0, 0, 0.05, 0.09, size * 2, 0.06, color);
  });
  turning(m, angle, 7);
  spot(id, frame, x, y, size + 0.15);
}
// The two large ones, for the sluices: rim, spokes, a hub on a spindle, and a grip, on a plate bolted to the wall. Nothing of one colour is ever level with another.
const BLUE = "#4f7a9a", DEEP = "#3e627d";
function handwheel(k, id, frame, open) {
  const R = 0.9, SIDES = 16, W = 0.14, long = 2 * (R + W / 2) * Math.tan(Math.PI / SIDES);
  plate(k, frame, 2.4, 2.4, "#3a3f3d");
  for (const e of [-1, 1]) { k.box(0, e * 1.15, 0.03, 2.4, 0.1, 0.1, STEEL).box(e * 1.15, 0, 0.03, 0.1, 2.2, 0.1, STEEL); for (const d of [-1, 1]) k.box(e * 1.15, d * 1.15, 0.06, 0.18, 0.18, 0.1, DARK); }
  k.disc(0, 0, 0.34, 0.1, STEEL, 0.05);
  for (let i = 0; i < 6; i++) { const a = ((i + 0.5) * Math.PI) / 3; k.box(Math.sin(a) * 0.27, Math.cos(a) * 0.27, 0.11, 0.06, 0.06, 0.05, DARK, -a); }
  const m = part("Wheel " + id, shift(frame, 0, 0, 0.12), (q) => {
    q.box(0, 0, 0, 0.16, 0.16, 0.2, "#c9ccc6");
    for (let i = 0; i < SIDES; i++) { const a = (i * 2 * Math.PI) / SIDES; q.box(Math.sin(a) * R, Math.cos(a) * R, 0.16, long, W, W, BLUE, -a); }
    for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, at = (r) => [Math.sin(a) * r, Math.cos(a) * r]; q.box(...at(0.5), 0.14, 0.09, 0.72, 0.07, BLUE, -a).box(...at(0.27), 0.14, 0.15, 0.24, 0.1, DEEP, -a); }
    q.disc(0, 0, 0.21, 0.18, DEEP, 0.15).disc(0, 0, 0.12, 0.06, "#c9ccc6", 0.25).box(0, 0, 0.3, 0.1, 0.1, 0.08, DARK);
    q.box(0, R, 0.16, 0.24, W + 0.06, W + 0.05, PALE).box(0, R, 0.33, 0.13, 0.13, 0.2, "#d08a1e").box(0, R, 0.44, 0.18, 0.18, 0.06, "#d08a1e");
  });
  turning(m, () => (open() ? Math.PI * 2.5 : 0), 7); // once round and a quarter more, so that the grip shows which way it is
  spot(id, frame, 0, 0, R + 0.15);
}
// Things that turn towards an angle, by the shortest way only if told.
const turning = (mesh, goal, speed, axis = new T.Vector3(0, 0, 1)) => { const base = mesh.quaternion.clone(), q = new T.Quaternion(); let v = goal(); const set = () => mesh.quaternion.copy(base).multiply(q.setFromAxisAngle(axis, v)); set(); moving.push((dt) => { const d = goal() - v; if (!d) return; v = Math.abs(d) < speed * dt ? goal() : v + Math.sign(d) * speed * dt; set(); }); };
const spin = {}; // running totals, so wheels never spin backwards
const total = (id, value, cycle) => { const o = (spin[id] ??= { last: value(), sum: value() }); return () => { const v = value(); if (v !== o.last) { o.sum += (v - o.last + cycle) % cycle; o.last = v; } return o.sum; }; };

// For the engine, which does the climbing. None in Matrix.
export const ladders = [];
// Down from the room at the west end of the gallery, with a lining to the hole and a rail on two sides of it.
function ladder() {
  const { x, z, low, top, wide } = LADDER, [[x0, y0, z0], [x1, , z1]] = HATCH, q = new Kit("Ladder"), rail = new Kit("Ladder rail", "solid"), floor = Y(1), mid = (x0 + x1) / 2;
  for (const e of [-1, 1]) {
    q.box(x, (low + top) / 2, z + (e * wide) / 2, 0.22, top - low, 0.16, STEEL);
    for (let y = low + 0.9; y < top; y += 1.8) if (y < y0 - 0.1 || y > floor + 0.1) q.box(x - 0.14, y, z + (e * wide) / 2, 0.16, 0.18, 0.26, DARK); // to the wall
  }
  for (let y = low + 0.6; y < top - 0.05; y += 0.6) q.box(x, y, z, 0.15, 0.15, wide - 0.16, "#d08a1e");
  const high = floor + 0.02, deep = high - y0, h = (high + y0) / 2;
  q.box(x0 + 0.01, h, z, 0.03, deep, z1 - z0, STEEL).box(x1 - 0.01, h, z, 0.03, deep, z1 - z0, STEEL);
  for (const e of [z0 + 0.01, z1 - 0.01]) q.box(mid, h, e, x1 - x0, deep, 0.03, STEEL);
  for (const e of [z0 - 0.07, z1 + 0.07]) { for (const at of [x0 + 0.08, x1 - 0.06]) rail.box(at, floor + 0.5, e, 0.13, 1, 0.13, STEEL); for (const y of [0.48, 1.03]) rail.box(mid, floor + y, e, x1 - x0, 0.12, 0.12, STEEL); }
  add(q.mesh()); add(rail.mesh()); ladders.push(LADDER);
}
// The window between the lift lobby in the cellar and the room down the ladder.
function mesh() {
  const { x, y, z, size } = WIRE, q = new Kit("Wire mesh", "solid"), n = 10, gap = size / n, edge = size / 2 - 0.04;
  for (const e of [-1, 1]) q.box(x + e * edge, y, z, 0.12, size + 0.04, 0.38, DARK).box(x, y + e * edge, z, size - 0.16, 0.12, 0.38, DARK);
  for (let i = 1; i < n; i++) { const at = i * gap - size / 2; q.box(x + at, y, z - 0.01, 0.035, size - 0.2, 0.035, STEEL).box(x, y + at, z + 0.01, size - 0.2, 0.035, 0.035, STEEL); }
  add(q.mesh());
}
export function build(world) {
  alone = !!world?.alone; // not in Matrix, but on its own page
  root = new T.Group();
  root.name = "Waterworks";
  const { solid, extra, panes } = site(alone);
  // What only Matrix has goes in one object of its own: the other fittings have no room left, as it only allows 4,096 boxes to each.
  if (!alone) { const only = new Kit("Ceremony and outside"); ceremony.unveiling(add, solid, only, spot); outside(only, solid); add(only.mesh()); }
  add(solid.mesh());
  add(panes);
  fittings(extra);
  plant(add, extra, lamp, shift, () => s);
  heating(add, extra);
  cage.trap(add, extra, spot, alone);
  filters(add, extra, spot);
  generators(add, extra, lamp, () => s);
  clues(extra);
  add(extra.mesh());
  machines();
  finish(1e3);
  return root;
}
function plate(k, frame, w, h, color = DARK, y = 0) { return k.at(frame).box(0, y, -0.02, w, h, 0.06, color); }

function fittings(k) {
  let f;
  // Gatehouse.
  f = wall(1, 5, 13, 3, 0, 1.75);
  plate(k, f, 3.6, 1.9, "#24302e");
  k.text("RECORD OF PROGRESS", 0, 0.78, 0.022, PALE);
  for (let i = 0; i < 32; i++) { const x = ((i % 8) - 3.5) * 0.42, y = 0.4 - Math.floor(i / 8) * 0.38; k.box(x, y, 0.03, 0.36, 0.32, 0.04, "#d8d4c4").text(KEYS[i], x, y, 0.03, "#111111", 0.06); spot("key" + KEYS[i], f, x, y, 0.2); }
  f = wall(1, 5, 12, 0, 0, 2.2);
  plate(k, f, 4.2, 1, "#2f4a63");
  k.text("DISTRICT WATERWORKS", 0, 0.2, 0.033, PALE).text(alone ? "VISITORS BY APPOINTMENT" : "VISITORS MUST PRESS PLAY", 0, -0.2, 0.024, PALE);
  // Airlock levers.
  for (const [id, frame] of [["lockH", wall(1, 6, 12, 0, 2.1)], ["lockA", wall(1, 6, 11, 1, -3)], ["lockG", wall(1, 6, 9, 2, 2.1)]]) { plate(k, frame, 0.8, 1); lever(id, frame, 0, -0.15, () => (s.lock ? 1 : -1)); }
  // The airlock's own picture, as on the boiler, from door to door below the lever, on the dark part of the wall. The circle is at the outer door.
  k.at(wall(1, 6, 11, 1, -3, 0.57)); airlock(k, 11.2, 0, 0, 1.4, 1, "#444444");
  // Switchboard.
  switchboard({ k, lamp, part, shift, spot, turning, state: () => s });
  f = wall(1, 13, 6, 1, 0, 1.6);
  // The supply from each generator, under the levers it feeds, and whether it is taken: bright in use, pale spare, dark not there.
  SUPPLIES.forEach(([x, wide], n) => { const m = add(hang(piece("Supply " + n, 1, 1, 1, DARK), shift(f, x, -0.88, 0.06))); m.scale.set(wide, 0.16, 0.05); moving.push(() => m.material.color.setRGB(...ink(!L.running(s)[n] ? "#3b403e" : L.used(s, n) ? "#f0a020" : "#b9b39a"))); });
  // Generator 1 has four panels, generator 2 a panel that comes from upstairs, generator 3 a keypad.
  f = wall(1, 13, 5, 1, 1.4, 1.8);
  tee(k, f, 0.66, null);
  SQUARES.forEach(([x, y], n) => { const m = add(hang(piece("Panel " + n, 0.58, 0.58, 0.08, COLOURS[0]), shift(f, x * 0.66, y * 0.66, 0.05))); moving.push(() => m.material.color.setRGB(...ink(COLOURS[s.panels[n]]))); spot("panel" + n, f, x * 0.66, y * 0.66, 0.34); });
  circles({ add, k, spot, shift, hang, moving, state: () => s });
  screens({ add, k, spot, shift, hang, moving, state: () => s });
  breaker({ k, lamp, part, shift, spot, turning, state: () => s });
  circuit({ add, k, lamp, spot, hang, moving, ink, state: () => s });
  panel({ add, k, lamp, spot, shift, hang, moving, ink, state: () => s });
  f = wall(1, 12, 7, 2, 0, 1.6);
  plate(k, f, 2.8, 1.8);
  k.text("GENERATOR 3", -0.2, 0.68, 0.03, PALE).art(BOLT, 1.1, 0.66, 0.05, "#f0c419");
  // The keys are dark until the shutter has been opened.
  { const keys = new Kit("Generator keys"); for (let n = 0; n < 10; n++) keys.box(((n % 5) - 2) * 0.48, 0.25 - Math.floor(n / 5) * 0.48, 0.03, 0.4, 0.4, 0.04, "#ffffff"); const m = add(hang(keys.mesh(), f)); moving.push(() => m.material.color.setRGB(...ink(s.armed || s.standby ? "#e6e2d2" : "#4a504d"))); }
  for (let n = 0; n < 10; n++) { const x = ((n % 5) - 2) * 0.48, y = 0.25 - Math.floor(n / 5) * 0.48; k.text(String(n), x, y, 0.035, "#111111", 0.06); spot("digit" + n, f, x, y, 0.23); }
  lamp("standby", f, 0, -0.65, () => s.standby);
  // Lift calls.
  [0, 1, 2, 3].forEach((n) => { const frame = wall(n, 3, 5, 3, 0, 1.4); plate(k, frame, 0.7, 0.9); k.numeral(n, 0, 0.2, 0.32, PALE).box(0, -0.2, 0.05, 0.28, 0.28, 0.1, "#d08a1e"); spot("call" + n, frame, 0, 0, 0.5); });
  // Outlets.
  f = wall(0, 4, 6, 1, 0, 1.6); handwheel(k, "bottom", f, () => s.bottom);
  f = wall(2, 13, 3, 1, 0, 1.6); handwheel(k, "middle", f, () => s.middle);
  picture(k, wall(0, 4, 6, 1, 0, 3.9), 0); picture(k, wall(2, 13, 3, 1, 0, 3.9), 1);
  lamp("bottom", wall(0, 4, 6, 1, 0, 3.05), 0, 0, () => s.bottom); lamp("middle", wall(2, 13, 3, 1, 0, 3.05), 0, 0, () => s.middle);
  // Bolts. Shot, they reach across towards the door, which is on the left or the right. Drawn, they are clear of it.
  for (const [i, frame, way] of [[0, wall(0, 4, 5, 0, 2), -1], [1, wall(1, 11, 9, 2, 2), 1], [2, wall(2, 12, 9, 2, -0.1), -1]]) {
    plate(k, frame, 0.9, 0.5);
    const m = part("Bolt " + i, frame, (q) => q.box(0, 0, 0, 1, 0.14, 0.14, "#d08a1e").box(-way * 0.3, 0, 0.1, 0.12, 0.12, 0.2, "#d8d4c4"));
    const shot = new T.Vector3(way * 0.5, 0, 0.1).applyMatrix4(frame), drawn = new T.Vector3(-way * 0.15, 0, 0.1).applyMatrix4(frame);
    let v = 0;
    moving.push((dt) => { v = near(s.bolts[i] ? 1 : 0, v, dt * 4); m.position.lerpVectors(shot, drawn, v); });
    spot("bolt" + i, frame, 0, 0, 0.9);
  }
  // Gas.
  f = wall(0, 0, 6, 3); plate(k, f, 1.4, 2.1, DARK, 0.05); wheel("gas", f, 0, 0, 0.45, "#c9a227", () => (s.gas ? Math.PI / 2 : 0)); k.text("GAS", 0, 0.82, 0.03, PALE); lamp("gas", f, 0, -0.77, () => s.gas);
  // The valve room's lock: eight buttons round another, which shows the order to press them in. Its cable goes to the door by way
  // of the drum, whose face with the cross on it has to be to the north, and so joins the contacts in the sides of the doorway.
  { const y = Y(1) + 1.7, z = X(6) - 3.23, w = X(10) - 2.77, e = X(10) + 2.77;
    cable(k, [[w, y, X(5) + 1], [w, y, z], [X(10) - 1.2, y, z]], 0.11, "#b8b09c", "#a39c86"); cable(k, [[X(10) + 1.2, y, z], [e, y, z], [e, y, X(3) + 1.2]], 0.11, "#b8b09c", "#a39c86");
    k.at(null); for (const side of [-1, 1]) k.box(X(10) + side * 1.13, y, X(6) - 2.94, 0.12, 0.2, 0.7, "#b5794a"); }
  f = wall(1, 10, 5, 3, 0, 1.7);
  plate(k, f, 2.1, 2.1); k.box(0, 0, 0.03, 0.46, 0.46, 0.06, STEEL).box(0, 0, 0.1, 0.34, 0.34, 0.1, "#d08a1e");
  spot("watch", f, 0, 0, 0.32);
  for (let n = 0; n < 8; n++) {
    const [x, y] = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]][n].map((v) => v * 0.64), m = add(hang(piece("Tile " + n, 0.42, 0.42, 0.1, "#4a504d"), shift(f, x, y, 0.06)));
    moving.push(() => m.material.color.setRGB(...ink(L.linked(s) && (s.gate || shining() === n || (touched.n === n && clock < touched.until)) ? LIT : "#4a504d")));
    spot("tile" + n, f, x, y, 0.32);
  }
  // The track that the door hangs from, on the inside, with a stop at each end.
  f = wall(1, 11, 3, 3, -SLIDE / 2, 3.38);
  k.at(f).box(0, 0, 0.09, 5.5, 0.1, 0.06, DARK); for (const e of [-1, 0, 1]) k.box(e * 2.7, 0, 0.03, 0.12, 0.18, 0.12, STEEL); for (const e of [-1, 1]) k.box(e * 2.7, 0.04, 0.14, 0.1, 0.24, 0.14, STEEL);
  // The tall sheet's lever, beside its lower doorway, and on the other side the guide of the weight that balances it.
  f = wall(1, 10, 7, 0, 2.1);
  plate(k, f, 0.8, 1); lever("tall", f, 0, -0.15, () => (s.tall ? -1 : 1)); k.at(f).box(0, 2.45, 0, 0.1, 3.9, 0.08, "#b8b09c");
  f = wall(1, 10, 7, 0, -2.1, 0);
  k.at(f).box(-0.42, 3.2, 0, 0.08, 5.6, 0.12, STEEL).box(0.42, 3.2, 0, 0.08, 5.6, 0.12, STEEL).box(0, 0.36, 0, 0.92, 0.1, 0.16, STEEL);
  k.at(new T.Matrix4().setPosition(X(10), Y(2) + 0.012, X(6) + 3)).box(0, 0, 0, 2.5, 0.02, 0.22, DARK); // the slot in the gantry's floor
  // Valves, and the pipes that leave them.
  for (let i = 0; i < 4; i++) {
    const frame = wall(1, 12, 3, 1, (i - 1.5) * 1.5, 1.5);
    plate(k, frame, 1.2, 1.2);
    for (let n = 0; n < 4; n++) { const a = (n * Math.PI) / 2; for (let j = 0; j < n; j++) k.box(Math.sin(a) * 0.5 + (Math.abs(Math.cos(a)) > 0.5 ? (j - (n - 1) / 2) * 0.1 : 0), Math.cos(a) * 0.5 + (Math.abs(Math.sin(a)) > 0.5 ? (j - (n - 1) / 2) * 0.1 : 0), 0.03, 0.06, 0.06, 0.03, PALE); }
    k.box(0, 0.55, 0.03, 0.12, 0.03, 0.03, PALE);
    wheel("valve" + i, frame, 0, 0, 0.3, STEEL, ((g) => () => (-g() * Math.PI) / 2)(total("valve" + i, () => s.valves[i], 4)));
    pipe(k, frame, 0, 0.6, 5.6 - 1.5, i);
  }
  // From the valves a cable runs round the wall to the meter door's own panel.
  const CABLE = "#b8b09c", low = -0.78;
  f = wall(1, 12, 3, 1, 0, 1.5);
  k.at(f).box(-3.33, low, 0, 11.3, 0.1, 0.08, CABLE);
  for (let i = 0; i < 4; i++) k.box((i - 1.5) * 1.5, low + 0.12, 0, 0.1, 0.24, 0.08, CABLE);
  f = wall(1, 11, 2, 0, 0.1, 1.5);
  k.at(f).box(4.4, low, 0, 8.9, 0.1, 0.08, CABLE).box(0, low + 0.12, 0, 0.1, 0.24, 0.08, CABLE);
  plate(k, f, 0.9, 1.5, DARK, 0.15);
  // Which of the gauges are lit.
  for (let g = 0; g < 4; g++) { const m = add(hang(piece("Meter " + g, 0.14, 0.14, 0.04, DARK), shift(f, (g - 1.5) * 0.2, 0.72, 0.03))); moving.push(() => m.material.color.setRGB(...ink(s.dials[g] ? LIT : "#4a504d"))); }
  k.box(0, 0.28, 0.02, 0.46, 0.46, 0.04, PALE).box(-0.05, 0.31, 0.05, 0.04, 0.2, 0.03, DARK, 0.7).box(0.12, 0.4, 0.05, 0.07, 0.12, 0.03, "#8e2bb0", -0.8);
  k.box(0, -0.14, 0.05, 0.28, 0.28, 0.1, "#d08a1e");
  lamp("meters", f, 0, -0.45, () => s.meters);
  spot("meters", f, 0, -0.14, 0.45);
  // Gauges.
  [[1, 3, 7, 3], [0, 12, 6, 1], [0, 4, 3, 3], [0, 3, 8, 2]].forEach(([l, c, r, side], g) => {
    const frame = wall(l, c, r, side, 0, 1.9);
    // Dark, with nothing to read, until its button has been pressed.
    k.at(frame).box(0, 0, 0, 1.7, 1.7, 0.08, DARK).box(0, 0, 0.03, 1.5, 1.5, 0.06, "#171b1a").box(1.2, 0, 0, 0.5, 0.5, 0.08, DARK).box(1.2, 0, 0.04, 0.36, 0.36, 0.06, STEEL);
    const face = new Kit("Gauge " + g).box(0, 0, 0.065, 1.5, 1.5, 0.02, LIT), button = add(hang(piece("Gauge button " + g, 0.26, 0.26, 0.12, "#d08a1e"), shift(frame, 1.2, 0, 0.1)));
    spot("dial" + g, frame, 1.2, 0, 0.45);
    for (let n = 0; n < 10; n++) { const a = -2.1 + (n * 4.2) / 9, mark = n === L.MARKS[g]; k.box(Math.sin(a) * 0.62, Math.cos(a) * 0.62, 0.06, 0.05, 0.14, 0.01, "#2c3230", -a); face.box(Math.sin(a) * 0.62, Math.cos(a) * 0.62, 0.08, mark ? 0.13 : 0.05, mark ? 0.22 : 0.14, 0.03, mark ? "#8e2bb0" : DARK, -a); }
    const needle = part("Needle " + g, shift(frame, 0, 0, 0.12), (q) => q.box(0, 0.22, 0, 0.06, 0.56, 0.03, "#111111").box(0, 0, 0, 0.16, 0.16, 0.04, "#111111"));
    const lit = add(hang(face.mesh(), frame));
    moving.push(() => { lit.visible = needle.visible = s.dials[g]; button.scale.z = s.dials[g] ? 0.05 : 0.12; });
    turning(needle, () => 2.1 - (Math.min(9, L.gauges(s)[g]) * 4.2) / 9, 5);
    const feeds = L.FEEDS[g].flatMap((n, i) => Array(n).fill(i));
    feeds.forEach((i, j) => pipe(k, frame, (j - (feeds.length - 1) / 2) * 0.5, 0.85, 5.6 - 1.9, i));
  });
  // Boiler cupboard lock: the lower drum, from above, large enough for five symbols to a wheel.
  f = wall(0, 10, 8, 2, 0, 2.45);
  { const K = 1.3;
    plate(k, f, 3 * K, 3.16 * K);
    for (let i = 0; i < 24; i++) { const a = (i * Math.PI) / 12, side = Math.round(a / (Math.PI / 2)) % 4, off = Math.abs(a - Math.round(a / (Math.PI / 2)) * (Math.PI / 2)); if (off < 0.3 && L.lower({ drum: L.PLATE }, side)) continue; k.box(Math.sin(a) * 0.27 * K, Math.cos(a) * 0.27 * K, 0.04, 0.08 * K, 0.05 * K, 0.03, PALE, -a); }
    k.box(0, 0, 0.04, 0.06 * K, 0.06 * K, 0.03, PALE);
    for (let side = 0; side < 4; side++) {
      const [dx, dy] = [[0, 0.93], [0.92, 0], [0, -0.93], [-0.92, 0]][side].map((v) => v * K);
      // Each symbol is upright when it is at the top.
      const dial = part("Dial " + side, shift(f, dx, dy, 0.06), (q) => { q.disc(0, 0, 0.5 * K, 0.04, "#59615e"); L.WHEELS[side].forEach((shape, n) => q.at(new T.Matrix4().makeRotationZ((-n * Math.PI) / 2.5)).art(shapes[shape], 0, 0.34 * K, 0.034, PALE, 0.04)); });
      k.box(dx, dy + 0.55 * K, 0.04, 0.1 * K, 0.1 * K, 0.06, "#d08a1e");
      turning(dial, ((g) => () => (g() * Math.PI) / 2.5)(total("shape" + side, () => s.shapes[side], 5)), 7);
      spot("shape" + side, f, dx, dy, 0.5 * K, 4.6); // from far enough back to see all four
    }
    // From it a cable runs straight along the wall to the button beside the door.
    const by = 3.95, y = -0.95;
    k.box((by + 1.5 * K) / 2, y, 0, by - 1.5 * K, 0.1, 0.08, "#b8b09c").box(by, y, -0.02, 0.6, 0.6, 0.06, DARK).box(by, y, 0.04, 0.38, 0.38, 0.06, STEEL).box(by, y, 0.1, 0.28, 0.28, 0.1, "#d08a1e");
    spot("cupboard", f, by, y, 0.45); }
  // Boiler.
  f = wall(0, 9, 10, 2, 0, 1.6);
  k.at(f).box(0, 0.4, 0.4, 3.4, 4, 0.9, "#7c4a3c").box(0, 0, 0.84, 2.4, 1.5, 0.08, DARK);
  // The airlock, from above, stands for its two numbers. The circle is the outer door, whose number comes first.
  airlock(k, 1.96, 1.45, 0.88, 1, -1, "#7c4a3c");
  // Both are read at one mark between them, where each number is upright.
  for (let i = 0; i < 2; i++) {
    const frame = shift(f, i ? 0.62 : -0.62, 0, 0.9), read = i ? -Math.PI / 2 : Math.PI / 2;
    const dial = part("Heat " + i, frame, (q) => { q.disc(0, 0, 0.55, 0.03, "#59615e"); for (let n = 0; n < 10; n++) { const a = (n * Math.PI) / 5; q.numeral(n, Math.sin(read + a) * 0.4, Math.cos(read + a) * 0.4, 0.13, PALE, 0.03, -a); } });
    turning(dial, ((g) => () => (g() * Math.PI) / 5)(total("heat" + i, () => s.heat[i], 10)), 7);
    spot("heat" + i, frame, 0, 0, 0.55);
  }
  k.at(f).box(0, 0, 0.94, 0.1, 0.16, 0.06, "#d08a1e");
  lamp("boiler", shift(f, 0, 0, 0.9), 0, -0.95, () => L.lit(s));
  // Over the grate, the button that lights it. It stays in for as long as the fire burns.
  f = wall(0, 9, 10, 2, 2.6, 2.33);
  k.at(f).box(0, 0, 0.86, 1.72, 0.46, 0.06, DARK).text("IGNITION", -0.27, 0, 0.021, PALE, 0.9).box(0.58, 0, 0.9, 0.36, 0.36, 0.06, STEEL);
  { const frame = shift(f, 0.58, 0, 0.97), m = part("Ignition", frame, (q) => q.box(0, 0, 0, 0.26, 0.26, 0.12, "#d08a1e")), out = m.position.clone(), inward = new T.Vector3(0, 0, -0.08).applyQuaternion(m.quaternion);
    moving.push(() => { m.position.copy(out); if (L.lit(s)) m.position.add(inward); });
    spot("ignite", frame, 0, 0, 0.4); }
  f = wall(0, 9, 8, 2, 0, 3.75); plate(k, f, 3.9, 0.8, "#2f4a63"); k.text("BOILER ROOM", 0, 0, 0.05, PALE);
  // Office plan of the first floor.
  f = wall(2, 13, 6, 1, 0, 2.2);
  plate(k, f, 3.9, 3.9, "#e9e2c6");
  const u = 0.25, px = (c) => (c - 7) * u, py = (r) => (7.5 - r) * u - 0.05;
  for (let r = 0; r < 14; r++) for (let c = 0; c < 14; c++) for (const [dc, dr] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const a = room(1, c, r); if (a && (room(1, c + dc, r + dr) !== a || divided(1, c, r, dc, dr))) k.box(px(c) + (dc * u) / 2, py(r) - (dr * u) / 2, 0.02, dc ? 0.025 : u, dr ? 0.025 : u, 0.02, "#33404a"); }
  k.box(-1.6, -1.6, 0.02, 0.36, 0.36, 0.03, DARK).art(GRATE, -1.6, -1.6, 0.045, "#8f9794", 0.05);
  places.forEach(([c, r], i) => { const m = add(hang(piece("Place " + i, 0.17, 0.17, 0.05, "#9a927a"), shift(f, px(c), py(r), 0.05))); moving.push(() => m.material.color.setRGB(...ink(s.drains & (1 << i) ? "#d08a1e" : "#9a927a"))); spot("drain" + i, f, px(c), py(r), 0.17); });
  lamp("drains", f, 1.55, -1.6, () => L.drained(s));
  // Joined to it, a shuttered drawing of the lobby upstairs and the way across its floor.
  f = wall(2, 13, 7, 1, -0.6, 2.2);
  k.at(f).box(-2.3, -0.75, 0, 2.5, 0.1, 0.08, "#b8b09c").box(-2.3, -0.75, 0.02, 0.6, 0.6, 0.08, DARK).box(-2.3, -0.75, 0.07, 0.4, 0.4, 0.06, STEEL);
  // The button between them, which stays in once it has worked.
  { const by = shift(f, -2.3, -0.75, 0.14), m = part("Plan button", by, (q) => q.box(0, 0, 0, 0.28, 0.28, 0.12, "#d08a1e")), out = m.position.clone(), inward = new T.Vector3(0, 0, -0.08).applyQuaternion(m.quaternion);
    moving.push(() => { m.position.copy(out); if (s.drawn) m.position.add(inward); }); spot("uncover", by, 0, 0, 0.4); }
  plate(k, f, 2.3, 3.1); k.box(0, 0, 0.02, 2, 2.8, 0.04, "#e9e2c6");
  { const m = 0.8, x0 = 0.4, ink2 = "#33404a", p = 1.1 / 6 * m, at2 = (n) => [x0 + ((n % 5) - 2) * p, (4 - Math.floor(n / 5)) * p];
    for (const [x, y, w, h] of [[x0, 1.5 * m, m, 0.03], [x0, -1.5 * m, m, 0.03], [x0 - m / 2, 0, 0.03, 3 * m], [x0 + m / 2, 0, 0.03, 3 * m], [x0 - m, m / 2, m, 0.03], [x0 - m, -m / 2, m, 0.03], [x0 - 1.5 * m, 0, 0.03, m]]) k.box(x, y, 0.045, w, h, 0.02, ink2);
    for (let n = 0; n < 45; n++) { const [x, y] = at2(n); k.box(x, y, 0.045, 0.04, 0.04, 0.01, "#b5ac8c"); }
    L.WAY.slice(1).forEach((n, i) => { const [ax, ay] = at2(L.WAY[i]), [bx, by] = at2(n); k.box((ax + bx) / 2, (ay + by) / 2, 0.055, Math.abs(ax - bx) + 0.05, Math.abs(ay - by) + 0.05, 0.02, "#d08a1e"); }); }
  { const m = part("Office shutter", shift(f, 0, 1.4, 0.09), (q) => { q.box(0, -1.4, 0, 2.06, 2.8, 0.05, "#7f8a86"); for (let n = 0; n < 9; n++) q.box(0, -0.2 - n * 0.3, 0.02, 2.06, 0.05, 0.05, "#5f6a66"); });
    let v = null; moving.push((dt) => { const goal = L.drained(s) ? 1 : 0; v = v === null || dt > 100 ? goal : near(goal, v, dt * 1.2); m.scale.y = 1 - v * 0.95; }); }
  // The lobby: a sign, a lamp and a floor that shows where it has been trodden on.
  f = wall(3, 3, 6, 1, 0, 3.75); plate(k, f, 2.6, 0.8, "#2f4a63"); k.text("BATHS", 0, 0, 0.055, PALE);
  f = wall(3, 3, 6, 1, 1.75, 1.7); plate(k, f, 0.5, 0.4); lamp("baths", f, 0, 0, () => s.baths);
  for (let n = 0; n < 45; n++) {
    const [x, z] = plateAt(n), m = add(piece("Plate " + n, 1, 0.02, 1, "#1c1f1e"));
    m.position.set(x, Y(3) + 0.012, z);
    moving.push(() => m.material.color.setRGB(...ink((s.baths ? L.WAY : trail).includes(n) ? "#f0a020" : "#1c1f1e")));
  }
  // Gantry: where to stand, and what to see from there.
  // The place is a plate that sinks under whoever is on it, and for as long as they are the shutter is wound up.
  { const x = X(6), y = Y(2), z = X(9), half = TREAD / 2 + 0.08;
    k.at(null);
    for (const e of [-1, 1]) k.box(x + e * half, y + 0.02, z, 0.14, 0.05, TREAD + 0.3, DARK).box(x, y + 0.02, z + e * half, TREAD + 0.02, 0.05, 0.14, DARK);
    const m = add(new Kit("Gantry plate", "solid").box(0, -0.05, 0, TREAD, 0.1, TREAD, "#8b918e").box(-0.18, 0.005, 0, 0.22, 0.01, 0.6, "#e0b020").box(0.18, 0.005, 0, 0.22, 0.01, 0.6, "#e0b020").mesh());
    m.position.set(x, y + 0.08, z); moving.push((dt) => { m.position.y = near(y + (holding ? 0.03 : 0.08), m.position.y, dt * 0.4); });
    // What winds it, over the window.
    f = wall(2, 6, 8, 0, 0, 5.24);
    k.at(f).box(0.2, 0, 0.17, 3.9, 0.4, 0.34, "#7f8a86").box(1.75, 0, 0.24, 0.9, 0.62, 0.48, DARK).box(-1.9, 0, 0.17, 0.3, 0.3, 0.34, DARK);
    for (const e of [-1, 0, 1]) k.box(0.2 + e * 0.9, 0, 0.18, 0.1, 0.46, 0.38, STEEL);
    k.at(null);
    const wind = part("Shutter wheel", shift(f, -1.9, 0, 0.4), (q) => { for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; q.box(Math.sin(a) * 0.28, Math.cos(a) * 0.28, 0, 0.26, 0.11, 0.12, i ? "#8d5a2b" : PALE, -a); } q.box(0, 0, 0, 0.5, 0.08, 0.08, "#6e4520").box(0, 0, 0, 0.08, 0.5, 0.08, "#6e4520"); });
    turning(wind, () => -(steps.shutter ?? 0) * Math.PI * 4, 1e3); }
  const eye = new T.Vector3(X(6), Y(2) + 1.72, X(9)), pieces = [];
  [...L.STANDBY].forEach((ch, i) => { for (const [x, y, w, h] of strokes(+ch)) for (const half of [-1, 1]) pieces.push([(i - 1) * 1.45 + x + (w > h ? (half * w) / 4 : 0), y + (h > w ? (half * h) / 4 : 0), w > h ? w / 2 : w, h > w ? h / 2 : h]); });
  pieces.forEach(([x, y, w, h], i) => { const d = 12.5 + ((i * 7) % pieces.length) * (12.5 / pieces.length), g = 0.085; k.box(eye.x + x * g * d, eye.y + (0.088 + y * g) * d, eye.z - d, w * g * d, h * g * d, 0.12, "#f0c419"); });
  // The last of the five grids, on a wall: in the room at the east end of the gantry, a crooked piece at the top right.
  f = wall(2, 11, 8, 0, 3, 1.75);
  const WHITE = [[3, 0], [4, 0], [2, 1], [3, 1], [3, 2]];
  k.at(f).box(0, 0, 0, 2.3, 2.3, 0.05, "#7f8a86");
  grid(k, shift(f, 0, 0, 0.025), WHITE, 0);
  // To the left of it one with only the edge of that piece drawn on it, cabled to a button that lights its middle row from left to right, flashes it once, and puts it out.
  k.at(f).box(-2.7, 0, 0, 2.3, 2.3, 0.05, "#7f8a86").box(-4.02, 0, 0, 0.4, 0.1, 0.08, "#b8b09c").box(-4.5, 0, 0, 0.6, 0.6, 0.06, DARK).box(-4.5, 0, 0.05, 0.36, 0.36, 0.06, STEEL).box(-4.5, 0, 0.12, 0.26, 0.26, 0.12, "#d08a1e");
  grid(k, shift(f, -2.7, 0, 0.025), [], 0); outline(k, shift(f, -2.7, 0, 0.025), WHITE); spot("sweep", f, -4.5, 0, 0.5);
  for (let n = 0; n < 5; n++) { const m = add(hang(piece("Middle " + n, 0.36, 0.36, 0.02, LIT), shift(f, -2.7 + (n - 2) * 0.4, 0, 0.035))); moving.push(() => (m.visible = n < sweeping())); }
  // On the west wall of the same room, one of four by four, cabled to a button. For as long as that is held in, and half a second at least, every symbol is lit.
  f = wall(2, 11, 8, 3, 0.8, 1.75);
  k.at(f).box(0, 0, 0, 1.9, 1.9, 0.05, "#7f8a86").box(-1.12, 0, 0, 0.4, 0.1, 0.08, "#b8b09c").box(-1.6, 0, 0, 0.6, 0.6, 0.06, DARK).box(-1.6, 0, 0.05, 0.36, 0.36, 0.06, STEEL);
  lines(k, shift(f, 0, 0, 0.025), 4);
  // Four pieces of four fill it, in outline only: a T, a long one, an L and another T.
  const FOURS = [[[0, 0], [1, 0], [2, 0], [1, 1]], [[3, 0], [3, 1], [3, 2], [3, 3]], [[0, 1], [0, 2], [0, 3], [1, 3]], [[2, 1], [1, 2], [2, 2], [2, 3]]];
  for (const cells of FOURS) outline(k, shift(f, 0, 0, 0.025), cells, 4);
  symbols(k, shift(f, 0, 0, 0.025), 4, [[3, 0], 3], [[0, 2], 4], [[2, 1], 2]); // a plus on the long one, a triangle on the L, an upside-down T on the second T
  const knob = part("Board button", shift(f, -1.6, 0, 0.12), (b) => b.box(0, 0, 0, 0.26, 0.26, 0.12, "#d08a1e")), out = knob.position.clone(), inward = new T.Vector3(0, 0, -0.08).applyQuaternion(knob.quaternion);
  const lights = part("Board lights", shift(f, 0, 0, 0.025), (b) => {
    for (let i = 0; i < 16; i++) b.box(((i % 4) - 1.5) * 0.4, (1.5 - (i >> 2)) * 0.4, 0.01, 0.36, 0.36, 0.02, LIT);
    b.box(-1.6, 0, 0.03, 0.37, 0.37, 0.064, LIT); // and round the button, over the steel
    symbols(b, new T.Matrix4(), 4, ...[..."TVO+O+TVVO+T+TVO"].map((ch, i) => [[i % 4, i >> 2], "OT+V".indexOf(ch) + 1]));
  });
  moving.push(() => { lights.visible = pushing || clock < pushed + 0.5; knob.position.copy(out); if (lights.visible) knob.position.add(inward); });
  spot("board", f, -1.6, 0, 0.5);
  if (alone) { ladder(); mesh(); }
  // Baths.
  bathroom(add);
  f = front;
  plate(k, f, 4.7, 2);
  [["PUMP", () => s.on[2]], ["BATHS", () => s.on[3]], ["BOILER", () => L.lit(s)], ["FILTERS", () => s.filters]].forEach(([name, on], i) => { const x = (i - 1.5) * 1.1; k.text(name, x, 0.75, 0.02, PALE); lamp("ready" + i, f, x, 0.45, on); });
  wheel("taps", f, 0, -0.35, 0.42, "#d8d4c4", () => (s.taps ? Math.PI * 2 : 0));
}
// A line from door to door, with a tick half way, a bar at one end and a circle at the other, which is on the left or the right.
function airlock(k, long, y, z, thick, circle, behind) {
  const end = long / 2 - 0.16 * thick;
  k.box(0, y, z, end * 2, 0.08 * thick, 0.04, PALE).box(0, y, z, 0.05 * thick, 0.24 * thick, 0.04, PALE).box(-circle * end, y, z, 0.07 * thick, 0.5 * thick, 0.04, PALE);
  k.disc(circle * end, y, 0.16 * thick, 0.05, PALE, z).disc(circle * end, y, 0.085 * thick, 0.05, behind, z + 0.012);
}
function pipe(k, frame, x, y0, y1, i) {
  k.at(frame).box(x, (y0 + y1) / 2, 0.14, 0.24, y1 - y0, 0.24, PIPES[i]);
  for (let n = 0; n <= i; n++) k.box(x, y0 + 0.5 + n * 0.22, 0.14, 0.3, 0.1, 0.3, i === 2 ? "#1d1d1d" : "#f2f2ea");
}

const steps = {}; // drum angle, float height, car height
// Where the car stops. At the bottom that is just above the floor of the pit: level with it, the two would flicker, and
// a visitor would be standing on the pit and not the car, whose movement would then jolt them.
const rest = (floor) => Y(floor) + (floor ? 0 : 0.03);
const SLIDE = 2.75; // how far the valve room's door goes along its track
// That door: a sheet with a barred window at the height of the eye, hung from two wheels.
function barred(m) {
  const w = 2.6, h = 3.2, y = 1.75, ww = 1.3, wh = 0.9, side = (w - ww) / 2, low = y - wh / 2, high = y + wh / 2, SHEET = "#7f8a86", EDGE = "#5f6a66";
  m.box(0, low / 2 + 0.01, 0, w, low - 0.02, 0.12, SHEET).box(0, (high + h) / 2, 0, w, h - high, 0.12, SHEET);
  for (const e of [-1, 1]) m.box((e * (ww + side)) / 2, y, 0, side, wh, 0.12, SHEET).box((e * (ww + 0.1)) / 2, y, 0, 0.1, wh + 0.2, 0.16, EDGE).box(0, y + (e * (wh + 0.1)) / 2, 0, ww, 0.1, 0.16, EDGE).box(e * 0.85, h + 0.12, 0.03, 0.1, 0.4, 0.04, DARK).disc(e * 0.85, h + 0.24, 0.1, 0.05, STEEL, 0.07);
  for (let i = -2; i <= 2; i++) m.box(i * 0.22, y, 0, 0.06, wh, 0.06, "#4a4f4c");
  m.box(0, 0.5, 0, w * 0.86, 0.12, 0.16, EDGE).box(0, 2.75, 0, w * 0.86, 0.12, 0.16, EDGE);
}
// A steel sheet, which always shuts one of two doorways. On its way it shuts neither, so until it gets there
// something solid but unseen stands in both. Whoever pulls the lever must not be in a doorway themselves.
const inDoorway = { tall: () => Math.abs(pose.z - X(6) - 3) < 0.6 && Math.abs(pose.x - X(10)) < 1.7 };
function barrier(name, w, h, d, x, y, z) {
  const m = add(piece(name + "'s barrier", w, h, d, STEEL, "solid"));
  m.position.set(x, y, z); Object.assign(m.material, { transparent: true, opacity: 0, depthWrite: false }); m.visible = false;
  return m;
}
function plain(q, w, h) {
  q.box(0, h / 2 + 0.01, 0, w, h - 0.02, 0.12, "#8a7f6a").box(0, 0.35, 0, w, 0.5, 0.15, "#6d6352").box(0, h - 0.25, 0, w, 0.3, 0.15, "#6d6352");
  for (const e of [-1, 1]) q.box(e * (w / 2 - 0.08), h / 2, 0, 0.12, h - 0.1, 0.15, "#6d6352");
}
// On the south of the drums, one goes up and down between the gallery's doorway and the gantry's, and a weight goes the other way.
function tall() {
  const q = new Kit("Tall sheet", "solid"), w = 2.5; plain(q, w, 3.1);
  // On the side towards the drums: a T upside down, in the middle of the bottom.
  grid(q, new T.Matrix4().makeRotationY(Math.PI).setPosition(0, 1.65, -0.06), [[2, 2], [2, 3], [1, 4], [2, 4], [3, 4]], 1);
  const m = add(q.mesh()), x = X(10), z = X(6) + 3, f = wall(1, 10, 7, 0, -2.1, 0);
  const weight = part("Weight", f, (k) => { k.box(0, 0, 0.08, 0.72, 1, 0.2, "#4a4f4c"); for (const e of [-0.3, 0, 0.3]) k.box(0, e, 0.08, 0.74, 0.05, 0.22, DARK); }), rope = add(hang(piece("Weight's cable", 1, 1, 1, "#b8b09c"), f));
  const both = barrier("Tall sheet", 2.5, Y(2) - Y(1) + 3.2, 0.3, X(10), (Y(1) + Y(2) + 3.2) / 2, X(6) + 3);
  let v = 0;
  moving.push((dt) => {
    v = near(s.tall ? 1 : 0, v, dt / 2);
    both.visible = v !== (s.tall ? 1 : 0);
    m.position.set(x, Y(2) - v * (Y(2) - Y(1)), z);
    const y = 1 + v * 3.6, top = 5.98; // the weight, above the floor
    weight.position.y = Y(1) + y; rope.position.y = Y(1) + (y + 0.5 + top) / 2; rope.scale.set(0.07, top - y - 0.5, 0.07);
  });
}
// A door with a round hole at the height of the eye, cut in strips, with a ring over their ends.
const EYE = 1.7, HOLE = 0.36;
function porthole(m, w) {
  const high = 3.1 - EYE - HOLE, low = EYE - HOLE, n = 10, step = (2 * HOLE) / n;
  m.box(0, 3.1 - high / 2, 0, w, high, 0.14, "#7f8a86").box(0, low / 2, 0, w, low, 0.14, "#7f8a86");
  for (let i = 0; i < n; i++) { const y = (i + 0.5) * step - HOLE, x = Math.sqrt(HOLE * HOLE - y * y) + 0.025, side = w / 2 - x; for (const e of [-1, 1]) m.box(e * (x + side / 2), EYE + y, 0, side, step, 0.14, "#7f8a86"); }
  for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8; m.box(Math.sin(a) * (HOLE + 0.03), EYE + Math.cos(a) * (HOLE + 0.03), 0, 0.18, 0.12, 0.2, "#5f6a66", -a); }
}
function machines() {
  tall();
  for (const o of doors) {
    const w = width(o) + 0.1, m = new Kit("Door " + o.name, "solid");
    const slides = o.name === "gate"; // it hangs inside the valve room, and goes along the wall
    const round = o.name.startsWith("float"); // those of the tank have a porthole
    if (slides) barred(m); else if (round) porthole(m, w); else m.box(0, 1.55, 0, w, 3.1, 0.14, "#7f8a86");
    // Two bars, on both sides of most of them, but not where there is a grid.
    const bars = o.name === "filters" ? [-0.0325, 0.105] : [0, 0.17];
    if (!slides && o.name !== "store") m.box(0, 0.5, bars[0], w * 0.86, 0.12, bars[1], "#5f6a66").box(0, 2.7, bars[0], w * 0.86, 0.12, bars[1], "#5f6a66");
    if (o.name === "outer" || o.name === "inner") for (const turn of [0, Math.PI]) m.at(new T.Matrix4().makeRotationY(turn)).text(String(L.HEAT[o.name === "outer" ? 0 : 1]), 0, 1.6, 0.13, PALE, 0.09);
    // On the side towards the gallery: three squares along the top and three down the left, with a cross at the right-hand end.
    if (o.name === "store") grid(m, new T.Matrix4().makeTranslation(0, 1.55, 0.07), [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2]], 2, [[2, 0], 5]);
    // On the side towards the upper drum, so only when it is shut: a zigzag at the bottom left, with a circle at its top and an upside-down T.
    if (o.name === "filters") grid(m, new T.Matrix4().makeTranslation(0, 1.55, 0.07), [[1, 1], [1, 2], [1, 3], [0, 3], [0, 4]], 4, [[1, 1], 1], [[1, 3], 2]);
    const mesh = add(m.mesh()), y = Y(o.l) + (o.l ? 0 : 0);
    mesh.position.set(o.x + (o.along === "x" ? o.offset : 0), y, o.z + (o.along === "z" ? o.offset : 0));
    if (o.along === "z") mesh.rotation.y = Math.PI / 2;
    if (slides) mesh.position.x += 0.26;
    const pane = round && add(glass([[0, EYE, 0, 2 * HOLE, 2 * HOLE, 0.03]])); if (pane) { pane.name = "Pane " + o.name; pane.userData.collision = "passable"; pane.quaternion.copy(mesh.quaternion); }
    const cond = o.name === "filters" ? () => s.hoisted : o.name === "store" ? () => s.store || "gh".includes(here ?? "-") : L.portals[o.name][2]; // that one also lets out somebody from before it was there
    let up = 0;
    moving.push((dt) => {
      let goal = cond(s) && !still(o) ? 1 : 0;
      // Nothing closes on anybody. The filters door need not look: its button is too far off for anybody to get under it in time.
      if (o.name !== "filters" && !goal && up > 0 && pose && Math.abs(pose.y - y) < 3 && Math.abs(pose.x - mesh.position.x) < (o.along === "x" ? w / 2 + 0.4 : 0.6) && Math.abs(pose.z - mesh.position.z) < (o.along === "z" ? w / 2 + 0.4 : 0.6)) goal = 1;
      up = Math.max(0, Math.min(1, up + Math.sign(goal - up) * Math.min(Math.abs(goal - up), dt / (slides ? 1.3 : 0.45))));
      if (slides) mesh.position.z = o.z + up * SLIDE; else mesh.position.y = y + up * 3.12;
      if (pane) pane.position.copy(mesh.position);
    });
  }
  // The float, and the water under it.
  const float = new Kit("Float", "solid");
  float.box(0, -0.2, 0, 17, 0.4, 17, "#8a6f4a");
  // Short of the walls, to clear what hangs on them, except at the doors.
  float.box(0, -0.2, 0, 17.6, 0.4, 3, "#8a6f4a").box(0, -0.2, 0, 3, 0.4, 17.6, "#8a6f4a");
  for (let i = 0; i < 12; i++) float.box(-7.7 + i * 1.4, 0.005, 0, 1.26, 0.03, 16.9, i % 2 ? "#9b7d55" : "#927550");
  at.float = add(float.mesh());
  at.water = add(piece("Water", 17.6, 1, 17, "#2a6f8f"));
  at.float.position.set(X(6), Y(1), X(6)); at.water.position.set(X(6), 1, X(6));
  // The car.
  const car = new Kit("Lift car", "solid");
  car.box(0, -0.15, 0, 5.3, 0.3, 5.3, "#5d6360").box(0, 3.3, 0, 5.3, 0.2, 5.3, "#c9ccc6").box(-2.55, 1.6, 0, 0.2, 3.2, 5.3, "#b9bdb6").box(0, 1.6, -2.55, 5.3, 3.2, 0.2, "#b9bdb6");
  // The south side has a square opening, through which the shaft goes by.
  { const w = WINDOW.size, low = WINDOW.y - w / 2, high = WINDOW.y + w / 2, side = (5.3 - w) / 2;
    for (const e of [-1, 1]) car.box((e * (w + side)) / 2, 1.6, 2.55, side, 3.2, 0.2, "#b9bdb6");
    car.box(0, low / 2, 2.55, w, low, 0.2, "#b9bdb6").box(0, (high + 3.2) / 2, 2.55, w, 3.2 - high, 0.2, "#b9bdb6"); }
  const panel = new T.Matrix4().makeRotationY(Math.PI / 2).setPosition(-2.42, 1.5, 0);
  car.at(panel).box(0, 0, 0, 0.9, 2.1, 0.06, DARK);
  for (let n = 0; n < 4; n++) car.box(0.18, -0.72 + n * 0.48, 0.05, 0.28, 0.28, 0.08, "#d08a1e").numeral(n, -0.2, -0.72 + n * 0.48, 0.26, PALE, 0.05);
  // Beside the buttons, a line with a mark for each floor and a dot that shows where the car is.
  car.box(0.8, 0, 0, 0.44, 2.1, 0.06, DARK).box(0.8, 0, 0.04, 0.05, 1.5, 0.03, PALE);
  for (let n = 0; n < 4; n++) car.box(0.8, -0.72 + n * 0.48, 0.04, 0.24, 0.04, 0.03, PALE);
  // Underneath, where only the pit can see it.
  plan(car, new T.Matrix4().makeBasis(new T.Vector3(0, 0, -1), new T.Vector3(1, 0, 0), new T.Vector3(0, -1, 0)).setPosition(0, -0.31, 0));
  at.car = add(car.mesh());
  at.dot = add(new Kit("Lift indicator").box(0, 0, 0, 0.2, 0.1, 0.05, "#e02a1c").box(0, 0, 0, 0.1, 0.2, 0.05, "#e02a1c").box(0, 0, 0, 0.16, 0.16, 0.05, "#e02a1c").mesh());
  at.dot.rotation.y = Math.PI / 2;
  at.panel = panel;
  at.car.position.set(X(2), Y(1), X(6));
  for (let n = 0; n < 4; n++) spots.push({ id: "car" + n, p: new T.Vector3(0.18, -0.72 + n * 0.48, 0.1).applyMatrix4(panel), size: 0.24, room: "C", car: true });
  // The drums share an axle.
  for (const [name, l, open] of [["Lower drum", 1, L.lower], ["Upper drum", 2, L.upper]]) {
    const wallKit = new Kit(name, "solid"), R = 2.72;
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16, side = Math.round(a / (Math.PI / 2)) % 4, off = Math.abs(a - Math.round(a / (Math.PI / 2)) * (Math.PI / 2));
      const gap = off < 0.45 && open({ drum: 0 }, side);
      wallKit.at(new T.Matrix4().makeRotationY(-a).setPosition(Math.sin(a) * R, 0, -Math.cos(a) * R));
      if (!gap) wallKit.box(0, 1.55, 0, 0.56, 3.1, 0.16, i % 2 ? "#79817c" : "#737b76");
      wallKit.box(0, 3.95, 0, 0.56, 1.7, 0.16, "#3d4441");
    }
    // The length of the east landing's circuit that crosses the face with the cross on it.
    if (l === 1) for (let i = -2; i <= 2; i++) { const a = (L.CROSS * Math.PI) / 2 + (i * Math.PI) / 16; wallKit.at(new T.Matrix4().makeRotationY(-a).setPosition(Math.sin(a) * R, 0, -Math.cos(a) * R)).box(0, 1.7, -0.12, 0.58, 0.11, 0.11, "#b8b09c"); }
    if (l === 1) for (let i = 0; i < 4; i++) wallKit.at(new T.Matrix4().makeRotationY(Math.PI - (i * Math.PI) / 2).setPosition(Math.sin((i * Math.PI) / 2) * 2.86, 3.85, -Math.cos((i * Math.PI) / 2) * 2.86)).box(0, 0, -0.02, 1.2, 1.2, 0.05, "#3d4441").art(shapes[L.FRIEZE[i]], 0, 0, 0.13, "#f2f2ea", 0.03);
    const m = add(wallKit.mesh());
    m.position.set(X(10), Y(l), X(6));
    (at.drums ??= []).push(m);
  }
  const post = new Kit("Post", "solid");
  post.box(0, 0.54, 0, 0.4, 1.08, 0.4, "#4a4f4c").box(0, 1.11, 0, 0.64, 0.1, 0.64, DARK).box(0, 1.185, 0, 0.46, 0.06, 0.46, STEEL);
  add(post.mesh()).position.set(X(10), Y(1), X(6));
  // Its button stays in for as long as the drums are turning.
  { const m = add(new Kit("Drum button").box(0, 0, 0, 0.32, 0.14, 0.32, "#d08a1e").mesh()), out = Y(1) + 1.25; m.position.set(X(10), out, X(6));
    moving.push((dt) => { m.position.y = near(steps.angle === steps.drum() ? out : out - 0.08, m.position.y, dt * 1.2); }); }
  spots.push({ id: "motor", p: new T.Vector3(X(10), Y(1) + 1.25, X(6)), size: 0.75, room: "D" });
  const axle = new Kit("Upper axle", "solid");
  axle.box(0, 2.8, 0, 0.5, 5.6, 0.5, "#4a4f4c");
  add(axle.mesh()).position.set(X(10), Y(2), X(6));
  // Gantry shutter, behind the middle window.
  at.shutter = add(new Kit("Shutter").box(0, 0, 0, 5.1, 4.1, 0.08, "#59615e").art(BOLT, 0, 0, 0.3, "#f0c419", 0.05).mesh());
  at.shutter.position.set(X(6), Y(2) + 2.9, X(7) + 2.7);
  steps.drum = total("drum", () => s.drum, 4); steps.angle = s.drum; steps.float = Y(s.level); steps.car = rest(s.lift); steps.shutter = 0;
}
const near = (goal, v, most) => (Math.abs(goal - v) <= most ? goal : v + Math.sign(goal - v) * most);
// A door to something that moves waits until it has stopped.
const still = (o) => (o.name.startsWith("float") ? steps.float !== Y(s.level) : o.name.startsWith("car") ? steps.car !== rest(s.lift) : false);
function finish(dt) {
  const was = steps.float;
  steps.float = near(Y(s.level), steps.float, dt > 100 ? 99 : Math.min(0.36, 2.4 * dt)); // slow enough to watch
  flow(dt, s, steps.float, steps.float < was && dt < 100);
  // Two updates may reach the visitor at once, and a step is 0.74 m at most. The car waits for anybody off its floor.
  const aboard = pose && Math.abs(pose.x - X(2)) < 3 && Math.abs(pose.z - X(6)) < 3 && pose.y > steps.car - 1 && pose.y < steps.car + 3;
  if (dt > 100 || !aboard || (pose.grounded && Math.abs(pose.y - steps.car) < 0.5)) steps.car = near(rest(s.lift), steps.car, dt > 100 ? 99 : Math.min(0.36, 8 * dt));
  steps.angle = near(steps.drum(), steps.angle, dt > 100 ? 99 : dt * 1.6);
  steps.shutter = near(holding ? 1 : 0, steps.shutter, dt * 1.1);
  at.float.position.y = steps.float;
  const depth = Math.max(0.05, steps.float - 0.55);
  at.water.scale.y = depth; at.water.position.y = 0.1 + depth / 2;
  at.car.position.y = steps.car;
  at.dot.position.set(0.8, -0.72 + ((steps.car - Y(0)) / (Y(1) - Y(0))) * 0.48, 0.09).applyMatrix4(at.panel).add(at.car.position);
  for (const d of at.drums) d.rotation.y = (-steps.angle * Math.PI) / 2;
  at.shutter.position.y = Y(2) + 2.9 + steps.shutter * 4.1;
  burn(dt, s);
  sift(dt, s);
  whirr(dt, s);
  if (dt < 100) run(dt, s.taps);
  for (const f of moving) f(dt);
  for (const m of at.lamps) { const on = m.userData.on(); m.material.color.setRGB(...ink(on ? GREEN : RED)); m.scale.set(on ? 0.1 : 0.26, on ? 0.26 : 0.1, 0.05); }
  cage.move(s, dt);
  if (ceremony.part(dt) && dt < 100) say("Polite applause.", 5);
}
// How many squares are lit in the middle row of the empty grid: one more every half second, then all out, on, and out.
function sweeping() {
  if (swept === null) return 0;
  const t = (clock - swept) / 0.5;
  if (t >= 6.5) swept = null;
  return t < 5 ? Math.floor(t) + 1 : t >= 5.5 && t < 6.5 ? 5 : 0;
}
// Which of the lights is on, if any. Undefined when it has finished showing them.
function shining() {
  if (began === null) return;
  const t = (clock - began) / BEAT - 0.7;
  if (t >= L.RUN) return void (began = null);
  return t >= 0 && t % 1 < 0.72 ? L.lights(s.shown)[Math.floor(t)] : null;
}
const riding = () => (here === "C" && steps.car !== rest(s.lift)) || (here === "D" && steps.angle !== steps.drum());
export function update(t, dt) { finish(dt); }
export function onClick(x, y, z) { clicks.push([x, y, z]); }
const say = (text, time = 3) => { note = text; until = clock + time; };
// What would be pressed at a point.
function nearest(x, y, z) {
  let best = null, least = 1;
  for (const c of spots) {
    if (c.room !== here) continue;
    const p = c.car ? [c.p.x + X(2), c.p.y + steps.car, c.p.z + X(6)] : c.p.toArray(), d = Math.hypot(x - p[0], y - p[1], z - p[2]) / c.size;
    if (d < least && Math.hypot(pose.x - p[0], pose.y + 1.72 - p[1], pose.z - p[2]) < (c.reach ?? 3.6)) { least = d; best = c; }
  }
  return best;
}
// Whether what is there can be held in.
export const holds = (x, y, z) => !!pose && nearest(x, y, z)?.id === "board";
function press([x, y, z]) {
  const best = nearest(x, y, z);
  if (!best || riding()) return;
  if (best.id.startsWith("key")) return key(best.id.slice(3));
  if (best.id.startsWith("car") && (!pose.grounded || Math.max(Math.abs(pose.x - X(2)), Math.abs(pose.z - X(6))) > 2.2)) return;
  if (best.id === "motor" && Math.hypot(pose.x - X(10), pose.z - X(6)) > 2) return say("Stand clear of the wall.");
  if (inDoorway[best.id]?.()) return say("Stand clear of the sheet.");
  // The valve room's lock takes no notice of anything until it has shown all its lights.
  const tile = best.id.startsWith("tile");
  if (best.id.startsWith("cage")) { cage.push(+best.id.slice(4)); return void L.controls[best.id][1](s); }
  if (best.id.startsWith("peep")) cage.tap(+best.id.slice(4));
  if (best.id === "unveil") return void ceremony.draw();
  if (best.id === "board") { pushed = clock; pushing = true; return; }
  if (best.id === "sweep") { if (swept === null) swept = clock; return; }
  if ((tile || best.id === "watch") && shining() !== undefined) return;
  if (tile && !s.gate && L.linked(s)) touched = { n: +best.id.slice(4), until: clock + 0.3 };
  const no = L.controls[best.id][1](s);
  until = 0; // whatever was said about the last thing no longer applies
  if (no) say(no);
  else if (best.id === "watch") began = clock;
  else if (best.id === "cover") say("Cover released.", 5);
  else if (best.id.startsWith("ring") && s.gen2) say("Generator 2 running.", 5);
  else if (best.id.startsWith("digit") && s.standby) say("Generator 3 running.", 5);
  else if (best.id.startsWith("digit")) say(s.code.padEnd(3, "_").split("").join(" "));
}
function key(ch) {
  typed = (typed.length >= LENGTH ? "" : typed) + ch;
  if (typed.length < LENGTH) return;
  const back = open(typed);
  if (!back) return say("Not a record of this works.", 5);
  ceremony.shut();
  s = back; began = swept = null; pushed = -1; pushing = false;
  typed = "";
  say("Restored.", 5);
}
const spaced = (c) => [c.slice(0, 4), c.slice(4)].filter(Boolean).join(" ");
export function play(p, dt) {
  clock += dt;
  pose = p;
  here = whereabouts(p.x, p.y, p.z, s.lift);
  if (here === "P" && Math.abs(p.x - X(2)) < 3 && Math.abs(p.y - steps.car) < 0.6) here = "C";
  // Nor behind a sheet, where nobody can now get to: in places from before there were any, or when they could be slipped past.
  if (loaded) {
    loaded = false;
    if (here === "E" && s.caged && !s.north && cage.behind(p)) { s.caged = false; s.presses = []; }
    if (here === "Q" && !L.upper(s, 1) && !s.hoisted && !s.tall) s.tall = true;
  }
  if (here === "K" && !s.gate) s.gate = true; // in a place kept from before there was a door, nobody is shut in
  cage.spring(s, p);
  for (const c of clicks.splice(0)) press(c);
  // Every plate on the way counts, however far apart two updates were.
  if (here !== "R" || s.baths) { trail = []; last = null; }
  else {
    const from = last ?? p, n = Math.ceil(Math.hypot(p.x - from.x, p.z - from.z) / 0.15) || 1;
    for (let i = 1; i <= n && !s.baths; i++) { const plate = plateUnder(from.x + ((p.x - from.x) * i) / n, from.z + ((p.z - from.z) * i) / n); if (plate !== undefined) trail = L.tread(trail, plate); if (L.arrived(trail)) s.baths = true; }
    last = { x: p.x, z: p.z };
  }
  const out = { walk: !riding() };
  // A press is over once let go, or out of reach. Matrix does not say when one is let go, so there it is held in with a key.
  const knob = spots.find((c) => c.id === "board").p, by = here === "N" && Math.hypot(p.x - knob.x, p.y + 1.72 - knob.y, p.z - knob.z) < 3.6, asked = !alone && by && p.held.includes("Hold button");
  if (asked && !pushing) pushed = clock;
  pushing = by && (asked || (pushing && !!p.pressing));
  if (!alone && by) out.actions = ["Hold button"];
  holding = here === "N" && p.grounded && Math.max(Math.abs(p.x - X(6)), Math.abs(p.z - X(9))) < TREAD / 2 + 0.1;
  if (holding && steps.shutter === 1 && !s.armed) L.controls.shutter[1](s);
  if (s.taps && line()) out.status = line();
  else if (clock < until) out.status = note;
  else if (here === "H" && Math.hypot(p.x - (X(5) - 3), p.z - X(13)) < 3.2) out.status = typed ? `Restoring: ${spaced(typed)}` : `Record: ${spaced(save(s))}`;
  return out;
}
// For the stand-alone version: a colour over everything.
export const tint = () => cage.red();
// For the stand-alone version: how everything stands, once nothing is moving, and putting it back.
export const keep = () => (steps.float === Y(s.level) && steps.car === rest(s.lift) && steps.angle === steps.drum() ? JSON.stringify(s) : null);
export function put(text) {
  const kept = JSON.parse(text);
  // From when the cupboard door's wheels had four symbols each and opened it by themselves.
  if (!("cupboard" in kept) && kept.shapes) { kept.cupboard = kept.shapes.every((k, side) => k === L.FRIEZE[(side - L.PLATE + 4) % 4]); kept.shapes = kept.cupboard ? [...L.SHAPES] : L.fresh().shapes; }
  // And from before that lock had its present wheels.
  if (kept.cupboard) kept.shapes = [...L.SHAPES]; else if (kept.shapes?.some((n, i) => n >= L.WHEELS[i].length)) kept.shapes = L.fresh().shapes;
  // And from before the valve room had a door.
  if (kept.meters) kept.gate = true;
  // The combination of the five screens may have been another one, and there was once one more symbol.
  if (kept.signs?.some((n) => n >= L.KINDS)) kept.signs = L.fresh().signs;
  if (kept.store) { kept.signs = L.STORE.map((v) => v[0]); kept.tints = L.STORE.map((v) => v[1]); }
  // And from when the boiler lit itself.
  if (!("fired" in kept)) kept.fired = !!kept.gas && !!kept.heat && L.tuned(kept);
  // And from when the drawing in the office uncovered itself.
  if (!("drawn" in kept)) kept.drawn = kept.drains === L.DRAINS;
  // And from when the door by the filters went down to the floor below.
  if (kept.sunk) kept.hoisted = true; delete kept.sunk;
  loaded = true;
  s = { ...L.fresh(), ...kept }; pose = null; holding = false; typed = ""; began = swept = null; pushed = -1; pushing = false; steps.drum(); finish(1e3);
}
