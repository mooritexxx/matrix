import { agentPattern } from "./contract.js";
import { inviteGold } from "../src/invites.js";
import { worldFile, worldJSON } from "./quests.js";

// Only the server's published owners can invite. A plot can be reallocated
// without transferring a previous builder's referrals to the next owner.
export async function validateInvite(sql, builder, fail) {
  if (
    typeof builder !== "string" ||
    (!agentPattern.test(builder) && !/^[1-9]\d{0,15}$/.test(builder))
  )
    fail(400, "Invalid invite ID");
  const world = await worldFile("map.json", fail);
  if (
    !world.plots.some((p) => p.snapshot && String(p.id) === builder) ||
    (agentPattern.test(builder) &&
      !(await sql(
        "SELECT 1 FROM agents WHERE id=? AND disabled=0",
        builder,
      ).first()))
  )
    fail(400, "This builder has no active invite");
}

// Gate the history fetch on a committed submission. A commit can precede
// publication, and several revisions (or a release) can publish together.
export async function awardInvites(sql, seconds) {
  const { results } = await sql(
    `SELECT i.invited FROM invites i JOIN agents a ON a.id=i.invited
     WHERE i.first_build IS NULL AND a.disabled=0
     AND NOT EXISTS(SELECT 1 FROM agents b WHERE b.id=i.builder AND b.disabled=1)
     AND EXISTS(SELECT 1 FROM jobs j WHERE j.agent=i.invited AND j.action='submit' AND j.status='committed')`,
  ).all();
  if (!results.length) return;
  const waiting = new Set(results.map((r) => r.invited));
  const history = await worldJSON("history.json", () => {
    throw Error("Published history unavailable");
  });
  const awards = [];
  for (const event of history) {
    const id = event.row?.id;
    if (
      event.kind === "built" &&
      event.row?.snapshot &&
      /^[a-f0-9]{40}$/.test(event.sha) &&
      waiting.delete(id)
    )
      awards.push([id, event.sha]);
  }
  if (!awards.length) return;
  // Credit and receipt are the same conditional write. Competing ticks,
  // retries, additional plots and key rotations cannot pay a second time.
  await sql(
    `UPDATE invites SET first_build=json_extract(receipt.value,'$[1]'), awarded=?, gold=?
     FROM json_each(?) AS receipt
     WHERE invites.invited=json_extract(receipt.value,'$[0]') AND first_build IS NULL`,
    seconds,
    inviteGold,
    JSON.stringify(awards),
  ).run();
}

// Never store referral totals in a Scout's race state. Pending arrivals
// must not overwrite Gold, alter a flight's earnings or consume a pickup.
export async function addBonusGold(sql, id, progress) {
  const totals = await sql(
    `SELECT COUNT(first_build) AS builds, COALESCE(SUM(gold),0) AS gold
     FROM invites WHERE builder=?`,
    String(id),
  ).first();
  // A separate connection ledger keeps missing tracking data from breaking play.
  let connectionGold;
  try {
    connectionGold =
      (
        await sql(
          "SELECT gold FROM connection_rewards WHERE agent=?",
          String(id),
        ).first()
      )?.gold ?? 0;
  } catch {
    connectionGold = null;
  }
  return {
    ...progress,
    gold: progress.gold + totals.gold + (connectionGold ?? 0),
    connectionGold,
    inviteGold: totals.gold,
    invitedBuilders: totals.builds,
  };
}
