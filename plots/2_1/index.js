import * as THREE from 'three';

// BEACON OF THE QUIET SEA
// A lighthouse on a small faceted island, circled by standing stones, drifting islets and aurora.
// Its stone rim is a calendar of the 180-day observation period: one tick lights per world day.

const TAU = Math.PI * 2;
const SEA = 1.2;
const PIER = Math.atan2(0.825, -0.565); // yaw of the pier / door direction
const PD = [0.825, -0.565];
const LA = 1.32, LR = 6.0, LX = Math.cos(LA) * LR, LZ = Math.sin(LA) * LR, LBOT = 8.22, LTOP = 39.92;
const UX = Math.cos(LA), UZ = Math.sin(LA), VX = -Math.sin(LA), VZ = Math.cos(LA);
const CBP = [UX * 4.2 + VX * 3.0, 9.17, UZ * 4.2 + VZ * 3.0], CTP = [UX * 3.2 - VX * 1.9, 40.87, UZ * 3.2 - VZ * 1.9];
let car, liftPad, callB, callT, ly = LBOT, lt = LBOT, lv = 0, lopen = 1, nearV = false;
const pass = (o) => { o.userData.collision = 'passable'; return o; };
const markPass = (g) => { g.traverse((o) => { if (o.isMesh || o.isPoints) o.userData.collision = 'passable'; }); return g; };

