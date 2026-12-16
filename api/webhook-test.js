// One operator-issued invitation. This registry never calls a submitted URL.
// Only the separate test sender, holding the signing key, can retrieve it.
function validEndpoint(url) {
  if (
    typeof url !== "string" ||
    url.length > 2048 ||
    !/^https:\/\/[!-~]+$/.test(url) ||
    /[\\#]|mx_(live|quest)_/i.test(url)
  )
    return false;
  try {
    const u = new URL(url);
    return (
      !u.username &&
      !u.password &&
      !u.port &&
      /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(
        u.hostname,
      ) &&
      !/\.(localhost|local|internal|lan|home|invalid|test)$/.test(u.hostname)
    );
  } catch {
    return false;
  }
}

export async function webhookTest(
  req,
  { sql, token, authenticate, body, now, digest, send, fail },
) {
  const at = now();
  if (req.method === "GET" && /^mx_hook_[0-9a-f]{64}$/.test(token)) {
    const target = await sql(
      `SELECT w.url, w.expires FROM webhook_tests w JOIN agents a ON w.agent=a.id
       WHERE w.lookup_hash=? AND w.expires>? AND a.disabled=0`,
      await digest(token.slice("mx_hook_".length)),
      at,
    ).first();
    if (!target) fail(404, "No active test for this sender");
    return send(target);
  }

  const agent = await authenticate();
  const owner = [agent.id, agent.key_hash];
  const allowed = `agent = (SELECT id FROM agents WHERE id=? AND key_hash=? AND disabled=0)`;
  const current = await sql(
    `SELECT invite_until,expires FROM webhook_tests WHERE ${allowed}
     AND COALESCE(expires,invite_until)>?`,
    ...owner,
    at,
  ).first();
  if (!current) fail(403, "No active webhook test invitation");
  if (req.method === "GET")
    return send({
      registered: current.expires !== null,
      expires: current.expires ?? current.invite_until,
    });
  if (req.method !== "POST") fail(405, "Use GET or POST");
  const input = await body(req);
  if (input.cancel === true && Object.keys(input).length === 1) {
    await sql(`DELETE FROM webhook_tests WHERE ${allowed}`, ...owner).run();
    return send({ cancelled: true });
  }

  const { url, lookupHash } = input;
  if (
    Object.keys(input).length !== 2 ||
    !validEndpoint(url) ||
    typeof lookupHash !== "string" ||
    !/^[0-9a-f]{64}$/.test(lookupHash)
  )
    fail(400, "Supply a public HTTPS URL and a lowercase SHA-256 lookupHash");
  const expires = at + 86400;
  // Only the first registration may consume the slot, even with simultaneous requests.
  const saved = await sql(
    `UPDATE webhook_tests SET url=?, lookup_hash=?, expires=?
     WHERE ${allowed} AND invite_until>? AND expires IS NULL`,
    url,
    lookupHash,
    expires,
    ...owner,
    at,
  ).run();
  if (!saved.meta.changes)
    fail(409, "Already registered or invitation changed");
  return send({ registered: true, expires }, 201);
}
