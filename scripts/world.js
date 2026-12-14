import fs from "node:fs";
import { createHash } from "node:crypto";
import { transformSync } from "esbuild";
import { coords } from "../src/config.js";
import { sandbox } from "../src/runtime.js";
import { shapes, validateFrame } from "../src/validate.js";
export const three = transformSync(
  fs.readFileSync(
    new URL("three.core.js", import.meta.resolve("three")),
    "utf8",
  ),
  { minify: true, format: "esm" },
).code;
export async function compile(source) {
  if (Buffer.byteLength(source) > 131072)
    throw Error("Maximum source size is 128 KiB");
  const app = await sandbox(three, source);
  try {
    const scene = app.initial,
      boxes = shapes(scene);
    validateFrame(scene.frame, boxes);
    if (scene.live)
      for (const t of [0, 0.05, 0.1, 1, 10])
        validateFrame(app.tick(t, 0.05), boxes);
    return scene;
  } finally {
    app.dispose();
  }
}
if (import.meta.filename === process.argv[1]) {
  const dir = "public/world";
  fs.rmSync(dir, { force: true, recursive: true });
  fs.mkdirSync(dir, { recursive: true });
  const write = (s, ext) => {
    const file =
      createHash("sha256").update(s).digest("hex").slice(0, 24) + ext;
    fs.writeFileSync(dir + "/" + file, s);
    return "/world/" + file;
  };
  const core = write(three, ".txt");
  const plots = [];
  for (const key of fs.readdirSync("plots").filter((k) => !k.startsWith("."))) {
    coords(key);
    const path = "plots/" + key;
    const meta = JSON.parse(fs.readFileSync(path + "/plot.json"));
    const row = { key, ...meta };
    if (fs.existsSync(path + "/index.js")) {
      console.log("Compiling", key);
      const source = fs.readFileSync(path + "/index.js", "utf8");
      const scene = await compile(source);
      const json = JSON.stringify(scene);
      row.snapshot = write(json, ".json");
      row.bytes = Buffer.byteLength(json);
      row.objects = scene.parts.length;
      if (scene.live) row.program = write(source, ".txt");
    }
    plots.push(row);
  }
  fs.writeFileSync(dir + "/map.json", JSON.stringify({ core, plots }));
}
