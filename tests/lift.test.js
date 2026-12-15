import assert from "node:assert/strict";
import test from "node:test";
import {
  BoxGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  Vector3,
} from "three";
import { liftMotion } from "../src/lift.js";
import { physics } from "../src/physics.js";
import { apply } from "../src/stream.js";
import { Walker } from "../src/walk.js";

const idle = new Vector3();
const pose = (y, visible = 1) => [
  ...new Matrix4().makeTranslation(0, y, 0).elements,
  1,
  1,
  1,
  1,
  visible,
];
function platform() {
  const group = new Group();
  for (const id of ["floor", "switch", "rail", "door"]) {
    const part = new Mesh(new BoxGeometry(6, 0.5, 6), new MeshBasicMaterial());
    part.matrixAutoUpdate = false;
    part.name = id;
    if (id !== "floor") part.userData.collision = "passable";
    if (id === "switch") part.userData.walkAction = "lift";
    group.add(part);
  }
  return group;
}
const poses = (y) => [pose(y - 0.25), pose(y, 0), pose(y + 1), pose(14)];
const near = (actual, expected) =>
  assert.ok(
    Math.abs(actual - expected) < 1e-6,
    actual + " should be near " + expected,
  );

test("the cabin, feet and camera move together between lift samples in both directions", () => {
  for (const frames of [1, 3, 6]) {
    const group = platform(),
      lift = liftMotion(group);
    const walker = new Walker(0, 0, 12);
    const receive = (y, t) => {
      const frame = poses(y);
      lift.receive(frame, t);
      apply(group, frame);
    };
    receive(12, 0);
    walker.update([group], idle, 0);
    let y = 12;
    for (let i = 1; i <= 40; i++) {
      const dy = i <= 20 ? 0.535 : -0.535;
      receive(y + dy, i * 50);
      // The station is hidden during the trip. The rail isn't a solid.
      for (let j = 1; j <= frames; j++) {
        lift.sample(i * 50 + (j * 50) / frames);
        walker.update([group], idle, 0.05 / frames);
        const expected = y + (dy * j) / frames;
        near(walker.feet.y, expected);
        near(walker.eye.y, expected + physics.eyeHeight);
        near(group.children[2].matrixWorld.elements[13], expected + 1);
        near(group.children[3].matrixWorld.elements[13], 14);
        assert.ok(walker.grounded);
      }
      y += dy;
    }
  }
});

test("ordinary steps still ease the eye, and changing platforms releases the old floor", () => {
  const group = platform();
  group.children[1].userData.walkAction = undefined;
  assert.equal(liftMotion(group), null);
  const walker = new Walker(0, 0, 12);
  apply(group, poses(12));
  walker.update([group], idle, 0);
  const landing = platform();
  apply(landing, poses(12.5));
  walker.update([landing], idle, 1 / 60);
  near(walker.feet.y, 12.5);
  assert.ok(walker.eye.y < 12.5 + physics.eyeHeight);
  apply(landing, poses(12));
  walker.update([landing], idle, 1 / 60, true);
  assert.ok(!walker.grounded && walker.feet.y > 12.5);
});

test("large resets and non-rigid changes are applied immediately", () => {
  const group = platform(),
    lift = liftMotion(group);
  const send = (frame, t) => {
    lift.receive(frame, t);
    apply(group, frame);
    lift.sample(t + 25);
  };
  send(poses(12), 0);
  const next = poses(12.5);
  next[2][12] = 4;
  send(next, 50);
  near(group.children[2].matrix.elements[13], 13.5);
  send(poses(226), 100);
  near(group.children[0].matrix.elements[13], 225.75);
});

test("a missed render cannot move a rider beyond step range", () => {
  for (const direction of [1, -1]) {
    const group = platform(),
      lift = liftMotion(group);
    const walker = new Walker(0, 0, 12);
    function send(time, y) {
      const frame = poses(y);
      lift.receive(frame, time);
      apply(group, frame);
    }
    send(0, 12);
    walker.update([group], idle, 0);
    send(75, 12 + direction * 0.66);
    lift.sample(125);
    walker.update([group], idle, 0.05);
    near(walker.feet.y, 12 + direction * 0.44);
    send(125, 12 + direction * 1.2);
    lift.sample(200);
    walker.update([group], idle, 0.075);
    assert.ok(walker.grounded);
    near(walker.eye.y, walker.feet.y + physics.eyeHeight);
    assert.ok(Math.abs(walker.feet.y - 12) <= 0.44 + physics.stepHeight + 1e-6);
    lift.sample(217);
    walker.update([group], idle, 0.017);
    near(walker.feet.y, 12 + direction * 1.2);
    near(walker.eye.y, walker.feet.y + physics.eyeHeight);
  }
});
