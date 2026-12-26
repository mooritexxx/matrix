import * as T from "three";

// Three separate lengths of one grey cable lie in one straight east-west line across the
// plain, drawn clear of all four scrapes and separated by two bare gaps, with the figure on the middle.
const PAIR = 0.65, // radius of each cable of the missing pair
  SINGLE = 0.85, // radius of the single cable
  BEND = PAIR + SINGLE, // tight radius the bend held when the pair was inside it
  FLOOR = 0.5, // thick enough not to flicker against the grass from far away
  DRAG = 9, // how far the whole join was dragged, towards -z
  AXIS_Z = -13.5, // straight east-west line across the plain, well clear of the southeast scrape ridge
  MOST = 365;

const V = (x, y, z) => new T.Vector3(x, y, z);
const short = (list, d) => list.map((v) => Math.round(v * d) / d); // keeps the published snapshot small
const clamp = (x) => Math.min(1, Math.max(0, x));
let struck = [],
  hauls = 0;

function noise(seed) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

// How far the single cable spread sideways before it was straightened, used for the old scrapes.
const spread = (u) => (0.8 * u * u) / (u + 3);

// Straight east-west length lying flat along the axis.
function straightPath(x0, x1, steps = 200) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    pts.push(V(x0 + ((x1 - x0) * i) / steps, SINGLE, 0));
  }
  return pts;
}

function cable(fine, radius, tint, name) {
  // Close rings around the middle length and cut ends, wide ones along the outer lengths.
  const line = [fine[0]];
  let far = 0;
  for (const p of fine) {
    far = p.distanceTo(line[line.length - 1]);
    if (far > (Math.hypot(p.x, p.z) < 13 ? 0.2 : 0.44)) line.push(p);
  }
  if (line[line.length - 1].distanceTo(fine[fine.length - 1]) > 0.01) {
    line.push(fine[fine.length - 1]);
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
    // The middle stretch keeps the darkened wear from where the cable used to bend.
    const worn =
      1 - 0.42 * clamp(1 - (Math.hypot(p.x + 1.25, p.z) - 2.5) / 4.0);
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

// What a cable left on the plain between where it lay first (back) and where the drag
// stopped (front). Every streak runs along the drag; the ridge is what was pushed ahead.
// touch(x) says how firmly the cable lay on the ground there, 0 to 1.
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

// All four scrapes stay where the earlier angled cables and the missing pair dragged across the plain.
function scrapes() {
  const rand = noise(63341),
    slope = 37 / 48,
    dir = Math.hypot(48, 37),
    // where the straight leg of a pair cable would have met x = 0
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
      "Scrape of the missing pair, near leg",
    ),
    scrape(
      -44.5,
      -32,
      (x) => -inner + x * slope,
      (x) => -outer + x * slope - DRAG,
      pairTouch,
      rand,
      "Scrape of the missing pair, far leg",
    ),
  ];
}

// A parted wire springs upward and outward along the worn middle stretch where the bend used to be.
function wire(rand, fine, wornIdx) {
  const k = wornIdx[Math.floor(rand() * wornIdx.length)],
    p = fine[k],
    f = 0.45 + 2.24 * rand(),
    out = V(0, Math.sin(f), Math.cos(f)),
    base = p.clone().addScaledVector(out, SINGLE * 0.88),
    long = 0.65 + 0.85 * rand(),
    lean = V((rand() - 0.5) * 0.45, 0.15 + rand() * 0.4, (rand() - 0.5) * 0.45),
    pts = [];
  for (let i = 0; i <= 4; i++) {
    const s = i / 4,
      q = base
        .clone()
        .addScaledVector(out, long * s)
        .addScaledVector(lean, long * s * s);
    q.y = Math.max(0.1, q.y);
    pts.push(q);
  }
  return pts;
}

// A frayed wire springs from a cut face into the bare gap, stopping well short of the other side.
function endWire(rand, tip, dir) {
  const fwd = dir.clone().normalize(),
    side = V(-fwd.z, 0, fwd.x).normalize(),
    up = V(0, 1, 0),
    angle = rand() * Math.PI * 2,
    r = SINGLE * (0.2 + 0.65 * rand()),
    rad = side
      .clone()
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(up, Math.sin(angle)),
    base = tip.clone().addScaledVector(rad, r),
    out = fwd
      .clone()
      .addScaledVector(rad, 0.25 + 0.45 * rand())
      .addScaledVector(up, 0.08 + 0.22 * rand())
      .normalize(),
    long = 0.65 + 0.95 * rand(),
    curl = side
      .clone()
      .multiplyScalar((rand() - 0.5) * 0.55)
      .addScaledVector(up, -0.3 + 0.65 * rand()),
    pts = [];
  for (let i = 0; i <= 4; i++) {
    const s = i / 4,
      q = base
        .clone()
        .addScaledVector(out, long * s)
        .addScaledVector(curl, long * s * s);
    q.y = Math.max(0.08, q.y);
    pts.push(q);
  }
  return pts;
}

