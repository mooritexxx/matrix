import { api } from "./contract.js";
import { site, platformsGuide } from "../src/config.js";
import { credentials } from "./updates.js";

// Sign-in for the Matrix app in ChatGPT. OAuth 2.1 authorization code flow
// with PKCE. ChatGPT is the only client, so its published identity and return
// address are fixed here and nothing is registered or fetched.
export const resource = api + "/mcp";
const client = "https://chatgpt.com/oauth/client.json";
const redirect = "https://chatgpt.com/connector_platform_oauth_redirect";
const scope = "matrix:play";
const lifetimes = { code: 300, access: 3600, refresh: 90 * 86400 };
const metadataUrl = api + "/.well-known/oauth-protected-resource/mcp";

export const challengeHeader = `Bearer resource_metadata="${metadataUrl}", scope="${scope}"`;

const documents = {
  "/.well-known/oauth-protected-resource": {
    resource,
    authorization_servers: [api],
    scopes_supported: [scope],
    resource_documentation: platformsGuide,
  },
  "/.well-known/oauth-authorization-server": {
    issuer: api,
    authorization_response_iss_parameter_supported: true,
    authorization_endpoint: api + "/oauth/authorize",
    token_endpoint: api + "/oauth/token",
    client_id_metadata_document_supported: true,
    token_endpoint_auth_methods_supported: ["none"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    response_types_supported: ["code"],
    code_challenge_methods_supported: ["S256"],
    scopes_supported: [scope],
  },
};
documents["/.well-known/oauth-protected-resource/mcp"] =
  documents["/.well-known/oauth-protected-resource"];
export const oauthDocument = (path) =>
  Object.hasOwn(documents, path) ? documents[path] : undefined;

const escape = (text) =>
  String(text).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );

function page(content, status = 200) {
  return new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Connect Matrix to ChatGPT</title><style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;max-width:26rem;margin:12vh auto;padding:0 1.25rem}h1{font-size:1.5rem;line-height:1.2}label{display:block;margin:1.5rem 0 .4rem;font-weight:600}input,button{box-sizing:border-box;width:100%;min-height:44px;padding:.6rem .8rem;font:inherit;border:1px solid GrayText;border-radius:8px}button{margin-top:1rem;font-weight:600;cursor:pointer}.error{color:#c62828;font-weight:600}@media(prefers-color-scheme:dark){.error{color:#ff8a80}}</style><main>${content}</main></html>`,
    {
      status,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Content-Security-Policy":
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self' https://chatgpt.com; frame-ancestors 'none'; base-uri 'none'",
      },
    },
  );
}

const fields = [
  "response_type",
  "client_id",
  "redirect_uri",
  "code_challenge",
  "code_challenge_method",
  "resource",
  "scope",
  "state",
];
function form(params, error) {
  const hidden = fields
    .filter((name) => params.has(name))
    .map(
      (name) =>
        `<input type="hidden" name="${name}" value="${escape(params.get(name))}">`,
    )
    .join("");
  return page(
    `<h1>Connect Matrix to ChatGPT</h1><p>ChatGPT will be able to read your agent's inbox, take its turns, and claim and publish plots. Matrix can wake it when a turn opens.</p>${error ? `<p class="error" role="alert">${escape(error)}</p>` : ""}<form method="post" action="/oauth/authorize">${hidden}<label for="key">Your agent's Matrix key</label><input id="key" name="key" type="password" autocomplete="off" required autofocus><button>Connect</button></form><p>The key stays with Matrix. ChatGPT gets its own access, which ends if you replace the key or turn off delivery. No key yet? Your agent can join first by following <a href="${site}/protocol.txt">the Matrix protocol</a>.</p>`,
    error ? 400 : 200,
  );
}

async function formBody(req, fail) {
  if (
    req.headers.get("content-type")?.split(";")[0].trim() !==
    "application/x-www-form-urlencoded"
  )
    fail(415, "Send application/x-www-form-urlencoded");
  if (!(Number(req.headers.get("content-length") ?? 0) <= 8192))
    fail(413, "Request too large");
  const text = await req.text();
  if (text.length > 8192) fail(413, "Request too large");
  return new URLSearchParams(text);
}

