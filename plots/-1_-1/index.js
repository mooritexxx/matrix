import * as T from "three";

// Seen from above, two lines cross. Up close, neither does: each cable arrives, bends
// around the other and leaves on the side it came from. Only the pull holds them.
const PAIR = 0.65, // radius of each cable of the pair
  SINGLE = 0.85, // radius of the single cable
  BEND = PAIR + SINGLE, // they touch, so this is as tight as the bends can be
  H = BEND + SINGLE + 0.05, // height of the join
  FLOOR = 0.5, // thick enough not to flicker against the grass from far away
  DRAG = 9, // how far the whole join has been dragged, towards -z
  MOST = 365;

const V = (x, y, z) => new T.Vector3(x, y, z);
const short = (list, d) => list.map((v) => Math.round(v * d) / d); // keeps the published snapshot small
const clamp = (x) => Math.min(1, Math.max(0, x));
let west,
  east,
  struck,
  load = 0,
  hauls = 0,
  visited = false;

function noise(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

// The pair lies flat, comes from the west and goes back west.
function pairPath(radius) {
  const dir = Math.hypot(48, 37),
    out = V(-48 / dir, 0, 37 / dir),
    turn = Math.acos(37 / dir),
    leg = 58.5,
    half = [];
  for (let i = 0; i <= 8; i++) {
    const a = (turn * i) / 8;
    half.push(V(radius * Math.cos(a), H, radius * Math.sin(a)));
  }
  const from = half[8];
  for (let i = 1; i <= 24; i++) {
    const s = i / 24;
    half.push(
      V(
        from.x + out.x * leg * s,
        PAIR + (H - PAIR) * (1 - s) ** 2,
        from.z + out.z * leg * s,
      ),
    );
  }
  return half
    .slice(1)
    .reverse()
    .map((p) => V(p.x, p.y, -p.z))
    .concat(half);
}

// How far the single cable has spread sideways, u metres out from its bend.
const spread = (u) => (0.8 * u * u) / (u + 3);

// The single cable stands on edge, comes from the east, drops through the pair, goes back.
function singlePath() {
  const top = [],
    bottom = [],
    bend = [];
  for (let i = 1; i <= 26; i++) {
    const u = 46.5 * (i / 26) ** 1.5,
      z = spread(u),
      w = clamp((u - 2.2) / 44.3);
    top.push(V(BEND + u, SINGLE + (H + BEND - SINGLE) * (1 - w) ** 2, -z));
    bottom.push(V(BEND + u, SINGLE + (H - BEND - SINGLE) * (1 - w), z));
  }
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI / 2 + (Math.PI * i) / 12;
    bend.push(V(BEND + BEND * Math.cos(a), H + BEND * Math.sin(a), 0));
  }
  return top.reverse().concat(bend, bottom);
}

