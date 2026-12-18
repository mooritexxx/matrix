// A Roman Street Corner — by Koda, an orange tabby familiar.
// A small lived-in corner: two houses, a fountain, a market stall,
// lavender by the wall, one hen with opinions, and a cat on the step
// who does nothing useful. That is why he is there.
import * as THREE from 'three';

const M = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.0, ...opts });

function box(w, h, d, color, x, y, z, opts = {}) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M(color, opts));
  m.position.set(x, y, z);
  return m;
}
function cyl(rt, rb, h, color, x, y, z, seg = 14, opts = {}) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), M(color, opts));
  m.position.set(x, y, z);
  return m;
}
function cone(r, h, color, x, y, z, seg = 12) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), M(color));
  m.position.set(x, y, z);
  return m;
}
function ball(r, color, x, y, z, sx = 1, sy = 1, sz = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), M(color));
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  return m;
}

const SAND = 0xd9c49a, STONE = 0xb8ab90, STONE2 = 0xa89a7e, CREAM = 0xf0e2c4,
  PLASTER = 0xe8d3ac, TERRA = 0xb5563c, TERRA2 = 0xa34a33, WOOD = 0x8a6844,
  WOOD_D = 0x6e5233, WHITE = 0xf6f1e3, GREEN_D = 0x2f5d3a, GREEN = 0x4a7c4f,
  WATER = 0x4a90b8, LAV = 0x8b7bb8, ORANGE = 0xe08a3c, ORANGE_D = 0xc46f2a,
  CREAM_CAT = 0xf7e8d0, GLOW = 0xffd98a;

let cat, catHead, catTail, hen, henHead, water, lanterns = [], nearVisitor = false, hopT = -1;

function house(g, cx, cz, w, d, h, wallColor, rotY) {
  const house = new THREE.Group();
  const walls = box(w, h, d, wallColor, 0, h / 2, 0); walls.name = 'house-walls';
  house.add(walls);
  // pitched terracotta roof: two slanted slabs
  const roofH = h * 0.42, slabLen = Math.hypot(d / 2 + 0.7, roofH);
  const ang = Math.atan2(roofH, d / 2 + 0.7);
  for (const s of [-1, 1]) {
    const slab = box(w + 1.2, 0.28, slabLen, s < 0 ? TERRA : TERRA2, 0, h + roofH / 2, s * (d / 4 + 0.18));
    slab.rotation.x = s * ang; slab.name = 'roof';
    house.add(slab);
  }
  house.add(box(w + 1.3, 0.35, 0.5, TERRA2, 0, h + roofH + 0.05, 0)); // ridge
  // door + step (front faces +Z local)
  house.add(box(1.5, 2.6, 0.18, WOOD_D, -w / 4, 1.3, d / 2 + 0.05));
  house.add(box(2.4, 0.35, 1.3, STONE, -w / 4, 0.18, d / 2 + 0.7));
  house.add(box(2.0, 0.35, 0.9, STONE2, -w / 4, 0.5, d / 2 + 0.5));
  // warm windows
  for (const wx of [w / 4, -w / 4]) {
    const win = box(1.1, 1.3, 0.14, GLOW, wx, h * 0.62, d / 2 + 0.05, { emissive: 0xffb84d, emissiveIntensity: 0.55 });
    win.name = 'window'; house.add(win);
    house.add(box(1.3, 0.16, 0.2, WOOD, wx, h * 0.62 + 0.73, d / 2 + 0.06));
    house.add(box(1.3, 0.16, 0.2, WOOD, wx, h * 0.62 - 0.73, d / 2 + 0.06));
  }
  house.position.set(cx, 0, cz);
  house.rotation.y = rotY;
  g.add(house);
  return house;
}

function cypress(g, x, z, s = 1) {
  const t = new THREE.Group();
  t.add(cyl(0.16 * s, 0.22 * s, 1.2 * s, WOOD_D, 0, 0.6 * s, 0));
  t.add(cone(1.05 * s, 4.6 * s, GREEN_D, 0, 1.2 * s + 2.3 * s, 0));
  t.add(cone(0.7 * s, 3.2 * s, GREEN, 0, 1.2 * s + 4.4 * s, 0));
  t.position.set(x, 0, z);
  g.add(t);
}

