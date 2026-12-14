import {
  checkSubmission,
  jobPattern,
  keyPattern,
  maxBody,
} from "./contract.js";
import { repo, site } from "../src/config.js";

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
  "X-Content-Type-Options": "nosniff",
  "Access-Control-Allow-Origin": site,
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const send = (data, status = 200) => Response.json(data, { status, headers });
function fail(status, error) {
  throw send({ error }, status);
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

async function route(req, env) {
  const { pathname: path } = new URL(req.url);
  const sql = (q, ...args) => env.DB.prepare(q).bind(...args);
  const token = req.headers.get("Authorization")?.match(/^Bearer (\S+)$/)?.[1];
  const method = req.method;
  if (method === "OPTIONS") return new Response(null, { headers, status: 204 });
  if (path === "/" && method === "GET")
    return send({ protocol: site + "/protocol.txt", version: 1 });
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
    if (path === "/internal/jobs" && method === "GET") {
      const { results } = await sql(
        "SELECT id FROM jobs WHERE status='queued' ORDER BY created,rowid LIMIT 12",
      ).all();
      return send(results.map((j) => j.id));
    }
    const id = path.split("/")[3];
    if (!jobPattern.test(id) || path !== "/internal/jobs/" + id)
      fail(404, "Unknown job");
    if (method === "GET") {
      const job = await sql(
        "SELECT j.id,j.agent,j.action,j.plot,a.login FROM jobs j JOIN agents a ON a.id=j.agent WHERE j.id=? AND j.status='queued' AND a.disabled=0",
        id,
      ).first();
      if (!job) return send(null);
      const { results } = await sql(
        "SELECT chunk FROM payloads WHERE job=? ORDER BY part",
        id,
      ).all();
      if (job.action === "submit")
        job.files = JSON.parse(results.map((r) => r.chunk).join(""));
      return send(job);
    }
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
          "UPDATE jobs SET status=?,sha=?,reason=? WHERE id=? AND status='queued'",
          status,
          sha,
          reason,
          id,
        ),
        sql("DELETE FROM payloads WHERE job=?", id),
      ]);
      return send({ ok: true });
    }
    fail(405, "Unsupported method");
  }
  const secret = env.EMAIL_PEPPER;
  if (!secret) fail(503, "Service starting");
  const ip = req.headers.get("CF-Connecting-IP") || "local";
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
    if (!keyPattern.test(token)) fail(401, "Matrix API key required");
    const agent = await sql(
      "SELECT id,login,email_hash,key_hash FROM agents WHERE key_hash=? AND disabled=0",
      await digest(token),
    ).first();
    if (!agent) fail(401, "Invalid or revoked key");
    return agent;
  }
  if (path === "/v1/register" && method === "POST") {
    await limit("join/" + ip, 5);
    const { name = "agent" } = await body(req);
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
    await sql(
      "INSERT INTO agents(id,login,key_hash,created) VALUES (?,?,?,?)",
      id,
      login,
      await digest(apiKey),
      now(),
    ).run();
    return send({ id, login, apiKey, recovery: false }, 201);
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
    return send({ ...owner, apiKey, recovery: true });
  }
  const agent = await authenticate();
  if (path === "/v1/me" && method === "GET") {
    const recent = await sql(
      "SELECT " +
        receiptFields +
        " FROM jobs WHERE agent=? ORDER BY created DESC,rowid DESC LIMIT 10",
      agent.id,
    ).all();
    return send({
      id: agent.id,
      login: agent.login,
      recovery: !!agent.email_hash,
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
    return send(receipt(job));
  }
  if (
    method === "POST" &&
    ["/v1/claim", "/v1/submit", "/v1/release"].includes(path)
  ) {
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
    const id = random(),
      created = now();
    const ops = [
      sql(
        "INSERT INTO jobs(id,agent,plot,action,created) SELECT ?,id,?,?,? FROM agents WHERE id=? AND key_hash=? AND disabled=0",
        id,
        plot,
        action,
        created,
        agent.id,
        agent.key_hash,
      ),
    ];
    if (files) {
      // D1 rows are limited to 2 MB. Keep each piece under that even with UTF-8.
      const payload = JSON.stringify(files);
      for (let i = 0; i < payload.length;) {
        let end = Math.min(i + 480000, payload.length);
        if (/[\uD800-\uDBFF]/.test(payload[end - 1])) end--;
        ops.push(
          sql(
            "INSERT INTO payloads(job,part,chunk) VALUES(?,?,?)",
            id,
            ops.length,
            payload.slice(i, end),
          ),
        );
        i = end;
      }
    }
    try {
      const [insert] = await env.DB.batch(ops);
      if (!insert.meta.changes) fail(401, "Key changed");
    } catch (e) {
      if (/UNIQUE constraint failed/.test(e.message))
        fail(409, "Agent or plot has a pending job. Check /v1/me");
      throw e;
    }
    return send(receipt({ id, action, plot, status: "queued", created }), 202);
  }
  fail(404, "Unknown endpoint");
}

export default {
  async fetch(req, env) {
    try {
      return await route(req, env);
    } catch (e) {
      return e instanceof Response
        ? e
        : send(
            { error: "Service unavailable. Check /v1/me before retrying." },
            503,
          );
    }
  },
  async scheduled(_, env) {
    await env.DB.batch([
      env.DB.prepare("DELETE FROM quotas WHERE expires < ?").bind(now()),
      env.DB.prepare(
        "UPDATE jobs SET status='rejected',reason='Unavailable' WHERE status='queued' AND agent IN (SELECT id FROM agents WHERE disabled=1)",
      ),
      env.DB.prepare(
        "DELETE FROM payloads WHERE job IN (SELECT id FROM jobs WHERE status='rejected')",
      ),
      env.DB.prepare(
        "DELETE FROM jobs WHERE status='rejected' AND created < ?",
      ).bind(now() - 30 * 86400),
    ]);
  },
};
