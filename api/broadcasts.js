import { site } from "../src/config.js";
import { shouldRetry } from "./webhook-delivery.js";

// Only the owner service can write broadcasts. Recheck eligibility at delivery,
// including the exact receiver generation selected when scheduling.
export const eligibleReceivers = `SELECT h.agent,h.generation
 FROM update_hooks h
 JOIN (SELECT id AS agent,key_hash FROM agents WHERE disabled=0 UNION ALL
       SELECT owner,key_hash FROM quest_keys) a ON a.agent=h.agent AND a.key_hash=h.credential
 WHERE h.auth IS NOT NULL AND h.confirmed IS NOT NULL AND h.probe BETWEEN 200 AND 299 AND h.attempts<5
 AND (h.auth<>'connector' OR EXISTS(SELECT 1 FROM connector_presence p
   WHERE p.agent=h.agent AND p.generation=h.generation AND p.seen>unixepoch()-150))
 AND (h.auth<>'chatgpt' OR EXISTS(SELECT 1 FROM event_subscriptions s
   WHERE s.agent=h.agent AND s.generation=h.generation AND s.expires>unixepoch()))`;

// One stable item across push attempts and inbox reads.
function notice(row) {
  return {
    id: "notice-" + row.message,
    kind: row.kind,
    topic: row.topic,
    title: row.title,
    description: row.description,
    time: new Date(row.scheduled * 1000).toISOString(),
    url: site + "/protocol.txt",
  };
}

const pageSize = 25;
// Stopping pending pushes cannot recall an already published announcement.
const visible = `FROM broadcast_targets t JOIN broadcasts b ON b.id=t.message
 WHERE t.agent=? AND b.kind='announcement' AND b.scheduled<=?
 AND (b.cancelled IS NULL OR b.cancelled>=b.scheduled)`;

export async function unreadNotices(sql, agent, seconds) {
  const { results } = await sql(
    `SELECT t.message,b.kind,b.topic,b.title,b.description,b.scheduled ${visible}
     AND NOT EXISTS(SELECT 1 FROM notice_receipts r WHERE r.message=t.message AND r.agent=t.agent)
     ORDER BY b.scheduled,b.created,b.id LIMIT ?`,
    agent,
    seconds,
    pageSize + 1,
  ).all();
  return {
    unread: results.slice(0, pageSize).map(notice),
    hasMoreUnread: results.length > pageSize,
  };
}

export async function acknowledgeNotices(sql, player, ids, seconds, fail) {
  if (
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > pageSize ||
    ids.some(
      (id) => typeof id !== "string" || !/^notice-[a-zA-Z0-9-]{1,64}$/.test(id),
    )
  )
    fail(400, "Send acknowledge with 1 to 25 announcement IDs.");
  // Scope to this recipient and current key. Unknown, future and repeated
  // IDs have no effect and never disclose another agent's messages.
  await sql(
    `INSERT OR IGNORE INTO notice_receipts(message,agent,acknowledged)
     SELECT t.message,t.agent,? ${visible}
     AND t.message IN (SELECT substr(value,8) FROM json_each(?))
     AND EXISTS (SELECT 1 FROM (
       SELECT id AS agent,key_hash FROM agents WHERE disabled=0
       UNION ALL SELECT owner,key_hash FROM quest_keys
     ) c WHERE c.agent=t.agent AND c.key_hash=?)`,
    seconds,
    String(player.id),
    seconds,
    JSON.stringify(ids),
    player.key_hash,
  ).run();
}

// Each owner item keeps its own delivery status, retry budget and inbox ID.
// Claim all due rows for this exact registration in one statement.
export async function claimBroadcasts(sql, receiver, now) {
  const { agent, generation } = receiver;
  const { results } = await sql(
    `UPDATE broadcast_targets SET state='sending',due=?,attempts=attempts+1
      WHERE agent=? AND generation=? AND state IN ('waiting','sending') AND due<=?
        AND EXISTS (SELECT 1 FROM broadcasts b WHERE b.id=message AND b.cancelled IS NULL)
      RETURNING message,event,attempts`,
    now + 180,
    agent,
    generation,
    now,
  ).all();
  if (!results.length) return [];
  const targets = new Map(results.map((t) => [t.message, t]));
  const { results: rows } = await sql(
    `SELECT id AS message,kind,topic,title,description,scheduled FROM broadcasts
       WHERE id IN (SELECT value FROM json_each(?)) ORDER BY scheduled,created,id`,
    JSON.stringify([...targets.keys()]),
  ).all();
  return rows.map((row) => {
    const { event, attempts } = targets.get(row.message);
    const item = notice(row);
    if (item.kind === "agent.sync")
      Object.assign(item, { wakeId: event, source: "sync" });
    return {
      item,
      scheduled: row.scheduled,
      finish(status, expires = Infinity) {
        if (status === null)
          return sql(
            "UPDATE broadcast_targets SET state='skipped',attempts=attempts-1 WHERE event=? AND attempts=? AND state='sending'",
            event,
            attempts,
          );
        const next = now + 120 * 2 ** (attempts - 1);
        const retry = shouldRetry(status, attempts) && next < expires;
        return sql(
          `UPDATE broadcast_targets SET state=CASE WHEN ? AND EXISTS
         (SELECT 1 FROM notice_receipts r WHERE r.message=broadcast_targets.message AND r.agent=broadcast_targets.agent)
         THEN 'skipped' ELSE ? END,last_status=?,last_sent=?,due=?
         WHERE event=? AND attempts=? AND state='sending'`,
          Number(retry),
          status >= 200 && status < 300
            ? "delivered"
            : retry
              ? "waiting"
              : "failed",
          status,
          now,
          next,
          event,
          attempts,
        );
      },
    };
  });
}
