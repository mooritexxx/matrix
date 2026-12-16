import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { availableCoins, boardRevision, routes, scoutTime } from "./scout-view";
import { scoutPose } from "./scouts";
import { slotFor } from "./quests";
import { coords, locationKey } from "./config";

// Geometry is built once. A full island costs at most five instanced draws.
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
function scout() {
  const shell = 0xb5ffdf,
    trim = 0x42bba0;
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
  function batch(geo, capacity, paint = material) {
    const mesh = new T.InstancedMesh(geo, paint, capacity);
    mesh.frustumCulled = false;
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  }
  function reward(amount) {
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 80;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#0e2926";
    ctx.beginPath();
    ctx.roundRect(0, 0, 256, 80, 24);
    ctx.fill();
    ctx.fillStyle = "#ffdc63";
    ctx.font = "bold 48px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("+" + amount + " Gold", 128, 57);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    return batch(
      new T.PlaneGeometry(26, 8),
      162,
      new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false }),
    );
  }
  const sparks = batch(painted(new T.OctahedronGeometry(1.3), 0xffed81), 9 * 8);
  const coins = batch(coin(), 9),
    robots = batch(scout(), 162);
  const bonus = [null, reward(1), reward(2)],
    // Instance colours multiply the mint paint in linear RGB.
    gold = new T.Color(2.1, 0.68, 0.12),
    mint = new T.Color(0xffffff);
  const ownersByInstance = [];
  let revision,
    round,
    activeZone,
    previous,
    positions = [];
  function place(mesh, x, y, z, angle, scale = 1) {
    pose.position.set(x, y, z);
    if (angle === null) pose.quaternion.copy(cameraView.quaternion);
    else pose.rotation.set(0, angle, 0);
    pose.scale.setScalar(scale);
    pose.updateMatrix();
    mesh.setMatrixAt(mesh.count++, pose.matrix);
  }
  let cameraView;
  function update(zone, owners, visible, plots, camera) {
    group.visible = visible;
    if (!visible) return;
    cameraView = camera;
    const t = scoutTime(),
      slot = slotFor(t);
    if (
      revision !== boardRevision ||
      round !== slot ||
      activeZone !== zone ||
      previous !== owners
    ) {
      revision = boardRevision;
      round = slot;
      activeZone = zone;
      previous = owners;
      positions = availableCoins(slot, zone).map((key) => [
        ...coords(locationKey(key, zone)).map((n) => n * 100),
        owners.has(key),
      ]);
    }
    sparks.count =
      coins.count =
      robots.count =
      bonus[1].count =
      bonus[2].count =
        0;
    positions.forEach(([x, z, built], i) =>
      place(
        coins,
        x + (built ? 39 : 0),
        13 + Math.sin(t * 2 + i),
        z + (built ? 39 : 0),
        t * 1.8 + i,
      ),
    );
    for (const route of routes(plots)) {
      if (route.zone !== zone && route.targetZone !== zone) continue;
      const p = scoutPose(route, t);
      const x = (p.x - zone * 12) * 100,
        z = p.z * 100;
      if (
        p.zone !== zone ||
        Math.abs(x) > 480 ||
        robots.count >= robots.instanceMatrix.count
      )
        continue;
      const scale = Math.min(
        3.1,
        Math.max(
          1,
          Math.hypot(
            camera.position.x - x,
            camera.position.z - z,
            camera.position.y - p.y,
          ) / 186,
        ),
      );
      ownersByInstance[robots.count] = route.home;
      robots.setColorAt(
        robots.count,
        p.status === "Scouting" || p.bonus ? gold : mint,
      );
      place(robots, x, p.y, z, p.angle, scale);
      if (p.bonus) {
        place(bonus[p.bonus], x, p.y + 12 * scale, z, null, scale);
        const burst = (t - route.flight.arrives) / 1.6;
        if (burst < 1 && sparks.count + 8 <= sparks.instanceMatrix.count) {
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4,
              radius = 5 + burst * 14;
            place(
              sparks,
              x + radius * Math.cos(a),
              p.y + 14 * burst - 16 * burst * burst,
              z + radius * Math.sin(a),
              a + t * 4,
              (1 - burst) * scale,
            );
          }
        }
      }
    }
    if (robots.count) robots.instanceColor.needsUpdate = true;
    for (const mesh of group.children)
      if (mesh.count) mesh.instanceMatrix.needsUpdate = true;
  }
  function pick(ray) {
    if (!group.visible || !robots.count) return;
    robots.computeBoundingSphere();
    const hit = ray.intersectObject(robots, false)[0];
    if (hit)
      return { home: ownersByInstance[hit.instanceId], distance: hit.distance };
  }
  return { update, pick };
}
