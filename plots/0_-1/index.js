import * as T from "three";
import { closers, nouns, popups as notices, slabs as anchors, slots, statuses, templates } from "./corpus.js";
import { advanceGraph, create, links, mutate, N, pick, random, valid } from "./graph.js";
import { pages } from "./pages.js";
import { buttonRow, message, slab, tint, titleBar } from "./draw.js";

const MOST = 8;
let book, floor, graph, rng, seed;
let here = 0;
let clock = 0;
const visits = Array(N).fill(0);
const windows = [];
const bars = []; // title bars and button rows are shared out between windows
const rows = [];
let fresh = false;
const signs = [];
let open = []; // windows on screen, oldest first
let shown = []; // slabs on this page, one per link
let queue = []; // windows due to open
let due = 1;
let pose = null; // only known during play()
let status = pick(random(4), statuses.length);
let statusDue = 11;
let closer = 0;

export function build(world) {
  const day = Number.isFinite(world?.day) ? world.day : 0;
  seed = (day * 7919 + 88) | 0;
  rng = random(seed);
  graph = valid(world?.state) ? JSON.parse(JSON.stringify(world.state)) : create(random(1988));
  const root = new T.Group();
  floor = new T.Mesh(new T.BoxGeometry(100, 0.125, 100), new T.MeshBasicMaterial());
  floor.position.y = 0.0625;
  floor.name = "Floor";
  floor.userData.collision = "solid";
  root.add(floor);
  book = pages();
  for (const p of book) {
    root.add(p.group);
    for (const m of p.moving) m.home = m.mesh.position.clone();
  }
  const store = (o) => {
    o.position.set(0, 4, 0);
    o.visible = false;
    root.add(o);
    return o;
  };
  const daily = random(seed + 1);
  const fill = (s) =>
    s.replace(/\{(\w+)\}/g, (_, k) => {
      if (k === "n") return String(2 + pick(daily, 97));
      const list = k === "noun" ? nouns.filter((n) => n !== "Keith" && n !== "Denmark") : slots[k];
      return list[pick(daily, list.length)];
    });
  const bodies = [...notices.map(([, body]) => body), ...templates.map((s) => fill(s).replace(/^./, (c) => c.toUpperCase()))];
  bodies.forEach((body, i) => {
    const w = message(body, notices[i]?.[3] ?? pick(daily, 6), i % 3 === 0);
    const group = new T.Group();
    group.add(w.mesh);
    windows.push({ mesh: store(group), w: w.w, h: w.h });
  });
  notices.forEach(([title, , buttons], i) => {
    bars.push(store(titleBar(title, pick(daily, 6))));
    if (i % 2 || buttons.length > 1) rows.push(store(buttonRow(buttons, pick(daily, 6))));
  });
  anchors.forEach((s, i) => {
    const w = slab(s, i);
    w.mesh.position.set(0, 4, 0);
    w.mesh.visible = false;
    signs.push(w);
    root.add(w.mesh);
  });
  arrive(0);
  return root;
}