function cable(points, radius, tint, name) {
  // Close rings where the cable works, wide ones where it only carries.
  const curve = new T.CatmullRomCurve3(points, false, "centripetal"),
    fine = curve.getPoints(900),
    line = [fine[0]];
  let far = 0;
  for (const p of fine) {
    far = p.distanceTo(line[line.length - 1]);
    if (far > (Math.hypot(p.x, p.z) < 7 ? 0.16 : 0.42)) line.push(p);
  }
  const n = 30,
    pos = [],
    col = [],
    index = [],
    side = V(0, 1, 0),
    across = V(0, 0, 0);
  const tangent = V(0, 0, 0);
  let run = 0;
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)],
      b = line[Math.min(line.length - 1, i + 1)];
    tangent.copy(b).sub(a).normalize();
    side.addScaledVector(tangent, -side.dot(tangent)).normalize();
    across.crossVectors(tangent, side);
    if (i) run += p.distanceTo(a);
    const worn = 1 - 0.42 * clamp(1 - (p.length() - 2.5) / 5);
    for (let j = 0; j <= n; j++) {
      // The grid turns with the strands, so every groove stays a line.
      const lay = (j / n) * Math.PI * 2,
        f = lay + (run / 9) * Math.PI * 2,
        strand = Math.abs(Math.cos(3 * lay)),
        r = radius * (0.86 + 0.14 * Math.sqrt(strand)),
        c = Math.cos(f) * r,
        s = Math.sin(f) * r,
        shade = tint * worn * (0.42 + 0.58 * Math.sqrt(strand));
      pos.push(
        p.x + side.x * c + across.x * s,
        Math.max(0, p.y + side.y * c + across.y * s),
        p.z + side.z * c + across.z * s,
      );
      col.push(shade, shade * 0.985, shade * 0.95);
      if (i && j < n) {
        const q = i * (n + 1) + j,
          o = q - n - 1;
        index.push(o, q, o + 1, q, q + 1, o + 1);
      }
    }
  });
  for (const [ring, flip] of [
    [0, false],
    [line.length - 1, true],
  ]) {
    const centre = pos.length / 3,
      p = line[ring];
    pos.push(p.x, p.y, p.z);
    col.push(0.2, 0.2, 0.19);
    for (let j = 0; j < n; j++) {
      const q = ring * (n + 1) + j;
      index.push(centre, flip ? q + 1 : q, flip ? q : q + 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(short(pos, 512), 3));
  g.setAttribute("color", new T.Float32BufferAttribute(short(col, 64), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  g.setAttribute(
    "normal",
    new T.Float32BufferAttribute(
      short(Array.from(g.attributes.normal.array), 64),
      3,
    ),
  );
  const m = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.8,
      metalness: 0.05,
      side: T.DoubleSide,
    }),
  );
  m.name = name;
  return m;
}

