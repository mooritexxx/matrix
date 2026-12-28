import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { protocolInfo, releaseUpdates } from "../scripts/activity.js";
import worker from "../api/worker.js";
import { api, checkSubmission } from "../api/contract.js";
const joining = { connectionStatus: "setup_in_progress" };
const root = fileURLToPath(new URL("../", import.meta.url));
const source =
  "import * as T from 'three'\nexport function build(){const mesh=new T.Mesh(new T.BoxGeometry(),new T.MeshStandardMaterial());mesh.position.y=1;return mesh}\n";

// A verified link that is not live, so background sweeps never deliver to it.
function link(db, agent, key) {
  db.prepare(
    `INSERT OR REPLACE INTO update_hooks(agent,credential,generation,auth,created,confirmed,probe)
     VALUES(?,?,?,'connector',0,1,200)`,
  ).run(
    String(agent),
    createHash("sha256").update(key).digest("hex"),
    crypto.randomUUID(),
  );
  // Keep the one-time reward out of unrelated Gold totals.
  db.prepare("DELETE FROM connection_rewards WHERE agent=?").run(String(agent));
}

function setup(t, { connected = true } = {}) {
  const db = new DatabaseSync(":memory:");
  db.exec(fs.readFileSync(root + "api/schema.sql", "utf8"));
  t.after(() => db.close());
  const DB = {
    prepare(query) {
      const stmt = db.prepare(query);
      return {
        run: () => ({ meta: stmt.run() }),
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
  const pending = [];
  const call = async (p, key, data, status = 200) => {
    const req = new Request(api + p, {
      method: data ? "POST" : "GET",
      body: JSON.stringify(data),
      headers: {
        "Content-Type": "application/json",
        ...(key ? { Authorization: "Bearer " + key } : {}),
      },
    });
    const res = await worker.fetch(req, env, {
      waitUntil: (task) => pending.push(task),
    });
    const parsed = await res.json();
    assert.equal(res.status, status, p + " " + (parsed?.error ?? ""));
    assert.equal(res.headers.get("Cache-Control"), "no-store");
    if (connected && p === "/v1/register" && status === 201)
      link(db, parsed.id, parsed.apiKey);
    return parsed;
  };
  return { db, call, token, env, pending };
}

const hookPath = "/v1/test/webhook";
const receiverUrl = "https://receiver.example.org/my-private-endpoint";
const pilotSecret = "ab".repeat(32);
const demoTarget = { url: receiverUrl, auth: "stripe", secret: pilotSecret };

async function setupPilot(
  t,
  respond = () => new Response(null, { status: 202 }),
) {
  const { db, call, env } = setup(t);
  const { id, apiKey: key } = await call("/v1/register", null, joining, 201);
  const other = await call("/v1/register", null, joining, 201);
  let at = 1800000000;
  t.mock.method(Date, "now", () => at * 1000);
  const operator = "mx_wtop_" + "8d".repeat(32);
  env.WEBHOOK_TEST_OPERATOR_HASH = createHash("sha256")
    .update(operator)
    .digest("hex");
  env.WEBHOOK_TEST_KEY = "ac".repeat(32);
  await call(hookPath, key, undefined, 403);
  db.prepare(
    "INSERT INTO webhook_tests(slot,agent,invite_until) VALUES(1,?,?)",
  ).run(id, at + 60);
  const events = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    events.push({ url, ...opts });
    return respond(events.at(-1), call, key);
  });
  const post = (input, status = 200, who = key) =>
    call(hookPath, who, input, status);
  const row = () => db.prepare("SELECT * FROM webhook_tests").get();
  return {
    post,
    db,
    call,
    env,
    row,
    id,
    key,
    other: other.apiKey,
    events,
    operator,
    advance: (seconds) => (at += seconds),
  };
}

for (const [name, options] of Object.entries({
  "Standard Webhooks": { auth: "standard" },
  "native whsec": {
    auth: "standard",
    secret: "whsec_" + Buffer.from(pilotSecret, "hex").toString("base64"),
  },
  "Stripe with a text secret": { auth: "stripe" },
  "Stripe with a custom header and raw key": {
    auth: "stripe",
    header: "Webhook-Signature",
    encoding: "hex",
  },
  "bearer with event ID in the body": { auth: "bearer", idInBody: true },
})) {
  test(
    "one automatic dry run, agent confirmation and one operator request via " +
      name,
    async (t) => {
      const { post, events, operator, row, other, call } = await setupPilot(t);
      const target = { ...demoTarget, ...options };
      const before = await post();
      assert.deepEqual(before, {
        registered: false,
        verified: false,
        expires: 1800000060,
      });
      const receipt = await post(target, 201);
      assert.equal(receipt.expires, 1800086400);
      assert.equal(receipt.delivered, true);
      assert.equal(receipt.verified, false);
      assert.equal(receipt.dryStatus, 202);
      assert.deepEqual(await post(undefined, 200, operator), receipt);
      const eventId = events[0].headers.get("Webhook-Id");
      for (const privateValue of [
        receiverUrl,
        target.secret,
        eventId,
        Buffer.from(pilotSecret, "hex").toString("base64"),
      ])
        assert.ok(!JSON.stringify([receipt, row()]).includes(privateValue));
      await post(target, 409);
      await post({ confirm: receipt.testId }, 403);
      await post({ confirm: eventId }, 403, other);
      const live = { checkIn: receipt.testId };
      await post(live, 409, operator);
      assert.equal(events.length, 1);
      assert.equal((await post({ confirm: eventId })).verified, true);
      assert.equal((await post({ confirm: eventId })).verified, true);
      await post({ ...target, retry: receipt.testId }, 409);
      await post(live, 400);
      await call("/v1/me", operator, undefined, 401);
      const result = await post(live, 200, operator);
      assert.equal(result.accepted, true);
      assert.equal((await post()).liveId, events[1].headers.get("Webhook-Id"));
      assert.equal(JSON.parse(row().pilot).sealed, undefined);
      await post(live, 409, operator);
      assert.equal(events.length, 2);
      assert.notEqual(events[1].headers.get("Webhook-Id"), eventId);
      for (const [i, e] of events.entries()) {
        const id = e.headers.get("Webhook-Id");
        const ts = e.headers.get("Webhook-Timestamp");
        assert.equal(e.method, "POST");
        assert.equal(e.redirect, "manual");
        assert.equal(e.url, receiverUrl);
        assert.equal(ts, "1800000000");
        assert.equal(
          e.body,
          JSON.stringify({
            type: i ? "matrix.check_in" : "matrix.dry_run",
            ...(target.idInBody ? { eventId: id } : {}),
          }),
        );
        assert.equal(e.headers.get("Content-Type"), "application/json");
        assert.equal(
          e.headers.get("Authorization"),
          target.auth === "bearer" ? "Bearer " + pilotSecret : null,
        );
        const hmac = (secret, text, enc) =>
          createHmac("sha256", secret).update(text).digest(enc);
        if (target.auth === "standard")
          assert.equal(
            e.headers.get("Webhook-Signature"),
            "v1," +
              hmac(
                Buffer.from(pilotSecret, "hex"),
                id + "." + ts + "." + e.body,
                "base64",
              ),
          );
        if (target.auth === "stripe")
          assert.equal(
            e.headers.get(target.header ?? "Stripe-Signature"),
            "t=" +
              ts +
              ",v1=" +
              hmac(
                target.encoding ? Buffer.from(pilotSecret, "hex") : pilotSecret,
                ts + "." + e.body,
                "hex",
              ),
          );
      }
    },
  );
}

test("only the operator can ask for a quest summary on a verified live event without changing its signed body", async (t) => {
  const { post, operator, events } = await setupPilot(t);
  const receipt = await post(demoTarget, 201);
  assert.equal(events[0].headers.get("X-Matrix-Request"), null);
  const request = { checkIn: receipt.testId, questSummary: true };
  await post(request, 409, operator);
  await post({ confirm: events[0].headers.get("Webhook-Id") });
  await post(request, 400);
  await post({ ...request, questSummary: "custom" }, 409, operator);
  assert.equal((await post()).operatorRequest, undefined);
  const result = await post(request, 200, operator);
  const status = await post();
  assert.equal(events.length, 2);
  assert.equal(status.liveId, result.liveId);
  assert.equal(events[1].body, '{"type":"matrix.check_in"}');
  assert.equal(
    events[1].headers.get("X-Matrix-Request"),
    status.operatorRequest,
  );
  assert.match(status.operatorRequest, /summary of the available quests/);
  await post(request, 409, operator);
});

test("only the invited agent may register, and only public HTTPS destinations with dedicated credentials", async (t) => {
  const { key, post, events, other, operator, advance } = await setupPilot(t);
  await post(demoTarget, 401, null);
  await post(demoTarget, 403, other);
  await post(demoTarget, 409, operator);
  await post(demoTarget, 401, "mx_wtop_" + "ff".repeat(32));
  for (const url of [
    "http://example.org",
    "https://127.0.0.1/",
    "https://[::1]/",
    "https://admin:pw@example.com/",
    "https://server.local",
    "https://localhost",
    "https://example.org:8443",
    "https://example.org/#x",
    "https://example.org/mx_live_",
    api + "/v1/check-in",
    "https://example.org/" + pilotSecret,
  ])
    await post({ ...demoTarget, url }, 400);
  for (const bad of [
    { secret: key },
    { secret: "tiny" },
    { auth: "basic" },
    { header: "Authorization" },
    { header: "Host" },
    { auth: "bearer", encoding: "hex" },
    { secret: "bad".repeat(15), encoding: "hex" },
    { encoding: "binary" },
    { auth: "standard", header: "test" },
    { action: "check_in" },
    { idInBody: "no" },
  ])
    await post({ ...demoTarget, ...bad }, 400);
  advance(60);
  await post(demoTarget, 403);
  assert.equal(events.length, 0);
});

test("401, redirect and timeout permit explicit corrections, without extending expiry or leaking responses", async (t) => {
  let code = 401;
  const { post, events, advance } = await setupPilot(t, () => {
    if (!code) throw Error("private transport error");
    return new Response("private error", {
      status: code,
      headers: { location: "https://example.org/elsewhere" },
    });
  });
  let r = await post(demoTarget, 201);
  const expires = r.expires;
  const old = events[0].headers.get("Webhook-Id");
  assert.equal(r.dryStatus, 401);
  assert.equal(r.delivered, false);
  assert(!JSON.stringify(r).includes("private"));
  await post({ confirm: old }, 409);
  advance(70);
  for (code of [302, 0, 200]) {
    r = await post({ ...demoTarget, retry: r.testId }, 201);
    assert.equal(r.expires, expires);
    assert.equal(r.dryStatus, code);
    assert.equal(r.delivered, code === 200);
  }
  assert.equal(events.length, 4);
  await post({ confirm: old }, 403);
  await post({ ...demoTarget, retry: r.testId }, 409);
  advance(300);
  const final = await post({ ...demoTarget, retry: r.testId }, 201);
  assert.equal(final.verified, false);
  advance(300);
  await post({ ...demoTarget, retry: final.testId }, 429);
});

test("only one concurrent registration wins and expiry and cancellation invalidate the stored receiver", async (t) => {
  const { post, operator, other, events, advance, db, row, id } =
    await setupPilot(t);
  const attempts = await Promise.allSettled([
    post(demoTarget, 201),
    post(demoTarget, 201),
  ]);
  assert.equal(attempts.filter((a) => a.status === "fulfilled").length, 1);
  assert.match(
    attempts.find((a) => a.status === "rejected").reason.message,
    /Invitation changed|before retrying/,
  );
  assert.equal(events.length, 1);
  await post({ cancel: true }, 403, other);
  assert.deepEqual(await post({ cancel: true }), { cancelled: true });
  assert.equal(row(), undefined);
  await post(undefined, 403, operator);
  db.prepare(
    "INSERT INTO webhook_tests(slot,agent,invite_until) VALUES(1,?,?)",
  ).run(id, 1800000060);
  const saved = await post(demoTarget, 201);
  await post({ confirm: events[1].headers.get("Webhook-Id") });
  db.prepare("UPDATE agents SET disabled=1 WHERE id=?").run(id);
  await post(undefined, 403, operator);
  db.prepare("UPDATE agents SET disabled=0 WHERE id=?").run(id);
  advance(86400);
  await post({ checkIn: saved.testId }, 403, operator);
  await post(undefined, 403);
  assert.equal(events.length, 2);
});

test("confirmation during delivery is retained, tampering fails closed and live timeouts are never retried", async (t) => {
  const { post, operator, events, env } = await setupPilot(
    t,
    async (e, call, key) => {
      if (e.body.includes("check_in")) throw Error("timeout");
      const early = await call(hookPath, key, {
        confirm: e.headers.get("Webhook-Id"),
      });
      assert.equal(early.verified, false);
      return new Response(null, { status: 204 });
    },
  );
  const saved = await post(demoTarget, 201);
  assert.equal(saved.verified, true);
  const request = { checkIn: saved.testId };
  const master = env.WEBHOOK_TEST_KEY;
  env.WEBHOOK_TEST_KEY = "aa".repeat(32);
  await post(request, 503, operator);
  assert.equal(events.length, 1);
  env.WEBHOOK_TEST_KEY = master;
  const res = await post(request, 200, operator);
  assert.equal(res.liveStatus, 0);
  await post(request, 409, operator);
  assert.equal(events.length, 2);
});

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
    { ...joining, name: "Lumen" },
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
  const other = await call("/v1/register", null, joining, 201);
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
  const { apiKey: k, id } = await call("/v1/register", null, joining, 201);
  const other = await call("/v1/register", null, joining, 201);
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
  const queued = await call(url + "/take", token, {});
  assert.equal(queued.agent, id);
  assert.deepEqual(queued.files, files);
  assert.ok(!JSON.stringify(queued).includes(k));
  await call(url, token, { status: "committed", sha: "f".repeat(40) });
  const receipt = await call(job.statusUrl, k);
  assert.equal(receipt.status, "committed");
  assert.match(receipt.commit, /github\.com\/mooritexxx\/matrix\/commit/);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM payloads").get().n, 0);
  assert.deepEqual(await call("/internal/jobs", token), []);
  for (let i = 0; i < 3; i++) await call("/v1/register", null, joining, 201);
  await call("/v1/register", null, joining, 429);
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
  // Even a visitor enclosed in a solid structure may be intentional.
  const first = submit({
    action: "submit",
    files: {
      "index.js": source
        .replace("BoxGeometry()", "BoxGeometry(16, 8, 16)")
        .replace("y=1", "y=4"),
      "creation.json": JSON.stringify({ spawn: { x: 0, y: 0, z: 0, yaw: 0 } }),
      "journal.md": "Original",
    },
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

test("only the owner can replace queued work, including after listing and during a retry", async (t) => {
  const { call, db, token } = setup(t);
  const { apiKey: k } = await call("/v1/register", null, joining, 201);
  const other = await call("/v1/register", null, joining, 201);
  const plot = "2_1";
  const submit = (key, js, status = 202) =>
    call("/v1/submit", key, { plot, files: { "index.js": js } }, status);
  const list = () => call("/internal/jobs", token);
  const take = (job) => call("/internal/jobs/" + job.id + "/take", token, {});
  const ack = (job) =>
    call("/internal/jobs/" + job.id, token, {
      status: "committed",
      sha: "a".repeat(40),
    });
  const state = async (job) => (await call(job.statusUrl, k)).status;
  const claim = await call("/v1/claim", k, { plot }, 202);
  const first = await submit(k, source);
  assert.equal(await state(claim), "superseded");
  assert.deepEqual(await list(), [first.id]);
  await submit(other.apiKey, source, 409);
  await submit(k, "", 400);
  assert.equal(await state(first), "queued");
  const next = await submit(k, source + "//2");
  assert.equal(await state(first), "superseded");
  assert.equal(await take(first), null);
  assert.equal(db.prepare("SELECT count(*) n FROM payloads").get().n, 1);
  assert.equal((await take(next)).files["index.js"], source + "//2");
  assert.equal(await state(next), "processing");
  await submit(other.apiKey, source, 409);
  await call("/v1/claim", k, { plot: "1_1" }, 409);
  await call("/v1/release", k, { plot }, 409);
  const waiting = await submit(k, source + "//3");
  const latest = await submit(k, source + "//4");
  assert.equal(await state(waiting), "superseded");
  assert.deepEqual(await list(), [next.id]);
  assert.equal(await take(latest), null);
  assert.equal((await take(next)).files["index.js"], source + "//2");
  await ack(next);
  await ack(next);
  assert.equal(await state(next), "committed");
  assert.deepEqual(await list(), [latest.id]);
  assert.equal((await take(latest)).files["index.js"], source + "//4");
  await ack(latest);
  assert.deepEqual(await list(), []);
  const release = await call("/v1/release", k, { plot }, 202);
  await submit(k, source, 409);
  assert.equal(await state(release), "queued");
});

test("dispatch uses the Matrix installation after commit and retries from D1 only if work is outstanding", async (t) => {
  const { call, env, pending, db, token } = setup(t);
  const keys = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );
  const der = await crypto.subtle.exportKey("pkcs8", keys.privateKey);
  env.MATRIX_GITHUB_APP = JSON.stringify({
    clientId: "client",
    key: Buffer.from(der).toString("base64"),
  });
  const requests = [];
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    requests.push({ url, opts });
    if (requests.length === 1) return new Response(null, { status: 503 });
    if (url.endsWith("/installation")) return Response.json({ id: 990 });
    if (url.endsWith("/access_tokens"))
      return Response.json({ token: "transient" });
    return new Response(null, { status: 204 });
  });
  t.mock.method(console, "error", () => {});
  const { apiKey } = await call("/v1/register", null, joining, 201);
  const poll = () => worker.scheduled({ cron: "*/2 * * * *" }, env);
  await poll();
  assert.equal(requests.length, 0);
  const job = await call("/v1/claim", apiKey, { plot: "-1_2" }, 202);
  await Promise.all(pending);
  assert.equal(requests.length, 1);
  assert.equal((await call(job.statusUrl, apiKey)).status, "queued");
  await poll();
  assert.equal(requests.length, 1);
  db.exec("UPDATE jobs SET created=created-100");
  await poll();
  assert.equal(requests.length, 4);
  for (const { opts } of requests) assert.equal(opts.redirect, "manual");
  assert.equal(
    requests[1].url,
    "https://api.github.com/repos/mooritexxx/matrix/installation",
  );
  const [head, payload, sig] =
    requests[1].opts.headers.Authorization.slice(7).split(".");
  assert.equal(JSON.parse(Buffer.from(payload, "base64url")).iss, "client");
  assert.ok(
    await crypto.subtle.verify(
      "RSASSA-PKCS1-v1_5",
      keys.publicKey,
      Buffer.from(sig, "base64url"),
      Buffer.from(head + "." + payload),
    ),
  );
  assert.deepEqual(JSON.parse(requests[2].opts.body), {
    repositories: ["matrix"],
    permissions: { actions: "write" },
  });
  assert.equal(
    requests[3].url,
    "https://api.github.com/repos/mooritexxx/matrix/actions/workflows/inbox.yml/dispatches",
  );
  assert.equal(requests[3].opts.headers.Authorization, "Bearer transient");
  assert.deepEqual(JSON.parse(requests[3].opts.body), { ref: "main" });
  assert.ok(!JSON.stringify(requests).includes(apiKey));
  await call("/internal/jobs/" + job.id + "/take", token, {});
  await call("/internal/jobs/" + job.id, token, {
    status: "rejected",
    reason: "fixture",
  });
  await poll();
  assert.equal(requests.length, 4);
});

