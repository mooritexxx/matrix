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

const tidy = (v) => Math.round(v * 64) / 64;
function arrive(i) {
  here = i;
  const seen = visits[i]++;
  const page = book[i];
  book.forEach((p) => (p.group.visible = p === page));
  floor.material.color.fromArray(tint(page.floor));
  page.variants.forEach((m, k) => (m.visible = k === seen % page.variants.length));
  // Quarter turns keep every page inside its square and roughly facing you.
  const turn = pose ? Math.round(pose.yaw / (Math.PI / 2)) : 0;
  page.group.rotation.y = (turn * Math.PI) / 2;
  for (const s of shown) s.mesh.visible = false;
  const pool = signs.map((_, k) => k);
  const at = pose ?? { x: 0, z: 34, yaw: 0 };
  shown = links(graph, i).map(([to], k) => {
    const s = signs[pool.splice(pick(rng, pool.length), 1)[0]];
    const a = at.yaw + [0.55, -0.6, 2.7][k] + (rng() - 0.5) * 0.3;
    const size = [0.5, 1, 1, 2.5][pick(rng, 4)],
      far = (8 + k * 2) * (size > 1 ? 2 : size);
    place(s, at.x - Math.sin(a) * far, 1.2 + k * 0.6, at.z - Math.cos(a) * far, a, size);
    s.to = to;
    return s;
  });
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
function position(w) {
  const at = pose ?? { x: (rng() - 0.5) * 16, y: 0, z: 34 - rng() * 8, yaw: (rng() - 0.5) * 0.6 };
  const a = at.yaw + (rng() - 0.5) * 0.9,
    size = [1, 0.75, 1, 1.25, 4][pick(rng, 5)],
    r = size > 2 ? 20 + rng() * 6 : 4 + rng() * 3;
  place(w, at.x - Math.sin(a) * r, at.y + (1 + rng() * 1.6) * size, at.z - Math.cos(a) * r, a, size, rng() < 0.3 ? tidy((rng() - 0.5) * 0.3) : 0);
  w.drift = rng() < 0.25 ? 0.1 + rng() * 0.25 : 0;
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
