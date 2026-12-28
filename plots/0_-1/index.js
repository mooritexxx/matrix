import * as T from "three";
import { bath, choices, chosen, later, nouns, popups as notices, slabs as anchors, slots, statuses, templates } from "./corpus.js";
import { advanceGraph, back, label, links, meaning, mutate, N, onward, pick, random, restore } from "./graph.js";
import { pages } from "./pages.js";
import { forgive, garble, mend, recolour, remember, wear as damage, worsen } from "./glitch.js";
import { animate, comment, perform, settle, weather } from "./buttons.js";
import { hatch, HEIGHT, keith, leave, REACH, stand, sway } from "./keith.js";
import { Batch, buttonRow, message, slab, tint, titleBar } from "./draw.js";

const MOST = 14; // windows open at once
const USUAL = 11;
const BAR = 0.375; // the height of a title bar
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
let lap = new Set(); // rooms seen since everything was last normal
let level = 0; // how many that is, or nothing in a room that is new
let laps = 0; // how many times that has happened
let choice = 1; // what is marked on the form
let turns = 0; // how often it has been sent both ways
let held = false; // whether what was said should stay up
let visit = 0;
let buttons = []; // what can still be pressed here
let offered = null; // the labels on screen
let mood = {}; // what has been asked of the windows here
let said = null; // the answer to the last button
let over = []; // other rooms that are also here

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
  remember(book);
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
  const add = (body, scheme, short, odd) => {
    const w = message(body, scheme, short);
    const group = new T.Group(),
      inner = new T.Group();
    group.add(inner.add(w.mesh));
    windows.push({ mesh: store(group), inner, body: w.mesh, w: w.w, h: w.h, size: { w: w.w, h: w.h }, full: { w: w.w, h: w.h, px: 1 }, odd });
  };
  bodies.forEach((body, i) => add(body, notices[i]?.[3] ?? pick(daily, 6), i % 3 === 0, false));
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
  later.forEach((body, i) => add(body, i % 6, i % 2 === 0, true));
  root.add(weather(Batch, random(41)));
  root.add(hatch());
  for (const p of book) if (p.form) p.form.mark.position.y = -10 * choice;
  arrive(0);
  return root;
}