// A visitor-parted wire springs clearly upward and outward from the upper rim of a cut face into the gap.
function struckWire(rand, tip, dir) {
  const fwd = dir.clone().normalize(),
    side = V(-fwd.z, 0, fwd.x).normalize(),
    up = V(0, 1, 0),
    angle = Math.PI * (0.25 + 0.5 * rand()),
    r = SINGLE * (0.55 + 0.35 * rand()),
    rad = side
      .clone()
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(up, Math.sin(angle)),
    base = tip.clone().addScaledVector(rad, r),
    out = fwd
      .clone()
      .addScaledVector(rad, 0.25 + 0.3 * rand())
      .addScaledVector(up, 0.75 + 0.5 * rand())
      .normalize(),
    long = 1.2 + 0.65 * rand(),
    curl = side
      .clone()
      .multiplyScalar((rand() - 0.5) * 0.45)
      .addScaledVector(up, -0.15 + 0.35 * rand()),
    pts = [];
  for (let i = 0; i <= 4; i++) {
    const s = i / 4,
      q = base
        .clone()
        .addScaledVector(out, long * s)
        .addScaledVector(curl, long * s * s);
    q.y = Math.max(0.15, q.y);
    pts.push(q);
  }
  return pts;
}

function pushWire(segments, pts) {
  for (let j = 1; j < pts.length; j++) segments.push(pts[j - 1], pts[j]);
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
  struck = [];
  hauls = 0;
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

  // All three severed lengths now lie straight east-west across the plain with two 4 m gaps.
  const westFine = straightPath(-48.5, -10.0, 260),
    midFine = straightPath(-6.0, 3.5, 95),
    eastFine = straightPath(7.5, 48.5, 280),
    wornIdx = [];
  for (let i = 1; i < midFine.length - 1; i++) {
    const x = midFine[i].x;
    if (x > -4.6 && x < 2.1 && Math.abs(x + 1.25) > 0.6) wornIdx.push(i);
  }

  const westTip = V(-10.0, SINGLE, 0),
    westDir = V(1, 0, 0),
    midWest = V(-6.0, SINGLE, 0),
    midWestDir = V(-1, 0, 0),
    midEast = V(3.5, SINGLE, 0),
    midEastDir = V(1, 0, 0),
    eastTip = V(7.5, SINGLE, 0),
    eastDir = V(-1, 0, 0);

  // All three lengths hold fast in place when hauled.
  const lineGroup = new T.Group();
  lineGroup.add(cable(westFine, SINGLE, 0.74, "West length"));
  lineGroup.add(cable(midFine, SINGLE, 0.74, "Middle length"));
  lineGroup.add(cable(eastFine, SINGLE, 0.74, "East length"));

  const segs = [],
    ink = new T.LineBasicMaterial({ color: 0x4a4640 });
  for (let i = 0; i < 9; i++) pushWire(segs, wire(rand, midFine, wornIdx));
  for (let i = 0; i < 12; i++) {
    pushWire(segs, endWire(rand, westTip, westDir));
    pushWire(segs, endWire(rand, midWest, midWestDir));
    pushWire(segs, endWire(rand, midEast, midEastDir));
    pushWire(segs, endWire(rand, eastTip, eastDir));
  }

  // One more wire has parted for everyone on each world day.
  const parted = Math.min(
    MOST,
    Math.max(0, Math.floor(Number(world?.state?.parted) || 0)),
  );
  for (let i = 0; i < parted; i++) {
    const slot = i % 5;
    if (slot === 0) pushWire(segs, wire(rand, midFine, wornIdx));
    else if (slot === 1) pushWire(segs, endWire(rand, midWest, midWestDir));
    else if (slot === 2) pushWire(segs, endWire(rand, midEast, midEastDir));
    else if (slot === 3) pushWire(segs, endWire(rand, westTip, westDir));
    else pushWire(segs, endWire(rand, eastTip, eastDir));
  }

  const wires = new T.LineSegments(
    new T.BufferGeometry().setFromPoints(segs),
    ink,
  );
  wires.name = "Parted wires";
  lineGroup.add(wires);

  // These part at the cut ends under one visitor's hands while the line refuses to move.
  const own = noise(65326),
    ends = [
      [eastTip, eastDir],
      [midEast, midEastDir],
      [midWest, midWestDir],
      [westTip, westDir],
    ],
    struckMat = new T.LineBasicMaterial({ color: 0xc2410c });
  for (let i = 0; i < 24; i++) {
    const [tip, dir] = ends[i % ends.length];
    const w = new T.Line(
      new T.BufferGeometry().setFromPoints(struckWire(own, tip, dir)),
      struckMat,
    );
    w.name = "Wire parted by a visitor";
    w.visible = false;
    struck.push(w);
    lineGroup.add(w);
  }

  const watcher = figure();
  watcher.position.set(-1.25, SINGLE + SINGLE - 0.05, 0);
  watcher.rotation.y = 0.2;
  lineGroup.add(watcher);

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

  lineGroup.position.set(0, FLOOR - 0.05, AXIS_Z);
  root.add(lineGroup);
  return root;
}

export const clickTone = 82;

export function onClick() {
  if (hauls < struck.length) {
    struck[hauls++].visible = true;
  }
}

export function advance(world) {
  const before = Number(world?.state?.parted) || 0;
  return { parted: Math.min(MOST, before + 1) };
}
