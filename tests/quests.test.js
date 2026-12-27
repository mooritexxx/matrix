import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { coords, island } from "../src/config.js";
import { advanceQuest, drops, progress } from "../src/quests.js";
import {
  launch,
  positionAt,
  scoutHomes,
  scoutRoute,
  scoutPose,
} from "../src/scouts.js";
import { request, changeLand } from "../scripts/claim.js";

test("nine distinct coin regions cover each entire island every nine turns", () => {
  for (const zone of [0, 1, 17, 999]) {
    const seen = new Set();
    for (let turn = 2948123; turn < 2948132; turn++) {
      const grid = drops(turn, zone);
      assert.equal(grid.length, 9);
      const regions = new Set();
      for (const plot of grid) {
        const [x, z] = coords(plot);
        assert.equal(island(x), zone);
        regions.add(
          Math.floor((x - zone * 12 + 4) / 3) + "," + Math.floor((z + 4) / 3),
        );
        seen.add(plot);
      }
      assert.equal(regions.size, 9);
    }
    assert.equal(seen.size, 81);
  }
});
test("every fresh drop pays in full, including repeats, without accelerating Treasure Hunter", () => {
  let s = advanceQuest(null, 0, "1_1", 1);
  for (let i = 1; i < 144; i++) {
    const plot = drops(i, 0)[0];
    s = advanceQuest(s, i, plot, 2);
    assert.equal(advanceQuest(s, i, "2_2", 1), s);
  }
  assert.equal(s.gold, 287);
  assert.equal(s.goldToday, 287);
  assert.equal(s.checkIns, 144);
  assert.equal(s.treasureToday, 2);
  assert.equal(s.treasure.length, 2);
  assert.equal(progress(s, 144).goldToday, 0);
  s = advanceQuest(s, 144, "1_1", 1);
  assert.equal(s.gold, 288);
  assert.equal(s.goldToday, 1);
  assert.equal(s.treasure.length, 2);
  assert.equal(s.treasureToday, 0);
  assert.deepEqual(s.collected, ["1_1"]);
});
test("an earned slot allows two plots, applies to direct submissions and never grants a third", (t) => {
  const dir = fs.mkdtempSync(os.tmpdir() + "/matrix-quests-");
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const issue = (title, limit) =>
    request(
      { title, user: { id: 12, login: "test", type: "User" } },
      dir,
      limit,
    );
  assert.equal(issue("Claim 1,1"), "claimed");
  assert.equal(issue("Claim 1,2"), "already-claimed");
  assert.equal(issue("Claim 1,2", 2), "claimed");
  assert.equal(issue("Claim 1,3", 2), "already-claimed");
  assert.equal(issue("Claim 0,0", 2), "reserved");
  assert.equal(issue("Release 1,2"), "released");
  assert.equal(issue("Claim 2,2", 2), "claimed");
  const agent = { id: "mx_" + "a".repeat(32) };
  const land = (key, limit) => changeLand(key, agent, "submit", dir, limit);
  assert.equal(land("3_1"), "claimed");
  assert.equal(land("3_2", 42), "already-claimed");
  assert.equal(land("3_2", 2), "claimed");
  assert.equal(land("3_3", 2), "already-claimed");
  assert.equal(land("3_2"), "owned");
  assert.equal(land("1_1", 2), "denied");
});

test("one home per published builder, verified animated pickups and idle patrol", () => {
  const plots = [
    { id: 123, key: "1_2", snapshot: "ok", claimed: "2026-12-15" },
    { id: 123, key: "0_0", snapshot: "build", claimed: "2026-12-14" },
    { id: 678, key: "2_1" },
  ];
  const homes = scoutHomes(plots);
  assert.equal(homes.size, 1);
  const home = homes.get("123");
  assert.equal(home.key, "0_0");
  const trip = {
    from: home.key,
    to: "3_-4",
    started: 3000,
    gold: true,
    earned: 2,
    built: true,
  };
  const route = scoutRoute(home, trip);
  const pose = (age) => scoutPose(route, 3000 + age);
  assert.equal(pose(-1).status, "Idle");
  assert.equal(pose(5).status, "Scouting");
  assert.ok(pose(20).x < pose(36).x);
  assert.equal(pose(41).bonus, 2);
  assert.equal(pose(41).x, 3.39);
  assert.equal(pose(41).z, -3.61);
  assert.equal(pose(55).status, "Returning");
  assert.equal(pose(75).status, "Idle");
  assert.notEqual(pose(75).x, pose(76).x);
  assert.equal(
    scoutPose(scoutRoute(home, { ...trip, earned: 0 }), 3040).bonus,
    0,
  );
  assert.equal(
    scoutPose(scoutRoute(home, { ...trip, to: "12_0" }), 3040).zone,
    1,
  );
});

test("a race follows server positions, waits for confirmation and redirects from the stopping point", () => {
  const home = { id: 10, key: "-3_-1" };
  const leg = launch(home.key, [-3, -1], { key: "3_-1", built: false }, 600);
  const pose = (flight, now) => scoutPose(scoutRoute(home, flight), now);
  assert.equal(leg.arrives, 618);
  assert.equal(pose(leg, 609).x, 0);
  assert.equal(pose(leg, 618).bonus, 0);
  const stopped = { ...leg, stopped: 611 };
  const waiting = pose(stopped, 620);
  assert.equal(waiting.status, "Retargeting");
  assert.equal(waiting.bonus, 0);
  const next = launch(
    home.key,
    positionAt(leg, 611),
    { key: "1_-1", built: false },
    620,
  );
  assert.equal(pose(next, 620).x, waiting.x);
  assert.equal(pose(next, 620).z, waiting.z);
  assert.equal(pose({ ...next, earned: 1 }, 621).bonus, 1);
  assert.equal(pose({ ...next, earned: 1 }, 626).status, "Returning");
  assert.equal(pose(stopped, 1200).status, "Idle");
});
