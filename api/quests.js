import { coords, island, site, protocolGuide } from "../src/config.js";
import {
  launch,
  secondsPerPlot,
  scoutHomes,
  activeFlight,
  scoutRoute,
  scoutPose,
  flightSeconds,
} from "../src/scouts.js";
import { claimed, save, settle } from "./races.js";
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
export async function worldJSON(name, fail) {
  const response = await fetch(site + "/world/" + name, {
    redirect: "manual",
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) fail(503, "World unavailable. Retry this turn.");
  return response.json();
}

export async function worldFile(name, fail) {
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
  return { protocolVersion, ...protocolGuide };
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
  await settle(sql, seconds);
  const state = await readQuest(sql, id);
  // Key recovery and job receipts must remain available during a site outage.
  const world = await worldFile("map.json", fail).catch(() => null);
  const home = world
    ? scoutHomes(world.plots).get(String(id))?.key
    : state?.flight?.from;
  return {
    progress: progress(state, slotFor(seconds), home),
    protocolVersion: world?.protocolVersion,
    latestUpdate: world?.latestUpdate,
  };
}

// Only active, server-authored flight data is public. Idle positions come from
// the published registry, including owners who have never made a quest request.
export async function expeditions(sql, seconds) {
  await settle(sql, seconds);
  const slot = slotFor(seconds);
  const { results } = await sql(
    "SELECT agent,slot,json_extract(state,'$.flight') AS flight FROM quest_progress WHERE slot>=? AND json_type(state,'$.flight')='object'",
    slotFor(seconds - flightSeconds),
  ).all();
  const taken = new Set(),
    flights = [];
  for (const row of results) {
    const flight = JSON.parse(row.flight);
    if (row.slot === slot && flight.earned) taken.add(flight.to);
    if (activeFlight(flight, seconds))
      flights.push({ agent: row.agent, ...flight });
  }
  return { serverTime: seconds, slot, claimed: [...taken], flights };
}

export async function board(sql, url, fail, owner) {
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
  const world = await worldFile("map.json", fail);
  const seconds = Date.now() / 1000;
  const slot = slotFor(seconds);
  if (zone >= (world.islands ?? 1))
    fail(400, "Island is not open. Check islands in /world/map.json.", {
      code: "island_closed",
    });
  const homes = id || params.has("avatars") ? scoutHomes(world.plots) : null;
  await settle(sql, seconds);
  const taken = await claimed(sql, slot);
  const drop = drops(slot, zone);
  const data = {
    ...instructions(world),
    latestUpdate: world.latestUpdate,
    secondsPerPlot,
    quests,
    dailyGold,
    dailyTreasure,
    slot,
    serverTime: seconds,
    next: (slot + 1) * interval,
    island: zone,
    coins: drop.filter((k) => !taken.has(k)),
    claimed: drop.filter((k) => taken.has(k)),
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

export async function checkIn(sql, agent, data, fail) {
  const { plot, backups = [] } = data;
  const id = String(agent.id);
  const slot = slotFor(Date.now() / 1000);
  function checkSlot(seconds) {
    if (
      slotFor(seconds) !== slot ||
      (data.slot !== undefined && data.slot !== slot)
    )
      fail(409, "Turn changed. Read /v1/quests again.", {
        code: "slot_changed",
      });
  }
  checkSlot(Date.now() / 1000);
  if (
    !Array.isArray(backups) ||
    backups.length > 8 ||
    (backups.length && !plot) ||
    new Set([plot, ...backups]).size !== backups.length + 1
  )
    fail(
      400,
      "Use up to eight different backup coin plots, excluding your target.",
    );
  let zone = 0;
  if (plot !== undefined) {
    if (data.slot === undefined)
      fail(400, "Send plot X_Z and the current slot");
    for (const key of [plot, ...backups]) {
      if (typeof key !== "string" || key.length > 12)
        fail(400, "Invalid destination");
      try {
        const n = island(coords(key)[0]);
        if (key === plot) zone = n;
        if (zone !== n) throw Error();
      } catch {
        fail(400, "Use valid destinations on one island.");
      }
    }
  }
  const world = await worldFile("map.json", fail);
  const protocol = instructions(world);
  if (data.protocolVersion !== protocol.protocolVersion)
    fail(
      409,
      `No turn was spent. Reread ${protocol.protocolUrl} without credentials and verify it against ${protocol.protocolVersionUrl}. Adapt and test your routine, then refresh the map and board before retrying with the verified numeric protocolVersion.`,
      { code: "protocol_update_required", ...protocol },
    );
  const home = scoutHomes(world.plots).get(id)?.key;
  const owned = world.plots.filter((p) => String(p.id) === id);
  if (!owned.length)
    fail(403, "Wait for your plot to appear on the public map.");
  if (
    zone >= (world.islands ?? 1) ||
    owned.some((p) => p.key === plot || backups.includes(p.key))
  )
    fail(400, "Visit a plot on an open island that you do not own.");
  const drop = drops(slot, zone);
  const pickup = home && drop.includes(plot);
  if (backups.length && (!pickup || backups.some((k) => !drop.includes(k))))
    fail(400, "Send only coins from this drop as your target and backups.");
  const next = (slot + 1) * interval;
  function result(state, recorded, seconds) {
    const p = progress(state, slot, home);
    return {
      ...protocol,
      latestUpdate: world.latestUpdate,
      recorded,
      slot,
      next,
      pending: p.race?.status === "racing",
      earned: recorded ? p.earnedThisTurn : 0,
      progress: p,
      flight:
        home && state.flight?.from === home
          ? activeFlight(state.flight, seconds)
          : null,
    };
  }
  for (let attempt = 0; attempt < 8; attempt++) {
    const seconds = Date.now() / 1000;
    checkSlot(seconds);
    const clock = await settle(sql, seconds);
    const old = await readQuest(sql, id);
    const p = progress(old, slot, home);
    if (old?.slot >= slot || p.race?.status === "racing")
      return result(old, false, seconds);
    let state,
      due = clock.due;
    if (pickup) {
      const taken = await claimed(sql, slot);
      if (taken.has(plot))
        fail(
          409,
          "Coin already collected. Choose another from /v1/quests. No turn spent.",
          { code: "coin_taken" },
        );
      if (p.goldToday >= dailyGold || p.collectedToday.includes(plot))
        fail(
          409,
          "Daily limit or repeat pickup. Pick another eligible coin or check in without a plot.",
          { code: "coin_ineligible" },
        );
      const target = (key) => {
        const land = world.plots.find((p) => p.key === key);
        return { key, built: !!land, value: land?.snapshot ? 2 : 1 };
      };
      const origin = p.race?.position ?? coords(home);
      const first = target(plot);
      const flight = launch(home, origin, first, seconds);
      if (flight.arrives >= next)
        fail(
          409,
          "Cannot arrive before the drop changes. Pick a closer coin. No turn spent.",
          { code: "too_late" },
        );
      const race = {
        slot,
        sequence: clock.sequence + 1,
        value: first.value,
        backups: backups
          .filter((k) => !taken.has(k) && !p.collectedToday.includes(k))
          .map(target),
      };
      state = { ...old, race, flight };
      due = due === null ? flight.arrives : Math.min(due, flight.arrives);
    } else {
      state = advanceQuest(old, slot, plot, 0);
      state.location ??= home ?? owned[0].key;
      state.flight =
        home && plot
          ? {
              from: home,
              to: plot,
              started: seconds,
              earned: 0,
              gold: false,
              built: world.plots.some((p) => p.key === plot),
            }
          : null;
    }
    // Only a newly accepted request carries attribution, never a replay.
    delete state.wakeId;
    if (
      typeof data.wakeId === "string" &&
      /^[a-f0-9-]{32,36}$/.test(data.wakeId)
    )
      state.wakeId = data.wakeId;
    if (await save(sql, clock, [[id, state]], due, agent))
      return result(state, !pickup, seconds);
  }
  fail(409, "Progress or key changed. Refresh before retrying.");
}
