import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { coords, island } from "../src/config.js";
import { advanceQuest, drops, progress } from "../src/quests.js";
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
test("no repeated coins, no overflow, UTC reset preserves earnings and unique progress", () => {
  let s = advanceQuest(null, 0, "1_1", 1);
  s = advanceQuest(s, 1, "1_1", 1);
  assert.equal(s.gold, 1);
  assert.equal(s.visits.length, 1);
  assert.equal(advanceQuest(s, 0, "2_2", 1), s);
  for (let i = 2; i < 10; i++) s = advanceQuest(s, i, drops(0, 0)[i - 2], 2);
  assert.equal(s.treasureToday, 2);
  assert.equal(s.gold, 10);
  assert.equal(progress(s, 144).goldToday, 0);
  s = advanceQuest(s, 144, "1_1", 1);
  assert.equal(s.gold, 11);
  assert.equal(s.treasure.length, 2);
  assert.equal(s.treasureToday, 0);
  assert.ok(s.collected.length === 1);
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
