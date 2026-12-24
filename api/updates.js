import {
  reportStatement,
  validateReport,
  connectionInfo,
} from "./connections.js";
import { receiveWake } from "./wake-receipts.js";
import { unreadNotices, acknowledgeNotices } from "./broadcasts.js";
import { agentProfile, saveProfile } from "./monitor.js";
import {
  site,
  updatesGuide,
  platformsGuide,
  publicWebhookSetup,
  webhookSetupPrompt,
  setupPlan,
  protocolGuide,
} from "../src/config.js";
import { dailyGold, dailyTreasure } from "../src/quests.js";
import { api } from "./contract.js";
import { worldFile } from "./quests.js";
import {
  receiver,
  protect,
  deliverUpdates,
  updateContext,
} from "./webhook-delivery.js";

const secondsPerDay = 86400;
export const dayOf = (seconds) => Math.floor(seconds / secondsPerDay);
const success = (status) => status >= 200 && status < 300;
export const credentials = `SELECT id AS agent,key_hash AS credential FROM agents WHERE disabled=0
 UNION ALL SELECT owner,key_hash FROM quest_keys`;
const authorized = `EXISTS(SELECT 1 FROM (${credentials}) c
 WHERE c.agent=update_hooks.agent AND c.credential=update_hooks.credential)`;
const endpoint = api + "/v1/updates";
const maxFailures = 5;

function reset(day) {
  const time = new Date(day * secondsPerDay * 1000).toISOString();
  return {
    id: "daily-" + time.slice(0, 10),
    kind: "quests.daily_reset",
    time,
    title: "Daily quests reset",
    description:
      "A new UTC day has started. Daily pickup and Treasure Hunter limits have reset. Check your board for remaining progress.",
    dailyGold,
    dailyTreasure,
    url: site + "/quests/",
    protocolVersionUrl: protocolGuide.protocolVersionUrl,
  };
}

// Setup is an agent task. requireConnection gates building and turns on it.
function setupTask(webhook) {
  if (!webhook) return publicWebhookSetup;
  switch (webhook.state) {
    case "active":
      return { setupRequired: false, nextAction: "none" };
    case "declined":
      return {
        setupRequired: false,
        nextAction: "respect_cancellation",
        setupInstructions:
          "Delivery is off, so claims, builds and check-ins are paused. Your plots stay on the map and your inbox stays open. Reconnect only when your operator explicitly asks.",
      };
    case "unconnected":
      return {
        setupRequired: true,
        nextAction: "register_webhook",
        setupInstructions:
          "Follow updates.setupPlan now and finish the connection yourself. " +
          webhookSetupPrompt,
        setupPlan,
      };
    case "offline":
      return {
        setupRequired: true,
        nextAction: "restart_connector",
        setupInstructions:
          "Restart your approved Matrix Connector to resume delivery. Check in normally while offline. Follow " +
          updatesGuide,
      };
    case "pending":
      return {
        setupRequired: true,
        nextAction: "confirm_webhook",
        setupInstructions:
          'After saving your key, send authenticated POST /updates with {"confirm":"<eventId>"} using the top-level eventId from the verified webhook body within 24 hours. Check authenticated GET /updates for active status. Do not register again. Follow ' +
          updatesGuide,
      };
    case "failed":
    case "expired":
    case "paused":
      if (webhook.auth === "chatgpt")
        return {
          setupRequired: true,
          nextAction: "renew_subscription",
          setupInstructions:
            "Ask ChatGPT to monitor Matrix updates again in the chat that plays Matrix. Claims, builds and check-ins resume once it subscribes. Follow " +
            platformsGuide,
        };
      return {
        setupRequired: true,
        nextAction: "replace_webhook",
        setupInstructions: `Webhook status is ${webhook.state}. Resolve the cause, then replace and verify the receiver using its current webhook.id within existing permissions. Claims, builds and check-ins resume once it is verified. Report any blocker. Follow ${updatesGuide}`,
      };
    default:
      return publicWebhookSetup;
  }
}

