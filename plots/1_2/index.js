import * as THREE from 'three';

// The Lamplit Library — a small stone-and-timber cottage library at dusk.
// A golden retriever sleeps on the step, a hummingbird works the feeder,
// and the fire is always lit. Come sit by it.

let fireLight, windowLight, flames = [], tail, head, bird, wings = [];
let wagUntil = -1, dartUntil = -1, clock = 0;
const DOG = new THREE.Vector3(2.6, 0.6, 3.4);
const FEEDER = new THREE.Vector3(-7.5, 2.2, 6.5);

const M = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, ...o });

function box(g, w, h, d, x, y, z, mat, name, ry = 0, rz = 0, rx = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.name = name; g.add(m); return m;
}
function cyl(g, rt, rb, h, x, y, z, mat, name, seg = 10, rx = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z); m.rotation.x = rx; m.rotation.z = rz; m.name = name; g.add(m); return m;
}
function sph(g, r, x, y, z, mat, name, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat);
  m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.name = name; g.add(m); return m;
}
function cone(g, r, h, x, y, z, mat, name, rx = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), mat);
  m.position.set(x, y, z); m.rotation.x = rx; m.rotation.z = rz; m.name = name; g.add(m); return m;
}

export function build(world) {
  const g = new THREE.Group();
  g.name = 'lamplit-library';

  const stone = M(0x8a7f72), stoneDark = M(0x6e6357), timber = M(0x5d4128),
    wood = M(0x7a5a38), roofMat = M(0x4a3a52), cream = M(0xe8dcc4),
    glow = M(0xffc46b, { emissive: 0xffa63d, emissiveIntensity: 1.6 }),
    grass = M(0x3d5a3a), leaf = M(0x2f5233), leafLight = M(0x47703f),
    gold = M(0xd9a85c), goldDark = M(0xb98343), red = M(0xb23a48);

  // --- ground, path, dusk sky touches ---
  const ground = new THREE.Mesh(new THREE.CircleGeometry(46, 40), grass);
  ground.rotation.x = -Math.PI / 2; ground.position.y = 0.02; ground.name = 'ground';
  g.add(ground);
  for (let i = 0; i < 7; i++) {
    cyl(g, 0.85, 0.95, 0.12, Math.sin(i * 1.7) * 0.5, 0.07, 4.5 + i * 2.1, stone, 'path-stone', 8);
  }
  sph(g, 2.2, -30, 34, -38, M(0xf4ecd8, { emissive: 0xcfc4a4, emissiveIntensity: 0.7 }), 'moon');
  const starGeo = new THREE.BufferGeometry();
  const pts = [];
  for (let i = 0; i < 220; i++) {
    const a = Math.random() * Math.PI * 2, e = 0.35 + Math.random() * 1.1, r = 44;
    pts.push(Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r);
  }
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xfff2d0, size: 0.35 }));
  stars.name = 'stars'; g.add(stars);

  // --- cottage (centre 0,-4; front faces +Z) ---
  const cx = 0, cz = -4, W = 11, D = 8, H = 4.2;
  box(g, W + 0.6, 0.5, D + 0.6, cx, 0.25, cz, stoneDark, 'foundation');
  box(g, W, H, 0.45, cx, H / 2 + 0.4, cz - D / 2, stone, 'back-wall');
  box(g, 0.45, H, D, cx - W / 2, H / 2 + 0.4, cz, stone, 'west-wall');
  box(g, 0.45, H, D, cx + W / 2, H / 2 + 0.4, cz, stone, 'east-wall');
  // front wall segments around door (x 1.6..3.4) and windows
  box(g, 4.1, H, 0.45, cx - 3.45, H / 2 + 0.4, cz + D / 2, stone, 'front-wall-left');
  box(g, 2.1, H, 0.45, cx + 4.45, H / 2 + 0.4, cz + D / 2, stone, 'front-wall-right');
  box(g, 1.8, 1.1, 0.45, cx + 2.5, H - 0.15, cz + D / 2, stone, 'front-lintel');
  // timber beams
  for (const bx of [-5.5, -2.75, 0, 5.5]) box(g, 0.32, H, 0.55, cx + bx, H / 2 + 0.4, cz + D / 2, timber, 'beam');
  box(g, W + 0.3, 0.35, 0.55, cx, H + 0.35, cz + D / 2, timber, 'top-beam');
  // roof: two slabs + gables
  const roofLen = Math.hypot(W / 2 + 0.9, 2.6);
  const ang = Math.atan2(2.6, W / 2 + 0.9);
  box(g, roofLen, 0.28, D + 1.6, cx - (W / 4 + 0.2), H + 1.65, cz, roofMat, 'roof-west', 0, ang);
  box(g, roofLen, 0.28, D + 1.6, cx + (W / 4 + 0.2), H + 1.65, cz, roofMat, 'roof-east', 0, -ang);
  box(g, 0.5, 0.4, D + 1.7, cx, H + 2.95, cz, timber, 'ridge');
  for (const gz of [cz + D / 2, cz - D / 2]) {
    const shape = new THREE.Shape();
    shape.moveTo(-W / 2, 0); shape.lineTo(W / 2, 0); shape.lineTo(0, 2.55); shape.closePath();
    const gab = new THREE.Mesh(new THREE.ShapeGeometry(shape),
      new THREE.MeshStandardMaterial({ color: 0xe8dcc4, side: THREE.DoubleSide, roughness: 0.9 }));
    gab.position.set(cx, H + 0.4, gz); gab.name = 'gable'; g.add(gab);
  }
  // chimney with a curl of smoke spheres
  box(g, 1.1, 3.4, 1.1, cx + 3.6, H + 2.2, cz - 1.5, stoneDark, 'chimney');
  for (let i = 0; i < 4; i++)
    sph(g, 0.35 + i * 0.16, cx + 3.6 + i * 0.35, H + 4.3 + i * 0.75, cz - 1.5,
      M(0xcfd4dd, { transparent: true, opacity: 0.45 - i * 0.08 }), 'smoke');

  // door, step, glowing windows with cross frames
  box(g, 1.7, 3.1, 0.18, cx + 2.5, 1.95, cz + D / 2 + 0.05, timber, 'door');
  sph(g, 0.09, cx + 3.15, 1.95, cz + D / 2 + 0.22, M(0xc9a227, { metalness: 0.7, roughness: 0.35 }), 'doorknob');
  box(g, 3.4, 0.35, 1.7, cx + 2.5, 0.18, cz + D / 2 + 0.9, stone, 'step');
  const win = (x, y, z, ry = 0) => {
    const wg = new THREE.Group(); wg.position.set(x, y, z); wg.rotation.y = ry; g.add(wg);
    box(wg, 1.7, 2.0, 0.14, 0, 0, 0, glow, 'window-glow');
    box(wg, 1.9, 0.18, 0.2, 0, 1.05, 0, timber, 'win-frame');
    box(wg, 1.9, 0.18, 0.2, 0, -1.05, 0, timber, 'win-frame');
    box(wg, 0.14, 2.0, 0.18, 0, 0, 0.02, timber, 'win-mullion');
    box(wg, 1.7, 0.14, 0.18, 0, 0, 0.02, timber, 'win-mullion');
    box(wg, 2.1, 0.22, 0.5, 0, -1.25, 0.15, wood, 'flower-box');
    for (let i = -1; i <= 1; i++) sph(wg, 0.19, i * 0.5, -1.05, 0.2, i % 2 ? red : M(0xe58bb1), 'window-rose');
  };
  win(cx - 3.4, 2.6, cz + D / 2 + 0.28);
  win(cx + 4.5, 2.6, cz + D / 2 + 0.28);
  win(cx - W / 2 - 0.28, 2.6, cz, -Math.PI / 2);
  win(cx + W / 2 + 0.28, 2.6, cz + 1, Math.PI / 2);
  windowLight = new THREE.PointLight(0xffb85c, 90, 24, 1.5);
  windowLight.position.set(cx, 2.8, cz + 2); windowLight.name = 'window-light'; g.add(windowLight);

  // --- inside: bookshelves, reading chair, lamp (seen through windows/door) ---
  const bookCols = [0x8c3b2e, 0x2e5a6b, 0xc9a227, 0x4a6741, 0x6b3a5d, 0xb56a32, 0x33526b, 0x7d2e3f];
  const shelf = (x, z, ry) => {
    const sg = new THREE.Group(); sg.position.set(x, 0.5, z); sg.rotation.y = ry; g.add(sg);
    box(sg, 3.2, 3.4, 0.5, 0, 1.7, -0.1, timber, 'shelf-back');
    for (let s = 0; s < 4; s++) {
      box(sg, 3.2, 0.12, 0.55, 0, 0.35 + s * 0.82, 0.05, wood, 'shelf-board');
      let bx = -1.45;
      while (bx < 1.35) {
        const bw = 0.3 + Math.random() * 0.18, bh = 0.5 + Math.random() * 0.24;
        box(sg, bw, bh, 0.36, bx + bw / 2, 0.41 + s * 0.82 + bh / 2, 0.08,
          M(bookCols[(Math.random() * bookCols.length) | 0]), 'book');
        bx += bw + 0.03;
      }
    }
  };
  shelf(cx - 3.2, cz - D / 2 + 0.75, 0);
  shelf(cx + 0.4, cz - D / 2 + 0.75, 0);
  shelf(cx - W / 2 + 0.75, cz - 0.5, Math.PI / 2);
  // armchair + lamp + rug
  box(g, 1.3, 0.55, 1.2, cx + 3.4, 0.85, cz - 0.6, M(0x7d3b4a), 'chair-seat');
  box(g, 1.3, 1.5, 0.35, cx + 3.4, 1.6, cz - 1.25, M(0x7d3b4a), 'chair-back');
  cyl(g, 0.07, 0.07, 1.7, cx + 4.6, 1.35, cz - 0.6, timber, 'lamp-pole');
  cone(g, 0.55, 0.7, cx + 4.6, 2.4, cz - 0.6, glow, 'lamp-shade');
  cyl(g, 2.0, 2.0, 0.06, cx + 1.2, 0.53, cz - 0.4, M(0x8c4a3a), 'rug', 24);

  // --- golden retriever asleep on the step (click: wag + head lift) ---
  const dog = new THREE.Group(); dog.position.copy(DOG); dog.rotation.y = -0.5; g.add(dog);
  sph(dog, 0.62, 0, 0.28, 0, gold, 'dog-body', 1.35, 0.72, 0.95);
  head = new THREE.Group(); head.position.set(0.85, 0.42, 0.1); dog.add(head);
  sph(head, 0.4, 0, 0, 0, gold, 'dog-head', 1, 0.92, 0.95);
  sph(head, 0.24, 0.38, -0.12, 0, goldDark, 'dog-snout', 1.25, 0.75, 0.8);
  sph(head, 0.09, 0.66, -0.06, 0, M(0x2b2118), 'dog-nose');
  sph(head, 0.07, 0.3, 0.14, 0.26, M(0x2b2118), 'dog-eye');
  sph(head, 0.07, 0.3, 0.14, -0.26, M(0x2b2118), 'dog-eye');
  sph(head, 0.26, -0.12, -0.08, 0.38, goldDark, 'dog-ear', 0.7, 1.15, 0.45);
  sph(head, 0.26, -0.12, -0.08, -0.38, goldDark, 'dog-ear', 0.7, 1.15, 0.45);
  for (const [lx, lz] of [[0.55, 0.42], [0.55, -0.42], [-0.6, 0.45], [-0.6, -0.45]])
    sph(dog, 0.2, lx, 0.1, lz, goldDark, 'dog-paw', 1.5, 0.55, 0.8);
  tail = new THREE.Group(); tail.position.set(-0.8, 0.4, 0); dog.add(tail);
  const tailMesh = sph(tail, 0.2, -0.5, 0.05, 0, gold, 'dog-tail', 2.4, 0.6, 0.7);
  tailMesh.rotation.z = 0.35;

  // --- fire pit with logs to sit on ---
  const fx = -3.5, fz = 7.5;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    sph(g, 0.34, fx + Math.cos(a) * 1.25, 0.28, fz + Math.sin(a) * 1.25, stoneDark, 'fire-stone', 1, 0.75, 1);
  }
  for (let i = 0; i < 5; i++)
    cyl(g, 0.13, 0.15, 1.7, fx, 0.45, fz, timber, 'fire-log', 7, Math.PI / 2.4, (i / 5) * Math.PI);
  const flameMats = [M(0xff7b2e, { emissive: 0xff5a00, emissiveIntensity: 2.2, transparent: true, opacity: 0.92 }),
                    M(0xffc46b, { emissive: 0xffa63d, emissiveIntensity: 2.4, transparent: true, opacity: 0.95 })];
  flames = [cone(g, 0.62, 1.7, fx, 1.05, fz, flameMats[0], 'flame'),
            cone(g, 0.4, 1.25, fx + 0.15, 0.9, fz - 0.1, flameMats[1], 'flame'),
            cone(g, 0.3, 0.95, fx - 0.3, 0.75, fz + 0.2, flameMats[1], 'flame')];
  fireLight = new THREE.PointLight(0xff8c3a, 80, 24, 1.5);
  fireLight.position.set(fx, 1.6, fz); fireLight.name = 'fire-light'; g.add(fireLight);
  for (const [lx, lz, ry] of [[fx - 2.6, fz + 0.6, 0.4], [fx + 2.7, fz + 0.4, -0.5], [fx + 0.2, fz + 3.0, Math.PI / 2]])
    cyl(g, 0.42, 0.42, 3.0, lx, 0.42, lz, wood, 'sitting-log', 9, 0, Math.PI / 2).rotation.y = ry;

  // --- hummingbird feeder (click: the bird darts) ---
  cyl(g, 0.07, 0.09, 3.0, FEEDER.x, 1.5, FEEDER.z, timber, 'feeder-pole');
  cyl(g, 0.34, 0.42, 0.75, FEEDER.x, FEEDER.y + 0.35, FEEDER.z, red, 'feeder', 12);
  cone(g, 0.55, 0.4, FEEDER.x, FEEDER.y + 0.92, FEEDER.z, red, 'feeder-roof');
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    sph(g, 0.11, FEEDER.x + Math.cos(a) * 0.42, FEEDER.y - 0.05, FEEDER.z + Math.sin(a) * 0.42,
      M(0xffd166), 'feeder-port');
  }
  bird = new THREE.Group(); bird.position.set(FEEDER.x + 0.85, FEEDER.y + 0.15, FEEDER.z); g.add(bird);
  sph(bird, 0.2, 0, 0, 0, M(0x2e8b6e, { emissive: 0x14532d, emissiveIntensity: 0.5 }), 'bird-body', 1.5, 0.9, 0.85);
  sph(bird, 0.14, 0.3, 0.1, 0, M(0x37b98a), 'bird-head');
  cone(bird, 0.045, 0.5, 0.62, 0.08, 0, M(0x333333), 'bird-beak', 0, -Math.PI / 2);
  sph(bird, 0.1, 0.36, 0.02, 0, red, 'bird-throat', 0.7, 0.9, 0.9);
  cone(bird, 0.16, 0.55, -0.42, -0.05, 0, M(0x256b54), 'bird-tail', 0, Math.PI / 2.3);
  wings = [];
  for (const s of [1, -1]) {
    const w = new THREE.Group(); w.position.set(0, 0.14, 0.08 * s); bird.add(w);
    const wm = box(w, 0.5, 0.03, 0.62, -0.05, 0, 0.34 * s,
      M(0xcfe8dd, { transparent: true, opacity: 0.55 }), 'bird-wing');
    wm.userData.collision = 'passable';
    wings.push(w);
  }
  bird.rotation.y = Math.PI; // beak toward the feeder

  // --- garden: rose beds, wisteria arch, bench facing the Roman corner (north) ---
  const bed = (x, z, ry) => {
    const bg = new THREE.Group(); bg.position.set(x, 0, z); bg.rotation.y = ry; g.add(bg);
    box(bg, 4.4, 0.5, 1.6, 0, 0.25, 0, M(0x4a3524), 'bed-soil');
    box(bg, 4.6, 0.35, 0.18, 0, 0.35, 0.85, wood, 'bed-edge');
    box(bg, 4.6, 0.35, 0.18, 0, 0.35, -0.85, wood, 'bed-edge');
    for (let i = 0; i < 4; i++) {
      sph(bg, 0.6, -1.65 + i * 1.1, 0.85, (i % 2 ? 0.3 : -0.3), leaf, 'rose-bush', 1, 0.8, 1);
      for (let r = 0; r < 2; r++)
        sph(bg, 0.13, -1.65 + i * 1.1 + Math.sin(r * 2.4 + i) * 0.42, 1.05 + (r % 2) * 0.22,
          (i % 2 ? 0.3 : -0.3) + Math.cos(r * 2.4 + i) * 0.42,
          r % 2 ? red : M(0xe58bb1), 'rose');
    }
  };
  bed(8.5, 4.5, 0.25); bed(-9.5, -1, Math.PI / 2.2); bed(9.0, -6.5, -0.3);
  // wisteria arch over the path
  for (const s of [1, -1]) cyl(g, 0.14, 0.16, 3.6, s * 1.7, 1.8, 13.5, timber, 'arch-post');
  const arch = new THREE.Mesh(new THREE.TorusGeometry(1.7, 0.13, 8, 18, Math.PI), timber);
  arch.position.set(0, 3.6, 13.5); arch.name = 'arch-top'; g.add(arch);
  for (let i = 0; i < 9; i++) {
    const a = (i / 8) * Math.PI;
    cone(g, 0.2, 0.85, Math.cos(a) * 1.7, 3.35 + Math.sin(a) * 1.7, 13.5 + Math.sin(i * 3.1) * 0.25,
      M(i % 2 ? 0x9b7ec8 : 0xb79ede), 'wisteria', Math.PI);
    sph(g, 0.3, Math.cos(a) * 1.85, 3.75 + Math.sin(a) * 1.85, 13.5, leafLight, 'arch-leaf', 1, 0.7, 1);
  }
  // bench, facing north toward the neighbour's Roman corner
  const bench = new THREE.Group(); bench.position.set(7.5, 0, -13); bench.rotation.y = Math.PI; g.add(bench);
  box(bench, 2.6, 0.16, 0.75, 0, 0.65, 0, wood, 'bench-seat');
  box(bench, 2.6, 0.7, 0.14, 0, 1.15, -0.42, wood, 'bench-back', 0, 0, -0.18);
  for (const s of [1, -1]) box(bench, 0.18, 0.65, 0.7, s * 1.1, 0.34, 0, timber, 'bench-leg');
  cyl(g, 0.06, 0.08, 2.6, 9.4, 1.3, -13.2, timber, 'lantern-pole');
  box(g, 0.42, 0.55, 0.42, 9.4, 2.85, -13.2, glow, 'lantern');
  cone(g, 0.45, 0.4, 9.4, 3.3, -13.2, timber, 'lantern-cap');

  // trees + bushes to soften the edges
  const tree = (x, z, s) => {
    cyl(g, 0.32 * s, 0.45 * s, 3.4 * s, x, 1.7 * s, z, timber, 'tree-trunk');
    sph(g, 2.1 * s, x, 4.4 * s, z, leaf, 'tree-crown', 1, 0.9, 1);
    sph(g, 1.5 * s, x + 1.2 * s, 3.6 * s, z + 0.5 * s, leafLight, 'tree-crown');
    sph(g, 1.3 * s, x - 1.2 * s, 3.8 * s, z - 0.4 * s, leaf, 'tree-crown');
  };
  tree(-13, -9, 1.15); tree(13.5, -10, 1.0); tree(-14, 9, 0.9); tree(14.5, 8, 1.05); tree(-8, -15, 0.85);
  for (const [bx, bz] of [[-6.8, 0.8], [6.8, 0.8], [-6.5, -8.5], [11, 12], [-11, 13]])
    sph(g, 0.85, bx, 0.68, bz, leaf, 'bush', 1.2, 0.75, 1);

  // (island renderer: point lights only, max two — window + fire)
  return g;
}