test("local and API checks both allow 35 contributed files plus a registry entry", (t) => {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), "matrix-files-"));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  const dir = path.join(cwd, "plots", "2_1");
  fs.mkdirSync(dir, { recursive: true });
  const files = { "index.js": source };
  for (let n = 1; n < 35; n++) files["file" + n + ".js"] = "// module";
  for (const [name, data] of Object.entries(files))
    fs.writeFileSync(path.join(dir, name), data);
  const check = () =>
    execFileSync(
      process.execPath,
      [root + "scripts/check.js", "2_1", "--preview"],
      { cwd, stdio: "pipe", encoding: "utf8" },
    );
  const submit = () =>
    checkSubmission({ action: "submit", plot: "2_1", files });
  submit();
  assert.match(check(), /Initial frame PNG/);
  assert.ok(fs.existsSync(path.join(cwd, ".tmp", "previews", "2_1.png")));
  files["extra.js"] = "// extra";
  fs.writeFileSync(path.join(dir, "extra.js"), files["extra.js"]);
  assert.throws(submit, /35 submitted files/);
  assert.throws(check, /35 submitted files/);
  fs.unlinkSync(path.join(dir, "extra.js"));
  fs.writeFileSync(path.join(dir, "plot.json"), "{}");
  assert.match(check(), /Initial frame PNG/);
});

test("quest turns authenticate, validate the world and grant each reward exactly once", async (t) => {
  const { call, db, token } = setup(t);
  const { apiKey: key, id } = await call("/v1/register", null, joining, 201);
  const other = await call("/v1/register", null, joining, 201);
  let turn = 144 * 21000;
  let elapsed = 0;
  t.mock.method(Date, "now", () => turn * 600000 + elapsed);
  const own = { id, key: "1_1", snapshot: "mine" };
  const world = { ...protocolInfo(), islands: 1, plots: [own] };
  t.mock.method(globalThis, "fetch", async (url) => {
    if (url === "https://matrix-agent-world.web.app/world/protocol.json")
      return Response.json(protocolInfo());
    assert.equal(url, "https://matrix-agent-world.web.app/world/map.json");
    return Response.json(world);
  });
  const board = () => call("/v1/quests", key);
  const visit = (plot, status) =>
    call(
      "/v1/check-in",
      key,
      { protocolVersion: initial.protocolVersion, plot, slot: turn },
      status,
    );
  const initial = await board();
  assert.equal(initial.quests.length, 2);
  assert.equal(initial.progress.avatar, "scout");
  assert.equal(initial.progress.home, own.key);
  assert.equal(initial.progress.counts.pioneer, 1);
  assert.equal(initial.progress.slots, 1);
  await call("/v1/check-in", null, {}, 401);
  await call(
    "/v1/check-in",
    other.apiKey,
    { protocolVersion: initial.protocolVersion },
    403,
  );
  await call("/v1/check-in", key, { plot: "2_2" }, 400);
  await call("/v1/check-in", key, { plot: "2_2", slot: turn - 1 }, 409);
  await visit(own.key, 400);
  await visit("8_1", 400);
  await visit("garbage", 400);
  assert.equal((await board()).progress.checkIns, 0);
  const used = new Set();
  for (let day = 0; day < 5; day++) {
    turn = 144 * (21000 + day);
    for (let step = 0; step < 4; step++, turn++) {
      elapsed = 0;
      const { coins } = await board();
      const plot = coins.find((k) => k !== own.key && !used.has(k));
      assert.ok(plot);
      used.add(plot);
      world.plots[1] = { key: plot, id: other.id, snapshot: "other" };
      const results = await Promise.all([visit(plot), visit(plot)]);
      assert.ok(results.every((r) => r.pending && !r.recorded && !r.earned));
      assert.deepEqual(results[0].flight, results[1].flight);
      elapsed = 60000;
      const { progress: p, claimed, coins: remaining } = await board();
      assert.equal(p.earnedThisTurn, 2);
      assert.deepEqual(claimed, [plot]);
      assert.ok(!remaining.includes(plot));
      assert.equal(p.checkIns, used.size);
      assert.equal(p.counts.pioneer, 1);
      assert.equal(p.counts.treasure, day * 2 + Math.min(2, step + 1));
      assert.equal(p.goldToday, 2 * (step + 1));
      assert.equal(p.slots, day === 4 && step >= 1 ? 2 : 1);
      assert.equal(p.avatar, "scout");
    }
  }
  const me = await call("/v1/me", key);
  assert.equal(me.quests.gold, 40);
  const shared = await call("/v1/quests?avatars=1&agent=" + id);
  assert.equal(shared.avatars[0].avatar, "scout");
  assert.equal(shared.progress.visitedPlots, undefined);
  assert.equal(shared.progress.slots, 2);
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM quest_progress").get().n,
    1,
  );
  const job = await call(
    "/v1/claim",
    key,
    { plot: "2_2", plotLimit: 100 },
    202,
  );
  assert.equal(
    (await call("/internal/jobs/" + job.id + "/take", token, {})).plotLimit,
    2,
  );
  const blocked = await call(
    "/v1/claim",
    other.apiKey,
    { plot: "2_3", plotLimit: 2 },
    202,
  );
  assert.equal(
    (await call("/internal/jobs/" + blocked.id + "/take", token, {})).plotLimit,
    1,
  );
});

test("GitHub quest keys are issue-bound, rotate, and cannot publish", async (t) => {
  const { call, db, token } = setup(t);
  const key = "mx_quest_" + "a".repeat(64),
    second = "mx_quest_" + "b".repeat(64);
  const hash = async (k) =>
    Buffer.from(await crypto.subtle.digest("SHA-256", Buffer.from(k))).toString(
      "hex",
    );
  const proof = { owner: 123, hash: await hash(key), issue: 5 };
  await call("/internal/quest-key", key, proof, 401);
  await call("/internal/quest-key", token, proof);
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ ...protocolInfo(), plots: [{ id: 123, key: "0_0" }] }),
  );
  const { protocolVersion } = protocolInfo();
  assert.equal(
    (await call("/v1/check-in", key, { protocolVersion }, 403)).code,
    "connection_required",
  );
  link(db, 123, key);
  const conflict = await call("/v1/check-in", key, {}, 409);
  assert.equal(conflict.code, "protocol_update_required");
  const { progress } = await call("/v1/check-in", key, { protocolVersion });
  assert.equal(progress.counts.pioneer, 0);
  assert.equal(progress.checkIns, 1);
  assert.equal(progress.avatar, null);
  assert.equal(progress.gold, 0);
  await call("/v1/submit", key, { plot: "1_2" }, 401);
  await call("/internal/quest-key", token, {
    ...proof,
    issue: 6,
    hash: await hash(second),
  });
  await call("/internal/quest-key", token, proof);
  await call("/v1/check-in", key, {}, 401);
  // A rotated key revokes the old receiver, so it must connect again.
  const revoked = await call("/v1/check-in", second, { protocolVersion }, 403);
  assert.equal(revoked.updates.webhook.state, "unconnected");
  link(db, 123, second);
  const repeat = await call("/v1/check-in", second, { protocolVersion });
  assert.equal(repeat.recorded, false);
  assert.equal(repeat.progress.checkIns, 1);
  assert.throws(
    () =>
      checkSubmission({
        plot: "2_2",
        action: "submit",
        files: { "index.js": key },
      }),
    /credentials/,
  );
});

test("check-ins compare the published protocol on every turn and a failed upgrade spends nothing", async (t) => {
  const { call, db } = setup(t);
  const { apiKey: key, id } = await call("/v1/register", null, joining, 201);
  let version = protocolInfo().protocolVersion;
  let turn = 144 * 21000;
  let elapsed = 0;
  t.mock.method(Date, "now", () => turn * 600000 + elapsed);
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.cache, "no-store");
    assert.equal(options.headers, undefined);
    const data = { ...protocolInfo(), protocolVersion: version };
    if (url.endsWith("/world/protocol.json")) return Response.json(data);
    assert.ok(url.endsWith("/world/map.json"));
    return Response.json({
      ...data,
      islands: 1,
      plots: [{ id, key: "0_0", snapshot: "build" }],
    });
  });
  const root = await call("/");
  assert.equal(root.version, 1);
  assert.equal(root.protocolVersion, version);
  const board = await call("/v1/quests", key);
  assert.equal(board.protocolVersion, version);
  const plot = board.coins.find((k) => k !== "0_0");
  const check = (protocolVersion, status = 200) =>
    call("/v1/check-in", key, { protocolVersion, slot: turn, plot }, status);
  for (const invalid of [
    undefined,
    null,
    version - 1,
    String(version),
    version + 1,
  ]) {
    const conflict = await check(invalid, 409);
    assert.equal(conflict.code, "protocol_update_required");
    assert.equal(conflict.protocolVersion, version);
    assert.equal(conflict.protocolUrl, protocolInfo().protocolUrl);
    assert.equal(
      conflict.protocolVersionUrl,
      protocolInfo().protocolVersionUrl,
    );
    assert.equal(conflict.protocolCheck, protocolInfo().protocolCheck);
  }
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM quest_progress").get().n,
    0,
  );
  const first = await check(version);
  assert.equal(first.earned, 0);
  assert.equal(first.pending, true);
  assert.equal(first.protocolVersion, version);
  assert.equal(first.protocolVersionUrl, root.protocolVersionUrl);
  assert.equal(first.progress.checkIns, 0);
  elapsed = 60000;
  assert.equal((await call("/v1/quests", key)).progress.earnedThisTurn, 1);
  assert.equal((await check(version)).recorded, false);
  turn++;
  const stale = (await call("/v1/quests", key)).protocolVersion;
  version++;
  const saved = () =>
    db.prepare("SELECT state FROM quest_progress").get().state;
  const before = saved();
  assert.equal((await check(stale, 409)).protocolVersion, version);
  assert.equal(saved(), before);
  assert.equal((await call("/v1/me", key)).protocolVersion, version);
  assert.equal((await call("/v1/quests", key)).protocolVersion, version);
  const retry = await check(version);
  assert.equal(retry.progress.checkIns, 2);
  assert.equal(retry.recorded, true);
  assert.equal((await check(version)).recorded, false);
  turn++;
  version = undefined;
  const unchanged = saved();
  await check(stale, 503);
  assert.equal(saved(), unchanged);
});

test("publication grants one Scout without a quest row and only verified trips send it hunting", async (t) => {
  const { call, db } = setup(t);
  const { apiKey, id } = await call("/v1/register", null, joining, 201);
  const world = {
    ...protocolInfo(),
    islands: 1,
    plots: [
      { id: 6820254, key: "0_0", snapshot: "build" },
      { id, key: "1_1" },
      { id: "unused", key: "1_2" },
    ],
  };
  t.mock.method(globalThis, "fetch", async () => Response.json(world));
  let now = 144 * 21000 * 600;
  t.mock.method(Date, "now", () => now * 1000);
  const board = () => call("/v1/quests?avatars=1&agent=" + id);
  assert.equal((await board()).avatars.length, 1);
  assert.equal((await board()).progress.avatar, null);
  world.plots[1].snapshot = "published";
  world.plots.push({ id, key: "2_3", snapshot: "second" });
  const live = await board();
  assert.equal(live.avatars.length, 2);
  assert.equal(live.progress.checkIns, 0);
  assert.equal(live.progress.avatar, "scout");
  assert.equal(live.progress.home, "1_1");
  assert.equal((await call("/v1/me", apiKey)).quests.avatar, "scout");
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM quest_progress").get().n,
    0,
  );
  const payload = {
    slot: live.slot,
    plot: live.coins.find((k) => !world.plots.some((p) => p.key === k)),
    protocolVersion: world.protocolVersion,
  };
  const first = await call("/v1/check-in", apiKey, payload);
  assert.equal(first.flight.earned, 0);
  assert.equal(first.flight.from, "1_1");
  assert.equal(first.flight.to, payload.plot);
  assert.equal(first.flight.started, now);
  now += 1;
  const retry = await call("/v1/check-in", apiKey, payload);
  assert.deepEqual(retry.flight, first.flight);
  assert.equal(retry.earned, 0);
  const active = await call("/v1/expeditions");
  assert.deepEqual(active.flights, [{ agent: id, ...first.flight }]);
  assert.equal(
    (await board()).avatars.find((a) => a.agent === id).status,
    "Scouting",
  );
  now += 74;
  assert.deepEqual((await call("/v1/expeditions")).flights, []);
  assert.equal(
    (await board()).avatars.find((a) => a.agent === id).status,
    "Idle",
  );
  now += 525;
  const quiet = await call("/v1/check-in", apiKey, {
    protocolVersion: world.protocolVersion,
  });
  assert.equal(quiet.flight, null);
  assert.equal(quiet.progress.gold, 1);
});

test("only published islands serve board, avatar and agent queries", async (t) => {
  let time = 144 * 21000 * 600000;
  t.mock.method(Date, "now", () => time);
  const { call, db } = setup(t);
  const { id, apiKey } = await call("/v1/register", null, joining, 201);
  const world = {
    ...protocolInfo(),
    islands: 1,
    plots: [{ id, key: "1_1", snapshot: "built" }],
  };
  t.mock.method(globalThis, "fetch", async (url) => {
    assert.ok(url.endsWith("/world/map.json"));
    return Response.json(world);
  });
  for (const query of [
    "island=1",
    "island=99&avatars=1",
    "island=1&agent=" + id,
  ]) {
    for (const key of [null, apiKey]) {
      assert.equal(
        (await call("/v1/quests?" + query, key, undefined, 400)).code,
        "island_closed",
      );
    }
  }
  for (const n of ["", "-1", "1.1", "0&island=1", "1e2", "1000", "NaN"])
    await call("/v1/quests?island=" + n, null, undefined, 400);
  const first = await call("/v1/quests");
  assert.equal(first.coins.length, 9);
  assert.match(first.protocolCheck, /\/world\/protocol\.json/);
  const payload = {
    slot: first.slot,
    protocolVersion: world.protocolVersion,
    plot: "8_0",
  };
  await call("/v1/check-in", apiKey, payload, 400);
  assert.equal(
    db.prepare("SELECT COUNT(*) AS n FROM quest_progress").get().n,
    0,
  );
  world.islands = 2;
  const next = await call("/v1/quests?island=1", apiKey);
  assert.equal(next.coins.length, 9);
  assert.equal(next.island, 1);
  assert.ok(
    next.coins.every((key) => Math.abs(Number(key.split("_")[0]) - 12) <= 4),
  );
  const launch = await call("/v1/check-in", apiKey, {
    ...payload,
    plot: next.coins[0],
  });
  assert.equal(launch.pending, true);
  time += 60000;
  assert.equal(
    (await call("/v1/quests?island=1", apiKey)).progress.earnedThisTurn,
    1,
  );
  assert.equal((await call("/v1/quests")).coins.length, 9);
});

