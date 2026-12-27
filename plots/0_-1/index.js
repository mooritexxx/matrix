import * as T from "three";
import { closers, nouns, popups as notices, slabs as anchors, slots, statuses, templates } from "./corpus.js";
import { advanceGraph, links, mutate, N, pick, random, restore } from "./graph.js";
import { LOW, pages, TILE } from "./pages.js";
import { buttonRow, message, slab, tint, titleBar } from "./draw.js";

const MOST = 14; // windows open at once
const USUAL = 11;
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
let calm = false; // windows hurry to fill the first page, and nowhere else
let turned = 0; // quarter turns of the current page
let pose = null; // only known during play()
let status = pick(random(4), statuses.length);
let statusDue = 11;
let closer = 0;

export function build(world) {
  const day = Number.isFinite(world?.day) ? world.day : 0;
  seed = (day * 7919 + 88) | 0;
  rng = random(seed);
  graph = restore(world?.state);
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

const entrance = { x: 0, y: 0.125, z: 36, yaw: 0 }; // where Walk begins
// The slogan on the first page, which windows should also try not to cover.
const slogan = { w: 84, h: 56, mesh: { position: { x: 0, y: 46, z: -34 }, rotation: { z: 0 } } };
const tidy = (v) => Math.round(v * 64) / 64;
function arrive(i) {
  here = i;
  const seen = visits[i]++;
  const page = book[i];
  if (page.form) open.splice(0).forEach(hide);
  book.forEach((p) => (p.group.visible = p === page));
  floor.material.color.fromArray(tint(page.floor));
  page.variants.forEach((m, k) => (m.visible = k === seen % page.variants.length));
  for (const s of shown) s.mesh.visible = false;
  const pool = signs.map((_, k) => k);
  const at = pose ?? entrance;
  // Three places on this page, well apart, so there is something to walk to.
  const spots = [];
  const apart = (a) => spots.every((b) => Math.hypot(a[0] - b[0], a[2] - b[2]) > 24);
  const left = [...page.spots].sort(() => rng() - 0.5);
  while (spots.length < 3 && left.length) {
    const k = Math.max(0, left.findIndex(apart));
    spots.push(left.splice(k, 1)[0]);
  }
  shown = (page.form ? [] : links(graph, i)).map(([to]) => {
    const s = signs[pool.splice(pick(rng, pool.length), 1)[0]];
    s.to = to;
    return s;
  });
  // Quarter turns keep every page inside its square and roughly facing you.
  // If that leaves you facing a wall, or no link at all, try the other turns.
  // The first page never turns, so its slogan is always ahead.
  const lay = (turn) => {
    turned = ((turn % 4) + 4) % 4;
    const [c, s] = quarters[turned];
    if (page.form) {
      const p = page.form.mesh.position;
      form = { ...page.form, yaw: (turned * Math.PI) / 2, mesh: { position: { x: p.x * c + p.z * s, y: p.y, z: p.z * c - p.x * s }, rotation: { z: 0 } } };
    }
    spots.forEach(([x, y, z, heading, size, tilt = 0], k) =>
      place(shown[k], x * c + z * s, y, z * c - x * s, heading + (turn * Math.PI) / 2, size * 1.3, tilt),
    );
  };
  const facing = Math.round(at.yaw / (Math.PI / 2));
  let best = Infinity,
    turn = facing;
  for (const k of here === 0 ? [0] : [0, 1, 3, 2]) {
    lay(facing + k);
    const ahead = (page.form ? [form] : shown).some((o) => {
      const p = o.mesh.position,
        a = Math.atan2(at.x - p.x, at.z - p.z) - at.yaw;
      return Math.cos(a) > 0.85;
    });
    const n = hidden(page.walls, facing + k, at) + (ahead ? 0 : 3);
    if (n < best) {
      best = n;
      turn = facing + k;
    }
  }
  lay(turn);
  if (page.tiles) {
    shuffle(page.tiles);
    lay(turn);
  }
  page.group.rotation.y = ((turn % 4) * Math.PI) / 2;
  const [c, s] = quarters[((turn % 4) + 4) % 4];
  slogan.mesh.position.x = -34 * s;
  slogan.mesh.position.z = -34 * c;
  for (const w of open) if (covers(w) > 0.02) position(w);
}
let form; // where the form is standing, on the page that has one
const inward = (x, z) => {
  const [c, s] = quarters[turned];
  return [x * c - z * s, x * s + z * c];
};
// The height of whatever tile is at this spot, or nothing on other pages.
function lift(x, z) {
  const tiles = book[here].tiles;
  if (!tiles) return 0;
  const [a, b] = inward(x, z).map((v) => Math.max(0, Math.min(7, Math.floor(v / TILE + 4))));
  return tiles[b * 8 + a].h;
}
const paint = ["#ff0000", "#ff6600", "#ffcc00", "#ffff00", "#99cc00", "#00cc00", "#009966", "#00cccc", "#99ccff", "#3366ff", "#000099", "#6600cc", "#cc66ff", "#ff00ff", "#ff99cc", "#990033", "#996633", "#ffcc99", "#cccccc", "#666666", "#ffffff"];
// Every visit gets other colours, heights and speeds.
function shuffle(tiles) {
  const last = [];
  tiles.forEach((t, i) => {
    const near = [last[i - 1], last[i - 8]];
    do last[i] = pick(rng, paint.length);
    while (near.includes(last[i]));
    t.mesh.material.color.fromArray(tint(paint[last[i]]));
    t.high = 2 + rng() * rng() * 16;
    // Metres a second at the fastest. Up to 14 would still carry a visitor.
    t.rate = (2 * (0.4 + rng() * 1.6)) / (t.high - LOW);
    t.phase = rng() * Math.PI * 2;
    settle(t, 0);
  });
}
function settle(t, dt) {
  t.phase += t.rate * dt;
  t.h = tidy(LOW + ((t.high - LOW) * (1 - Math.cos(t.phase))) / 2);
  t.mesh.position.y = t.mesh.scale.y = t.h;
}
const quarters = [[1, 0], [0, 1], [-1, 0], [0, -1]];
// How many sight lines to the links would cross a wall with the page turned.
function hidden(walls, turn, at) {
  if (!walls.length) return 0;
  const [c, s] = quarters[((turn % 4) + 4) % 4];
  const local = (x, z) => [x * c - z * s, x * s + z * c];
  const [ax, az] = local(at.x, at.z);
  // Every link at three points, then the view straight ahead, which counts most.
  const sights = shown.flatMap((o) =>
    [-0.4, 0, 0.4].map((f) => [o.mesh.position.x + Math.cos(o.yaw) * o.w * f, o.mesh.position.z - Math.sin(o.yaw) * o.w * f, 1]),
  );
  for (const a of [-0.4, 0, 0.4]) sights.push([at.x - Math.sin(at.yaw + a) * 12, at.z - Math.cos(at.yaw + a) * 12, 3]);
  let count = 0;
  for (const [x, z, weight] of sights) {
      const [bx, bz] = local(x, z);
      const side = (px, pz, qx, qz, rx, rz) => (qx - px) * (rz - pz) - (qz - pz) * (rx - px) > 0;
      if (
        walls.some(
          ([x1, z1, x2, z2]) =>
            side(ax, az, bx, bz, x1, z1) !== side(ax, az, bx, bz, x2, z2) &&
            side(x1, z1, x2, z2, ax, az) !== side(x1, z1, x2, z2, bx, bz),
        )
      )
        count += weight;
    }
  return count;
}
function navigate(to) {
  const from = here;
  mutate(graph, rng, from);
  // Windows close behind you. Now and then one of them comes along.
  const loyal = rng() < 0.35 && !book[to].form ? open.splice(pick(rng, open.length), 1) : [];
  open.forEach(hide);
  open = loyal;
  queue = [];
  calm = true;
  due = clock + 2 + rng() * 2;
  arrive(to);
  for (const w of open) position(w, true);
  status = pick(rng, statuses.length);
  statusDue = clock + 11;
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
    0,
    tidy(Math.max(-edge, Math.min(edge, z))),
  );
  o.rise = tidy(Math.max((o.h + Math.abs(roll) * o.w) / 2 + 0.2, Math.min(200, y)));
  o.mesh.position.y = o.rise + lift(o.mesh.position.x, o.mesh.position.z);
  o.yaw = tidy(yaw % (Math.PI * 2));
  o.mesh.rotation.y = o.yaw;
  o.mesh.rotation.z = roll;
  o.mesh.visible = true;
}
// Windows arrive in front of you, or around the entrance if nobody is known.
// Most windows open somewhere in the room and wait to be found. The rest come
// to you, from any side. None likes to sit on a link or on another window.
function position(w, personal = rng() < 0.35) {
  const at = pose ?? entrance;
  if (book[here].tiles) return board(w, at, personal);
  let best = Infinity,
    spot;
  for (let i = 0; i < 24 && best > 0.02; i++) {
    let x, z, y, size;
    if (personal) {
      const a = at.yaw + (rng() - 0.5) * 3.6,
        r = 5 + rng() * 5;
      size = 0.75 + rng() * 0.6;
      x = at.x - Math.sin(a) * r;
      z = at.z - Math.cos(a) * r;
      y = at.y + 1 + rng() * 2.2;
    } else {
      x = rng() * 88 - 44;
      z = rng() * 88 - 44;
      const d = Math.hypot(x - at.x, z - at.z);
      if (d < 12) continue;
      size = Math.min(4, (d / 11) * (0.7 + rng() * 0.6));
      y = (1.2 + rng() * 1.2) * size + (rng() < 0.3 ? rng() * 14 : 0);
    }
    const heading = Math.atan2(at.x - x, at.z - z) + (rng() - 0.5) * 0.5;
    const next = [x, y, z, heading, tidy(size), rng() < 0.3 ? tidy((rng() - 0.5) * 0.3) : 0];
    place(w, ...next);
    const n = covers(w) + crowds(w);
    if (n < best) {
      best = n;
      spot = next;
    }
  }
  if (!spot) return position(w, true);
  place(w, ...spot);
  w.drift = rng() < 0.25 ? 0.1 + rng() * 0.25 : 0;
}
// Among the tiles a window takes one to itself and goes up and down with it.
function board(w, at, personal) {
  const same = (o, x, z) => Math.abs(o.mesh.position.x - x) < TILE / 2 && Math.abs(o.mesh.position.z - z) < TILE / 2;
  let free = book[here].tiles
    .map(({ mesh: { position: p } }) => [p.x, p.z, Math.hypot(p.x - at.x, p.z - at.z)])
    .filter(([x, z, d]) => d > 7 && ![...shown, ...open].some((o) => o !== w && same(o, x, z)));
  if (personal) free = free.sort((a, b) => a[2] - b[2]).slice(0, 6);
  const [x, z] = free[pick(rng, free.length)];
  const size = tidy(1 + rng() * 0.6);
  place(w, x, 1.5 * size, z, Math.atan2(at.x - x, at.z - z) + (rng() - 0.5) * 0.5, size);
  w.drift = 0;
}
// The patch of view an object takes up from where you are standing.
function seen(o) {
  const at = pose ?? entrance,
    p = o.mesh.position,
    d = Math.max(0.5, Math.hypot(p.x - at.x, p.z - at.z)),
    roll = Math.abs(o.mesh.rotation.z);
  return { d, a: Math.atan2(at.x - p.x, at.z - p.z), e: (p.y - at.y - 1.72) / d, w: Math.atan((o.w + roll * o.h) / 2 / d), h: (o.h + roll * o.w) / 2 / d };
}
// The share of l that lies behind m.
function overlap(l, m) {
  const turn = Math.abs(Math.atan2(Math.sin(l.a - m.a), Math.cos(l.a - m.a))),
    across = Math.min(2 * l.w, 2 * m.w, l.w + m.w - turn),
    up = Math.min(2 * l.h, 2 * m.h, l.h + m.h - Math.abs(l.e - m.e));
  return across > 0 && up > 0 ? (across * up) / (4 * l.w * l.h) : 0;
}
function crowds(w) {
  const m = seen(w);
  let sum = 0;
  for (const o of open) if (o !== w) sum += Math.min(1, overlap(m, seen(o))) * 0.5;
  return sum;
}
// How much of the links a window hides from where you are standing.
function covers(w) {
  const m = seen(w);
  let sum = 0;
  for (const s of here === 0 ? [...shown, slogan] : shown) {
    const l = seen(s);
    if (l.d > m.d) sum += overlap(l, m) * (s === slogan ? 4 : 1);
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
    const slow = calm ? 2 : 0.7;
    due = clock + (open.length < 6 ? slow : 4) + rng() * (open.length < 6 ? slow : 4);
    if (book[here].form) queue = [];
    else if (open.length < USUAL) spawn();
    else {
      // One that was left behind comes to find you.
      const old = open.shift();
      position(old, true);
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
  if (book[here].tiles) {
    for (const t of book[here].tiles) settle(t, dt);
    for (const o of [...shown, ...open]) o.mesh.position.y = o.rise + lift(o.mesh.position.x, o.mesh.position.z);
  }
  for (const w of open) {
    if (pose) {
      // Windows keep turning, unhurriedly, to face whoever is here.
      const p = w.mesh.position;
      if (Math.hypot(pose.x - p.x, pose.z - p.z) > 2) {
        const off = Math.atan2(pose.x - p.x, pose.z - p.z) - w.yaw;
        const turn = Math.atan2(Math.sin(off), Math.cos(off));
        if (Math.abs(turn) > 0.25) place(w, p.x, p.y - lift(p.x, p.z), p.z, w.yaw + Math.sign(turn) * Math.max(1 / 64, 0.6 * dt), w.w / w.full.w, w.mesh.rotation.z);
      }
    }
    if (w.drift) {
      const p = w.mesh.position,
        top = 40 + w.h;
      p.y = p.y < top ? p.y + w.drift * dt : p.y;
    }
  }
  for (const { mesh, home, kind, by, rate, phase } of book[here].moving) {
    const s = Math.sin(clock * 0.5 + home.x) * by;
    if (kind === "climb") mesh.position.y = tidy(home.y + (by * (1 - Math.cos(clock * rate + phase))) / 2);
    else if (kind === "bob") mesh.position.y = tidy(home.y + s);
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
  else if (book[here].form && touches(form, x, y, z)) navigate(anywhere());
}

// The form is sent, and so are you.
const anywhere = () => (here + 1 + pick(rng, N - 1)) % N;

// Buttons 1-3 are this page's links. While windows are open, one of the two
// spare links gives way to a close button. The onward link never does.
function offers() {
  if (book[here].form) return [{ form: true, text: "Send" }];
  const list = links(graph, here).map(([to, text]) => ({ to, text }));
  if (open.length) {
    const spare = graph.slot[here] === 2 ? 1 : 2;
    let text = closers[closer];
    if (list.some((o) => o.text === text)) text = "CLOSE";
    list[spare] = { close: true, text };
  }
  return list;
}
// The close button takes whichever window is most in your way.
function foremost() {
  const rank = (w) => {
    const v = seen(w);
    return v.d * (1.6 - Math.cos(v.a - pose.yaw));
  };
  return open.reduce((a, b) => (rank(b) < rank(a) ? b : a));
}
export function play(player) {
  pose = player;
  const hit = offers().find((o) => player.pressed.includes(o.text));
  if (hit?.close) close(foremost());
  else if (hit) navigate(hit.form ? anywhere() : hit.to);
  return { actions: offers().map((o) => o.text), status: statuses[status] };
}

export function advance(world) {
  return advanceGraph(world);
}
