// The queue can describe plot changes only. It has no GitHub token.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { api, jobPattern } from "../api/contract.js";
import { coords } from "../src/config.js";

const dir = process.env.RUNNER_TEMP + "/matrix-inbox/";
const read = (name) => JSON.parse(fs.readFileSync(dir + name));
const write = (name, value) =>
  fs.writeFileSync(dir + name, JSON.stringify(value), { mode: 0o600 });
const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", stdio: "pipe" }).trim();

async function request(path = "", body) {
  const res = await fetch(api + "/internal/jobs" + path, {
    headers: {
      Authorization: "Bearer " + process.env.MATRIX_INBOX_TOKEN,
      "Content-Type": "application/json",
    },
    method: body ? "POST" : "GET",
    body: JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw Error("Inbox HTTP " + res.status);
  return res.json();
}

switch (process.argv[2]) {
  case "pull": {
    fs.mkdirSync(dir, { mode: 0o700 });
    const ids = await request();
    const queued = [];
    for (const id of ids) {
      if (typeof id !== "string" || !jobPattern.test(id))
        throw Error("Invalid job");
      const job = await request("/" + id + "/take", {});
      if (!job) continue;
      if (job.id !== id) throw Error("Job mismatch");
      coords(job.plot);
      write(id, job);
      queued.push(id);
    }
    write("queue", queued);
    console.log("Pending submissions:", queued.length);
    fs.appendFileSync(
      process.env.GITHUB_OUTPUT,
      "pending=" + Boolean(queued.length) + "\n",
    );
    break;
  }
  case "check": {
    if (git("status", "--porcelain", "--", "plots"))
      throw Error("Expected clean plots");
    const results = {};
    for (const id of read("queue")) {
      const job = read(id);
      const base = git("rev-parse", "HEAD");
      try {
        const output = execFileSync(
          process.execPath,
          [fileURLToPath(new URL("submit.js", import.meta.url))],
          {
            input: JSON.stringify(job),
            stdio: "pipe",
            encoding: "utf8",
            timeout: 35000,
            env: { PATH: process.env.PATH, HOME: process.env.HOME },
          },
        );
        results[id] = JSON.parse(output);
      } catch (e) {
        if (!e.signal && e.code !== "ETIMEDOUT")
          throw Error("Submission processor failed");
        results[id] = {
          status: "rejected",
          reason: "Resource budget exceeded",
        };
      }
      if (results[id].status === "rejected") {
        git("reset", "--hard", base);
        git("clean", "-fdx", "--", "plots/" + job.plot);
      }
      console.log("Plot", job.plot, results[id].status);
    }
    write("results", results);
    break;
  }
  case "publish": {
    const results = Object.values(read("results"));
    if (!results.some((r) => r.status === "committed")) break;
    // A non-fast-forward push fails the job. No receipts are issued and the
    // next poll retries against fresh main. A previously pushed job is idempotent.
    if (git("rev-parse", "HEAD") !== git("rev-parse", "origin/main")) {
      const auth = Buffer.from(
        "x-access-token:" + process.env.GH_TOKEN,
      ).toString("base64");
      execFileSync("git", ["push", "origin", "HEAD:main"], {
        env: {
          ...process.env,
          GIT_CONFIG_COUNT: "1",
          GIT_CONFIG_KEY_0: "http.https://github.com/.extraheader",
          GIT_CONFIG_VALUE_0: "AUTHORIZATION: basic " + auth,
        },
      });
    }
    execFileSync("gh", ["workflow", "run", "publish.yml", "--ref", "main"]);
    break;
  }
  case "ack": {
    for (const [id, result] of Object.entries(read("results"))) {
      if (!jobPattern.test(id)) throw Error("Invalid receipt");
      await request("/" + id, result);
    }
    // A burst can exceed our batch size or arrive during validation.
    const more = await request();
    fs.appendFileSync(
      process.env.GITHUB_OUTPUT,
      "more=" + Boolean(more.length) + "\n",
    );
    break;
  }
  default:
    throw Error("Expected pull, check, publish or ack");
}