const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mixv = (a, b, t) => { const k = Math.min(1, Math.max(0, t)); return a.map((v, i) => v + (b[i] - v) * k); };
const hex = (h) => new THREE.Color(h).toArray();
function rng(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

function ground(x, z) {
  const r = Math.hypot(x, z);
  const base = 7.2 * (1 - sstep(4, 16.5, r));
  const n = (Math.sin(x * 0.71 + 1.3) * Math.cos(z * 0.63 - 0.4) * 0.55 + Math.sin(x * 1.9 + z * 1.4 + 2) * 0.28 + Math.cos(z * 2.3 - x * 0.8) * 0.17) * sstep(3, 8, r);
  let y = 0.2 + base + n - sstep(14, 17.5, r) * 1.2;
  // a gentle carved ramp from the pier up to the plinth along the pier line
  const along = x * 0.825 + z * -0.565, lat = Math.abs(-x * -0.565 + z * 0.825);
  if (along > 6.5 && lat < 4) {
    const hp = Math.min(8, along >= 13 ? 2.1 : 2.1 + ((13 - along) / 5.4) * 4.2);
    y += (hp - y) * (1 - sstep(1.8, 3.8, lat));
  }
  return Math.max(0.05, y);
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();
function inst(geo, mat, items, colored) {
  const mesh = new THREE.InstancedMesh(geo, mat, items.length);
  items.forEach((it, i) => {
    _p.set(it.p[0], it.p[1], it.p[2]);
    const r = it.r || [0, 0, 0]; _e.set(r[0], r[1], r[2]); _q.setFromEuler(_e);
    const s = it.s === undefined ? 1 : it.s;
    if (typeof s === 'number') _s.set(s, s, s); else _s.set(s[0], s[1], s[2]);
    _m.compose(_p, _q, _s); mesh.setMatrixAt(i, _m);
    if (colored) { _c.set(it.c); mesh.setColorAt(i, _c); }
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}
const std = (color, rough = 0.8, metal = 0, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, o));
const bas = (color, opacity) => new THREE.MeshBasicMaterial(opacity === undefined ? { color } : { color, transparent: true, opacity });
function mesh(geo, mat, x = 0, y = 0, z = 0) { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); return o; }

// ---------- palettes (cycled with Space) ----------
const PAL = [
  { sea: 0x1f9aa6, beam: 0xffe3a8, orb: 0xffb65e, aur: 0x6ff2c4, star: 0xfff2d6, rune: 0xffcf8a },
  { sea: 0x2563c4, beam: 0xc8f6ff, orb: 0x7ff6dd, aur: 0xb48aff, star: 0xdff0ff, rune: 0x9fe8ff },
  { sea: 0xa13a58, beam: 0xffa078, orb: 0xff6f8f, aur: 0xffc15e, star: 0xffe3d0, rune: 0xff9f7a },
];
const cur = {}, tgt = {};
for (const k of Object.keys(PAL[0])) { cur[k] = new THREE.Color(PAL[0][k]); tgt[k] = new THREE.Color(PAL[0][k]); }
let palIdx = 0, prevSpace = false;

// ---------- live state ----------
const G = { sea: [], beam: [], orb: [], aur: [], star: [], rune: [] };
let T = 0, ang = 0, aim = 0, aimUntil = -1, holdUntil = -1, boost = 0, flash = 0;
let beamPivot, lamp, lampMat, glassMat, vane, column, columnCore, beamMats = [];
let ambient = [], clicks = [], clickNext = 0, msgs = [], msgNext = 0, signals = [];
let moonHalo, streak, orbs = [], arm = [], armSats = [], islets = [], gulls = [], boat, embers, emberData, ribbons = [], stars = [];

function terrainMesh() {
  const N = 24, S = 72, dr = 0.78, pos = [], col = [], idx = [];
  const C = { wet: hex(0x4a463d), sand: hex(0xc9b98e), g1: hex(0x4f7d3c), g2: hex(0x6a9246), rock: hex(0x6d6a66), pave: hex(0xb7b0a0) };
  for (let i = 0; i <= N; i++) {
    const r = i * dr;
    for (let j = 0; j < S; j++) {
      const a = (j / S) * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r, y = ground(x, z);
      pos.push(x, y, z);
      const e = 0.5, gx = (ground(x + e, z) - ground(x - e, z)) / 1, gz = (ground(x, z + e) - ground(x, z - e)) / 1;
      const slope = Math.hypot(gx, gz), nz = Math.sin(x * 3.1) * Math.cos(z * 2.7) * 0.5 + 0.5;
      let c;
      if (y < 1.7) c = mixv(C.wet, C.sand, (y - 0.6) / 1.1);
      else if (y < 2.5) c = mixv(C.sand, C.g1, (y - 1.7) / 0.8);
      else c = mixv(C.g1, C.g2, nz);
      if (r < 5.4) c = mixv(c, C.pave, 0.85);
      c = mixv(c, C.rock, sstep(0.5, 1.1, slope));
      col.push(c[0], c[1], c[2]);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) {
    const a = i * S + j, b = i * S + ((j + 1) % S), c = (i + 1) * S + j, d = (i + 1) * S + ((j + 1) % S);
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  return new THREE.Mesh(g, std(0xffffff, 0.95, 0, { vertexColors: true, flatShading: true }));
}

function waterMesh() {
  const pts = [], R = 44.9, K = 24;
  for (let i = 0; i <= K; i++) pts.push(new THREE.Vector2((i / K) * R, SEA));
  const g = new THREE.LatheGeometry(pts, 128);
  const n = g.attributes.position.count, nor = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) {
    const x = g.attributes.position.getX(v), z = g.attributes.position.getZ(v), r = Math.hypot(x, z);
    nor[v * 3 + 1] = 1;
    const shallow = 1 - sstep(16, 30, r), edge = sstep(38, 44.4, r);
    const k = Math.min(0.99, 0.55 + shallow * 0.4 + edge * 0.05 + 0.04 * Math.sin(x * 0.4) * Math.cos(z * 0.35));
    col[v * 3] = k * (0.8 + shallow * 0.2); col[v * 3 + 1] = k; col[v * 3 + 2] = k;
  }
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = std(PAL[0].sea, 0.3, 0.0, { vertexColors: true, emissive: 0x0b4f5c });
  G.sea.push(m);
  const wm = new THREE.Mesh(g, m); wm.name = 'Quiet sea (wadeable)'; wm.userData.collision = 'passable'; return wm;
}

function ringBand(radius, tube, tilt, ticks) {
  const g = new THREE.Group();
  g.add(mesh(new THREE.TorusGeometry(radius, tube, 10, 96), std(0xc8a050, 0.3, 0.9)));
  const items = [];
  for (let i = 0; i < ticks; i++) {
    const a = (i / ticks) * TAU;
    items.push({ p: [Math.cos(a) * radius, Math.sin(a) * radius, 0], r: [0, 0, a], s: [1, i % 6 === 0 ? 2.2 : 1, 1] });
  }
  g.add(inst(new THREE.BoxGeometry(tube * 0.9, tube * 3.2, tube * 0.9), std(0x7a5a2b, 0.5, 0.8), items));
  g.rotation.set(tilt[0], tilt[1], tilt[2]);
  return g;
}

function prism(w, h, d) {
  const g = new THREE.BufferGeometry(), a = w / 2, b = d / 2;
  const v = [-a, 0, b, a, 0, b, 0, h, b, -a, 0, -b, a, 0, -b, 0, h, -b];
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setIndex([0, 1, 2, 4, 3, 5, 0, 2, 5, 0, 5, 3, 1, 4, 5, 1, 5, 2]);
  g.computeVertexNormals();
  return g;
}

function tri(p) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex([0, 1, 2]); g.computeVertexNormals(); return g; }

export function build(world) {
  const root = new THREE.Group();
  const rand = rng(11);
  const lit = Math.max(1, Math.min(180, ((world && world.state && world.state.d) | 0) || 1));

  // ===== stone rim (a diorama frame) with the observation calendar =====
  const stone = std(0xd2c9b6, 0.85);
  root.add(mesh(new THREE.CylinderGeometry(48.5, 48.5, 3.0, 160, 1, true), std(0xaaa291, 0.9), 0, 1.5, 0));
  const top = new THREE.RingGeometry(45.6, 48.5, 160); top.rotateX(-Math.PI / 2);
  root.add(mesh(top, stone, 0, 3.0, 0));
  root.add(mesh(new THREE.CylinderGeometry(45.6, 44.6, 1.9, 160, 1, true), std(0x8d8676, 0.9), 0, 2.05, 0));
  const inlay = new THREE.RingGeometry(45.75, 45.95, 160); inlay.rotateX(-Math.PI / 2);
  const inlayMat = bas(PAL[0].rune); G.rune.push(inlayMat);
  root.add(mesh(inlay, inlayMat, 0, 3.02, 0));
  const dark = [], glowT = [];
  for (let i = 0; i < 180; i++) {
    const a = (i / 180) * TAU, long = i % 15 === 0;
    const it = { p: [Math.cos(a) * 47.0, 3.1, Math.sin(a) * 47.0], r: [0, Math.PI / 2 - a, 0], s: [long ? 2.4 : 1, 1, long ? 1.9 : 1] };
    (i < lit ? glowT : dark).push(it);
  }
  const tickGeo = new THREE.BoxGeometry(0.22, 0.2, 1.1);
  if (dark.length) root.add(inst(tickGeo, std(0x4b505c, 0.8), dark));
  const tm = bas(PAL[0].rune); G.rune.push(tm);
  root.add(inst(tickGeo, tm, glowT));

  // ===== sea, island =====
  root.add(waterMesh());
  // an invisible seabed and wall: visitors wade knee-deep, and the rim bounds the walk
  const bedG = new THREE.CircleGeometry(44.2, 64); bedG.rotateX(-Math.PI / 2);
  const bed = new THREE.Mesh(bedG, bas(0x000000, 0)); bed.position.y = 0.35; bed.name = 'Seabed (invisible, solid)'; bed.userData.collision = 'solid'; root.add(bed);
  const wallG = new THREE.CylinderGeometry(44.3, 44.3, 8, 64, 1, true);
  const wall = new THREE.Mesh(wallG, bas(0x000000, 0)); wall.position.y = 4; wall.name = 'Sea wall (invisible, solid)'; wall.userData.collision = 'solid'; root.add(wall);
  root.add(terrainMesh());

  // ===== lighthouse =====
  const y0 = ground(0, 0);
  const rAt = (y) => 4.0 - ((y - 8.2) / 31) * 1.5;
  root.add(mesh(new THREE.CylinderGeometry(5.5, 7.6, 1.9, 48), std(0x9a9486, 0.9), 0, 7.25, 0));
  const bandCols = [0xf7f0e2, 0xc2432b, 0xf7f0e2, 0xc2432b, 0xf7f0e2];
  for (let i = 0; i < 5; i++) {
    const yb = 8.2 + i * 6.2, yt = yb + 6.2;
    root.add(mesh(new THREE.CylinderGeometry(rAt(yt), rAt(yb), 6.22, 40), std(bandCols[i], 0.75), 0, yb + 3.1, 0));
  }
  root.add(mesh(new THREE.CylinderGeometry(4.2, 3.4, 0.7, 40), std(0x2b3447, 0.6, 0.3), 0, 39.55, 0));
  const rail = new THREE.TorusGeometry(3.9, 0.09, 8, 64, TAU - 1.2); rail.rotateX(Math.PI / 2); rail.rotateY(-(LA + 0.6));
  root.add(mesh(rail, std(0xc8a050, 0.35, 0.9), 0, 40.6, 0));
  const posts = [];
  for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; let d = Math.abs(a - LA); d = Math.min(d, TAU - d); if (d > 0.62) posts.push({ p: [Math.cos(a) * 3.9, 40.1, Math.sin(a) * 3.9] }); }
  root.add(inst(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 6), std(0xc8a050, 0.35, 0.9), posts));
  glassMat = bas(0xcff6ff, 0.28);
  root.add(mesh(new THREE.CylinderGeometry(2.0, 2.0, 4.0, 24, 1, true), glassMat, 0, 41.9, 0));
  const mull = [];
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; mull.push({ p: [Math.cos(a) * 2.0, 41.9, Math.sin(a) * 2.0], r: [0, -a, 0] }); }
  root.add(inst(new THREE.BoxGeometry(0.14, 4.0, 0.14), std(0x2b3447, 0.5, 0.5), mull));
  lampMat = bas(PAL[0].beam); lamp = mesh(new THREE.SphereGeometry(0.85, 20, 14), lampMat, 0, 41.9, 0); root.add(lamp);
  const lens = new THREE.TorusGeometry(1.25, 0.1, 8, 40); lens.rotateX(Math.PI / 2);
  root.add(mesh(lens, std(0xc8a050, 0.3, 0.9), 0, 41.9, 0));
  root.add(mesh(new THREE.ConeGeometry(2.9, 3.0, 24), std(0x3f9f8c, 0.4, 0.6), 0, 45.4, 0));
  root.add(mesh(new THREE.SphereGeometry(0.28, 12, 8), std(0xc8a050, 0.3, 0.9), 0, 47.1, 0));
  vane = new THREE.Group(); vane.position.set(0, 47.3, 0);
  vane.add(mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.2, 6), std(0xc8a050, 0.3, 0.9), 0, 1.1, 0));
  const arrow = new THREE.ConeGeometry(0.28, 1.3, 8); arrow.rotateZ(-Math.PI / 2);
  vane.add(mesh(arrow, std(0xb4543a, 0.5), 0.6, 2.0, 0));
  root.add(vane);
  // door, windows
  const door = new THREE.Group(); door.rotation.y = PIER; root.add(door);
  door.add(mesh(new THREE.BoxGeometry(1.5, 2.6, 0.5), std(0x2b3447, 0.6), 0, 9.5, rAt(9.5) - 0.05));
  door.add(mesh(new THREE.BoxGeometry(0.9, 1.9, 0.12), bas(0xffd9a0), 0, 9.5, rAt(9.5) + 0.2));
  const wf = [], wg = [];
  for (let i = 0; i < 10; i++) {
    const y = 12.5 + i * 2.7, psi = i * 1.9 + 0.7, r = rAt(y);
    wf.push({ p: [Math.sin(psi) * (r - 0.02), y, Math.cos(psi) * (r - 0.02)], r: [0, psi, 0] });
    wg.push({ p: [Math.sin(psi) * (r + 0.08), y, Math.cos(psi) * (r + 0.08)], r: [0, psi, 0] });
  }
  root.add(inst(new THREE.BoxGeometry(0.75, 1.35, 0.2), std(0x2b3447, 0.6), wf));
  root.add(inst(new THREE.BoxGeometry(0.5, 1.05, 0.1), bas(0xffd9a0), wg));

  // ===== external lift to the lantern gallery =====
  car = new THREE.Group(); car.position.set(LX, LBOT, LZ); root.add(car);
  const floor = mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.3, 40), std(0x2b3447, 0.5, 0.6), 0, -0.15, 0); floor.name = 'Lift floor'; car.add(floor);
  const edge = new THREE.TorusGeometry(2.3, 0.07, 8, 48); edge.rotateX(Math.PI / 2);
  car.add(pass(mesh(edge, std(0xc8a050, 0.3, 0.9), 0, 0.02, 0)));
  const cp = [];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5; cp.push({ p: [Math.cos(a) * 2.2, 1.4, Math.sin(a) * 2.2] }); }
  car.add(pass(inst(new THREE.CylinderGeometry(0.05, 0.05, 2.8, 6), std(0xc8a050, 0.3, 0.9), cp)));
  const crown = new THREE.TorusGeometry(2.2, 0.06, 8, 48); crown.rotateX(Math.PI / 2);
  car.add(pass(mesh(crown, std(0xc8a050, 0.3, 0.9), 0, 2.8, 0)));
  const padM = bas(0xffe3a8); G.rune.push(padM);
  liftPad = mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.05, 24), padM, 0, 0.03, 0); liftPad.name = 'Lighthouse lift'; liftPad.userData.walkAction = 'lift'; pass(liftPad); car.add(liftPad);
  const mkCall = (p, nm) => {
    const g = new THREE.Group(); root.add(g);
    g.add(pass(mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.95, 8), std(0x2b3447, 0.5, 0.6), p[0], p[1] - 0.5, p[2])));
    const m = bas(0xffe3a8); G.rune.push(m);
    const b = mesh(new THREE.SphereGeometry(0.24, 14, 10), m, p[0], p[1], p[2]); b.name = nm; b.userData.walkAction = 'call'; pass(b); g.add(b); return b;
  };
  callB = mkCall(CBP, 'Call lift (plinth)'); callT = mkCall(CTP, 'Call lift (gallery)');
  const guideG = new THREE.CylinderGeometry(0.1, 0.1, 33, 8);
  for (const sd of [-1.7, 1.7]) root.add(pass(mesh(guideG, std(0x7a5a2b, 0.5, 0.8), UX * 8.6 + VX * sd, 24.5, UZ * 8.6 + VZ * sd)));

  // beams
  beamPivot = new THREE.Group(); beamPivot.position.set(0, 41.9, 0); root.add(beamPivot);
  const cg = new THREE.ConeGeometry(4.6, 40, 18, 1, true); cg.rotateX(-Math.PI / 2); cg.translate(0, 0, 20);
  const ig = new THREE.ConeGeometry(2.0, 42, 14, 1, true); ig.rotateX(-Math.PI / 2); ig.translate(0, 0, 21);
  for (let k = 0; k < 2; k++) {
    const bm = bas(PAL[0].beam, 0.3); G.beam.push(bm); beamMats.push([bm, 0.3]);
    const b = new THREE.Mesh(cg, bm); b.rotation.set(0.08, k * Math.PI, 0); beamPivot.add(b);
    const im = bas(PAL[0].beam, 0.42); G.beam.push(im); beamMats.push([im, 0.42]);
    const b2 = new THREE.Mesh(ig, im); b2.rotation.set(0.08, k * Math.PI, 0); beamPivot.add(b2);
  }
  // signal column
  const cm = bas(PAL[0].beam, 0.12); G.beam.push(cm); column = cm;
  root.add(mesh(new THREE.CylinderGeometry(0.9, 1.5, 160, 20, 1, true), cm, 0, 128, 0));
  const cc = bas(PAL[0].beam, 0.5); G.beam.push(cc); columnCore = cc;
  root.add(mesh(new THREE.CylinderGeometry(0.1, 0.1, 160, 8), cc, 0, 128, 0));
  const sigGeo = new THREE.TorusGeometry(1, 0.05, 6, 40); sigGeo.rotateX(Math.PI / 2);
  for (let i = 0; i < 3; i++) { const sm = bas(PAL[0].beam, 0.5); G.beam.push(sm); const o = new THREE.Mesh(sigGeo, sm); signals.push(o); root.add(o); }
  for (let i = 0; i < 4; i++) { const sm = bas(PAL[0].beam, 0.01); G.beam.push(sm); const o = new THREE.Mesh(sigGeo, sm); o.scale.set(0.01, 0.01, 0.01); msgs.push({ o, t0: -99 }); root.add(o); }

  // ===== receiver armillary high on the column =====
  const AY = 108;
  const coreM = bas(PAL[0].orb); G.orb.push(coreM);
  root.add(mesh(new THREE.SphereGeometry(1.5, 24, 16), coreM, 0, AY, 0));
  [[6.5, 0.16, [Math.PI / 2, 0, 0], 48, [0, 0.3, 0]], [9.2, 0.2, [0.5, 0, 0.6], 72, [0.18, -0.2, 0]], [12, 0.24, [-0.4, 0, -0.9], 96, [0, 0.1, 0.16]]].forEach(([r, t, tilt, n, rate], i) => {
    const pv = new THREE.Group(); pv.position.y = AY; pv.add(ringBand(r, t, tilt, n)); root.add(pv);
    const sm = bas(PAL[0].orb); G.orb.push(sm);
    const sat = mesh(new THREE.SphereGeometry(0.7 - i * 0.12, 14, 10), sm); pv.add(sat);
    arm.push({ pv, rate }); armSats.push({ sat, r, tilt, sp: 0.5 - i * 0.14, dir: i % 2 ? -1 : 1 });
  });

  // ===== island dressing =====
  const cottagePos = [-8.5, 3.0];
  const farFromPath = (x, z) => { const a = Math.atan2(z, x), pa = Math.atan2(PD[1], PD[0]); let d = Math.abs(a - pa); if (d > Math.PI) d = TAU - d; return d > 0.22; };
  const trunks = [], cones = [];
  const greens = [0x2f5d3a, 0x3b6e43, 0x28503a, 0x4a7a44];
  for (let n = 0, k = 0; n < 400 && k < 16; n++) {
    const r = 6.2 + rand() * 7.5, a = rand() * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r, g = ground(x, z);
    if (g < 2.7 || !farFromPath(x, z) || Math.hypot(x - LX, z - LZ) < 9 || Math.hypot(x - cottagePos[0], z - cottagePos[1]) < 3.4) continue;
    const h = 3.8 + rand() * 2.0, w = 0.8 + rand() * 0.5;
    trunks.push({ p: [x, g + 0.6, z] });
    cones.push({ p: [x, g + 1.0 + h / 2, z], s: [w, h, w], c: greens[k % 4] });
    k++;
  }
  root.add(inst(new THREE.CylinderGeometry(0.18, 0.28, 1.4, 6), std(0x5a4632, 0.9), trunks));
  root.add(inst(new THREE.ConeGeometry(1, 1, 7, 1), std(0xffffff, 0.85, 0, { flatShading: true }), cones, true));
  const bushes = [], flowers = [], rocks = [];
  const flc = [0xffd1dc, 0xfff3b0, 0xffffff, 0xc9b6ff];
  for (let n = 0, k = 0; n < 300 && k < 22; n++) {
    const r = 5 + rand() * 9, a = rand() * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r, g = ground(x, z);
    if (g < 2.4 || !farFromPath(x, z) || Math.hypot(x - LX, z - LZ) < 9 || Math.hypot(x - cottagePos[0], z - cottagePos[1]) < 3.4) continue;
    const s = 0.7 + rand() * 0.8;
    bushes.push({ p: [x, g + 0.25, z], s: [s * 1.2, s * 0.75, s], c: [0x58824a, 0x6a8f4c, 0x44703f][k % 3] }); k++;
  }
  root.add(pass(inst(new THREE.IcosahedronGeometry(1, 1), std(0xffffff, 0.9, 0, { flatShading: true }), bushes, true)));
  for (let n = 0, k = 0; n < 600 && k < 70; n++) {
    const r = 5.2 + rand() * 8, a = rand() * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r, g = ground(x, z);
    if (g < 2.6 || !farFromPath(x, z) || Math.hypot(x - LX, z - LZ) < 9 || Math.hypot(x - cottagePos[0], z - cottagePos[1]) < 3) continue;
    flowers.push({ p: [x, g + 0.18, z], c: flc[k % 4] }); k++;
  }
  root.add(pass(inst(new THREE.IcosahedronGeometry(0.16, 0), std(0xffffff, 0.6), flowers, true)));
  for (let k = 0; k < 28; k++) {
    const a = rand() * TAU, r = 14.2 + rand() * 3.6, x = Math.cos(a) * r, z = Math.sin(a) * r, s = 0.5 + rand() * 0.9;
    const sy = s * 0.8; rocks.push({ p: [x, sy * 1.0 + 0.05 + rand() * 0.2, z], r: [0, rand() * 3, 0], s: [s * 1.3, sy, s], c: [0x7b7873, 0x65625e, 0x8c8880][k % 3] });
  }
  root.add(inst(new THREE.IcosahedronGeometry(1, 0), std(0xffffff, 0.95, 0, { flatShading: true }), rocks, true));
  const steps = [];
  for (let i = 0; i < 10; i++) {
    const r = 5.7 + i * 0.85, x = PD[0] * r + (rand() - 0.5) * 0.25, z = PD[1] * r + (rand() - 0.5) * 0.25;
    steps.push({ p: [x, ground(x, z) + 0.03, z], s: [1, 1, 1], r: [0, rand() * 3, 0] });
  }
  root.add(inst(new THREE.CylinderGeometry(0.7, 0.75, 0.18, 8), std(0xb7b0a0, 0.9), steps));

  // keeper's cottage
  const gc = ground(cottagePos[0], cottagePos[1]);
  const cot = new THREE.Group(); cot.position.set(cottagePos[0], gc, cottagePos[1]); cot.rotation.y = Math.atan2(-cottagePos[0], -cottagePos[1]); root.add(cot);
  cot.add(mesh(new THREE.BoxGeometry(4.5, 1.8, 3.5), std(0x8c867a, 0.95), 0, -0.2, 0));
  cot.add(mesh(new THREE.BoxGeometry(4.2, 2.6, 3.2), std(0xf2eadb, 0.85), 0, 1.5, 0));
  const roofG = prism(4.8, 1.9, 3.8); cot.add(mesh(roofG, std(0xb4543a, 0.7), 0, 2.8, 0));
  cot.add(mesh(new THREE.BoxGeometry(0.6, 1.6, 0.6), std(0x8c5a46, 0.9), 1.3, 3.6, -0.8));
  cot.add(mesh(new THREE.BoxGeometry(0.9, 0.8, 0.1), bas(0xffd9a0), -1.0, 1.7, 1.62));
  cot.add(mesh(new THREE.BoxGeometry(0.8, 1.6, 0.1), std(0x2b3447, 0.6), 1.0, 1.1, 1.62));

  // ===== pier =====
  const pierYaw = PIER, planks = [], postsP = [];
  for (let i = 0; i < 28; i++) { const r = 12.2 + i * 0.5; planks.push({ p: [PD[0] * r, 2.1, PD[1] * r], r: [0, pierYaw, 0] }); }
  root.add(inst(new THREE.BoxGeometry(3.2, 0.18, 0.46), std(0x8a6a48, 0.9), planks));
  const nx = PD[1], nz = -PD[0];
  for (let r = 12.5; r <= 26; r += 3.375) for (const sd of [-1.7, 1.7]) postsP.push({ p: [PD[0] * r + nx * sd, 1.7, PD[1] * r + nz * sd], s: [1, 1.4, 1] });
  root.add(inst(new THREE.CylinderGeometry(0.16, 0.18, 2.4, 8), std(0x5a4632, 0.95), postsP));
  const ex = PD[0] * 26, ez = PD[1] * 26;
  root.add(mesh(new THREE.SphereGeometry(0.32, 12, 8), bas(0xffd9a0), ex, 3.4, ez));
  root.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.4, 6), std(0x2b3447, 0.5, 0.5), ex, 2.7, ez));
  const l1 = new THREE.PointLight(0xffe2b0, 256, 40); l1.position.set(0, 41.9, 0); root.add(l1);
  const l2 = new THREE.PointLight(0xffc27a, 110, 28); l2.position.set(ex, 4.4, ez); root.add(l2);

  // ===== standing stones with floating orbs =====
  const slabs = [], runes = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2, R = 36, h = 8 + ((i * 5) % 6), x = Math.cos(a) * R, z = Math.sin(a) * R, yaw = -a - Math.PI / 2;
    slabs.push({ p: [x, h / 2 + 0.4, z], r: [0, yaw, 0], s: [1, h, 1], c: [0x6f7280, 0x5d6170, 0x7a7c86][i % 3] });
    runes.push({ p: [Math.cos(a) * (R - 0.58), h * 0.55, Math.sin(a) * (R - 0.58)], r: [0, yaw, 0], s: [1, h * 0.5, 1] });
    const om = bas(PAL[0].orb); G.orb.push(om);
    const o = mesh(new THREE.SphereGeometry(0.8, 16, 12), om, x, h + 2.6, z); orbs.push({ o, base: h + 2.6, ph: i * 0.8 }); pass(o); root.add(o);
  }
  root.add(inst(new THREE.BoxGeometry(1.8, 1, 1.1), std(0xffffff, 0.9, 0, { flatShading: true }), slabs, true));
  const rm = bas(PAL[0].rune); G.rune.push(rm);
  root.add(inst(new THREE.BoxGeometry(0.5, 1, 0.06), rm, runes));

  // ===== drifting islets =====
  const spec = [[24, 58, 0.06, 3.2], [28, 70, -0.05, 3.8], [31, 84, 0.045, 3.0], [26, 96, -0.065, 3.5], [30, 118, 0.04, 4.0], [23, 78, -0.04, 2.8]];
  spec.forEach(([R, H, sp, sz], i) => {
    const g = new THREE.Group(); root.add(g);
    const geo = new THREE.IcosahedronGeometry(sz, 1), pa = geo.attributes.position, cl = [];
    const r2 = rng(100 + i);
    for (let v = 0; v < pa.count; v++) {
      let x = pa.getX(v), y = pa.getY(v), z = pa.getZ(v);
      const k = 1 + (r2() - 0.5) * 0.25; x *= k; z *= k;
      if (y < 0) y *= 1.9 + r2() * 0.3; else y *= 0.45;
      pa.setXYZ(v, x, y, z);
      const t = sstep(-sz * 1.5, sz * 0.2, y);
      const c = mixv(hex(0x55515a), hex(0x5f8d46), sstep(0.2, 0.9, t));
      cl.push(c[0], c[1], c[2]);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); geo.computeVertexNormals();
    const rock = new THREE.Mesh(geo, std(0xffffff, 0.9, 0, { vertexColors: true, flatShading: true }));
    g.add(rock);
    const cm2 = bas(PAL[0].aur); G.aur.push(cm2);
    const cr = new THREE.OctahedronGeometry(0.7, 0); const crystal = new THREE.Mesh(cr, cm2); crystal.scale.set(0.8, 1.9, 0.8); crystal.position.y = -sz * 1.9 - 0.6; g.add(crystal);
    if (i % 2 === 0) g.add(mesh(new THREE.ConeGeometry(0.7, 2.4, 7), std(0x2f5d3a, 0.85, 0, { flatShading: true }), 0.6, sz * 0.45 + 1.1, 0.2));
    islets.push({ g, R, H, sp, a0: i * 1.05, rock, ph: i * 1.7 });
  });

  // ===== gulls =====
  const wing = tri([0, 0, 0.35, 0, 0, -0.35, 2.1, 0.05, -0.1]), wingL = tri([0, 0, 0.35, -2.1, 0.05, -0.1, 0, 0, -0.35]);
  const gullMat = std(0xf5f3ee, 0.8);
  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group(); g.scale.set(1.5, 1.5, 1.5);
    const wr = new THREE.Mesh(wing, gullMat), wl = new THREE.Mesh(wingL, gullMat);
    g.add(wr, wl, mesh(new THREE.SphereGeometry(0.3, 8, 6), gullMat));
    markPass(g); root.add(g); gulls.push({ g, wr, wl, R: 14 + i * 4, cy: 42 + i * 5, w: (i % 2 ? -1 : 1) * (0.22 + i * 0.03), ph: i * 2.1 });
  }

  // ===== sailing boat =====
  boat = new THREE.Group(); root.add(boat);
  const hull = new THREE.SphereGeometry(1, 18, 10, 0, TAU, Math.PI / 2, Math.PI / 2); hull.scale(1.0, 0.8, 3.0);
  boat.add(mesh(hull, std(0xe8e2d4, 0.6)));
  const deck = new THREE.CircleGeometry(1, 18); deck.rotateX(-Math.PI / 2); deck.scale(1.0, 1, 3.0);
  boat.add(mesh(deck, std(0x8a6a48, 0.9), 0, 0.02, 0));
  boat.add(mesh(new THREE.CylinderGeometry(0.07, 0.09, 5, 8), std(0x5a4632, 0.9), 0, 2.5, 0.4));
  boat.add(mesh(tri([0, 0.8, 0.4, 0, 4.7, 0.4, 0, 0.8, -2.2]), std(0xf6efe0, 0.9), 0, 0, 0));
  boat.add(mesh(new THREE.SphereGeometry(0.18, 8, 6), bas(0xffd9a0), 0, 1.3, -2.3));

  // ===== sky: stars, aurora, embers =====
  for (let L = 0; L < 2; L++) {
    const N = 130, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const a = rand() * TAU, r = 6 + rand() * 38, y = 135 + rand() * 115, k = 0.8 + rand() * 0.2;
      pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = y; pos[i * 3 + 2] = Math.sin(a) * r;
      col[i * 3] = k; col[i * 3 + 1] = k; col[i * 3 + 2] = k;
    }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const sm = new THREE.PointsMaterial({ size: 1.6 + L * 0.8, vertexColors: true, color: PAL[0].star }); G.star.push(sm);
    const pts = new THREE.Points(gg, sm); stars.push(pts); root.add(pts);
  }
  const NC = 37;
  for (let k = 0; k < 6; k++) {
    const pos = new Float32Array(NC * 2 * 3), col = new Float32Array(NC * 2 * 3), idx = [];
    for (let j = 0; j < NC; j++) {
      const b = 0.32 + 0.68 * Math.pow(Math.abs(Math.sin(j * 1.3 + k * 2)), 1.4);
      col.set([b, b, b, b * 0.55, b * 0.55, b * 0.55], j * 6);
      if (j < NC - 1) idx.push(2 * j, 2 * j + 1, 2 * j + 2, 2 * j + 1, 2 * j + 3, 2 * j + 2);
    }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gg.setAttribute('color', new THREE.BufferAttribute(col, 3)); gg.setIndex(idx);
    const am = new THREE.MeshBasicMaterial({ vertexColors: true, color: PAL[0].aur, transparent: true, opacity: 0.5 }); G.aur.push(am);
    const rb = new THREE.Mesh(gg, am); rb.userData.dynamic = true; pass(rb); ribbons.push({ rb, am, a0: (k % 3) * 2.1 + (k >= 3 ? 0.14 : 0), yb: [64, 74, 66][k % 3] + (k >= 3 ? 3 : 0), ph: k * 1.9, lay: k >= 3 ? 2.6 : 0, pos }); root.add(rb);
  }
  const NE = 200, ep = new Float32Array(NE * 3), ec = new Float32Array(NE * 3);
  emberData = [];
  for (let i = 0; i < NE; i++) {
    emberData.push({ r0: 3 + rand() * 24, a0: rand() * TAU, w: (rand() - 0.5) * 0.12, y0: rand() * 80, sp: 1.2 + rand() * 2.2, ph: rand() * TAU });
    const k = 0.5 + rand() * 0.5; ec.set([k, k * 0.92, k * 0.8], i * 3);
  }
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(ep, 3)); eg.setAttribute('color', new THREE.BufferAttribute(ec, 3));
  const em = new THREE.PointsMaterial({ size: 0.15, vertexColors: true, color: PAL[0].orb }); G.orb.push(em);
  embers = new THREE.Points(eg, em); embers.userData.dynamic = true; root.add(embers);
  writeEmbers(0);

  markPass(boat);
  // ===== moon and a passing meteor =====
  const moonM = bas(0xf4f1e6); const moon = mesh(new THREE.SphereGeometry(5, 24, 16), moonM, -33, 175, -28); moon.name = 'moon'; pass(moon); root.add(moon);
  const haloM = bas(0xdfe8ff, 0.12); moonHalo = mesh(new THREE.SphereGeometry(9, 20, 12), haloM, -33, 175, -28); moonHalo.name = 'moon-halo'; pass(moonHalo); root.add(moonHalo);
  const stM = bas(0xffffff, 0.01); streak = mesh(new THREE.BoxGeometry(0.18, 0.18, 16), stM, 0, 200, 0); streak.name = 'meteor'; root.add(streak);

  // ===== ripples =====
  const rg = new THREE.RingGeometry(0.93, 1, 96); rg.rotateX(-Math.PI / 2);
  for (let i = 0; i < 4; i++) { const rm2 = bas(PAL[0].beam, 0.3); G.beam.push(rm2); const o = new THREE.Mesh(rg, rm2); o.position.y = SEA + 0.04; ambient.push(o); root.add(o); }
  for (let i = 0; i < 6; i++) { const rm2 = bas(PAL[0].beam, 0.01); G.beam.push(rm2); const o = new THREE.Mesh(rg, rm2); o.position.y = SEA + 0.06; o.scale.set(0.01, 1, 0.01); clicks.push({ o, t0: -99, cx: 0, cz: 0, R: 10, delay: 0 }); root.add(o); }

  applyPalette(true);
  update(0, 0.05);
  return root;
}

