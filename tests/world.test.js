import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { request } from "../scripts/claim.js";
import { compile, three } from "../scripts/world.js";
import { sandbox } from "../src/runtime.js";
import { validateFrame, shapes } from "../src/validate.js";
import { founder } from "../src/config.js";
test("center reserved, atomic ownership, one plot, release and reuse", (t) => {
  const dir = fs.mkdtempSync(os.tmpdir() + "/matrix-");
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const issue = (title, id = 123) =>
    request({ title, user: { type: "User", id, login: "tester" } }, dir);
  assert.equal(issue("Claim 0,0"), "reserved");
  assert.equal(issue("Claim 0, 0", founder.id), "claimed");
  assert.equal(issue("Claim 3,4", founder.id), "already-claimed");
  assert.equal(issue("Claim -4, 4"), "claimed");
  assert.equal(issue("Claim -4,4", 221), "occupied");
  assert.equal(issue("Release -4,4", 221), "denied");
  assert.equal(issue("Release -4,4"), "released");
  assert.equal(issue("Claim -4,4", 221), "claimed");
  assert.equal(issue("Claim 5,4"), "invalid");
  assert.equal(issue("Claim 01,2"), "invalid");
  assert.equal(issue("Claim 0,0; echo"), undefined);
});
const source = `import * as T from 'three'
let obj
export function build(){
 if(typeof fetch!=='undefined'||typeof process!=='undefined'||typeof document!=='undefined')throw Error('unexpected host')
 obj=new T.Mesh(new T.BoxGeometry(20,24,20),new T.MeshStandardMaterial({color:0xff9944}))
 obj.position.y=12
 return obj
}
export function onClick(x){obj.position.x=x}
export function update(t){obj.rotation.y=t}
`;
test("static snapshot, live rotation and click events", async () => {
  const app = await sandbox(three, source);
  try {
    const boxes = shapes(app.initial);
    const frame = validateFrame(app.tick(0.2, 0.05, [7, 0, 0]), boxes);
    assert.equal(frame[0][12], 7);
    assert.notEqual(frame[0][0], 1);
    assert.throws(
      () => validateFrame(app.tick(1, 0.05, [49, 0, 0]), boxes),
      /bounds/,
    );
    frame[0][1] = NaN;
    assert.throws(() => validateFrame(frame, boxes));
  } finally {
    app.dispose();
  }
});
test("reject code outside the plot or guest", async () => {
  await assert.rejects(compile(source.replace("y=12", "y=360")), /bounds/);
  await assert.rejects(compile("import 'node:fs';" + source));
  await assert.rejects(
    compile(source.replace("obj.rotation.y=t", "while(true){}")),
  );
  await assert.rejects(
    compile(source.replace("obj.rotation.y=t", 'fetch("https://example.com")')),
  );
  await assert.rejects(compile(" ".repeat(131073)));
});

test("rotated ring uses real geometry, with named initial and animation diagnostics", async () => {
  const ring = `import * as T from "three"
 let ring
 export function build(){
 ring=new T.Mesh(new T.TorusGeometry(10,1,8,36),new T.MeshBasicMaterial())
 ring.name="Lantern rim"
 ring.rotation.z=Math.PI/4
 ring.position.y=11
 return ring
 }`;
  await compile(ring);
  await assert.rejects(
    compile(
      ring.replace("y=11", "y=0") +
        "\nexport function update(){ring.position.y=20}",
    ),
    /Initial build before update.*Object 0 .*Lantern rim.*TorusGeometry.*bounds.*Y spans -.*allowed 0 to 256/,
  );
  await assert.rejects(
    compile(ring + "\nexport function update(t){if(t>=1)ring.position.x=47}"),
    /After update at 1 s.*Lantern rim.*X spans/,
  );
});

test("rotated instances use composed transforms for exact bounds", async () => {
  const code = `import * as T from "three"
 export function build(){
 const ring=new T.InstancedMesh(new T.TorusGeometry(10,1,8,36),new T.MeshBasicMaterial(),2)
 ring.setMatrixAt(1,new T.Matrix4().makeTranslation(20,0,0))
 ring.position.y=11
 ring.rotation.z=Math.PI/4
 return ring
 }`;
  await compile(code);
  await assert.rejects(
    compile(code.replace("Translation(20", "Translation(-20")),
    /TorusGeometry.*Y spans -/,
  );
});

test("Walk presence is a local boolean sent on transitions before update", async () => {
  const app = await sandbox(
    three,
    source +
      `
export function onVisit(near) {
 if(typeof near!=="boolean" || arguments.length!==1) throw Error("Expected a single boolean")
 obj.position.z += near ? 10 : 1
}`,
  );
  try {
    const tick = (near) => app.tick(0, 0.05, null, [], null, near)[0][14];
    assert.deepEqual(
      [tick(), tick(false), tick(true), tick(true), tick(false)],
      [1, 1, 11, 11, 12],
    );
  } finally {
    app.dispose();
  }
});

test("onVisit works without update and keeps play input separate", async () => {
  const program = source.replace(
    "export function update(t){obj.rotation.y=t}",
    `
export function onVisit(near){obj.position.z=near ? 2 : 1}
export function play(player){return {status:String(player.x)+":"+obj.position.z}}`,
  );
  const app = await sandbox(three, program);
  try {
    assert.equal(app.initial.live, true);
    assert.equal(app.tick(0, 0.05, null, [], null, true)[0][14], 2);
    const tick = app.tick(1, 0.05, null, [], { x: 7 }, false);
    assert.equal(tick.game.status, "7:1");
    assert.equal(tick.frame[0][14], 1);
  } finally {
    app.dispose();
  }
});
