import test from "node:test";
import assert from "node:assert/strict";
import { compile, render, three } from "../scripts/world.js";
import { readPlot, pack } from "../scripts/assets.js";
import { sandbox } from "../src/runtime.js";
import { shapes, validateFrame, validateGame } from "../src/validate.js";

const src = `import * as T from "three"
let cube, n=0
export function build() {
 cube=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial())
 cube.position.y=1
 return cube
}
export function play(p,dt) {
 if(p.pressed.includes("Flip")) n++
 cube.position.x=p.x
 return {actions:["Flip","Glide"],status:String(n),walk:false}
}
`;
test("play alone opts a plot into a live game and leaves daily state alone", async () => {
  const assets = [];
  const plot = await render(
    "1_0",
    { "plot.json": "{}", "index.js": src },
    {},
    undefined,
    (data) => {
      assets.push(JSON.parse(data));
      return "local/" + assets.length;
    },
  );
  assert.equal(plot.game, true);
  assert.ok(plot.program);
  assert.equal(assets[0].game, true);
  assert.equal(assets[0].live, false);
  const app = await sandbox(three, assets[1]);
  try {
    const idle = app.tick(0, 0.05);
    assert.equal(idle[0][12], 0);
    const tick = app.tick(1, 0.05, null, [], { x: -7, pressed: ["Flip"] });
    assert.equal(tick.frame[0][12], -7);
    assert.deepEqual(validateGame(tick.game), {
      actions: ["Flip", "Glide"],
      status: "1",
      walk: false,
    });
  } finally {
    app.dispose();
  }
  let daily;
  await compile(
    src.replace("cube.position.x=p.x", "n++; cube.position.x=p.x") +
      "\nexport function advance(){return n}",
    (v) => (daily = v),
  );
  assert.equal(daily, 0);
});

test("game controls and frame limits also apply inside play()", async () => {
  assert.deepEqual(validateGame({}), { actions: [], status: "", walk: true });
  for (const game of [
    null,
    [],
    { walk: 1 },
    { status: "a".repeat(97) },
    { status: "override\nlabel" },
    { actions: [""] },
    { actions: ["A", "A"] },
    { actions: [1] },
    { actions: ["a".repeat(19)] },
    { actions: ["1", "2", "3", "4"] },
    { script: "custom code" },
  ])
    assert.throws(() => validateGame(game), /play/);
  await assert.rejects(
    compile(src.replace('"Flip","Glide"', '"Flip","Flip"')),
    /unique labels/,
  );
  await assert.rejects(
    compile(src.replace("cube.position.x=p.x", "cube.position.x=60")),
    /During play.*bounds/,
  );
  await assert.rejects(
    compile(src.replace("function play", "async function play")),
    /synchronous/,
  );
});

test("the example tests proximity, a whole round, timeout and replay using only plot code", async () => {
  const app = await sandbox(
    three,
    pack(readPlot("prism-relay", undefined, "examples")),
  );
  try {
    const boxes = shapes(app.initial);
    const play = (x, z, time, ...pressed) => {
      const tick = app.tick(time, 0.05, null, [], {
        x,
        y: 0.4,
        z,
        time,
        pressed,
      });
      validateFrame(tick.frame, boxes, tick.positions);
      return validateGame(tick.game);
    };
    assert.deepEqual(play(0, 21, 0).actions, ["Charge"]);
    assert.match(play(0, 21, 1, "Charge").status, /^1\/3/);
    assert.match(play(0, 21, 2, "Charge").status, /^1\/3/);
    assert.match(play(0, 0, 4, "Charge").status, /^1\/3/);
    assert.match(play(-9, 0, 5, "Charge").status, /^2\/3/);
    assert.match(play(9, 0, 9, "Charge").status, /Circuit complete/);
    assert.match(play(9, 0, 10, "Play again").status, /^0\/3/);
    assert.match(play(9, 0, 11, "Charge").status, /^1\/3/);
    assert.match(play(0, 21, 31, "Charge").status, /Time up/);
    assert.deepEqual(play(0, 21, 32, "Play again").actions, ["Charge"]);
  } finally {
    app.dispose();
  }
});