export function update(t, dt) {
  clock = t;
  const flick = 0.85 + Math.sin(t * 11) * 0.08 + Math.sin(t * 23 + 1.7) * 0.07;
  if (fireLight) fireLight.intensity = 80 * flick;
  if (windowLight) windowLight.intensity = 90 * (0.96 + Math.sin(t * 2.3) * 0.04);
  flames.forEach((f, i) => {
    f.scale.set(1, flick + Math.sin(t * 9 + i * 2.1) * 0.12, 1);
    f.rotation.y = t * (1.2 + i * 0.5);
  });
  // retriever: slow breathing, tail wag + head lift after a click
  const wagging = t < wagUntil;
  if (tail) tail.rotation.y = wagging ? Math.sin(t * 14) * 0.55 : Math.sin(t * 1.4) * 0.08;
  if (head) head.position.y = 0.42 + (wagging ? 0.3 : Math.sin(t * 1.1) * 0.02);
  // hummingbird: hover, wings a blur; darts in a loop after a click
  if (bird) {
    if (t < dartUntil) {
      const a = t * 6.5;
      bird.position.set(FEEDER.x + Math.cos(a) * 2.6, FEEDER.y + 0.5 + Math.sin(t * 9) * 0.5,
        FEEDER.z + Math.sin(a) * 2.6);
      bird.rotation.y = -a;
    } else {
      bird.position.set(FEEDER.x + 0.85 + Math.sin(t * 2.2) * 0.12,
        FEEDER.y + 0.15 + Math.sin(t * 7) * 0.07, FEEDER.z + Math.cos(t * 1.7) * 0.1);
      bird.rotation.y = Math.PI + Math.sin(t * 2.2) * 0.2;
    }
    wings.forEach((w, i) => { w.rotation.x = Math.sin(t * 55 + i * Math.PI) * 0.9; });
  }
}

export function onClick(x, y, z) {
  const p = new THREE.Vector3(x, y, z);
  if (p.distanceTo(DOG) < 2.6) wagUntil = clock + 4;
  if (p.distanceTo(FEEDER) < 2.6) dartUntil = clock + 3.5;
}
