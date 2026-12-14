// Exercise the actual registry git transaction against a disposable bare origin.
// No GitHub issues are posted. The gh shim only records the requested operations.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const here = fileURLToPath(new URL("../scripts/", import.meta.url));
test("claim in Git, accept a matching plot PR, reject a different author, then release", (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "matrix-git-"));
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
  const env = {
    ...process.env,
    GITHUB_EVENT_PATH: dir + "/event.json",
    PATH: dir + ":" + process.env.PATH,
  };
  const git = (...args) =>
    execFileSync("git", args, {
      cwd: dir,
      encoding: "utf8",
      stdio: "pipe",
    }).trim();
  const run = (script, event) => {
    fs.writeFileSync(env.GITHUB_EVENT_PATH, JSON.stringify(event));
    execFileSync(process.execPath, [here + script + ".js"], {
      cwd: dir,
      env,
      stdio: "pipe",
    });
  };
  fs.writeFileSync(dir + "/gh", '#!/bin/sh\necho "$@" >> calls\n', {
    mode: 0o755,
  });
  git("init", "--bare", "--initial-branch=main", "origin.git");
  git("init", "--initial-branch=main");
  git("config", "user.name", "test");
  git("config", "user.email", "test@example.org");
  git("remote", "add", "origin", "./origin.git");
  fs.mkdirSync(dir + "/plots");
  fs.writeFileSync(dir + "/plots/.gitkeep", "");
  git("add", "plots");
  git("commit", "-m", "empty");
  git("push", "origin", "main");
  const issue = {
    user: { id: 72, login: "test", type: "User" },
    number: 123,
    title: "Claim 1,-2",
  };
  run("claim", { issue });
  assert.match(
    fs.readFileSync(dir + "/calls", "utf8"),
    /workflow run publish.yml/,
  );
  const base = { sha: git("rev-parse", "HEAD") };
  const file = "plots/1_-2/index.js";
  fs.writeFileSync(
    dir + "/" + file,
    `import * as T from 'three'
 export function build(){const m=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());m.position.y=1;return m}`,
  );
  git("add", file);
  git("commit", "-m", "build");
  env.GITHUB_SHA = git("rev-parse", "HEAD");
  env.GITHUB_EVENT_NAME = "pull_request";
  git("checkout", "--detach", base.sha);
  run("check", { pull_request: { base, user: issue.user } });
  assert.throws(
    () => run("check", { pull_request: { base, user: { id: 99 } } }),
    /owner/,
  );
  git("push", "origin", env.GITHUB_SHA + ":main");
  run("claim", { issue: { ...issue, title: "Release 1,-2" } });
  assert.equal(fs.existsSync(dir + "/" + file), false);
  assert.match(git("show", env.GITHUB_SHA + ":" + file), /BoxGeometry/);
});