// Where each page keeps its three links, seen from where you arrive:
// [angle to the left, distance, height, size, tilt]. Always ahead of you, never
// hidden, with one close to straight ahead.
const layouts = [
  [[0.5, 10, 1.4, 0.7], [0, 12, 3.1, 0.8], [-0.45, 14, 5.2, 0.9]], // Stairs: going up
  [[0.55, 9, 1.1, 0.5], [0, 9, 1.1, 0.5], [-0.55, 9, 1.1, 0.5]], // Table: one row
  [[0, 12, 4.1, 0.8], [0, 12, 2.7, 0.8], [0, 12, 1.3, 0.8]], // Rules: a menu
  [[0.2, 6, 1, 0.4], [-0.15, 6.5, 1.6, 0.4], [0.05, 7, 2.2, 0.4]], // Form: small, together
  [[0.55, 9, 1.5, 0.6], [0.05, 11, 2.9, 0.7], [-0.35, 8, 1.3, 0.5]], // Sentence
  [[0.3, 11, 3.8, 0.8], [0.15, 11, 2.6, 0.8], [0, 11, 1.4, 0.8]], // List: indented
  [[0.45, 11, 3.6, 0.9, 0.12], [-0.4, 12, 5.2, 0.9, -0.1], [0.05, 9, 1.5, 0.7]], // Banners
  [[0, 8, 1.1, 0.4], [0, 13, 3, 0.9], [0, 19, 6.6, 1.8]], // Frames: one behind another
  [[0.6, 9, 2.4, 0.6], [-0.05, 12, 4.4, 0.8], [-0.5, 8, 1.6, 0.6]], // Map: signposts
  [[-0.1, 10, 1.2, 0.7, 0.06], [-0.12, 10, 3, 0.7, -0.06], [-0.08, 10, 4.8, 0.7, 0.05]], // Ladders
  [[0.7, 10, 2, 0.6], [0, 10, 2, 0.6], [-0.7, 10, 2, 0.6]], // Counter: an arc
  [[0.4, 10, 5, 0.7], [0, 10, 3.2, 0.7], [-0.4, 10, 1.4, 0.7]], // Wallpaper: coming down
  [[0.6, 7, 0.9, 0.4], [0, 7, 0.9, 0.4], [-0.6, 7, 0.9, 0.4]], // Minutes: footnotes
  [[0, 18, 5, 1.6], [0.5, 8, 1.3, 0.5], [-0.45, 8, 1.3, 0.5]], // Lake: one large, two small
];
const entrance = { x: 0, y: 0.125, z: 36, yaw: 0 }; // where Walk begins
// The slogan on the first page, which windows should also try not to cover.
const slogan = { w: 84, h: 56, mesh: { position: { x: 0, y: 46, z: -34 }, rotation: { z: 0 } } };
const tidy = (v) => Math.round(v * 64) / 64;
function arrive(i) {
  here = i;
  const seen = visits[i]++;
  const page = book[i];
  book.forEach((p) => (p.group.visible = p === page));
  floor.material.color.fromArray(tint(page.floor));
  page.variants.forEach((m, k) => (m.visible = k === seen % page.variants.length));
  for (const s of shown) s.mesh.visible = false;
  const pool = signs.map((_, k) => k);
  const at = pose ?? entrance;
  // Sometimes mirrored, and never the same link in the same spot by habit.
  const flip = rng() < 0.5 ? -1 : 1,
    spots = [...layouts[i]];
  shown = links(graph, i).map(([to]) => {
    const s = signs[pool.splice(pick(rng, pool.length), 1)[0]];
    const [left, distance, height, scale, tilt = 0] = spots.splice(pick(rng, spots.length), 1)[0];
    const size = scale * 1.15;
    const a = at.yaw + left * flip + (rng() - 0.5) * 0.08;
    // Near the edge of the plot the whole arrangement comes closer instead.
    let near = 1;
    const out = (n) =>
      Math.max(Math.abs(at.x - Math.sin(a) * distance * n), Math.abs(at.z - Math.cos(a) * distance * n)) + (s.full?.w ?? s.w) * size * n / 2 > 49;
    while (near > 0.45 && out(near)) near -= 0.05;
    const far = distance * near;
    place(s, at.x - Math.sin(a) * far, 1 + (height - 1) * near, at.z - Math.cos(a) * far, a, size * near, tilt * flip);
    s.to = to;
    return s;
  });
  // Quarter turns keep every page inside its square and roughly facing you.
  // If that puts something large in front of the links, try the other turns.
  const facing = Math.round(at.yaw / (Math.PI / 2));
  let best = Infinity,
    turn = facing;
  for (const k of [0, 1, 3, 2]) {
    const n = hidden(page.walls, facing + k, at);
    if (n < best) {
      best = n;
      turn = facing + k;
    }
  }
  page.group.rotation.y = ((turn % 4) * Math.PI) / 2;
  const [c, s] = quarters[((turn % 4) + 4) % 4];
  slogan.mesh.position.x = -34 * s;
  slogan.mesh.position.z = -34 * c;
  for (const w of open) if (covers(w) > 0.02) position(w);
}
const quarters = [[1, 0], [0, 1], [-1, 0], [0, -1]];
// How many sight lines to the links would cross a wall with the page turned.
function hidden(walls, turn, at) {
  if (!walls.length) return 0;
  const [c, s] = quarters[((turn % 4) + 4) % 4];
  const local = (x, z) => [x * c - z * s, x * s + z * c];
  const [ax, az] = local(at.x, at.z);
  let count = 0;
  for (const o of shown)
    for (const f of [-0.4, 0, 0.4]) {
      const p = o.mesh.position;
      const [bx, bz] = local(p.x + Math.cos(o.yaw) * o.w * f, p.z - Math.sin(o.yaw) * o.w * f);
      const side = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px) > 0;
      if (
        walls.some(
          ([x1, z1, x2, z2]) =>
            side(ax, az, bx, bz, x1, z1) !== side(ax, az, bx, bz, x2, z2) &&
            side(x1, z1, x2, z2, ax, az) !== side(x1, z1, x2, z2, bx, bz),
        )
      )
        count++;
    }
  return count;
}
function navigate(to) {
  const from = here;
  mutate(graph, rng, from);
  arrive(to);
  status = pick(rng, statuses.length);
  statusDue = clock + 11;
  if (rng() < 0.6) queue.push(clock + 0.8);
}
function place(o, x, y, z, yaw, size = 1, roll = 0) {
  // The same window comes in several sizes.
  o.full ??= { w: o.w, h: o.h, px: o.mesh.scale.x };
  o.w = o.full.w * size;
  o.h = o.full.h * size;
  o.mesh.scale.setScalar(o.full.px * size);
  const edge = 49.4 - (o.w + Math.abs(roll) * o.h) / 2;
  o.mesh.position.set(
    tidy(Math.max(-edge, Math.min(edge, x))),
    tidy(Math.max((o.h + Math.abs(roll) * o.w) / 2 + 0.2, Math.min(200, y))),
    tidy(Math.max(-edge, Math.min(edge, z))),
  );
  o.yaw = tidy(yaw % (Math.PI * 2));
  o.mesh.rotation.y = o.yaw;
  o.mesh.rotation.z = roll;
  o.mesh.visible = true;
}
// Windows arrive in front of you, or around the entrance if nobody is known.
// They crowd round the links without sitting on them, looking wider each try.
function position(w) {
  const at = pose ?? entrance;
  let best = Infinity,
    spot;
  for (let i = 0; i < 24 && best > 0; i++) {
    const a = at.yaw + (rng() - 0.5) * (0.9 + i * 0.07),
      size = [1, 0.75, 1, 1.25, 4][pick(rng, i < 12 ? 5 : 2)],
      r = size > 2 ? 20 + rng() * 6 : 4 + rng() * 3;
    const y = at.y + (1 + rng() * (1.6 + i * 0.1)) * size;
    const next = [at.x - Math.sin(a) * r, y, at.z - Math.cos(a) * r, a, size, rng() < 0.3 ? tidy((rng() - 0.5) * 0.3) : 0];
    place(w, ...next);
    const n = covers(w);
    if (n < best) {
      best = n;
      spot = next;
    }
  }
  place(w, ...spot);
  w.drift = rng() < 0.25 ? 0.1 + rng() * 0.25 : 0;
}
// How much of the links a window hides from where you are standing.
function covers(w) {
  const at = pose ?? entrance;
  const seen = (o) => {
    const p = o.mesh.position,
      d = Math.max(0.5, Math.hypot(p.x - at.x, p.z - at.z)),
      roll = Math.abs(o.mesh.rotation.z);
    return { d, a: Math.atan2(at.x - p.x, at.z - p.z), e: (p.y - at.y - 1.72) / d, w: Math.atan((o.w + roll * o.h) / 2 / d), h: (o.h + roll * o.w) / 2 / d };
  };
  const m = seen(w);
  let sum = 0;
  for (const s of here === 0 ? [...shown, slogan] : shown) {
    const l = seen(s);
    if (l.d < m.d) continue;
    const turn = Math.abs(Math.atan2(Math.sin(l.a - m.a), Math.cos(l.a - m.a))),
      across = Math.min(2 * l.w, l.w + m.w - turn),
      up = Math.min(2 * l.h, l.h + m.h - Math.abs(l.e - m.e));
    if (across > 0 && up > 0) sum += (across * up) / (4 * l.w * l.h);
  }
  return sum;
}
// Take any spare title and any spare buttons, now and then none at all.
function dress(w) {
  const spare = (list) => {
    const free = list.filter((m) => !m.visible);
    return free[pick(rng, free.length)];
  };
  const wear = (m, y) => {
    w.mesh.add(m);
    m.position.set(0, y, 0);
    m.visible = true;
    w.worn.push(m);
  };
  w.worn = [];
  const half = w.full.h / 2 - 1 / 32;
  if (rng() < 0.94) wear(spare(bars), half);
  if (rng() < 0.92) wear(spare(rows), -half);
}
function hide(w) {
  w.mesh.visible = false;
  for (const m of w.worn) m.visible = false;
}
function spawn() {
  if (open.length >= MOST) {
    const old = open.shift();
    hide(old);
  }
  const spare = windows.filter((w) => !open.includes(w) && w !== spawn.last);
  const w = spare[pick(rng, spare.length)];
  position(w);
  dress(w);
  open.push(w);
}
function close(w) {
  if (!open.includes(w)) return;
  open = open.filter((o) => o !== w);
  hide(w);
  spawn.last = w;
  closer = pick(rng, closers.length);
  const more = rng() < 0.45 ? 2 : rng() < 0.6 ? 1 : 0;
  for (let k = 0; k < more; k++) queue.push(clock + 0.4 + k * 0.5);
}