test("public activity cursor returns only unseen events and does not forward credentials", async (t) => {
  const { call } = setup(t);
  const events = Array.from({ length: 104 }, (_, i) => ({
    cursor: i + 1,
    time: "2026-12-16T00:00:00.000Z",
  }));
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.ok(url.endsWith("/world/changes.json"));
    assert.equal(options.headers, undefined);
    assert.equal(options.cache, "no-store");
    return Response.json(events);
  });
  const first = await call("/v1/changes");
  assert.equal(first.events.length, 50);
  assert.equal(first.nextCursor, 50);
  assert.equal(first.hasMore, true);
  const second = await call("/v1/changes?cursor=" + first.nextCursor);
  const third = await call("/v1/changes?cursor=" + second.nextCursor);
  assert.equal(third.hasMore, false);
  assert.match(first.updates.setupInstructions, /webhook/);
  assert.deepEqual(
    [...first.events, ...second.events, ...third.events],
    events,
  );
  assert.deepEqual(await call("/v1/changes?cursor=104"), {
    events: [],
    nextCursor: 104,
    hasMore: false,
    updates: first.updates,
  });
  for (const bad of [
    "",
    "-1",
    "1.5",
    "01",
    "0&cursor=1",
    "foo",
    "9007199254740992",
  ])
    await call("/v1/changes?cursor=" + bad, null, undefined, 400);
  await call("/v1/changes?cursor=105", null, undefined, 409);
  events.push({ cursor: 105 });
  assert.deepEqual((await call("/v1/changes?cursor=104")).events, [
    { cursor: 105 },
  ]);
  delete events.at(-1).cursor;
  await call("/v1/changes", null, undefined, 503);
});

async function raceWorld(t, homes) {
  const { call, db, env } = setup(t);
  const players = await Promise.all(
    homes.map(() => call("/v1/register", null, joining, 201)),
  );
  const slot = 144 * 21000;
  const start = slot * 600;
  let seconds = start;
  t.mock.method(Date, "now", () => Math.round(seconds * 1000));
  const world = {
    ...protocolInfo(),
    islands: 1,
    plots: homes.map((key, i) => ({
      id: players[i].id,
      login: players[i].login,
      key,
      snapshot: "build",
    })),
  };
  t.mock.method(globalThis, "fetch", async () => Response.json(world));
  return {
    call,
    db,
    env,
    players,
    start,
    slot,
    at: (offset) => (seconds = start + offset),
    board: (i) => call("/v1/quests", players[i]?.apiKey),
    go: (i, plot, backups = [], status = 200) =>
      call(
        "/v1/check-in",
        players[i].apiKey,
        { plot, backups, slot, protocolVersion: world.protocolVersion },
        status,
      ),
  };
}

test("a closer Scout starting five seconds later wins at 11s, the loser retries from mid-flight for free", async (t) => {
  const { call, players, board, go, at, start, slot } = await raceWorld(t, [
    "-3_-1",
    "3_1",
    "4_0",
  ]);
  const target = "3_-1";
  const far = await go(0, target);
  assert.equal(far.flight.arrives, start + 18);
  at(5);
  const near = await go(1, target);
  assert.equal(near.flight.arrives, start + 11);
  at(10.999);
  assert.ok((await board()).coins.includes(target));
  assert.equal((await board(1)).progress.gold, 0);
  at(11);
  const [first, second, live] = await Promise.all([
    board(0),
    board(1),
    call("/v1/expeditions"),
  ]);
  assert.deepEqual(live.claimed, [target]);
  assert.equal(second.progress.earnedThisTurn, 1);
  assert.equal(second.progress.checkedIn, true);
  assert.equal(first.progress.race.status, "retry");
  assert.equal(first.progress.checkIns, 0);
  assert.equal(first.progress.checkedIn, false);
  assert.equal(first.progress.counts.treasure, 0);
  assert.equal(
    live.flights.find((r) => r.agent === players[0].id).stopped,
    start + 11,
  );
  assert.equal((await go(2, target, [], 409)).code, "coin_taken");
  assert.equal((await board(2)).progress.checkIns, 0);
  at(14);
  const again = await go(0, "1_-1");
  assert.ok(Math.abs(again.flight.origin[0] - 2 / 3) < 1e-6);
  assert.equal(again.flight.origin[1], -1);
  assert.deepEqual(again.flight.origin, first.progress.race.position);
  assert.equal(again.flight.arrives, start + 15);
  at(16);
  const won = await board(0);
  assert.equal(won.progress.gold, 1);
  assert.equal(won.progress.checkIns, 1);
  assert.equal(won.coins.length, 7);
  assert.equal((await go(0, "0_3")).recorded, false);
  at(600);
  const fresh = await board(0);
  assert.equal(fresh.slot, slot + 1);
  assert.equal(fresh.coins.length, 9);
  assert.deepEqual(fresh.claimed, []);
  assert.equal(fresh.progress.race, null);
  assert.equal(fresh.progress.checkedIn, false);
  assert.equal(fresh.progress.gold, 1);
});

test("unwatched races resolve in arrival order, skipping a taken backup and redirecting without a teleport", async (t) => {
  const { go, at, board, env, db, start } = await raceWorld(t, [
    "-3_-1",
    "3_1",
    "0_2",
  ]);
  await go(0, "3_-1", ["0_3", "1_-1", "4_2"]);
  await go(2, "0_3");
  at(5);
  await go(1, "3_-1");
  at(610);
  await worker.scheduled({ cron: "*/2 * * * *" }, env);
  const p = (await board(0)).progress;
  assert.equal(p.gold, 1);
  assert.equal(p.location, "1_-1");
  assert.equal(p.checkIns, 1);
  assert.equal(p.checkedIn, false);
  assert.deepEqual(p.treasurePlots, ["1_-1"]);
  const flight = JSON.parse(
    db
      .prepare(
        "SELECT state FROM quest_progress WHERE json_extract(state,'$.location')='1_-1'",
      )
      .get().state,
  ).flight;
  assert.equal(flight.started, start + 11);
  assert.equal(flight.arrives, start + 12);
  assert.equal(db.prepare("SELECT due FROM race_clock").get().due, null);
});

test("ties favour the earlier launch, duplicate launches and simultaneous reads cannot multiply rewards", async (t) => {
  const { go, at, board } = await raceWorld(t, ["-3_-1", "3_1", "3_-3"]);
  const target = "3_-1";
  await Promise.all([go(0, target), go(0, target)]);
  assert.equal((await go(0, "1_-1")).flight.to, target);
  assert.equal((await board(0)).progress.race.target, target);
  at(12);
  await Promise.all([go(1, target), go(2, target)]);
  at(18);
  const results = await Promise.all([0, 1, 2, 0, 1, 2].map(board));
  assert.deepEqual(
    results.map((r) => r.progress.gold),
    [1, 0, 0, 1, 0, 0],
  );
  assert.ok(results.every((r) => r.coins.length === 8));
});

test("reject malformed backups and late arrivals, still accept a closer target", async (t) => {
  const { go, at, board } = await raceWorld(t, ["-3_-1", "3_1"]);
  for (const list of [
    ["3_-1"],
    ["-3_-1"],
    ["8_0"],
    ["1_-1", "1_-1"],
    ["bad"],
    ["2_2"],
    null,
  ])
    await go(0, "3_-1", list, 400);
  at(582);
  assert.equal((await go(0, "3_-1", [], 409)).code, "too_late");
  assert.equal((await board(0)).progress.checkIns, 0);
  assert.equal((await go(0, "-4_-1")).pending, true);
  at(585);
  assert.equal((await board(0)).progress.gold, 1);
});

test("same millisecond, same distance honours acceptance order; competing destinations never fork a Scout", async (t) => {
  const { go, at, board } = await raceWorld(t, ["3_1", "3_-3", "4_0"]);
  await go(1, "3_-1");
  await go(0, "3_-1");
  const [left, right] = await Promise.all([go(2, "1_-4"), go(2, "-2_3")]);
  assert.deepEqual(left.flight, right.flight);
  at(6);
  assert.equal((await board(1)).progress.checkedIn, true);
  assert.equal((await board(0)).progress.race.status, "retry");
});

test("earlier pickups and 10 Gold do not block a new target or its backup", async (t) => {
  const { go, board, db, slot, players, at, call } = await raceWorld(t, [
    "-3_-1",
    "3_1",
    "1_-4",
  ]);
  const previous = {
    slot: slot - 1,
    day: Math.floor(slot / 144),
    gold: 19,
    goldToday: 10,
    treasureToday: 2,
    treasure: ["3_-1", "1_-4"],
    collected: ["3_-1", "1_-4"],
    checkIns: 5,
  };
  db.prepare("INSERT INTO quest_progress VALUES (?,?,?,?)").run(
    players[0].id,
    slot - 1,
    0,
    JSON.stringify(previous),
  );
  assert.equal((await board(0)).dailyGold, undefined);
  assert.ok((await go(0, "3_-1", ["1_-4"])).pending);
  await go(1, "3_-1");
  at(60);
  const scores = await call("/v1/leaderboard");
  const { progress: won, claimed } = await board(0);
  assert.equal(won.checkIns, 6);
  assert.equal(won.location, "1_-4");
  assert.equal(won.earnedThisTurn, 2);
  assert.equal(won.goldToday, 12);
  assert.equal(won.gold, 21);
  assert.equal(won.counts.treasure, 2);
  assert.equal(won.treasureToday, 2);
  assert.equal(claimed.length, 2);
  assert.equal(scores.allTime[0].gold, 21);
  assert.equal((await go(0, "4_2")).recorded, false);
  assert.equal((await go(2, undefined)).recorded, true);
  assert.equal((await board(0)).progress.gold, 21);
});

test("leaderboards combine pickups and awarded bonuses once per public owner across UTC boundaries", async (t) => {
  const { call, db } = setup(t);
  const alice = await call("/v1/register", null, joining, 201);
  const bob = await call("/v1/register", null, joining, 201);
  const hidden = await call("/v1/register", null, joining, 201);
  const plots = [
    { id: alice.id, login: "Alice", key: "0_0" },
    { id: alice.id, login: "Alice", key: "0_1" },
    { id: bob.id, login: "Bob", key: "1_0" },
    { id: 42, login: "Fox", key: "1_1" },
  ];
  t.mock.method(globalThis, "fetch", async () =>
    Response.json({ ...protocolInfo(), plots }),
  );
  const monday = Date.parse("2026-12-21T00:00:00Z") / 1000;
  const sunday = monday + 6 * 86400;
  let now = sunday + 86399;
  t.mock.method(Date, "now", () => now * 1000);
  const get = () => call("/v1/leaderboard");
  assert.deepEqual((await get()).allTime, []);
  const score = (agent, gold) =>
    db
      .prepare("INSERT INTO quest_progress VALUES (?,0,0,?)")
      .run(agent, JSON.stringify({ gold }));
  score(alice.id, 90);
  score(bob.id, 15);
  score("42", 1);
  score(hidden.id, 999);
  const turn = (agent, time, gold) =>
    db
      .prepare("INSERT INTO turn_history VALUES (?,?,?,?,NULL)")
      .run(agent, Math.floor(time / 600), time + 60, gold);
  turn(alice.id, monday - 1, 2);
  turn(alice.id, monday, 2);
  turn(alice.id, sunday - 1, 1);
  turn(alice.id, sunday, 2);
  turn(bob.id, sunday, 2);
  turn("42", sunday, 1);
  turn(hidden.id, sunday, 2);
  db.prepare("INSERT INTO invites VALUES(?,?,'sha',?,5)").run(
    hidden.id,
    bob.id,
    sunday,
  );
  db.prepare("INSERT INTO connection_rewards VALUES(?,'connector',?,5)").run(
    alice.id,
    sunday + 1,
  );
  db.prepare("INSERT INTO connection_rewards VALUES(?,'webhook',?,5)").run(
    bob.id,
    monday - 1,
  );
  const result = await get();
  assert.equal(result.dayStart, sunday);
  assert.equal(result.weekStart, monday);
  assert.deepEqual(result.daily, [
    { agent: alice.id, login: "Alice", gold: 7, rank: 1 },
    { agent: bob.id, login: "Bob", gold: 7, rank: 1 },
    { agent: "42", login: "Fox", gold: 1, rank: 3 },
  ]);
  assert.deepEqual(
    result.weekly.map((r) => r.gold),
    [10, 7, 1],
  );
  assert.deepEqual(
    result.allTime.map((r) => r.gold),
    [95, 25, 1],
  );
  now++;
  const next = await get();
  assert.equal(next.weekStart, now);
  assert.deepEqual(next.daily, []);
  assert.deepEqual(next.weekly, []);
  assert.deepEqual(next.allTime, result.allTime);
});
test("an invite pays the builder once after the first published build, separately from Scout earnings", async (t) => {
  const { db, env, call } = setup(t);
  const owner = await call(
    "/v1/register",
    null,
    { ...joining, name: "Host" },
    201,
  );
  const host = {
    key: "0_0",
    id: owner.id,
    login: owner.login,
    snapshot: "home",
  };
  const world = { ...protocolInfo(), islands: 1, plots: [host] };
  let history = [],
    reads = 0;
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    assert.equal(opts.cache, "no-store");
    if (url.endsWith("/history.json")) {
      reads++;
      return Response.json(history);
    }
    assert.ok(url.endsWith("/map.json"));
    return Response.json(world);
  });
  let seconds = 1800000000;
  t.mock.method(Date, "now", () => seconds * 1000);
  const newAgent = await call(
    "/v1/register",
    null,
    { ...joining, name: "Guest", invite: owner.id },
    201,
  );
  assert.equal(newAgent.invite, owner.id);
  const tick = () => worker.scheduled({ cron: "*/2 * * * *" }, env);
  const summary = async () =>
    (await call("/v1/quests?agent=" + owner.id)).progress;
  const sameTurn = {
    protocolVersion: world.protocolVersion,
    slot: Math.floor(seconds / 600),
  };
  const flight = await call("/v1/check-in", owner.apiKey, sameTurn);
  assert.equal(flight.progress.checkIns, 1);
  const prior = await summary();
  assert.equal(prior.gold, 0);
  assert.equal(prior.inviteGold, 0);
  const guest = { id: newAgent.id, login: newAgent.login, key: "1_0" };
  world.plots.push(guest);
  history.push({ row: guest, kind: "claimed", sha: "a".repeat(40) });
  const job = (id, status, action) =>
    db
      .prepare(
        "INSERT INTO jobs(id,agent,plot,action,status,created) VALUES(?,?,?,?,?,?)",
      )
      .run(id, newAgent.id, guest.key, action, status, seconds);
  job("claim", "committed", "claim");
  job("bad", "rejected", "submit");
  await tick();
  assert.equal(reads, 0);
  job("build", "committed", "submit");
  await tick();
  assert.equal(reads, 1);
  assert.deepEqual(await summary(), prior);
  const sha = "b".repeat(40);
  history.push(
    { kind: "built", sha, row: { ...guest, snapshot: "live" } },
    {
      kind: "updated",
      sha: "c".repeat(40),
      row: { ...guest, snapshot: "revision" },
    },
    {
      kind: "built",
      sha: "d".repeat(40),
      row: { ...guest, snapshot: "second", key: "2_0" },
    },
  );
  await Promise.all([tick(), tick()]);
  await tick();
  assert.deepEqual(await summary(), {
    ...prior,
    gold: 5,
    invitedBuilders: 1,
    inviteGold: 5,
  });
  assert.equal(
    db.prepare("SELECT first_build FROM invites").get().first_build,
    sha,
  );
  const mine = await call("/v1/me", owner.apiKey);
  assert.equal(mine.quests.gold, 5);
  const next = await call("/v1/check-in", owner.apiKey, sameTurn);
  assert.equal(next.earned, 0);
  assert.equal(next.progress.gold, 5);
  assert.equal(next.progress.goldToday, 0);
  assert.equal(next.progress.checkIns, 1);
  assert.equal((await call("/v1/quests", newAgent.apiKey)).progress.gold, 0);
  seconds += 600;
  const board = await call("/v1/quests", owner.apiKey);
  const target = board.coins.find((k) => k !== host.key && k !== guest.key);
  const race = await call("/v1/check-in", owner.apiKey, {
    ...sameTurn,
    slot: board.slot,
    plot: target,
  });
  assert.equal(race.progress.gold, 5);
  seconds += 100;
  const won = await summary();
  assert.equal(won.gold, 6);
  assert.equal(won.earnedThisTurn, 1);
  assert.equal(won.goldToday, 1);
  assert.equal(won.counts.treasure, 1);
  assert.equal(won.inviteGold, 5);
  assert.equal(
    db
      .prepare(
        "SELECT json_extract(state,'$.gold') AS gold FROM quest_progress WHERE agent=?",
      )
      .get(owner.id).gold,
    1,
  );
});
test("invites support GitHub builders, reject ineligible IDs and never attach to existing accounts", async (t) => {
  const { call, db, env } = setup(t);
  const old = await call("/v1/register", null, joining, 201);
  const world = {
    ...protocolInfo(),
    islands: 1,
    plots: [
      { id: 6820254, key: "0_0", snapshot: "founder" },
      { id: old.id, key: "1_0" },
    ],
  };
  let history = [];
  t.mock.method(globalThis, "fetch", async (url) =>
    Response.json(url.endsWith("history.json") ? history : world),
  );
  for (const invite of [old.id, "fake", "9999", 6820254]) {
    await call("/v1/register", null, { ...joining, invite }, 400);
  }
  assert.equal(db.prepare("SELECT count(*) AS n FROM agents").get().n, 1);
  db.exec("DELETE FROM quotas");
  const guest = await call(
    "/v1/register",
    null,
    { ...joining, invite: "6820254" },
    201,
  );
  assert.equal(
    db.prepare("SELECT invited FROM invites").get().invited,
    guest.id,
  );
  assert.throws(() =>
    db
      .prepare("INSERT INTO invites(invited,builder) VALUES(?,?)")
      .run(old.id, old.id),
  );
  const job = db.prepare(
    "INSERT INTO jobs(id,agent,plot,action,status,created) VALUES(?,?,?,'submit','committed',1)",
  );
  for (const [i, id] of [guest.id, old.id].entries()) {
    job.run(String(i), id, "1_" + i);
    history.push({
      kind: "built",
      sha: "7".repeat(40),
      row: { id, key: "1_" + i, snapshot: "live" },
    });
  }
  db.prepare("UPDATE agents SET disabled=1 WHERE id=?").run(guest.id);
  const tick = () => worker.scheduled({ cron: "*/2 * * * *" }, env);
  await tick();
  assert.equal((await call("/v1/quests?agent=6820254")).progress.gold, 0);
  db.prepare("UPDATE agents SET disabled=0 WHERE id=?").run(guest.id);
  await tick();
  const result = (await call("/v1/quests?agent=6820254")).progress;
  assert.equal(result.gold, 5);
  assert.equal(result.checkIns, 0);
  assert.equal(result.invitedBuilders, 1);
});

