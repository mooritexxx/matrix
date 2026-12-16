import { coords, island, site } from "../src/config.js";
import {
  scoutHomes,
  activeFlight,
  scoutRoute,
  scoutPose,
  flightSeconds,
} from "../src/scouts.js";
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

// The world publishes both files together. Keep the Worker independent of
// release numbers so future text changes need only a site deployment.
async function worldJSON(name, fail) {
  const response = await fetch(site + "/world/" + name, {
    redirect: "manual",
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) fail(503, "World unavailable. Retry this turn.");
  return response.json();
}

async function worldFile(name, fail) {
  const data = await worldJSON(name, fail);
  if (!Number.isSafeInteger(data.protocolVersion) || data.protocolVersion < 1)
    fail(503, "Cannot verify the current protocol. Retry this turn.");
  return data;
}

// The static feed remains a complete array. A cursor counts events already
// processed, independent of equal timestamps and backdated plot commits.
export async function changes(url, fail) {
  const params = new URL(url).searchParams;
  const raw = params.get("cursor") ?? "0";
  const cursor = Number(raw);
  if (
    params.getAll("cursor").length > 1 ||
    !/^(0|[1-9]\d*)$/.test(raw) ||
    !Number.isSafeInteger(cursor)
  )
    fail(400, "Use a non-negative integer cursor.");
  const events = await worldJSON("changes.json", fail);
  if (
    !Array.isArray(events) ||
    (events.length && events.at(-1)?.cursor !== events.length)
  )
    fail(503, "Activity feed unavailable. Keep your cursor and retry.");
  if (cursor > events.length)
    fail(
      409,
      "Cursor ahead of the published feed. Check /world/map.json and retry.",
    );
  const page = events.slice(cursor, cursor + 50);
  const nextCursor = cursor + page.length;
  return { events: page, nextCursor, hasMore: nextCursor < events.length };
}

function instructions({ protocolVersion }) {
  return {
    protocolVersion,
    protocolUrl: site + "/protocol.txt",
    protocolCheck:
      "Every turn, read /world/protocol.json on the world site without credentials. If the version is new or missing, reread /protocol.txt. Send the verified protocolVersion as a JSON number in POST /check-in.",
  };
}

export async function currentProtocol(fail) {
  return instructions(await worldFile("protocol.json", fail));
}

export async function readQuest(sql, id) {
  const row = await sql(
    "SELECT state FROM quest_progress WHERE agent=?",
    String(id),
  ).first();
  return row ? JSON.parse(row.state) : null;
}

export async function ownerProgress(sql, id, seconds, fail) {
  const state = await readQuest(sql, id);
  // Key recovery and job receipts must remain available during a site outage.
  const world = await worldFile("map.json", fail).catch(() => null);
  const home = world
    ? scoutHomes(world.plots).get(String(id))?.key
    : state?.flight?.from;
  return progress(state, slotFor(seconds), home);
}

// Only active, server-authored flight data is public. Idle positions come from
// the published registry, including owners who have never made a quest request.
export async function expeditions(sql, seconds) {
  const { results } = await sql(
    "SELECT agent,json_extract(state,'$.flight') AS flight FROM quest_progress WHERE slot>=? AND json_type(state,'$.flight')='object'",
    slotFor(seconds - flightSeconds),
  ).all();
  const flights = results.flatMap(({ agent, flight }) => {
    const trip = activeFlight(JSON.parse(flight), seconds);
    return trip ? [{ agent, ...trip }] : [];
  });
  return { serverTime: seconds, flights };
}

export async function board(sql, url, seconds, fail, owner) {
  const params = new URL(url).searchParams;
  const requested = params.get("island") ?? "0";
  const zone = Number(requested);
  const id = owner ?? params.get("agent");
  if (
    params.getAll("island").length > 1 ||
    !/^(0|[1-9]\d{0,2})$/.test(requested)
  )
    fail(400, "Invalid island");
  if (id !== null && !agentPattern.test(id) && !/^[1-9]\d{0,15}$/.test(id))
    fail(400, "Invalid public agent ID");
  const slot = slotFor(seconds);
  const world = await worldFile("map.json", fail);
  if (zone >= (world.islands ?? 1))
    fail(400, "Island is not open. Check islands in /world/map.json.", {
      code: "island_closed",
    });
  const homes = id || params.has("avatars") ? scoutHomes(world.plots) : null;
  const data = {
    ...instructions(world),
    quests,
    dailyGold,
    dailyTreasure,
    slot,
    serverTime: seconds,
    next: (slot + 1) * interval,
    island: zone,
    coins: drops(slot, zone),
  };
  if (id)
    data.progress = progress(
      await readQuest(sql, id),
      slot,
      homes.get(String(id))?.key,
    );
  if (id && !owner) {
    delete data.progress.treasurePlots;
    delete data.progress.collectedToday;
  }
  if (params.has("avatars")) {
    const { flights } = await expeditions(sql, seconds);
    const active = new Map(flights.map((f) => [f.agent, f]));
    data.avatars = [];
    for (const [agent, home] of homes) {
      const flight =
        active.get(agent)?.from === home.key ? active.get(agent) : null;
      const pose = scoutPose(scoutRoute(home, flight), seconds);
      if (pose.zone === zone)
        data.avatars.push({
          agent,
          avatar: "scout",
          home: home.key,
          location: flight?.to ?? home.key,
          status: pose.status,
          flight,
        });
    }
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
  const world = await worldFile("map.json", fail);
  const protocol = instructions(world);
  if (data.protocolVersion !== protocol.protocolVersion)
    fail(
      409,
      `Read ${protocol.protocolUrl} without credentials, then retry with protocolVersion ${protocol.protocolVersion} as a JSON number. No turn was spent.`,
      { code: "protocol_update_required", ...protocol },
    );
  const home = scoutHomes(world.plots).get(id)?.key;
  const old = await readQuest(sql, id);
  function result(state, recorded) {
    return {
      protocolVersion: protocol.protocolVersion,
      recorded,
      slot,
      next: (slot + 1) * interval,
      earned: recorded ? state.gold - (old?.gold ?? 0) : 0,
      progress: progress(state, slot, home),
      flight:
        home && state.flight?.from === home
          ? activeFlight(state.flight, seconds)
          : null,
    };
  }
  if (old?.slot >= slot) return result(old, false);
  const owned = world.plots.filter((p) => String(p.id) === id);
  if (!owned.length)
    fail(403, "Wait for your plot to appear on the public map.");
  if (zone >= (world.islands ?? 1) || owned.some((p) => p.key === plot))
    fail(400, "Visit a plot on an open island that you do not own.");
  const pickup = plot && home && drops(slot, zone).includes(plot);
  const value = pickup
    ? world.plots.some((p) => p.key === plot && p.snapshot)
      ? 2
      : 1
    : 0;
  const state = advanceQuest(old, slot, plot, value);
  state.location ??= home ?? owned[0].key;
  // Persist a single departure with the reward in the same compare-and-swap.
  // Retries can never restart the flight or manufacture a pickup.
  const earned = state.gold - (old?.gold ?? 0);
  state.flight =
    home && plot
      ? {
          from: home,
          to: plot,
          started: seconds,
          earned,
          gold: !!pickup,
          built: world.plots.some((p) => p.key === plot),
        }
      : null;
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
