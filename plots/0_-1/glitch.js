// The more rooms a visitor has seen, the less each of them is itself.
// Everything here happens on arrival and then holds still.
import * as T from "three";
import { tint } from "./draw.js";
import { pick, random } from "./graph.js";

const pure = ["#ff0000", "#00ff00", "#0000ff", "#00ffff", "#ff00ff", "#ffff00", "#000000", "#ffffff"];
const hues = pure.slice(0, 6);
const step = (list) => (level) => list[Math.max(0, Math.min(14, level) - 4)];
// Levels 4 to 14.
const COLOUR = step([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]);
const LEAKS = step([0, 0, 0, 0, 1, 2, 4, 6, 8, 10, 12]);
const MOVED = step([0, 0, 0, 0, 0, 0, 0, 0.3, 0.5, 0.75, 1]);
const WORDS = step([0, 0, 0, 0, 0, 0, 0, 0.1, 0.17, 0.25, 0.33]);

const tidy = (v) => Math.round(v * 64) / 64;
const loose = new Set(); // everything that is not as it was built
const matrix = new T.Matrix4(),
  spin = new T.Quaternion(),
  turn = new T.Euler(),
  corner = new T.Vector3(),
  sized = new T.Vector3();

// Measured once, while there is time.
export function remember(book) {
  for (const page of book) {
    page.meshes = [...page.group.children];
    page.wrong = [];
    page.kept = [];
    for (const mesh of page.meshes) {
      const min = [Infinity, Infinity, Infinity],
        max = [-Infinity, -Infinity, -Infinity];
      const a = mesh.instanceMatrix.array;
      for (let i = 0; i < a.length; i += 16)
        for (let k = 0; k < 3; k++) {
          const half = Math.abs(a[i + k * 5]) / 2;
          min[k] = Math.min(min[k], a[i + 12 + k] - half);
          max[k] = Math.max(max[k], a[i + 12 + k] + half);
        }
      const { position: p, rotation: r, scale: s } = mesh;
      mesh.rest = { parent: page.group, page, at: [p.x, p.y, p.z, r.x, r.y, r.z, s.x, s.y, s.z], hex: mesh.material.color.toArray(), min, max };
    }
  }
}
export const loosen = (mesh) => loose.add(mesh);
export function put(mesh, [x, y, z, rx, ry, rz, sx, sy, sz]) {
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.scale.set(sx, sy, sz);
  loose.add(mesh);
}
export function mend(book) {
  for (const mesh of loose) {
    const { parent, at, hex } = mesh.rest;
    if (mesh.parent !== parent) parent.add(mesh);
    put(mesh, at);
    mesh.material.color.fromArray(hex);
    mesh.visible = true;
    mesh.hung = false;
  }
  loose.clear();
  for (const { group } of book) {
    group.scale.setScalar(1);
    group.position.y = 0;
  }
}

// The space something takes up, given where it is and how it is turned.
export function extent({ min, max }, [x, y, z, rx, ry, rz, sx, sy, sz]) {
  matrix.compose(corner.set(x, y, z), spin.setFromEuler(turn.set(rx, ry, rz)), sized.set(sx, sy, sz));
  const m = matrix.elements,
    lo = [m[12], m[13], m[14]],
    hi = [m[12], m[13], m[14]];
  for (let k = 0; k < 3; k++)
    for (let j = 0; j < 3; j++) {
      const a = m[j * 4 + k] * min[j],
        b = m[j * 4 + k] * max[j];
      lo[k] += Math.min(a, b);
      hi[k] += Math.max(a, b);
    }
  return [lo, hi];
}
// Nothing may leave the plot or go under it: that stops the whole program.
// So whatever has been done to something, shrink it and shift it until it fits.
export function fit(rest, at, wide = 98, high = 200) {
  at = [...at];
  let [lo, hi] = extent(rest, at);
  const over = Math.max((hi[0] - lo[0]) / wide, (hi[2] - lo[2]) / wide, (hi[1] - lo[1]) / high);
  if (over > 1) for (const k of [6, 7, 8]) at[k] /= over * 1.01;
  at = at.map((v, k) => (k > 5 ? v : tidy(v)));
  [lo, hi] = extent(rest, at);
  for (const k of [0, 1, 2]) {
    const low = k === 1 ? 0.2 : -49.5,
      top = k === 1 ? 240 : 49.5;
    if (lo[k] < low) at[k] += Math.ceil((low - lo[k]) * 64) / 64;
    else if (hi[k] > top) at[k] -= Math.ceil((hi[k] - top) * 64) / 64;
  }
  return at;
}
// Links stand somewhere new each time, so keep clear of everywhere they might.
function clear(page, rest, at) {
  const [lo, hi] = extent(rest, at);
  const spots = page.form ? [page.form.mesh.position.toArray()] : page.spots;
  return !spots.some(([x, , z]) => x > lo[0] - 5 && x < hi[0] + 5 && z > lo[2] - 5 && z < hi[2] + 5);
}

