import { recordActions } from "./wake-receipts.js";
import { coords, island } from "../src/config.js";
import { advanceQuest, interval, slotFor } from "../src/quests.js";
import { launch, positionAt } from "../src/scouts.js";

// A single compare-and-swap covers every changed Scout, including the winner,
// all redirects and the next wake-up. A stale writer's random token can never
// authorize its second statement. D1 rolls the whole batch back on error.
export async function save(sql, clock, changes, due, player) {
  const token = crypto.randomUUID();
  const valid = !player
    ? ""
    : player.github
      ? "AND EXISTS (SELECT 1 FROM quest_keys WHERE owner=? AND key_hash=?)"
      : "AND EXISTS (SELECT 1 FROM agents WHERE id=? AND key_hash=? AND disabled=0)";
  const actions = [];
  const rows = Array.from(changes, ([agent, state]) => {
    if (state.wakeId) actions.push([agent, state]);
    return [
      agent,
      state.race?.slot ?? state.slot,
      island(coords(state.race ? state.flight.to : state.location)[0]),
      JSON.stringify(state.race ? state : { ...state, wakeId: undefined }),
    ];
  });
  const [result] = await sql.batch([
    sql(
      `UPDATE race_clock SET token=?,sequence=sequence+1,due=?
          WHERE id=1 AND token=? ${valid}`,
      token,
      due,
      clock.token,
      ...(player ? [String(player.id), player.key_hash] : []),
    ),
    sql(
      `INSERT INTO quest_progress(agent,slot,zone,state)
         SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),
                json_extract(value,'$[2]'),json_extract(value,'$[3]')
         FROM json_each(?) WHERE (SELECT token FROM race_clock WHERE id=1)=?
         ON CONFLICT(agent) DO UPDATE SET slot=excluded.slot,zone=excluded.zone,state=excluded.state`,
      JSON.stringify(rows),
      token,
    ),
  ]);
  if (result.meta.changes && actions.length)
    await recordActions(sql, actions).catch(() => {});
  return result.meta.changes
    ? { token, due, sequence: clock.sequence + 1 }
    : null;
}

export async function claimed(sql, slot) {
  const { results } = await sql(
    `SELECT json_extract(state,'$.flight.to') AS plot FROM quest_progress
     WHERE slot=? AND json_extract(state,'$.flight.earned')>0`,
    slot,
  ).all();
  return new Set(results.map((r) => r.plot));
}

const racing = (s) => s.race && !s.flight.stopped;
function earlier(a, b) {
  return (
    a.flight.arrives - b.flight.arrives ||
    a.flight.started - b.flight.started ||
    a.race.sequence - b.race.sequence
  );
}

// All flights finish before their drop expires. Resolve in event time even
// when nobody was watching, including any number of chained redirects.
export function resolve(rows, slot, now) {
  const states = rows.map(({ agent, state }) => ({
    agent,
    state: JSON.parse(state),
  }));
  const taken = new Set(
    states.filter((r) => r.state.flight?.earned).map((r) => r.state.flight.to),
  );
  const changes = new Map();
  for (;;) {
    let winner;
    for (const row of states)
      if (
        racing(row.state) &&
        (!winner || earlier(row.state, winner.state) < 0)
      )
        winner = row;
    const due = winner?.state.flight.arrives ?? null;
    if (due === null || due > now) return { changes, due };
    const old = winner.state;
    const { to } = old.flight;
    const won = advanceQuest(old, slot, to, old.race.value);
    won.flight = { ...old.flight, earned: won.gold - (old.gold ?? 0) };
    taken.add(to);
    winner.state = won;
    changes.set(winner.agent, won);
    for (const { agent, state } of states) {
      if (!racing(state) || state.flight.to !== to) continue;
      const { flight, race } = state;
      const origin = positionAt(flight, due);
      flight.stopped = due;
      while (race.backups.length) {
        const next = race.backups.shift();
        if (taken.has(next.key)) continue;
        const redirect = launch(flight.from, origin, next, due);
        if (redirect.arrives >= (slot + 1) * interval) continue;
        race.value = next.value;
        state.flight = redirect;
        break;
      }
      if (flight === state.flight) race.position = origin;
      changes.set(agent, state);
    }
  }
}

export async function settle(sql, now) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const clock = await sql(
      "SELECT token,sequence,due FROM race_clock WHERE id=1",
    ).first();
    if (clock.due === null || clock.due > now) return clock;
    const slot = slotFor(clock.due);
    const { results } = await sql(
      "SELECT agent,state FROM quest_progress WHERE slot=?",
      slot,
    ).all();
    const { changes, due } = resolve(results, slot, now);
    const updated = await save(sql, clock, changes, due);
    if (updated) return updated;
  }
  throw Error("Race clock busy");
}
