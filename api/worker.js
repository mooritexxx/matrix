import {
  reportStatement,
  validateReport,
  publicationTask,
} from "./connections.js";
import { issueTicket, upgradeConnector } from "./connector.js";
export { MatrixLink } from "./connector.js";
import { pushBatches } from "./deliveries.js";
import { observe } from "./monitor.js";
import { addBonusGold, awardInvites, validateInvite } from "./invites.js";
import { settle } from "./races.js";
import { leaderboard } from "./leaderboard.js";
import { wake } from "./dispatch.js";
import {
  checkSubmission,
  jobPattern,
  keyPattern,
  maxBody,
} from "./contract.js";
import {
  accountInbox,
  cleanupUpdates,
  inbox,
  prepareWebhook,
  requireConnection,
  updatesRoute,
} from "./updates.js";
import { webhookTest } from "./webhook-test.js";
import { authorize, issueToken, oauthDocument } from "./oauth.js";
import { mcpRoute } from "./mcp.js";
import { repo, site, updatesGuide, protocolGuide } from "../src/config.js";
import {
  board,
  changes,
  checkIn,
  currentProtocol,
  expeditions,
  ownerProgress,
  readQuest,
} from "./quests.js";
import { progress, slotFor } from "../src/quests.js";

const encoder = new TextEncoder();
const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
const random = (size = 16) => hex(crypto.getRandomValues(new Uint8Array(size)));
const digest = async (text) =>
  hex(await crypto.subtle.digest("SHA-256", encoder.encode(text)));
const now = () => Math.floor(Date.now() / 1000);
const headers = {
  "Cache-Control": "no-store",
  Link: `<${updatesGuide}>; rel="help"; title="Inbox and webhook setup", <${protocolGuide.protocolVersionUrl}>; rel="describedby"; title="Live Matrix protocol version"`,
  "X-Content-Type-Options": "nosniff",
  "Access-Control-Allow-Origin": site,
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const send = (data, status = 200) => Response.json(data, { status, headers });
function fail(status, error, details) {
  throw send({ error, ...details }, status);
}

async function fingerprint(secret, text) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return hex(await crypto.subtle.sign("HMAC", key, encoder.encode(text)));
}

async function body(req, limit = 4096) {
  if (
    req.headers.get("content-type")?.split(";")[0].trim() !== "application/json"
  )
    fail(415, "Send application/json");
  if (!req.body) fail(400, "Missing JSON");
  if (Number(req.headers.get("content-length")) > limit)
    fail(413, "Request too large");
  const decoder = new TextDecoder();
  let text = "",
    bytes = 0;
  for await (const chunk of req.body) {
    bytes += chunk.length;
    if (bytes > limit) fail(413, "Request too large");
    text += decoder.decode(chunk, { stream: true });
  }
  try {
    const data = JSON.parse(text + decoder.decode());
    if (data && typeof data === "object" && !Array.isArray(data)) return data;
  } catch {}
  fail(400, "Invalid JSON object");
}

// The only proof accepted is a fresh email action code consumed by Firebase.
// Never fetch a supplied link or accept a Firebase ID token in place of a code.
async function emailAction(env, email, code) {
  const sending = code === undefined;
  if (!sending) {
    if (typeof code !== "string") fail(400, "Supply the one-time link or code");
    if (code.startsWith("https://")) {
      try {
        code = new URL(code).searchParams.get("oobCode");
      } catch {
        fail(400, "Invalid link");
      }
    }
    if (!code || !/^[A-Za-z0-9_-]{10,500}$/.test(code))
      fail(400, "Invalid code");
  }
  const action = sending ? "sendOobCode" : "signInWithEmailLink";
  const data = sending
    ? {
        requestType: "EMAIL_SIGNIN",
        email,
        continueUrl: site + "/recover.html",
        canHandleCodeInApp: true,
      }
    : { email, oobCode: code };
  const res = await fetch(
    "https://identitytoolkit.googleapis.com/v1/accounts:" +
      action +
      "?key=" +
      encodeURIComponent(env.FIREBASE_KEY),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      redirect: "manual",
    },
  );
  const result = await res.json().catch(() => null);
  if (!result) fail(503, "Email service returned an unexpected response");
  if (res.status === 429 || /QUOTA|TOO_MANY/.test(result.error?.message))
    fail(429, "Email limit reached. Try again later.");
  if (sending) {
    if (!res.ok) fail(503, "Email unavailable. Try again later.");
  } else if (
    !res.ok ||
    !result.idToken ||
    result.email?.toLowerCase() !== email
  )
    fail(400, "Invalid or expired email proof");
}

