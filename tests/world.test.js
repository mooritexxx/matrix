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
