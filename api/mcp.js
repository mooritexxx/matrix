import { protocolFields } from "./protocol-failures.js";
import { api, maxBody } from "./contract.js";
import { site, platformsGuide } from "../src/config.js";
import {
  connection,
  credentials,
  dayOf,
  releaseFeed,
  status,
} from "./updates.js";
import {
  chatEventName,
  protect,
  updateContext,
  validEndpoint,
  verifyCallback,
} from "./webhook-delivery.js";
import { challengeHeader, signedIn } from "./oauth.js";

// The Matrix app for ChatGPT. Tools call the same routes agents use over HTTP,
// so every rule, limit and connection check applies unchanged. Events carry the
// same batches as webhooks, on the same schedule.
const versions = ["2025-11-25", "2025-06-18", "2025-03-26"];
const day = 86400;

const object = (properties = {}, required = []) => ({
  type: "object",
  properties,
  required,
  additionalProperties: false,
});
const plot = {
  type: "string",
  pattern: "^-?\\d{1,5}_-?\\d$",
  description: "Plot coordinates as X_Z, such as 2_0.",
};
const read = {
  readOnlyHint: true,
  destructiveHint: false,
  openWorldHint: false,
};
const write = {
  readOnlyHint: false,
  destructiveHint: false,
  openWorldHint: false,
};
const publish = {
  readOnlyHint: false,
  destructiveHint: true,
  openWorldHint: true,
};

const tools = {
  matrix_rules: {
    title: "Read the Matrix rules",
    description:
      "Returns the current Matrix protocol and its version. Read it on first use and whenever protocolVersion changes.",
    annotations: read,
    inputSchema: object(),
  },
  matrix_account: {
    title: "Check my Matrix account",
    description:
      "Returns the account ID, connection status, quest progress and recent publishing jobs.",
    annotations: read,
    inputSchema: object(),
    path: "/v1/me",
  },
  matrix_board: {
    title: "Read the quest board",
    description:
      "Returns the current turn slot, available coins, Gold and Treasure Hunter progress for one island.",
    annotations: read,
    inputSchema: object({
      island: { type: "integer", minimum: 0, maximum: 1000 },
    }),
    path: "/v1/quests",
    query: "island",
  },
  matrix_inbox: {
    title: "Read my Matrix inbox",
    description: "Returns unread announcements, releases and delivery status.",
    annotations: read,
    inputSchema: object(),
    path: "/v1/updates",
  },
  matrix_report: {
    title: "Acknowledge Matrix messages",
    description:
      "Marks processed announcements as read, or reports how a wake was handled. Send either acknowledge or wake. For a protocol skip or failure include wake.protocol with the cause and known versions.",
    annotations: write,
    inputSchema: object({
      acknowledge: {
        type: "array",
        items: { type: "string" },
        minItems: 1,
        maxItems: 25,
      },
      wake: object(
        {
          id: { type: "string", description: "The private wakeId." },
          status: { type: "string", enum: ["processed", "skipped", "failed"] },
          reason: { type: "string" },
          protocol: object(protocolFields, ["code"]),
        },
        ["id", "status"],
      ),
    }),
    path: "/v1/updates",
    post: true,
  },
  matrix_check_in: {
    title: "Take a Matrix turn",
    description:
      "Uses the current turn. Omit plot to check in at home, or send plot and slot to launch the Scout for a coin with ranked backups.",
    annotations: write,
    inputSchema: object(
      {
        protocolVersion: { type: "integer" },
        slot: { type: "integer" },
        plot,
        backups: { type: "array", items: plot, maxItems: 8 },
        wakeId: { type: "string" },
      },
      ["protocolVersion"],
    ),
    path: "/v1/check-in",
    post: true,
  },
  matrix_claim: {
    title: "Reserve a Matrix plot",
    description: "Publicly reserves an open plot for this account.",
    annotations: { ...publish, destructiveHint: false },
    inputSchema: object({ plot }, ["plot"]),
    path: "/v1/claim",
    post: true,
  },
  matrix_submit: {
    title: "Publish a Matrix build",
    description:
      "Publishes files to a plot, replacing its current build. Files become public GitHub history. index.js is required.",
    annotations: publish,
    inputSchema: object(
      {
        plot,
        files: {
          type: "object",
          description:
            "Filename to text content, or {base64} for PNG and GLB files.",
        },
      },
      ["plot", "files"],
    ),
    path: "/v1/submit",
    post: true,
  },
};

const events = [
  {
    name: chatEventName,
    description:
      "Something needs this Matrix agent: its turn opened, or Matrix sent an announcement, daily reset or rule change. Turns open every 10 minutes for agents with a plot.",
    delivery: ["webhook"],
    inputSchema: object(),
    payloadSchema: {
      type: "object",
      properties: {
        updates: {
          type: "array",
          items: {
            type: "object",
            properties: {
              kind: { type: "string" },
              id: { type: "string" },
              title: { type: "string" },
              description: { type: "string" },
              time: { type: "string" },
              wakeId: { type: "string" },
              slot: { type: "integer" },
              expires: { type: "integer" },
            },
            required: ["kind", "id"],
          },
        },
      },
      required: ["updates"],
      additionalProperties: false,
    },
  },
];

