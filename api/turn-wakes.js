import { interval, slotFor } from "../src/quests.js";
import { protocolGuide } from "../src/config.js";
import { eligibleReceivers } from "./broadcasts.js";
import { worldFile } from "./quests.js";
import { sendToReceiver, shouldRetry } from "./webhook-delivery.js";

// quest_progress.slot covers both completed turns and active flights.
// An unsuccessful flight with no remaining backups can still try again.
const available = `NOT EXISTS (
  SELECT 1 FROM quest_progress q WHERE q.agent=e.agent AND q.slot=?
    AND (json_extract(q.state,'$.slot')=?
      OR json_extract(q.state,'$.flight.stopped') IS NULL))`;

// The existing two-minute clock can catch up after downtime. There is one
// logical wake per owner per ten-minute UTC slot and no replay of old slots.
export async function pushTurnWakes(sql, env, seconds) {
  const slot = slotFor(seconds);
  const { results } = await sql(
    `SELECT e.agent,e.generation FROM (${eligibleReceivers}) e
     LEFT JOIN turn_wakes w ON w.agent=e.agent
     WHERE (w.slot IS NULL OR w.slot<? OR (w.slot=? AND w.due<=? AND w.attempts<3))
       AND ${available}
     ORDER BY w.slot,w.due,e.agent`,
    slot,
    slot,
    seconds,
    slot,
    slot,
  ).all();
  if (!results.length) return;
  const world = await worldFile("map.json", () => {
    throw Error("Cannot verify plot ownership");
  }).catch(() => null);
  if (!Array.isArray(world?.plots)) return;
  const owners = new Set(world.plots.map((p) => String(p.id)));
  const recipients = results.filter((r) => owners.has(r.agent));
  for (let i = 0; i < recipients.length; i += 4) {
    if (slotFor(Date.now() / 1000) !== slot) return;
    await Promise.all(
      recipients.slice(i, i + 4).map((r) => sendTurn(sql, env, r, slot)),
    );
  }
}

async function sendTurn(sql, env, { agent, generation }, slot) {
  const seconds = Math.floor(Date.now() / 1000);
  // Claim the turn or lease a retry. Recheck eligibility at the write, so
  // concurrent ticks, check-ins, cancellations and key changes cannot race it.
  const claim = await sql(
    `INSERT INTO turn_wakes(agent,generation,slot,event,attempts,due)
     SELECT agent,generation,?,?,1,? FROM (${eligibleReceivers}) e
     WHERE e.agent=? AND e.generation=? AND ${available}
     ON CONFLICT(agent) DO UPDATE SET
       generation=excluded.generation,slot=excluded.slot,due=excluded.due,
       event=CASE WHEN slot=excluded.slot THEN event ELSE excluded.event END,
       attempts=CASE WHEN slot=excluded.slot THEN attempts+1 ELSE 1 END,
       failures=CASE WHEN generation=excluded.generation THEN failures ELSE 0 END
     WHERE slot<excluded.slot OR (slot=excluded.slot AND generation=excluded.generation
       AND due<=? AND attempts<3)
     RETURNING event,attempts`,
    slot,
    crypto.randomUUID(),
    seconds + 180,
    agent,
    generation,
    slot,
    slot,
    seconds,
  ).first();
  if (!claim) return;
  const row = await sql(
    `SELECT h.agent,h.generation,h.sealed FROM update_hooks h JOIN (${eligibleReceivers}) e
     ON h.agent=e.agent AND h.generation=e.generation
     WHERE h.agent=? AND h.generation=? AND ${available}`,
    agent,
    generation,
    slot,
    slot,
  ).first();
  if (!row) return;

  const { event, attempts } = claim;
  const expires = (slot + 1) * interval;
  const status = await sendToReceiver(
    env,
    row,
    event,
    [
      {
        kind: protocolGuide.turnWake.kind,
        id: "turn-" + slot,
        slot,
        time: new Date(slot * interval * 1000).toISOString(),
        expires,
        title: "Matrix turn available",
        description:
          "Check the current protocol and quest board. Check in once if authorized and the turn is available.",
        url: protocolGuide.protocolUrl,
        protocolVersionUrl: protocolGuide.protocolVersionUrl,
      },
    ],
    expires,
  );
  if (status === null) return;
  const next = seconds + 120 * 2 ** (attempts - 1);
  const retry = shouldRetry(status, attempts) && next < expires;
  await sql(
    `UPDATE turn_wakes SET last_sent=?,last_status=?,due=?,
       failures=CASE WHEN ? BETWEEN 200 AND 299 THEN 0 ELSE failures+1 END
     WHERE agent=? AND event=? AND attempts=?`,
    seconds,
    status,
    retry ? next : null,
    status,
    agent,
    event,
    attempts,
  ).run();
}
