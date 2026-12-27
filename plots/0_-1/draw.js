import * as T from "three";
import { glyph, wrap } from "./font.js";
const plane = new T.PlaneGeometry(1, 1);
const box = new T.BoxGeometry(1, 1, 1);
// Rounded linear values serialize to a few characters each.
const cache = new Map();
export function tint(hex) {
  if (!cache.has(hex)) cache.set(hex, new T.Color(hex).toArray().map((v) => Math.round(v * 64) / 64));
  return cache.get(hex);
}
// One instanced mesh of flat rectangles or boxes, in whole pixel units.
export class Batch {
  constructor(name, solid = false) {
    this.name = name;
    this.solid = solid;
    this.cells = [];
  }
  rect(x, y, w, h, color, z = 0) {
    this.cells.push([x + w / 2, y + h / 2, z, w, h, 1, color]);
    return this;
  }
  box(x, y, z, w, h, d, color) {
    this.cells.push([x, y, z, w, h, d, color]);
    return this;
  }
  // x is the left edge, or the centre when centred. y is the top of the line.
  text(lines, x, y, color, { size = 1, z = 1, centre = false, leading = 10, depth = 0 } = {}) {
    if (typeof lines === "string") lines = [lines];
    lines.forEach((line, row) => {
      let left = centre ? x - Math.floor((line.length * 6 * size) / 2) : x;
      const top = y - row * leading * size;
      for (const ch of line) {
        if (ch !== " ")
          for (const [gx, gy, w, h] of glyph(ch)) {
            const X = left + gx * size,
              Y = top - (gy + h) * size;
            if (this.solid) this.box(X + (w * size) / 2, Y + (h * size) / 2, z, w * size, h * size, depth, color);
            else this.rect(X, Y, w * size, h * size, color, z);
          }
        left += 6 * size;
      }
    });
    return this;
  }
  // Take in another batch, moved up or down.
  join(other, dy = 0) {
    for (const [x, y, ...rest] of other.cells) this.cells.push([x, y + dy, ...rest]);
    return this;
  }
  mesh(px = 1) {
    const n = this.cells.length;
    const mesh = new T.InstancedMesh(this.solid ? box : plane, new T.MeshBasicMaterial({ color: 0xffffff }), n);
    const m = new Float32Array(n * 16),
      c = new Float32Array(n * 3);
    this.cells.forEach(([x, y, z, w, h, d, color], i) => {
      m.set([w, 0, 0, 0, 0, h, 0, 0, 0, 0, d, 0, x, y, z, 1], i * 16);
      c.set(tint(color), i * 3);
    });
    mesh.instanceMatrix.array.set(m);
    mesh.instanceColor = new T.InstancedBufferAttribute(c, 3);
    mesh.scale.setScalar(px);
    mesh.name = this.name;
    mesh.userData.collision = "passable";
    return mesh;
  }
}
const schemes = [
  // edge, face, title bar, title, body, button
  ["#000000", "#c0c0c0", "#000080", "#ffffff", "#000000", "#e0e0e0"],
  ["#003300", "#ffffcc", "#336633", "#ffffff", "#003300", "#cccc99"],
  ["#330000", "#ffffff", "#990000", "#ffff00", "#330000", "#ffcccc"],
  ["#333333", "#99cccc", "#336699", "#ffffff", "#000033", "#cce5e5"],
  ["#000000", "#ffff00", "#ff0000", "#ffffff", "#000000", "#ffffff"],
  ["#660066", "#ff99cc", "#cc0099", "#ffffff", "#330033", "#ffccee"],
];
export const PX = 1 / 32;
// Windows share one width, so any title bar and any buttons fit any message.
const WIDE = 186;
function panel(body, scheme, short) {
  const [edge, face, , , ink] = schemes[scheme];
  const lines = wrap(body, short ? 21 : 27);
  const h = 2 * Math.ceil((lines.length * 10 + 48) / 2);
  const b = new Batch("Window");
  b.rect(-WIDE / 2 - 1, -h / 2 - 1, WIDE + 2, h + 2, edge, 0);
  b.rect(-WIDE / 2, -h / 2, WIDE, h, face, 1);
  b.text(lines, -WIDE / 2 + 10, h / 2 - 20, ink, { z: 2 });
  return { b, h };
}
export function message(body, scheme, short) {
  const { b, h } = panel(body, scheme, short);
  return { mesh: b.mesh(PX), w: (WIDE + 2) * PX, h: (h + 2) * PX };
}
// A whole window in one piece, for places where nothing needs to be shared.
export function notice(title, body, buttons, scheme, size) {
  const { b, h } = panel(body, scheme, true);
  b.join(bar(title, scheme), h / 2).join(keys(buttons, scheme), -h / 2);
  return { mesh: b.mesh(PX * size), w: (WIDE + 2) * PX * size, h: (h + 2) * PX * size };
}
export const titleBar = (title, scheme) => bar(title, scheme).mesh(PX);
export const buttonRow = (buttons, scheme) => keys(buttons, scheme).mesh(PX);
function bar(title, scheme) {
  const [, , bar, name, , key] = schemes[scheme];
  const b = new Batch("Title bar");
  b.rect(-WIDE / 2 + 2, -14, WIDE - 4, 12, bar, 2);
  b.text(title, -WIDE / 2 + 5, -4, name, { z: 3 });
  b.rect(WIDE / 2 - 13, -13, 10, 10, key, 3);
  b.text("x", WIDE / 2 - 10, -4, "#000000", { z: 4 });
  return b;
}
function keys(buttons, scheme) {
  const [edge, , , , , key] = schemes[scheme];
  const labels = buttons.map((s) => s.length * 6 + 11);
  const b = new Batch("Buttons");
  let x = -Math.floor((labels.reduce((a, c) => a + c + 6, -6)) / 2);
  buttons.forEach((s, i) => {
    b.rect(x - 1, 6, labels[i] + 2, 15, edge, 2);
    b.rect(x, 7, labels[i], 13, key, 3);
    b.text(s, x + 6, 17, "#000000", { z: 4 });
    x += labels[i] + 6;
  });
  return b;
}
export function slab(text, index) {
  const w = text.length * 6 + 9;
  const back = ["#ffffff", "#ffffcc", "#c0c0c0"][index % 3];
  const blue = index % 4 === 3 ? "#800080" : "#0000ee";
  const b = new Batch("Link: " + text);
  b.rect(-Math.floor(w / 2), -8, w, 16, back, 0);
  b.text(text, 0, 5, blue, { centre: true });
  b.rect(-Math.floor((text.length * 6) / 2), -5, text.length * 6 - 1, 1, blue, 1);
  // The same again on the back, so a link can be read from either side.
  for (const [x, y, z, w1, h, d, color] of b.cells.filter((c) => c[2] > 0)) b.cells.push([-x, y, -z, -w1, h, d, color]);
  const px = 1 / 16;
  return { mesh: b.mesh(px), w: w * px, h: 16 * px };
}
