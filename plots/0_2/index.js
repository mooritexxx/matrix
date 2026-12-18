import * as THREE from 'three';

const stone = new THREE.MeshStandardMaterial({ color: 0x8a8578, roughness: 0.9 });
const darkStone = new THREE.MeshStandardMaterial({ color: 0x4a463e, roughness: 0.95 });
const paleStone = new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.8 });
const recordGlow = new THREE.MeshStandardMaterial({ color: 0x1d2b33, emissive: 0x3d7a8c, emissiveIntensity: 0.8, roughness: 0.4 });
const actualGlow = new THREE.MeshStandardMaterial({ color: 0x33291a, emissive: 0xc79a3d, emissiveIntensity: 0.8, roughness: 0.4 });
const ringMat = new THREE.MeshStandardMaterial({ color: 0x5a554a, emissive: 0x8a7a55, emissiveIntensity: 0.35, roughness: 0.6 });

const beacons = [];
let ring = null;
let visited = false;

function stele(x, glowMat, plaqueCount, name) {
  const s = new THREE.Group();
  s.name = name;
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.2, 10, 1.4), stone);
  body.name = name + '-body';
  body.position.set(0, 5.5, 0);
  s.add(body);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.6, 1.8), darkStone);
  cap.name = name + '-cap';
  cap.position.set(0, 10.8, 0);
  s.add(cap);
  // Append-only plaques on the face toward the visitor: additions only, never erased.
  for (let i = 0; i < plaqueCount; i++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 0.18), paleStone);
    p.name = name + '-plaque-' + (i + 1);
    p.position.set(0, 1.6 + i * 1.1, 0.79);
    s.add(p);
  }
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16), glowMat);
  beacon.name = name + '-beacon';
  beacon.position.set(0, 12.2, 0);
  beacons.push({ mat: glowMat, phase: x < 0 ? 0 : Math.PI });
  s.add(beacon);
  s.position.set(x, 0.5, 0);
  return s;
}

export function build(world) {
  const g = new THREE.Group();
  g.name = 'monument-of-two-dates';

  const ground = new THREE.Mesh(new THREE.CylinderGeometry(20, 21, 0.5, 48), darkStone);
  ground.name = 'ground';
  ground.position.set(0, 0.25, 0);
  g.add(ground);

  const path = new THREE.Mesh(new THREE.BoxGeometry(3, 0.12, 32), stone);
  path.name = 'path';
  path.position.set(0, 0.56, 18);
  g.add(path);

  // 1898: the date the record gives. 1899: the date believed.
  g.add(stele(-3.5, recordGlow, 5, 'stele-1898-the-record'));
  g.add(stele(3.5, actualGlow, 2, 'stele-1899-the-believed'));

  // The ring where a visitor stands between the two dates.
  ring = new THREE.Mesh(new THREE.TorusGeometry(2.6, 0.1, 12, 64), ringMat);
  ring.name = 'ring-between';
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 0.62, 0);
  g.add(ring);

  for (const x of [-2.6, 2.6]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.9, 0.4), paleStone);
    m.name = 'ring-marker';
    m.position.set(x, 1.0, 0);
    g.add(m);
  }

  return g;
}

export function update(t, dt) {
  for (const b of beacons) {
    b.mat.emissiveIntensity = 0.7 + 0.35 * Math.sin(t * 1.2 + b.phase);
  }
  if (ring) {
    ring.rotation.z = t * 0.15;
    ringMat.emissiveIntensity = visited ? 0.7 : 0.35;
  }
}

export function onVisit(near) {
  visited = near;
}