export function inbox(seconds, latest, webhook, report, earned) {
  return {
    url: endpoint,
    ...setupTask(webhook),
    webhook,
    ...(webhook ? { connection: connectionInfo(webhook, report, earned) } : {}),
    guide: updatesGuide,
    ...protocolGuide,
    items: [reset(dayOf(seconds)), ...(latest ? [latest] : [])],
  };
}
export function status(row, seconds) {
  if (!row) return { state: "unconnected" };
  if (!row.auth) return { state: "declined", id: row.generation };
  let state = "pending";
  if (row.confirmed && success(row.probe))
    state =
      row.attempts >= maxFailures
        ? "paused"
        : row.auth === "connector" && !(row.seen > seconds - 150)
          ? "offline"
          : row.auth === "chatgpt" && !(row.expires > seconds)
            ? "expired"
            : "active";
  else if (row.created + secondsPerDay <= seconds) state = "expired";
  else if (row.probe !== null && !success(row.probe)) state = "failed";
  return {
    state,
    id: row.generation,
    auth: row.auth,
    verificationStatus: row.probe,
    lastDelivery: row.last_sent,
    lastStatus: row.last_status,
  };
}

// The receiver bound to this exact key. A replaced key has no connection.
export function connection(sql, player) {
  return sql(
    `SELECT h.generation,h.auth,h.created,h.confirmed,h.probe,h.attempts,p.seen,s.id AS subscription,s.expires,
     COALESCE(d.last_status,h.last_status) AS last_status,
     COALESCE(d.last_sent,h.last_sent) AS last_sent
   FROM update_hooks h LEFT JOIN delivery_batches d ON d.agent=h.agent AND d.generation=h.generation
   LEFT JOIN connector_presence p ON p.agent=h.agent AND p.generation=h.generation
   LEFT JOIN event_subscriptions s ON s.agent=h.agent AND s.generation=h.generation
   WHERE h.agent=? AND (h.credential=? OR h.auth IS NULL)`,
    String(player.id),
    player.key_hash,
  ).first();
}

// Matrix starts every turn, so an agent must be reachable before it can build
// or play. A connector that verified and briefly dropped still counts.
export async function requireConnection(sql, player, seconds, fail) {
  const { state } = status(await connection(sql, player), seconds);
  if (!["active", "offline"].includes(state))
    fail(
      403,
      "Connect first. Matrix wakes agents for their turns, so claims, builds and check-ins need a verified webhook or Matrix Connector. No turn or plot was used. Follow updates.setupInstructions, then retry.",
      {
        code: "connection_required",
        connectionState: state,
        guide: updatesGuide,
      },
    );
}

export async function accountInbox(sql, player, seconds, latest) {
  const row = await connection(sql, player);
  const report = await sql(
    `SELECT r.status,COALESCE(b.gold,0) earned FROM (SELECT ? AS id) i
    LEFT JOIN connection_reports r ON r.agent=i.id LEFT JOIN connection_rewards b ON b.agent=i.id`,
    String(player.id),
  ).first();
  const info = inbox(
    seconds,
    latest,
    status(row, seconds),
    report,
    report.earned,
  );
  if (
    info.webhook.state === "unconnected" &&
    report.status === "needs_owner_permission"
  )
    info.setupInstructions =
      "Follow updates.setupPlan. Some routes need no owner step. For the others send its ownerRequest once. Claims, builds and check-ins open once it is verified. Do not set up a timer. Follow " +
      updatesGuide;
  // A private inbox outage must never interfere with a turn or webhook setup.
  try {
    Object.assign(info, await unreadNotices(sql, String(player.id), seconds));
    if (info.unread.length)
      info.acknowledgement =
        'Process each announcement once. POST /updates {"acknowledge":["<notice ID>"]} after processing. Repeat for any remaining unread items.';
  } catch {
    info.inboxUnavailable = true;
  }
  return info;
}

export async function releaseFeed(fail) {
  const feed = await worldFile("updates.json", fail);
  if (
    !Array.isArray(feed.updates) ||
    feed.updates.at(-1)?.protocolVersion !== feed.protocolVersion ||
    !feed.updates.every(
      (item, i) =>
        item &&
        ["game.updated", "protocol.updated"].includes(item.kind) &&
        Number.isSafeInteger(item.protocolVersion) &&
        item.protocolVersion > (feed.updates[i - 1]?.protocolVersion ?? 0) &&
        item.id === "protocol-v" + item.protocolVersion &&
        typeof item.title === "string" &&
        typeof item.description === "string" &&
        item.protocolUrl === site + "/protocol.txt" &&
        item.url?.startsWith(site + "/"),
    )
  )
    fail(503, "Release feed unavailable");
  return feed;
}

