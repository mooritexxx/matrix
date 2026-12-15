import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { Vector3 } from "three";
import { compile } from "../scripts/world.js";
import { metadata } from "../scripts/assets.js";
import { parseRoute, walkPreview } from "../scripts/walk-check.js";
import { entrance, Walker } from "../src/walk.js";
import { plotGroup } from "../src/stream.js";
import { physics } from "../src/physics.js";

const source = (body) => `import * as T from "three"
export function build(){
 const scene=new T.Group()
 function block(x,y,z,w,h,d,collision,opacity=1){
   const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({opacity}))
   m.position.set(x,y,z)
   m.userData.collision=collision
   scene.add(m)
   return m
 }
 ${body}
 return scene
}`;
const creation = { spawn: { x: 0, z: 3, yaw: 0 } };
const preview = async (body, route = "forward 6", info = creation) =>
  walkPreview(await compile(source(body)), info, parseRoute(route));

test("mesh collision survives guest serialization, streaming and the Walk preview", async () => {
  const scene = JSON.parse(
    JSON.stringify(
      await compile(
        source(`
 block(0,2,1,6,4,.1,"passable")
 block(0,2,0,6,4,.1,"solid",.02)
 block(0,2,-1,6,4,.1,undefined,.1)
 block(0,2,2,6,4,.1,"solid").visible=false
 `),
      ),
    ),
  );
  assert.deepEqual(
    scene.parts.map((p) => p.collision),
    ["passable", "solid", undefined, "solid"],
  );
  const report = walkPreview(scene, creation, parseRoute("forward 5"));
  assert.equal(report.end, "obstructed");
  assert.ok(report.distance > 2.6 && report.distance < 2.8);
  const g = plotGroup(scene, new Vector3(100, 0, 200));
  const w = new Walker(100, 203);
  for (let i = 0; i < 60; i++) w.update([g], new Vector3(0, 0, -5), 1 / 60);
  assert.ok(Math.abs(w.feet.z - 200 - report.samples.at(-1).z) < 0.01);
  g.children[1].visible = false;
  for (let i = 0; i < 30; i++) w.update([g], new Vector3(0, 0, -5), 1 / 60);
  assert.ok(w.feet.z < 199);
});

test("local spawn picks a deck and heading, and rejects invalid metadata", async () => {
  const spawn = { x: 1, y: 6, z: -1, yaw: 90 };
  const c = metadata({
    "creation.json": JSON.stringify({ spawn: { ...spawn, other: "ignored" } }),
  });
  assert.deepEqual(c, { spawn });
  const e = entrance(new Vector3(-100, 0, 200), c);
  assert.deepEqual(e, { x: -99, y: 6, z: 199, yaw: Math.PI / 2 });
  const report = await preview(
    "block(0,5.8,0,15,.4,15)",
    "forward 3, right 90, forward 2",
    c,
  );
  assert.deepEqual(report.warnings, []);
  const end = report.samples.at(-1);
  assert.deepEqual([end.x, end.y, end.z], [-2, 6, -3]);

  for (const value of [
    null,
    { x: 51, z: 0 },
    { x: 1, z: 2, y: -1 },
    { x: 0, z: 0, yaw: "north" },
  ]) {
    assert.throws(
      () => metadata({ "creation.json": JSON.stringify({ spawn: value }) }),
      /Invalid creation.json spawn/,
    );
  }
  assert.equal(
    entrance(new Vector3(), { spawn: { x: 1, z: 0 } }).yaw,
    Math.PI / 2,
  );
});

test("stairs, jumps, doors and headroom use the live body dimensions", async () => {
  const stairs = await preview("block(0,.3,0,6,.6,2);block(0,.6,-2,6,1.2,2)");
  assert.equal(stairs.peak, 1.2);
  assert.deepEqual(stairs.warnings, []);
  const ledge = "block(0,.55,0,6,1.1,2)";
  assert.match((await preview(ledge)).warnings[0], /Rise of 1.1 m/);
  const jump = await preview(ledge, "jump 4, forward 2");
  assert.ok(jump.peak > 1.4 && jump.samples.some((s) => !s.grounded));
  assert.equal(jump.distance, 6);
  assert.deepEqual(jump.warnings, []);
  const narrow = await preview(
    "block(1.15,2,0,2,4,.2);block(-1.15,2,0,2,4,.2)",
  );
  assert.match(narrow.warnings[0], /Narrow opening/);
  const low = await preview("block(0,1.7,0,5,.2,.5)");
  assert.match(low.warnings[0], /Low headroom/);
  const blocked = await preview('block(0,2,3,6,4,.2).name="North gate"');
  assert.match(
    blocked.warnings[0],
    /Obstructed spawn.*North gate.*centred at.*moved/,
  );
  const inside = await preview("block(0,4,3,2,8,2)");
  assert.match(inside.warnings[0], /Obstructed spawn.*BoxGeometry/);
});

test("advisory checks write an offline preview, with no build failure for inaccessible designs", (t) => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "matrix-walk-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const plot = path.join(cwd, "plots", "1_1");
  fs.mkdirSync(plot, { recursive: true });
  fs.writeFileSync(
    path.join(plot, "index.js"),
    source('block(0,2,1,6,4,.1,"solid",.1)'),
  );
  fs.writeFileSync(path.join(plot, "creation.json"), JSON.stringify(creation));
  const check = fileURLToPath(new URL("../scripts/check.js", import.meta.url));
  fs.writeFileSync(path.join(plot, "plot.json"), "{}");
  const output = execFileSync(
    process.execPath,
    [check, "1_1", "--walk", "forward 6", "--preview", "--package"],
    { cwd, encoding: "utf8", stdio: "pipe" },
  );
  assert.match(output, /Walk preview/);
  const body = JSON.parse(
    fs.readFileSync(path.join(cwd, ".tmp/submissions/1_1.json")),
  );
  assert.equal(body.plot, "1_1");
  assert.deepEqual(Object.keys(body.files).sort(), [
    "creation.json",
    "index.js",
  ]);
  const prefix = path.join(cwd, ".tmp", "previews", "1_1");
  assert.ok(fs.existsSync(prefix + ".png"));
  assert.match(fs.readFileSync(prefix + "-walk.svg", "utf8"), /Path blocked/);
  assert.match(
    fs.readFileSync(prefix + "-walk.svg", "utf8"),
    /data:image\/png;base64,/,
  );
  const report = JSON.parse(fs.readFileSync(prefix + "-walk.json"));
  assert.equal(report.end, "obstructed");
  assert.equal(report.physics, physics.version);
  assert.equal(report.stops.length, 1);
  assert.match(report.warnings[0], /Solid obstruction/);
  assert.throws(() => parseRoute("forward Infinity"));
  assert.throws(() => parseRoute("forward 201"));
});

test("collision errors identify the mesh and supported values", async () => {
  await assert.rejects(
    compile(source('block(0,1,1,1,1,1,"maybe").name="Pier"')),
    /Invalid collision.*Pier.*solid.*passable/,
  );
});