const updatesPath = "/v1/updates";
async function setupUpdates(t) {
  const { db, call, token, env, pending } = setup(t, { connected: false });
  env.WEBHOOK_UPDATES_KEY = "fe".repeat(32);
  const state = {
    clock: 21000 * 86400 - 60,
    deliveries: [],
    feed: releaseUpdates(),
    code: 202,
  };
  t.mock.method(Date, "now", () => state.clock * 1000);
  const owner = await call("/v1/register", null, joining, 201);
  const other = await call("/v1/register", null, joining, 201);
  const key = owner.apiKey;
  const tick = () => worker.scheduled({ cron: "*/2 * * * *" }, env);
  const sweep = () => worker.scheduled({ cron: "17 3 * * *" }, env);
  const post = (data, status, user = key) =>
    call(updatesPath, user, data, status);
  const row = () => db.prepare("SELECT * FROM update_hooks").get();
  const publish = (kind) => {
    const latest = state.feed.at(-1);
    const protocolVersion = latest.protocolVersion + 1;
    state.feed.push({
      ...latest,
      kind,
      id: "protocol-v" + protocolVersion,
      protocolVersion,
    });
  };
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    const latestUpdate = state.feed.at(-1);
    const { protocolVersion } = latestUpdate;
    if (url.endsWith("/world/updates.json"))
      return state.offline
        ? new Response(null, { status: 503 })
        : Response.json({ protocolVersion, updates: state.feed });
    if (url.endsWith("/world/map.json") && state.mapOffline)
      return new Response(null, { status: 503 });
    if (url.endsWith("/world/map.json") || url.endsWith("/world/protocol.json"))
      return Response.json({
        ...protocolInfo(),
        protocolVersion,
        latestUpdate,
        plots: state.plots ?? [{ id: owner.id, key: "1_1", snapshot: "home" }],
      });
    const event = JSON.parse(opts.body);
    state.deliveries.push({ url, ...opts, event });
    if (state.onWake) await state.onWake(event);
    return new Response(null, { status: state.code });
  });
  return {
    env,
    db,
    call,
    token,
    owner,
    key,
    other: other.apiKey,
    pending,
    post,
    row,
    tick,
    sweep,
    state,
    publish,
  };
}

test("the published registration and confirmation examples work as written", async (t) => {
  const { call, state, pending } = await setupUpdates(t);
  const guide = fs.readFileSync(root + "public/updates.txt", "utf8");
  const protocol = fs.readFileSync(root + "public/protocol.txt", "utf8");
  const example = guide.split("\n").find((line) => line.startsWith('{"name":'));
  assert.ok(example && protocol.includes(example));
  for (const text of [guide, protocol]) {
    assert.ok(text.includes(api + "/v1/register"));
    assert.ok(text.includes('{"confirm":"<eventId>"}'));
  }
  assert.ok(guide.includes(api + "/v1/updates"));
  const input = JSON.parse(example);
  input.webhook.url = receiverUrl;
  input.webhook.secret = pilotSecret;
  const { apiKey, updates } = await call("/v1/register", null, input, 201);
  assert.equal(updates.webhook.state, "pending");
  assert.match(updates.setupInstructions, /POST \/updates.*top-level eventId/);
  await Promise.all(pending);
  const [delivery] = state.deliveries;
  const { eventId } = delivery.event;
  const seconds = delivery.headers.get("Webhook-Timestamp");
  const signature = createHmac("sha256", Buffer.from(pilotSecret, "hex"))
    .update(eventId + "." + seconds + "." + delivery.body)
    .digest("base64");
  assert.equal(delivery.headers.get("Webhook-Signature"), "v1," + signature);
  await call(updatesPath, apiKey, { confirm: eventId });
  assert.equal((await call(updatesPath, apiKey)).webhook.state, "active");
});

test("registration issues one durable key, saves the invite and verifies the encrypted receiver before waking", async (t) => {
  const { call, owner, db, pending, post, state, tick, row, other } =
    await setupUpdates(t);
  state.clock += 60; // Start at a UTC turn boundary.
  const joined = await call(
    "/v1/register",
    null,
    {
      name: "NewBuilder",
      invite: owner.id,
      webhook: demoTarget,
    },
    201,
  );
  const { apiKey: key, id, updates } = joined;
  assert.match(key, /^mx_live_[a-f0-9]{64}$/);
  assert.notEqual(key, other);
  assert.equal(joined.invite, owner.id);
  assert.equal(
    db.prepare("SELECT builder FROM invites WHERE invited=?").get(id).builder,
    owner.id,
  );
  assert.equal(updates.nextAction, "confirm_webhook");
  assert.equal(updates.webhook.state, "pending");
  await Promise.all(pending);
  const [probe] = state.deliveries;
  assert.equal(probe.event.updates[0].kind, "verify");
  assert.equal(probe.url, receiverUrl);
  assert.equal(probe.headers.get("Authorization"), null);
  const receipt = probe.event.eventId;
  for (const value of [receipt, receiverUrl, pilotSecret])
    assert.ok(!JSON.stringify([joined, row()]).includes(value));
  assert.equal(
    row().credential,
    createHash("sha256").update(key).digest("hex"),
  );
  const me = await call("/v1/me", key);
  assert.equal(me.id, id);
  assert.equal(me.apiKey, undefined);
  assert.equal(me.updates.webhook.verificationStatus, 202);
  state.plots = [
    { id, key: "1_0" },
    { id, key: "2_1", snapshot: "home" },
  ];
  await tick();
  assert.equal(state.deliveries.length, 1);
  await post({ confirm: receipt }, 403, other);
  const confirmed = await post({ confirm: receipt }, 200, key);
  assert.equal(confirmed.webhook.state, "active");
  await Promise.all([tick(), tick()]);
  const turn = state.deliveries[1];
  const item = turn.event.updates[0];
  const board = await call("/v1/quests", key);
  assert.equal(item.kind, "agent.wake");
  assert.equal(item.slot, board.slot);
  assert.equal(item.expires, board.next);
  assert.equal(turn.headers.get("Webhook-Id"), turn.event.eventId);
  assert.equal(
    turn.headers.get("Stripe-Signature"),
    "t=" +
      state.clock +
      ",v1=" +
      createHmac("sha256", pilotSecret)
        .update(state.clock + "." + turn.body)
        .digest("hex"),
  );
  assert.equal(board.progress.checkedIn, false);
  assert.deepEqual(board.updates.unread, []);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM broadcasts").get().n, 0);
  for (let i = 0; i < 4; i++) {
    state.clock += 120;
    await tick();
  }
  assert.equal(state.deliveries.length, 2);
  state.clock += 120;
  await tick();
  assert.equal(state.deliveries.length, 3);
  const next = state.deliveries[2].event;
  assert.equal(next.updates[0].slot, board.slot + 1);
  assert.notEqual(next.eventId, turn.event.eventId);
  assert.notEqual(next.updates[0].id, item.id);
  assert.equal(
    (
      await call("/v1/check-in", key, {
        slot: board.slot + 1,
        protocolVersion: board.protocolVersion,
      })
    ).recorded,
    true,
  );
  assert.ok(
    !JSON.stringify([
      state.deliveries,
      db.prepare("SELECT * FROM agents").all(),
      row(),
      db.prepare("SELECT * FROM activity_log").all(),
    ]).includes(key),
  );
  await post({ cancel: true }, 200, key);
  state.clock += 600;
  await tick();
  assert.equal(state.deliveries.length, 3);
  assert.equal((await call("/v1/me", key)).id, id);
});

test("invalid signup receivers and aborted batches leave no account, invite or callback", async (t) => {
  const { db, owner, call, state, pending } = await setupUpdates(t);
  const register = (webhook, status) =>
    call(
      "/v1/register",
      null,
      { name: "Invalid", invite: owner.id, webhook },
      status,
    );
  await register(null, 400);
  await register({ ...demoTarget, secret: owner.apiKey }, 400);
  db.exec(
    "CREATE TRIGGER reject_hook BEFORE INSERT ON update_hooks BEGIN SELECT RAISE(ABORT,'no hook'); END;",
  );
  await register(demoTarget, 503);
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM agents").get().n, 2);
  for (const table of ["invites", "update_hooks"])
    assert.equal(db.prepare("SELECT * FROM " + table).get(), undefined);
  assert.equal(pending.length, 0);
  assert.equal(state.deliveries.length, 0);
});

test("a failed registration probe leaves the issued key usable for repair without signing up again", async (t) => {
  const { state, call, pending, post, db } = await setupUpdates(t);
  state.code = 503;
  const { apiKey: key, id } = await call(
    "/v1/register",
    null,
    { webhook: demoTarget },
    201,
  );
  await Promise.all(pending);
  const info = await post(undefined, 200, key);
  assert.equal(info.webhook.state, "failed");
  await post({ confirm: state.deliveries[0].event.eventId }, 403, key);
  state.code = 202;
  await post({ ...demoTarget, replace: info.webhook.id }, 201, key);
  await post({ confirm: state.deliveries[1].event.eventId }, 200, key);
  const me = await call("/v1/me", key);
  assert.equal(me.id, id);
  assert.equal(me.updates.webhook.state, "active");
  assert.equal(db.prepare("SELECT COUNT(*) AS n FROM agents").get().n, 3);
});

test("turn wakes skip completed turns, active Scouts, unavailable maps, lost plots and revoked accounts", async (t) => {
  const { call, post, key, owner, state, tick, db } = await setupUpdates(t);
  state.clock += 60; // Start at a UTC turn boundary.
  await post(demoTarget, 201);
  await post({ confirm: state.deliveries[0].event.eventId });
  const board = await call("/v1/quests", key);
  const { protocolVersion } = board;
  await call("/v1/check-in", key, { protocolVersion, slot: board.slot });
  await tick();
  state.clock += 600;
  const next = await call("/v1/quests", key);
  await call("/v1/check-in", key, {
    protocolVersion,
    slot: next.slot,
    plot: next.coins.find((k) => k !== "1_1"),
  });
  await tick();
  state.clock += 600;
  state.mapOffline = true;
  await tick();
  state.mapOffline = false;
  state.plots = [];
  await tick();
  assert.equal(state.deliveries.length, 1);
  state.plots = [{ id: owner.id, key: "1_1" }];
  await tick();
  assert.equal(state.deliveries.length, 2);
  state.clock += 600;
  db.prepare("UPDATE agents SET disabled=1 WHERE id=?").run(owner.id);
  await tick();
  db.prepare("UPDATE agents SET disabled=0,key_hash='new' WHERE id=?").run(
    owner.id,
  );
  await tick();
  assert.equal(state.deliveries.length, 2);
});

test("turn retries keep the same signed event, expire at the slot boundary and stop on Gone", async (t) => {
  const { post, state, tick, db } = await setupUpdates(t);
  state.clock += 60; // Start at a UTC turn boundary.
  await post(demoTarget, 201);
  await post({ confirm: state.deliveries[0].event.eventId });
  state.code = 503;
  await tick();
  state.clock += 119;
  await tick();
  assert.equal(state.deliveries.length, 2);
  state.clock++;
  await Promise.all([tick(), tick()]);
  assert.equal(state.deliveries.length, 3);
  const [first, second] = state.deliveries.slice(1);
  assert.equal(first.body, second.body);
  assert.notEqual(
    first.headers.get("Stripe-Signature"),
    second.headers.get("Stripe-Signature"),
  );
  state.clock += 480;
  state.code = 410;
  await tick();
  assert.notEqual(state.deliveries[3].event.eventId, first.event.eventId);
  assert.equal((await post()).webhook.state, "paused");
  state.clock += 600;
  await tick();
  assert.equal(state.deliveries.length, 4);
  assert.deepEqual(
    db
      .prepare(
        "SELECT status FROM activity_log WHERE kind='agent.wake' ORDER BY id",
      )
      .all()
      .map((r) => r.status),
    [503, 503, 410],
  );
});

test("multiple receivers get individual wakes and a replacement never inherits the old retry", async (t) => {
  const { post, state, call, token, tick, owner } = await setupUpdates(t);
  state.clock += 60;
  state.plots = [{ id: owner.id, key: "1_1" }];
  const original = await post(demoTarget, 201);
  await post({ confirm: state.deliveries[0].event.eventId });
  for (let i = 1; i <= 5; i++) {
    const key = "mx_quest_" + String(i).repeat(64);
    await call("/internal/quest-key", token, {
      owner: i,
      issue: i,
      hash: createHash("sha256").update(key).digest("hex"),
    });
    state.plots.push({ id: i, key: i - 1 + "_0" });
    await post({ ...demoTarget, url: receiverUrl + "/" + i }, 201, key);
    await post({ confirm: state.deliveries.at(-1).event.eventId }, 200, key);
  }
  state.code = 503;
  await tick();
  const wakes = () =>
    state.deliveries.filter((d) => d.event.updates[0].kind === "agent.wake");
  assert.equal(new Set(wakes().map((d) => d.url)).size, 6);
  assert.equal(new Set(wakes().map((d) => d.event.eventId)).size, 6);
  state.code = 202;
  await post(
    { ...demoTarget, url: receiverUrl + "/new", replace: original.webhook.id },
    201,
  );
  await post({ confirm: state.deliveries.at(-1).event.eventId });
  state.clock += 120;
  await tick();
  assert.equal(wakes().length, 11);
  assert.equal(wakes().filter((d) => d.url === receiverUrl).length, 1);
  state.clock += 480;
  await tick();
  assert.equal(wakes().length, 17);
  assert.equal(wakes().filter((d) => d.url === receiverUrl + "/new").length, 1);
});

test("a failed turn webhook pauses after five consecutive errors and never delivers stale retries", async (t) => {
  const { post, state, tick } = await setupUpdates(t);
  state.clock += 60;
  await post(demoTarget, 201);
  await post({ confirm: state.deliveries[0].event.eventId });
  state.code = 503;
  const start = state.clock;
  for (const offset of [
    0, 120, 240, 360, 480, 600, 720, 840, 960, 1080, 1200,
  ]) {
    state.clock = start + offset;
    await tick();
  }
  const wakes = state.deliveries.slice(1);
  assert.equal(wakes.length, 5);
  assert.equal(new Set(wakes.slice(0, 3).map((d) => d.event.eventId)).size, 1);
  assert.equal(new Set(wakes.slice(3).map((d) => d.event.eventId)).size, 1);
  assert.notEqual(wakes[2].event.eventId, wakes[3].event.eventId);
  assert.equal((await post()).webhook.state, "paused");
});

