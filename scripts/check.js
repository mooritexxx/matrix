import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { coords } from "../src/config.js";
import { allowed, metadata, readPlot, pack } from "./assets.js";
import { compile } from "./world.js";
import { parseRoute, walkPreview } from "./walk-check.js";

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
    const walk = flags.indexOf("--walk");
    let route;
    if (walk >= 0) {
      const arg = flags[walk + 1];
      const custom = arg !== undefined && !arg.startsWith("--");
      route = parseRoute(custom ? arg : undefined);
      flags.splice(walk, custom ? 2 : 1);
    }
    if (
      flags.some(
        (f) => !["--preview", "--render", "--animate", "--package"].includes(f),
      ) ||
      (flags.includes("--animate") && !flags.includes("--render"))
    )
      throw Error(
        "Usage: npm run check -- X_Z [--preview] [--walk [route]] [--render [--animate]] [--package]",
      );
    await verify(key, undefined, flags, route);
  }
}
async function verify(key, sha, flags = [], route) {
  const files = readPlot(key, sha);
  const creation = metadata(files);
  const source = pack(files, { day: 1, state: null, neighbours: {} });
  const data = await compile(source, () => {});
  console.log(
    key,
    data.game ? "playable" : data.live ? "live" : "static",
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
  // Keep suggestions outside the acceptance path, even if a preview fails.
  try {
    const report = walkPreview(data, creation, route, route ? 8000 : 1500);
    console.log(
      "Walk (initial frame)",
      report.distance + " m travelled,",
      report.peak + " m peak,",
      report.end,
    );
    for (const hint of new Set(report.warnings))
      console.warn("Walk warning (optional):", hint);
    if (route) {
      const path = ".tmp/previews/" + key + "-walk";
      fs.mkdirSync(".tmp/previews", { recursive: true });
      fs.writeFileSync(path + ".json", JSON.stringify(report, null, 2));
      const { walkDiagram } = await import("./walk-diagram.js");
      fs.writeFileSync(path + ".svg", walkDiagram(key, report, data));
      console.log("Walk preview", path + ".svg", path + ".json");
    }
  } catch (e) {
    console.warn("Walk warning (optional): Preview skipped.", e.message);
  }
  if (flags.includes("--preview")) {
    const { preview } = await import("./preview.js");
    const path = ".tmp/previews/" + key + ".png";
    fs.mkdirSync(".tmp/previews", { recursive: true });
    fs.writeFileSync(path, preview(data, creation.angle));
    console.log("Initial frame PNG", path);
  }
  if (flags.includes("--render")) {
    const { renderPreview } = await import("./render.js");
    fs.mkdirSync(".tmp/previews", { recursive: true });
    await renderPreview(
      ".tmp/previews/" + key,
      source,
      creation,
      flags.includes("--animate"),
    );
  }
  if (flags.includes("--package")) {
    const { submissionBody } = await import("./package.js");
    const body = submissionBody(key, files);
    const path = ".tmp/submissions/" + key + ".json";
    fs.mkdirSync(".tmp/submissions", { recursive: true });
    fs.writeFileSync(path, body);
    console.log("Local submission package", path);
  }
}
