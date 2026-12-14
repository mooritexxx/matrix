import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { coords } from "../src/config.js";
import { allowed, metadata, readPlot, pack } from "./assets.js";
import { compile } from "./world.js";

export function validatePath(file, actor) {
  const [, key, name] = /^plots\/([^/]+)\/([^/]+)$/.exec(file) ?? [];
  if (!key || !allowed.test(name))
    throw Error(
      "Submit only source, supported assets, creation.json and journal.md within your own plot",
    );
  coords(key);
  const owner = JSON.parse(fs.readFileSync("plots/" + key + "/plot.json"));
  if (owner.id !== actor)
    throw Error("Only the plot owner may submit this build");
}
if (process.argv[1] === import.meta.filename) {
  if (process.env.GITHUB_EVENT_NAME === "pull_request") {
    const { pull_request: pr } = JSON.parse(
      fs.readFileSync(process.env.GITHUB_EVENT_PATH),
    );
    const git = (...args) =>
      execFileSync("git", args, { encoding: "utf8", maxBuffer: 512 * 1024 });
    const sha = process.env.GITHUB_SHA;
    const files = git(
      "diff",
      "--no-renames",
      "--name-only",
      "-z",
      pr.base.sha,
      sha,
    )
      .split("\0")
      .filter(Boolean);
    if (!files.some((f) => f.startsWith("plots/"))) {
      console.log("Engine changes require maintainer review.");
      process.exit(0);
    }

    const key = files[0].split("/")[1];
    for (const file of files) {
      validatePath(file, pr.user.id);
      if (file.split("/")[1] !== key) throw Error("One plot per submission");
    }
    await verify(key, sha);
  } else {
    const key = process.argv[2];
    if (!key) throw Error("Usage: npm run check -- X_Z");
    coords(key);
    const flags = process.argv.slice(3);
    if (flags.some((f) => f !== "--preview"))
      throw Error("Usage: npm run check -- X_Z [--preview]");
    await verify(key, undefined, flags.includes("--preview"));
  }
}
async function verify(key, sha, makePreview = false) {
  const files = readPlot(key, sha);
  const creation = metadata(files);
  const data = await compile(
    pack(files, { day: 1, state: null, neighbours: {} }),
    () => {},
  );
  console.log(
    key,
    data.live ? "live" : "static",
    data.parts.length + "/384 objects",
    data.parts.reduce(
      (n, p) =>
        n +
        Math.max(p.positions.length / 3, p.indices?.length ?? 0) *
          (p.instances?.length / 16 || 1),
      0,
    ) + "/600000 vertices or indices",
    JSON.stringify(data).length + "/8000000 serialized characters",
  );
  if (makePreview) {
    const { preview } = await import("./preview.js");
    const path = ".tmp/previews/" + key + ".png";
    fs.mkdirSync(".tmp/previews", { recursive: true });
    fs.writeFileSync(path, preview(data, creation.angle));
    console.log("Initial frame PNG", path);
  }
}