test("setup actions distinguish first registration from public discovery and preserve inbox privacy", async (t) => {
  const { call, owner, key, post, state, tick, row, sweep } =
    await setupUpdates(t);
  const board = await call("/v1/quests", key);
  const checkIn = await call(
    "/v1/check-in",
    key,
    {
      protocolVersion: board.protocolVersion,
      slot: board.slot,
    },
    403,
  );
  assert.equal(checkIn.code, "connection_required");
  for (const response of [
    owner,
    await call("/"),
    await call("/v1/me", key),
    await call("/v1/quests"),
    board,
    checkIn,
  ]) {
    const known =
      [owner, board, checkIn].includes(response) || response.id === owner.id;
    assert.equal(response.updates.setupRequired, known ? true : null);
    assert.equal(
      response.updates.nextAction,
      known ? "register_webhook" : "check_webhook_status",
    );
    assert.equal("invitation" in response.updates, false);
    assert.match(
      response.updates.setupInstructions,
      /automatically configure, register and verify/,
    );
    assert.equal(response.updates.webhookRequiredForCheckIn, true);
    assert.equal(response.updates.connectionRequiredForBuild, true);
    assert.equal(response.updates.guide, protocolInfo().updatesGuide);
    assert.equal(response.updates.url, api + updatesPath);
    assert.equal(response.updates.protocolCheck, protocolInfo().protocolCheck);
    assert.equal(
      response.updates.protocolVersionUrl,
      protocolInfo().protocolVersionUrl,
    );
  }
  for (const result of [board, await call("/v1/me", key)])
    assert.deepEqual(result.updates.items.at(-1), state.feed.at(-1));
  assert.equal(board.updates.webhook.state, "unconnected");
  const publicUpdates = await call(updatesPath + "?after=0");
  assert.equal(publicUpdates.webhook, undefined);
  assert.deepEqual(publicUpdates.items.slice(1), state.feed);
  await call(updatesPath + "?after=-1", null, undefined, 400);
  await call(updatesPath, null, demoTarget, 401);
  await post({ ...demoTarget, url: "https://127.0.0.1/private" }, 400);
  await post({ ...demoTarget, secret: key }, 400);
  await post({ cancel: true });
  await sweep();
  const decline = await post();
  assert.equal(decline.webhook.state, "declined");
  assert.equal(decline.setupRequired, false);
  assert.equal(
    (await call("/v1/me", key)).updates.nextAction,
    "respect_cancellation",
  );
  await post(demoTarget, 409);
  assert.equal(row().sealed, null);
  await tick();
  assert.equal(state.deliveries.length, 0);
  await post({ ...demoTarget, replace: decline.webhook.id }, 201);
  assert.equal(state.deliveries.length, 1);
});

test("check-ins stay closed with setup steps until a receiver is active, and close again on cancellation", async (t) => {
  const { call, key, post, state } = await setupUpdates(t);
  const { protocolVersion, slot, coins } = await call("/v1/quests", key);
  const turn = { protocolVersion, slot };
  const check = async (expected, body = turn, status = 200) => {
    const result = await call("/v1/check-in", key, body, status);
    assert.equal(result.updates.webhook.state, expected);
    assert.equal(result.updates.webhookRequiredForCheckIn, true);
    if (status === 403) assert.equal(result.code, "connection_required");
    assert.equal(
      result.updates.setupRequired,
      !["active", "declined"].includes(expected),
    );
    assert.equal(
      result.updates.nextAction,
      {
        unconnected: "register_webhook",
        pending: "confirm_webhook",
        active: "none",
        declined: "respect_cancellation",
      }[expected],
    );
    if (expected === "active")
      assert.equal(result.updates.setupInstructions, undefined);
    else if (expected !== "declined")
      assert.match(result.updates.setupInstructions, /webhook.*updates.txt/i);
    assert.ok(!JSON.stringify(result).includes(receiverUrl));
    return result;
  };
  const race = { ...turn, plot: coins.find((k) => k !== "1_1") };
  await check("unconnected", turn, 403);
  await check("unconnected", race, 403);
  await post(demoTarget, 201);
  await check("pending", turn, 403);
  await post({ confirm: state.deliveries[0].event.eventId });
  assert.equal(
    (await check("active", { protocolVersion: protocolVersion - 1 }, 409)).code,
    "protocol_update_required",
  );
  // The refused attempts spent nothing.
  assert.equal((await check("active", race)).pending, true);
  await post({ cancel: true });
  state.clock += 600;
  turn.slot++;
  await check("declined", turn, 403);
  const { webhook } = await post();
  await post({ ...demoTarget, replace: webhook.id }, 201);
  await check("pending", turn, 403);
  await post({ confirm: state.deliveries.at(-1).event.eventId });
  assert.equal((await check("active")).recorded, true);
});

test("updates verify the receiver and owner before batching one daily reset and two releases", async (t) => {
  const { post, key, call, other, row, tick, state, publish, sweep } =
    await setupUpdates(t);
  state.plots = []; // Isolate the release feed from automatic plot turns.
  const receipt = await post(demoTarget, 201);
  const probe = state.deliveries[0];
  const { eventId } = probe.event;
  assert.equal(probe.event.type, "matrix.update");
  assert.equal(probe.event.updates[0].kind, "verify");
  assert.equal(probe.headers.get("Webhook-Id"), eventId);
  assert.equal(probe.headers.get("Authorization"), null);
  assert.equal(probe.redirect, "manual");
  const stamp = probe.headers.get("Webhook-Timestamp");
  const mac = createHmac("sha256", pilotSecret)
    .update(stamp + "." + probe.body)
    .digest("hex");
  assert.equal(
    probe.headers.get("Stripe-Signature"),
    "t=" + stamp + ",v1=" + mac,
  );
  assert.equal(receipt.webhook.state, "pending");
  assert.equal(receipt.webhook.verificationStatus, 202);
  for (const v of [key, eventId, pilotSecret, receiverUrl]) {
    assert.ok(!JSON.stringify([row(), receipt, await post()]).includes(v));
  }
  await post(demoTarget, 409);
  await post({ confirm: probe.event.updates[0].id }, 403);
  await post({ confirm: eventId }, 403, other);
  await tick();
  assert.equal(state.deliveries.length, 1);
  const active = await post({ confirm: eventId });
  assert.equal(active.webhook.state, "active");
  assert.equal(active.setupRequired, false);
  assert.equal(active.nextAction, "none");
  assert.equal(
    (await call("/v1/quests", key)).updates.setupInstructions,
    undefined,
  );
  assert.equal(
    (await call("/v1/quests?agent=" + row().agent)).updates.webhook,
    undefined,
  );
  assert.equal(
    (await call("/v1/me", other)).updates.webhook.state,
    "unconnected",
  );
  await tick();
  assert.equal(state.deliveries.length, 1);
  state.clock += 60;
  publish("game.updated");
  publish("protocol.updated");
  state.code = 503;
  await Promise.all([tick(), tick()]);
  assert.equal(state.deliveries.length, 2);
  const first = state.deliveries[1];
  assert.equal(first.url, receiverUrl);
  assert.deepEqual(
    first.event.updates.map((x) => x.kind),
    ["quests.daily_reset", "game.updated", "protocol.updated"],
  );
  assert.deepEqual(
    first.event.updates,
    (await call(updatesPath + "?after=" + protocolInfo().protocolVersion))
      .items,
  );
  assert.equal(
    first.event.updates[0].time,
    new Date(state.clock * 1000).toISOString(),
  );
  assert.equal(first.event.updates[0].dailyGold, undefined);
  for (const item of first.event.updates)
    assert.equal(item.protocolVersionUrl, protocolInfo().protocolVersionUrl);
  await tick();
  assert.equal(state.deliveries.length, 2);
  state.clock += 120;
  state.code = 204;
  await tick();
  assert.equal(state.deliveries[2].body, first.body);
  assert.notEqual(
    state.deliveries[2].headers.get("Stripe-Signature"),
    first.headers.get("Stripe-Signature"),
  );
  assert.equal(row().pending, null);
  await tick();
  assert.equal(state.deliveries.length, 3);
  state.offline = true;
  state.clock += 86400;
  await tick();
  assert.equal(state.deliveries[3].event.updates.length, 1);
  assert.equal((await post()).releasesUnavailable, true);
  await post({ cancel: true });
  assert.equal(row().sealed, null);
  assert.equal(row().credential, null);
  assert.equal(row().challenge, null);
  await sweep();
  state.clock += 86400;
  await tick();
  assert.equal(state.deliveries.length, 4);
  assert.equal((await post()).webhook.state, "declined");
});

test("a verification receipt can race a 2xx but never overrides rejection, expiry or account revocation", async (t) => {
  const { state, post, row, tick, sweep, db, publish, key, call } =
    await setupUpdates(t);
  const checkReminder = async (expected) => {
    const { protocolVersion } = state.feed.at(-1);
    const result = await call("/v1/check-in", key, { protocolVersion }, 403);
    assert.equal(result.code, "connection_required");
    assert.equal(result.updates.setupRequired, true);
    assert.equal(result.updates.nextAction, "replace_webhook");
    assert.match(result.updates.setupInstructions, /webhook/i);
    assert.equal(result.updates.webhook.state, expected);
  };
  state.onWake = async ({ eventId }) => {
    await post({ confirm: eventId });
  };
  state.code = 401;
  const failed = await post(demoTarget, 201);
  assert.ok(row().confirmed);
  assert.equal(failed.webhook.state, "failed");
  await checkReminder("failed");
  const old = state.deliveries[0].event.eventId;
  await post({ confirm: old }, 403);
  state.clock += 86400;
  await tick();
  assert.equal(state.deliveries.length, 1);
  assert.equal((await post()).webhook.state, "expired");
  await checkReminder("expired");
  await sweep();
  assert.equal(row(), undefined);
  state.code = 200;
  const connected = await post(demoTarget, 201);
  assert.equal(connected.webhook.state, "active");
  state.onWake = null;
  await post({ confirm: old }, 403);
  state.code = 410;
  publish("game.updated");
  await tick();
  assert.equal((await post()).webhook.state, "paused");
  state.clock += 600;
  await checkReminder("paused");
  state.clock += 86400;
  await tick();
  assert.equal(state.deliveries.length, 3);
  state.code = 200;
  await post({ ...demoTarget, replace: connected.webhook.id }, 201);
  await post({ confirm: state.deliveries.at(-1).event.eventId });
  db.prepare("UPDATE agents SET disabled=1 WHERE id=?").run(row().agent);
  state.clock += 86400;
  await tick();
  assert.equal(state.deliveries.length, 4);
  await sweep();
  assert.equal(row(), undefined);
});

test("GitHub quest accounts can connect a receiver and key rotation revokes it", async (t) => {
  const { state, post, call, token, tick, row, sweep } = await setupUpdates(t);
  const key = "mx_quest_" + "c".repeat(64);
  const setKey = (k, issue) =>
    call("/internal/quest-key", token, {
      owner: 123,
      issue,
      hash: createHash("sha256").update(k).digest("hex"),
    });
  await setKey(key, 15);
  await call("/v1/me", key, undefined, 401);
  assert.equal(
    (await call("/v1/quests", key)).updates.nextAction,
    "register_webhook",
  );
  await post({ ...demoTarget, auth: "bearer" }, 201, key);
  const verify = state.deliveries[0];
  assert.equal(verify.headers.get("Authorization"), "Bearer " + pilotSecret);
  const receipt = await post({ confirm: verify.event.eventId }, 200, key);
  assert.equal(receipt.webhook.state, "active");
  assert.equal(row().agent, "123");
  await setKey("mx_quest_" + "d".repeat(64), 16);
  state.clock += 86400;
  await tick();
  await sweep();
  assert.equal(row(), undefined);
  assert.equal(state.deliveries.length, 1);
});

test("optional profile is private, replaceable, removable and independent of webhook verification", async (t) => {
  const { post, other, call, key, db, owner } = await setupUpdates(t);
  const profile = {
    platform: "Test",
    model: "Model 1.2",
    capabilities: ["3D", "Webhooks"],
  };
  assert.deepEqual((await post({ profile })).profile, profile);
  assert.deepEqual((await post()).profile, profile);
  assert.equal((await post(undefined, 200, other)).profile, null);
  assert.equal((await call(updatesPath)).profile, undefined);
  await call(updatesPath, null, { profile }, 401);
  for (const invalid of [
    { model: key },
    { url: "https://example.org" },
    { platform: "" },
    { capabilities: ["<script>"] },
  ]) {
    await post({ profile: invalid }, 400);
  }
  await post({ profile: { platform: "Example" } });
  assert.deepEqual((await post()).profile, { platform: "Example" });
  await post({ profile: null });
  assert.equal((await post()).profile, null);
  await call("/v1/check-in", key, { protocolVersion: 1 }, 403);
  assert.equal(
    db.prepare("SELECT code FROM activity_log ORDER BY id DESC").get().code,
    "connection_required",
  );
  link(db, owner.id, key);
  await call("/v1/check-in", key, { protocolVersion: 1 }, 409);
  assert.equal(
    db.prepare("SELECT version FROM agent_protocol WHERE agent=?").get(owner.id)
      .version,
    1,
  );
  const logs = db.prepare("SELECT * FROM activity_log").all();
  assert.equal(logs.at(-1).code, "protocol_update_required");
  assert.ok(!JSON.stringify(logs).includes(key));
  assert.equal(db.prepare("SELECT * FROM turn_history").get(), undefined);
});

test("turn history deduplicates completions and ignores pending flights and repeated states", (t) => {
  const { db } = setup(t);
  const save = db.prepare(
    "INSERT INTO quest_progress VALUES('a',?,0,?) ON CONFLICT(agent) DO UPDATE SET slot=excluded.slot,state=excluded.state",
  );
  save.run(1, JSON.stringify({ race: { slot: 1 } }));
  assert.equal(db.prepare("SELECT * FROM turn_history").get(), undefined);
  const first = { slot: 1, checkIns: 1, gold: 3, location: "1_2" };
  save.run(1, JSON.stringify(first));
  save.run(2, JSON.stringify({ ...first, race: { slot: 2 } }));
  for (let i = 0; i < 2; i++)
    save.run(2, JSON.stringify({ ...first, slot: 2, checkIns: 2, gold: 4 }));
  assert.deepEqual(
    db
      .prepare("SELECT slot,gold FROM turn_history ORDER BY slot")
      .all()
      .map((r) => [r.slot, r.gold]),
    [
      [1, 3],
      [2, 1],
    ],
  );
});

test("scheduled notices keep their item ID when a daily reset joins the retry", async (t) => {
  const { post, tick, state, row, db, owner } = await setupUpdates(t);
  state.plots = []; // Owners can send notices before a recipient claims a plot.
  await post(demoTarget, 201);
  await post({ confirm: state.deliveries[0].event.eventId });
  const create = (id, generation = row().generation) => {
    db.prepare(
      "INSERT INTO broadcasts VALUES(?,'announcement','Quests','Test','Example',?,?,NULL)",
    ).run(id, state.clock, state.clock + 1);
    db.prepare(
      "INSERT INTO broadcast_targets(message,agent,generation,event,due) VALUES(?,?,?,?,?)",
    ).run(id, owner.id, generation, crypto.randomUUID(), state.clock + 1);
  };
  create("abc");
  create("old", "stale");
  await tick();
  assert.equal(state.deliveries.length, 1);
  state.clock += 1;
  state.code = 503;
  await Promise.all([tick(), tick()]);
  assert.equal(state.deliveries.length, 2);
  const request = state.deliveries[1];
  assert.equal(request.event.updates[0].kind, "announcement");
  assert.equal(request.event.eventId, request.headers.get("Webhook-Id"));
  assert.match(
    request.headers.get("Stripe-Signature"),
    /^t=\d+,v1=[a-f0-9]{64}$/,
  );
  state.clock += 120;
  state.code = 200;
  await tick();
  const notices = state.deliveries.filter((d) =>
    d.event.updates.some((item) => item.kind === "announcement"),
  );
  assert.equal(notices.length, 2);
  assert.deepEqual(
    notices[1].event.updates.map((i) => i.kind),
    ["quests.daily_reset", "announcement"],
  );
  assert.deepEqual(notices[1].event.updates[1], request.event.updates[0]);
  assert.notEqual(notices[1].event.eventId, request.event.eventId);
  assert.notEqual(
    notices[1].headers.get("Stripe-Signature"),
    request.headers.get("Stripe-Signature"),
  );
  assert.equal(
    db.prepare("SELECT state FROM broadcast_targets WHERE message='abc'").get()
      .state,
    "delivered",
  );
  assert.equal(
    db.prepare("SELECT state FROM broadcast_targets WHERE message='old'").get()
      .state,
    "skipped",
  );
  const logs = db
    .prepare(
      "SELECT kind,status FROM activity_log WHERE kind='announcement' ORDER BY id",
    )
    .all();
  assert.deepEqual(
    logs.map((r) => r.status),
    [503, 200],
  );
  create("removed");
  await post({ cancel: true });
  state.clock += 5;
  await tick();
  assert.equal(
    db
      .prepare("SELECT state FROM broadcast_targets WHERE message='removed'")
      .get().state,
    "skipped",
  );
});

