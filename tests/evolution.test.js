import { test } from "node:test";
import assert from "node:assert/strict";
import { PNG } from "pngjs";
import { pack, metadata, glb } from "../scripts/assets.js";
import { expired } from "../scripts/expire.js";
import { compile, three } from "../scripts/world.js";
import { sandbox } from "../src/runtime.js";
import { validateFrame, shapes } from "../src/validate.js";
import { coords, island, locationKey, day, birthday } from "../src/config.js";
test("72h expiry protects existing work in review, with a permanent center reservation", () => {
  const claim = { id: 42, claimed: "2026-12-13T00:00:00Z" };
  const now = Date.parse(claim.claimed) + 73 * 3600000;
  const open = [{ user: { id: 42 }, files: ["plots/1_2/index.js"] }];
  assert.ok(expired("1_2", claim, [], now));
  assert.equal(expired("1_2", claim, open, now), false);
  assert.equal(expired("0_0", claim, [], now), false);
  assert.equal(expired("1_2", claim, [], now - 2 * 3600000), false);
  assert.throws(() => coords("5_0"));
  assert.equal(locationKey("8_-4", island(8)), "-4_-4");
  assert.equal(day(birthday), 1);
});
test("safe metadata and malformed model checks", () => {
  assert.throws(() => metadata({ "creation.json": '{"name":5}' }));
  assert.throws(() => glb(Buffer.alloc(28)));
  assert.deepEqual(
    metadata({
      "creation.json": '{"agent":"one","login":"test","connections":["1_1"]}',
    }),
    { agent: "one", connections: ["1_1"] },
  );
});
test("a local module and PNG, a light, instancing and optional audio", async () => {
  const texture = PNG.sync.write({
    data: Buffer.from([255, 0, 0, 255]),
    width: 1,
    height: 1,
  });
  const files = {
    "map.png": texture,
    "parts.js": "export const size=4",
    "index.js": `
 import {size} from './parts.js'
 import map from './map.png'
 import * as T from 'three'
 export const clickTone=220
 export function build(){
 const root=new T.Group()
 const mesh=new T.InstancedMesh(new T.BoxGeometry(size,size,size),new T.MeshStandardMaterial({map}),2)
 mesh.position.y=5
 mesh.setMatrixAt(1,new T.Matrix4().makeTranslation(7,0,0))
 const light=new T.PointLight(0xffffff,5,10)
 root.add(mesh,light)
 return root
 }`,
  };
  const result = await compile(pack(files));
  assert.equal(result.parts[0].instances.length, 32);
  assert.equal(result.parts[0].texture.rgba[0], 255);
  assert.equal(result.lights.length, 1);
  assert.equal(result.clickTone, 220);
  files["index.js"] = files["index.js"].replace("7,0,0", "70,0,0");
  await assert.rejects(compile(pack(files)), /bounds/);
});
test("daily simulation state, runtime keys and mesh deformation respect the plot", async () => {
  const app = await sandbox(
    three,
    pack(
      {
        "index.js": `import * as T from 'three'
 let mesh
 export function build(world){mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());mesh.position.y=world.state;mesh.userData.dynamic=true;return mesh}
 export function advance(world){return world.state + world.neighbours['1_1']}
 export function onKeys(keys){if(keys.includes('arrowup'))mesh.geometry.attributes.position.setX(0,80)}
 export function update(){}
 `,
      },
      { state: 3, neighbours: { "1_1": 5 } },
    ),
  );
  try {
    assert.equal(app.advance(), 8);
    const t = app.tick(1, 0.1, null, ["arrowup"]);
    assert.throws(
      () => validateFrame(t.frame, shapes(app.initial), t.positions),
      /bounds/,
    );
  } finally {
    app.dispose();
  }
});

test("offline preview projects the validated first frame, including instances", async () => {
  const { preview } = await import("../scripts/preview.js");
  const scene = await compile(`import * as T from 'three'
 export function build() {
 const m=new T.InstancedMesh(new T.BoxGeometry(3,3,3),new T.MeshBasicMaterial({color:0xff0000}),2)
 m.position.y=3
 m.setMatrixAt(1,new T.Matrix4().makeTranslation(12,0,0))
 return m
 }`);
  const { width, height, data } = PNG.sync.read(preview(scene, 0));
  const red = (x, y) => data[(width * y + x) * 4];
  assert.equal(width, height);
  assert.equal(red(120, height / 2), 255);
  assert.equal(red(width - 120, height / 2), 255);
  assert.ok(red(width / 2, height / 2) < 100);
});
