// What the buttons do. The first part of a label decides what happens and the
// noun decides to what, so the same words always do much the same thing.
// Nothing here outlives the room it was pressed in.
import { replies, remarks } from "./corpus.js";
import { tint } from "./draw.js";
import { extent, fit, lay, loosen, put, recolour } from "./glitch.js";
import { pick } from "./graph.js";

const things = {
  gravel: "Floor tiles", lake: "The smaller lake", room: "Frame", ladder: "Ladder", envelope: "Pensions notice", Tuesday: "Banner",
  minutes: "Minutes", knees: "Bannister", stairs: "Staircase, main", poultry: "Wallpaper cups", index: "List", ferry: "The larger lake",
  soup: "Wallpaper cups", members: "Digit", hinges: "Scroll bar", Ordnance: "Regions", carpet: "Mown grass", siblings: "Ladder labels",
  horn: "Staircase, underside", tide: "Waves", corridor: "Horizontal rules", footnotes: "Sentence, smaller", lamp: "Signpost",
  Denmark: "Map label", wool: "Sentence", bungalow: "Cells", Keith: "Stairs notice", salt: "Scroll thumb",
};
const floors = ["#ff0000", "#00ff00", "#ff00ff", "#ffff00", "#00ffff", "#ffffff", "#ff6600", "#000000", "#9900ff"];
const primary = ["#ff0000", "#ffff00", "#0000ff", "#00cc00"];

export function comment({ does, noun, f }, rng) {
  const list = does === "reply" ? replies[f] : remarks[does];
  const s = list[pick(rng, list.length)].replaceAll("_", noun);
  return s[0].toUpperCase() + s.slice(1);
}

let acts = new Map(); // everything that has been set going
let snow,
  falling = false,
  clock = 0;
const FALL = 6; // snow repeats at this height
export function weather(Batch, rng) {
  const b = new Batch("Snow", true);
  for (let i = 0; i < 150; i++) {
    const x = rng() * 96 - 48,
      z = rng() * 96 - 48,
      y = rng() * FALL;
    for (let k = 0; k < 5; k++) b.box(x, y + k * FALL, z, 0.25, 0.25, 0.25, "#ffffff");
  }
  snow = b.mesh(1);
  snow.position.y = FALL + 0.5;
  snow.visible = false;
  return snow;
}
export function settle() {
  acts = new Map();
  falling = false;
  snow.visible = false;
}

const solid = (mesh) => mesh.userData.collision === "solid";
const flat = (at) => Math.abs(at[3]) > 1;
const pose = ({ position: p, rotation: r, scale: s }) => [p.x, p.y, p.z, r.x, r.y, r.z, s.x, s.y, s.z];
const aim = (mesh) => acts.get(mesh)?.to ?? pose(mesh);
const turnOf = (at) => (flat(at) ? 5 : 4);
// Change something without moving its middle or lifting it off the ground.
function about(rest, from, change) {
  const at = [...from];
  change(at);
  const [a, b] = extent(rest, from),
    [c, d] = extent(rest, at);
  at[0] += (a[0] + b[0] - c[0] - d[0]) / 2;
  at[2] += (a[2] + b[2] - c[2] - d[2]) / 2;
  at[1] += a[1] - c[1];
  return at;
}
const grow = (...by) => (at) => by.forEach((v, k) => (at[6 + k] *= v));
function set(mesh, to, { time = 0.9, wait = 0, ease = "smooth", from = pose(mesh) } = {}) {
  acts.set(mesh, { ...acts.get(mesh), from, to, t: -wait, time, ease, done: false });
  mesh.hung = true;
}
function wave(mesh, loop, at = aim(mesh)) {
  set(mesh, at);
  Object.assign(acts.get(mesh), { loop, phase: acts.size * 0.7, since: clock });
}
const eases = {
  smooth: (t) => t * t * (3 - 2 * t),
  // Falls, and thinks better of it once.
  drop: (t) => (t < 0.6 ? (t / 0.6) ** 2 : 1 - 0.6 * ((t - 0.6) / 0.4) * (1 - (t - 0.6) / 0.4)),
};
export function animate(dt) {
  clock += dt;
  if (falling) snow.position.y = 0.5 + FALL - ((clock * 2.5) % FALL);
  for (const [mesh, a] of acts) {
    if (a.done && !a.loop) continue;
    a.t += dt;
    const t = Math.max(0, Math.min(1, a.t / a.time)),
      e = eases[a.ease](t);
    let at = t < 1 ? a.from.map((v, k) => v + (a.to[k] - v) * e) : a.to;
    a.done = t === 1;
    if (a.loop) {
      const s = clock - a.since;
      if (a.loop === "spin") at = about(mesh.rest, at, (v) => (v[turnOf(v)] += s * (0.8 + (a.phase % 1))));
      else {
        at = [...at];
        at[1] += a.loop === "bob" ? 0.8 + Math.sin(s * 1.6 + a.phase - Math.PI / 2) * 0.8 : 3 * Math.abs(Math.sin(s * 3 + a.phase * (1 - Math.exp(-s))));
      }
    }
    put(mesh, fit(mesh.rest, at));
  }
}