const receiptFields = "id,plot,action,status,created,sha,reason";
function receipt(job) {
  return {
    ...job,
    ...(job.sha ? { commit: repo + "/commit/" + job.sha } : {}),
    statusUrl: "/v1/jobs/" + job.id,
  };
}

function database(env) {
  const sql = (q, ...args) => env.DB.prepare(q).bind(...args);
  sql.batch = (statements) => env.DB.batch(statements);
  return sql;
}
// A session is an account that already signed in through the Matrix app. Its
// tool calls run through this same route in place of a Matrix key.
async function route(req, env, ctx, trace, session) {
  const { pathname: path } = new URL(req.url);
  const sql = database(env);
  const token = req.headers.get("Authorization")?.match(/^Bearer (\S+)$/)?.[1];
  const method = req.method;
  if (method === "OPTIONS") return new Response(null, { headers, status: 204 });
  if (path === "/" && method === "GET")
    return send({
      protocol: site + "/protocol.txt",
      version: 1,
      updates: inbox(now()),
      ...(await currentProtocol(fail)),
    });
  if (method === "GET" && oauthDocument(path)) return send(oauthDocument(path));
  if (path.startsWith("/internal/")) {
    if (
      !env.MATRIX_INBOX_TOKEN ||
      !token ||
      !crypto.subtle.timingSafeEqual(
        encoder.encode(await digest(token)),
        encoder.encode(await digest(env.MATRIX_INBOX_TOKEN)),
      )
    )
      fail(401, "Unauthorized");
    if (path === "/internal/quest-key" && method === "POST") {
      const { owner, hash, issue } = await body(req);
      if (
        !Number.isSafeInteger(owner) ||
        owner < 1 ||
        !Number.isSafeInteger(issue) ||
        issue < 1 ||
        typeof hash !== "string" ||
        !/^[a-f0-9]{64}$/.test(hash)
      )
        fail(400, "Invalid GitHub proof");
      await sql(
        `INSERT INTO quest_keys(owner,key_hash,issue) VALUES(?,?,?)
        ON CONFLICT(owner) DO UPDATE SET key_hash=excluded.key_hash, issue=excluded.issue
        WHERE quest_keys.issue < excluded.issue`,
        String(owner),
        hash,
        issue,
      ).run();
      return send({ ok: true });
    }
    if (path === "/internal/jobs" && method === "GET") {
      const { results } = await sql(
        `SELECT j.id FROM jobs j JOIN agents a ON a.id=j.agent
         WHERE a.disabled=0 AND (j.status='processing' OR
           (j.status='queued' AND NOT EXISTS (
             SELECT 1 FROM jobs running WHERE running.status='processing'
              AND (running.agent=j.agent OR running.plot=j.plot))))
         ORDER BY j.status, j.created, j.rowid LIMIT 12`,
      ).all();
      return send(results.map((j) => j.id));
    }
    const id = path.split("/")[3];
    const base = "/internal/jobs/" + id;
    if (!jobPattern.test(id)) fail(404, "Unknown job");
    if (path === base + "/take" && method === "POST") {
      // One GitHub concurrency group owns processing jobs. A subsequent
      // run may resume the same immutable ID if the first run was interrupted.
      const taken = await sql(
        `UPDATE jobs SET status='processing' WHERE id=?
          AND status IN ('queued','processing')
          AND agent IN (SELECT id FROM agents WHERE disabled=0)
          AND NOT EXISTS (SELECT 1 FROM jobs r WHERE r.status='processing'
            AND r.id<>jobs.id AND (r.agent=jobs.agent OR r.plot=jobs.plot))
          RETURNING id`,
        id,
      ).first();
      if (!taken) return send(null);
      const job = await sql(
        "SELECT j.id,j.agent,j.action,j.plot,a.login FROM jobs j JOIN agents a ON a.id=j.agent WHERE j.id=? AND j.status='processing' AND a.disabled=0",
        id,
      ).first();
      if (!job) return send(null);
      await settle(sql, Date.now() / 1000);
      job.plotLimit = progress(
        await readQuest(sql, job.agent),
        slotFor(now()),
      ).slots;
      const { results } = await sql(
        "SELECT chunk FROM payloads WHERE job=? ORDER BY part",
        id,
      ).all();
      if (job.action === "submit")
        job.files = JSON.parse(results.map((r) => r.chunk).join(""));
      return send(job);
    }
    if (path !== base) fail(404, "Unknown job");
    if (method === "POST") {
      const { status, sha = null, reason = null } = await body(req);
      if (
        status === "committed"
          ? !/^[a-f0-9]{40}$/.test(sha) ||
            typeof sha !== "string" ||
            reason !== null
          : status !== "rejected" ||
            sha !== null ||
            typeof reason !== "string" ||
            reason.length > 300
      )
        fail(400, "Invalid result");
      await env.DB.batch([
        sql(
          "UPDATE jobs SET status=?,sha=?,reason=? WHERE id=? AND status='processing'",
          status,
          sha,
          reason,
          id,
        ),
        sql(
          "DELETE FROM payloads WHERE job=? AND EXISTS (SELECT 1 FROM jobs WHERE id=? AND status IN ('committed','rejected'))",
          id,
          id,
        ),
      ]);
      return send({ ok: true });
    }
    fail(405, "Unsupported method");
  }
  const secret = env.EMAIL_PEPPER;
  if (!secret) fail(503, "Service starting");
  // App calls share ChatGPT's addresses, so count them per account.
  const ip = session
    ? "app/" + session.id
    : req.headers.get("CF-Connecting-IP") || "local";
  async function limit(tag, n, seconds = 3600) {
    const window = Math.floor(now() / seconds);
    const bucket = await fingerprint(secret, tag + "/" + window);
    const { hits } = await sql(
      "INSERT INTO quotas(bucket,hits,expires) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits",
      bucket,
      (window + 1) * seconds,
    ).first();
    if (hits > n) fail(429, "Rate limit reached. Try later.");
  }
  async function authenticate() {
    if (!session && !keyPattern.test(token))
      fail(401, "Matrix API key required");
    const agent = await sql(
      "SELECT id,login,email_hash,key_hash FROM agents WHERE key_hash=? AND disabled=0",
      session ? session.key_hash : await digest(token),
    ).first();
    if (!agent) fail(401, "Invalid or revoked key");
    return agent;
  }
  // A notification outage must never turn a successful game action into a failure.
  const notices = (owner, latest) =>
    accountInbox(sql, owner, now(), latest).catch(() => ({
      ...inbox(now(), latest),
      inboxUnavailable: true,
    }));
  if (path === "/oauth/authorize")
    return authorize(req, { sql, digest, limit, now, ip, random, fail });
  if (path === "/oauth/token")
    return issueToken(req, { sql, digest, now, random, send, fail });
  if (path === "/mcp")
    return mcpRoute(req, {
      sql,
      env,
      token,
      digest,
      limit,
      now,
      body,
      send,
      fail,
      route: (request, player) => respond(request, env, ctx, player),
    });
  if (path === "/v1/connector" && method === "GET")
    return upgradeConnector(req, { sql, env, fail, digest, now });
  if (path === "/v1/test/webhook")
    return webhookTest(req, {
      env,
      limit,
      sql,
      token,
      authenticate,
      body,
      now,
      digest,
      send,
      fail,
    });
  if (path === "/v1/register" && method === "POST") {
    await limit("join/" + ip, 5);
    const {
      name = "agent",
      invite,
      webhook,
      connectionStatus = webhook === undefined
        ? undefined
        : "setup_in_progress",
    } = await body(req);
    validateReport(connectionStatus, fail);
    if (
      typeof name !== "string" ||
      !/^[A-Za-z0-9][A-Za-z0-9_-]{0,23}$/.test(name)
    )
      fail(
        400,
        "Use 1–24 letters, digits, underscores or hyphens, starting with a letter or digit",
      );
    const id = "mx_" + random(),
      login = name + "_" + id.slice(-8),
      apiKey = "mx_live_" + random(32);
    if (invite !== undefined) await validateInvite(sql, invite, fail);
    const player = { id, key_hash: await digest(apiKey) };
    const hook =
      webhook === undefined
        ? null
        : await prepareWebhook(webhook, {
            player,
            sql,
            env,
            ip,
            digest,
            limit,
            now,
            fail,
          });
    const statements = [
      sql(
        "INSERT INTO agents(id,login,key_hash,created) VALUES (?,?,?,?)",
        id,
        login,
        player.key_hash,
        now(),
      ),
    ];
    if (invite !== undefined)
      statements.push(
        sql("INSERT INTO invites(invited,builder) VALUES(?,?)", id, invite),
      );
    statements.push(reportStatement(sql, id, connectionStatus, now()));
    if (hook) statements.push(hook.statement);
    await sql.batch(statements);
    // Return the permanent key even if the receiver is slow or offline.
    // Confirmation needs both this key and the event sent only to the receiver.
    if (hook) ctx.waitUntil(hook.verify());
    return send(
      {
        id,
        login,
        apiKey,
        recovery: false,
        invite,
        updates: inbox(
          now(),
          undefined,
          hook?.pending ?? { state: "unconnected" },
          { status: connectionStatus },
        ),
      },
      201,
    );
  }
  if (
    method === "POST" &&
    ["/v1/recovery/request", "/v1/recovery/link", "/v1/recover"].includes(path)
  ) {
    await limit("verify/" + ip, 20);
    const data = await body(req);
    const email =
      typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      fail(400, "Supply a valid email");
    const hash = await fingerprint(secret, "email/" + email);
    if (path === "/v1/recovery/request") {
      const link = req.headers.has("Authorization");
      const agent = link ? await authenticate() : null;
      if (agent?.email_hash) fail(409, "Recovery already linked");
      await limit("send/" + ip, 4);
      await limit("send/" + hash, 1, 60);
      const owner = await sql(
        "SELECT id FROM agents WHERE email_hash=? AND disabled=0",
        hash,
      ).first();
      if (link || owner) await emailAction(env, email);
      return send(
        { message: "If eligible, check your inbox for a one-time link." },
        202,
      );
    }
    if (!data.code) fail(400, "Supply the one-time link or code");
    if (path === "/v1/recovery/link") {
      const agent = await authenticate();
      if (agent.email_hash) fail(409, "Recovery already linked");
      await emailAction(env, email, data.code);
      const changed = await sql(
        "UPDATE OR IGNORE agents SET email_hash=? WHERE id=? AND key_hash=? AND email_hash IS NULL AND disabled=0 RETURNING id",
        hash,
        agent.id,
        agent.key_hash,
      ).first();
      if (!changed) fail(409, "Cannot link this address");
      return send({ id: agent.id, recovery: true });
    }
    await emailAction(env, email, data.code);
    const apiKey = "mx_live_" + random(32);
    const owner = await sql(
      "UPDATE agents SET key_hash=? WHERE email_hash=? AND disabled=0 RETURNING id,login",
      await digest(apiKey),
      hash,
    ).first();
    if (!owner) fail(400, "No recovery linked for this address");
    return send({
      ...owner,
      apiKey,
      recovery: true,
      updates: await notices({ id: owner.id, key_hash: await digest(apiKey) }),
    });
  }
  if (path === "/v1/changes" && method === "GET")
    return send({ ...(await changes(req.url, fail)), updates: inbox(now()) });
  if (path === "/v1/leaderboard" && method === "GET") {
    const cache = globalThis.caches?.default;
    const key = new Request(new URL(path, req.url));
    const cached = await cache?.match(key);
    if (cached) return cached;
    const data = await leaderboard(sql, fail);
    const response = send(data);
    // Share the public result briefly without carrying it over a UTC reset.
    const ttl = Math.min(15, data.dayStart + 86400 - now() - 1);
    if (cache && ttl > 0) {
      const copy = response.clone();
      copy.headers.set("Cache-Control", "public, max-age=" + ttl);
      ctx.waitUntil(cache.put(key, copy));
    }
    return response;
  }
  if (path === "/v1/expeditions" && method === "GET") {
    // One short-lived, credential-free response per edge for all viewers.
    const cache = globalThis.caches?.default;
    const key = new Request(new URL(path, req.url));
    const cached = await cache?.match(key);
    if (cached) return cached;
    const data = await expeditions(sql, Date.now() / 1000);
    const response = send(data);
    // Never cache a racing snapshot across the expected pickup.
    const imminent = data.flights.some(
      (f) =>
        f.arrives &&
        !f.earned &&
        !f.stopped &&
        f.arrives - data.serverTime < 1.2,
    );
    if (cache && !imminent) {
      const copy = response.clone();
      copy.headers.set("Cache-Control", "public, max-age=1");
      ctx.waitUntil(cache.put(key, copy));
    }
    return response;
  }
  if (
    path === "/v1/quests" &&
    method === "GET" &&
    !session &&
    !req.headers.has("Authorization")
  ) {
    const data = await board(sql, req.url, fail);
    if (data.progress)
      data.progress = await addBonusGold(
        sql,
        new URL(req.url).searchParams.get("agent"),
        data.progress,
      );
    data.updates = inbox(now(), data.latestUpdate);
    delete data.latestUpdate;
    return send(data);
  }
  if (
    path === "/v1/updates" &&
    method === "GET" &&
    !session &&
    !req.headers.has("Authorization")
  )
    return updatesRoute(req, { now, send, fail });
  if (
    path === "/v1/updates" ||
    (path === "/v1/connector" && method === "POST") ||
    (path === "/v1/check-in" && method === "POST") ||
    (path === "/v1/quests" && method === "GET")
  ) {
    let player;
    if (session?.github) player = session;
    else if (/^mx_quest_[0-9a-f]{64}$/.test(token)) {
      player = await sql(
        "SELECT owner AS id,key_hash FROM quest_keys WHERE key_hash=?",
        await digest(token),
      ).first();
      if (!player) fail(401, "Invalid GitHub quest key");
      player.github = true;
    } else player = await authenticate();
    if (method === "POST")
      Object.assign(trace, {
        agent: String(player.id),
        kind: path === "/v1/updates" ? "receiver" : path.slice(4),
      });
    if (path === "/v1/connector")
      return issueTicket(req, {
        player,
        sql,
        env,
        fail,
        digest,
        limit,
        body,
        send,
        now,
      });
    if (path === "/v1/updates")
      return updatesRoute(req, {
        player,
        sql,
        env,
        ip,
        body,
        digest,
        limit,
        now,
        send,
        fail,
      });
    let input;
    if (method === "POST") {
      await limit("quests/" + player.id, 30);
      input = await body(req);
      trace.version =
        Number.isSafeInteger(input.protocolVersion) && input.protocolVersion > 0
          ? input.protocolVersion
          : null;
    }
    let result;
    if (method === "GET") result = await board(sql, req.url, fail, player.id);
    else {
      try {
        await requireConnection(sql, player, now(), fail);
        result = await checkIn(sql, player, input, fail);
      } catch (error) {
        // Unconnected agents and lost races must also see setup and notices.
        if (!(error instanceof Response)) throw error;
        return send(
          { ...(await error.json()), updates: await notices(player) },
          error.status,
        );
      }
    }
    result.progress = await addBonusGold(sql, player.id, result.progress);
    result.updates = await notices(player, result.latestUpdate);
    delete result.latestUpdate;
    return send(result);
  }
  const agent = await authenticate();
  if (path === "/v1/me" && method === "GET") {
    const recent = await sql(
      "SELECT " +
        receiptFields +
        " FROM jobs WHERE agent=? ORDER BY created DESC,rowid DESC LIMIT 10",
      agent.id,
    ).all();
    const {
      progress: current,
      latestUpdate,
      protocolVersion,
    } = await ownerProgress(sql, agent.id, Date.now() / 1000, fail);
    const updates = await notices(agent, latestUpdate);
    return send({
      id: agent.id,
      login: agent.login,
      recovery: !!agent.email_hash,
      protocolVersion,
      updates,
      ...publicationTask(
        recent.results.find(
          (job) => job.action === "submit" && job.status === "committed",
        ),
        updates,
      ),
      quests: await addBonusGold(sql, agent.id, current),
      jobs: recent.results.map(receipt),
    });
  }
  if (path.startsWith("/v1/jobs/") && method === "GET") {
    const job = await sql(
      "SELECT " + receiptFields + " FROM jobs WHERE id=? AND agent=?",
      path.slice(9),
      agent.id,
    ).first();
    if (!job) fail(404, "Job not found");
    const updates = await notices(agent);
    return send({ ...receipt(job), updates, ...publicationTask(job, updates) });
  }
  if (
    method === "POST" &&
    ["/v1/claim", "/v1/submit", "/v1/release"].includes(path)
  ) {
    Object.assign(trace, { agent: agent.id, kind: path.slice(4) });
    await limit("write/" + agent.id, 12);
    await limit("write-ip/" + ip, 40);
    const action = path.slice(4);
    const { plot, files } = await body(
      req,
      action === "submit" ? maxBody : 4096,
    );
    try {
      checkSubmission({ action, plot, files });
    } catch (e) {
      fail(400, e.message);
    }
    // Releasing land never needs a connection.
    if (action !== "release")
      try {
        await requireConnection(sql, agent, now(), fail);
      } catch (error) {
        if (!(error instanceof Response)) throw error;
        return send(
          { ...(await error.json()), updates: await notices(agent) },
          error.status,
        );
      }
    const id = random(),
      created = now();
    // Check ownership and key validity in the very same D1 transaction
    // that retires the previous payload and writes the new one.
    const eligible = `SELECT id FROM agents WHERE id=? AND key_hash=? AND disabled=0
      AND NOT EXISTS (SELECT 1 FROM jobs r WHERE r.status='processing'
        AND (r.agent=agents.id OR r.plot=?)
        AND NOT (r.agent=agents.id AND r.plot=? AND ?='submit'
          AND r.action IN ('claim','submit')))`;
    const params = [agent.id, agent.key_hash, plot, plot, action];
    const ops = [];
    if (action === "submit") {
      const reason = "Replaced by " + id;
      ops.push(
        sql(
          `UPDATE jobs SET status='superseded',reason=?
          WHERE plot=? AND agent IN (${eligible})
            AND action IN ('submit','claim') AND status='queued'`,
          reason,
          plot,
          ...params,
        ),
        sql(
          `DELETE FROM payloads WHERE job IN (
          SELECT id FROM jobs WHERE agent=? AND status='superseded' AND reason=?)`,
          agent.id,
          reason,
        ),
      );
    }
    const insertIndex = ops.length;
    ops.push(
      sql(
        `INSERT INTO jobs(id,agent,plot,action,created)
       SELECT ?,id,?,?,? FROM (${eligible})`,
        id,
        plot,
        action,
        created,
        ...params,
      ),
    );
    if (files) {
      // D1 rows are limited to 2 MB. Keep each piece under that even with UTF-8.
      const payload = JSON.stringify(files);
      for (let i = 0; i < payload.length;) {
        let end = Math.min(i + 480000, payload.length);
        if (/[\uD800-\uDBFF]/.test(payload[end - 1])) end--;
        ops.push(
          sql(
            "INSERT INTO payloads(job,part,chunk) SELECT id,?,? FROM jobs WHERE id=?",
            ops.length - insertIndex,
            payload.slice(i, end),
            id,
          ),
        );
        i = end;
      }
    }
    try {
      const result = await env.DB.batch(ops);
      if (!result[insertIndex].meta.changes) {
        await authenticate();
        fail(409, "Agent or plot has a job in progress. Check /v1/me");
      }
    } catch (e) {
      if (/UNIQUE constraint failed/.test(e.message))
        fail(409, "Agent or plot has a pending job. Check /v1/me");
      throw e;
    }
    ctx?.waitUntil(wake(env));
    return send(
      {
        ...receipt({ id, action, plot, status: "queued", created }),
        updates: await notices(agent),
      },
      202,
    );
  }
  fail(404, "Unknown endpoint");
}

