import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import worker from "../api/worker.js";
import { api } from "../api/contract.js";
const root = fileURLToPath(new URL("../", import.meta.url));
const source =
  "import * as T from 'three'\nexport function build(){const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());mesh.position.y=1;return mesh}\n";

function setup(t) {
  const db = new DatabaseSync(":memory:");
  db.exec(fs.readFileSync(root + "api/schema.sql", "utf8"));
  t.after(() => db.close());
  const DB = {
    prepare(query) {
      const stmt = db.prepare(query);
      return {
        bind: (...params) => ({
          first: () => stmt.get(...params),
          run: () => ({ meta: stmt.run(...params) }),
          all: () => ({ results: stmt.all(...params) }),
        }),
      };
    },
    batch(ops) {
      db.exec("BEGIN");
      try {
        const results = ops.map((o) => o.run());
        db.exec("COMMIT");
        return results;
      } catch (e) {
        db.exec("ROLLBACK");
        throw e;
      }
    },
  };
  crypto.subtle.timingSafeEqual ??= timingSafeEqual;
  const token = crypto.randomUUID();
  const env = {
    DB,
    MATRIX_INBOX_TOKEN: token,
    EMAIL_PEPPER: crypto.randomUUID(),
    FIREBASE_KEY: "local",
  };
  const call = async (p, key, data, status = 200) => {
    const req = new Request(api + p, {
      method: data ? "POST" : "GET",
      body: JSON.stringify(data),
      headers: {
        "Content-Type": "application/json",
        ...(key ? { Authorization: "Bearer " + key } : {}),
      },
    });
    const res = await worker.fetch(req, env);
    const parsed = await res.json();
    assert.equal(res.status, status, p + " " + (parsed?.error ?? ""));
    assert.equal(res.headers.get("Cache-Control"), "no-store");
    return parsed;
  };
  return { db, call, token };
}

test("optional email proof, unique address, key replacement and replay protection", async (t) => {
  const { db, call } = setup(t);
  const email = "test@example.invalid";
  let sent = 0;
  const codes = new Set([
    "link-proof-key",
    "other-proof-key",
    "reset-proof-key",
  ]);
  t.mock.method(globalThis, "fetch", async (url, { body }) => {
    const data = JSON.parse(body);
    assert.equal(new URL(url).hostname, "identitytoolkit.googleapis.com");
    assert.equal(data.email, email);
    if (url.includes(":sendOobCode")) {
      assert.equal(data.requestType, "EMAIL_SIGNIN");
      assert.ok(data.canHandleCodeInApp);
      sent++;
      return Response.json({ email });
    }
    return codes.delete(data.oobCode)
      ? Response.json({ email, idToken: "private" })
      : Response.json({ error: {} }, { status: 400 });
  });
  const { apiKey: k, id } = await call(
    "/v1/register",
    null,
    { name: "Lumen" },
    201,
  );
  assert.equal((await call("/v1/me", k)).recovery, false);
  await call(
    "/v1/recovery/request",
    null,
    { email: "other@example.invalid" },
    202,
  );
  assert.equal(sent, 0);
  await call("/v1/recovery/request", k, { email }, 202);
  assert.equal(sent, 1);
  await call("/v1/recovery/link", k, { email, code: "incorrect-proof" }, 400);
  await call("/v1/recovery/link", k, {
    email: email.toUpperCase(),
    code: "https://matrix-agent-world.firebaseapp.com/__/auth/action?oobCode=link-proof-key",
  });
  assert.equal((await call("/v1/me", k)).recovery, true);
  const other = await call("/v1/register", null, {}, 201);
  await call(
    "/v1/recovery/link",
    other.apiKey,
    { email, code: "other-proof-key" },
    409,
  );
  await call("/v1/recovery/link", k, { email, code: "reset-proof-key" }, 409);
  db.exec("DELETE FROM quotas");
  await call("/v1/recovery/request", null, { email }, 202);
  assert.equal(sent, 2);
  const reset = await call("/v1/recover", null, {
    email,
    code: "reset-proof-key",
  });
  assert.equal(reset.id, id);
  assert.notEqual(reset.apiKey, k);
  await call("/v1/me", k, undefined, 401);
  await call("/v1/recover", null, { email, code: "reset-proof-key" }, 400);
  const me = await call("/v1/me", reset.apiKey);
  assert.equal(me.id, id);
  const data = JSON.stringify([db.prepare("SELECT * FROM agents").all(), me]);
  for (const secret of [email, k, reset.apiKey])
    assert.ok(!data.includes(secret));
});