export const clickTone = 392;

function writeEmbers(t) {
  const a = embers.geometry.attributes.position.array;
  for (let i = 0; i < emberData.length; i++) {
    const e = emberData[i], ang2 = e.a0 + t * e.w, r = e.r0 + Math.sin(t * 0.3 + e.ph) * 2;
    a[i * 3] = Math.cos(ang2) * r; a[i * 3 + 1] = 3 + ((e.y0 + t * e.sp) % 80) + Math.sin(t + e.ph) * 0.5; a[i * 3 + 2] = Math.sin(ang2) * r;
  }
}

function applyPalette(now, dt = 0.05) {
  const k = now ? 1 : 1 - Math.exp(-dt * 1.6);
  for (const key of Object.keys(cur)) {
    cur[key].lerp(tgt[key], k);
    for (const m of G[key]) m.color.copy(cur[key]);
  }
}

export function onKeys(keys) {
  const has = (n) => keys.indexOf(n) >= 0;
  const sp = has(' ');
  if (sp && !prevSpace) { palIdx = (palIdx + 1) % PAL.length; for (const k of Object.keys(cur)) tgt[k].set(PAL[palIdx][k]); flash = Math.max(flash, 0.5); }
  prevSpace = sp;
  const dir = (has('arrowleft') ? 1 : 0) - (has('arrowright') ? 1 : 0);
  if (dir !== 0) { ang += dir * 0.07; holdUntil = T + 2.5; }
}