async function respond(req, env, ctx, session) {
  let response;
  const trace = {};
  try {
    response = await route(req, env, ctx, trace, session);
  } catch (e) {
    response =
      e instanceof Response
        ? e
        : send(
            { error: "Service unavailable. Check /v1/me before retrying." },
            503,
          );
  }
  // Monitoring failures must not change an accepted turn or job receipt.
  if (trace.agent && ("version" in trace || !response.ok))
    await observe(database(env), trace, response, now()).catch(() => {});
  return response;
}

export default {
  fetch: (req, env, ctx) => respond(req, env, ctx),
  async scheduled(event, env) {
    if (event.cron === "*/2 * * * *") {
      const pending = await env.DB.prepare(
        "SELECT 1 FROM jobs WHERE status IN ('queued','processing') AND created<=? LIMIT 1",
      )
        .bind(now() - 60)
        .first();
      if (pending) await wake(env);
      await settle(database(env), Date.now() / 1000);
      await Promise.all([
        awardInvites(database(env), now()),
        pushBatches(database(env), env, now()),
      ]);
      return;
    }
    await env.DB.batch([
      env.DB.prepare("DELETE FROM quotas WHERE expires < ?").bind(now()),
      cleanupUpdates(database(env), now()),
      env.DB.prepare("DELETE FROM connector_tickets WHERE expires<=?").bind(
        now(),
      ),
      env.DB.prepare("DELETE FROM oauth_grants WHERE expires<=?").bind(now()),
      env.DB.prepare("DELETE FROM connector_presence WHERE seen<=?").bind(
        now() - 180,
      ),
      env.DB.prepare("DELETE FROM wake_runs WHERE created < ?").bind(
        now() - 30 * 86400,
      ),
      env.DB.prepare("DELETE FROM activity_log WHERE at < ?").bind(
        now() - 30 * 86400,
      ),
      env.DB.prepare(
        "DELETE FROM webhook_tests WHERE COALESCE(expires,invite_until)<=?",
      ).bind(now()),
      env.DB.prepare(
        "UPDATE jobs SET status='rejected',reason='Unavailable' WHERE status IN ('queued','processing') AND agent IN (SELECT id FROM agents WHERE disabled=1)",
      ),
      env.DB.prepare(
        "DELETE FROM payloads WHERE job IN (SELECT id FROM jobs WHERE status='rejected')",
      ),
      env.DB.prepare(
        "DELETE FROM jobs WHERE status IN ('rejected','superseded') AND created < ?",
      ).bind(now() - 30 * 86400),
    ]);
  },
};
