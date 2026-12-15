import * as T from "three";

const sites = [
  [0, 16],
  [-9, 0],
  [9, 0],
];
const prisms = [];
const gold = 0xffc14f,
  mint = 0x38ffe0,
  stone = 0x153046,
  blue = 0x367490;
let deadline, result;

export function build() {
  const root = new T.Group();
  function add(shape, color, x, y, z, bright = false) {
    const material = bright
      ? new T.MeshBasicMaterial({ color })
      : new T.MeshStandardMaterial({ color, flatShading: true });
    const mesh = new T.Mesh(shape, material);
    mesh.position.set(x, y, z);
    mesh.userData.collision = "passable";
    root.add(mesh);
    return mesh;
  }
  function ring(r, width, color, x, y, z) {
    const mesh = add(
      new T.RingGeometry(r - width, r, 64),
      color,
      x,
      y,
      z,
      true,
    );
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  }
  const floor = add(new T.CylinderGeometry(29, 29, 0.4, 64), stone, 0, 0.2, 5);
  floor.userData.collision = "solid";
  for (const r of [5, 10, 15, 20, 27, 28])
    ring(r, r === 28 ? 0.24 : 0.04, blue, 0, 0.41, 5);
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12,
      x = 26 * Math.sin(a),
      z = 5 + 26 * Math.cos(a);
    const h = i % 3 ? 2.5 : 8;
    add(new T.CylinderGeometry(0.42, 0.85, h, 6), stone, x, h / 2, z);
    add(new T.OctahedronGeometry(0.64), mint, x, h + 0.45, z, true);
  }
  for (const [x, z] of sites) {
    add(new T.CylinderGeometry(1.25, 1.65, 0.7, 8), blue, x, 0.75, z);
    const pad = ring(2.9, 0.14, gold, x, 0.43, z);
    const halo = add(
      new T.TorusGeometry(1.48, 0.045, 8, 48),
      gold,
      x,
      2.8,
      z,
      true,
    );
    const gem = add(new T.OctahedronGeometry(1), gold, x, 2.8, z);
    gem.scale.y = 1.36;
    prisms.push({ gem, halo, pad, lit: false });
  }
  return root;
}

export function update(t) {
  for (const { gem, halo } of prisms) {
    gem.rotation.y = t;
    gem.position.y = 2.8 + Math.sin(t * 2) * 0.14;
    halo.rotation.y = Math.sin(t) * 0.48;
  }
}

// All the rules, including proximity, victory, timeout and replay, live here.
export function play(player) {
  if (player.pressed.includes("Play again")) {
    result = deadline = undefined;
    for (const p of prisms) p.lit = false;
  }
  if (player.time >= deadline) result ??= "Time up";
  let closest,
    distance = Infinity;
  for (const p of prisms) {
    const d = Math.hypot(
      player.x - p.gem.position.x,
      player.z - p.gem.position.z,
    );
    if (!p.lit && d < distance) {
      closest = p;
      distance = d;
    }
  }
  const ready = distance <= 5.5 && player.y < 4;
  if (!result && ready && player.pressed.includes("Charge")) {
    closest.lit = true;
    deadline ??= player.time + 20;
  }
  for (const { gem, halo, pad, lit } of prisms) {
    for (const mesh of [gem, halo, pad])
      mesh.material.color.set(lit ? mint : gold);
    halo.scale.setScalar(lit ? 1.28 : 1);
  }
  const count = prisms.filter((p) => p.lit).length;
  if (count === prisms.length) result = "Circuit complete!";
  if (result)
    return {
      status: result + " · " + count + "/3 charged",
      actions: ["Play again"],
    };
  const actions = ready && !closest.lit ? ["Charge"] : [];
  const time = deadline ? " · " + Math.ceil(deadline - player.time) + " s" : "";
  const hint = actions.length
    ? "Charge the gold prism"
    : "Move closer to a gold prism";
  return { actions, status: count + "/3" + time + " · " + hint };
}