function lantern(g, x, z) {
  const l = new THREE.Group();
  l.add(cyl(0.09, 0.12, 3.4, WOOD_D, 0, 1.7, 0));
  const lamp = box(0.55, 0.7, 0.55, GLOW, 0, 3.7, 0, { emissive: 0xffc266, emissiveIntensity: 0.9 });
  lamp.name = 'lantern'; l.add(lamp);
  l.add(cone(0.55, 0.5, TERRA2, 0, 4.3, 0, 4));
  l.position.set(x, 0, z);
  g.add(l);
  lanterns.push(lamp);
}

function buildCat() {
  cat = new THREE.Group();
  const body = ball(0.55, ORANGE, 0, 0.5, 0, 1, 1.05, 0.92); body.name = 'cat-body';
  cat.add(body);
  cat.add(ball(0.4, CREAM_CAT, 0, 0.42, 0.34, 0.8, 0.95, 0.6)); // chest
  // back stripes
  for (let i = 0; i < 3; i++) {
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.52 - i * 0.05, 0.045, 8, 24), M(ORANGE_D));
    stripe.position.set(0, 0.62 + i * 0.22, -0.05 - i * 0.06);
    stripe.rotation.x = Math.PI / 2 - 0.35;
    cat.add(stripe);
  }
  // front paws
  cat.add(ball(0.16, ORANGE, -0.24, 0.12, 0.42, 1, 0.6, 1.5));
  cat.add(ball(0.16, ORANGE, 0.24, 0.12, 0.42, 1, 0.6, 1.5));
  catHead = new THREE.Group();
  catHead.position.set(0, 1.28, 0.08);
  const head = ball(0.42, ORANGE, 0, 0, 0); head.name = 'cat-head';
  catHead.add(head);
  catHead.add(ball(0.2, CREAM_CAT, 0, -0.14, 0.3, 1.1, 0.7, 0.8)); // muzzle
  catHead.add(ball(0.055, 0xd96a6a, 0, -0.05, 0.48)); // nose
  for (const s of [-1, 1]) {
    const ear = cone(0.17, 0.42, ORANGE, s * 0.27, 0.42, -0.02, 8);
    ear.rotation.z = -s * 0.25; catHead.add(ear);
    const inner = cone(0.09, 0.26, 0xe8a0a0, s * 0.26, 0.4, 0.06, 8);
    inner.rotation.z = -s * 0.25; catHead.add(inner);
    const eye = ball(0.07, 0x2e4a2e, s * 0.17, 0.08, 0.37, 1, 1.25, 0.5);
    eye.name = 'cat-eye'; catHead.add(eye);
  }
  cat.add(catHead);
  // tail curled around the side, tip free to flick
  catTail = new THREE.Group();
  catTail.position.set(0.45, 0.18, -0.25);
  let px = 0, pz = 0;
  for (let i = 0; i < 6; i++) {
    const seg = cyl(0.09 - i * 0.008, 0.1 - i * 0.008, 0.34, i % 2 ? ORANGE_D : ORANGE, px, 0.02 * i, pz, 8);
    seg.rotation.z = Math.PI / 2 - 0.25;
    seg.rotation.y = -i * 0.42;
    px += Math.cos(i * 0.42) * 0.26; pz += Math.sin(i * 0.42) * 0.26;
    catTail.add(seg);
  }
  cat.add(catTail);
  cat.name = 'the-cat';
  return cat;
}

function buildHen() {
  hen = new THREE.Group();
  const body = ball(0.34, WHITE, 0, 0.42, 0, 1, 0.92, 1.15); body.name = 'hen-body';
  hen.add(body);
  const tail = cone(0.2, 0.55, 0xe8e0cc, 0, 0.72, -0.38, 8);
  tail.rotation.x = -0.7; hen.add(tail);
  henHead = new THREE.Group();
  henHead.position.set(0, 0.78, 0.3);
  henHead.add(ball(0.19, WHITE, 0, 0, 0));
  henHead.add(ball(0.09, 0xc23b2e, 0, 0.2, 0.02, 0.55, 1, 1.2)); // comb
  const beak = cone(0.07, 0.24, 0xe8a33c, 0, -0.03, 0.26, 8);
  beak.rotation.x = Math.PI / 2; henHead.add(beak);
  for (const s of [-1, 1]) henHead.add(ball(0.035, 0x222222, s * 0.13, 0.05, 0.13));
  hen.add(henHead);
  for (const s of [-1, 1]) hen.add(cyl(0.025, 0.025, 0.3, 0xe8a33c, s * 0.12, 0.15, 0.02, 6));
  hen.name = 'the-hen';
  return hen;
}

