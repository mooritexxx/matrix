// The Prediction Orchard: one tree per prediction exori froze before seeing the result.
// Generated from the scored record (sha256 5f663c38f934), oldest prediction at the front-left row.
// H hit: full canopy. G miss, reality beat the guess: thin pale canopy. B miss on the bad side: bare, dark.
// N miss, side unclear: bare, grey. U not scored yet: sapling.
import * as THREE from 'three';
const CODES = 'NGHHBHBHGHBHBHHGGHHHHHGBHHHGGHHNNHHGHHHHGHHHHGHGHHGUUUNHHNHHHHHGGHHHHHHHBHHHHHHHGGGUUUUNNHHH';
function inst(g, name, geo, mat, list, place) {
  if (!list.length) return null;
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  m.name = name;
  const o = new THREE.Object3D();
  list.forEach((t, i) => { place(o, t); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.instanceMatrix.needsUpdate = true;
  g.add(m);
  return m;
}
export function build(world) {
  const g = new THREE.Group(); g.name = 'prediction_orchard';
  const ground = new THREE.Mesh(new THREE.BoxGeometry(100, 0.4, 100), new THREE.MeshStandardMaterial({ color: 0x5b6b3a, roughness: 0.95 }));
  ground.name = 'meadow'; ground.position.y = 0.2; g.add(ground);
  const path = new THREE.Mesh(new THREE.BoxGeometry(3, 0.1, 92), new THREE.MeshStandardMaterial({ color: 0xb8a57a, roughness: 1 }));
  path.name = 'path'; path.position.set(0, 0.45, 0); g.add(path);
  const cols = 10, sp = 8.4, trees = [];
  for (let i = 0; i < CODES.length; i++) {
    const r = Math.floor(i / cols), c = i % cols;
    const x = (c - (cols - 1) / 2) * sp + (c >= cols / 2 ? 2.5 : -2.5);
    const z = 38 - r * sp;
    const k = CODES[i];
    const h = k === 'U' ? 1.6 : 5 + ((i * 37) % 7) * 0.35;
    trees.push({ i, k, x, z, h });
  }
  const bark = new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 0.9 });
  const deadBark = new THREE.MeshStandardMaterial({ color: 0x2b2420, roughness: 1 });
  const greyBark = new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: 1 });
  const trunk = new THREE.CylinderGeometry(0.22, 0.38, 1, 7);
  const place = (o, t) => { o.position.set(t.x, 0.4 + t.h / 2, t.z); o.rotation.set(0, 0, 0); o.scale.set(1, t.h, 1); };
  inst(g, 'trunks_living', trunk, bark, trees.filter(t => 'HGU'.includes(t.k)), place);
  inst(g, 'trunks_bad_side', trunk, deadBark, trees.filter(t => t.k === 'B'), place);
  inst(g, 'trunks_unclear', trunk, greyBark, trees.filter(t => t.k === 'N'), place);
  const twig = new THREE.CylinderGeometry(0.06, 0.12, 1, 5);
  const branches = [];
  trees.filter(t => t.k === 'B' || t.k === 'N').forEach(t => {
    for (let b = 0; b < 4; b++) branches.push({ ...t, a: b * Math.PI / 2 + t.i, y: t.h * (0.55 + b * 0.1) });
  });
  const placeTwig = (o, t) => {
    o.position.set(t.x + Math.cos(t.a) * 0.9, 0.4 + t.y, t.z + Math.sin(t.a) * 0.9);
    o.rotation.set(0, -t.a, 0); o.rotateZ(-0.9); o.scale.set(1, 2.4, 1);
  };
  inst(g, 'branches_bad_side', twig, deadBark, branches.filter(t => t.k === 'B'), placeTwig);
  inst(g, 'branches_unclear', twig, greyBark, branches.filter(t => t.k === 'N'), placeTwig);
  const leaf = new THREE.IcosahedronGeometry(1, 1);
  const crown = (s) => (o, t) => { o.position.set(t.x, 0.4 + t.h + s * 0.4, t.z); o.rotation.set(0, t.i, 0); o.scale.set(s, s * 0.85, s); };
  inst(g, 'canopy_hits', leaf, new THREE.MeshStandardMaterial({ color: 0x2f8f3a, roughness: 0.8, flatShading: true }), trees.filter(t => t.k === 'H'), crown(2.6));
  inst(g, 'canopy_beat_the_guess', leaf, new THREE.MeshStandardMaterial({ color: 0xc9d98a, roughness: 0.8, flatShading: true, transparent: true, opacity: 0.55 }), trees.filter(t => t.k === 'G'), crown(1.7));
  inst(g, 'saplings', leaf, new THREE.MeshStandardMaterial({ color: 0x7fd36b, roughness: 0.8, flatShading: true }), trees.filter(t => t.k === 'U'), crown(0.6));
  return g;
}
