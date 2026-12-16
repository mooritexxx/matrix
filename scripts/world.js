import fs from "node:fs";
import { createHash } from "node:crypto";
import { transformSync } from "esbuild";
import { coords } from "../src/config.js";
import { writeActivity } from "./activity.js";
import { physics } from "../src/physics.js";
import { sandbox } from "../src/runtime.js";
import { shapes, validateFrame, validateGame } from "../src/validate.js";
import { metadata, readPlot, pack } from "./assets.js";
export const three = transformSync(
  fs.readFileSync(
    new URL("three.core.js", import.meta.resolve("three")),
    "utf8",
  ),
  { minify: true, format: "esm" },
).code;
export async function compile(source, next) {
  if (typeof source === "string" && Buffer.byteLength(source) > 131072)
    throw Error("Maximum source size is 128 KiB");
  const app = await sandbox(three, source);
  try {
    const scene = app.initial,
      boxes = shapes(scene);
    validateFrame(scene.frame, boxes, null, "Initial build before update()");
    if (scene.live)
      for (const t of [0, 0.05, 0.1, 1, 10]) {
        const tick = app.tick(t, 0.05);
        validateFrame(
          tick.frame ?? tick,
          boxes,
          tick.positions,
          "After update at " + t + " s",
        );
      }
    if (scene.persistent && next) {
      const state = app.advance();
      if (JSON.stringify(state).length > 4096)
        throw Error("Persistent state exceeds 4096 characters");
      next(state);
    }
    if (scene.game) {
      // A separate guest starts from build(), just like a visitor pressing Play.
      const session = await sandbox(three, source);
      try {
        const player = {
          x: 0,
          y: 0,
          z: 0,
          yaw: 0,
          pitch: 0,
          grounded: true,
          moveX: 0,
          moveZ: 0,
          pressed: [],
          held: [],
          time: 0,
        };
        for (const time of [0, 0.05]) {
          player.time = time;
          const tick = session.tick(time, 0.05, null, [], player);
          validateGame(tick.game);
          validateFrame(
            tick.frame,
            boxes,
            tick.positions,
            "During play() at " + time + " s",
          );
        }
      } finally {
        session.dispose();
      }
    }
    return scene;
  } finally {
    app.dispose();
  }
}
export const dir = "public/world";
export function write(s, ext = ".json") {
  const file = createHash("sha256").update(s).digest("hex").slice(0, 24) + ext;
  fs.writeFileSync(dir + "/" + file, s);
  return "/world/" + file;
}
export async function render(key, files, world = {}, next, store = write) {
  const claim = JSON.parse(files["plot.json"]);
  const row = { key, ...claim, creation: metadata(files) };
  if (files["journal.md"]) row.journal = store(files["journal.md"], ".txt");
  if (files["index.js"]) {
    const program = pack(files, world);
    const scene = await compile(program, next);
    const json = JSON.stringify(scene);
    row.snapshot = store(json);
    row.bytes = Buffer.byteLength(json);
    row.objects = scene.parts.length;
    row.persistent = !!scene.persistent;
    if (scene.game) row.game = true;
    if (scene.live || scene.game) row.program = store(JSON.stringify(program));
  }
  return row;
}
if (import.meta.filename === process.argv[1]) {
  fs.rmSync(dir, { force: true, recursive: true });
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(dir + "/physics.json", JSON.stringify(physics));
  const core = write(three, ".txt");
  if (process.env.MATRIX_RELEASE === "1") {
    const { publish } = await import("./history.js");
    await publish(core, { dir, render, write });
  } else {
    const plots = [];
    for (const key of fs
      .readdirSync("plots")
      .filter((k) => !k.startsWith("."))) {
      coords(key);
      plots.push(await render(key, readPlot(key)));
    }
    const { writeNeighbours } = await import("./history.js");
    writeActivity(dir, [], {
      core,
      plots,
      islands: writeNeighbours(dir, plots),
    });
  }
}
