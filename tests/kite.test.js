import assert from "node:assert/strict";
import test from "node:test";
import { Vector3, Group, Mesh, BoxGeometry, MeshBasicMaterial } from "three";
import { compile } from "../scripts/world.js";
import { apply, plotGroup } from "../src/stream.js";
import { Walker } from "../src/walk.js";
import { station, Kite } from "../src/kite.js";

const source = (action) => `import * as T from 'three'
export function build(){
 const o=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial())
 o.position.y=1
 o.userData.walkAction="${action}"
 return o
}`;

test("Walk stations require a nearby grounded visitor and a visible mesh", async () => {
  const data = await compile(source("kite"));
  const group = plotGroup(data, new Vector3(100, 0, 200));
  const [obj] = group.children;
  const walker = new Walker(101, 202, 0);
  assert.equal(station([group], walker), null);
  walker.grounded = true;
  assert.equal(station([group], walker), obj);
  obj.userData.carried = true;
  apply(group, data.frame);
  assert.equal(station([group], walker), null);
  obj.userData.carried = false;
  apply(group, data.frame);
  assert.equal(station([group], walker), obj);
  walker.feet.x = 110;
  assert.equal(station([group], walker), null);
  await assert.rejects(compile(source("other")), /Invalid Walk action/);
});

test("a stationary passenger follows a descending lift but falls across a large gap", () => {
  const group = new Group();
  const floor = new Mesh(new BoxGeometry(6, 0.4, 6), new MeshBasicMaterial());
  group.add(floor);
  floor.userData.walkAction = "lift";
  group.userData.stations = [floor];
  floor.position.y = 18.8;
  const walker = new Walker(0, 0, 19);
  const still = new Vector3();
  walker.update([group], still, 0);
  for (let i = 1; i <= 20; i++) {
    floor.position.y -= 0.63;
    walker.update([group], still, 0.05);
    assert.ok(walker.grounded);
    assert.ok(Math.abs(walker.feet.y - floor.position.y - 0.2) < 0.001);
    assert.equal(station([group], walker), floor);
  }
  floor.position.y -= 3;
  walker.update([group], still, 0.05);
  assert.equal(walker.grounded, false);
});

function launch() {
  const kite = new Kite(0);
  const walker = new Walker(0, -30, 226);
  walker.spawn = false;
  walker.grounded = true;
  const v = new Vector3();
  let yaw = 0;
  function step(side = 0, trim = 0, jump = false) {
    yaw = kite.fly(walker, v.set(side, 0, trim), yaw, 1 / 60, jump);
    walker.update([], v, 1 / 60);
  }
  step(0, 0, true);
  return { kite, walker, step };
}

test("launch, bank, boost, dive and touch down using Walk collisions", () => {
  const { kite, walker, step } = launch();
  assert.ok(kite.flying && !walker.grounded);
  for (let i = 0; i < 60; i++) step(0, 0, true);
  assert.ok(walker.feet.y > 232 && walker.speedY < 2);
  assert.ok(walker.feet.z < -46);
  for (let i = 0; i < 60; i++) step(1);
  assert.ok(kite.bank < -0.28 && walker.feet.x > 7);
  for (let i = 0; i < 120; i++) step();
  assert.equal(kite.cooldown, 0);
  const h = walker.feet.y;
  step(0, 0, true);
  for (let i = 0; i < 60; i++) step();
  assert.ok(walker.feet.y > h + 5);
  for (let i = 0; i < 1300 && !walker.grounded; i++) step(0, -1);
  assert.ok(kite.speed > 24);
  assert.equal(walker.feet.y, 0);
  assert.ok(walker.grounded);
});

test("kite turns back from the island rim while coasting", () => {
  const { walker, step } = launch();
  let furthest = 0;
  for (let i = 0; i < 1650; i++) {
    step();
    furthest = Math.max(furthest, -walker.feet.z);
  }
  assert.ok(furthest > 407 && furthest < 448);
  assert.ok(walker.feet.z > -388);
});