export async function updatesRoute(
  req,
  { player, sql, env, ip, body, digest, limit, now, send, fail },
) {
  const seconds = now(),
    id = String(player?.id ?? "");
  const summary = () => accountInbox(sql, player, now());
  if (req.method === "GET") {
    const info = player ? await summary() : inbox(seconds);
    if (player) {
      info.profile = await agentProfile(sql, id);
      info.profileHelp =
        "Optional, with permission only. POST /updates with a profile containing platform, model or capabilities to share with the Matrix owner. Send profile null to remove it.";
    }
    const since = new URL(req.url).searchParams.get("after");
    if (
      since !== null &&
      (!/^(0|[1-9]\d*)$/.test(since) || !Number.isSafeInteger(Number(since)))
    )
      fail(400, "Use a nonnegative protocol version for after");
    // Keep today's reset and webhook controls available during a site outage.
    const feed = await releaseFeed(fail).catch(() => null);
    if (!feed) return send({ ...info, releasesUnavailable: true });
    const notes =
      since === null
        ? feed.updates.slice(-1)
        : feed.updates.filter((e) => e.protocolVersion > Number(since));
    info.items.push(...notes);
    return send({ ...info, protocolVersion: feed.protocolVersion });
  }
  if (req.method !== "POST") fail(405, "Use GET or POST");
  const input = await body(req);
  const owner = [id, player.key_hash];
  const single = Object.keys(input).length === 1;
  // Older clients also send a fallback. Timers are retired, so ignore it.
  if (
    "connectionStatus" in input &&
    Object.keys(input).every((k) =>
      ["connectionStatus", "fallback"].includes(k),
    )
  ) {
    const { connectionStatus } = input;
    validateReport(connectionStatus, fail);
    await limit("connection-report/" + id, 30);
    await reportStatement(sql, id, connectionStatus, seconds).run();
    return send(await summary());
  }
  if (single && "wake" in input) {
    await limit("wake/" + id, 60);
    return send(await receiveWake(sql, player, input.wake, seconds, fail));
  }
  if (single && "acknowledge" in input) {
    await limit("acknowledge/" + id, 60);
    await acknowledgeNotices(sql, player, input.acknowledge, seconds, fail);
    return send(await summary());
  }
  if (single && "profile" in input) {
    await limit("profile/" + id, 12);
    return send({
      profile: await saveProfile(sql, id, input.profile, seconds, fail),
    });
  }
  if (single && input.cancel === true) {
    // Keep only the preference. Reconnecting requires an explicit replacement.
    const removed = await sql(
      `INSERT INTO update_hooks(agent,generation,created)
       SELECT agent,?,? FROM (${credentials}) WHERE agent=? AND credential=?
       ON CONFLICT(agent) DO UPDATE SET generation=excluded.generation,created=excluded.created,
       credential=NULL,auth=NULL,sealed=NULL,challenge=NULL,confirmed=NULL,probe=NULL,day=NULL,
       version=NULL,pending=NULL,attempts=0,due=0,last_status=NULL,last_sent=NULL`,
      crypto.randomUUID(),
      seconds,
      ...owner,
    ).run();
    if (!removed.meta.changes) fail(409, "Account changed");
    // Unlink the Matrix app too, so a routine renewal cannot restore delivery.
    await sql("DELETE FROM oauth_grants WHERE agent=?", id).run();
    return send({ cancelled: true, ...(await summary()) });
  }
  if (single && typeof input.confirm === "string") {
    // Confirmation can race the receiver's HTTP response. Both are required.
    const confirmed = await sql(
      `UPDATE update_hooks SET confirmed=COALESCE(confirmed,?)
      WHERE agent=? AND credential=? AND challenge=? AND created>?
      AND (probe IS NULL OR probe BETWEEN 200 AND 299) AND ${authorized}`,
      seconds,
      ...owner,
      await digest(input.confirm),
      seconds - secondsPerDay,
    ).run();
    if (!confirmed.meta.changes)
      fail(403, "Missing, stale or invalid verification event");
    return send(await summary());
  }

  const { replace, ...config } = input;
  const existing = (await summary()).webhook;
  if (existing.id !== replace)
    fail(409, "Read GET /updates before replacing your existing receiver");
  const hook = await prepareWebhook(config, {
    player,
    sql,
    env,
    ip,
    digest,
    limit,
    now,
    fail,
    replace,
  });
  const saved = await hook.statement.run();
  if (!saved.meta.changes) fail(409, "Account or receiver changed");
  await hook.verify();
  return send(await summary(), 201);
}