const entrance = { x: 0, y: 0.125, z: 36, yaw: 0 }; // where Walk begins
// The slogan on the first page, which windows should also try not to cover.
const slogan = { w: 84, h: 56, mesh: { position: { x: 0, y: 46, z: -34 }, rotation: { z: 0 } } };
// Nor should they stand in front of Keith.
const duck = { w: 22, h: HEIGHT, mesh: { position: { x: 0, y: HEIGHT / 2, z: 0 }, rotation: { z: 0 } } };
const sights = () => [...(here === 0 ? [slogan] : []), ...(keith.group.visible ? [duck] : [])];
const tidy = (v) => Math.round(v * 64) / 64;
function arrive(i) {
  here = i;
  offered = null;
  visit++;
  mood = {};
  said = null;
  settle();
  mend(book);
  held = false;
  leave();
  let last = false; // the last of the rooms to be found
  const known = lap.has(i);
  lap.add(i);
  if (lap.size === N) {
    // Every room has been seen. Nothing was ever the matter.
    forgive(book, i, rng);
    lap = new Set([i]);
    laps++;
    last = held = true;
    said = bath;
  }
  level = known ? lap.size : 0;
  const seen = visits[i]++;
  const page = book[i];
  if (page.form) open.splice(0).forEach(hide);
  book.forEach((p) => (p.group.visible = p === page));
  floor.material.color.fromArray(tint(page.floor));
  page.variants.forEach((m, k) => (m.visible = k === (page.last && laps ? page.last : seen % (page.last ?? page.variants.length))));
  for (const s of shown) s.mesh.visible = false;
  const at = pose ?? entrance;
  // Keith is in the last room to be found, and after that in the first.
  const nest = last ? [0, page.form ? -26 : 0] : laps && i === 0 ? [31, 4] : null;
  // Three places on this page, well apart, so there is something to walk to.
  const spots = [];
  const apart = (a) => spots.every((b) => Math.hypot(a[0] - b[0], a[2] - b[2]) > 24);
  const left = page.spots.filter(([x, y, z]) => !nest || y > HEIGHT + 4 || Math.hypot(x - nest[0], z - nest[1]) > REACH + 2).sort(() => rng() - 0.5);
  while (spots.length < 3 && left.length) {
    const k = Math.max(0, left.findIndex(apart));
    spots.push(left.splice(k, 1)[0]);
  }
  shown = (page.form ? [] : links(graph, i)).map(([to]) => {
    const s = signs[to];
    s.to = to;
    // Purple leads somewhere already seen on this lap. Blue never does.
    s.ink.material.color.fromArray(tint(lap.has(to) ? "#800080" : "#0000ee"));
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
  const facing = pose ? Math.round(at.yaw / (Math.PI / 2)) : here && pick(rng, 4);
  let best = Infinity,
    turn = facing;
  for (const k of here === 0 || !pose ? [0] : [0, 1, 3, 2]) {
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
  page.group.rotation.y = ((turn % 4) * Math.PI) / 2;
  if (level > 4) worsen(page, level, book, lap, rng);
  over = damage(page, level > 4 ? [...page.kept, ...page.wrong] : page.kept, floor);
  buttons = page.form ? options() : captions(graph.labels[i]);
  const [c, s] = quarters[((turn % 4) + 4) % 4];
  slogan.mesh.position.x = -34 * s;
  slogan.mesh.position.z = -34 * c;
  if (nest) {
    stand(nest[0] * c + nest[1] * s, nest[1] * c - nest[0] * s, at);
    duck.mesh.position.x = keith.x;
    duck.mesh.position.z = keith.z;
  }
  if (pose) for (const w of open) if (covers(w) > 0.02) position(w);
}
let form; // where the form is standing, on the page that has one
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
  const sound = open.filter((w) => !w.wrong && !w.changed);
  const loyal = rng() < 0.35 && !book[to].form && sound.length ? [sound[pick(rng, sound.length)]] : [];
  open = open.filter((w) => !loyal.includes(w));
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
    tidy(Math.max((o.h + Math.abs(roll) * o.w) / 2 + 0.2, Math.min(200, y))),
    tidy(Math.max(-edge, Math.min(edge, z))),
  );
  o.yaw = tidy(yaw % (Math.PI * 2));
  o.mesh.rotation.y = o.yaw;
  o.mesh.rotation.z = roll;
  o.mesh.visible = true;
}
// Most windows open somewhere in the room and wait to be found. The rest come
// to you, from any side. None likes to sit on a link or on another window.
function position(w, personal = rng() < 0.35) {
  if (!pose) return scatter(w);
  const at = pose ?? entrance;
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
    const n = covers(w) + crowds(w) + (near(x, z, w.w) < 0 ? 1 : 0);
    if (n < best) {
      best = n;
      spot = next;
    }
  }
  if (!spot) return position(w, true);
  place(w, ...spot);
  w.drift = rng() < 0.25 ? 0.1 + rng() * 0.25 : 0;
}
// In plain Walk nobody says where they are, so windows favour no place and
// face no particular way. They only keep out of each other's.
const near = (x, z, w) => (keith.group.visible ? Math.hypot(x - keith.x, z - keith.z) - REACH - w / 2 : 99);
function scatter(w) {
  let best = -1,
    spot;
  for (let i = 0; i < 12; i++) {
    const x = rng() * 92 - 46,
      z = rng() * 92 - 46,
      size = tidy(0.8 + rng() * rng() * 3);
    const room = Math.min(20, near(x, z, w.full.w * size), ...[...shown, ...open].filter((o) => o !== w).map((o) => Math.hypot(o.mesh.position.x - x, o.mesh.position.z - z) - (o.w + w.full.w * size) / 2));
    // The slogan and Keith are the only things they should not stand in front of.
    place(w, x, (1.2 + rng() * 1.2) * size + (rng() < 0.3 ? rng() * 14 : 0), z, rng() * Math.PI * 2, size, rng() < 0.3 ? tidy((rng() - 0.5) * 0.3) : 0);
    const score = room - (sights().some((s) => overlap(seen(s), seen(w)) > 0.02) ? 100 : 0);
    if (!spot || score > best) {
      best = score;
      spot = [w.mesh.position.x, w.mesh.position.y, w.mesh.position.z, w.yaw, size, w.mesh.rotation.z];
    }
  }
  place(w, ...spot);
  w.drift = rng() < 0.25 ? 0.1 + rng() * 0.25 : 0;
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
  for (const s of [...shown, ...sights()]) {
    const l = seen(s);
    if (l.d > m.d) sum += overlap(l, m) * (shown.includes(s) ? 1 : 4);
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
    if (!m) return;
    w.inner.add(m);
    m.material.color.fromArray(w.hue ? tint(w.hue) : [1, 1, 1]);
    m.position.set(0, y, 0);
    m.visible = true;
    w.worn.push(m);
  };
  w.worn = [];
  const half = w.size.h / 2 - 1 / 32;
  if (rng() < 0.94) wear(spare(bars), half);
  if (rng() < 0.92) wear(spare(rows), -half);
  // Any further title bars pile up on top, clear of what the window says.
  for (let k = 1; k <= w.extra; k++) wear(spare(bars), half + k * BAR);
}
// Some windows are not what they were.
function spoil(w) {
  w.wrong = true;
  const r = rng();
  let x = 1,
    y = 1;
  if (r < 0.25) x = -1;
  else if (r < 0.5) x = y = -1;
  else if (r < 0.65) x = 1.4 + rng() * 0.5;
  else if (r < 0.85) y = 1.5 + rng();
  w.inner.scale.set(tidy(x), tidy(y), 1);
  if (rng() < 0.3) w.extra = 2 + pick(rng, 3);
  measure(w);
  if (r > 0.85 || rng() < 0.5) w.hue = recolour(w.body, rng);
  if (w.hue === "#0000ff") w.hue = "#00ffff"; // black on blue cannot be read
  if (w.hue) w.body.material.color.fromArray(tint(w.hue));
}
// How much room a window needs, whatever shape it has been pulled into.
function measure(w) {
  const pile = (w.extra ?? 0) * BAR;
  w.full.w = w.size.w * Math.abs(w.inner.scale.x);
  w.full.h = (w.size.h + pile) * Math.abs(w.inner.scale.y);
  w.inner.position.y = (-pile / 2) * w.inner.scale.y;
}
function dye(w, hex) {
  w.hue = hex;
  for (const m of [w.body, ...w.worn]) m.material.color.fromArray(tint(hex));
}
function hide(w) {
  w.inner.scale.setScalar(1);
  w.extra = 0;
  measure(w);
  w.body.material.color.setScalar(1);
  w.wrong = w.changed = w.still = false;
  w.hue = w.glide = w.loop = null;
  w.mesh.position.set(0, 24, 0); // well clear of the ground at any size
  w.mesh.visible = false;
  // They stay attached until another window wants them, so tuck them in: what
  // cannot be seen must still not hang below the ground.
  for (const m of w.worn) {
    m.visible = false;
    m.position.y = 0;
  }
}
function another(odd = false) {
  const spare = windows.filter((w) => w.odd === odd && !open.includes(w) && w !== spawn.last);
  // The odd ones can all be out at once.
  return spare[pick(rng, spare.length)] ?? windows.find((w) => !open.includes(w));
}
function spawn(personal) {
  if (open.length >= MOST) {
    const old = open.shift();
    hide(old);
  }
  const wrong = level > 4 && pick(rng, 20) < level,
    odd = wrong && rng() < 0.55;
  const w = another(odd);
  w.wrong = w.odd;
  if (wrong && (!w.odd || rng() < 0.4)) spoil(w);
  position(w, personal);
  dress(w);
  open.push(w);
  // Newcomers do as the others have been told.
  for (const does of Object.keys(mood)) instruct(w, does, open.length);
}
const spotOf = (w) => [w.mesh.position.x, w.mesh.position.y, w.mesh.position.z, w.yaw, w.mesh.scale.x, w.mesh.rotation.z];
function glide(w, change, time = 0.9) {
  const from = spotOf(w),
    to = [...(w.glide?.to ?? from)];
  change(to);
  w.glide = { from, to, t: 0, time };
  w.drift = 0;
}
// What a button does to one window.
function instruct(w, does, i) {
  if (does === "smaller") glide(w, (v) => (v[4] = Math.max(0.2, v[4] * 0.4)));
  else if (does === "more") glide(w, (v) => (v[4] = Math.min(6, v[4] * 1.8)));
  else if (does === "taller" || does === "weight") {
    w.inner.scale.y *= does === "taller" ? 2.25 : 0.5;
    measure(w);
    place(w, ...spotOf(w));
    if (does === "weight") glide(w, (v) => (v[1] = 0), 0.5);
  } else if (does === "turn") {
    w.still = true;
    glide(w, (v) => (v[3] += Math.PI), 1.4);
  } else if (does === "schools") dye(w, ["#ff0000", "#ffff00", "#00ffff", "#00ff00"][i % 4]);
  else if (does === "yellow") dye(w, "#ffff00");
  else if (does === "late") dye(w, "#666699");
  else if (does === "north") {
    // In rows against the far edge, facing out of it.
    w.still = true;
    glide(w, (v) => v.splice(0, 6, ((i % 7) - 3) * 13, 5 + (Math.floor(i / 7) % 2) * 10, -48, 0, 1.9, 0), 1.6);
  } else if (does === "scatter") {
    const from = spotOf(w);
    position(w, false);
    const to = spotOf(w);
    place(w, ...from);
    glide(w, (v) => v.splice(0, 6, ...to), 1.6);
  } else if (does === "damp" || does === "jump" || does === "spin") w.loop = { does, phase: i * 0.7, spot: w.glide?.to ?? spotOf(w), since: clock };
  else return;
  w.changed = true;
}
function rename(w) {
  const next = another(),
    spot = spotOf(w),
    { drift, still } = w;
  hide(w);
  place(next, ...spot);
  dress(next);
  Object.assign(next, { drift, still, changed: true });
  open[open.indexOf(w)] = next;
}
function press(b) {
  buttons = buttons.filter((o) => o !== b);
  held = false;
  said = comment(b, rng);
  statusDue = clock + 11;
  const { does } = b;
  if (does === "reply") return;
  const about = ["north", "rename", "crowd"].includes(does);
  if (does === "decline") {
    open.splice(0).forEach(hide);
    queue = [];
    mood = { decline: true };
  } else if (about) {
    if (mood.decline) mood = {};
    // Something has to be there for it to happen to.
    while (open.length < 5) spawn(true);
    if (does === "crowd") mood.crowd = true;
    if (does === "crowd") for (let k = 0; k < 10; k++) queue.push(k ? clock + k * 0.08 : clock);
    if (does === "rename") [...open].forEach(rename);
  }
  if (["smaller", "more", "taller", "weight", "turn", "schools", "yellow", "late", "north", "damp", "jump", "spin", "scatter"].includes(does)) {
    open.forEach((w, i) => instruct(w, does, i));
    if (does !== "scatter") mood[does] = true;
  }
  perform(b, { page: book[here], book, floor, over, links: shown, at: pose, turn: turned, rng });
  animate(0.05);
  move(0.05);
}
// Windows on their way somewhere, or unable to keep still.
function move(dt) {
  for (const w of open) {
    if (w.glide) {
      const g = w.glide;
      g.t = Math.min(1, g.t + dt / g.time);
      const e = g.t * g.t * (3 - 2 * g.t);
      place(w, ...g.from.map((v, k) => v + (g.to[k] - v) * e));
      if (g.t === 1) w.glide = null;
      if (w.loop) w.loop.spot = spotOf(w);
    } else if (w.loop) {
      const { does, phase, since } = w.loop,
        at = [...w.loop.spot],
        s = clock - since;
      if (does === "spin") at[3] += s * 1.6;
      else if (does === "damp") at[1] += 0.6 + Math.sin(s * 1.6 + phase) * 0.6;
      else at[1] += 1.5 * Math.abs(Math.sin(s * 3 + phase));
      place(w, ...at);
    }
  }
}
function close(w) {
  if (!open.includes(w)) return;
  open = open.filter((o) => o !== w);
  hide(w);
  spawn.last = w;
  if (mood.decline) return;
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
    if (book[here].form || mood.decline) queue = [];
    else if (open.length < USUAL) spawn();
    else {
      // One that was left behind comes to find you.
      const old = open.shift();
      if (!old.changed) position(old, true);
      open.push(old);
    }
  }
  if (queue.length && clock > queue[0]) {
    queue.shift();
    spawn(mood.crowd);
  }
  if (clock > statusDue) {
    if (!held) said = null;
    statusDue = clock + 11;
    status = (status + 1 + pick(rng, statuses.length - 1)) % statuses.length;
  }
  for (const w of open) {
    if (w.glide || w.loop) continue;
    if (pose && !w.still) {
      // Windows keep turning, unhurriedly, to face whoever is here.
      const p = w.mesh.position;
      if (Math.hypot(pose.x - p.x, pose.z - p.z) > 2) {
        const off = Math.atan2(pose.x - p.x, pose.z - p.z) - w.yaw;
        const turn = Math.atan2(Math.sin(off), Math.cos(off));
        if (Math.abs(turn) > 0.25) place(w, p.x, p.y, p.z, w.yaw + Math.sign(turn) * Math.max(1 / 64, 0.6 * dt), w.w / w.full.w, w.mesh.rotation.z);
      }
    }
    if (w.drift) {
      const p = w.mesh.position,
        top = 40 + w.h;
      p.y = p.y < top ? p.y + w.drift * dt : p.y;
    }
  }
  sway(dt, pose);
  move(dt);
  animate(dt);
  for (const { mesh, home, kind, by, rate, phase } of [book[here], ...over].flatMap((p) => p.moving)) {
    if (mesh.hung) continue;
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
  else if (book[here].form && touches(form, x, y, z)) {
    // Pressing one of the boxes marks it. Pressing anything else sends the form.
    const line = Math.floor((46 - (y - form.mesh.position.y) * 16) / 10) - 2;
    if (choices[line]) choose(line);
    else send();
  }
}

// The form is sent, and so are you: along the tour, whichever way is marked.
const send = () => navigate((choice === 2 ? turns++ % 2 : choice) ? onward(graph, here) : back(graph, here));
const options = () => [...choices.map((text, k) => ({ text, choose: k })).filter((o) => o.choose !== choice), { form: true, text: "Send" }];
function choose(k) {
  if (k !== choice) turns = 0;
  choice = k;
  book[here].form.mark.position.y = -10 * k;
  buttons = options();
  held = false;
  said = chosen[k][pick(rng, chosen[k].length)];
  statusDue = clock + 11;
}

// Each room has three buttons, fixed on arrival. Whatever else goes wrong,
// their labels can always be read.
const captions = (labels) => labels.map((l) => ({ ...meaning(l), text: label(l) }));
export function play(player) {
  pose = player;
  // If a link has just been followed, these buttons were in some other room.
  const hit = offered && buttons.find((o) => player.pressed.includes(o.text));
  if (hit?.form) send();
  else if (hit?.choose !== undefined) choose(hit.choose);
  else if (hit) press(hit);
  offered = buttons.map((o) => o.text);
  return { actions: offered, status: garble(said ?? statuses[status], level, visit) };
}

export function advance(world) {
  return advanceGraph(world);
}