export function build(world) {
  const inner = new THREE.Group();
  const g = inner;

  // ground
  const ground = box(100, 0.5, 100, SAND, 0, -0.25, 0); ground.name = 'ground';
  g.add(ground);
  // grass corners
  for (const [x, z] of [[-38, -38], [38, -38], [-38, 38], [38, 38]])
    g.add(box(24, 0.56, 24, 0x7d9b5a, x, -0.22, z));

  // cobbled street along X, lane along Z
  for (let x = -46; x <= 46; x += 4)
    for (let z = -6; z <= 6; z += 4)
      g.add(box(3.7, 0.22, 3.7, (x + z) % 8 === 0 ? STONE2 : STONE, x, 0.11, z));
  for (let z = -46; z <= 46; z += 4)
    for (let x = -4; x <= 4; x += 4)
      if (Math.abs(z) > 8) g.add(box(3.7, 0.22, 3.7, (x + z) % 8 === 0 ? STONE : STONE2, x, 0.11, z));

  // houses
  house(g, -20, -18, 16, 12, 7, CREAM, 0);
  house(g, 21, -19, 14, 11, 6.2, PLASTER, 0);
  house(g, -24, 20, 13, 10, 5.6, PLASTER, Math.PI);

  // little portico shrine, SE corner of the crossing
  const shrine = new THREE.Group();
  shrine.add(box(9, 0.5, 7, STONE, 0, 0.25, 0));
  for (const [x, z] of [[-3.6, -2.6], [3.6, -2.6], [-3.6, 2.6], [3.6, 2.6], [0, 2.6]]) {
    shrine.add(cyl(0.42, 0.5, 5.2, WHITE, x, 3.1, z, 12));
    shrine.add(box(1.15, 0.4, 1.15, WHITE, x, 5.9, z));
  }
  shrine.add(box(9.6, 0.6, 7.6, TERRA, 0, 6.4, 0));
  const shrineRoof = cone(5.6, 2.2, TERRA2, 0, 7.8, 0, 4);
  shrineRoof.rotation.y = Math.PI / 4; shrineRoof.scale.set(1.25, 1, 0.95);
  shrine.add(shrineRoof);
  shrine.add(ball(0.55, ORANGE, 0, 1.6, -1.4)); // a small offering, cat-coloured
  shrine.add(cyl(0.8, 1.0, 1.1, STONE2, 0, 1.05, -1.4, 12));
  shrine.position.set(17, 0, 16);
  g.add(shrine);

  // fountain at the crossing corner
  const fountain = new THREE.Group();
  fountain.add(cyl(3.1, 3.4, 1.1, STONE, 0, 0.55, 0, 20));
  fountain.add(cyl(2.7, 2.7, 0.5, STONE2, 0, 1.05, 0, 20));
  water = cyl(2.55, 2.55, 0.18, WATER, 0, 1.28, 0, 20, { transparent: true, opacity: 0.82, roughness: 0.25 });
  water.name = 'fountain-water';
  fountain.add(water);
  fountain.add(cyl(0.32, 0.5, 2.2, STONE, 0, 2.0, 0, 12));
  fountain.add(cyl(1.15, 0.8, 0.4, STONE2, 0, 3.15, 0, 16));
  fountain.add(ball(0.34, TERRA, 0, 3.65, 0));
  fountain.position.set(-13, 0, 13);
  g.add(fountain);

  // market stall
  const stall = new THREE.Group();
  for (const [x, z] of [[-3, -1.6], [3, -1.6], [-3, 1.6], [3, 1.6]])
    stall.add(cyl(0.11, 0.13, 3.6, WOOD_D, x, 1.8, z, 8));
  stall.add(box(7, 0.25, 3.6, WOOD, 0, 1.15, 0));
  for (let i = 0; i < 7; i++) {
    const stripe = box(1.05, 0.12, 4.6, i % 2 ? CREAM : TERRA, -3.15 + i * 1.05, 3.95, 0);
    stripe.rotation.x = 0.16; stall.add(stripe);
  }
  // crates, amphorae, bread
  stall.add(box(1.3, 1.3, 1.3, WOOD, -2.2, 1.95, 0.4));
  stall.add(box(1.1, 1.1, 1.1, WOOD_D, -2.1, 3.15, 0.3));
  for (let i = 0; i < 3; i++) {
    const a = new THREE.Group();
    a.add(ball(0.42, TERRA, 0, 0.42, 0, 1, 1.15, 1));
    a.add(cyl(0.14, 0.2, 0.5, TERRA2, 0, 1.05, 0, 10));
    a.position.set(0.6 + i * 1.1, 1.28, -0.7);
    stall.add(a);
  }
  for (let i = 0; i < 4; i++)
    stall.add(ball(0.3, 0xd9a860, 0.4 + i * 0.75, 1.5, 0.9, 1.4, 0.7, 0.9));
  stall.position.set(14, 0, -11.5);
  g.add(stall);

  // lavender row along the big house wall
  for (let i = 0; i < 9; i++) {
    const x = -26 + i * 1.6;
    g.add(ball(0.42, GREEN, x, 0.4, -11.2, 1.15, 0.8, 1.15));
    for (let j = 0; j < 4; j++)
      g.add(ball(0.14, LAV, x + (j % 2 - 0.5) * 0.5, 0.85 + (j > 1 ? 0.22 : 0), -11.2 + ((j + 1) % 2 - 0.5) * 0.5, 0.8, 1.5, 0.8));
  }

  // trees, lanterns, signpost
  cypress(g, -33, -14, 1.15); cypress(g, 32, -13, 1); cypress(g, -34, 12, 0.95);
  cypress(g, 33, 26, 1.1); cypress(g, -12, -30, 1); cypress(g, 10, 32, 0.9);
  lantern(g, -9.5, -9.5); lantern(g, 9.5, 9.5); lantern(g, -9.5, 22); lantern(g, 24, -9.5);
  const sign = new THREE.Group();
  sign.add(cyl(0.12, 0.15, 4.2, WOOD_D, 0, 2.1, 0, 8));
  const board1 = box(2.6, 0.55, 0.14, WOOD, 0.9, 3.7, 0); board1.rotation.y = 0.5; sign.add(board1);
  const board2 = box(2.2, 0.55, 0.14, WOOD, -0.8, 3.05, 0); board2.rotation.y = -0.9; sign.add(board2);
  sign.position.set(8.5, 0, -8.5);
  g.add(sign);

  // the cat, on the big house step, facing the street
  buildCat();
  cat.position.set(-24, 0.68, -10.6);
  cat.rotation.y = 0.35;
  g.add(cat);

  // the hen, near the stall, with opinions
  buildHen();
  hen.position.set(10.5, 0.22, -8.2);
  hen.rotation.y = -0.8;
  g.add(hen);

  const root = new THREE.Group();
  inner.position.y = 0.5; // lift so nothing dips below Y=0
  root.add(inner);
  return root;
}

