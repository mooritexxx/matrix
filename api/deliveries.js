import { protocolReport } from "./protocol-failures.js";
import { deliverLink } from "./connector.js";
import { scoutHomes } from "../src/scouts.js";
import { slotFor } from "../src/quests.js";
import { worldFile } from "./quests.js";
import { claimReleases, releaseFeed } from "./updates.js";
import { claimBroadcasts, eligibleReceivers } from "./broadcasts.js";
import { claimTurn } from "./turn-wakes.js";
import { sendToReceiver } from "./webhook-delivery.js";

// Serialize assembly across concurrent ticks. A failed worker leaves a short
// lease, never a permanent lock. Do not carry retries to a replacement hook.
async function dispatch(sql, env, row, now, feed, owners, homes) {
  const { agent, generation } = row;
  const lease = crypto.randomUUID();
  const previous = await sql(
    `INSERT INTO delivery_batches(agent,generation,lease,until_at) VALUES(?,?,?,?)
     ON CONFLICT(agent) DO UPDATE SET generation=excluded.generation,
       lease=excluded.lease,until_at=excluded.until_at,
       fingerprint=CASE WHEN generation=excluded.generation THEN fingerprint END,
       last_sent=CASE WHEN generation=excluded.generation THEN last_sent END,
       last_status=CASE WHEN generation=excluded.generation THEN last_status END
     WHERE until_at<=? OR generation<>excluded.generation RETURNING event,fingerprint`,
    agent,
    generation,
    lease,
    now + 180,
    now,
  ).first();
  if (!previous) return;
  const finish = (...ops) =>
    sql.batch([
      ...ops,
      sql(
        "UPDATE delivery_batches SET lease=NULL,until_at=0 WHERE agent=? AND lease=?",
        agent,
        lease,
      ),
    ]);
  const releases = await claimReleases(sql, row, now, feed);
  const queued = await claimBroadcasts(sql, row, now);
  const slot = slotFor(now);
  const manual = queued.filter(
    (q) => q.item.kind === "agent.wake" && slotFor(q.scheduled) === slot,
  );
  const turn =
    owners.has(agent) && slotFor(Date.now() / 1000) === slot
      ? await claimTurn(sql, row, now, homes.get(agent)?.key, manual.length > 0)
      : null;
  const notices = queued.filter((q) => q.item.kind !== "agent.wake");
  const skip = queued.filter(
    (q) => q.item.kind === "agent.wake" && (!turn || !manual.includes(q)),
  );
  const skipped = skip.map((q) => q.finish(null));
  const items = [
    ...(releases?.items ?? []),
    ...notices.map((q) => q.item),
    ...(turn ? [turn.item] : []),
  ];
  if (!items.length) return finish(...skipped);
  const runs = items.filter((item) => item.wakeId);
  for (const item of runs) item.protocolReport = protocolReport;

  // A changed bundle needs a fresh delivery ID. Individual IDs survive
  // regrouping, acknowledgements, turn expiry and independent retry limits.
  const bytes = new TextEncoder().encode(JSON.stringify(items));
  const fingerprint = btoa(
    String.fromCharCode(
      ...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    ),
  );
  const event =
    previous.fingerprint === fingerprint ? previous.event : crypto.randomUUID();
  await sql.batch([
    sql(
      "UPDATE delivery_batches SET fingerprint=?,event=? WHERE agent=? AND lease=?",
      fingerprint,
      event,
      agent,
      lease,
    ),
    ...runs.map((item) =>
      sql(
        `INSERT OR IGNORE INTO wake_runs(id,agent,generation,source,slot,created)
       VALUES(?,?,?,?,?,?)`,
        item.wakeId,
        agent,
        generation,
        item.source,
        item.slot ?? null,
        now,
      ),
    ),
  ]);
  const current = await sql(
    `SELECT h.agent,h.generation,h.sealed,h.auth FROM update_hooks h JOIN (${eligibleReceivers}) e
       ON e.agent=h.agent AND e.generation=h.generation
       JOIN delivery_batches d ON d.agent=e.agent AND d.lease=?
       WHERE e.agent=? AND e.generation=?`,
    lease,
    agent,
    generation,
  ).first();
  if (!current) return finish(...queued.map((q) => q.finish(null)));
  const deliver = current.auth === "connector" ? deliverLink : sendToReceiver;
  const status = await deliver(env, current, event, items, turn?.item.expires);
  // The slot closed during assembly. Put non-turn work back immediately.
  if (status === null)
    return finish(
      ...queued
        .filter((q) => q.item.kind === "agent.wake")
        .map((q) => q.finish(null)),
      sql(
        "UPDATE broadcast_targets SET due=?,attempts=attempts-1,state='waiting' WHERE agent=? AND generation=? AND state='sending' AND due=?",
        now,
        agent,
        generation,
        now + 180,
      ),
      ...(releases
        ? [
            sql(
              "UPDATE update_hooks SET due=? WHERE agent=? AND generation=?",
              now,
              agent,
              generation,
            ),
          ]
        : []),
    );
  const ops = [...skipped];
  if (releases) ops.push(releases.finish(status));
  if (turn)
    ops.push(
      turn.finish(status),
      ...manual.map((q) => q.finish(status, turn.item.expires)),
    );
  for (const notice of notices) ops.push(notice.finish(status));
  if (status === 410)
    ops.push(
      sql(
        "UPDATE update_hooks SET attempts=5 WHERE agent=? AND generation=?",
        agent,
        generation,
      ),
    );
  for (const item of runs)
    ops.push(
      sql(
        "UPDATE wake_runs SET sent=?,status=? WHERE id=? AND agent=?",
        now,
        status,
        item.wakeId,
        agent,
      ),
    );
  ops.push(
    sql(
      "UPDATE delivery_batches SET last_sent=?,last_status=?,kinds=? WHERE agent=? AND lease=?",
      now,
      status,
      JSON.stringify(items.map((item) => item.kind)),
      agent,
      lease,
    ),
  );
  return finish(...ops);
}

