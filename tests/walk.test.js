import test from "node:test";
import assert from "node:assert/strict";
import {
  Group,
  Mesh,
  BoxGeometry,
  PlaneGeometry,
  MeshBasicMaterial,
  InstancedMesh,
  Matrix4,
  Vector3,
} from "three";
import { Walker, entrance } from "../src/walk.js";

const idle = new Vector3(),
  forward = new Vector3(0, 0, -5.5);
function block(group, x, y, z, w, h, d) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), new MeshBasicMaterial());
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}
function run(w, group, velocity, frames, dt = 1 / 60) {
  for (let i = 0; i < frames; i++) w.update([group], velocity, dt);
}
function close(n, expected, tol = 0.005) {
  assert.ok(Math.abs(n - expected) < tol, n + " should be near " + expected);
}

test("walk up and back down a rotated flight of 16 instanced stairs at sprint speed", () => {
  const g = new Group();
  g.position.set(200, 0, -100);
  const n = 16,
    rise = 0.60625;
  const stairs = new InstancedMesh(
    new BoxGeometry(6, rise, 1.4),
    new MeshBasicMaterial(),
    n,
  );
  for (let i = 0; i < n; i++)
    stairs.setMatrixAt(
      i,
      new Matrix4().makeTranslation(0, (i + 0.5) * rise, -i * 1.4),
    );
  g.add(stairs);
  block(g, 0, 9.5, -23, 6, 0.4, 3);
  block(g, 0, 11, -24, 7, 5, 0.025);
  const angle = Math.PI / 4;
  g.rotation.y = angle;
  const dir = new Vector3(-Math.sin(angle), 0, -Math.cos(angle));
  const w = new Walker(200 - 2 * dir.x, -100 - 2 * dir.z);
  for (let i = 0; i < 30; i++) {
    w.update([g], dir.clone().multiplyScalar(14), 0.075);
    assert.ok(w.grounded);
  }
  close(w.feet.y, n * rise);
  assert.ok(w.feet.clone().sub(g.position).dot(dir) < 24);
  run(w, g, idle, 30);
  close(w.eye.y, n * rise + 1.72);
  run(w, g, dir.multiplyScalar(-5.5), 310);
  close(w.feet.y, 0);
  assert.ok(w.grounded);
});

test("thin walls stop a sprint, allow sliding and block steps without headroom", () => {
  const g = new Group();
  block(g, 0, 1.5, 0, 24, 3, 0.02);
  const w = new Walker(0, 3);
  run(w, g, new Vector3(6, 0, -12), 9, 0.075);
  assert.ok(w.feet.z >= 0.22 && w.feet.z < 0.4);
  close(w.feet.x, 4.05);
  const room = new Group();
  block(room, 0, 0.3, 0, 10, 0.6, 2);
  block(room, 0, 2.35, 0, 10, 0.2, 3);
  const v = new Walker(0, 3);
  run(v, room, forward, 60);
  assert.ok(v.feet.z > 1.2);
  close(v.feet.y, 0);
  v.update([room], idle, 1 / 60, true);
  let peak = 0;
  for (let i = 0; i < 70; i++) {
    v.update([room], idle, 1 / 60);
    peak = Math.max(peak, v.feet.y);
  }
  assert.ok(peak > 0.25 && peak < 0.4);
  close(v.feet.y, 0);
});

test("a ledge stops ordinary movement, can be jumped onto, and drops under gravity", () => {
  const g = new Group();
  block(g, 0, 0.55, 0, 10, 1.1, 4);
  const w = new Walker(0, 3);
  run(w, g, forward, 24);
  close(w.feet.y, 0);
  assert.ok(w.feet.z > 2);
  w.update([g], forward, 1 / 60, true);
  run(w, g, forward, 49);
  close(w.feet.y, 1.1);
  assert.ok(w.grounded);
  for (let i = 0; i < 36 && w.grounded; i++) w.update([g], forward, 1 / 60);
  assert.ok(w.feet.z < -2);
  assert.ok(!w.grounded && w.feet.y > 0 && w.feet.y < 1.1);
  run(w, g, idle, 40);
  close(w.feet.y, 0);
  assert.ok(w.grounded);
});

test("sloped floor, elevated walkway, hidden meshes and changed geometry", () => {
  const g = new Group();
  const ramp = new Mesh(new PlaneGeometry(5, 10), new MeshBasicMaterial());
  ramp.rotation.x = -Math.PI / 2 + Math.asin(0.4);
  ramp.position.y = 2;
  g.add(ramp);
  const w = new Walker(0, 6);
  run(w, g, forward, 65);
  close(w.feet.y, 2, 0.15);
  const bridge = new Group();
  block(bridge, 0, 3, 0, 10, 0.25, 4);
  const wall = block(bridge, 0, 1, 0, 4, 2, 0.1);
  wall.visible = false;
  const under = new Walker(0, 0);
  run(under, bridge, idle, 2);
  close(under.feet.y, 0);
  const v = new Walker(0, 3);
  run(v, bridge, forward, 67);
  close(v.feet.y, 0);
  assert.ok(v.feet.z < -2.8);
  wall.visible = true;
  wall.position.z = -4;
  run(v, bridge, forward, 40);
  assert.ok(v.feet.z > -4);
  wall.position.x = 8;
  run(v, bridge, forward, 10);
  assert.ok(v.feet.z < -4);
});

test("entry faces the build from the authored angle and world edges stay bounded", () => {
  const center = new Vector3(400, 0, 400);
  const e = entrance(center, { angle: 90 });
  close(e.x, 440);
  close(e.z, 400);
  const w = new Walker(e.x, e.z);
  run(w, new Group(), new Vector3(14, 0, 0), 20, 0.075);
  close(w.feet.x, 448);
  close(w.eye.y, 1.72);
});

test("ground follows a changing floor and ignores decorative effects", () => {
  const g = new Group();
  const slab = block(g, 0, 0.25, 0, 6, 0.5, 6);
  slab.userData.dynamic = true;
  const w = new Walker(0, 0);
  run(w, g, idle, 5);
  close(w.feet.y, 0.5);
  const position = slab.geometry.attributes.position;
  for (let i = 0; i < position.count; i++)
    position.setY(i, position.getY(i) + 0.3);
  position.needsUpdate = true;
  run(w, g, idle, 2);
  close(w.feet.y, 0.8);
  slab.visible = false;
  run(w, g, idle, 50);
  close(w.feet.y, 0);
  block(g, 0, 1, -1, 4, 2, 0.02).material.opacity = 0.2;
  block(g, 0, 1, -2, 4, 2, 0.02).material.wireframe = true;
  run(w, g, forward, 40);
  assert.ok(w.feet.z < -3);
});