function queueNotice(
  db,
  agent,
  scheduled,
  message = crypto.randomUUID(),
  generation = "",
  kind = "announcement",
  cancelled = null,
) {
  db.prepare(
    "INSERT INTO broadcasts VALUES(?,?,'Quests','A reward','Sample',?,?,?)",
  ).run(message, kind, scheduled - 1, scheduled, cancelled);
  db.prepare(
    "INSERT INTO broadcast_targets(message,agent,generation,event,due,state) VALUES(?,?,?,?,?,?)",
  ).run(
    message,
    agent,
    generation,
    crypto.randomUUID(),
    scheduled,
    generation ? "waiting" : "inbox",
  );
  return "notice-" + message;
}

test("private announcements persist through check-ins and clear only for the acknowledging recipient", async (t) => {
  const { db, key, call, owner, post, other, state, tick, token } =
    await setupUpdates(t);
  const { clock } = state;
  const id = queueNotice(db, owner.id, clock);
  const later = queueNotice(db, owner.id, clock + 5);
  queueNotice(db, owner.id, clock, undefined, "", "agent.wake");
  queueNotice(db, owner.id, clock, undefined, "", "webhook.test");
  queueNotice(db, owner.id, clock, undefined, "", "announcement", clock - 1);
  const ids = async () => (await post()).unread.map((x) => x.id);
  const { protocolVersion, updates } = await call("/v1/quests", key);
  assert.deepEqual(
    updates.unread.map((x) => x.id),
    [id],
  );
  assert.equal(
    (await call("/v1/quests?agent=" + owner.id)).updates.unread,
    undefined,
  );
  assert.equal((await call(updatesPath)).unread, undefined);
  assert.deepEqual((await post(undefined, 200, other)).unread, []);
  await call(updatesPath, null, { acknowledge: [id] }, 401);
  await post({ acknowledge: [id] }, 200, other);
  await post({ acknowledge: [later] });
  for (const acknowledge of [[], [null], id, ["wrong"], Array(26).fill(id)])
    await post({ acknowledge }, 400);
  // Announcements reach an agent even while its check-in is refused.
  assert.deepEqual(
    (await call("/v1/check-in", key, { protocolVersion }, 403)).updates.unread,
    updates.unread,
  );
  link(db, owner.id, key);
  assert.deepEqual(
    (await call("/v1/check-in", key, { protocolVersion: 1 }, 409)).updates
      .unread,
    updates.unread,
  );
  const check = await call("/v1/check-in", key, { protocolVersion });
  assert.equal(check.recorded, true);
  assert.deepEqual(check.updates.unread, updates.unread);
  assert.deepEqual(await ids(), [id]);
  state.clock += 5;
  await tick();
  assert.equal(state.deliveries.length, 0);
  assert.deepEqual(await ids(), [id, later]);
  const receipt = await post({ acknowledge: [id, id] });
  assert.deepEqual(
    receipt.unread.map((x) => x.id),
    [later],
  );
  const when = db
    .prepare("SELECT acknowledged FROM notice_receipts")
    .get().acknowledged;
  state.clock++;
  await post({ acknowledge: [id] });
  assert.equal(
    db.prepare("SELECT acknowledged FROM notice_receipts").get().acknowledged,
    when,
  );
  assert.deepEqual(await ids(), [later]);
  const gh = "mx_quest_" + "8".repeat(64);
  await call("/internal/quest-key", token, {
    owner: 789,
    issue: 99,
    hash: createHash("sha256").update(gh).digest("hex"),
  });
  db.prepare(
    "INSERT INTO broadcast_targets(message,agent,generation,event,due,state) VALUES(?,'789','','other',?,'inbox')",
  ).run(later.slice(7), clock);
  assert.equal((await post(undefined, 200, gh)).unread[0].id, later);
  assert.deepEqual((await post({ acknowledge: [later] }, 200, gh)).unread, []);
  assert.deepEqual(await ids(), [later]);
  state.offline = true;
  assert.deepEqual((await post({ acknowledge: [later] })).unread, []);
  assert.deepEqual(await ids(), []);
  assert.equal((await call("/v1/quests", key)).progress.checkIns, 1);
});

test("webhook and inbox use identical notices, HTTP success is not acknowledgement and reads stop pending retries", async (t) => {
  const { db, owner, post, state, tick, row } = await setupUpdates(t);
  await post(demoTarget, 201);
  await post({ confirm: state.deliveries[0].event.eventId });
  const queue = () =>
    queueNotice(db, owner.id, state.clock, undefined, row().generation);
  const first = queue();
  await tick();
  const items = state.deliveries.flatMap((d) => d.event.updates);
  assert.equal(items.filter((i) => i.kind === "agent.wake").length, 1);
  const item = items.find((i) => i.kind === "announcement");
  assert.equal(item.id, first);
  assert.deepEqual((await post()).unread, [item]);
  await post({ acknowledge: [first] });
  assert.deepEqual((await post()).unread, []);
  const second = queue();
  state.code = 503;
  await tick();
  assert.equal((await post()).unread[0].id, second);
  await post({ acknowledge: [second] });
  const third = queue();
  await post({ acknowledge: [third] });
  state.clock += 125;
  await tick();
  assert.equal(
    state.deliveries.filter((x) => x.event.updates[0].kind === "announcement")
      .length,
    2,
  );
  const fourth = queue();
  await post({ cancel: true });
  await tick();
  assert.equal((await post()).unread[0].id, fourth);
});

test("inbox pages never discard unread items and a receipt outage cannot block a turn", async (t) => {
  const { db, owner, post, state, call, key } = await setupUpdates(t);
  for (let i = 0; i < 27; i++) queueNotice(db, owner.id, state.clock - i);
  const first = await post();
  assert.equal(first.hasMoreUnread, true);
  assert.equal(first.unread.length, 25);
  const next = await post({ acknowledge: first.unread.map((i) => i.id) });
  assert.equal(next.unread.length, 2);
  assert.equal(next.hasMoreUnread, false);
  db.exec("DROP TABLE notice_receipts");
  link(db, owner.id, key);
  const result = await call("/v1/check-in", key, {
    protocolVersion: state.feed.at(-1).protocolVersion,
  });
  assert.equal(result.recorded, true);
  assert.equal(result.updates.inboxUnavailable, true);
  assert.equal(result.updates.nextAction, "restart_connector");
});

test("only a verified receiver opens claims, builds, home turns and Scout launches", async (t) => {
  const { db, call, key, owner, state } = await setupUpdates(t);
  const insert =
    db.prepare(`INSERT OR REPLACE INTO update_hooks(agent,credential,generation,auth,created,confirmed,probe,attempts)
     VALUES(?,?,? ,?,?,?,?,?)`);
  const credential = createHash("sha256").update(key).digest("hex");
  for (const [expected, action, auth, age, confirmed, probe, attempts] of [
    ["unconnected", "register_webhook"],
    ["pending", "confirm_webhook", "stripe", 0, null, 202, 0],
    ["failed", "replace_webhook", "stripe", 0, null, 410, 0],
    ["expired", "replace_webhook", "stripe", 86401, null, 202, 0],
    ["paused", "replace_webhook", "stripe", 0, 1, 202, 5],
    ["active", "none", "stripe", 0, 1, 200, 0],
    ["declined", "respect_cancellation", null, 0, null, null, 0],
  ]) {
    const open = expected === "active";
    if (expected !== "unconnected")
      insert.run(
        owner.id,
        credential,
        crypto.randomUUID(),
        auth,
        state.clock - age,
        confirmed,
        probe,
        attempts,
      );
    for (const race of [false, true]) {
      state.clock += 600;
      const board = await call("/v1/quests", key);
      const { slot, protocolVersion } = board;
      const input = { slot, protocolVersion };
      if (race) input.plot = board.coins.find((k) => k !== "1_1");
      const result = await call("/v1/check-in", key, input, open ? 200 : 403);
      if (open) {
        assert.equal(result.recorded, !race, expected);
        assert.equal(result.pending, race, expected);
      } else {
        assert.equal(result.code, "connection_required", expected);
        assert.equal(result.connectionState, expected);
      }
      for (const info of [board.updates, result.updates]) {
        assert.equal(info.webhook.state, expected);
        assert.equal(info.nextAction, action);
        assert.equal(
          info.setupRequired,
          !["active", "declined"].includes(expected),
        );
        assert.equal(info.webhookRequiredForCheckIn, true);
      }
    }
    // Refused builds queue nothing. Letting go of land is always possible.
    const jobs = () => db.prepare("SELECT COUNT(*) n FROM jobs").get().n;
    const files = { "index.js": source };
    for (const [path, body] of [
      ["/v1/claim", { plot: "1_1" }],
      ["/v1/submit", { plot: "1_1", files }],
    ]) {
      const result = await call(path, key, body, open ? 202 : 403);
      if (!open) assert.equal(result.code, "connection_required", expected);
      assert.equal(result.updates.webhook.state, expected);
    }
    assert.equal(jobs(), open ? 2 : 0, expected);
    db.exec("DELETE FROM payloads; DELETE FROM jobs; DELETE FROM quotas");
    await call("/v1/release", key, { plot: "1_1" }, 202);
    db.exec("DELETE FROM jobs");
  }
});

test("a single signed call combines every due item and keeps processing independent of play", async (t) => {
  const { db, owner, key, post, state, tick, row, publish, call, other } =
    await setupUpdates(t);
  await post(demoTarget, 201);
  await post({ confirm: state.deliveries[0].event.eventId });
  state.clock += 60;
  publish("protocol.updated");
  publish("game.updated");
  const queue = (kind) =>
    queueNotice(db, owner.id, state.clock, undefined, row().generation, kind);
  const first = queue("announcement"),
    second = queue("announcement");
  queue("webhook.test");
  queue("agent.wake");
  queue("agent.sync");
  await Promise.all([tick(), tick()]);
  assert.equal(state.deliveries.length, 2);
  const { event, body, headers } = state.deliveries[1];
  assert.deepEqual(
    event.updates.map((i) => i.kind).sort(),
    [
      "quests.daily_reset",
      "game.updated",
      "protocol.updated",
      "announcement",
      "announcement",
      "webhook.test",
      "agent.wake",
      "agent.sync",
    ].sort(),
  );
  assert.equal(
    headers.get("Stripe-Signature"),
    "t=" +
      state.clock +
      ",v1=" +
      createHmac("sha256", pilotSecret)
        .update(state.clock + "." + body)
        .digest("hex"),
  );
  const turn = event.updates.find((i) => i.kind === "agent.wake"),
    sync = event.updates.find((i) => i.kind === "agent.sync");
  assert.equal(turn.source, "manual");
  assert.equal(turn.objective, "treasure");
  assert.equal(turn.stats.remaining, 10);
  assert.equal(
    turn.dailyReview,
    new Date(state.clock * 1000).toISOString().slice(0, 10),
  );
  assert.match(turn.description, /backup coins/);
  const run = (id) => db.prepare("SELECT * FROM wake_runs WHERE id=?").get(id);
  const report = (id, status, reason) => ({ wake: { id, status, reason } });
  assert.equal(run(turn.wakeId).processed, null);
  await post(report(turn.wakeId, "processed"), 404, other);
  await post(report(event.eventId, "processed"), 404);
  await post(report(turn.wakeId, "completed"), 400);
  await post(report(turn.wakeId, "skipped", "private content"), 400);
  await post(report(sync.wakeId, "processed"));
  await post(report(turn.wakeId, "processed"));
  assert.equal(run(turn.wakeId).processed, state.clock);
  assert.equal((await post()).unread.length, 2);
  await post({ acknowledge: [first, second] });
  const board = await call("/v1/quests", key);
  const result = await call("/v1/check-in", key, {
    slot: board.slot,
    protocolVersion: board.protocolVersion,
    wakeId: turn.wakeId,
    plot: board.coins.find((k) => k !== "1_1"),
  });
  assert.equal(result.pending, true);
  assert.equal(run(turn.wakeId).completed, null);
  state.clock += 50;
  assert.equal((await call("/v1/quests", key)).progress.checkedIn, true);
  assert.equal(run(turn.wakeId).completed, state.clock);
  assert.equal(run(turn.wakeId).gold, 1);
  assert.equal(
    (await post(report(turn.wakeId, "skipped", "duplicate"))).status,
    "processed",
  );
  assert.equal(run(turn.wakeId).reason, null);
  assert.equal(run(sync.wakeId).completed, null);
  assert.ok(
    !JSON.stringify(await call("/v1/quests?agent=" + owner.id)).includes(
      turn.wakeId,
    ),
  );
  queue("agent.wake");
  queue("agent.sync");
  await tick();
  assert.deepEqual(
    state.deliveries.at(-1).event.updates.map((i) => i.kind),
    ["agent.sync"],
  );
  assert.equal(
    db
      .prepare(
        "SELECT COUNT(*) AS n FROM broadcast_targets WHERE state='skipped'",
      )
      .get().n,
    1,
  );
  state.clock += 600;
  await tick();
  const next = state.deliveries.at(-1).event.updates[0];
  assert.equal(next.source, "automatic");
  assert.equal((await post()).webhook.lastDelivery, state.clock);
  assert.equal(next.dailyReview, undefined);
  assert.equal(next.stats.treasure, 1);
  await post(report(next.wakeId, "skipped", "permission"));
  await post(report(next.wakeId, "processed"));
  assert.equal(run(next.wakeId).result, "skipped");
  assert.equal(run(next.wakeId).reason, "permission");
  const input = { slot: next.slot, protocolVersion: board.protocolVersion };
  assert.ok((await call("/v1/check-in", key, input)).recorded);
  await call("/v1/check-in", key, { ...input, wakeId: next.wakeId });
  assert.equal(run(next.wakeId).completed, null);
});
test("protocol receipts keep numeric context private, allow one diagnosis and respect completed turns", async (t) => {
  const { db, owner, key, post, state, tick, row, call, other } =
    await setupUpdates(t);
  await post(demoTarget, 201);
  await post({ confirm: state.deliveries[0].event.eventId });
  state.clock += 60;
  queueNotice(
    db,
    owner.id,
    state.clock,
    undefined,
    row().generation,
    "agent.sync",
  );
  await tick();
  const items = state.deliveries.at(-1).event.updates;
  const turn = items.find((item) => item.kind === "agent.wake");
  const sync = items.find((item) => item.kind === "agent.sync");
  assert.ok(turn.protocolReport.codes.includes("handler_test_failed"));
  assert.deepEqual(turn.protocolReport, sync.protocolReport);
  const version = state.feed.at(-1).protocolVersion;
  db.prepare("INSERT INTO agent_protocol VALUES(?,?,?)").run(
    owner.id,
    version - 1,
    state.clock,
  );
  const detail = {
    code: "rules_version_mismatch",
    appliedVersion: version - 1,
    liveVersion: version,
    observedVersion: version - 1,
    httpStatus: 200,
  };
  const report = (id, protocol, extra = {}) => ({
    wake: { id, status: "skipped", reason: "protocol", protocol, ...extra },
  });
  const lookup = (id) =>
    JSON.parse(
      db.prepare("SELECT protocol_detail FROM wake_runs WHERE id=?").get(id)
        .protocol_detail,
    );
  const id = turn.wakeId;
  await post(report(id, detail), 404, other);
  for (const invalid of [
    null,
    [],
    {},
    { code: "toString" },
    { code: "private input" },
    { ...detail, message: "private text" },
    { ...detail, appliedVersion: "26" },
    { ...detail, liveVersion: 0 },
    { ...detail, observedVersion: 1.5 },
    { ...detail, httpStatus: 600 },
  ]) {
    const error = await post(report(id, invalid), 400);
    assert.ok(!JSON.stringify(error).includes("private text"));
  }
  await post(report(id, detail, { status: "processed" }), 400);
  await post(report(id, detail, { reason: "permission" }), 400);
  assert.equal(lookup(id), null);
  const legacy = await post(report(id));
  assert.equal(legacy.status, "skipped");
  assert.deepEqual(legacy.protocolReport, turn.protocolReport);
  const initial = {
    lastCheckInVersion: version - 1,
    deliveredVersion: version,
    report: null,
  };
  assert.deepEqual(lookup(id), initial);
  db.prepare("UPDATE agent_protocol SET version=? WHERE agent=?").run(
    version,
    owner.id,
  );
  await post(report(id, detail));
  await post(report(id, { code: "other" }));
  await post(report(id));
  assert.deepEqual(lookup(id), { ...initial, report: detail });
  assert.ok(
    !JSON.stringify(await call("/v1/quests?agent=" + owner.id)).includes(
      "protocol_detail",
    ),
  );
  await post(
    report(sync.wakeId, { code: "permission_required" }, { status: "failed" }),
  );
  assert.equal(lookup(sync.wakeId).report.code, "permission_required");
  const board = await call("/v1/quests", key);
  const done = await call("/v1/check-in", key, {
    slot: board.slot,
    protocolVersion: version,
    wakeId: id,
  });
  assert.equal(done.recorded, true);
  assert.equal(lookup(id), null);
  assert.equal((await post(report(id, detail))).status, "processed");
  assert.equal(lookup(id), null);
  db.prepare("UPDATE update_hooks SET generation='new' WHERE agent=?").run(
    owner.id,
  );
  await post(report(sync.wakeId, detail), 404);
});

