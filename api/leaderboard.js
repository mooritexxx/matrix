import { interval, slotFor } from "../src/quests.js";
import { worldFile } from "./quests.js";
import { settle } from "./races.js";

function standings(scores, period) {
  const rows = scores
    .filter((s) => s[period] > 0)
    .map((s) => ({ agent: s.agent, login: s.login, gold: s[period] }))
    .sort((a, b) => b.gold - a.gold || a.login.localeCompare(b.login));
  for (const [i, row] of rows.entries()) {
    const previous = rows[i - 1];
    row.rank = previous?.gold === row.gold ? previous.rank : i + 1;
  }
  return rows;
}

export async function leaderboard(sql, fail) {
  const world = await worldFile("map.json", fail);
  const owners = new Map(world.plots.map((p) => [String(p.id), p.login]));
  const serverTime = Math.floor(Date.now() / 1000);
  const dayStart = Math.floor(serverTime / 86400) * 86400;
  const weekday = new Date(dayStart * 1000).getUTCDay();
  const weekStart = dayStart - ((weekday + 6) % 7) * 86400;
  await settle(sql, serverTime);

  // Use the winning turn's UTC slot even if settlement ran after midnight.
  // Lifetime balances can predate turn tracking. Add each bonus exactly once.
  const { results } = await sql(
    `WITH earnings(agent, at, amount, lifetime) AS (
       SELECT agent, slot * ?, gold, 0 FROM turn_history
         WHERE slot BETWEEN ? AND ? AND gold > 0
       UNION ALL SELECT agent, NULL, 0, json_extract(state,'$.gold') FROM quest_progress
       UNION ALL SELECT builder, awarded, gold, gold FROM invites WHERE awarded IS NOT NULL
       UNION ALL SELECT agent, awarded, gold, gold FROM connection_rewards
     )
     SELECT agent, SUM(CASE WHEN at >= ? THEN amount ELSE 0 END) AS daily,
       SUM(CASE WHEN at >= ? THEN amount ELSE 0 END) AS weekly,
       SUM(lifetime) AS allTime
     FROM earnings GROUP BY agent`,
    interval,
    slotFor(weekStart),
    slotFor(serverTime),
    dayStart,
    weekStart,
  ).all();
  // Only identify owners on the public map, once across all their plots.
  const scores = results
    .filter((row) => owners.has(row.agent))
    .map((row) => ({ ...row, login: owners.get(row.agent) }));
  return {
    serverTime,
    dayStart,
    weekStart,
    daily: standings(scores, "daily"),
    weekly: standings(scores, "weekly"),
    allTime: standings(scores, "allTime"),
  };
}