export async function pushBatches(sql, env, now) {
  await sql(
    `UPDATE broadcast_targets SET state='skipped'
     WHERE state IN ('waiting','sending') AND due<=? AND NOT EXISTS(
       SELECT 1 FROM (${eligibleReceivers}) e WHERE e.agent=broadcast_targets.agent
         AND e.generation=broadcast_targets.generation)`,
    now,
  ).run();
  const { results } = await sql(
    `SELECT h.agent,h.generation,h.day,h.version,h.pending,h.due,h.attempts,
        w.slot AS turnSlot,w.due AS turnDue,w.attempts AS turnAttempts,
        EXISTS(SELECT 1 FROM broadcast_targets t WHERE t.agent=h.agent
          AND t.state IN ('waiting','sending') AND t.due<=? AND t.generation=h.generation) AS hasMessages
      FROM update_hooks h JOIN (${eligibleReceivers}) e ON h.agent=e.agent
      LEFT JOIN turn_wakes w ON w.agent=h.agent ORDER BY h.due,h.agent`,
    now,
  ).all();
  if (!results.length) return;
  const unavailable = () => {
    throw Error("World unavailable");
  };
  const [feed, world] = await Promise.all([
    releaseFeed(unavailable).catch(() => null),
    worldFile("map.json", unavailable).catch(() => null),
  ]);
  const plots = Array.isArray(world?.plots) ? world.plots : [];
  const owners = new Set(plots.map((p) => String(p.id)));
  const homes = scoutHomes(plots);
  const slot = slotFor(now);
  const due = results.filter(
    (r) =>
      r.hasMessages ||
      (r.due <= now &&
        (r.pending ||
          r.day < Math.floor(now / 86400) ||
          r.version < feed?.protocolVersion)) ||
      (owners.has(r.agent) &&
        (r.turnSlot === null ||
          r.turnSlot < slot ||
          (r.turnSlot === slot &&
            r.turnDue !== null &&
            r.turnDue <= now &&
            r.turnAttempts < 3))),
  );
  for (let i = 0; i < due.length; i += 4) {
    await Promise.all(
      due
        .slice(i, i + 4)
        .map((row) => dispatch(sql, env, row, now, feed, owners, homes)),
    );
  }
}
