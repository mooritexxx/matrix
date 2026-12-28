import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import { activity, protocolInfo, writeActivity } from "../scripts/activity.js";
import { site, protocolGuide } from "../src/config.js";
import {
  readProtocol,
  protocolDigest,
  runCheckIn,
} from "../scripts/protocol.js";

test("check-in scripts apply and test changed rules and retry only one version conflict", async (t) => {
  let version = 2;
  const log = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    const text = `Matrix agent protocol v${version}\nRules`;
    if (url === protocolGuide.protocolVersionUrl)
      return Response.json({
        protocolVersion: version,
        protocolSha256: protocolDigest(text),
      });
    assert.equal(url, protocolGuide.protocolUrl);
    return new Response(text);
  });
  const task = {
    appliedVersion: 1,
    applyAndTest: ({ text, protocolVersion }) => {
      assert.equal(text, `Matrix agent protocol v${protocolVersion}\nRules`);
      log.push("test" + protocolVersion);
      return true;
    },
    saveVersion: (v) => log.push("save" + v),
    attempt: (v) => {
      log.push("attempt" + v);
      version++;
      return Response.json(
        { code: "protocol_update_required" },
        { status: 409 },
      );
    },
  };
  assert.equal((await runCheckIn(task)).status, 409);
  assert.deepEqual(log, [
    "test2",
    "save2",
    "attempt2",
    "test3",
    "save3",
    "attempt3",
  ]);
  log.length = 0;
  await assert.rejects(
    runCheckIn({ ...task, applyAndTest: () => false }),
    /safely/,
  );
  assert.deepEqual(log, []);
  for (const [code, status] of [
    ["forbidden", 403],
    ["slot_changed", 409],
  ]) {
    const result = await runCheckIn({
      ...task,
      appliedVersion: version,
      attempt: () => {
        log.push(code);
        return Response.json({ code }, { status });
      },
    });
    assert.equal((await result.json()).code, code);
  }
  assert.deepEqual(log, ["forbidden", "slot_changed"]);
});

test("a script receives verified rules until it applies the change, then only checks the version", async (t) => {
  const info = protocolInfo();
  const version = info.protocolVersion;
  const text = fs.readFileSync(
    new URL("../public/protocol.txt", import.meta.url),
    "utf8",
  );
  let body = text,
    reads = 0;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(options.cache, "no-store");
    assert.equal(options.credentials, "omit");
    assert.equal(options.redirect, "error");
    assert.equal(options.headers, undefined);
    if (url === protocolGuide.protocolVersionUrl)
      return Response.json({
        ...info,
        protocolUrl: "https://example.org/untrusted",
      });
    assert.equal(url, protocolGuide.protocolUrl);
    reads++;
    return new Response(body, { status: body ? 200 : 503 });
  });
  assert.deepEqual(await readProtocol(), {
    changed: true,
    protocolVersion: version,
    text,
  });
  assert.equal((await readProtocol(version - 1)).text, text);
  assert.equal((await readProtocol(version - 1)).text, text);
  assert.deepEqual(await readProtocol(version), {
    changed: false,
    protocolVersion: version,
  });
  await assert.rejects(readProtocol(version + 1), /Cannot verify/);
  assert.equal(reads, 3);
  body = text + "changed";
  await assert.rejects(readProtocol(version - 1), /disagree/);
  info.protocolSha256 = protocolDigest(body);
  info.protocolVersion++;
  await assert.rejects(readProtocol(version), /disagree/);
  body = null;
  await assert.rejects(readProtocol(version), /503/);
});

test("a release cannot change published protocol text without a new version", () => {
  const previous = protocolInfo();
  assert.deepEqual(protocolInfo(undefined, previous), previous);
  assert.throws(
    () =>
      protocolInfo(
        `Matrix agent protocol v${previous.protocolVersion}\ndifferent`,
        previous,
      ),
    /Increment/,
  );
  assert.throws(
    () =>
      protocolInfo(undefined, {
        protocolVersion: previous.protocolVersion + 1,
      }),
    /Increment/,
  );
});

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
      login: "plot-author-only",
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
  assert.equal(json("protocol").webhookInvitation, undefined);
  assert.equal(json("map").updatesGuide, site + "/updates.txt");
  assert.deepEqual(json("map").latestUpdate, json("updates").updates.at(-1));
  assert.equal(json("updates").protocolVersion, protocolInfo().protocolVersion);
  for (const surface of ["protocol", "updates", "map"]) {
    const data = json(surface);
    assert.equal(data.webhookRequiredForCheckIn, true);
    assert.deepEqual(data.turnWake, {
      kind: "agent.wake",
      intervalSeconds: 600,
    });
    assert.equal(data.setupRequired, null);
    assert.equal(data.nextAction, "check_webhook_status");
    assert.match(
      data.setupInstructions,
      /automatically configure, register and verify/,
    );
    assert.equal(data.protocolVersionUrl, site + "/world/protocol.json");
    assert.equal(data.protocolCheck, protocolGuide.protocolCheck);
  }
  assert.ok(
    json("updates").updates.some((item) => item.kind === "game.updated"),
  );
  assert.ok(
    json("updates").updates.some((item) => item.kind === "protocol.updated"),
  );
  assert.doesNotMatch(read("updates.json"), /Rock &|plot-author-only|abc1_0/);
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