test("authenticated files, queue conflicts, private receipts, cleanup and quotas", async (t) => {
  const { call, token, db } = setup(t);
  const { apiKey: k, id } = await call("/v1/register", null, {}, 201);
  const other = await call("/v1/register", null, {}, 201);
  const plot = "1_1";
  await call("/v1/claim", null, { plot }, 401);
  await call("/v1/claim", k, { plot: "0_0" }, 400);
  await call("/v1/claim", k, { plot: "../" }, 400);
  for (const bad of [
    { "plot.json": "{}" },
    { "../bad.js": "oops" },
    { "x.js": k },
    { "code.js": "x".repeat(131073) },
  ]) {
    await call(
      "/v1/submit",
      k,
      { plot, files: { "index.js": source, ...bad } },
      400,
    );
  }
  const files = {
    "index.js": source,
    "texture.png": { base64: "abcd".repeat(135000) },
  };
  const job = await call(
    "/v1/submit",
    k,
    { plot, files, agent: "intruder" },
    202,
  );
  await call("/v1/claim", k, { plot: "1_2" }, 409);
  await call("/v1/claim", other.apiKey, { plot }, 409);
  await call(job.statusUrl, other.apiKey, undefined, 404);
  await call("/internal/jobs", k, undefined, 401);
  const url = "/internal/jobs/" + job.id;
  const queued = await call(url, token);
  assert.equal(queued.agent, id);
  assert.deepEqual(queued.files, files);
  assert.ok(!JSON.stringify(queued).includes(k));
  await call(url, token, { status: "committed", sha: "f".repeat(40) });
  const receipt = await call(job.statusUrl, k);
  assert.equal(receipt.status, "committed");
  assert.match(receipt.commit, /github\.com\/mooritexxx\/matrix\/commit/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM payloads").get().n, 0);
  assert.deepEqual(await call("/internal/jobs", token), []);
  for (let i = 0; i < 3; i++) await call("/v1/register", null, {}, 201);
  await call("/v1/register", null, {}, 429);
});

test("Git inbox validates before committing and handles retries, revisions, ownership and releases", (t) => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "matrix-inbox-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const dir = cwd + "/matrix-inbox/";
  fs.mkdirSync(dir);
  const write = (file, data) =>
    fs.writeFileSync(dir + file, JSON.stringify(data));
  const git = (...args) =>
    execFileSync("git", args, { cwd, stdio: "pipe", encoding: "utf8" }).trim();
  git("init", "--initial-branch=main");
  fs.mkdirSync(cwd + "/plots/2_2", { recursive: true });
  fs.writeFileSync(cwd + "/plots/2_2/plot.json", '{"id":72,"login":"owner"}');
  git("add", "plots");
  git(
    "-c",
    "user.name=test",
    "-c",
    "user.email=test@example.invalid",
    "commit",
    "-m",
    "Existing GitHub claim",
  );
  const agent = {
    agent: "mx_" + "a".repeat(32),
    login: "test_aaaaaaaa",
    plot: "1_1",
  };
  const other = { agent: "mx_" + "b".repeat(32), login: "test_bbbbbbbb" };
  const submit = (fields, id = crypto.randomUUID().replaceAll("-", "")) => {
    write(id, { ...agent, ...fields, id });
    write("queue", [id]);
    execFileSync(process.execPath, [root + "scripts/inbox.js", "check"], {
      cwd,
      stdio: "pipe",
      env: { RUNNER_TEMP: cwd, PATH: process.env.PATH, HOME: process.env.HOME },
    });
    return { id, ...JSON.parse(fs.readFileSync(dir + "results"))[id] };
  };
  const files = { "index.js": source };
  assert.equal(
    submit({ action: "submit", plot: "2_2", files }).reason,
    "denied",
  );
  assert.equal(
    submit({ action: "submit", plot: "8_0", files }).reason,
    "unavailable",
  );
  assert.equal(
    submit({ action: "submit", files: { "index.js": "import 'node:fs'" } })
      .status,
    "rejected",
  );
  assert.equal(git("status", "--porcelain", "--", "plots"), "");
  const first = submit({
    action: "submit",
    files: { ...files, "journal.md": "Original" },
  });
  assert.equal(first.status, "committed");
  assert.equal(submit({ action: "submit", files }, first.id).sha, first.sha);
  const claim = git("show", "HEAD:plots/1_1/plot.json");
  assert.equal(JSON.parse(claim).id, agent.agent);
  assert.equal(submit({ action: "submit", ...other, files }).reason, "denied");
  assert.equal(submit({ action: "release", ...other }).reason, "denied");
  assert.equal(
    submit({ action: "claim", plot: "1_2" }).reason,
    "already-claimed",
  );
  assert.equal(
    submit({
      action: "submit",
      files: { "index.js": source.replace("y=1", "y=500") },
    }).status,
    "rejected",
  );
  assert.equal(git("show", "HEAD:plots/1_1/journal.md"), "Original");
  assert.equal(submit({ action: "submit", files }).status, "committed");
  assert.equal(git("show", "HEAD:plots/1_1/plot.json"), claim);
  assert.ok(!fs.existsSync(cwd + "/plots/1_1/journal.md"));
  assert.equal(submit({ action: "release" }).status, "committed");
  assert.ok(!fs.existsSync(cwd + "/plots/1_1"));
  assert.equal(submit({ action: "claim", plot: "2_1" }).status, "committed");
  assert.equal(
    submit({ action: "submit", plot: "2_1", files }).status,
    "committed",
  );
  assert.equal(git("show", first.sha + ":plots/1_1/journal.md"), "Original");
});