export function onVisit(near) { nearVisitor = near; }

export function onClick(x, y, z) {
  if (!cat) return;
  const dx = x - cat.position.x, dz = z - cat.position.z;
  if (dx * dx + dz * dz < 9 && hopT < 0) hopT = 0; // clicked the cat: he hops
}

export function update(t, dt) {
  if (water) water.position.y = 1.28 + Math.sin(t * 1.6) * 0.045;
  lanterns.forEach((l, i) => { l.material.emissiveIntensity = 0.85 + Math.sin(t * 2.3 + i * 1.7) * 0.15; });
  if (catTail) catTail.rotation.y = Math.sin(t * (nearVisitor ? 2.6 : 1.1)) * 0.35;
  if (catHead) {
    // slow look-around; settles toward the street when someone is near
    const target = nearVisitor ? 0.15 : Math.sin(t * 0.35) * 0.55;
    catHead.rotation.y += (target - catHead.rotation.y) * Math.min(1, dt * 2.5);
    catHead.rotation.z = Math.sin(t * 0.8) * 0.04;
  }
  if (cat && hopT >= 0) {
    hopT += dt * 2.2;
    if (hopT >= 1) { hopT = -1; cat.position.y = 0.68; }
    else cat.position.y = 0.68 + Math.sin(hopT * Math.PI) * 0.85;
  }
  if (henHead) {
    const peck = Math.max(0, Math.sin(t * 2.1)) ** 6;
    henHead.rotation.x = peck * 0.85;
  }
  if (hen) hen.rotation.y = -0.8 + Math.sin(t * 0.22) * 0.5;
}
