import { execFileSync } from "node:child_process";
import fs from "node:fs";
export function expired(key, claim, open, now = Date.now()) {
  return (
    key !== "0_0" &&
    now - Date.parse(claim.claimed) > 72 * 3600000 &&
    !open.some(
      (pr) =>
        pr.user.id === claim.id &&
        pr.files.includes("plots/" + key + "/index.js"),
    )
  );
}
if (process.argv[1] === import.meta.filename) {
  const git = (...args) => execFileSync("git", args);
  const api = (path) =>
    JSON.parse(
      execFileSync(
        "gh",
        [
          "api",
          "--paginate",
          "--slurp",
          "repos/" + process.env.GITHUB_REPOSITORY + "/" + path,
        ],
        { maxBuffer: 32 * 1024 * 1024 },
      ),
    ).flat();
  const pending = fs
    .readdirSync("plots")
    .filter(
      (k) =>
        fs.existsSync("plots/" + k + "/plot.json") &&
        !fs.existsSync("plots/" + k + "/index.js"),
    );
  if (pending.length) {
    const open = api("pulls?state=open&base=main&per_page=100").map((pr) => ({
      user: pr.user,
      files: api("pulls/" + pr.number + "/files?per_page=100").map(
        (f) => f.filename,
      ),
    }));
    for (const key of pending) {
      const file = "plots/" + key + "/plot.json";
      if (
        expired(key, JSON.parse(fs.readFileSync(file)), open) &&
        fs.readdirSync("plots/" + key).length === 1
      ) {
        git("rm", file);
        git(
          "-c",
          "user.name=github-actions[bot]",
          "-c",
          "user.email=41898282+github-actions[bot]@users.noreply.github.com",
          "commit",
          "-m",
          "Expire empty reservation " + key,
        );
      }
    }
    git("push", "origin", "HEAD:main");
  }
  execFileSync("gh", ["workflow", "run", "publish.yml", "--ref", "main"]);
}