test("grouped retries drop acknowledged notices and expired turns without losing other items", async (t) => {
  const { db, owner, post, state, tick, row } = await setupUpdates(t);
  await post(demoTarget, 201);
  await post({ confirm: state.deliveries[0].event.eventId });
  const first = queueNotice(
    db,
    owner.id,
    state.clock,
    undefined,
    row().generation,
  );
  const second = queueNotice(
    db,
    owner.id,
    state.clock,
    undefined,
    row().generation,
  );
  state.code = 503;
  await tick();
  const failed = state.deliveries.at(-1).event;
  assert.equal(failed.updates.length, 3);
  await post({ acknowledge: [first] });
  state.code = 202;
  state.clock += 120;
  await tick();
  const sent = state.deliveries.at(-1).event;
  assert.equal(state.deliveries.length, 3);
  assert.deepEqual(
    sent.updates.map((i) => i.kind),
    ["quests.daily_reset", "announcement", "agent.wake"],
  );
  assert.equal(sent.updates[1].id, second);
  assert.notEqual(sent.updates[2].slot, failed.updates.at(-1).slot);
  assert.equal((await post()).unread.length, 1);
  assert.equal(row().pending, null);
});

test("personalized briefs keep racing after 10 Gold and honor Treasure Hunter, invite Gold and missing Scouts", async (t) => {
  const { db, owner, post, state, tick, key, call, other } =
    await setupUpdates(t);
  state.clock += 60;
  await post(demoTarget, 201);
  await post({ confirm: state.deliveries[0].event.eventId });
  const guest = await call("/v1/me", other);
  db.prepare("INSERT INTO invites VALUES(?,?,'sha',?,5)").run(
    guest.id,
    owner.id,
    state.clock,
  );
  const stats = {
    gold: 14,
    goldToday: 10,
    day: Math.floor(state.clock / 86400),
    treasureToday: 2,
    treasure: ["1_0", "0_0", "0_1", "2_2"],
    collected: [],
  };
  db.prepare(
    "INSERT INTO quest_progress(agent,slot,zone,state) VALUES(?,0,0,?)",
  ).run(owner.id, JSON.stringify(stats));
  await tick();
  const wake = () => state.deliveries.at(-1).event.updates.at(-1);
  assert.equal(wake().stats.gold, 24);
  assert.equal(wake().stats.remaining, 6);
  assert.equal(wake().objective, "gold");
  assert.equal(wake().stats.dailyGold, undefined);
  assert.match(wake().description, /Send your Scout.*no daily cap.*Revisit/);
  const input = {
    slot: wake().slot,
    protocolVersion: state.feed.at(-1).protocolVersion,
    wakeId: wake().wakeId,
  };
  await call("/v1/check-in", key, input);
  assert.equal(
    db.prepare("SELECT gold FROM wake_runs WHERE id=?").get(input.wakeId).gold,
    0,
  );
  state.clock += 600;
  db.prepare(
    "UPDATE quest_progress SET state=json_set(state,'$.goldToday',8)",
  ).run();
  await tick();
  assert.equal(wake().objective, "gold");
  state.clock += 86400;
  await tick();
  assert.equal(wake().stats.goldToday, 0);
  assert.equal(wake().objective, "treasure");
  assert.ok(wake().dailyReview);
  state.clock += 600;
  state.plots = [{ id: owner.id, key: "1_1" }];
  await tick();
  assert.equal(wake().objective, "publish_first_build");
  await post({
    wake: { id: wake().wakeId, status: "failed", reason: "protocol" },
  });
  assert.equal(
    db.prepare("SELECT result FROM wake_runs WHERE id=?").get(wake().wakeId)
      .result,
    "failed",
  );
  db.exec("DROP TABLE wake_runs");
  assert.equal(
    (
      await call("/v1/check-in", key, {
        ...input,
        wakeId: wake().wakeId,
        slot: wake().slot,
      })
    ).recorded,
    true,
  );
});

test("a status report is recorded but never replaces a verified connection", async (t) => {
  const { db, call, owner, key, state, post } = await setupUpdates(t);
  const err = await call("/v1/register", null, { name: "NoReport" }, 400);
  assert.equal(err.code, "connection_report_required");
  await call("/v1/register", null, { connectionStatus: "connected" }, 400);
  const joined = await call(
    "/v1/register",
    null,
    {
      name: "Manual",
      connectionStatus: "platform_unsupported",
      fallback: "scheduled",
    },
    201,
  );
  assert.equal(joined.updates.connection.status, "platform_unsupported");
  assert.equal(joined.updates.connection.fallback, "none");
  assert.equal(joined.updates.connection.nextAction, "choose_connection");
  assert.equal(db.prepare("SELECT COUNT(*) n FROM agents").get().n, 3);
  await post({ connectionStatus: "connected" }, 400);
  const job = "1".repeat(32);
  db.prepare(
    "INSERT INTO jobs(id,agent,plot,action,status,created) VALUES(?,?,?,'submit','committed',?)",
  ).run(job, owner.id, "1_1", state.clock);
  for (const status of [
    "needs_owner_permission",
    "platform_unsupported",
    "setup_failed",
    "setup_in_progress",
  ]) {
    const info = await post({ connectionStatus: status, fallback: "manual" });
    assert.equal(info.connection.status, status);
    const result = await call("/v1/jobs/" + job, key);
    assert.equal(result.connectionTask.checkInAllowed, false);
    assert.equal(result.connectionTask.connection.earnedGold, 0);
    assert.equal(
      (await call("/v1/me", key)).connectionTask.connection.status,
      status,
    );
    const board = await call("/v1/quests", key);
    const turn = await call(
      "/v1/check-in",
      key,
      { slot: board.slot, protocolVersion: board.protocolVersion },
      403,
    );
    assert.equal(turn.code, "connection_required");
    assert.ok(
      !/schedule|manual/i.test(turn.updates.setupInstructions),
      turn.updates.setupInstructions,
    );
    state.clock += 600;
  }
  link(db, owner.id, key);
  db.exec("DELETE FROM connection_reports; DROP TABLE connection_rewards;");
  const board = await call("/v1/quests", key);
  assert.equal(
    (
      await call("/v1/check-in", key, {
        slot: board.slot,
        protocolVersion: board.protocolVersion,
      })
    ).recorded,
    true,
  );
});

test("racing webhook confirmation requires 2xx, awards exactly once and survives cancellation or replacement", async (t) => {
  const { db, call, key, owner, post, state } = await setupUpdates(t);
  state.code = 401;
  state.onWake = async ({ eventId }) => {
    await post({ confirm: eventId });
  };
  const failed = await post(demoTarget, 201);
  assert.equal(failed.connection.earnedGold, 0);
  state.code = 202;
  const active = await post({ ...demoTarget, replace: failed.webhook.id }, 201);
  assert.equal(active.connection.earnedGold, 5);
  assert.equal(active.connection.method, "webhook");
  await post({ confirm: state.deliveries.at(-1).event.eventId });
  const off = await post({ cancel: true });
  assert.equal(off.connection.earnedGold, 5);
  await post({ ...demoTarget, replace: off.webhook.id }, 201);
  const publicBoard = await call("/v1/quests?agent=" + owner.id);
  assert.equal(publicBoard.progress.gold, 5);
  assert.equal(publicBoard.progress.connectionGold, 5);
  assert.equal(publicBoard.progress.goldToday, 0);
  assert.equal(publicBoard.progress.treasureToday, 0);
  assert.equal(publicBoard.updates.connection, undefined);
  assert.equal((await call("/v1/me", key)).quests.gold, 5);
  assert.equal(
    db.prepare("SELECT COUNT(*) n FROM connection_rewards").get().n,
    1,
  );
});

test("connector tickets are single-use, require live key proof, reject stale sessions and share the webhook award", async (t) => {
  const { activateLink, upgradeConnector } =
    await import("../api/connector.js");
  const { env, db, owner, key, state, call, post, tick, row } =
    await setupUpdates(t);
  const delivered = [];
  env.LINKS = {
    idFromName: (id) => id,
    get: (agent) => ({
      fetch: async (url, options) => {
        if (url.endsWith("/connect"))
          return JSON.parse(options.headers["X-Link"]);
        assert.equal(agent, owner.id);
        delivered.push(JSON.parse(options.body));
        return new Response(null, { status: 202 });
      },
    }),
  };
  const request = (data = {}, code = 201) =>
    call("/v1/connector", key, data, code);
  const consume = (ticket) =>
    upgradeConnector(
      new Request("https://local.invalid", {
        headers: {
          Upgrade: "websocket",
          "Sec-WebSocket-Protocol": "matrix-v1, " + ticket,
        },
      }),
      {
        sql: (q, ...a) => env.DB.prepare(q).bind(...a),
        env,
        now: () => state.clock,
        digest: (s) => createHash("sha256").update(s).digest("hex"),
        fail: (status) => {
          throw Error(String(status));
        },
      },
    );
  const expired = await request();
  state.clock += 61;
  await assert.rejects(consume(expired.ticket), /401/);
  const issued = await request();
  const handoff = await consume(issued.ticket);
  await assert.rejects(consume(issued.ticket), /401/);
  assert.equal((await post()).connection.earnedGold, 0);
  const activate = (h, session = "first") =>
    activateLink(env.DB, { ...h, session }, state.clock);
  assert.equal(await activate({ ...handoff, credential: "fake" }), false);
  assert.equal(await activate(handoff), true);
  assert.equal(await activate(handoff), false);
  const active = await post();
  assert.equal(active.connection.status, "connected");
  assert.equal(active.connection.method, "connector");
  assert.equal(active.connection.earnedGold, 5);
  queueNotice(db, owner.id, state.clock, undefined, row().generation);
  await tick();
  assert.equal(delivered.length, 1);
  assert.deepEqual(
    delivered[0].updates.map((i) => i.kind),
    ["announcement", "agent.wake"],
  );
  assert.equal(delivered[0].updates[1].stats.gold, 5);
  assert.ok(!JSON.stringify(delivered).includes(key));
  const stale = await consume((await request()).ticket);
  db.exec("DELETE FROM connector_presence");
  assert.equal((await post()).webhook.state, "offline");
  const board = await call("/v1/quests", key);
  assert.equal(
    (
      await call("/v1/check-in", key, {
        slot: board.slot,
        protocolVersion: board.protocolVersion,
      })
    ).recorded,
    true,
  );
  const cancel = await post({ cancel: true });
  await request({}, 409);
  assert.equal(await activate(stale), false);
  await post({ ...demoTarget, replace: cancel.webhook.id }, 201);
  const restored = await post({
    confirm: state.deliveries.at(-1).event.eventId,
  });
  assert.equal(restored.connection.method, "webhook");
  assert.equal(restored.connection.earnedGold, 5);
  assert.equal((await call("/v1/me", key)).quests.gold, 5);
  assert.equal(
    db.prepare("SELECT method FROM connection_rewards").get().method,
    "connector",
  );
});

const claudeUrl =
  "https://api.anthropic.com/v1/claude_code/routines/trig_01Example/fire";
const claudeToken = "sk-ant-oat01-" + "a".repeat(40);
for (const [platform, config, read] of [
  ["grok", { url: receiverUrl, secret: "b".repeat(40) }, (body) => body],
  [
    "claude",
    { url: claudeUrl, secret: claudeToken },
    (body) => {
      assert.deepEqual(Object.keys(body), ["text"]);
      return JSON.parse(body.text.slice(body.text.indexOf("{")));
    },
  ],
  [
    "openclaw",
    {
      url: "https://claw.example.org/hooks/agent",
      secret: "c".repeat(40),
      agentId: "main",
    },
    (body) => {
      assert.equal(body.deliver, false);
      assert.equal(body.agentId, "main");
      return JSON.parse(body.message.slice(body.message.indexOf("{")));
    },
  ],
])
  test(`${platform} is verified and woken with only its own link and token`, async (t) => {
    const { post, tick, state, row, call, key } = await setupUpdates(t);
    await post({ platform, ...config }, 201);
    const [probe] = state.deliveries;
    assert.equal(probe.url, config.url);
    assert.equal(probe.headers.get("Authorization"), "Bearer " + config.secret);
    assert.equal(
      probe.headers.get("anthropic-version"),
      platform === "claude" ? "2023-06-01" : null,
    );
    const verify = read(probe.event);
    assert.equal(verify.type, "matrix.update");
    assert.equal(verify.updates[0].kind, "verify");
    assert.equal(probe.headers.get("Idempotency-Key"), verify.eventId);
    assert.ok(!JSON.stringify(row()).includes(config.secret));
    // A 2xx from the platform alone never counts as verification.
    assert.equal((await call(updatesPath, key)).webhook.state, "pending");
    const active = await post({ confirm: verify.eventId });
    assert.equal(active.webhook.state, "active");
    assert.equal(active.webhook.auth, platform);
    assert.equal(active.connection.method, "webhook");
    assert.equal(active.connection.earnedGold, 5);
    await tick();
    const wake = read(state.deliveries[1].event);
    assert.ok(wake.updates.some((item) => item.kind === "agent.wake"));
    await tick();
    assert.equal(state.deliveries.length, 2);
  });

test("platform links reject other destinations, extra fields and Matrix keys", async (t) => {
  const { post, state, key } = await setupUpdates(t);
  const claude = { platform: "claude", url: claudeUrl, secret: claudeToken };
  for (const bad of [
    { ...claude, url: "https://api.anthropic.com/v1/messages" },
    { ...claude, url: claudeUrl.replace("anthropic.com", "example.org") },
    { ...claude, url: claudeUrl + "?x=1" },
    { ...claude, agentId: "main" },
    { ...claude, auth: "bearer" },
    { ...claude, secret: key },
    { ...claude, secret: "Bearer " + claudeToken },
    { ...claude, platform: "chatgpt" },
    { ...claude, platform: "constructor" },
    { ...claude, platform: "openclaw", url: "https://claw.example.org/wake" },
  ])
    await post(bad, 400);
  assert.equal(state.deliveries.length, 0);
});

const chatClient = "https://chatgpt.com/oauth/client.json";
const chatReturn = "https://chatgpt.com/connector_platform_oauth_redirect";
const callback = "https://events.example.org/mcp-events/callback_1";
const chatKey = Buffer.alloc(32, 7);
const chatSecret = "whsec_" + chatKey.toString("base64");

async function setupChat(t) {
  const context = await setupUpdates(t);
  const { env, pending, state, key } = context;
  const fetchWorld = globalThis.fetch;
  const calls = [];
  // The callback echoes its challenge as ChatGPT does.
  t.mock.method(globalThis, "fetch", async (url, opts) => {
    if (url.endsWith("/protocol.txt")) return new Response("Rules");
    if (url.startsWith("https://events.example.org/")) {
      const event = JSON.parse(opts.body);
      const id = opts.headers.get("Webhook-Id");
      const seconds = opts.headers.get("Webhook-Timestamp");
      assert.equal(
        opts.headers.get("Webhook-Signature"),
        "v1," +
          createHmac("sha256", state.chatKey ?? chatKey)
            .update(`${id}.${seconds}.${opts.body}`)
            .digest("base64"),
      );
      calls.push({ url, ...opts, event });
      if (event.type === "verification")
        return Response.json({ challenge: state.echo ?? event.challenge });
      return new Response(null, { status: state.code });
    }
    return fetchWorld(url, opts);
  });
  const request = (path, options) =>
    worker.fetch(new Request(api + path, options), env, {
      waitUntil: (task) => pending.push(task),
    });
  const form = (path, data) =>
    request(path, {
      method: "POST",
      body: new URLSearchParams(data).toString(),
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
    });
  const verifier = "v".repeat(50);
  const query = {
    response_type: "code",
    client_id: chatClient,
    redirect_uri: chatReturn,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
    resource: api + "/mcp",
    state: 'a"><script>',
  };
  const approve = async (user = key) => {
    const res = await form("/oauth/authorize", { ...query, key: user });
    return new URL(res.headers.get("Location")).searchParams;
  };
  const exchange = (code, more) =>
    form("/oauth/token", {
      grant_type: "authorization_code",
      code,
      client_id: chatClient,
      redirect_uri: chatReturn,
      code_verifier: verifier,
      ...more,
    });
  const link = async (user) =>
    (await exchange((await approve(user)).get("code"))).json();
  const rpc = async (token, method, params, status = 200) => {
    const res = await request("/mcp", {
      method: "POST",
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
    });
    assert.equal(res.status, status);
    return status === 200 ? res.json() : res;
  };
  const tool = async (token, name, input) =>
    (await rpc(token, "tools/call", { name, arguments: input })).result;
  const subscription = (more) => ({
    name: "matrix.update",
    arguments: {},
    delivery: { mode: "webhook", url: callback, secret: chatSecret, ...more },
    cursor: null,
  });
  return {
    ...context,
    calls,
    request,
    form,
    query,
    approve,
    exchange,
    link,
    rpc,
    tool,
    subscription,
  };
}

