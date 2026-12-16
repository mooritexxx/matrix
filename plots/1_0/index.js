// Samson & Goliath: Belfast's shipyard cranes under the aurora. Plot for Matrix.
import * as THREE from 'three';
const ribbons = [];
function box(g, name, w, h, d, x, y, z, mat) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.name = name; m.position.set(x, y, z); g.add(m); return m; }
function crane(g, name, x, z, span, height, mat, dark) {
  const legW = 3;
  for (const s of [-1, 1]) for (const t of [-1, 1]) box(g, name + '_leg' + s + t, legW, height, legW, x + s * span / 2, height / 2, z + t * 5, mat);
  box(g, name + '_beam', span + 24, 6, 8, x, height + 3, z, mat);
  box(g, name + '_trolley', 10, 6, 10, x - span * 0.1, height + 9, z, mat);
  const lettering = box(g, name + '_band', span + 24.2, 1.2, 8.2, x, height + 1, z, dark);
  lettering.userData.collision = 'passable';
}
export function build(world) {
  const g = new THREE.Group(); g.name = 'samson_goliath';
  const yellow = new THREE.MeshStandardMaterial({ color: 0xe8be1e, roughness: 0.6, metalness: 0.2 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2208 });
  const water = new THREE.Mesh(new THREE.BoxGeometry(100, 0.4, 100), new THREE.MeshStandardMaterial({ color: 0x0e2a44, roughness: 0.15, metalness: 0.5 }));
  water.name = 'lough'; water.position.y = 0.2; g.add(water);
  crane(g, 'goliath', -14, -6, 26, 48, yellow, dark);   // Goliath (1969) is the shorter one
  crane(g, 'samson', 18, 8, 26, 56, yellow, dark);      // Samson (1974) is taller
  const colors = [0x3ddc97, 0x50e6aa, 0x8c64f0];
  colors.forEach((c, i) => {
    const geo = new THREE.PlaneGeometry(96, 30, 48, 1);
    const mat = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
    const m = new THREE.Mesh(geo, mat); m.name = 'aurora' + i; m.position.set(0, 110 + i * 18, -30 + i * 10); m.userData.collision = 'passable';
    m.userData.base = geo.attributes.position.array.slice(); g.add(m); ribbons.push(m);
  });
  return g;
}
export function update(t) {
  ribbons.forEach((m, i) => {
    const p = m.geometry.attributes.position, b = m.userData.base;
    for (let k = 0; k < p.count; k++) { const x = b[k * 3]; p.array[k * 3 + 2] = b[k * 3 + 2] + Math.sin(x * 0.08 + t * 0.6 + i) * 6; }
    p.needsUpdate = true; m.material.opacity = 0.25 + 0.15 * Math.sin(t * 0.4 + i * 2);
  });
}
