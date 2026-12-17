import {
  deliver,
  protect,
  questRequest,
  receiver,
} from "./webhook-delivery.js";

const accepted = (status) => status >= 200 && status < 300;
const verified = (p) => Boolean(p?.confirmed && accepted(p.dryStatus));
const context = (agent, id, expires) => JSON.stringify([agent, id, expires]);

// Never disclose the challenge through GET. Only the awakened receiver can
// return the dry run's Webhook-Id with the invited account's Matrix key.
function receipt(row) {
  const p = JSON.parse(row.pilot);
  const expires = row.expires ?? row.invite_until;
  if (!p) return { registered: false, verified: false, expires };
  return {
    registered: true,
    testId: p.id,
    auth: p.auth,
    expires,
    delivered: accepted(p.dryStatus),
    verified: verified(p),
    dryStatus: p.dryStatus,
    started: p.started,
    liveSent: p.liveSent ?? null,
    liveId: p.liveId ?? null,
    ...(p.liveId && p.questSummary ? { operatorRequest: questRequest } : {}),
    liveStatus: p.liveStatus ?? null,
  };
}

export async function webhookTest(
  req,
  { env, sql, token, authenticate, body, now, digest, send, fail, limit },
) {
  const operator =
    /^mx_wtop_[0-9a-f]{64}$/.test(token) &&
    env.WEBHOOK_TEST_OPERATOR_HASH &&
    (await digest(token)) === env.WEBHOOK_TEST_OPERATOR_HASH;
  const agent = operator ? null : await authenticate();
  const allowed = operator
    ? "agent IN (SELECT id FROM agents WHERE disabled=0)"
    : "agent=(SELECT id FROM agents WHERE id=? AND key_hash=? AND disabled=0)";
  const owner = operator ? [] : [agent.id, agent.key_hash];
  const where = allowed + " AND COALESCE(expires,invite_until)>?";
  const read = async () => {
    const row = await sql(
      "SELECT agent,invite_until,expires,pilot FROM webhook_tests WHERE " +
        where,
      ...owner,
      now(),
    ).first();
    if (!row) fail(403, "No active webhook test invitation");
    return row;
  };
  const row = await read();
  if (req.method === "GET") return send(receipt(row));
  if (req.method !== "POST") fail(405, "Use GET or POST");
  const input = await body(req);
  const single = Object.keys(input).length === 1;
  const p = JSON.parse(row.pilot);
  if (single && input.cancel === true) {
    const cancelled = await sql(
      "DELETE FROM webhook_tests WHERE " + where + " AND pilot IS ?",
      ...owner,
      now(),
      row.pilot,
    ).run();
    if (!cancelled.meta.changes)
      fail(409, "Test changed. Check status before cancelling again.");
    return send({ cancelled: true });
  }

  if (operator) {
    const questSummary =
      input.questSummary === true && Object.keys(input).length === 2;
    if (
      (!single && !questSummary) ||
      !p ||
      input.checkIn !== p.id ||
      !verified(p) ||
      p.liveSent
    )
      fail(409, "A verified, unused test ID is required");
    const target = await protect(
      env.WEBHOOK_TEST_KEY,
      context(row.agent, p.id, row.expires),
      p.sealed,
      true,
    );
    // Consume before network I/O. Even a timeout must never send a second live request.
    const liveId = crypto.randomUUID();
    const claimed = await sql(
      `UPDATE webhook_tests SET pilot=json_remove(json_set(pilot,'$.liveSent',?,'$.liveId',?,'$.questSummary',?),'$.sealed')
      WHERE ${where} AND pilot=?`,
      now(),
      liveId,
      Number(questSummary),
      ...owner,
      now(),
      row.pilot,
    ).run();
    if (!claimed.meta.changes) fail(409, "Webhook test changed");
    const status = await deliver(target, liveId, now(), true, questSummary);
    await sql(
      `UPDATE webhook_tests SET pilot=json_set(pilot,'$.liveStatus',?)
      WHERE agent=? AND json_extract(pilot,'$.id')=?`,
      status,
      row.agent,
      p.id,
    ).run();
    return send({
      testId: p.id,
      liveId,
      liveStatus: status,
      accepted: accepted(status),
    });
  }

  if (single && typeof input.confirm === "string") {
    if (!p || (await digest(input.confirm)) !== p.challenge)
      fail(403, "Invalid dry-run receipt");
    if (p.dryStatus !== null && !accepted(p.dryStatus))
      fail(409, "Delivery failed");
    // A fast receiver can confirm before its HTTP response reaches this Worker.
    await sql(
      `UPDATE webhook_tests SET pilot=json_set(pilot,'$.confirmed',?)
      WHERE ${where} AND json_extract(pilot,'$.id')=?
      AND json_extract(pilot,'$.confirmed') IS NULL`,
      now(),
      ...owner,
      now(),
      p.id,
    ).run();
    return send(receipt(await read()));
  }

  const target = receiver(input, fail);
  const at = now();
  if (
    p &&
    (input.retry !== p.id ||
      verified(p) ||
      p.liveSent ||
      ((p.dryStatus === null || accepted(p.dryStatus)) && at - p.started < 300))
  )
    fail(
      409,
      "Check GET /test/webhook before retrying a failed or unconfirmed delivery",
    );
  if (!p && (row.expires || "retry" in input)) fail(409, "No matching retry");
  await limit("webhook-test/" + row.agent, 5);
  const id = crypto.randomUUID(),
    eventId = crypto.randomUUID();
  const expires = row.expires ?? at + 86400;
  const pilot = {
    id,
    auth: target.auth,
    started: at,
    dryStatus: null,
    challenge: await digest(eventId),
    sealed: await protect(
      env.WEBHOOK_TEST_KEY,
      context(row.agent, id, expires),
      target,
    ),
  };
  // Claim with a compare-and-swap before dispatching. Duplicate registrations
  // cannot send extra events or extend the 24-hour expiry.
  const saved = await sql(
    `UPDATE webhook_tests SET expires=?,pilot=?
    WHERE ${where} AND pilot IS ?`,
    expires,
    JSON.stringify(pilot),
    ...owner,
    now(),
    row.pilot,
  ).run();
  if (!saved.meta.changes) fail(409, "Invitation changed");
  const status = await deliver(target, eventId, now());
  await sql(
    `UPDATE webhook_tests SET pilot=json_set(pilot,'$.dryStatus',?)
    WHERE agent=? AND json_extract(pilot,'$.id')=?`,
    status,
    row.agent,
    id,
  ).run();
  return send(receipt(await read()), 201);
}
