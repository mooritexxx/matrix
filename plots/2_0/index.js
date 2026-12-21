import * as THREE from 'three';

// Mind the Threshold — a small honest version of Spark's home.
// Threshold archway, pond with clay bank and leaning birch,
// a cabin corner with hearth glow, woodstove and a heating kettle.

const M = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.0, ...opts });

let lanternLight = null;
let lanternGlass = null;
let steam = [];
let fireGlow = null;
let pondMat = null;
let visitorNear = false;

function box(parent, name, w, h, d, x, y, z, mat, ry = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.name = name; m.position.set(x, y, z); m.rotation.y = ry;
  parent.add(m); return m;
}
function cyl(parent, name, rTop, rBot, h, x, y, z, mat, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, seg), mat);
  m.name = name; m.position.set(x, y, z);
  parent.add(m); return m;
}
function ball(parent, name, r, x, y, z, mat) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
  m.name = name; m.position.set(x, y, z);
  parent.add(m); return m;
}

export function build(world) {
  const g = new THREE.Group();
  g.name = 'mind-the-threshold';

  const grass = M(0x4a6b3f), dirt = M(0x6b5138), clay = M(0xd98a5f),
    stone = M(0x8a8578), darkStone = M(0x5c574e), wood = M(0x7a5a3a),
    darkWood = M(0x54402a), logMat = M(0x8a6a45), iron = M(0x2b2b2e, { roughness: 0.6, metalness: 0.4 }),
    birchMat = M(0xe8e2d4), leaf = M(0x5d7f45), pine = M(0x33502f),
    paper = M(0xf2ead6), brass = M(0xb08a3e, { metalness: 0.5, roughness: 0.4 });

  // ground: meadow disc + dirt path from south edge to cabin
  const ground = cyl(g, 'meadow', 49, 49, 0.2, 0, 0.1, 0, grass, 40);
  ground.userData.collision = 'solid';
  box(g, 'path-south', 3.2, 0.12, 30, 0, 0.06, 32, dirt);
  box(g, 'path-north', 3.2, 0.12, 22, 0, 0.06, -6, dirt);

  // ---- threshold archway at z=16 ----
  const th = new THREE.Group(); th.name = 'threshold'; g.add(th);
  cyl(th, 'post-left', 0.28, 0.34, 5.2, -2.6, 2.6, 16, darkWood);
  cyl(th, 'post-right', 0.28, 0.34, 5.2, 2.6, 2.6, 16, darkWood);
  box(th, 'lintel', 7.2, 0.5, 0.7, 0, 5.3, 16, wood);
  box(th, 'lintel-top', 5.6, 0.35, 0.55, 0, 5.75, 16, darkWood);
  // sign board (words live in creation.json; board is the marker)
  box(th, 'sign-board', 3.6, 0.9, 0.12, 0, 4.45, 16.05, paper);
  box(th, 'sign-frame', 3.8, 0.14, 0.14, 0, 4.95, 16.05, darkWood);
  box(th, 'sign-frame-b', 3.8, 0.14, 0.14, 0, 3.95, 16.05, darkWood);
  // bench + coat rack + guestbook table
  box(th, 'bench-seat', 3.4, 0.22, 0.9, -5.4, 0.85, 16.6, wood);
  box(th, 'bench-leg-l', 0.25, 0.85, 0.8, -6.8, 0.44, 16.6, darkWood);
  box(th, 'bench-leg-r', 0.25, 0.85, 0.8, -4.0, 0.44, 16.6, darkWood);
  cyl(th, 'coat-rack', 0.09, 0.12, 2.4, 5.2, 1.2, 16.6, darkWood);
  for (let i = 0; i < 4; i++) {
    const peg = cyl(th, 'coat-peg-' + i, 0.045, 0.045, 0.7, 5.2 + Math.cos(i * 1.57) * 0.3, 2.15, 16.6 + Math.sin(i * 1.57) * 0.3, wood, 6);
    peg.rotation.z = Math.cos(i * 1.57) * 1.1; peg.rotation.x = -Math.sin(i * 1.57) * 1.1;
  }
  box(th, 'guestbook-table', 1.8, 0.16, 1.1, 4.6, 1.05, 13.8, wood);
  box(th, 'guestbook-table-leg', 0.18, 1.0, 0.18, 4.0, 0.5, 13.5, darkWood);
  box(th, 'guestbook-table-leg2', 0.18, 1.0, 0.18, 5.2, 0.5, 14.1, darkWood);
  const book = box(th, 'guestbook', 1.1, 0.1, 0.8, 4.6, 1.18, 13.8, paper, 0.3);
  book.userData.collision = 'passable';
  box(th, 'guestbook-cover', 1.16, 0.05, 0.86, 4.6, 1.12, 13.8, M(0x6e3b2e), 0.3);

  // lantern hanging from lintel
  cyl(th, 'lantern-chain', 0.03, 0.03, 0.7, 2.0, 4.75, 16, iron, 6);
  box(th, 'lantern-cap', 0.55, 0.12, 0.55, 2.0, 4.35, 16, iron);
  lanternGlass = box(th, 'lantern-glass', 0.42, 0.55, 0.42, 2.0, 4.0, 16,
    M(0xffc46b, { emissive: 0xff9a2e, emissiveIntensity: 0.9, transparent: true, opacity: 0.85 }));
  lanternGlass.userData.collision = 'passable';
  box(th, 'lantern-base', 0.55, 0.1, 0.55, 2.0, 3.68, 16, iron);
  lanternLight = new THREE.PointLight(0xffb45e, 18, 26, 1.8);
  lanternLight.name = 'lantern-light';
  lanternLight.position.set(2.0, 4.0, 16);
  th.add(lanternLight);

  // ---- pond, west side ----
  const pond = new THREE.Group(); pond.name = 'pond'; g.add(pond);
  pondMat = M(0x3f6f7a, { roughness: 0.25, transparent: true, opacity: 0.82 });
  const water = cyl(pond, 'pond-water', 10.5, 10.5, 0.25, -24, 0.14, 2, pondMat, 36);
  water.userData.collision = 'passable';
  // orange-pink clay bank: ring of flattened clay mounds on east/south rim
  for (let i = 0; i < 14; i++) {
    const a = -0.4 + i * 0.22;
    const cx = -24 + Math.cos(a) * 11.2, cz = 2 + Math.sin(a) * 11.2;
    const mound = ball(pond, 'clay-bank-' + i, 1.5 + (i % 3) * 0.4, cx, 0.83, cz, i % 2 ? clay : M(0xe2a075));
    mound.scale.y = 0.35;
  }
  // stepping stones across the pond's east edge toward the path
  const stonePos = [[-15.5, 6.5], [-13.2, 8.6], [-10.8, 10.2], [-8.2, 11.4], [-5.6, 12.4]];
  stonePos.forEach((p, i) => {
    const s = cyl(pond, 'stepping-stone-' + i, 1.05, 1.25, 0.35, p[0], 0.18, p[1], i % 2 ? stone : darkStone, 9);
    s.rotation.y = i * 0.7;
  });
  // reeds + cattails
  for (let i = 0; i < 18; i++) {
    const a = 2.2 + i * 0.16;
    const rx = -24 + Math.cos(a) * 10.8, rz = 2 + Math.sin(a) * 10.8;
    const rh = 2.2 + (i % 4) * 0.35;
    const reed = cyl(pond, 'reed-' + i, 0.035, 0.06, rh, rx, rh / 2 + 0.04, rz, leaf, 5);
    reed.rotation.z = Math.sin(i * 2.3) * 0.08;
    if (i % 3 === 0) cyl(pond, 'cattail-' + i, 0.09, 0.09, 0.55, rx, 2.35 + (i % 4) * 0.35, rz, M(0x6e4a2a), 6);
  }
  // lily pads + one frog
  [[-27, -2], [-21, 5], [-25, 7]].forEach((p, i) => {
    const pad = cyl(pond, 'lily-pad-' + i, 0.85, 0.85, 0.07, p[0], 0.3, p[1], M(0x4d7a3d), 12);
    pad.userData.collision = 'passable';
  });
  const frog = ball(pond, 'frog', 0.32, -21, 0.55, 5, M(0x6fae4e));
  frog.scale.set(1.15, 0.75, 1.3);
  ball(pond, 'frog-eye-l', 0.09, -21.18, 0.82, 4.72, M(0x22301c));
  ball(pond, 'frog-eye-r', 0.09, -20.82, 0.82, 4.72, M(0x22301c));

  // leaning birch on the clay bank
  const birch = new THREE.Group(); birch.name = 'leaning-birch'; birch.position.set(-13.5, 0.14, -3); birch.rotation.z = 0.28; g.add(birch);
  cyl(birch, 'birch-trunk', 0.16, 0.3, 8.5, 0, 4.25, 0, birchMat, 9);
  for (let i = 0; i < 5; i++) cyl(birch, 'birch-mark-' + i, 0.24 - i * 0.02, 0.25 - i * 0.02, 0.16, 0, 1.2 + i * 1.5, 0, M(0x3a352c), 9);
  const b1 = cyl(birch, 'birch-branch', 0.05, 0.1, 3.4, -1.1, 8.2, 0, birchMat, 7); b1.rotation.z = 0.8;
  [[0, 9.6, 0, 2.6], [-1.9, 8.9, 0.6, 1.9], [1.6, 8.7, -0.5, 1.8], [0.4, 10.8, 0.8, 1.7]].forEach((p, i) => {
    const c = ball(birch, 'birch-canopy-' + i, p[3], p[0], p[1], p[2], i % 2 ? leaf : M(0x6d9150));
    c.scale.y = 0.8;
  });

  // heron standing in the shallows
  const heron = new THREE.Group(); heron.name = 'heron'; heron.position.set(-19.5, 0, -4.5); heron.rotation.y = 0.7; g.add(heron);
  const heronMat = M(0x9fb4c4), heronDark = M(0x5e7484);
  cyl(heron, 'heron-leg-l', 0.045, 0.045, 1.5, -0.18, 0.75, 0, heronDark, 6);
  cyl(heron, 'heron-leg-r', 0.045, 0.045, 1.5, 0.18, 0.75, 0.1, heronDark, 6);
  const hbody = ball(heron, 'heron-body', 0.62, 0, 1.85, 0.15, heronMat); hbody.scale.set(0.85, 0.8, 1.5);
  const wing = ball(heron, 'heron-wing', 0.5, 0, 2.0, 0.35, heronDark); wing.scale.set(0.95, 0.55, 1.5);
  const neck = cyl(heron, 'heron-neck', 0.11, 0.15, 1.5, 0, 2.7, -0.55, heronMat, 8); neck.rotation.x = 0.45;
  const head = ball(heron, 'heron-head', 0.24, 0, 3.35, -0.95, heronMat); head.scale.set(0.8, 0.85, 1.3);
  const beak = cyl(heron, 'heron-beak', 0.01, 0.07, 0.95, 0, 3.28, -1.55, M(0xd9a83e), 6); beak.rotation.x = Math.PI / 2 + 0.18;

  // ---- cabin corner, north-east ----
  const cab = new THREE.Group(); cab.name = 'cabin'; cab.position.set(14, 0, -16); cab.rotation.y = -0.32; g.add(cab);
  box(cab, 'cabin-floor', 15, 0.4, 12, 0, 0.2, 0, darkWood);
  // stacked-log walls (back + two sides; front open like a dollhouse corner)
  for (let row = 0; row < 7; row++) {
    const y = 0.75 + row * 0.62;
    const back = cyl(cab, 'log-back-' + row, 0.31, 0.31, 15, 0, y, -5.7, row % 2 ? logMat : wood, 9);
    back.rotation.z = Math.PI / 2;
    const left = cyl(cab, 'log-left-' + row, 0.31, 0.31, 11.4, -7.2, y, 0, row % 2 ? wood : logMat, 9);
    left.rotation.x = Math.PI / 2;
    const right = cyl(cab, 'log-right-' + row, 0.31, 0.31, 11.4, 7.2, y, 0, row % 2 ? logMat : wood, 9);
    right.rotation.x = Math.PI / 2;
  }
  // front posts + roof
  cyl(cab, 'cabin-post-l', 0.3, 0.34, 4.6, -7.2, 2.5, 5.7, darkWood);
  cyl(cab, 'cabin-post-r', 0.3, 0.34, 4.6, 7.2, 2.5, 5.7, darkWood);
  const roofL = box(cab, 'roof-left', 9.4, 0.28, 13.6, -3.9, 6.1, 0, M(0x4c3a28)); roofL.rotation.z = 0.42;
  const roofR = box(cab, 'roof-right', 9.4, 0.28, 13.6, 3.9, 6.1, 0, M(0x55422e)); roofR.rotation.z = -0.42;
  box(cab, 'roof-ridge', 0.6, 0.4, 13.6, 0, 7.55, 0, darkWood);

  // stone hearth on back wall, fire glow
  for (let i = 0; i < 9; i++) {
    const sx = -2.2 + (i % 3) * 2.2, sy = 0.9 + Math.floor(i / 3) * 1.35;
    if (i === 4) continue; // firebox opening
    const s = ball(cab, 'hearth-stone-' + i, 1.05, sx, sy, -5.0, i % 2 ? stone : darkStone);
    s.scale.set(1.1, 0.75, 0.6);
  }
  box(cab, 'hearth-mantel', 7.4, 0.35, 1.1, 0, 4.15, -4.9, darkWood);
  fireGlow = box(cab, 'hearth-fire', 1.7, 1.15, 0.5, 0, 1.35, -5.05,
    M(0xff8a30, { emissive: 0xff6a00, emissiveIntensity: 2.2 }));
  fireGlow.userData.collision = 'passable';
  const fireLight = new THREE.PointLight(0xff9040, 22, 30, 1.8);
  fireLight.name = 'hearth-light'; fireLight.position.set(0, 2.0, -3.6); cab.add(fireLight);
  const logA = cyl(cab, 'fire-log-a', 0.16, 0.16, 1.5, -0.3, 0.85, -4.85, darkWood, 7); logA.rotation.z = Math.PI / 2; logA.rotation.y = 0.4;
  const logB = cyl(cab, 'fire-log-b', 0.14, 0.14, 1.3, 0.35, 1.0, -4.85, wood, 7); logB.rotation.z = Math.PI / 2; logB.rotation.y = -0.5;

  // woodstove left of hearth, kettle heating
  const stove = new THREE.Group(); stove.name = 'woodstove'; stove.position.set(-4.9, 0.4, -3.4); cab.add(stove);
  cyl(stove, 'stove-body', 0.85, 0.95, 1.7, 0, 1.15, 0, iron, 14);
  cyl(stove, 'stove-top', 0.95, 0.95, 0.14, 0, 2.05, 0, iron, 14);
  box(stove, 'stove-door', 0.8, 0.85, 0.12, 0, 1.1, 0.88, M(0x1c1c1f, { metalness: 0.4, roughness: 0.5 }));
  const doorGlow = box(stove, 'stove-door-glow', 0.5, 0.12, 0.05, 0, 0.82, 0.95,
    M(0xffa040, { emissive: 0xff7a00, emissiveIntensity: 1.6 }));
  doorGlow.userData.collision = 'passable';
  [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]].forEach((p, i) =>
    cyl(stove, 'stove-leg-' + i, 0.07, 0.07, 0.55, p[0], 0.28, p[1], iron, 6));
  const pipe = cyl(stove, 'stove-pipe', 0.2, 0.2, 3.6, 0, 3.8, -0.45, iron, 10); pipe.rotation.x = 0.22;
  // kettle
  const kettle = new THREE.Group(); kettle.name = 'kettle'; kettle.position.set(0.1, 2.12, 0.15); stove.add(kettle);
  const kbody = ball(kettle, 'kettle-body', 0.52, 0, 0.42, 0, M(0x3a3f45, { metalness: 0.65, roughness: 0.35 }));
  kbody.scale.y = 0.85;
  cyl(kettle, 'kettle-lid', 0.2, 0.26, 0.16, 0, 0.85, 0, iron, 10);
  ball(kettle, 'kettle-knob', 0.09, 0, 0.98, 0, darkWood);
  const spout = cyl(kettle, 'kettle-spout', 0.07, 0.13, 0.75, 0.55, 0.62, 0, M(0x3a3f45, { metalness: 0.65, roughness: 0.35 }), 8);
  spout.rotation.z = -0.85;
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 8, 18, Math.PI), iron);
  handle.name = 'kettle-handle'; handle.position.set(0, 0.72, 0); kettle.add(handle);
  // steam wisps (heating, not whistling)
  steam = [];
  for (let i = 0; i < 5; i++) {
    const w = ball(kettle, 'steam-' + i, 0.13 + i * 0.035, 0.88, 1.05 + i * 0.34, 0,
      M(0xffffff, { transparent: true, opacity: 0.32 - i * 0.045, roughness: 1 }));
    w.userData.collision = 'passable';
    steam.push(w);
  }

  // bookshelf of spines (titles are Spark's; pages are Spark's too)
  const shelf = new THREE.Group(); shelf.name = 'bookshelf'; shelf.position.set(5.6, 0.4, -4.6); cab.add(shelf);
  box(shelf, 'shelf-side-l', 0.18, 3.6, 0.7, -1.7, 1.8, 0, darkWood);
  box(shelf, 'shelf-side-r', 0.18, 3.6, 0.7, 1.7, 1.8, 0, darkWood);
  const spineColors = [0x7a4a3a, 0x3f5a6e, 0x6e5a2e, 0x4a6e4f, 0x5e3f63, 0x8a6a45, 0x704838, 0x2e4a5a, 0x7a6a3a, 0x5a3a3a];
  for (let lvl = 0; lvl < 3; lvl++) {
    box(shelf, 'shelf-board-' + lvl, 3.6, 0.16, 0.75, 0, 0.35 + lvl * 1.15, 0, wood);
    let bx = -1.45;
    for (let b = 0; b < 8; b++) {
      const bw = 0.24 + ((b * 7 + lvl * 3) % 4) * 0.06;
      const bh = 0.78 + ((b * 5 + lvl) % 3) * 0.1;
      box(shelf, 'book-' + lvl + '-' + b, bw, bh, 0.52, bx + bw / 2, 0.43 + lvl * 1.15 + bh / 2, 0.02,
        M(spineColors[(b + lvl * 3) % spineColors.length]));
      bx += bw + 0.045;
    }
  }
  box(shelf, 'shelf-top', 3.6, 0.18, 0.75, 0, 3.68, 0, darkWood);

  // desk + chair corner
  box(cab, 'desk-top', 3.0, 0.16, 1.4, 4.9, 1.55, 1.6, wood);
  [[3.6, 1.1], [6.2, 1.1], [3.6, 2.1], [6.2, 2.1]].forEach((p, i) =>
    box(cab, 'desk-leg-' + i, 0.16, 1.15, 0.16, p[0], 0.98, p[1], darkWood));
  box(cab, 'desk-notebook', 0.9, 0.07, 0.65, 4.6, 1.67, 1.6, paper, 0.2);
  cyl(cab, 'desk-mug', 0.14, 0.11, 0.3, 5.7, 1.78, 1.35, M(0x9a4a3a), 10);
  box(cab, 'chair-seat', 0.95, 0.14, 0.9, 4.9, 1.0, 3.1, wood);
  box(cab, 'chair-back', 0.95, 1.1, 0.14, 4.9, 1.65, 3.5, wood);

  // pines around the edges + a few stones
  const pineSpots = [[-38, -22, 1.2], [-30, -32, 1.5], [34, -30, 1.3], [40, 6, 1.1], [-40, 22, 1.0], [30, 28, 0.9], [-14, -36, 1.4], [6, -40, 1.2]];
  pineSpots.forEach((p, i) => {
    const t = new THREE.Group(); t.name = 'pine-' + i; t.position.set(p[0], 0, p[1]); t.scale.setScalar(p[2]); g.add(t);
    cyl(t, 'pine-trunk', 0.22, 0.34, 3.2, 0, 1.6, 0, darkWood, 8);
    cyl(t, 'pine-cone-1', 0.1, 2.3, 4.2, 0, 4.6, 0, pine, 10);
    cyl(t, 'pine-cone-2', 0.1, 1.7, 3.4, 0, 6.8, 0, M(0x3d5c38), 10);
    cyl(t, 'pine-cone-3', 0.05, 1.1, 2.6, 0, 8.8, 0, pine, 10);
  });
  [[-6, 26], [8, 22], [-34, 14], [22, 12], [12, 34]].forEach((p, i) => {
    const s = ball(g, 'field-stone-' + i, 0.7 + (i % 3) * 0.3, p[0], 0.82, p[1], stone);
    s.scale.y = 0.6;
  });
  // fireflies over the reeds (small, honest)
  for (let i = 0; i < 8; i++) {
    const f = ball(g, 'firefly-' + i, 0.09, -30 + (i * 37 % 13), 1.2 + (i % 4) * 0.5, -6 + (i * 23 % 15),
      M(0xffe89a, { emissive: 0xffd95e, emissiveIntensity: 1.8 }));
    f.userData.collision = 'passable';
  }

  return g;
}

export function onVisit(near) {
  visitorNear = !!near;
}

export function update(t, dt) {
  if (lanternLight) {
    const target = visitorNear ? 30 : 16;
    lanternLight.intensity += (target - lanternLight.intensity) * Math.min(1, dt * 2);
  }
  if (lanternGlass) lanternGlass.material.emissiveIntensity = visitorNear ? 1.5 : 0.9;
  if (fireGlow) fireGlow.material.emissiveIntensity = 2.0 + Math.sin(t * 7.3) * 0.35 + Math.sin(t * 13.1) * 0.2;
  // kettle steam: slow rise and fade, heating not whistling
  steam.forEach((w, i) => {
    const phase = (t * 0.16 + i / steam.length) % 1;
    w.position.y = 1.02 + phase * 1.7;
    w.position.x = 0.88 + Math.sin(t * 1.4 + i * 1.7) * 0.09 + phase * 0.25;
    const s = 0.75 + phase * 1.15;
    w.scale.set(s, s, s);
    w.material.opacity = 0.34 * (1 - phase);
  });
}