// Does its best with everything in the room but the windows.
// scene: page, book, floor, over, links, at (who is here), turn, rng
export function perform({ does, noun, n }, scene) {
  const { page, book, floor, over, links, at, turn, rng } = scene;
  const own = page.group.children.filter((m) => m.visible);
  const loose = own.filter((m) => !solid(m));
  const cos = [1, 0, -1, 0][turn],
    sin = [0, 1, 0, -1][turn];
  const local = (x, z) => [x * cos - z * sin, x * sin + z * cos];
  const eye = local(at.x, at.z);
  const signs = links.map((o) => {
    const p = o.mesh.position,
      [x, z] = local(p.x, p.z);
    return { x, y: p.y, z, w: o.w / 2 + 1, h: o.h / 2 + 0.5 };
  });
  // Would something here stand on a link, or in front of one?
  const blocks = (rest, pose) => {
    const [lo, hi] = extent(rest, pose);
    if (hi[1] < 0.7) return false;
    return signs.some((s) => {
      if (s.x + s.w > lo[0] && s.x - s.w < hi[0] && s.z + s.w > lo[2] && s.z - s.w < hi[2] && s.y + s.h > lo[1] && s.y - s.h < hi[1]) return true;
      for (let k = 1; k < 8; k++) {
        const f = k / 8,
          v = [eye[0] + (s.x - eye[0]) * f, at.y + 1.72 + (s.y - at.y - 1.72) * f, eye[1] + (s.z - eye[1]) * f];
        if (v.every((c, i) => c > lo[i] - 0.2 && c < hi[i] + 0.2)) return true;
      }
      return false;
    });
  };
  // The first of several ways of doing something that leaves the links alone.
  const change = (mesh, ways, options) => {
    const now = aim(mesh),
      was = blocks(mesh.rest, now);
    for (const way of ways) {
      const next = fit(mesh.rest, about(mesh.rest, now, way));
      if (was || !blocks(mesh.rest, next)) return set(mesh, next, options);
    }
  };
  const each = (ways, options) => loose.forEach((m, i) => change(m, ways, { wait: Math.min(0.4, i * 0.03), ...options }));
  const paint = (mesh, rgb) => {
    mesh.material.color.fromArray(rgb.map((v) => Math.round(v * 64) / 64));
    loosen(mesh);
  };
  const ground = (hex) => floor.material.color.fromArray(tint(hex));
  const bring = (mesh, size, spread) => {
    const { rest } = mesh;
    let best;
    for (let i = 0; i < 20; i++) {
      const a = at.yaw + (rng() - 0.5) * spread,
        r = 9 + rng() * (spread > 1.5 ? 22 : 7),
        [x, z] = local(at.x - Math.sin(a) * r, at.z - Math.cos(a) * r);
      const [lo, hi] = extent(rest, rest.at);
      const by = (size * (1 - i / 32)) / Math.max(...hi.map((v, k) => v - lo[k]));
      const to = [...rest.at];
      for (const k of [6, 7, 8]) to[k] *= by;
      to[turnOf(to)] = at.yaw - (turn * Math.PI) / 2 + (rng() - 0.5) * 0.6;
      const [c, d] = extent(rest, to);
      to[0] += x - (c[0] + d[0]) / 2;
      to[2] += z - (c[2] + d[2]) / 2;
      to[1] += (flat(to) ? 0.25 : 0.2) - c[1];
      best = fit(rest, to);
      if (!blocks(rest, best)) break;
      if (i === 19) return false;
    }
    page.group.add(mesh);
    mesh.visible = true;
    const from = best.map((v, k) => (k > 5 ? v * 0.1 : v));
    put(mesh, fit(rest, from));
    set(mesh, best, { time: 0.6, from });
    return true;
  };
  const elsewhere = (list) => list.filter((m) => m.parent !== page.group && !solid(m) && !over.some((p) => p.group === m.parent));

  if (does === "smaller") each([grow(0.45, 0.45, 0.45)]);
  else if (does === "more") each([grow(1.7, 1.7, 1.7), grow(1.3, 1.3, 1.3), grow(1.12, 1.12, 1.12)]);
  else if (does === "taller") each([grow(1, 2.4, 1), grow(1, 1.5, 1), grow(1, 1.2, 1), grow(1, 0.7, 1)]);
  else if (does === "turn") each([(v) => (v[turnOf(v)] += Math.PI)], { time: 1.4 });
  else if (does === "weight") {
    for (const m of loose) {
      const now = aim(m),
        to = about(m.rest, now, grow(1, 0.45, 1));
      to[1] += 0.2 - extent(m.rest, to)[0][1];
      const next = fit(m.rest, to);
      if (blocks(m.rest, now) || !blocks(m.rest, next)) set(m, next, { time: 0.8 + rng() * 0.6, ease: "drop" });
    }
  } else if (does === "scatter") {
    const ways = Array.from({ length: 6 }, () => (v) => (v[turnOf(v)] += 0.4 + rng() * 5));
    for (const m of loose) {
      const now = aim(m);
      const was = blocks(m.rest, now);
      for (const way of ways) {
        const to = about(m.rest, now, way);
        to[0] += (rng() - 0.5) * 70;
        to[2] += (rng() - 0.5) * 70;
        const next = fit(m.rest, to);
        if (!was && blocks(m.rest, next)) continue;
        set(m, next, { time: 1.6 });
        break;
      }
    }
  } else if (does === "schools") {
    own.forEach((m, i) => {
      const list = primary.map((_, k) => primary[(i + n + k) % 4]);
      const show = (c) => {
        const f = tint(c),
          left = m.inks.map((ink) => tint(ink).reduce((a, v, k) => a + v * f[k], 0));
        return m.inks.length === 1 ? floor.material.color.toArray().some((v, k) => Math.abs(v - f[k]) > 0.2) : Math.max(...left) - Math.min(...left) > 0.25;
      };
      const c = list.find(show) ?? recolour(m, rng);
      if (c) paint(m, tint(c));
    });
  } else if (does === "late") {
    ground("#000000");
    for (const m of own) {
      const now = m.material.color.toArray();
      paint(m, Math.max(...now) < 0.1 ? [0.1, 0.1, 0.25] : now.map((v, k) => v * [0.2, 0.2, 0.4][k]));
    }
  } else if (does === "floor") {
    // Not the colour it is already, nor that of anything written on it.
    const taken = [floor.material.color.toArray(), ...own.filter((m) => m.inks.length === 1 && flat(pose(m))).map((m) => m.material.color.toArray())].map(String);
    ground(floors.map((_, k) => floors[(n + k) % floors.length]).find((c) => !taken.includes(String(tint(c)))));
  } else if (does === "yellow") {
    ground("#ffcc00");
    own.forEach((m, i) => paint(m, m.inks.length === 1 ? [[1, 1, 0], [0.75, 0.6, 0], [1, 0.8, 0.2]][i % 3] : [1, 0.85, 0]));
  } else if (does === "without") {
    // Whatever is nearest the middle of the view goes first.
    const order = own
      .map((m) => {
        const [lo, hi] = extent(m.rest, pose(m)),
          dx = (lo[0] + hi[0]) / 2 - eye[0],
          dz = (lo[2] + hi[2]) / 2 - eye[1];
        const off = Math.atan2(-dx, -dz) - at.yaw + (turn * Math.PI) / 2;
        return [m, -Math.cos(off) + rng() * 0.6 + (flat(pose(m)) ? 1 : 0)];
      })
      .sort((a, b) => a[1] - b[1]);
    order.slice(0, Math.ceil(own.length / 2)).forEach(([m]) => {
      m.visible = false;
      acts.delete(m);
      loosen(m);
    });
  } else if (does === "bring") {
    const named = elsewhere(book.flatMap((p) => p.meshes)).filter((m) => m.name === things[noun]);
    // If it is here already, something else will have to do. Never the form.
    const from = named.length ? named : elsewhere(book.flatMap((p) => p.leaks));
    const m = noun === "wool" && named.length ? named.at(-1) : from[pick(rng, from.length)];
    bring(m, flat(m.rest.at) ? 14 : 9, 0.9) || bring(m, 4, 5);
  } else if (does === "also") {
    const list = elsewhere(book.filter((p) => p !== page).flatMap((p) => p.leaks));
    for (let k = 0; k < 5 && list.length; k++) bring(list.splice(pick(rng, list.length), 1)[0], 6 + rng() * 6, k ? 4.5 : 0.8);
  } else if (does === "second") {
    const free = book.filter((p) => p !== page && !p.form && !over.includes(p));
    const other = free[n % free.length];
    lay(other, { turn: pick(rng, 4), size: 0.75, k: over.length + 1 }, over);
    // Leave out anything that would come down on a link.
    const { rotation, scale, position } = other.group,
      [c, s] = [Math.cos(rotation.y), Math.sin(rotation.y)];
    for (const m of other.meshes) {
      if (!m.visible || m.parent !== other.group) continue;
      const [lo, hi] = extent(m.rest, pose(m));
      if (Math.max(hi[0] - lo[0], hi[2] - lo[2]) > 60) continue;
      const hit = links.some((o) => {
        const p = o.mesh.position,
          x = (p.x * c - p.z * s) / scale.x,
          z = (p.x * s + p.z * c) / scale.x,
          y = (p.y - position.y) / scale.x,
          w = (o.w / 2 + 1) / scale.x;
        return x + w > lo[0] && x - w < hi[0] && z + w > lo[2] && z - w < hi[2] && y + w > lo[1] && y - w < hi[1] && hi[1] > 0.7;
      });
      if (hit) {
        m.visible = false;
        loosen(m);
      }
    }
  } else if (does === "damp") {
    ground("#0066cc");
    loose.forEach((m) => wave(m, "bob"));
  } else if (does === "jump") loose.forEach((m) => wave(m, "jump"));
  else if (does === "spin") {
    for (const m of loose) {
      // It needs room to turn all the way round.
      const now = aim(m),
        [lo, hi] = extent(m.rest, now),
        r = Math.hypot(hi[0] - lo[0], hi[2] - lo[2]) / 2,
        by = Math.min(1, 47 / r);
      const to = about(m.rest, now, grow(by, by, by)),
        reach = r * by + 0.5;
      for (const k of [0, 2]) {
        const mid = (lo[k] + hi[k]) / 2;
        to[k] += Math.max(reach - 49, Math.min(49 - reach, mid)) - mid;
      }
      wave(m, "spin", fit(m.rest, to));
    }
  } else if (does === "snow") {
    ground("#ffffff");
    falling = snow.visible = true;
  }
}