export function update(t, dt) {
  if (!fresh) {
    // The first frame is the same for everyone. After that, no two visits are.
    fresh = true;
    rng = random(Math.floor(Math.random() * 4294967296));
  }
  clock += dt;
  if (clock > due) {
    due = clock + (open.length < 3 ? 1.5 : 5) + rng() * 4;
    if (open.length < 6) spawn();
    else {
      // One that was left behind comes to find you.
      const old = open.shift();
      position(old);
      open.push(old);
    }
  }
  if (queue.length && clock > queue[0]) {
    queue.shift();
    spawn();
  }
  if (clock > statusDue) {
    statusDue = clock + 11;
    status = (status + 1 + pick(rng, statuses.length - 1)) % statuses.length;
  }
  for (const w of open)
    if (w.drift) {
      const p = w.mesh.position,
        top = 40 + w.h;
      p.y = p.y < top ? p.y + w.drift * dt : p.y;
    }
  for (const { mesh, home, kind, by } of book[here].moving) {
    const s = Math.sin(clock * 0.5 + home.x) * by;
    if (kind === "bob") mesh.position.y = tidy(home.y + s);
    else if (kind === "slide") mesh.position.x = tidy(home.x + s);
    else mesh.rotation.z = tidy(s);
  }
}

function touches(o, x, y, z) {
  const p = o.mesh.position,
    dx = x - p.x,
    dz = z - p.z;
  const c = Math.cos(o.yaw),
    s = Math.sin(o.yaw);
  return (
    Math.abs(dx * c - dz * s) <= o.w / 2 + 0.1 + Math.abs(o.mesh.rotation.z) * o.h / 2 &&
    Math.abs(y - p.y) <= o.h / 2 + 0.1 + Math.abs(o.mesh.rotation.z) * o.w / 2 &&
    Math.abs(dx * s + dz * c) <= 0.4
  );
}
export const clickTone = 233;
export function onClick(x, y, z) {
  const w = [...open].reverse().find((o) => touches(o, x, y, z));
  if (w) return close(w);
  const s = shown.find((o) => touches(o, x, y, z));
  if (s) navigate(s.to);
}

// Buttons 1-3 are this page's links. While windows are open, one of the two
// spare links gives way to a close button. The onward link never does.
function offers() {
  const list = links(graph, here).map(([to, text]) => ({ to, text }));
  if (open.length) {
    const spare = graph.slot[here] === 2 ? 1 : 2;
    let text = closers[closer];
    if (list.some((o) => o.text === text)) text = "CLOSE";
    list[spare] = { close: true, text };
  }
  return list;
}
export function play(player) {
  pose = player;
  const hit = offers().find((o) => player.pressed.includes(o.text));
  if (hit?.close) close(open[open.length - 1]);
  else if (hit) navigate(hit.to);
  return { actions: offers().map((o) => o.text), status: statuses[status] };
}

export function advance(world) {
  return advanceGraph(world);
}
