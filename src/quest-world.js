import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { api } from "../api/contract";
import { drops, slotFor } from "./quests";
import { coords, locationKey } from "./config";

// Geometry is built once. A full island costs at most three instanced draws.
function painted(geometry, hex) {
  const color = new T.Color(hex),
    rgb = [];
  for (let i = 0; i < geometry.attributes.position.count; i++)
    rgb.push(color.r, color.g, color.b);
  geometry.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  return geometry;
}
function coin() {
  const disc = (r, d, hex) =>
    painted(new T.CylinderGeometry(r, r, d, 20).rotateX(Math.PI / 2), hex);
  return mergeGeometries([
    disc(5.7, 1.6, 0xe59719),
    disc(5.5, 1.9, 0xffea81),
    disc(4.6, 2, 0xffbd30),
    painted(new T.BoxGeometry(3.8, 3.8, 2.3).rotateZ(Math.PI / 4), 0xfff7ae),
  ]);
}
function scout(aurora) {
  const shell = aurora ? 0xad97ff : 0xb5ffdf,
    trim = aurora ? 0x65e4ff : 0x42bba0;
  const box = (x, y, z, w, h, d, c) =>
    painted(new T.BoxGeometry(w, h, d).translate(x, y, z), c);
  return mergeGeometries([
    box(0, 1, 0, 4.5, 3.2, 3.3, shell),
    box(0, 1, 1.65, 3.8, 2.2, 0.28, 0x123832),
    box(0, -1.7, 0, 3, 1.8, 2.5, trim),
    box(0, -2.7, 0, 1.6, 0.45, 1.5, 0xffdb66),
    box(0, 3, 0, 0.2, 1, 0.2, trim),
    box(0, 3.6, 0, 0.65, 0.65, 0.65, 0xffdb66),
    ...[-1, 1].flatMap((i) => [
      box(i * 0.85, 1, 1.83, 0.45, 0.9, 0.15, 0x80ffed),
      box(i * 2.45, 1, 0, 0.6, 1.4, 1.5, trim),
      box(i * 2, -1.5, 0, 0.6, 1.5, 1, shell),
    ]),
  ]);
}
export function questWorld(scene) {
  const group = new T.Group(),
    pose = new T.Object3D();
  scene.add(group);
  const material = new T.MeshBasicMaterial({ vertexColors: true });
  function batch(geo, capacity) {
    const mesh = new T.InstancedMesh(geo, material, capacity);
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  }
  const coins = batch(coin(), 9),
    plain = batch(scout(false), 162),
    rare = batch(scout(true), 162);
  let round,
    activeZone,
    positions = [],
    players = [],
    generation = 0;
  function refresh(zone, slot, owners) {
    round = slot;
    if (zone !== activeZone) players = [];
    activeZone = zone;
    const request = ++generation;
    const local = (key) => coords(locationKey(key, zone)).map((n) => n * 100);
    positions = drops(slot, zone).map((key) => [
      ...local(key),
      owners.has(key),
    ]);
    const ids = new Set([...owners.values()].map((p) => String(p.id)));
    fetch(api + "/v1/quests?avatars=1&island=" + zone)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(({ avatars }) => {
        if (request !== generation) return;
        players = avatars
          .filter((a) => ids.has(a.agent))
          .map((a) => ({
            base: local(a.location),
            mesh: a.avatar === "aurora" ? rare : plain,
            phase: parseInt(a.agent.slice(-5), 16) * 0.013,
          }));
      })
      .catch(() => {});
  }
  function place(mesh, x, y, z, angle) {
    pose.position.set(x, y, z);
    pose.rotation.y = angle;
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count++, pose.matrix);
  }
  return (zone, owners, visible) => {
    group.visible = visible;
    if (!visible) return;
    const t = Date.now() / 1000,
      slot = slotFor(t);
    if (round !== slot || activeZone !== zone) refresh(zone, slot, owners);
    coins.count = plain.count = rare.count = 0;
    positions.forEach(([x, z, built], i) =>
      place(
        coins,
        x + (built ? 39 : 0),
        13 + Math.sin(t * 2 + i),
        z + (built ? 39 : 0),
        t * 1.8 + i,
      ),
    );
    // Cosmetic flight around the last verified destination never awards visits.
    for (const {
      base: [x, z],
      mesh,
      phase,
    } of players) {
      const a = t * 0.12 + phase;
      place(
        mesh,
        x + 34 * Math.cos(a),
        6 + Math.sin(t * 2 + phase),
        z + 34 * Math.sin(a),
        -a,
      );
    }
    for (const mesh of [coins, plain, rare])
      if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
  };
}