// What a cable leaves on the plain between where it lay (back) and where it lies now
// (front). Every streak runs along the drag; the ridge is what was pushed ahead of it.
// touch(x) says how firmly the cable lies on the ground there, 0 to 1.
function scrape(x0, x1, back, front, touch, rand, name) {
  const columns = Math.ceil((x1 - x0) / 0.16),
    ridge = [
      // metres past the cable's middle, height
      [0.5, 0.1],
      [0.85, 0.42],
      [1.15, 0.6],
      [1.4, 0.5],
      [1.7, 0.2],
      [2, 0],
    ],
    along = 6,
    rows = along + 2 + ridge.length,
    pos = [],
    col = [],
    index = [];
  let streak = 0.5;
  for (let i = 0; i <= columns; i++) {
    const x = x0 + ((x1 - x0) * i) / columns,
      from = back(x) + 0.35 * rand(),
      to = front(x),
      k = touch(x),
      rim = i === 0 || i === columns;
    streak = 0.35 * streak + 0.65 * rand();
    const heap =
      k *
      clamp(
        0.55 + 0.25 * Math.sin(x * 1.9 + 2 * Math.sin(x * 0.7)) + 0.3 * rand(),
      );
    for (let j = 0; j < rows; j++) {
      let y, z, grey;
      if (j === 0) {
        y = -0.01;
        z = from + 0.12;
        grey = 0.2 * k;
      } else if (j <= along + 1) {
        const s = (j - 1) / along;
        y = 0.05 + 0.07 * streak * k;
        z = from + (to - from) * s;
        grey = k * (0.3 + 0.55 * streak + 0.15 * s);
      } else {
        const [ahead, high] = ridge[j - along - 2];
        y = high ? 0.05 + high * heap : -0.01;
        z = to - ahead;
        grey = k * (0.65 + 0.35 * streak);
      }
      const shade = 0.86 + (0.3 - 0.86) * clamp(grey);
      pos.push(x, FLOOR + (rim ? -0.01 : y), z);
      col.push(shade, shade * 0.99, shade * 0.965);
      if (i && j) {
        const d = i * rows + j,
          b = d - 1,
          c = d - rows,
          a = c - 1;
        index.push(a, b, c, b, d, c);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(short(pos, 512), 3));
  g.setAttribute("color", new T.Float32BufferAttribute(short(col, 128), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  g.setAttribute(
    "normal",
    new T.Float32BufferAttribute(
      short(Array.from(g.attributes.normal.array), 64),
      3,
    ),
  );
  const m = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.7,
      side: T.DoubleSide,
    }),
  );
  m.name = name;
  return m;
}

// Only the parts that lie on the ground leave anything: one whole leg of the single
// cable, and the far ends of the other three legs.
function scrapes() {
  const rand = noise(63341),
    slope = 37 / 48,
    dir = Math.hypot(48, 37),
    // where the straight leg of a pair cable would meet x = 0
    start = (r) => r * (48 / dir) + r * (37 / dir) * slope,
    inner = start(BEND),
    outer = start(BEND + 2 * PAIR),
    pairTouch = (x) => clamp((-x - 32) / 7),
    out = (x) => spread(Math.max(0, x - BEND));
  return [
    scrape(
      0.9,
      48,
      (x) => out(x),
      (x) => out(x) - DRAG,
      (x) => clamp((x - 0.4) / 1.5),
      rand,
      "Scrape of the single cable, lower leg",
    ),
    scrape(
      37,
      48,
      (x) => -out(x),
      (x) => -out(x) - DRAG,
      (x) => clamp((x - 36.5) / 6),
      rand,
      "Scrape of the single cable, upper leg",
    ),
    scrape(
      -44.5,
      -32,
      (x) => outer - x * slope,
      (x) => inner - x * slope - DRAG,
      pairTouch,
      rand,
      "Scrape of the pair, near leg",
    ),
    scrape(
      -44.5,
      -32,
      (x) => -inner + x * slope,
      (x) => -outer + x * slope - DRAG,
      pairTouch,
      rand,
      "Scrape of the pair, far leg",
    ),
  ];
}

// A parted wire stands up where the single cable is bent hardest.
function wire(rand) {
  const a = Math.PI * (0.42 + 0.62 * rand()),
    f = (rand() - 0.5) * 2.5,
    out = V(Math.cos(a) * Math.cos(f), Math.sin(a) * Math.cos(f), Math.sin(f)),
    base = V(
      BEND + BEND * Math.cos(a),
      H + BEND * Math.sin(a),
      0,
    ).addScaledVector(out, SINGLE * 0.9),
    long = 0.35 + 0.9 * rand(),
    lean = V(rand() - 0.5, rand() * 0.8, rand() - 0.5),
    pts = [];
  for (let i = 0; i <= 4; i++) {
    const s = i / 4;
    pts.push(
      base
        .clone()
        .addScaledVector(out, long * s)
        .addScaledVector(lean, long * s * s),
    );
  }
  return pts;
}

function figure() {
  const g = new T.Group(),
    cloth = new T.MeshStandardMaterial({ color: 0x35373a, roughness: 1 });
  const part = (shape, x, y, z, name) => {
    const m = new T.Mesh(shape, cloth);
    m.position.set(x, y, z);
    m.name = name;
    g.add(m);
    return m;
  };
  for (const s of [-1, 1]) {
    part(
      new T.CylinderGeometry(0.095, 0.075, 0.86, 8),
      s * 0.11,
      0.45,
      0,
      "Leg",
    );
    part(new T.BoxGeometry(0.12, 0.09, 0.27), s * 0.11, 0.045, 0.05, "Shoe");
    part(
      new T.CylinderGeometry(0.065, 0.05, 0.68, 8),
      s * 0.27,
      1.12,
      0.02,
      "Arm",
    ).rotation.z = s * 0.13;
  }
  part(
    new T.CylinderGeometry(0.21, 0.24, 0.7, 10),
    0,
    1.14,
    0,
    "Coat",
  ).scale.z = 0.68;
  part(new T.SphereGeometry(0.21, 10, 6), 0, 1.46, 0, "Shoulders").scale.set(
    1,
    0.45,
    0.68,
  );
  part(new T.SphereGeometry(0.125, 12, 9), 0, 1.68, 0.03, "Head");
  return g;
}

export function build(world) {
  const root = new T.Group(),
    rand = noise(63328);

  const plain = new T.BoxGeometry(99, FLOOR, 99, 48, 1, 48),
    tone = [];
  for (let i = 0; i < plain.attributes.position.count; i++) {
    const x = plain.attributes.position.getX(i),
      z = plain.attributes.position.getZ(i);
    const c =
      0.83 +
      0.035 * Math.sin(x * 0.21 + 2 * Math.sin(z * 0.13)) +
      0.03 * Math.sin(z * 0.37 + x * 0.11) +
      0.03 * rand();
    tone.push(c, c * 0.99, c * 0.965);
  }
  plain.setAttribute(
    "color",
    new T.Float32BufferAttribute(short(tone, 128), 3),
  );
  const ground = new T.Mesh(
    plain,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
  );
  ground.position.y = FLOOR / 2;
  ground.name = "Plain";
  root.add(ground);
  for (const mark of scrapes()) root.add(mark);

  west = new T.Group();
  west.add(cable(pairPath(BEND), PAIR, 1, "Pair, inner cable"));
  west.add(cable(pairPath(BEND + 2 * PAIR), PAIR, 0.94, "Pair, outer cable"));
  east = new T.Group();
  east.add(cable(singlePath(), SINGLE, 0.74, "Single cable"));

  // One more wire has parted for everyone on each world day.
  const parted = Math.min(
    MOST,
    Math.max(0, Math.floor(Number(world?.state?.parted) || 0)),
  );
  const segments = [],
    ink = new T.LineBasicMaterial({ color: 0x4a4640 });
  for (let i = 0; i < 9 + parted; i++) {
    const p = wire(rand);
    for (let j = 1; j < p.length; j++) segments.push(p[j - 1], p[j]);
  }
  const wires = new T.LineSegments(
    new T.BufferGeometry().setFromPoints(segments),
    ink,
  );
  wires.name = "Parted wires";
  east.add(wires);

  // These part under the hands of one visitor and are whole again for the next.
  const own = noise(275);
  struck = [];
  for (let i = 0; i < 24; i++) {
    const w = new T.Line(
      new T.BufferGeometry().setFromPoints(wire(own)),
      new T.LineBasicMaterial({ color: 0xc2410c }),
    );
    w.name = "Wire parted by a visitor";
    w.visible = false;
    struck.push(w);
    east.add(w);
  }

  const watcher = figure();
  watcher.position.set(1.55, H + BEND + SINGLE - 0.05, 0);
  watcher.rotation.y = 0.3;
  east.add(watcher);

  // The second figure of the picture is missing. This is where it stood.
  for (const s of [-1, 1]) {
    const print = new T.Mesh(
      new T.CircleGeometry(0.15, 16).rotateX(-Math.PI / 2),
      new T.MeshStandardMaterial({ color: 0x77736b, roughness: 1 }),
    );
    print.scale.set(0.45, 1, 1);
    print.position.set(3 + s * 0.13, FLOOR + 0.02, 14);
    print.name = "Place of the second figure";
    print.userData.collision = "passable";
    root.add(print);
  }
  west.position.y = east.position.y = FLOOR - 0.05;
  west.position.z = east.position.z = -DRAG;
  root.add(west, east);
  return root;
}

export const clickTone = 82;

export function onVisit(near) {
  visited = near;
}

export function onClick() {
  load = 1;
  if (hauls < struck.length) struck[hauls++].visible = true;
}

export function update(t, dt) {
  load *= Math.exp(-dt * 1.6);
  const steady = (visited ? 0.035 : 0.015) * (1 + Math.sin(t * 0.7)),
    shake = load * 0.05 * Math.sin(t * 23),
    pull = Math.max(0, steady + load * 0.13 + shake);
  west.position.x = -pull * 0.5;
  east.position.x = pull * 0.5;
}

export function advance(world) {
  const before = Number(world?.state?.parted) || 0;
  return { parted: Math.min(MOST, before + 1) };
}
