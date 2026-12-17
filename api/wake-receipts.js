const reasons = new Set([
  "already_played",
  "racing",
  "expired",
  "duplicate",
  "no_plot",
  "permission",
  "protocol",
  "unavailable",
  "other",
]);

// Receivers can report processing or a blocker. Only a committed game write
// can mark a wake completed. Repeated receipts cannot downgrade a result.
export async function receiveWake(sql, player, wake, seconds, fail) {
  if (
    !wake ||
    typeof wake.id !== "string" ||
    wake.id.length > 64 ||
    !["processed", "skipped", "failed"].includes(wake.status) ||
    (wake.status !== "processed" && !reasons.has(wake.reason))
  )
    fail(
      400,
      "Send a wake ID, status and a documented reason for a skip or failure.",
    );
  const row = await sql(
    `UPDATE wake_runs SET processed=COALESCE(processed,?),
       result=CASE WHEN completed IS NULL AND (result IS NULL OR result='processed') THEN ? ELSE result END,
       reason=CASE WHEN completed IS NULL AND (result IS NULL OR result='processed') THEN ? ELSE reason END
     WHERE id=? AND agent=? AND EXISTS (
       SELECT 1 FROM update_hooks h WHERE h.agent=wake_runs.agent
       AND h.generation=wake_runs.generation AND h.credential=?)
     RETURNING result`,
    seconds,
    wake.status,
    wake.status === "processed" ? null : wake.reason,
    wake.id,
    String(player.id),
    player.key_hash,
  ).first();
  if (!row) fail(404, "Unknown wake for this receiver.");
  return { status: row.result };
}

// Run only for the winning compare-and-swap. A pending Scout stays processed
// until the server settles a win. Lost flights never claim another run's turn.
export async function recordActions(sql, actions) {
  const now = Math.floor(Date.now() / 1000);
  await sql.batch(
    actions.map(([agent, state]) => {
      const complete = !state.race;
      return sql(
        `UPDATE wake_runs SET processed=COALESCE(processed,?),result='processed',reason=NULL,
       completed=?,gold=? WHERE id=? AND agent=? AND slot=? AND completed IS NULL
       AND EXISTS(SELECT 1 FROM update_hooks h WHERE h.agent=wake_runs.agent
         AND h.generation=wake_runs.generation)`,
        now,
        complete ? now : null,
        complete ? (state.flight?.earned ?? 0) : null,
        state.wakeId,
        agent,
        state.race?.slot ?? state.slot,
      );
    }),
  );
}