// A single-coloured thing can become any colour. Anything else is seen
// through a filter, which must leave some of it showing.
function recolour(mesh, rng, avoid) {
  if (mesh.inks.length === 1) {
    const now = mesh.inks[0];
    const list = pure.filter((c) => c !== avoid && c !== now);
    return list[pick(rng, list.length)];
  }
  const list = hues.filter((c) => {
    const f = tint(c);
    const left = mesh.inks.map((ink) => tint(ink).reduce((a, v, k) => a + v * f[k], 0));
    return Math.max(...left) - Math.min(...left) > 0.25;
  });
  return list.length ? list[pick(rng, list.length)] : null;
}
const solid = (mesh) => mesh.userData.collision === "solid";
const flat = (at) => Math.abs(at[3]) > 1;
function bend(page, mesh, rng, from, mild) {
  const { rest } = mesh;
  for (let i = 0; i < 10; i++) {
    const at = [...from];
    const grow = (k, by) => (at[k] *= by);
    // Anything that can be climbed stays upright, so that it still can be.
    const kinds = mild || i > 7 ? ["mirror", "squash"] : solid(mesh) ? ["mirror", "squash", "turn", "shrink", "move"] : ["mirror", "squash", "stretch", "turn", "tilt", "shrink", "grow", "over", "move"];
    const kind = kinds[pick(rng, kinds.length)];
    if (kind === "mirror") grow(6, -1);
    else if (kind === "squash") grow(rng() < 0.5 ? 6 : 7, 0.2 + rng() * 0.4);
    else if (kind === "stretch") grow(7, 1.5 + rng() * 1.5);
    else if (kind === "turn") at[flat(at) ? 5 : 4] += 0.5 + rng() * 2;
    else if (kind === "tilt") at[5] += (rng() < 0.5 ? -1 : 1) * (0.15 + rng() * 0.6);
    else if (kind === "over") at[5] += Math.PI;
    else if (kind === "move") {
      at[0] += (rng() - 0.5) * 50;
      at[2] += (rng() - 0.5) * 50;
    } else {
      const by = kind === "grow" ? 1.3 + rng() * 0.7 : 0.25 + rng() * 0.4;
      for (const k of [6, 7, 8]) grow(k, by);
    }
    const next = fit(rest, at);
    if (mild || i > 7 || clear(page, rest, next)) return next;
  }
}
function leak(page, mesh, rng, level) {
  const { rest } = mesh,
    where = () => rng() * 84 - 42;
  for (let i = 0; i < 24; i++) {
    let at = [...rest.at];
    // Big things come through smaller, and smaller still if there is no room.
    const [lo, hi] = extent(rest, at);
    const span = Math.max(hi[0] - lo[0], hi[2] - lo[2]);
    const by = Math.min(1, (26 * (1 - i / 36)) / span);
    for (const k of [6, 7, 8]) at[k] *= by;
    at[1] = flat(at) ? 0.2 + rng() * 0.2 : Math.min(at[1], 12) * by;
    at[0] = where();
    at[2] = where();
    at[flat(at) ? 5 : 4] += (pick(rng, 4) * Math.PI) / 2;
    if (rng() < MOVED(level) && !flat(at) && !solid(mesh)) at[5] += (rng() - 0.5) * 1.2;
    if (rng() < MOVED(level)) at[6 + pick(rng, 2)] *= rng() < 0.3 && !solid(mesh) ? -1 : 0.4 + rng() * 1.2;
    at = fit(rest, at);
    if (clear(page, rest, at)) return at;
  }
  return null;
}