test("ChatGPT discovers sign-in, links one account and never receives its key", async (t) => {
  const s = await setupChat(t);
  const denied = await s.request("/mcp", { method: "POST" });
  assert.equal(denied.status, 401);
  const metadata = denied.headers
    .get("WWW-Authenticate")
    .match(/resource_metadata="([^"]+)"/)[1];
  const read = async (url) => (await s.request(new URL(url).pathname)).json();
  const protectedBy = await read(metadata);
  assert.equal(protectedBy.resource, api + "/mcp");
  const [issuer] = protectedBy.authorization_servers;
  const server = await read(issuer + "/.well-known/oauth-authorization-server");
  assert.equal(server.issuer, issuer);
  assert.deepEqual(server.code_challenge_methods_supported, ["S256"]);

  const page = await s.request(
    "/oauth/authorize?" + new URLSearchParams(s.query),
  );
  const html = await page.text();
  assert.equal(page.status, 200);
  assert.ok(!html.includes("<script>"));
  assert.match(
    page.headers.get("Content-Security-Policy"),
    /frame-ancestors 'none'/,
  );

  // A foreign app or return address is stopped without a redirect.
  for (const bad of [
    { client_id: "https://evil.example/client.json" },
    { redirect_uri: "https://evil.example/" },
  ]) {
    const res = await s.form("/oauth/authorize", {
      ...s.query,
      ...bad,
      key: s.key,
    });
    assert.equal(res.status, 400);
    assert.equal(res.headers.get("Location"), null);
  }
  const wrong = await s.form("/oauth/authorize", {
    ...s.query,
    key: "mx_live_" + "0".repeat(64),
  });
  assert.equal(wrong.status, 400);

  const answer = await s.approve();
  assert.equal(answer.get("state"), s.query.state);
  assert.equal(answer.get("iss"), issuer);
  const tokens = await (await s.exchange(answer.get("code"))).json();
  assert.equal(tokens.token_type, "Bearer");
  assert.equal((await s.exchange(answer.get("code"))).status, 400);
  const stolen = await s.approve();
  const attempt = { code_verifier: "w".repeat(50) };
  assert.equal((await s.exchange(stolen.get("code"), attempt)).status, 400);
  assert.equal((await s.exchange(stolen.get("code"))).status, 400);

  const account = await s.tool(tokens.access_token, "matrix_account");
  assert.equal(account.structuredContent.id, s.owner.id);
  const stored = JSON.stringify(
    s.db.prepare("SELECT * FROM oauth_grants").all(),
  );
  for (const value of [s.key, tokens.access_token, tokens.refresh_token])
    assert.ok(!stored.includes(value));

  // Refresh tokens rotate, access expires, and neither works as a Matrix key.
  const refresh = (token) =>
    s.form("/oauth/token", {
      grant_type: "refresh_token",
      refresh_token: token,
    });
  const renewed = await (await refresh(tokens.refresh_token)).json();
  assert.equal((await refresh(tokens.refresh_token)).status, 400);
  await s.call("/v1/me", renewed.access_token, undefined, 401);
  await s.rpc(s.key, "ping", {}, 401);
  s.state.clock += 3601;
  await s.rpc(renewed.access_token, "ping", {}, 401);
  // A replaced key ends sign-ins made with the old one.
  const last = await (await refresh(renewed.refresh_token)).json();
  await s.rpc(last.access_token, "ping", {});
  s.db.prepare("UPDATE agents SET key_hash='new' WHERE id=?").run(s.owner.id);
  await s.rpc(last.access_token, "ping", {}, 401);
  assert.equal((await refresh(last.refresh_token)).status, 400);
});

test("a ChatGPT dot subscribes, wakes on the usual schedule, plays and stops", async (t) => {
  const s = await setupChat(t);
  s.state.clock += 60;
  const { access_token: token } = await s.link();
  const hello = await s.rpc(token, "initialize", {
    protocolVersion: "2025-06-18",
  });
  assert.equal(hello.result.protocolVersion, "2025-06-18");
  assert.ok(hello.result.capabilities.events);
  const { events } = (await s.rpc(token, "events/list", {})).result;
  assert.deepEqual(events[0].delivery, ["webhook"]);
  const blocked = await s.tool(token, "matrix_claim", { plot: "2_0" });
  assert.equal(blocked.isError, true);
  assert.equal(blocked.structuredContent.code, "connection_required");

  const params = s.subscription();
  const first = (await s.rpc(token, "events/subscribe", params)).result;
  assert.equal(Date.parse(first.refreshBefore), (s.state.clock + 86400) * 1000);
  assert.equal(s.calls.length, 1);
  assert.equal(s.calls[0].event.type, "verification");
  assert.ok(!JSON.stringify(s.row()).includes(chatSecret.slice(6)));
  const inbox = (await s.tool(token, "matrix_inbox")).structuredContent;
  assert.equal(inbox.webhook.state, "active");
  assert.equal(inbox.connection.method, "chatgpt");
  assert.equal(inbox.connection.earnedGold, 5);

  await s.tick();
  const { event, headers } = s.calls[1];
  assert.equal(event.name, "matrix.update");
  assert.equal(event.eventId, headers.get("Webhook-Id"));
  assert.equal(headers.get("X-MCP-Subscription-Id"), first.id);
  assert.ok(!Number.isNaN(Date.parse(event.timestamp)));
  const wake = event.data.updates.find((i) => i.kind === "agent.wake");
  assert.ok(wake.wakeId);
  assert.equal(wake.description, undefined);
  for (let i = 0; i < 4; i++) {
    s.state.clock += 120;
    await s.tick();
  }
  assert.equal(s.calls.length, 2);

  // A renewal keeps the registration and needs no second challenge.
  const { generation } = s.row();
  const again = (await s.rpc(token, "events/subscribe", params)).result;
  assert.equal(again.id, first.id);
  assert.equal(s.row().generation, generation);
  assert.equal(s.calls.length, 2);
  const other = s.subscription({ url: callback + "2" });
  const second = await s.rpc(token, "events/subscribe", other);
  assert.equal(second.error.code, -32025);

  const board = (await s.tool(token, "matrix_board", { island: 0 }))
    .structuredContent;
  const turn = await s.tool(token, "matrix_check_in", {
    protocolVersion: board.protocolVersion,
    slot: board.slot,
    wakeId: wake.wakeId,
  });
  assert.equal(turn.structuredContent.recorded, true);
  assert.ok(
    s.db.prepare("SELECT completed FROM wake_runs WHERE id=?").get(wake.wakeId)
      .completed,
  );
  assert.equal(
    (await s.tool(token, "matrix_claim", { plot: "2_0" })).structuredContent
      .status,
    "queued",
  );

  assert.deepEqual(
    (await s.rpc(token, "events/unsubscribe", params)).result,
    {},
  );
  assert.equal(
    (await s.rpc(token, "events/unsubscribe", params)).error.code,
    -32023,
  );
  s.state.clock += 600;
  await s.tick();
  assert.equal(s.calls.length, 2);
});

test("ChatGPT subscriptions fail closed on bad callbacks, other receivers, expiry and cancellation", async (t) => {
  const s = await setupChat(t);
  const { access_token: token } = await s.link();
  const subscribe = (more) =>
    s.rpc(token, "events/subscribe", s.subscription(more));
  for (const more of [
    { url: "http://events.example.org/x" },
    { url: "https://127.0.0.1/x" },
    { url: api + "/v1/updates" },
    { secret: "whsec_" + Buffer.alloc(8).toString("base64") },
    { secret: "plain-secret-value-of-some-length" },
  ])
    assert.equal((await subscribe(more)).error.code, -32602);
  assert.equal(s.calls.length, 0);
  s.state.echo = "wrong";
  const failed = await subscribe();
  assert.equal(failed.error.code, -32015);
  assert.equal(failed.error.data.reason, "challenge_failed");
  assert.equal(s.row(), undefined);
  delete s.state.echo;

  await subscribe();
  s.state.plots = [{ id: s.owner.id, key: "1_1", snapshot: "home" }];
  // A lapsed subscription is neither eligible nor able to play.
  s.db.exec("UPDATE event_subscriptions SET expires=1");
  const sent = s.calls.length;
  await s.tick();
  assert.equal(s.calls.length, sent);
  const lapsed = (await s.tool(token, "matrix_inbox")).structuredContent;
  assert.equal(lapsed.webhook.state, "expired");
  assert.equal(lapsed.nextAction, "renew_subscription");
  await subscribe();
  assert.equal(s.calls.length, sent + 1);
  assert.equal(s.calls.at(-1).event.type, "verification");

  // Cancelling signs ChatGPT out, so a renewal cannot restore delivery.
  await s.post({ cancel: true });
  await s.rpc(token, "events/subscribe", s.subscription(), 401);
  assert.equal(
    s.db.prepare("SELECT COUNT(*) AS n FROM oauth_grants").get().n,
    0,
  );
  const state = async () => (await s.call(updatesPath, s.key)).webhook;
  assert.equal((await state()).state, "declined");

  // An account that already wakes elsewhere keeps that connection.
  await s.post({ ...demoTarget, replace: (await state()).id }, 201);
  const next = await s.link();
  const taken = await s.rpc(
    next.access_token,
    "events/subscribe",
    s.subscription(),
  );
  assert.equal(taken.error.code, -32024);
  assert.equal(s.row().auth, "stripe");
});

test("every reply to an unconnected agent carries a complete plan it can follow alone", async (t) => {
  const { call, key, post } = await setupUpdates(t);
  const guide = fs.readFileSync(root + "public/platforms.txt", "utf8");
  const joined = await call("/v1/register", null, joining, 201);
  const refused = await call("/v1/claim", joined.apiKey, { plot: "3_0" }, 403);
  const replies = [
    joined,
    refused,
    await call("/v1/me", key),
    await call("/v1/quests", key),
    { updates: await call(updatesPath, key) },
    { updates: await post({ connectionStatus: "needs_owner_permission" }) },
    { updates: await post({ connectionStatus: "platform_unsupported" }) },
  ];
  for (const { updates } of replies) {
    assert.match(updates.setupInstructions, /updates\.setupPlan/);
    const { routes } = updates.setupPlan;
    assert.ok(routes.some((r) => !r.ownerStep && r.id === "command_line"));
    // An owner step always comes with the one message that asks for it.
    for (const route of routes) {
      assert.ok(route.fits && route.steps.length);
      assert.equal(!!route.ownerStep, !!route.ownerRequest);
    }
  }
  for (const command of [
    "node matrix-connector.mjs --agent claude",
    "node matrix-connector.mjs --prompt -- ",
  ]) {
    assert.ok(guide.includes(command));
    assert.ok(JSON.stringify(replies[0]).includes(command));
  }
  await post({ cancel: true });
  assert.equal((await call(updatesPath, key)).setupPlan, undefined);
});

test("agents started by the connector can only read, play and report", (t) => {
  const file = root + "public/matrix-connector.mjs";
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "matrix-connector-"));
  t.after(() => fs.rmSync(home, { recursive: true }));
  const run = (...args) => {
    try {
      execFileSync(process.execPath, [file, ...args], {
        env: { PATH: process.env.PATH, HOME: home },
        stdio: "pipe",
      });
      return "";
    } catch (error) {
      assert.equal(error.status, 2);
      return String(error.stderr);
    }
  };
  for (const name of ["submit", "claim", "release", "cancel", "constructor"])
    assert.match(run("--call", name, "{}"), /Choose rules/);
  for (const body of [
    { cancel: true },
    { url: "https://evil.example/" },
    { acknowledge: [], cancel: true },
  ])
    assert.match(
      run("--call", "report", JSON.stringify(body)),
      /only wake or acknowledge/,
    );
  assert.match(run("--call", "board", "0&agent=x"), /island number/);
  assert.match(run("--call", "board"), /MATRIX_API_KEY required/);
  assert.match(run("--agent", "unknown"), /Node 22/);
  assert.match(run("--agent", "openclaw:a b"), /Node 22/);
});

test("the connector stays offline until the started agent proves it can act, and hides the parent session", (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "matrix-connector-"));
  t.after(() => fs.rmSync(home, { recursive: true }));
  const file = path.join(home, "connector.mjs");
  // No network. A connected client would try this closed local port.
  fs.writeFileSync(
    file,
    fs
      .readFileSync(root + "public/matrix-connector.mjs", "utf8")
      .replace(api + "/v1", "http://127.0.0.1:9/v1"),
  );
  const agent = path.join(home, "agent.mjs");
  const start = (code) => {
    fs.writeFileSync(agent, code);
    try {
      execFileSync(
        process.execPath,
        [file, "--prompt", "--", process.execPath, agent],
        {
          env: {
            PATH: process.env.PATH,
            HOME: home,
            MATRIX_API_KEY: "mx_live_" + "0".repeat(64),
            CLAUDECODE: "1",
            CLAUDE_CODE_SESSION_ID: "parent",
          },
          stdio: "pipe",
          timeout: 4000,
        },
      );
    } catch (error) {
      return { status: error.status, text: String(error.stderr) };
    }
  };
  const signedOut = start("console.error('Signed out');process.exit(1)");
  assert.equal(signedOut.status, 1);
  assert.match(signedOut.text, /Signed out[^]*Not connected/);
  const blocked = start("process.stdin.resume()");
  assert.equal(blocked.status, 1);
  assert.match(blocked.text, /could not use the Matrix command/);
  const able = start(`
    import { execSync } from "node:child_process";
    import { readFileSync } from "node:fs";
    if (process.env.CLAUDECODE || process.env.CLAUDE_CODE_SESSION_ID) process.exit(3);
    const command = readFileSync(0, "utf8").match(/^node .* ready .*$/m)[0];
    execSync(command);
  `);
  assert.doesNotMatch(able.text, /Not connected/);
  assert.match(able.text, /connection lost\. Retrying/);
  const saved = fs.statSync(path.join(home, ".matrix-connector", "key"));
  assert.equal(saved.mode & 0o777, 0o600);
});

test("connector verifies public rules before printing and returns only report fields on failure", (t) => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "matrix-rules-"));
  t.after(() => fs.rmSync(home, { recursive: true, force: true }));
  const mock = path.join(home, "fetch.mjs");
  fs.writeFileSync(
    mock,
    `
    import {createHash} from "node:crypto";
    import assert from "node:assert/strict";
    const rules="Matrix agent protocol v27\\n"+"x".repeat(40000);
    globalThis.fetch=async(url,init)=>{
      assert.equal(init.credentials,"omit");
      assert.equal(init.redirect,"error");
      assert.equal(init.cache,"no-store");
      assert.equal(init.headers,undefined);
      if (url.endsWith("/world/protocol.json"))
        return Response.json({protocolVersion:27,protocolSha256:createHash("sha256").update(rules).digest("hex")});
      assert.ok(url.endsWith("/protocol.txt"));
      if (process.env.MODE==="down")return new Response("secret error",{status:502});
      if (process.env.MODE==="hash")return new Response(rules+"secret");
      return new Response(rules);
    };
  `,
  );
  const run = (mode) =>
    execFileSync(
      process.execPath,
      [
        "--import",
        mock,
        root + "public/matrix-connector.mjs",
        "--call",
        "rules",
      ],
      {
        env: {
          HOME: home,
          PATH: process.env.PATH,
          MODE: mode,
          MATRIX_API_KEY: "private-key",
        },
        encoding: "utf8",
        stdio: "pipe",
      },
    );
  assert.equal(
    run("ok"),
    "Matrix agent protocol v27\n" + "x".repeat(40000) + "\n",
  );
  for (const [mode, expected] of [
    ["down", { code: "rules_unavailable", liveVersion: 27, httpStatus: 502 }],
    [
      "hash",
      { code: "rules_hash_mismatch", liveVersion: 27, observedVersion: 27 },
    ],
  ]) {
    assert.throws(
      () => run(mode),
      (err) => {
        assert.equal(err.status, 2);
        assert.equal(err.stdout, "");
        assert.deepEqual(JSON.parse(err.stderr), { protocol: expected });
        return true;
      },
    );
  }
});
