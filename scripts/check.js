import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { coords } from "../src/config.js";
import { compile } from "./world.js";

export function validatePath(file, actor) {
  const [, key] = /^plots\/([^/]+)\/index\.js$/.exec(file) ?? [];
  if (!key)
    throw Error("Only plots/X_Z/index.js may change in a plot submission");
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
    if (files.length !== 1) throw Error("Submit one plot at a time");
    const file = files[0];
    validatePath(file, pr.user.id);
    if (!git("ls-tree", sha, "--", file).startsWith("100644 blob "))
      throw Error("Expected a regular file");
    await compile(git("show", sha + ":" + file));
  } else {
    const key = process.argv[2];
    if (!key) throw Error("Usage: npm run check -- X_Z");
    coords(key);
    const data = await compile(
      fs.readFileSync("plots/" + key + "/index.js", "utf8"),
    );
    console.log(
      "Validated",
      key,
      data.parts.length,
      "objects",
      data.live ? "live" : "static",
    );
  }
}