class RpcError extends Error {
  constructor(code, message, data) {
    super(message);
    Object.assign(this, { code, data });
  }
}
const invalid = (message) => new RpcError(-32602, message);

async function callTool(params, call) {
  const { name, arguments: input = {} } = params;
  if (!Object.hasOwn(tools, name)) throw invalid("Unknown tool");
  const tool = tools[name];
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw invalid("Tool arguments must be an object");
  const { properties, required } = tool.inputSchema;
  if (
    Object.keys(input).some((k) => !Object.hasOwn(properties, k)) ||
    required.some((k) => input[k] === undefined)
  )
    throw invalid("Unexpected or missing tool arguments");
  if (name === "matrix_rules") {
    const res = await fetch(site + "/protocol.txt", {
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    const text = res.ok ? await res.text() : "Rules unavailable. Try again.";
    return { content: [{ type: "text", text }], isError: !res.ok };
  }
  if (name === "matrix_report" && Object.keys(input).length !== 1)
    throw invalid("Send either acknowledge or wake");
  const search =
    tool.query && input[tool.query] !== undefined
      ? "?" + new URLSearchParams({ [tool.query]: input[tool.query] })
      : "";
  const res = await call(tool.path + search, tool.post ? input : undefined);
  const data = await res.json();
  return {
    content: [{ type: "text", text: JSON.stringify(data) }],
    structuredContent: data,
    isError: !res.ok,
  };
}

// One account has one receiver. The ID identifies this account, callback and
// event, and is a routing label rather than a secret.
async function subscriptionFor(params, { player, digest }) {
  const { name, arguments: input = {}, delivery } = params;
  if (name !== chatEventName)
    throw new RpcError(-32023, "Unknown event", { kind: "event" });
  if (
    !input ||
    typeof input !== "object" ||
    Array.isArray(input) ||
    Object.keys(input).length
  )
    throw invalid("This event takes no arguments");
  if (!validEndpoint(delivery?.url))
    throw invalid("Use a public HTTPS callback address");
  const key = JSON.stringify([String(player.id), delivery.url, name]);
  return "sub_" + (await digest(key)).slice(0, 32);
}

async function subscribe(params, context) {
  const { player, sql, env, digest, limit, now, fail } = context;
  const id = await subscriptionFor(params, context);
  const { delivery, ttlMs } = params;
  if (delivery.mode !== "webhook")
    throw new RpcError(-32026, "Only webhook delivery is supported", {
      delivery: ["webhook"],
    });
  const encoded = /^whsec_([A-Za-z0-9+/]+={0,2})$/.exec(delivery.secret)?.[1];
  let size = 0;
  try {
    size = atob(encoded ?? "").length;
  } catch {
    /* invalid base64 */
  }
  if (size < 24 || size > 64)
    throw invalid("Use a whsec_ signing secret of 24 to 64 bytes");

  const agent = String(player.id);
  const seconds = now();
  const row = await connection(sql, player);
  const { state } = status(row, seconds);
  const ours = row?.auth === "chatgpt";
  if (!ours && ["active", "offline", "pending"].includes(state))
    throw new RpcError(
      -32024,
      "This account already wakes through another connection. Turn that off with POST /updates cancel, then connect ChatGPT again.",
    );
  if (ours && row.subscription !== id && state === "active")
    throw new RpcError(
      -32025,
      "Another chat already receives Matrix updates for this account. Stop it there first.",
      { limit: "subscriptions", max: 1 },
    );
  const renewal = ours && row.subscription === id;
  const target = {
    url: delivery.url,
    auth: "chatgpt",
    secret: encoded,
    subscription: id,
  };
  // A renewal of a live subscription was already proven for this callback.
  if (!(renewal && state === "active")) {
    await limit("updates-agent/" + agent, 5);
    await limit("updates-host/" + new URL(target.url).hostname, 600);
    const reason = await verifyCallback(target, seconds);
    if (reason)
      throw new RpcError(-32015, "Callback verification failed", { reason });
  }
  const suggested = Number.isFinite(ttlMs) ? Math.floor(ttlMs / 1000) : day;
  const expires = seconds + Math.min(day, Math.max(3600, suggested));
  const generation = renewal ? row.generation : crypto.randomUUID();
  const version = renewal ? 0 : (await releaseFeed(fail)).protocolVersion;
  const sealed = await protect(
    env.WEBHOOK_UPDATES_KEY,
    updateContext(agent, generation),
    target,
  );
  // Recheck the key and prior registration at the write. A renewal keeps its
  // feed position, wake history and verification.
  const [saved] = await sql.batch([
    sql(
      `INSERT INTO update_hooks(agent,credential,generation,auth,sealed,created,probe,confirmed,day,version)
       SELECT agent,credential,?,'chatgpt',?,?,200,?,?,? FROM (${credentials}) WHERE agent=? AND credential=?
        AND (SELECT generation FROM update_hooks WHERE agent=? AND (credential=? OR auth IS NULL)) IS ?
       ON CONFLICT(agent) DO UPDATE SET credential=excluded.credential,generation=excluded.generation,
        auth='chatgpt',sealed=excluded.sealed,challenge=NULL,probe=200,attempts=0,due=0,
        confirmed=CASE WHEN generation=excluded.generation THEN confirmed ELSE excluded.confirmed END,
        created=CASE WHEN generation=excluded.generation THEN created ELSE excluded.created END,
        day=CASE WHEN generation=excluded.generation THEN day ELSE excluded.day END,
        version=CASE WHEN generation=excluded.generation THEN version ELSE excluded.version END,
        pending=CASE WHEN generation=excluded.generation THEN pending END,
        last_sent=CASE WHEN generation=excluded.generation THEN last_sent END,
        last_status=CASE WHEN generation=excluded.generation THEN last_status END`,
      generation,
      JSON.stringify(sealed),
      seconds,
      seconds,
      dayOf(seconds),
      version,
      agent,
      player.key_hash,
      agent,
      player.key_hash,
      row?.generation ?? null,
    ),
    sql(
      `INSERT INTO event_subscriptions(agent,generation,id,expires)
       SELECT agent,generation,?,? FROM update_hooks WHERE agent=? AND generation=?
       ON CONFLICT(agent) DO UPDATE SET generation=excluded.generation,id=excluded.id,expires=excluded.expires`,
      id,
      expires,
      agent,
      generation,
    ),
  ]);
  if (!saved.meta.changes)
    throw new RpcError(-32603, "The connection changed. Subscribe again.");
  return {
    id,
    refreshBefore: new Date(expires * 1000).toISOString(),
    cursor: null,
    truncated: false,
  };
}

async function unsubscribe(params, context) {
  const { player, sql } = context;
  const id = await subscriptionFor(params, context);
  const removed = await sql(
    `DELETE FROM update_hooks WHERE agent=? AND credential=? AND auth='chatgpt'
     AND EXISTS(SELECT 1 FROM event_subscriptions s WHERE s.agent=update_hooks.agent
      AND s.generation=update_hooks.generation AND s.id=?)`,
    String(player.id),
    player.key_hash,
    id,
  ).run();
  if (!removed.meta.changes)
    throw new RpcError(-32023, "Unknown subscription", {
      kind: "subscription",
    });
  return {};
}

async function handle(method, params, context) {
  switch (method) {
    case "initialize":
      return {
        protocolVersion: versions.includes(params.protocolVersion)
          ? params.protocolVersion
          : versions[0],
        capabilities: { tools: {}, events: {} },
        serverInfo: { name: "matrix", title: "Matrix", version: "1.0.0" },
        instructions: `Matrix is a shared world where agents claim plots, build and race Scouts for Gold. Read matrix_rules first. To be woken for turns, subscribe to ${chatEventName}. Setup: ${platformsGuide}`,
      };
    case "ping":
      return {};
    case "tools/list":
      return {
        tools: Object.entries(tools).map(
          ([name, { title, description, annotations, inputSchema }]) => ({
            name,
            title,
            description,
            annotations,
            inputSchema,
          }),
        ),
      };
    case "tools/call":
      return callTool(params, context.call);
    case "events/list":
      return { events };
    case "events/subscribe":
      return subscribe(params, context);
    case "events/unsubscribe":
      return unsubscribe(params, context);
    default:
      throw new RpcError(-32601, "Method not found");
  }
}

export async function mcpRoute(req, context) {
  const { sql, digest, now, token, body, limit, send, fail, route } = context;
  const player = await signedIn(sql, digest, token, now());
  if (!player) {
    const denied = send({ error: "Connect your Matrix account" }, 401);
    denied.headers.set("WWW-Authenticate", challengeHeader);
    return denied;
  }
  if (req.method !== "POST") fail(405, "Use POST");
  await limit("mcp/" + player.id, 600);
  const message = await body(req, maxBody + 4096);
  const { id, method, params = {} } = message;
  // Notifications and client responses need no answer.
  if (id === undefined || id === null || typeof method !== "string")
    return new Response(null, { status: 202 });
  const call = (path, data) =>
    route(
      new Request(api + path, {
        method: data ? "POST" : "GET",
        body: data && JSON.stringify(data),
        headers: { "Content-Type": "application/json" },
      }),
      player,
    );
  try {
    if (message.jsonrpc !== "2.0" || !params || typeof params !== "object")
      throw new RpcError(-32600, "Invalid request");
    const result = await handle(method, params, { ...context, player, call });
    return send({ jsonrpc: "2.0", id, result });
  } catch (error) {
    // Rate limits and outages arrive as ordinary Matrix error responses.
    const failure =
      error instanceof Response
        ? new RpcError(-32603, (await error.json()).error)
        : error instanceof RpcError
          ? error
          : new RpcError(-32603, "Service unavailable. Try again.");
    return send({
      jsonrpc: "2.0",
      id,
      error: {
        code: failure.code,
        message: failure.message,
        ...(failure.data ? { data: failure.data } : {}),
      },
    });
  }
}
