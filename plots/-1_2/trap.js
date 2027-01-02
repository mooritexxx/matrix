// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// The chamber on the drums' axle, in the cellar. The first time anybody is properly inside, a portcullis comes up out of the
// floor in each of its four arches, and, except in Matrix, everything turns red. The way out is to keep still.
// Afterwards the north gate stays up, and the buttons open it. SPOILERS.
import * as T from "three";
import { circle } from "./circles.js";
import { CAGE, CAGED } from "./logic.js";
import { PEEP, X, Y } from "./map.js";
import { hang, ink, Kit, piece, wall } from "./parts.js";
const HIGH = 4.68, WIDE = 2.5, IRON = "#3b403e", RAIL = "#4d5350", STEEL = "#6c7370";
// The palette, in the order of PALETTE in logic.js.
const INKS = ["#d01818", "#f26a00", "#f7e01a", "#1f9a35", "#1f55d8", "#8a2fc0", "#ffffff", "#000000"];
const OFF = "#4c5250"; // the screen with nothing on it: dark, but not so dark that black would not show
const UP = 0.16, DOWN = 0.33, SHAKE = 0.35; // seconds to come up, to drop, and to rattle for
const STILL = 15, PAUSE = 1; // how long the visitor has to keep still, and how much of that goes by before anything shows
const SLIP = 0.02; // looking round counts as moving, but for about a degree, in case the mouse is knocked
const x0 = X(10), y0 = Y(0), z0 = X(6);
const gates = [], buttons = [], pair = [];
const LIT = 0.5; // how long each colour is on the screen for
let segment = null, showing = null; // the part of the screen that is lit, and how long the order has been running
const SLIDE = 1.1; // how long the shutter over the window takes
const blind = { m: null, v: 0, y: 0, rise: 0 };
let tinted = false, trapped = false, quiet = 0, was = null, shaken = 0, wrong = 0; // how long nobody has moved, and how much rattling is left
export function trap(add, k, spot, alone) {
  tinted = alone; buttons.length = gates.length = pair.length = 0;
  const round = (side) => new T.Matrix4().makeRotationY((-side * Math.PI) / 2).multiply(new T.Matrix4().makeTranslation(0, 0, -3)), along = [-5, -3, -1, 1, 3, 5].map((n) => n * 0.215);
  // The one to the north goes by itself, and the other three together, in as few parts as will do, as Matrix only allows so many.
  for (const [name, sides] of [["north", [0]], ["others", [1, 2, 3]]]) {
    const put = (q, draw) => { for (const side of sides) draw(q.at(round(side))); const m = add(q.mesh()); m.position.set(x0, y0, z0); return m; };
    const gate = { north: name === "north", v: 0, rails: [] };
    gate.bars = put(new Kit("Gate bars " + name), (q) => { for (const x of along) q.box(x, 0.5, 0, 0.15, 1, 0.15, IRON); });
    // Nothing may be under the ground in Matrix, so what is still down there is not shown, and the bars are cut off at the floor.
    for (const at of [1.1, 2.6, 4.1]) gate.rails.push({ at, m: put(new Kit(`Gate rail ${name} ${at}`), (q) => { q.box(0, 0, 0, WIDE, 0.2, 0.2, RAIL); if (at > 4) for (const x of along) q.box(x, 0.32, 0, 0.15, 0.46, 0.15, IRON).box(x, 0.52, 0, 0.08, 0.12, 0.08, RAIL); }) });
    // Something solid but unseen is there at once, so that nobody gets out over the top on its way up.
    gate.barrier = put(new Kit("Gate barrier " + name, "solid"), (q) => q.box(0, HIGH / 2, 0, WIDE, HIGH, 0.3, IRON));
    Object.assign(gate.barrier.material, { transparent: true, opacity: 0, depthWrite: false });
    gates.push(gate);
  }
  for (let side = 0; side < 4; side++) {
    k.at(new T.Matrix4().setPosition(x0, y0, z0).multiply(round(side))).box(0, 0.012, 0, WIDE, 0.02, 0.26, "#1f2221"); // the slot
    // A button on each side of every arch. Once the trap is over they are the north gate's lock, and their surrounds light up.
    for (const way of [-1, 1]) {
      const f = wall(0, 10, 6, side, way * 2.05, 1.45), m = add(hang(piece(`Cage button ${buttons.length}`, 0.34, 0.34, 0.12, "#d08a1e"), f.clone().multiply(new T.Matrix4().makeTranslation(0, 0, 0.12))));
      k.at(f).box(0, 0, 0, 0.84, 0.84, 0.08, "#2b2e2d");
      const ring = add(hang(piece(`Cage surround ${buttons.length}`, 0.64, 0.64, 0.06, STEEL), f.clone().multiply(new T.Matrix4().makeTranslation(0, 0, 0.05))));
      spot("cage" + buttons.length, f, 0, 0, 0.3);
      buttons.push({ m, ring, out: m.position.clone(), inward: new T.Vector3(0, 0, -0.08).applyQuaternion(m.quaternion), left: 0 });
    }
  }
  // The window from the east side into the part behind the north gate, and a screen on the wall opposite it.
  const { c, r, y, wide, high } = PEEP, edge = 0.14;
  // Each side of the frame is one piece, right through the wall and a little inside the opening, so that the wall's own edges, which are of two colours, do not show.
  k.at(wall(0, c, r, 0, 0, y, 0)); for (const e of [1, -1]) k.box(0, e * (high / 2 + edge / 2 - 0.02), 0, wide + 2 * edge - 0.04, edge, 0.44, STEEL).box(e * (wide / 2 + edge / 2 - 0.02), 0, 0, edge, high - 0.04, 0.44, STEEL);
  k.at(wall(0, c, r - 1, 0, 0, y)).box(0, 0, 0, 2.6, 2.6, 0.1, "#1f2423").box(0, 0, 0.05, 2.4, 2.4, 0.06, "#8b918e").box(0, 0, 0.06, 2.2, 2.2, 0.06, OFF);
  // The screen is a plan of the chamber, north up, cut in eight by a cross and a diagonal one, so that each part is where its button is. One triangle does for all of them, turned and mirrored.
  const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(new Float32Array([0, 0, 0, 1.1, 1.1, 0, 0, 1.1, 0]), 3));
  segment = add(hang(new T.Mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide })), wall(0, c, r - 1, 0, 0, y, 0.27))); segment.name = "Screen segment"; segment.userData.collision = "passable"; segment.visible = false; showing = null;
  // The shutter in the window, which goes straight up into the wall, through a slot. Its edges go a little way into the wall, and it is thin enough to be quite hidden in there, with what is on the back of it.
  k.at(wall(0, c, r, 0, 0, y + high / 2 - 0.02, 0)).box(0, 0, 0, wide - 0.04, 0.012, 0.25, "#1f2221");
  const tall = high, q = new Kit("Window shutter").box(0, -tall / 2 - 0.01, 0, wide + 0.04, tall + 0.02, 0.05, "#7f8a86");
  for (let n = 0; n < 5; n++) q.box(0, -tall * (n + 0.5) / 5, 0.03, wide, 0.05, 0.05, "#5f6a66").box(0, -tall * (n + 0.5) / 5, -0.03, wide, 0.05, 0.05, "#5f6a66");
  // On the back of it, one of the clues to generator 2, which can only be seen from in there, with the shutter down.
  circle(q, new T.Matrix4().makeRotationY(Math.PI).setPosition(0, -tall / 2, -0.07), 4, 0.68);
  blind.m = add(hang(q.mesh(), wall(0, c, r, 0, 0, y + tall / 2, 0))); blind.y = blind.m.position.y; blind.rise = high + 0.03;
  // Two buttons to the left of the window, one above the other, each on its own plate, and together as tall as its frame.
  const f = wall(0, c, r, 0, -1.5, y); const plate = 0.66, up = high / 2 + edge - 0.02 - plate / 2; k.at(f);
  for (const e of [1, -1]) {
    const by = f.clone().multiply(new T.Matrix4().makeTranslation(0, e * up, 0.12)), m = add(hang(piece("Window button " + pair.length, 0.28, 0.28, 0.12, "#d08a1e"), by));
    k.box(0, e * up, 0, plate, plate, 0.08, "#2b2e2d").box(0, e * up, 0.05, 0.46, 0.46, 0.06, STEEL); spot("peep" + pair.length, f, 0, e * up, 0.32);
    pair.push({ m, out: m.position.clone(), inward: new T.Vector3(0, 0, -0.08).applyQuaternion(m.quaternion), left: 0 });
  }
  k.at(null);
  show();
}
function show(s) {
  // A press makes them rattle, downwards, as there is no room above.
  const shake = shaken > 0 && trapped ? Math.abs(Math.sin(shaken * 45)) * 0.16 * (shaken / SHAKE) : 0;
  for (const { bars, rails, barrier, v } of gates) {
    const gone = (1 - v) * HIGH + shake;
    barrier.visible = v > 0; bars.visible = gone < 4.1; bars.scale.y = Math.max(0.01, 4.1 - gone);
    // They go on down into the floor, which is half a metre deep, until nothing shows. The spikes are longer than that, so at the last they get shorter instead.
    for (const { m, at } of rails) { const y = at - gone, top = at > 4 ? 0.58 : 0.1, squash = Math.min(1, (y + top + 0.48) / (top + 0.1)); m.visible = y + top > 0.02; m.scale.y = Math.max(0.1, squash); m.position.y = y0 + (squash < 1 ? 0.1 * m.scale.y - 0.48 : y); }
  }
  const dark = wrong > 0.5 && wrong < 0.8; // all of them, once
  buttons.forEach((b, n) => { const on = !!s && s.presses.includes(n); b.m.position.copy(b.out); if (b.left > 0 || on) b.m.position.add(b.inward); b.ring.material.color.setRGB(...ink(on && !dark ? INKS[CAGED[n]] : STEEL)); });
}
// Called with where the visitor is, every moment. That it has shut is part of the state, so that going away and coming back is no way out.
export function spring(s, p) {
  const still = was && p.grounded !== false && !p.moveX && !p.moveZ && Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z) < 0.01
    && Math.cos(p.yaw - was.yaw) > Math.cos(SLIP) && Math.abs(p.pitch - was.pitch) < SLIP;
  // Measured from where they stopped, so that turning slowly is no way round it.
  if (!still) { quiet = 0; was = { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch }; }
  if (s.trapped || s.caged || p.y > y0 + 3 || Math.max(Math.abs(p.x - x0), Math.abs(p.z - z0)) > 2.1) return;
  s.trapped = true; for (const g of gates) g.barrier.visible = true;
}
// The room beyond the north gate has no other way out, so nobody can be there while it is shut, but for places from when that gate went down with the rest. There the trap is set again.
export const behind = (p) => p.y < y0 + 3 && p.z > z0 - 9 && p.z < z0 - 2.8 && p.x > x0 - 3 && p.x < x0 + 15;
// Until the trap is over the buttons do nothing, but that is movement too.
export function push(n) { buttons[n].left = 0.25; shaken = SHAKE; quiet = 0; }
export function tap(n) { pair[n].left = 0.25; if (n === 1) showing ??= 0; }
// The order of the gate's buttons, one at a time. The button stays in until it has finished.
function screen(began, dt) {
  if (began) showing = null;
  const step = showing === null ? CAGE.length : Math.floor(showing / LIT); segment.visible = step < CAGE.length;
  if (step === CAGE.length) { showing = null; return; }
  const n = CAGE[step], odd = n % 2 === 0; // button 1 is just to the right of north, and they go clockwise
  segment.material.color.setRGB(...ink(INKS[CAGED[n]])); segment.scale.set(odd ? -1 : 1, 1, 1); segment.rotation.set(0, 0, (-Math.floor(n / 2) * Math.PI) / 2);
  pair[1].left = Math.max(pair[1].left, 0.01); showing += dt;
}
export function move(s, dt) {
  const began = dt > 100; // everything to its place at once
  screen(began, dt);
  // Its button stays in while it is moving.
  const up = s.peep ? 1 : 0; blind.v = began ? up : blind.v < up ? Math.min(up, blind.v + dt / SLIDE) : Math.max(up, blind.v - dt / SLIDE); blind.m.position.y = blind.y + blind.v * blind.rise; if (blind.v !== up) pair[0].left = Math.max(pair[0].left, 0.01);
  for (const b of pair) { b.m.position.copy(b.out); if (b.left > 0) b.m.position.add(b.inward); b.left = began ? 0 : Math.max(0, b.left - dt); }
  if (began || !s.trapped) quiet = 0; else quiet += dt;
  if (s.trapped && quiet >= STILL) { s.trapped = false; s.caged = true; }
  // In Matrix there is no colour to fade, so there the gates sink instead.
  const sunk = !s.trapped ? 0 : tinted ? 1 : 1 - faded();
  for (const g of gates) { const goal = g.north ? +(s.trapped || (s.caged && !s.north)) : sunk; g.v = g.v < goal ? Math.min(goal, g.v + dt / UP) : Math.max(goal, g.v - dt / DOWN); }
  // All eight pressed, in the wrong order: a moment, one flash, and all out again.
  if (s.presses.length === CAGE.length && !s.north) { wrong += began ? 99 : dt; if (wrong > 1.15) s.presses = []; }
  if (s.presses.length < CAGE.length) wrong = 0;
  shaken = began ? 0 : Math.max(0, shaken - dt);
  for (const b of buttons) b.left = began ? 0 : Math.max(0, b.left - dt);
  trapped = s.trapped;
  show(s);
}
const faded = () => Math.max(0, Math.min(1, (quiet - PAUSE) / (STILL - PAUSE)));
// Everything is red until they drop, and less so the longer the visitor has kept still.
const mix = (from) => Math.round(from + (255 - from) * faded()).toString(16).padStart(2, "0");
export const red = () => (trapped ? `#ff${mix(0x44)}${mix(0x38)}` : null);