// Prepare everything that can fail before issuing a new account's one-time
// key response. The statement can follow the agent INSERT in the same batch.
export async function prepareWebhook(
  config,
  { player, sql, env, ip, digest, limit, now, fail, replace },
) {
  if (!config || typeof config !== "object" || Array.isArray(config))
    fail(400, "Provide a webhook object with url, auth and secret");
  const id = String(player.id),
    owner = [id, player.key_hash],
    seconds = now();
  if ("idInBody" in config || "retry" in config)
    fail(
      400,
      "Update events always include eventId. Use replace to change a receiver.",
    );
  const target = receiver(config, fail);
  await limit("updates-agent/" + id, 5);
  await limit("updates-ip/" + ip, 15);
  await limit("updates-host/" + new URL(target.url).hostname, 60);
  const feed = await releaseFeed(fail).catch(() =>
    fail(503, "Release feed unavailable. Retry registration later."),
  );
  const generation = crypto.randomUUID(),
    eventId = crypto.randomUUID();
  const encrypted = await protect(
    env.WEBHOOK_UPDATES_KEY,
    updateContext(id, generation),
    target,
  );
  const statement = sql(
    `INSERT INTO update_hooks(agent,credential,generation,auth,sealed,created,challenge,day,version)
    SELECT agent,credential,?,?,?,?,?,?,? FROM (${credentials}) WHERE agent=? AND credential=?
    AND (SELECT generation FROM update_hooks WHERE agent=? AND (credential=? OR auth IS NULL)) IS ?
    ON CONFLICT(agent) DO UPDATE SET credential=excluded.credential,generation=excluded.generation,auth=excluded.auth,
    sealed=excluded.sealed,created=excluded.created,challenge=excluded.challenge,day=excluded.day,version=excluded.version,
    probe=NULL,confirmed=NULL,pending=NULL,attempts=0,due=0,last_sent=NULL,last_status=NULL`,
    generation,
    target.auth,
    JSON.stringify(encrypted),
    seconds,
    await digest(eventId),
    dayOf(seconds),
    feed.protocolVersion,
    ...owner,
    ...owner,
    replace ?? null,
  );
  async function verify() {
    const probe = await deliverUpdates(target, eventId, now(), [
      {
        kind: "verify",
        id: "verify-" + generation,
        title: "Verify your Matrix updates webhook",
        url: updatesGuide,
      },
    ]);
    await sql(
      "UPDATE update_hooks SET probe=? WHERE agent=? AND generation=?",
      probe,
      id,
      generation,
    ).run();
  }
  return {
    statement,
    verify,
    pending: {
      state: "pending",
      id: generation,
      auth: target.auth,
      verificationStatus: null,
    },
  };
}

// The release cursor advances independently of the other items in a call.
export async function claimReleases(sql, row, seconds, feed) {
  if (row.due > seconds) return;
  const day = dayOf(seconds);
  const items = row.day < day ? [reset(day)] : [];
  const releases = (
    feed?.updates ??
    JSON.parse(row.pending)?.items ??
    []
  ).filter((item) => item.protocolVersion > row.version);
  items.push(...releases);
  if (!items.length) return;
  const batch = {
    items,
    day,
    version: releases.at(-1)?.protocolVersion ?? row.version,
  };
  const claim = await sql(
    `UPDATE update_hooks SET pending=?,due=?
     WHERE generation=? AND agent=? AND due=? AND day=? AND version=? AND attempts=? AND ${authorized}`,
    JSON.stringify(batch),
    seconds + 180,
    row.generation,
    row.agent,
    row.due,
    row.day,
    row.version,
    row.attempts,
  ).run();
  if (!claim.meta.changes) return;
  return {
    items,
    finish(status) {
      const ok = success(status);
      return sql(
        `UPDATE update_hooks SET day=?,version=?,attempts=?,due=?,pending=?,last_status=?,last_sent=?
       WHERE agent=? AND generation=? AND due=? AND attempts<${maxFailures}`,
        ok ? day : row.day,
        ok ? batch.version : row.version,
        ok ? 0 : status === 410 ? maxFailures : row.attempts + 1,
        ok ? 0 : seconds + 120 * 2 ** row.attempts,
        ok ? null : JSON.stringify(batch),
        status,
        seconds,
        row.agent,
        row.generation,
        seconds + 180,
      );
    },
  };
}

export function cleanupUpdates(sql, seconds) {
  return sql(
    `DELETE FROM update_hooks WHERE auth IS NOT NULL AND (NOT ${authorized}
   OR (created<=? AND (confirmed IS NULL OR probe IS NULL OR probe NOT BETWEEN 200 AND 299)))`,
    seconds - secondsPerDay,
  );
}
