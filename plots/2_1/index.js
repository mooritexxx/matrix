import * as THREE from 'three';

// Armillary of Slow Tides: a stone dais, a glowing core and three counter-turning brass rings.
const brass = new THREE.MeshStandardMaterial({ color: 0xc89b4a, roughness: 0.32, metalness: 0.9 });
const darkBrass = new THREE.MeshStandardMaterial({ color: 0x7a5a2b, roughness: 0.45, metalness: 0.85 });
const stone = new THREE.MeshStandardMaterial({ color: 0xd9d4c8, roughness: 0.85, metalness: 0.02 });
const slate = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.7, metalness: 0.15 });
const glow = new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x4fd0ff, emissiveIntensity: 1.6, roughness: 0.2, metalness: 0 });
const inlay = new THREE.MeshBasicMaterial({ color: 0x6fd8ff });

const CORE_Y = 20;
let rings = [];
let sats = [];
let core, halo, dust;

function lcg(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

function ringGroup(radius, tube, tilt, tickCount) {
  const g = new THREE.Group();
  const band = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 12, 96), brass);
  g.add(band);
  const ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(tube * 0.9, tube * 3.2, tube * 0.9), darkBrass, tickCount);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < tickCount; i++) {
    const a = (i / tickCount) * Math.PI * 2;
    p.set(Math.cos(a) * radius, Math.sin(a) * radius, 0);
    q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), a);
    s.set(1, i % 6 === 0 ? 1.8 : 1, 1);
    m.compose(p, q, s);
    ticks.setMatrixAt(i, m);
  }
  g.add(ticks);
  g.rotation.set(tilt[0], tilt[1], tilt[2]);
  return g;
}

export function build(world) {
  const root = new THREE.Group();

  // Dais
  const d1 = new THREE.Mesh(new THREE.CylinderGeometry(19, 20, 0.8, 64), stone); d1.position.y = 0.4;
  const d2 = new THREE.Mesh(new THREE.CylinderGeometry(15, 16, 0.8, 64), slate); d2.position.y = 1.2;
  const d3 = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 5.4, 1.4, 48), stone); d3.position.y = 2.3;
  root.add(d1, d2, d3);
  for (const r of [13.5, 11, 8.5]) {
    const inl = new THREE.Mesh(new THREE.RingGeometry(r - 0.12, r + 0.12, 96), inlay);
    inl.rotation.x = -Math.PI / 2; inl.position.y = 1.62; root.add(inl);
  }

  // Spindle and cradle
  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.5, CORE_Y - 3, 16), brass);
  spindle.position.y = 3 + (CORE_Y - 3) / 2; root.add(spindle);
  for (let i = 0; i < 4; i++) {
    const holder = new THREE.Group();
    holder.rotation.y = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const arch = new THREE.Mesh(new THREE.TorusGeometry(7.5, 0.28, 10, 48, Math.PI / 2), darkBrass);
    arch.rotation.z = Math.PI / 2;
    arch.position.set(0, 1.6, 0);
    holder.add(arch);
    root.add(holder);
  }

  // Core
  core = new THREE.Mesh(new THREE.SphereGeometry(1.6, 32, 20), glow); core.position.y = CORE_Y;
  halo = new THREE.Mesh(new THREE.SphereGeometry(2.6, 24, 16), new THREE.MeshBasicMaterial({ color: 0x7fdcff, transparent: true, opacity: 0.16, wireframe: true }));
  halo.position.y = CORE_Y;
  root.add(core, halo);
  const light = new THREE.PointLight(0x8fe4ff, 90, 38); light.position.set(0, CORE_Y, 0); root.add(light);

  // Rings, each pivoting on a different axis
  const specs = [ [5.5, 0.16, [Math.PI / 2, 0, 0], 48, [0, 0.35, 0]], [8, 0.2, [0.5, 0, 0.6], 72, [0.2, -0.22, 0]], [10.5, 0.24, [-0.4, 0, -0.9], 96, [0, 0.12, 0.18]] ];
  rings = []; sats = [];
  specs.forEach(([r, t, tilt, n, rate], idx) => {
    const pivot = new THREE.Group(); pivot.position.y = CORE_Y;
    const g = ringGroup(r, t, tilt, n); pivot.add(g);
    const sat = new THREE.Mesh(new THREE.SphereGeometry(0.55 - idx * 0.08, 20, 14), idx === 1 ? glow : brass);
    pivot.add(sat);
    root.add(pivot);
    rings.push({ pivot, g, rate, r, tilt, idx }); sats.push({ sat, r, tilt, speed: 0.5 - idx * 0.13 });
  });

  // Drifting motes
  const rnd = lcg(7), N = 360, pos = new Float32Array(N * 3), col = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const a = rnd() * Math.PI * 2, rad = 3 + rnd() * 17, y = 2 + rnd() * 34;
    pos.set([Math.cos(a) * rad, y, Math.sin(a) * rad], i * 3);
    const k = 0.5 + rnd() * 0.5; col.set([0.6 * k, 0.9 * k, 1 * k], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  dust = new THREE.Points(geo, new THREE.PointsMaterial({ size: 2, vertexColors: true }));
  root.add(dust);
  return root;
}

export function update(t, dt) {
  rings.forEach((o) => {
    o.pivot.rotation.x = o.rate[0] * t; o.pivot.rotation.y = o.rate[1] * t; o.pivot.rotation.z = o.rate[2] * t;
  });
  sats.forEach((s, i) => {
    const a = t * s.speed * (i % 2 ? -1 : 1);
    const v = new THREE.Vector3(Math.cos(a) * s.r, Math.sin(a) * s.r, 0);
    v.applyEuler(new THREE.Euler(s.tilt[0], s.tilt[1], s.tilt[2]));
    s.sat.position.copy(v);
  });
  const k = 1 + Math.sin(t * 1.4) * 0.08;
  core.scale.set(k, k, k); halo.rotation.y = t * 0.2; halo.rotation.x = t * 0.1;
  dust.rotation.y = t * 0.03;
}