// Damage is only ever added to, so what was wrong last time is still wrong.
export function worsen(page, level, book, seen, rng) {
  const { wrong } = page;
  const has = (kind, mesh) => [...wrong, ...page.kept].some((w) => w.kind === kind && w.mesh === mesh);
  const count = (kind) => wrong.filter((w) => w.kind === kind).length;
  const floor = () => [...wrong, ...page.kept].find((w) => w.kind === "floor")?.hex ?? page.floor;
  const own = page.meshes;
  if (level >= 6 && !count("floor") && rng() < (level - 5) / 9) {
    const used = new Set([page.floor, ...page.meshes.flatMap((m) => m.inks), ...wrong.map((w) => w.hex)]);
    const list = pure.filter((c) => !used.has(c));
    if (list.length) wrong.push({ kind: "floor", hex: list[pick(rng, list.length)] });
  }
  const draw = (kind, want, make) => {
    const left = own.filter((m) => !has(kind, m) && !(kind === "shift" && page.form?.mesh === m));
    for (let n = want - count(kind); n > 0 && left.length; n--) {
      const [mesh] = left.splice(pick(rng, left.length), 1);
      const more = make(mesh);
      if (more) wrong.push({ kind, mesh, ...more });
    }
  };
  draw("colour", Math.ceil(COLOUR(level) * own.length), (mesh) => {
    const hex = recolour(mesh, rng, floor());
    return hex && { hex };
  });
  draw("shift", Math.ceil(MOVED(level) * own.length), (mesh) => {
    const [lo, hi] = extent(mesh.rest, mesh.rest.at);
    const at = bend(page, mesh, rng, mesh.rest.at, Math.max(hi[0] - lo[0], hi[2] - lo[2]) > 60);
    return at && { at };
  });
  const source = book.filter((p) => p !== page && seen.has(p.number)).flatMap((p) => p.leaks);
  for (let n = LEAKS(level) - count("leak"), tries = 40; n > 0 && tries > 0 && source.length; tries--) {
    const mesh = source[pick(rng, source.length)];
    if (has("leak", mesh)) continue;
    const at = leak(page, mesh, rng, level);
    if (!at) continue;
    const hex = rng() < COLOUR(level) ? recolour(mesh, rng, floor()) : null;
    wrong.push({ kind: "leak", mesh, at, hex });
    n--;
  }
  if (level >= 14 && !count("over")) {
    const list = book.filter((p) => p !== page && seen.has(p.number) && !p.form);
    for (let k = 1; k < 3 && list.length; k++) {
      const [other] = list.splice(pick(rng, list.length), 1);
      wrong.push({ kind: "over", other, k, turn: pick(rng, 4), size: [1, 0.75, 0.5][pick(rng, 3)] });
    }
  }
}
// Shows a room as it has become. Returns any rooms laid over it.
export function wear(page, wrong, floor) {
  const over = [];
  for (const w of wrong) {
    const { kind, mesh, hex, at } = w;
    if (kind === "floor") floor.material.color.fromArray(tint(hex));
    if (kind === "leak") {
      page.group.add(mesh);
      mesh.visible = true;
    }
    if (at) {
      put(mesh, at);
      mesh.hung = true;
    }
    if (mesh && hex) {
      mesh.material.color.fromArray(tint(hex));
      loose.add(mesh);
    }
    if (kind === "over") lay(w.other, w, over);
  }
  return over;
}
// Puts one room on top of another.
export function lay(other, { turn, size, k }, over) {
  const { group, variants } = other;
  group.visible = true;
  group.rotation.y = (turn * Math.PI) / 2;
  group.scale.setScalar(size);
  // Every floor lies at its own height, or the lettering would flicker.
  group.position.y = 0.14 * (1 - size) + 0.0625 * k;
  variants.forEach((m, k) => (m.visible = k === 0));
  for (const c of other.wrong)
    if (c.kind === "colour" && c.mesh.parent === group) {
      c.mesh.material.color.fromArray(tint(c.hex));
      loose.add(c.mesh);
    }
  over.push(other);
}
// All is well again, apart from three things.
export function forgive(book, except, rng) {
  const rooms = book.filter((p) => p.number !== except).sort(() => rng() - 0.5);
  const old = rooms.map((p) => p.wrong.filter((w) => w.kind === "leak" || w.kind === "colour" || w.kind === "shift"));
  for (const p of book) p.wrong = [];
  let left = 3;
  rooms.forEach((p, i) => {
    const list = old[i].filter((w) => !p.kept.some((k) => k.mesh === w.mesh));
    const strays = list.filter((w) => w.kind === "leak");
    const from = strays.length ? strays : list;
    if (!left || !from.length) return;
    p.kept.push(from[pick(rng, from.length)]);
    left--;
  });
}

// The same words always go wrong in the same way until you move on.
export function garble(text, level, seed) {
  const amount = WORDS(level);
  if (!amount) return text;
  let n = seed;
  for (const ch of text) n = (Math.imul(n, 31) + ch.charCodeAt(0)) | 0;
  const rng = random(n);
  const out = [...text].map((ch) => {
    if (ch === " " || rng() >= amount) return ch;
    const r = rng();
    return r < 0.4 ? " " : r < 0.6 ? "" : r < 0.8 ? text[pick(rng, text.length)] : "#?_%@/"[pick(rng, 6)];
  });
  return out.join("").trim() || text;
}
export { recolour };
