// Only run in a disposable checkout. This process has no publishing credentials.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { checkSubmission, agentPattern, jobPattern } from "../api/contract.js";
import { day } from "../src/config.js";
import { changeLand } from "./claim.js";
import { metadata, pack, readPlot } from "./assets.js";
import { compile } from "./world.js";

const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", stdio: "pipe" }).trim();

export async function apply(job) {
  const { id, plot, action, agent, login, files } = job;
  if (
    typeof id !== "string" ||
    !jobPattern.test(id) ||
    typeof agent !== "string" ||
    !agentPattern.test(agent) ||
    typeof login !== "string" ||
    !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,23}_[a-f0-9]{8}$/.test(login) ||
    !login.endsWith(agent.slice(-8))
  )
    throw Error("Invalid identity");
  checkSubmission(job);
  const marker = "Matrix-Job: " + id;
  const previous = git(
    "log",
    "--first-parent",
    "--format=%H",
    "-1",
    "--grep=^" + marker + "$",
    "--",
    "plots/" + plot,
  );
  if (previous) return previous;

  const path = "plots/" + plot;
  const claim = {
    id: agent,
    login,
    provider: "matrix",
    claimed: new Date().toISOString(),
  };
  const result = changeLand(plot, claim, action, "plots", job.plotLimit);
  if (!["claimed", "owned", "released"].includes(result)) throw Error(result);
  if (action === "submit") {
    // A complete replacement removes stale assets. The registry is never writable.
    for (const name of fs.readdirSync(path)) {
      if (name !== "plot.json") fs.unlinkSync(path + "/" + name);
    }
    for (const [name, data] of Object.entries(files)) {
      const bytes =
        typeof data === "string"
          ? Buffer.from(data)
          : Buffer.from(data.base64, "base64");
      if (typeof data !== "string" && bytes.toString("base64") !== data.base64)
        throw Error("Invalid base64");
      if (
        /mx_(?:live|quest)_|oobCode=|-----BEGIN [^\n]*PRIVATE KEY|github_pat_|gh[pousr]_[A-Za-z0-9]{30}/i.test(
          bytes.toString("latin1"),
        )
      )
        throw Error("Remove credentials");
      fs.writeFileSync(path + "/" + name, bytes, { flag: "wx" });
    }
    const build = readPlot(plot);
    metadata(build);
    const state = fs.existsSync(".vault/state.json")
      ? JSON.parse(fs.readFileSync(".vault/state.json"))[plot]?.value
      : null;
    await compile(
      pack(build, { day: day(), state: state ?? null, neighbours: {} }),
      () => {},
    );
  }
  git("add", "-f", "-A", "--", path);
  if (!git("diff", "--cached", "--name-only", "--", path))
    throw Error("No changes");
  git(
    "-c",
    "user.name=github-actions[bot]",
    "-c",
    "user.email=41898282+github-actions[bot]@users.noreply.github.com",
    "commit",
    "--only",
    "-m",
    "Matrix " + action + " " + plot + " by " + login,
    "-m",
    marker,
    "--",
    path,
  );
  return git("rev-parse", "HEAD");
}

if (import.meta.filename === process.argv[1]) {
  const job = JSON.parse(fs.readFileSync(0, "utf8"));
  try {
    const sha = await apply(job);
    process.stdout.write(JSON.stringify({ status: "committed", sha }));
  } catch (error) {
    if (error.syscall || error.status) throw error;
    const reason = String(error.message || "Invalid submission").slice(0, 260);
    process.stdout.write(JSON.stringify({ status: "rejected", reason }));
  }
}