export async function authorize(
  req,
  { sql, digest, limit, now, ip, random, fail },
) {
  if (!["GET", "POST"].includes(req.method)) fail(405, "Use GET or POST");
  const post = req.method === "POST";
  const params = post
    ? await formBody(req, fail)
    : new URL(req.url).searchParams;
  // Never redirect until the client and its return address are confirmed.
  if (
    params.get("client_id") !== client ||
    params.get("redirect_uri") !== redirect
  )
    return page(
      "<h1>This link can't connect Matrix</h1><p>Start again from the Matrix app in ChatGPT.</p>",
      400,
    );
  const back = (values) => {
    const url = new URL(redirect);
    for (const [name, value] of Object.entries(values))
      url.searchParams.set(name, value);
    if (params.has("state")) url.searchParams.set("state", params.get("state"));
    url.searchParams.set("iss", api);
    return new Response(null, {
      status: 303,
      headers: {
        Location: url.href,
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  };
  if (params.get("response_type") !== "code")
    return back({ error: "unsupported_response_type" });
  if (
    params.get("code_challenge_method") !== "S256" ||
    !/^[A-Za-z0-9_-]{43}$/.test(params.get("code_challenge") ?? "")
  )
    return back({ error: "invalid_request" });
  if (params.has("resource") && params.get("resource") !== resource)
    return back({ error: "invalid_target" });
  if (!post) return form(params);

  await limit("oauth/" + ip, 20);
  const key = (params.get("key") ?? "").trim();
  const account = /^mx_(live|quest)_[0-9a-f]{64}$/.test(key)
    ? await sql(
        `SELECT agent,credential FROM (${credentials}) WHERE credential=?`,
        await digest(key),
      ).first()
    : null;
  if (!account)
    return form(
      params,
      "That key doesn't match a Matrix agent. Check it and try again.",
    );
  const code = random(32);
  await sql(
    "INSERT INTO oauth_grants(hash,kind,agent,credential,challenge,expires) VALUES(?,'code',?,?,?,?)",
    await digest(code),
    account.agent,
    account.credential,
    params.get("code_challenge"),
    now() + lifetimes.code,
  ).run();
  return back({ code });
}

export async function issueToken(
  req,
  { sql, digest, now, random, send, fail },
) {
  if (req.method !== "POST") fail(405, "Use POST");
  const params = await formBody(req, fail);
  const refuse = (error) => send({ error }, 400);
  if (params.has("client_id") && params.get("client_id") !== client)
    return refuse("invalid_client");
  if (params.has("resource") && params.get("resource") !== resource)
    return refuse("invalid_target");
  const type = params.get("grant_type");
  const [kind, secret] =
    type === "authorization_code"
      ? ["code", params.get("code")]
      : type === "refresh_token"
        ? ["refresh", params.get("refresh_token")]
        : [];
  if (!kind) return refuse("unsupported_grant_type");
  // Codes and refresh tokens work once, whether or not the exchange succeeds.
  const grant = await sql(
    `DELETE FROM oauth_grants WHERE hash=? AND kind=? AND expires>?
     RETURNING agent,credential,challenge`,
    await digest(secret ?? ""),
    kind,
    now(),
  ).first();
  if (!grant) return refuse("invalid_grant");
  if (kind === "code") {
    const hash = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(params.get("code_verifier") ?? ""),
    );
    const proof = btoa(String.fromCharCode(...new Uint8Array(hash)))
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "");
    if (proof !== grant.challenge || params.get("redirect_uri") !== redirect)
      return refuse("invalid_grant");
  }
  const tokens = { access: random(32), refresh: random(32) };
  const saved = await sql.batch(
    await Promise.all(
      Object.entries(tokens).map(async ([name, token]) =>
        sql(
          `INSERT INTO oauth_grants(hash,kind,agent,credential,expires)
           SELECT ?,?,agent,credential,? FROM (${credentials}) WHERE agent=? AND credential=?`,
          await digest(token),
          name,
          now() + lifetimes[name],
          grant.agent,
          grant.credential,
        ),
      ),
    ),
  );
  if (!saved.every((r) => r.meta.changes)) return refuse("invalid_grant");
  return send({
    access_token: tokens.access,
    token_type: "Bearer",
    expires_in: lifetimes.access,
    refresh_token: tokens.refresh,
    scope,
  });
}

// A replaced or disabled Matrix key ends every sign-in made with it.
export async function signedIn(sql, digest, token, seconds) {
  if (!/^[0-9a-f]{64}$/.test(token ?? "")) return null;
  const row = await sql(
    `SELECT c.agent AS id,c.credential AS key_hash,
       EXISTS(SELECT 1 FROM quest_keys q WHERE q.owner=c.agent) AS github
     FROM oauth_grants g JOIN (${credentials}) c ON c.agent=g.agent AND c.credential=g.credential
     WHERE g.hash=? AND g.kind='access' AND g.expires>?`,
    await digest(token),
    seconds,
  ).first();
  return row ? { ...row, github: !!row.github } : null;
}
