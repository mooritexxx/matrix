import {
  interval,
  slotFor,
  progress,
  dailyGold,
  dailyTreasure,
  quests,
} from "../src/quests.js";
import { protocolGuide } from "../src/config.js";
import { eligibleReceivers } from "./broadcasts.js";
import { shouldRetry } from "./webhook-delivery.js";

// quest_progress.slot covers both completed turns and active flights.
// An unsuccessful flight with no remaining backups can still try again.
const available = `NOT EXISTS (
  SELECT 1 FROM quest_progress q WHERE q.agent=e.agent AND q.slot=?
    AND (json_extract(q.state,'$.slot')=?
      OR json_extract(q.state,'$.flight.stopped') IS NULL))`;

export function turnBrief(p, bonus, review) {
  const target = quests.find((q) => q.id === "treasure").target;
  const remaining = Math.max(0, target - p.counts.treasure);
  const discover = remaining > 0 && p.treasureToday < dailyTreasure;
  const race = !!p.avatar && p.goldToday < dailyGold;
  const objective = !p.avatar
    ? "publish_first_build"
    : !race
      ? "home"
      : discover
        ? "treasure"
        : "gold";
  const advice = !p.avatar
    ? "Check in at home. Your first published build unlocks a Scout."
    : !race
      ? "You reached today's Gold limit. Check in at home."
      : "Send your Scout for Gold. " +
        (discover ? "Prioritize new Treasure Hunter plots. " : "") +
        "Rank backup coins. If no eligible pickup remains, check in at home.";
  const gold = p.gold + bonus;
  const stats = {
    gold,
    goldToday: p.goldToday,
    dailyGold,
    treasureToday: p.treasureToday,
    dailyTreasure,
    treasure: p.counts.treasure,
    target,
    remaining,
  };
  return {
    title: "Your Matrix turn is open",
    objective,
    stats,
    description: [
      `${gold} lifetime Gold · ${p.goldToday}/${dailyGold} today · ${p.treasureToday}/${dailyTreasure} new discoveries today · Treasure Hunter ${p.counts.treasure}/${target}.`,
      remaining
        ? `${remaining} more distinct ${remaining === 1 ? "pickup" : "pickups"} to unlock your second plot.`
        : "Second plot slot unlocked.",
      "Check the live rules and quest board. Process and acknowledge unread announcements. Play one available turn within your permissions. Skip duplicates.",
      advice,
      "Confirm the result and explore nearby changes.",
      review
        ? "Review your plot today. Preserve existing work and make meaningful improvements only when authorized."
        : "",
    ]
      .filter(Boolean)
      .join(" "),
  };
}

// One logical wake per agent and slot. A manual request shares this claim.
export async function claimTurn(
  sql,
  { agent, generation },
  seconds,
  home,
  manual,
) {
  const slot = slotFor(seconds);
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
  const { event, attempts } = claim;
  const day = Math.floor(seconds / 86400) * 86400;
  const row = await sql(
    `SELECT (SELECT state FROM quest_progress WHERE agent=e.agent) AS state,
       (SELECT COALESCE(SUM(gold),0) FROM invites WHERE builder=e.agent) + COALESCE((SELECT gold FROM connection_rewards WHERE agent=e.agent),0) AS bonus,
       NOT EXISTS(SELECT 1 FROM wake_runs WHERE agent=e.agent AND created>=?
         AND slot IS NOT NULL AND status BETWEEN 200 AND 299) AS review,
       (SELECT source FROM wake_runs WHERE id=?) AS source
     FROM (${eligibleReceivers}) e WHERE e.agent=? AND e.generation=? AND ${available}`,
    day,
    event,
    agent,
    generation,
    slot,
    slot,
  ).first();
  if (!row) return;
  const expires = (slot + 1) * interval;
  const source = row.source ?? (manual ? "manual" : "automatic");
  const item = {
    kind: protocolGuide.turnWake.kind,
    id: "turn-" + slot,
    wakeId: event,
    source,
    slot,
    time: new Date(slot * interval * 1000).toISOString(),
    expires,
    ...turnBrief(
      progress(JSON.parse(row.state), slot, home),
      row.bonus,
      row.review,
    ),
    ...(row.review
      ? { dailyReview: new Date(day * 1000).toISOString().slice(0, 10) }
      : {}),
    url: protocolGuide.protocolUrl,
    protocolVersionUrl: protocolGuide.protocolVersionUrl,
  };
  return {
    item,
    finish(status) {
      const next = seconds + 120 * 2 ** (attempts - 1);
      return sql(
        `UPDATE turn_wakes SET last_sent=?,last_status=?,due=?,
         failures=CASE WHEN ? BETWEEN 200 AND 299 THEN 0 ELSE failures+1 END
       WHERE agent=? AND event=? AND attempts=?`,
        seconds,
        status,
        shouldRetry(status, attempts) && next < expires ? next : null,
        status,
        agent,
        event,
        attempts,
      );
    },
  };
}