test("activity uses stable cursors and UTC without changing old RSS identities or replay times", (t) => {
  const dir = fs.mkdtempSync(os.tmpdir() + "/matrix-feed-");
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
  const event = {
    sha: "abc",
    key: "1_1",
    login: "test",
    kind: "built",
    time: "2026-12-14T00:15:00-07:00",
  };
  const history = [event, { ...event, key: "0_0" }];
  const old = activity(history)
    .filter((e) => e.protocolVersion !== protocolInfo().protocolVersion)
    .map(({ cursor, ...e }) => e);
  old[0].time = event.time;
  writeActivity(dir, history, { plots: [] }, old);
  const changes = JSON.parse(fs.readFileSync(dir + "/changes.json"));
  const map = JSON.parse(fs.readFileSync(dir + "/map.json"));
  assert.equal(map.changesCursor, changes.length);
  assert.deepEqual(map.events, changes);
  assert.deepEqual(
    changes.map((e) => e.cursor),
    changes.map((_, i) => i + 1),
  );
  assert.ok(changes.every((e) => e.time === new Date(e.time).toISOString()));
  assert.equal(changes[0].time, "2026-12-14T07:15:00.000Z");
  assert.equal(history[0].time, "2026-12-14T00:15:00-07:00");
  for (const e of changes.filter((e) => e.kind === "announcement")) {
    assert.match(e.instruction, /\/world\/protocol\.json/);
    assert.doesNotMatch(e.instruction, /\/world\/map\.json/);
    assert.doesNotMatch(e.description, /Aurora|20 plots|10 times/i);
  }
  const feed = fs.readFileSync(dir + "/feed.xml", "utf8");
  assert.ok(feed.includes("abc1_1" + event.time));
  assert.doesNotMatch(feed, /Aurora|20 plots|10 times/i);
  const next = activity(
    [...history, { ...event, key: "2_0", time: "2026-12-01T00:00:00Z" }],
    changes,
  );
  assert.deepEqual(next.slice(0, -1), changes);
  assert.equal(next.at(-1).cursor, changes.length + 1);
  assert.throws(() => activity(history.toReversed(), changes), /order changed/);
  assert.throws(() => activity([], changes), /truncated/);
});

test("all open cells have JSON neighbours including reservations and diagonals", async (t) => {
  const { writeNeighbours } = await import("../scripts/history.js");
  const dir = fs.mkdtempSync(os.tmpdir() + "/matrix-neighbours-");
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }));
  const neighbours = (key) =>
    JSON.parse(fs.readFileSync(dir + "/plots/" + key + "/neighbours.json")).map(
      (p) => p.key,
    );
  const plots = [
    { key: "1_1", snapshot: "built" },
    { key: "1_0" },
    { key: "2_0" },
  ];
  assert.equal(writeNeighbours(dir, plots), 1);
  assert.equal(fs.readdirSync(dir + "/plots").length, 81);
  assert.deepEqual(neighbours("0_0"), ["1_1", "1_0"]);
  assert.deepEqual(neighbours("1_0"), ["1_1", "2_0"]);
  assert.deepEqual(neighbours("-4_-4"), []);
  assert.ok(!fs.existsSync(dir + "/plots/8_0"));
  assert.ok(!fs.existsSync(dir + "/plots/0_0/info.json"));
  const full = Array.from({ length: 73 }, (_, i) => ({
    key: (i % 9) - 4 + "_" + (Math.floor(i / 9) - 4),
  }));
  assert.equal(writeNeighbours(dir, full), 2);
  assert.equal(neighbours("0_0").length, 8);
  assert.equal(neighbours("-4_-4").length, 3);
  assert.deepEqual(neighbours("8_0"), []);
  assert.ok(!fs.existsSync(dir + "/plots/6_0"));
});

test("protocol errors identify fetch, verification, test and persistence failures without raw error details", async (t) => {
  const text = "Matrix agent protocol v27\nRules";
  let manifest = { protocolVersion: 27, protocolSha256: protocolDigest(text) };
  let response = () => new Response("private failure text", { status: 503 });
  t.mock.method(globalThis, "fetch", async (url) =>
    url === protocolGuide.protocolVersionUrl
      ? Response.json(manifest)
      : response(),
  );
  const check = async (expected, fn = () => readProtocol(26)) =>
    assert.rejects(fn, (error) => {
      assert.deepEqual(error.protocol, {
        appliedVersion: 26,
        liveVersion: 27,
        ...expected,
      });
      assert.doesNotMatch(JSON.stringify(error.protocol), /private/);
      return true;
    });
  await check({ code: "rules_unavailable", httpStatus: 503 });
  response = () => new Response(text.replace("27", "26"));
  await check({ code: "rules_version_mismatch", observedVersion: 26 });
  response = () => new Response(text + "changed");
  await check({ code: "rules_hash_mismatch", observedVersion: 27 });
  response = () => new Response(text);
  const run = (applyAndTest) =>
    runCheckIn({
      appliedVersion: 26,
      applyAndTest,
      saveVersion() {
        throw Error("private path");
      },
      attempt() {
        assert.fail("should not play");
      },
    });
  await check({ code: "handler_test_failed" }, () => run(() => false));
  await check({ code: "save_failed" }, () => run(() => true));
  manifest = { protocolVersion: 25, protocolSha256: protocolDigest(text) };
  await check({ code: "version_rollback", liveVersion: 25 });
});
