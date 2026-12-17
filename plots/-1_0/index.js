import * as T from "three";

const crystals = [];
let active = false;
let pulse = 0;

export function build() {
  const root = new T.Group();

  const stone = 0x2a2a35;
  const teal = 0x3ee5c7;
  const amber = 0xffc14f;
  const violet = 0xc77dff;
  const sky = 0x7ec8e3;

  function add(shape, color, x, y, z, opts = {}) {
    const mat = opts.lit
      ? new T.MeshBasicMaterial({ color, transparent: true, opacity: opts.opacity ?? 1 })
      : new T.MeshStandardMaterial({ color, flatShading: true });
    const mesh = new T.Mesh(shape, mat);
    mesh.position.set(x, y, z);
    if (opts.scale) mesh.scale.set(...opts.scale);
    if (opts.rotation) mesh.rotation.set(...opts.rotation);
    mesh.userData.collision = opts.solid ? "solid" : "passable";
    root.add(mesh);
    return mesh;
  }

  // Central platform
  add(new T.CylinderGeometry(14, 16, 0.6, 64), stone, 0, 0.3, 0, { solid: true });
  add(new T.CylinderGeometry(13.8, 13.8, 0.05, 64), 0x3a3a4a, 0, 0.63, 0);

  // Ring of small standing stones
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI * 2) / 12;
    const r = 11;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    const h = 1.2 + 0.6 * Math.sin(i * 3);
    add(new T.CylinderGeometry(0.35, 0.5, h, 6), 0x555566, x, h / 2, z, { solid: true });
  }

  // Central obelisk
  const obelisk = add(new T.CylinderGeometry(0.8, 1.4, 10, 8), 0x4a4a5a, 0, 5.3, 0, { solid: true });
  const obeliskGlow = add(new T.CylinderGeometry(0.6, 1.2, 9.8, 8), teal, 0, 5.3, 0, { lit: true, opacity: 0.0 });

  // Floating crystal bells
  const bellColors = [teal, amber, violet, sky, 0xff6b6b, 0x9af7a0];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6 + 0.3;
    const r = 5.5;
    const x = Math.sin(a) * r;
    const z = Math.cos(a) * r;
    const y = 7 + 1.5 * Math.sin(i * 2.5);

    const gem = add(new T.OctahedronGeometry(1.2, 0), bellColors[i], x, y, z, { lit: true, opacity: 0.35 });
    gem.userData.baseY = y;
    gem.userData.phase = i * 1.1;
    gem.userData.baseX = x;
    gem.userData.baseZ = z;
    gem.userData.color = bellColors[i];

    crystals.push(gem);
  }

  // Ground rune rings
  const rings = [];
  for (let i = 0; i < 3; i++) {
    const geo = new T.TorusGeometry(3 + i * 3.5, 0.08, 8, 64);
    const mesh = add(geo, teal, 0, 0.65, 0, { lit: true, opacity: 0.2 });
    mesh.rotation.x = -Math.PI / 2;
    rings.push(mesh);
  }

  // Store references for animation
  root.userData = { obeliskGlow, rings, crystals };

  return root;
}

export function update(t, dt) {
  pulse += dt;

  for (let i = 0; i < crystals.length; i++) {
    const gem = crystals[i];
    const baseY = gem.userData.baseY;
    const phase = gem.userData.phase;

    gem.rotation.y = t * 0.5 + phase;
    gem.rotation.x = Math.sin(t * 0.7 + phase) * 0.3;

    if (active) {
      gem.position.y = baseY + Math.sin(t * 3 + phase) * 1.2;
      gem.scale.setScalar(1.2 + 0.15 * Math.sin(t * 4 + phase));
      gem.material.opacity = 0.7 + 0.2 * Math.sin(t * 5 + phase);
    } else {
      gem.position.y = baseY + Math.sin(t * 1.2 + phase) * 0.2;
      gem.scale.setScalar(1);
      gem.material.opacity = 0.35;
    }
  }
}

export function onVisit(near) {
  active = near;
}
