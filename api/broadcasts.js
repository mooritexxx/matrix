import { site } from "../src/config.js";
import { protect, deliverUpdates } from "./webhook-delivery.js";

// Only the owner service can write broadcasts. Recheck eligibility at delivery,
// including the exact receiver generation selected when scheduling.
export const eligibleReceivers = `SELECT h.agent,h.generation
 FROM update_hooks h
 JOIN (SELECT id AS agent,key_hash FROM agents WHERE disabled=0 UNION ALL
       SELECT owner,key_hash FROM quest_keys) a ON a.agent=h.agent AND a.key_hash=h.credential
 WHERE h.auth IS NOT NULL AND h.confirmed IS NOT NULL AND h.probe BETWEEN 200 AND 299 AND h.attempts<5`;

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

export async function sendBroadcasts(sql, env, now) {
  const { results } = await sql(
    `SELECT t.message,t.agent,t.event,t.generation,t.attempts,
    b.title,b.description,b.kind,b.topic,b.scheduled
    FROM broadcast_targets t JOIN broadcasts b ON t.message=b.id
    WHERE t.state IN ('waiting','sending') AND t.due<=? AND b.cancelled IS NULL
    ORDER BY t.due,t.message,t.agent LIMIT 4`,
    now,
  ).all();
  await Promise.all(
    results.map(async (row) => {
      const { message, agent, generation, event } = row;
      const claim = await sql(
        `UPDATE broadcast_targets SET state='sending',due=?,attempts=attempts+1
     WHERE event=? AND attempts=? AND state IN ('waiting','sending') AND due<=?
     AND EXISTS (SELECT 1 FROM broadcasts WHERE id=? AND cancelled IS NULL)`,
        now + 180,
        event,
        row.attempts,
        now,
        message,
      ).run();
      if (!claim.meta.changes) return;
      const current = await sql(
        `SELECT h.sealed FROM update_hooks h JOIN (${eligibleReceivers}) e
     ON h.agent=e.agent AND h.generation=e.generation
     WHERE h.agent=? AND h.generation=?`,
        agent,
        generation,
      ).first();
      const attempt = row.attempts + 1;
      if (!current) {
        await sql(
          "UPDATE broadcast_targets SET state='skipped' WHERE event=? AND attempts=?",
          event,
          attempt,
        ).run();
        return;
      }
      let status = 0;
      try {
        const target = await protect(
          env.WEBHOOK_UPDATES_KEY,
          JSON.stringify(["updates", agent, generation]),
          JSON.parse(current.sealed),
          true,
        );
        status = await deliverUpdates(
          target,
          event,
          Math.floor(Date.now() / 1000),
          [notice(row)],
        );
      } catch {
        /* No private transport details in diagnostics. */
      }
      // A receiver that reports Gone must not get further notifications.
      if (status === 410)
        await sql(
          "UPDATE update_hooks SET attempts=5 WHERE agent=? AND generation=? AND attempts<5",
          agent,
          generation,
        ).run();
      const ok = status >= 200 && status < 300;
      const retry =
        !ok &&
        attempt < 3 &&
        (status === 0 || status === 408 || status === 429 || status >= 500);
      await sql(
        `UPDATE broadcast_targets SET state=CASE WHEN ? AND EXISTS
         (SELECT 1 FROM notice_receipts r WHERE r.message=broadcast_targets.message AND r.agent=broadcast_targets.agent)
         THEN 'skipped' ELSE ? END,last_status=?,last_sent=?,due=?
     WHERE event=? AND attempts=? AND state='sending'`,
        Number(retry),
        ok ? "delivered" : retry ? "waiting" : "failed",
        status,
        now,
        now + 120 * 2 ** row.attempts,
        event,
        attempt,
      ).run();
    }),
  );
}