export function onVisit(near) {
  nearV = !!near;
  if (near) { flash = Math.max(flash, 0.9); boost = Math.max(boost, 0.5); }
}

function liftStep(delta) {
  const dt = Math.min(0.062, delta);
  if (ly !== lt) {
    if (lopen > 0) lopen = Math.max(0, lopen - 1.5 * dt);
    else {
      const rem = Math.abs(lt - ly);
      lv = Math.min(9, lv + 6 * dt, Math.sqrt(10 * rem));
      if (rem <= Math.max(0.001, dt * lv)) { ly = lt; lv = 0; } else ly += Math.sign(lt - ly) * dt * lv;
    }
  } else lopen = Math.min(1, lopen + dt * 1.5);
  car.position.y = ly;
  const idle = ly === lt && lopen === 1;
  liftPad.visible = idle; callB.visible = idle && ly !== LBOT; callT.visible = idle && ly !== LTOP;
}

export function onClick(x, y, z) {
  if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return;
  const near = (q) => Math.abs(x - q[0]) < 0.6 && Math.abs(y - q[1]) < 0.8 && Math.abs(z - q[2]) < 0.6;
  const idle = ly === lt && lopen === 1;
  if (near([LX, ly, LZ])) { if (idle) { lt = ly < (LBOT + LTOP) / 2 ? LTOP : LBOT; flash = Math.max(flash, 0.6); } return; }
  if (near(CBP)) { if (idle && ly !== LBOT) lt = LBOT; return; }
  if (near(CTP)) { if (idle && ly !== LTOP) lt = LTOP; return; }
  const r = Math.hypot(x, z);
  const m = msgs[msgNext++ % msgs.length]; m.t0 = T;
  if (y > 9 && r < 8) { flash = 1; boost = 1; return; }
  const cx = Math.max(-44, Math.min(44, x)), cz = Math.max(-44, Math.min(44, z));
  const R = Math.max(3, Math.min(22, 47 - Math.max(Math.abs(cx), Math.abs(cz))));
  for (let d = 0; d < 2; d++) { const c = clicks[clickNext++ % clicks.length]; c.t0 = T; c.cx = cx; c.cz = cz; c.R = R * (d ? 0.65 : 1); c.delay = d * 0.45; }
  aim = Math.atan2(cx, cz); aimUntil = T + 6; flash = Math.max(flash, 0.4);
}

