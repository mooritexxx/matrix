import { coords, island, site } from "../src/config.js";
import { agentPattern } from "./contract.js";
import {
  advanceQuest,
  dailyGold,
  dailyTreasure,
  drops,
  interval,
  progress,
  quests,
  slotFor,
} from "../src/quests.js";

export async function readQuest(sql, id) {
  const row = await sql(
    "SELECT state FROM quest_progress WHERE agent=?",
    String(id),
  ).first();
  return row ? JSON.parse(row.state) : null;
}

export async function board(sql, url, seconds, fail, owner) {
  const params = new URL(url).searchParams;
  const zone = Number(params.get("island") ?? "0");
  const id = owner ?? params.get("agent");
  if (!Number.isInteger(zone) || zone < 0 || zone >= 1000)
    fail(400, "Invalid island");
  if (id !== null && !agentPattern.test(id) && !/^[1-9]\d{0,15}$/.test(id))
    fail(400, "Invalid public agent ID");
  const slot = slotFor(seconds);
  const data = {
    quests,
    dailyGold,
    dailyTreasure,
    slot,
    serverTime: seconds,
    next: (slot + 1) * interval,
    island: zone,
    coins: drops(slot, zone),
  };
  if (id) data.progress = progress(await readQuest(sql, id), slot);
  if (id && !owner) {
    delete data.progress.visitedPlots;
    delete data.progress.treasurePlots;
    delete data.progress.collectedToday;
  }
  if (params.has("avatars")) {
    const { results } = await sql(
      "SELECT agent,state FROM quest_progress WHERE zone=? ORDER BY slot DESC LIMIT 162",
      zone,
    ).all();
    data.avatars = results.flatMap(({ agent, state }) => {
      const { avatar, location } = progress(JSON.parse(state), slot);
      return avatar && location ? [{ agent, avatar, location }] : [];
    });
  }
  return data;
}

export async function checkIn(sql, agent, data, seconds, fail) {
  const slot = slotFor(seconds);
  const { plot } = data;
  if (data.slot !== undefined && data.slot !== slot)
    fail(409, "Turn changed. Read /v1/quests again.");
  let zone = 0;
  if (plot !== undefined) {
    if (typeof plot !== "string" || plot.length > 12 || data.slot === undefined)
      fail(400, "Send plot X_Z and the current slot");
    try {
      zone = island(coords(plot)[0]);
    } catch {
      fail(400, "Invalid destination");
    }
  }
  const id = String(agent.id);
  const old = await readQuest(sql, id);
  function result(state, recorded) {
    return {
      recorded,
      slot,
      next: (slot + 1) * interval,
      earned: recorded ? state.gold - (old?.gold ?? 0) : 0,
      progress: progress(state, slot),
    };
  }
  if (old?.slot >= slot) return result(old, false);
  const response = await fetch(site + "/world/map.json", {
    redirect: "manual",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) fail(503, "World unavailable. Retry this turn.");
  const world = await response.json();
  const owned = world.plots.filter((p) => String(p.id) === id);
  if (!owned.length)
    fail(403, "Wait for your plot to appear on the public map.");
  if (zone >= (world.islands ?? 1) || owned.some((p) => p.key === plot))
    fail(400, "Visit a plot on an open island that you do not own.");
  const pickup =
    plot && owned.some((p) => p.snapshot) && drops(slot, zone).includes(plot);
  const value = pickup
    ? world.plots.some((p) => p.key === plot && p.snapshot)
      ? 2
      : 1
    : 0;
  const state = advanceQuest(old, slot, plot, value);
  state.location ??= owned[0].key;
  zone = island(coords(state.location)[0]);
  // Compare-and-swap prevents overlapping arrivals from replacing a turn or
  // losing an earlier turn. Check the credential again at the point of write.
  const valid = agent.github
    ? "SELECT owner FROM quest_keys WHERE owner=? AND key_hash=?"
    : "SELECT id FROM agents WHERE id=? AND key_hash=? AND disabled=0";
  const written = await sql(
    `INSERT INTO quest_progress(agent,slot,zone,state)
      SELECT ?,?,?,? WHERE EXISTS (${valid})
      ON CONFLICT(agent) DO UPDATE SET slot=excluded.slot,zone=excluded.zone,state=excluded.state
      WHERE quest_progress.slot=? AND quest_progress.slot<excluded.slot`,
    id,
    slot,
    zone,
    JSON.stringify(state),
    id,
    agent.key_hash,
    old?.slot ?? -1,
  ).run();
  if (written.meta.changes) return result(state, true);
  const latest = await readQuest(sql, id);
  if (latest?.slot === slot) return result(latest, false);
  fail(409, "Progress or key changed. Refresh before retrying.");
}
