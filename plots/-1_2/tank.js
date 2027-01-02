// District Waterworks. Copyright (c) 2027 Honk. All rights reserved: see index.js.
// What fills the tank and what empties it.
import * as T from "three";
import { ink, Kit, piece, wall } from "./parts.js";
import { X, Y } from "./map.js";
import { run as cable } from "./heat.js";
const DARK = "#2b2e2d", STEEL = "#6c7370", STONE = "#b7b5a8", BLACK = "#0f1312", FOAM = "#cfe9ef", WATER = "#5fa9c4";
const at = { gates: [], flows: [] };
let turn = 0, slide = 0, clock = 0;
// A small picture of the tank, with a mark at the height of the outlet.
export function picture(k, frame, level) {
  k.at(frame).box(0, 0, -0.02, 1.2, 1.2, 0.06, "#efece0");
  k.box(-0.45, 0, 0.02, 0.06, 1, 0.03, DARK).box(0.45, 0, 0.02, 0.06, 1, 0.03, DARK).box(0, -0.47, 0.02, 0.96, 0.06, 0.03, DARK).box(0.5, (level - 1) * 0.38, 0.03, 0.3, 0.1, 0.03, "#2f63b8");
}
// Fades a colour towards black: 0 is as it is, and 1 is dark.
const NIGHT = new T.Color("#070909"), fade = (hex, t) => "#" + new T.Color(hex).lerp(NIGHT, t).getHexString();
const DEEP = 6, dusk = (z) => Math.min(1, (z / DEEP) ** 0.6 * 1.02); // how dark it is that far in
// Behind the bars, a real tunnel, which gets darker until nothing can be seen; and the water that runs away down it.
function tunnel(add, frame, name, w, h, level) {
  const q = new Kit("Outlet " + name, "solid").at(frame), N = 16, long = DEEP / N, flow = new Kit("Flow " + name), wet = 0.2;
  for (const e of [-1, 1]) q.box(e * (w / 2 + 0.125), 0.075, 0, 0.25, h + 0.35, 0.06, STONE); // not below the ground, which Matrix does not allow
  q.box(0, h / 2 + 0.125, 0, w, 0.25, 0.06, STONE).box(0, -h / 2 - 0.05, 0, w, 0.1, 0.06, STONE);
  for (let i = 0; i < Math.round(w / 0.3); i++) q.box(-w / 2 + 0.15 + i * 0.3, 0, 0.08, 0.06, h, 0.04, STEEL);
  q.box(0, 0, 0.08, w, 0.06, 0.05, STEEL);
  for (let i = 0; i < N; i++) {
    const z = -0.03 - (i + 0.5) * long, color = fade("#98a09a", dusk(-z));
    for (const e of [-1, 1]) q.box(e * (w / 2 + 0.05), 0.04, z, 0.1, h + 0.12, long, color);
    q.box(0, h / 2 + 0.05, z, w, 0.1, long, color).box(0, -h / 2 - 0.01, z, w, 0.02, long, color); // a thin floor: under one of them is a ceiling
    flow.box(0, (wet - h) / 2, z, w - 0.05, wet, long, fade(WATER, dusk(-z)));
  }
  q.box(0, 0, -DEEP - 0.08, w + 0.2, h + 0.04, 0.1, fade(STONE, 1));
  flow.box(0, (wet - h) / 2, 0.17, w - 0.05, wet, 0.4, WATER); // out from under the float
  add(q.mesh());
  const f = add(flow.mesh()); frame.decompose(f.position, f.quaternion, new T.Vector3());
  const drift = Array.from({ length: 8 }, (_, i) => { const mesh = add(piece(`Drift ${name} ${i}`, 0.12, 0.02, 0.5, FOAM)); mesh.quaternion.copy(f.quaternion); return { mesh, x: -w / 2 + 0.25 + ((i * 0.83) % (w - 0.5)), from: i / 8 }; });
  at.flows.push({ mesh: f, level, home: f.position.clone(), along: new T.Vector3(), drift, place: (x, z) => new T.Vector3(x, wet - h / 2, z).applyMatrix4(frame) });
}
// The overflow: behind its bars a short ledge, and then a pipe straight down. On the other side of the wall, in the filters room, a low housing covers it.
function downpipe(add, frame, name, w, h, level) {
  const q = new Kit("Outlet " + name, "solid").at(frame), flow = new Kit("Flow " + name), wet = 0.2, back = -0.95, lip = -0.12, IN = "#98a09a", OUT = "#8a9490", N = 12, deep = 3;
  for (const e of [-1, 1]) q.box(e * (w / 2 + 0.1), 0.05, 0, 0.2, h + 0.3, 0.06, STONE);
  q.box(0, h / 2 + 0.1, 0, w, 0.2, 0.06, STONE).box(0, -h / 2 - 0.05, 0, w, 0.1, 0.06, STONE);
  for (let i = 0; i < Math.round(w / 0.3); i++) q.box(-w / 2 + 0.15 + i * 0.3, 0, 0.08, 0.06, h, 0.04, STEEL);
  q.box(0, 0, 0.08, w, 0.06, 0.05, STEEL);
  const mid = (back - 0.03) / 2, long = -0.03 - back;
  for (const e of [-1, 1]) q.box(e * (w / 2 + 0.025), 0, mid, 0.05, h, long, fade(IN, 0.3));
  q.box(0, h / 2 + 0.02, mid, w + 0.1, 0.04, long, fade(IN, 0.45)).box(0, 0, back - 0.02, w + 0.1, h, 0.04, fade(IN, 0.4));
  q.box(0, -h / 2 - 0.03, (lip - 0.03) / 2, w, 0.06, -0.03 - lip, fade(IN, 0.25)); // the ledge
  // The pipe, darker the further down.
  for (let i = 0; i < N; i++) {
    const y = -h / 2 - (i + 0.5) * (deep / N), c = fade(IN, Math.min(1, 0.72 + 0.5 * ((i + 0.5) / N))), z = (lip + back) / 2, d = lip - back;
    for (const e of [-1, 1]) q.box(e * (w / 2 + 0.025), y, z, 0.05, deep / N, d + 0.08, c).box(0, y, z + e * (d / 2 + 0.02), w, deep / N, 0.04, c);
  }
  q.box(0, -h / 2 - deep, (lip + back) / 2, w + 0.1, 0.05, lip - back + 0.08, fade(IN, 1));
  // The housing, on the filters room's floor, which is a little above the ledge. The wall is behind its first few centimetres.
  const floor = Y(level) - new T.Vector3().setFromMatrixPosition(frame).y, top = h / 2 + 0.1, tall = top - floor, y = (top + floor) / 2, near = -0.31, far = back - 0.12;
  for (const e of [-1, 1]) q.box(e * (w / 2 + 0.1), y, (near + far) / 2, 0.1, tall, near - far, OUT);
  q.box(0, y, far + 0.03, w + 0.3, tall, 0.06, OUT).box(0, top + 0.03, (near + far) / 2 - 0.02, w + 0.4, 0.06, near - far + 0.1, "#6d7773");
  for (const e of [-1, 1]) q.box(e * (w / 2 - 0.1), y, far - 0.015, 0.07, 0.07, 0.03, "#6d7773");
  add(q.mesh());
  // Along the ledge, over the edge, and down.
  const wide = w - 0.05, bottom = -h / 2;
  flow.box(0, bottom + wet / 2, 0.135, wide, wet, 0.47, WATER);
  const curl = (z) => bottom + wet - 5 * Math.max(0, lip + 0.04 - z) ** 2; // the top of the water, that far back
  for (let i = 0; i < 9; i++) { const z = lip + 0.02 - (i + 0.5) * 0.05, top = curl(z); flow.box(0, top - 0.45, z, wide, 0.9, 0.05, fade(WATER, Math.min(1, 0.04 + i * 0.09))); }
  const f = add(flow.mesh()); frame.decompose(f.position, f.quaternion, new T.Vector3());
  const drift = Array.from({ length: 5 }, (_, i) => { const mesh = add(piece(`Drift ${name} ${i}`, 0.09, 0.02, 0.2, FOAM)); mesh.quaternion.copy(f.quaternion); return { mesh, x: -w / 2 + 0.2 + ((i * 0.47) % (w - 0.4)), from: i / 5 }; });
  at.flows.push({ mesh: f, level, home: f.position.clone(), along: new T.Vector3(), drift, deep: 1.1, place: (x, z) => new T.Vector3(x, curl(z + 0.55) + 0.02, z + 0.55).applyMatrix4(frame) });
}
// An opening behind bars, with or without a gate in front.
function sluice(add, k, lamp, shift, name, frame, w, h, open, level, side = 1, deep = false) {
  if (deep) (open ? tunnel : downpipe)(add, frame, name, w, h, level); else {
  k.at(frame).box(0, 0, 0, w + 0.5, h + 0.5, 0.06, STONE).box(0, 0, 0.03, w, h, 0.04, BLACK);
  for (let i = 0; i < Math.round(w / 0.3); i++) k.box(-w / 2 + 0.15 + i * 0.3, 0, 0.08, 0.06, h, 0.04, STEEL);
  k.box(0, 0, 0.08, w, 0.06, 0.05, STEEL);
  const flow = new Kit("Flow " + name);
  flow.box(0, -h / 2 + 0.26, 0, w - 0.04, 0.5, 0.02, WATER);
  for (let i = 0; i < 9; i++) flow.box(-w / 2 + 0.2 + ((i * 0.53) % (w - 0.4)), -h / 2 + 0.08 + (i % 4) * 0.13, 0.012, 0.3, 0.04, 0.01, FOAM);
  const f = add(flow.mesh());
  shift(frame, 0, 0, 0.055).decompose(f.position, f.quaternion, new T.Vector3());
  at.flows.push({ mesh: f, level, home: f.position.clone(), along: new T.Vector3(1, 0, 0).transformDirection(frame) });
  }
  if (!open) return;
  // Rails up to where the gate goes when it is open.
  for (const way of [-1, 1]) k.at(frame).box(way * (w / 2 + 0.1), h / 2 + 0.1, 0.1, 0.12, h * 2 + 0.3, 0.14, DARK);
  k.box(0, h * 1.5 + 0.3, 0.1, w + 0.32, 0.12, 0.14, DARK);
  const gate = new Kit("Gate " + name);
  gate.box(0, deep ? 0.06 : 0, 0, w, h + (deep ? 0.12 : 0), 0.05, "#8f4a2c").box(0, h * 0.3, 0.02, w, 0.1, 0.06, "#6d3520").box(0, -h * 0.3, 0.02, w, 0.1, 0.06, "#6d3520").box(0, 0, 0.02, 0.12, h, 0.06, "#6d3520");
  const g = add(gate.mesh());
  frame.decompose(g.position, g.quaternion, new T.Vector3());
  const base = shift(frame, 0, 0, 0.14), y = new T.Vector3().setFromMatrixPosition(base);
  at.gates.push({ mesh: g, open, base: y, rise: h + 0.05, v: null });
  k.at(shift(frame, side * (w / 2 + 0.95), deep ? 1.65 : 0.75, 0.02)).box(0, 0, 0, 0.5, 0.4, 0.06, DARK);
  lamp("sluice " + name, shift(frame, side * (w / 2 + 0.95), deep ? 1.65 : 0.75, 0.02), 0, 0, open);
}
// Bubbles up the four sides of the water, a little lighter than it is, as it is seen only from the side. Each shoal is one object, scattered round all four, and rises at its own pace.
const SHOALS = 14, HIGH = 12.6, SPREAD = 0.6;
function bubbles(add) {
  const some = (n) => { const v = Math.sin(n * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); }; // the same every time
  at.shoals = Array.from({ length: SHOALS }, (_, i) => {
    const q = new Kit("Bubbles " + i);
    for (let n = 0; n < 32; n++) {
      const id = i * 100 + n, size = 0.045 + 0.09 * some(id) ** 2, along = (some(id + 0.3) - 0.5) * 16.6, y = some(id + 0.6) * SPREAD, out = n & 1 ? 1 : -1, tint = some(id + 0.8) < 0.3 ? "#5a9ab6" : "#3d819f";
      n & 2 ? q.box(out * 8.8, y, along, 0.03, size, size, tint) : q.box(along, y, out * 8.5, size, size, 0.03, tint);
    }
    const mesh = add(q.mesh()); mesh.position.set(X(6), 0, X(6));
    return { mesh, from: (i / SHOALS) * HIGH, pace: 0.35 + 0.3 * some(i + 0.5) };
  });
}
export function plant(add, k, lamp, shift, state) {
  bubbles(add);
  const low = wall(0, 5, 7, 2, -0.4, 0.4), mid = wall(1, 5, 5, 0, 0, 0.4), top = wall(2, 5, 5, 0, 0.3, 0.05); // the overflow, under the window
  sluice(add, k, lamp, shift, "bottom", low, 2.2, 1.5, () => state().bottom, 0, 1, true); // right down at the floor, for the water in it to be lower than the deck of the float
  sluice(add, k, lamp, shift, "middle", mid, 2.4, 1.5, () => state().middle, 1, 1, true);
  sluice(add, k, lamp, shift, "overflow", top, 1.2, 0.8, null, 2, 1, true);
  picture(k, shift(mid, 2.15, 0.75), 1);
  picture(k, shift(low, 2.05, 0.75), 0);
  // From the wheel in the west cellar, near the floor, through the wall under the window, and round the corner to the sluice's lamp.
  const near = Y(0) + 0.16, west = X(5) - 3, south = X(7) + 3 - 0.17;
  cable(k, [[west - 0.17, Y(0) + 0.5, X(6)], [west - 0.17, near, X(6)], [west - 0.17, near, X(7) + 1], [west + 0.17, near, X(7) + 1], [west + 0.17, near, south], [west + 0.5, near, south], [west + 0.5, Y(0) + 2.05, south], [west + 1.1, Y(0) + 2.05, south]], 0.11, "#b8b09c", "#8c8574");
  // And from the other wheel, in the meter loft: up to the ceiling, across into the filters room, along over the windows, through, and down to the middle sluice's lamp.
  const e = X(13) + 2.83, roof = Y(2) + 5.52, n = X(5) - 3 - 0.17, s = X(5) - 3 + 0.17, down = X(5) + 2.65, lampY = Y(1) + 2.05;
  cable(k, [[e, Y(2) + 1.6, X(3) + 1.2], [e, Y(2) + 1.6, X(3) + 2], [e, roof, X(3) + 2], [e, roof, X(4)], [X(10) - 3.17, roof, X(4)], [X(10) - 3.17, roof, n], [down, roof, n], [down, roof, s], [down, lampY, s], [X(5) + 2.4, lampY, s]], 0.11, "#b8b09c", "#8c8574");
  // The pump's inlet, in the tank.
  const mouth = wall(0, 5, 5, 0, -1, 2.3);
  k.at(mouth).box(0, 0, 0.02, 1.5, 1.5, 0.08, STEEL).box(0, 0, 0.05, 1, 1, 0.06, BLACK);
  for (let i = 0; i < 4; i++) k.box(-0.36 + i * 0.24, 0, 0.1, 0.05, 1, 0.04, STEEL);
  for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(x * 0.62, y * 0.62, 0.08, 0.12, 0.12, 0.06, DARK);
  const jet = new Kit("Inflow");
  jet.box(0, -1.15, 0, 0.8, 2.1, 0.16, WATER);
  at.jet = add(jet.mesh());
  shift(mouth, 0, 0, 0.18).decompose(at.jet.position, at.jet.quaternion, new T.Vector3());
  at.jetX = at.jet.position.x;
  // The foam on it falls, each streak coming in at the top as it goes out at the bottom.
  at.streaks = Array.from({ length: 7 }, (_, i) => ({ mesh: add(piece("Streak " + i, 0.07, 0.3, 0.02, FOAM)), frame: shift(mouth, -0.3 + ((i * 0.23) % 0.62), 0, 0.27), from: i * 0.35 }));
  for (const f of at.streaks) f.mesh.quaternion.copy(at.jet.quaternion);
  // The pump itself. The pipe goes over the heads of anyone passing.
  const px = X(5) - 1, y = Y(0), body = new Kit("Pump", "solid");
  body.box(px, y + 0.2, -18.6, 2.8, 0.4, 5.2, "#8b887c").box(px, y + 1.2, -20, 1.9, 1.6, 2, "#3f6f8f").box(px, y + 2.1, -20, 1.3, 0.25, 1.4, "#33596f");
  for (let i = 0; i < 5; i++) body.box(px, y + 1.2, -20.8 + i * 0.4, 2, 1.7, 0.1, "#33596f");
  body.box(px, y + 1.35, -18.4, 0.24, 0.24, 1.6, "#c9ccc6").box(px, y + 1.2, -16.9, 1.7, 1.7, 1, "#3f6f8f").box(px, y + 1.2, -16.35, 1.2, 1.2, 0.2, "#33596f").box(px, y + 2.3, -16.9, 0.7, 1.2, 0.7, STEEL).box(px, y + 2.3, -14.3, 0.7, 0.7, 4.6, STEEL).box(px, y + 2.3, -12.25, 1.2, 1.2, 0.16, DARK);
  add(body.mesh());
  for (const side of [-1, 1]) {
    const face = new T.Matrix4().makeRotationY((side * Math.PI) / 2).setPosition(px + side * 1.02, y + 1.3, -20);
    k.at(face).box(0, 0.1, 0, 1.5, 0.9, 0.06, DARK).text("PUMP", 0, 0.3, 0.045, "#efece0", 0.05);
    lamp("pump " + side, face, 0, -0.12, () => state().on[2]);
  }
  const wheel = new Kit("Flywheel");
  for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; wheel.box(Math.sin(a) * 0.85, Math.cos(a) * 0.85, 0, 0.5, 0.2, 0.26, i % 6 ? "#8d5a2b" : "#efece0", -a); }
  for (let i = 0; i < 3; i++) wheel.box(0, 0, 0, 1.6, 0.12, 0.12, "#6e4520", (i * Math.PI) / 3);
  at.wheel = add(wheel.mesh());
  at.wheel.position.set(px, y + 1.35, -18.4);
  const bands = new Kit("Pipe bands");
  for (let i = 0; i < 3; i++) bands.box(0, 0, i * 1.2, 0.76, 0.76, 0.22, "#d8d4c4");
  at.bands = add(bands.mesh());
  at.bands.position.set(px, y + 2.3, -16.1);
}
// height: how high the float is. falling: whether the water is on its way down.
export function run(dt, s, height, falling) {
  const pump = s.on[2], step = Math.min(dt, 0.2), out = s.bottom ? 0 : s.middle ? 1 : 2, rest = Math.abs(height - Y(s.level)) < 0.01;
  clock += step;
  if (pump) { turn += step * 7; slide = (slide + step * 1.6) % 1.2; }
  at.wheel.rotation.z = turn;
  for (const { mesh, from, pace } of at.shoals) { const y = 0.15 + ((from + clock * pace) % HIGH); mesh.position.y = y; mesh.visible = y + SPREAD + 0.1 < height - 0.5; }
  at.bands.position.z = -16.1 + slide;
  for (const g of at.gates) {
    const goal = g.open() ? 1 : 0;
    g.v = g.v === null || dt > 100 ? goal : g.v + Math.sign(goal - g.v) * Math.min(Math.abs(goal - g.v), dt / 0.8);
    g.mesh.position.copy(g.base); g.mesh.position.y += g.v * g.rise;
  }
  for (const f of at.flows) {
    f.mesh.visible = f.level === out && (falling || (pump && rest && s.level === out));
    f.mesh.position.copy(f.home).addScaledVector(f.along, Math.sin(clock * 5) * 0.02);
    // Foam, carried away into the dark.
    for (const { mesh, x, from } of f.drift ?? []) {
      const deep = f.deep ?? DEEP, z = 0.27 + ((from + (clock * (f.deep ? 0.8 : 1.5)) / deep) % 1) * (deep - (f.deep ? 0.4 : 0.6));
      mesh.visible = f.mesh.visible; mesh.position.copy(f.place(x, -z)); mesh.material.color.setRGB(...ink(FOAM)).lerp(NIGHT, dusk(z));
    }
  }
  at.jet.visible = pump && height < Y(0) + 0.6;
  at.jet.position.x = at.jetX + Math.sin(clock * 11) * 0.02;
  for (const { mesh, frame, from } of at.streaks) {
    const LONG = 0.3, TOP = -0.1, FALL = 2.1, low = (from + clock * 2.6) % (FALL + LONG), a = Math.max(0, low - LONG), b = Math.min(FALL, low);
    mesh.visible = at.jet.visible && b - a > 0.01;
    mesh.scale.y = Math.max(0.01, b - a);
    mesh.position.setFromMatrixPosition(frame); mesh.position.y += TOP - (a + b) / 2; mesh.position.x += at.jet.position.x - at.jetX;
  }
}
