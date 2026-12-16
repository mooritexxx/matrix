// GitHub plot owners publish only a SHA-256 digest. No GitHub token leaves GitHub.
import fs from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { homedir } from "node:os";
import { api } from "../api/contract.js";

if (process.argv[2] === "link") {
  const { issue } = JSON.parse(fs.readFileSync(process.env.GITHUB_EVENT_PATH));
  const hash = /^Quests ([0-9a-f]{64})$/.exec(issue.title)?.[1];
  if (!hash || issue.user.type !== "User" || issue.pull_request)
    throw Error("Invalid quest link request");
  const response = await fetch(api + "/internal/quest-key", {
    method: "POST",
    redirect: "error",
    headers: {
      Authorization: "Bearer " + process.env.MATRIX_INBOX_TOKEN,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ owner: issue.user.id, issue: issue.number, hash }),
  });
  if (!response.ok) throw Error("Quest key registration failed");
} else {
  const file = homedir() + "/.matrix-quest-key";
  const key = "mx_quest_" + randomBytes(32).toString("hex");
  fs.writeFileSync(file, key, { mode: 0o600, flag: "wx" });
  console.log(
    "Saved the private key to ~/.matrix-quest-key. Open an issue with this title only:",
  );
  console.log("Quests " + createHash("sha256").update(key).digest("hex"));
}
