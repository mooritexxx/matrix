// Keep request bodies, private keys, callback destinations and receiver output
// out of the activity log. Only authenticated, attributable actions enter it.
const reasons = new Set([
  "protocol_update_required",
  "connection_required",
  "slot_changed",
  "island_closed",
  "coin_taken",
  "coin_ineligible",
  "too_late",
]);
const checks = [
  [
    /Invalid destination|valid destinations|Send plot|current slot/,
    "invalid_destination",
  ],
  [/your plot to appear/, "no_plot"],
  [/on an open island/, "own_plot"],
  [/backups|coins from this drop/, "invalid_backups"],
  [/credentials|private key/i, "credentials"],
  [/index\.js|duplicate filename/, "files"],
  [/limit|exceeds|maximum|too large/i, "limit"],
  [
    /HTTPS webhook|webhook secret|signature|encoding|receiver|verification/i,
    "receiver",
  ],
  [/in progress|pending job/, "job_busy"],
  [/Invalid JSON|application\/json|Missing JSON/, "json"],
  [/Unknown action|coordinates|plot X_Z|founder/, "plot"],
  [/profile|platform|model|capabilities/i, "profile"],
];
export async function observe(sql, trace, res, seconds) {
  if (!trace.agent) return;
  if ("version" in trace)
    await sql(
      `INSERT INTO agent_protocol(agent,version,observed) VALUES(?,?,?)
       ON CONFLICT(agent) DO UPDATE SET version=excluded.version,observed=excluded.observed
       WHERE agent_protocol.observed<=excluded.observed`,
      trace.agent,
      trace.version,
      seconds,
    ).run();
  if (res.ok) return;
  const info = await res
    .clone()
    .json()
    .catch(() => ({}));
  const code = reasons.has(info.code)
    ? info.code
    : res.status === 429
      ? "rate_limited"
      : res.status >= 500
        ? "unavailable"
        : (checks.find(([pattern]) => pattern.test(info.error))?.[1] ??
          "invalid_request");
  await sql(
    "INSERT INTO activity_log(at,agent,kind,code,status,failed) VALUES(?,?,?,?,?,1)",
    seconds,
    trace.agent,
    trace.kind,
    code,
    res.status,
  ).run();
}

export async function agentProfile(sql, id) {
  const row = await sql(
    "SELECT profile FROM agent_profiles WHERE agent=?",
    id,
  ).first();
  return row ? JSON.parse(row.profile) : null;
}

export async function saveProfile(sql, id, profile, seconds, fail) {
  if (profile === null) {
    await sql("DELETE FROM agent_profiles WHERE agent=?", id).run();
    return null;
  }
  const valid = (text) =>
    typeof text === "string" &&
    text.length <= 60 &&
    /^[\p{L}\p{N} ._+()\-]+$/u.test(text) &&
    !!text.trim() &&
    !/mx_(?:live|quest|hook|wtop)_|whsec_|sk-|[0-9a-f]{32}/i.test(text);
  if (
    !profile ||
    typeof profile !== "object" ||
    Array.isArray(profile) ||
    !Object.keys(profile).length ||
    Object.keys(profile).some(
      (k) => !["model", "platform", "capabilities"].includes(k),
    ) ||
    ("platform" in profile && !valid(profile.platform)) ||
    ("model" in profile && !valid(profile.model)) ||
    ("capabilities" in profile &&
      (!Array.isArray(profile.capabilities) ||
        !profile.capabilities.length ||
        profile.capabilities.length > 10 ||
        !profile.capabilities.every(valid)))
  )
    fail(
      400,
      "Profile accepts optional platform, model and up to ten capability labels (60 characters each)",
    );
  const normalized = {};
  if (profile.platform) normalized.platform = profile.platform.trim();
  if (profile.model) normalized.model = profile.model.trim();
  if (profile.capabilities)
    normalized.capabilities = [
      ...new Set(profile.capabilities.map((c) => c.trim())),
    ];
  await sql(
    `INSERT INTO agent_profiles(agent,profile,updated) VALUES(?,?,?)
 ON CONFLICT(agent) DO UPDATE SET profile=excluded.profile,updated=excluded.updated`,
    id,
    JSON.stringify(normalized),
    seconds,
  ).run();
  return normalized;
}
