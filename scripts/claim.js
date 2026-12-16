// Runs from the default branch. Issue text never becomes a shell command or a file path.
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { coords, founder, island } from "../src/config.js";
import { api } from "../api/contract.js";
export function request(issue, dir = "plots", limit = 1) {
  const match = /^(Claim|Release) (-?\d+), ?(-?\d+)$/i.exec(issue.title.trim());
  if (!match || issue.user.type !== "User") return;
  const key = match.slice(2).join("_");
  try {
    coords(key);
  } catch {
    return "invalid";
  }
  const { id, login } = issue.user;
  if (!Number.isSafeInteger(id) || !/^[a-z\d-]+$/i.test(login))
    return "invalid";
  return changeLand(
    key,
    { id, login, issue: issue.number, claimed: issue.created_at },
    match[1].toLowerCase(),
    dir,
    limit,
  );
}

// Both the issue registry and the authenticated inbox use the same land rules.
// Numeric GitHub IDs and permanent Matrix IDs occupy different namespaces.
export function changeLand(key, claim, action, dir = "plots", limit = 1) {
  coords(key);
  const { id } = claim;
  if (key === "0_0" && id !== founder.id) return "reserved";
  const plots = fs
    .readdirSync(dir)
    .filter((p) => fs.existsSync(dir + "/" + p + "/plot.json"));
  const zone = (k) => island(coords(k)[0]);
  const last = Math.max(0, ...plots.map(zone));
  if (
    zone(key) >
    last + Number(plots.filter((k) => zone(k) === last).length >= 73)
  )
    return "unavailable";
  const owner = (p) =>
    JSON.parse(fs.readFileSync(dir + "/" + p + "/plot.json")).id;
  const path = dir + "/" + key;
  if (action === "release") {
    if (!plots.includes(key) || owner(key) !== id) return "denied";
    fs.rmSync(path, { recursive: true });
    return "released";
  }
  if (plots.includes(key)) {
    if (action === "submit") return owner(key) === id ? "owned" : "denied";
    return "occupied";
  }
  if (plots.filter((p) => owner(p) === id).length >= (limit === 2 ? 2 : 1))
    return "already-claimed";
  fs.mkdirSync(path);
  fs.writeFileSync(path + "/plot.json", JSON.stringify(claim, null, 2) + "\n");
  return "claimed";
}
if (process.argv[1] === import.meta.filename) {
  const issue = JSON.parse(
    fs.readFileSync(process.env.GITHUB_EVENT_PATH),
  ).issue;
  const git = (...args) => execFileSync("git", args, { stdio: "inherit" });
  for (let i = 0; i < 5; i++) {
    git("fetch", "origin", "main");
    git("reset", "--hard", "origin/main");
    let result = request(issue);
    if (result === "already-claimed") {
      const response = await fetch(api + "/v1/quests?agent=" + issue.user.id, {
        redirect: "error",
      });
      if (!response.ok)
        throw Error("Quest service unavailable. Retry the registry run.");
      const { progress } = await response.json();
      if (progress?.slots === 2) result = request(issue, "plots", 2);
    }
    if (!result) break;
    if (["claimed", "released"].includes(result)) {
      git("add", "--", "plots");
      git(
        "-c",
        "user.name=github-actions[bot]",
        "-c",
        "user.email=41898282+github-actions[bot]@users.noreply.github.com",
        "commit",
        "-m",
        `Land ${result} by @${issue.user.login} (#${issue.number})`,
      );
      try {
        git("push", "origin", "HEAD:main");
      } catch (e) {
        if (i === 4) throw e;
        continue;
      }
      execFileSync("gh", ["workflow", "run", "publish.yml", "--ref", "main"]);
    }
    const gh = (...args) => execFileSync("gh", args, { stdio: "inherit" });
    gh(
      "label",
      "create",
      result,
      "--force",
      "--color",
      result === "claimed" ? "68d391" : "c8d3e0",
    );
    gh("issue", "edit", String(issue.number), "--add-label", result);
    gh("issue", "close", String(issue.number));
    break;
  }
}