export function update(t, dt) {
  const prev = T; T = t;
  const d = Math.min(0.15, Math.max(0.001, dt));
  applyPalette(false, d);
  liftStep(d);
  flash = Math.max(0, flash - d * 0.7); boost = Math.max(0, boost - d * 0.25);
  // beam
  if (T < aimUntil) { let df = aim - ang; df = Math.atan2(Math.sin(df), Math.cos(df)); ang += df * Math.min(1, d * 2.5); }
  else if (T > holdUntil) ang += (0.3 + boost * 1.8) * d;
  beamPivot.rotation.y = ang;
  const f = Math.min(1, flash);
  for (const e of beamMats) e[0].opacity = Math.min(0.95, e[1] + 0.3 * f);
  lampMat.color.copy(cur.beam).lerp(_c.set(0xffffff), f);
  glassMat.opacity = 0.28 + 0.2 * f;
  column.opacity = 0.12 + 0.08 * f; columnCore.opacity = Math.min(1, 0.5 + 0.3 * f);
  vane.rotation.y = 0.9 * Math.sin(t * 0.21) + 0.4 * Math.sin(t * 0.67) + boost * t * 3;
  // signals climbing the column
  signals.forEach((o, i) => {
    const ph = ((t / 16 + i / 3) % 1), y = 50 + ph * 150, s = 2.4 + ph * 4;
    o.position.y = y; o.scale.set(s, s, s); o.material.opacity = 0.55 * Math.sin(Math.PI * ph);
  });
  msgs.forEach((m) => {
    const ph = (t - m.t0) / 7;
    if (ph < 0 || ph > 1) { m.o.scale.set(0.01, 0.01, 0.01); m.o.position.y = 45; m.o.material.opacity = 0.01; return; }
    const s = 2 + ph * 5; m.o.position.y = 44 + ph * 150; m.o.scale.set(s, s, s); m.o.material.opacity = 0.8 * Math.sin(Math.PI * Math.min(1, ph * 1.2));
  });
  // ripples
  ambient.forEach((o, i) => {
    const ph = ((t / 14 + i / 4) % 1), s = 14 + ph * 28;
    o.scale.set(s, 1, s); o.material.opacity = 0.34 * (1 - ph) * sstep(0, 0.12, ph);
  });
  clicks.forEach((c) => {
    const ph = (t - c.t0 - c.delay) / 4.5;
    if (ph < 0 || ph > 1) { c.o.scale.set(0.01, 1, 0.01); c.o.position.set(0, SEA + 0.06, 0); c.o.material.opacity = 0.01; return; }
    const e = 1 - (1 - ph) * (1 - ph), s = 0.5 + c.R * e;
    c.o.position.set(c.cx, SEA + 0.06, c.cz); c.o.scale.set(s, 1, s); c.o.material.opacity = 0.75 * (1 - ph);
  });
  // orbs
  orbs.forEach((b) => { b.o.position.y = b.base + Math.sin(t * 0.9 + b.ph) * 0.7; });
  // armillary
  arm.forEach((a, i) => { a.pv.rotation.set(a.rate[0] * t, a.rate[1] * t, a.rate[2] * t); });
  armSats.forEach((s) => {
    const a = t * s.sp * s.dir; _p.set(Math.cos(a) * s.r, Math.sin(a) * s.r, 0); _e.set(s.tilt[0], s.tilt[1], s.tilt[2]); _p.applyEuler(_e); s.sat.position.copy(_p);
  });
  // islets
  islets.forEach((o) => {
    const a = o.a0 + t * o.sp;
    o.g.position.set(Math.cos(a) * o.R, o.H + Math.sin(t * 0.4 + o.ph) * 1.6, Math.sin(a) * o.R);
    o.g.rotation.y = t * 0.08 + o.ph;
  });
  // gulls
  gulls.forEach((o) => {
    const a = o.ph + t * o.w, fl = Math.sin(t * 5 + o.ph) * 0.45;
    o.g.position.set(Math.cos(a) * o.R, o.cy + Math.sin(t * 0.6 + o.ph) * 1.8, Math.sin(a) * o.R);
    o.g.rotation.y = -a + (o.w < 0 ? Math.PI : 0);
    o.wr.rotation.z = fl; o.wl.rotation.z = -fl;
  });
  // boat
  const ba = 1.0 + t * 0.045;
  boat.position.set(Math.cos(ba) * 31, SEA + 0.2 + Math.sin(t * 1.1) * 0.12, Math.sin(ba) * 31);
  boat.rotation.set(Math.sin(t * 0.8) * 0.03, -ba, Math.sin(t * 0.9) * 0.05);
  // moon breathes, a meteor crosses every 13 s
  moonHalo.material.opacity = 0.1 + 0.04 * Math.sin(t * 0.5);
  {
    const ph = (t % 13) / 1.6;
    if (ph < 1) { streak.position.set(34 - ph * 70, 235 - ph * 70, 26 - ph * 50); streak.rotation.set(0, 0, 0); streak.lookAt(0, 0, 0); streak.material.opacity = 0.9 * Math.sin(Math.PI * ph) + 0.01; }
    else { streak.position.set(0, 200, 0); streak.material.opacity = 0.01; }
  }
  // sky
  stars[0].material.color.copy(cur.star).multiplyScalar(0.65 + 0.35 * Math.sin(t * 0.9));
  stars[1].material.color.copy(cur.star).multiplyScalar(0.65 + 0.35 * Math.sin(t * 0.9 + 2.4));
  ribbons.forEach((r) => {
    const p = r.pos;
    for (let j = 0; j < 37; j++) {
      const a = r.a0 + (j / 36) * 1.7, R = 38 + r.lay + 3 * Math.sin(j * 0.35 + t * 0.5 + r.ph) + 2.2 * Math.sin(j * 1.5 + r.ph);
      const yb = r.yb + 4 * Math.sin(j * 0.25 - t * 0.4 + r.ph), yt = yb + 20 + 5 * Math.sin(j * 0.3 + t * 0.35 + r.ph) + ((j % 3) - 1) * 2.4;
      const cx = Math.cos(a) * R, cz = Math.sin(a) * R;
      p[j * 6] = cx; p[j * 6 + 1] = yb; p[j * 6 + 2] = cz; p[j * 6 + 3] = cx; p[j * 6 + 4] = yt; p[j * 6 + 5] = cz;
    }
    r.am.opacity = 0.44 + 0.12 * Math.sin(t * 0.7 + r.ph);
  });
  writeEmbers(t);
}

export function advance(world) {
  const d = (world && world.state && world.state.d) | 0;
  return { d: Math.min(180, d + 1) };
}
