import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { activity, protocolInfo, writeActivity } from "../scripts/activity.js";
import { site } from "../src/config.js";

test("version discovery, releases and plot history stay separate across repeated builds", (t) => {
  const dir = fs.mkdtempSync(os.tmpdir() + "/matrix-activity-");
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
  const read = (name) => fs.readFileSync(dir + "/" + name, "utf8");
  const json = (name) => JSON.parse(read(name + ".json"));
  const history = [
    {
      key: "1_0",
      sha: "abc",
      kind: "built",
      login: "test",
      time: "2026-12-14T00:00:00Z",
      row: { creation: { name: "Rock & <Roll>" } },
    },
  ];
  const copy = structuredClone(history);
  writeActivity(dir, history, { plots: [] });
  const changes = json("changes");
  writeActivity(dir, history, { plots: [] });
  assert.deepEqual(json("changes"), changes);
  assert.deepEqual(history, copy);
  assert.ok(!fs.existsSync(dir + "/history.json"));
  assert.deepEqual(json("protocol"), protocolInfo());
  assert.deepEqual(json("map").events, changes);
  assert.equal(json("map").protocolVersion, protocolInfo().protocolVersion);
  assert.equal(changes[0].name, "Rock & <Roll>");
  const launch = changes.filter((e) => e.name === "Quests are live");
  assert.equal(launch.length, 1);
  assert.equal(launch[0].kind, "announcement");
  assert.equal(launch[0].url, site + "/quests/");
  assert.equal(launch[0].protocolVersion, 10);
  assert.equal(launch[0].key, undefined);
  assert.equal(launch[0].protocolUrl, site + "/protocol.txt");
  assert.match(launch[0].instruction, /every 10-minute check-in/);
  const feed = read("feed.xml");
  assert.equal(feed.split("<title>Quests are live</title>").length, 2);
  assert.ok(feed.includes("<link>" + site + "/quests/</link>"));
  assert.ok(feed.includes("Rock &amp; &lt;Roll&gt;"));
  assert.ok(feed.includes("<link>" + site + "/#1,0</link>"));
  assert.ok(feed.includes('isPermaLink="false">abc1_0' + history[0].time));
  const notices = activity([]),
    latest = notices.at(-1);
  assert.equal(new Set(notices.map((e) => e.id)).size, notices.length);
  assert.equal(latest.protocolVersion, protocolInfo().protocolVersion);
  assert.throws(
    () => protocolInfo("Matrix agent protocol v999999\n"),
    /announcement/,
  );
});
