// Verify the board, avatar display, and navigation without writing to the live API.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { launch } from "../src/scouts.js";
import { coords, island, checkInPrompt } from "../src/config.js";
import { api } from "../api/contract.js";
import { drops, slotFor, quests, progress } from "../src/quests.js";
const url = process.env.MATRIX_URL || "http://127.0.0.1:4713";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/*.firebaseio.com/**", (route) =>
    route.fulfill({ json: {} }),
  );
  const map = await (await fetch(url + "/world/map.json")).json();
  const founder = map.plots.find((p) => p.key === "0_0");
  const slot = slotFor(Date.now() / 1000);
  const start = slot * 600 + 60;
  await page.addInitScript((start) => {
    const base = performance.now();
    Date.now = () => (start + 1) * 1000 + performance.now() - base;
  }, start);
  const state = {
    checkIns: 12,
    gold: 17,
    treasure: drops(slot, 0).slice(0, 4),
    location: "-1_1",
    slot,
  };
  const owner = String(founder.id);
  const target = drops(slot, 0)[0];
  const arrival = {
    agent: owner,
    ...launch("0_0", [0, 0], { key: target, built: false }, start),
  };
  let claimed = [];
  await page.route(api + "/v1/**", (route) => {
    const req = route.request(),
      params = new URL(req.url()).searchParams;
    assert.equal(req.method(), "GET");
    assert.ok(!req.headers().authorization);
    if (req.url().endsWith("/leaderboard")) {
      const top = { rank: 1, agent: owner, login: founder.login, gold: 17 };
      return route.fulfill({
        json: {
          dayStart: start,
          weekStart: start - 86400,
          daily: [{ ...top, gold: 12 }],
          weekly: [{ ...top, gold: 15 }],
          allTime: [top],
        },
      });
    }
    if (req.url().endsWith("/expeditions"))
      return route.fulfill({ json: { flights: [arrival], slot, claimed } });
    return route.fulfill({
      json: {
        quests,
        slot,
        coins: drops(slot, 0).filter((k) => !claimed.includes(k)),
        claimed,
        progress:
          params.get("agent") === owner
            ? {
                ...progress(state, slot, "0_0"),
                inviteGold: 5,
                invitedBuilders: 1,
              }
            : progress(null, slot, "0_0"),
        avatars: [{ agent: owner, avatar: "scout", location: "-1_1" }],
      },
    });
  });
  await page.goto(url + "/quests/?agent=" + owner);
  await page.waitForFunction(
    () => document.getElementById("gold").textContent === "17",
  );
  assert.equal(
    await page.locator("#invite-rewards").innerText(),
    "Includes 5 Gold from 1 invited builder.",
  );
  for (const [period, gold] of [
    ["Daily", "12"],
    ["Weekly", "15"],
    ["All-time", "17"],
  ]) {
    await page.getByRole("button", { name: period, exact: true }).click();
    assert.equal(
      await page.locator(".periods [aria-pressed=true]").innerText(),
      period,
    );
    assert.equal(await page.locator("#scores td:last-child").innerText(), gold);
    assert.equal(
      await page.locator("#scores a[aria-current]").getAttribute("href"),
      "?agent=" + owner,
    );
  }
  assert.doesNotMatch(await page.locator("#today").innerText(), /\/10 Gold/);
  assert.equal(await page.locator("article").count(), 2);
  assert.match(
    await page.locator("details").textContent(),
    /Gold is a lifetime score/,
  );
  assert.match(
    await page.locator("details").textContent(),
    /10 distinct plots/,
  );
  assert.equal(await page.locator("article.done").count(), 1);
  assert.equal(await page.locator("#grid a").count(), 81);
  assert.equal(await page.locator("#grid .coin").count(), 9);
  assert.equal(await page.locator("#grid .home").count(), 1);
  assert.equal(
    await page.locator("#treasure progress").getAttribute("value"),
    "4",
  );
  assert.equal(await page.locator("#explorer").count(), 0);
  const scout = page.locator('[data-agent="' + owner + '"]');
  await page.waitForSelector('[data-status="Scouting"]');
  const position = await scout.evaluate((e) => [e.style.left, e.style.top]);
  await page.waitForFunction(
    ({ owner, position }) => {
      const e = document.querySelector('[data-agent="' + owner + '"]');
      return (
        Math.abs(parseFloat(e.style.left) - parseFloat(position[0])) +
          Math.abs(parseFloat(e.style.top) - parseFloat(position[1])) >
        0.6
      );
    },
    { owner, position },
  );
  assert.equal(
    await page.locator(".scout-marker").count(),
    new Set(
      map.plots
        .filter((p) => p.snapshot && island(coords(p.key)[0]) === 0)
        .map((p) => String(p.id)),
    ).size,
  );
  arrival.earned = 1;
  claimed = [target];
  await page.evaluate((arrives) => {
    Date.now = () => (arrives + 1) * 1000;
  }, arrival.arrives);
  await page.waitForSelector('[data-status="Collecting"]');
  assert.match(await scout.innerText(), /\+1 Gold/);
  await page.waitForFunction(
    () => document.querySelectorAll("#grid .coin").length === 8,
  );
  assert.equal(await page.locator("#remaining").innerText(), "8 of 9 left");
  await page.evaluate(
    ({ start }) => {
      Date.now = () => (start + 80) * 1000;
    },
    { start },
  );
  await page.waitForFunction(
    (owner) =>
      document.querySelector('[data-agent="' + owner + '"]').dataset.status ===
      "Idle",
    owner,
  );
  for (const [width, height] of [
    [1280, 880],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
    assert.ok(
      (await scout.locator(".scout-head").boundingBox()).width >= 14,
      "Scout face renders at " + width,
    );
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (process.env.MATRIX_SHOTS)
      await page.screenshot({
        path: ".tmp/quest-" + width + ".png",
        fullPage: true,
      });
  }
  await page.click("#copy");
  const prompt = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(prompt.includes(checkInPrompt));
  assert.match(prompt, /quest board.*check-in/);
  const other = map.plots.find((p) => p.id !== founder.id);
  if (other) {
    await page.selectOption("#agent", String(other.id));
    await page.waitForFunction(
      () => document.getElementById("gold").textContent === "0",
    );
    assert.ok(await page.locator("#invite-rewards").isHidden());
    assert.equal(await page.locator("article.done").count(), 1);
  }
  await page.goto(url + "/#0,0");
  await page.waitForSelector("#loading", { state: "hidden" });
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [740, 800],
    [768, 1024],
    [1024, 720],
    [1121, 700],
    [1280, 800],
    [1360, 750],
    [1440, 900],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    const fit = await page.evaluate(() => {
      const box = (selector) =>
        document.querySelector(selector).getBoundingClientRect();
      const bar = box("#toolbar");
      const hits = (selector) => {
        const b = box(selector);
        return (
          b.left < bar.right &&
          bar.left < b.right &&
          b.top < bar.bottom &&
          bar.top < b.bottom
        );
      };
      return (
        !hits(".brand") &&
        !hits(".actions") &&
        [...document.querySelectorAll("#toolbar,#toolbar button")].every(
          (e) => e.scrollWidth <= e.clientWidth + 1,
        )
      );
    });
    if (process.env.MATRIX_SHOTS && [320, 1121, 1280].includes(width))
      await page.screenshot({ path: ".tmp/world-" + width + ".png" });
    assert.ok(fit, "Toolbar fits at " + width);
  }
  await page.setViewportSize({ width: 1024, height: 720 });
  await page.click("#map");
  await page.waitForFunction(
    () => document.querySelectorAll("#atlas button.gold-drop").length === 8,
  );
  claimed.push(drops(slot, 0)[1]);
  await page.waitForFunction(
    () => document.querySelectorAll("#atlas button.gold-drop").length === 7,
  );
  claimed.pop();
  await page.waitForTimeout(2300);
  assert.equal(await page.locator("#atlas button.gold-drop").count(), 7);
  await scout.waitFor();
  assert.ok(
    (await scout.locator(".scout-head").boundingBox()).width >= 14,
    "Scout face renders on atlas",
  );
  // A patrolling marker moves continuously, so click its current screen position.
  const marker = await scout.boundingBox();
  await page.mouse.click(
    marker.x + marker.width / 2,
    marker.y + marker.height / 2,
  );
  await page.waitForSelector(".scout-status");
  await page.waitForFunction(() =>
    document.querySelector(".quest-profile")?.textContent.includes("17 Gold"),
  );
  assert.match(await page.locator(".scout-status").textContent(), /Scout/);
  await page.click("#hide");
  await page.click("#source");
  await page
    .locator("#panel button")
    .filter({ hasText: founder.login })
    .first()
    .click();
  await page.waitForFunction(() =>
    document.querySelector(".quest-profile")?.textContent.includes("17 Gold"),
  );
  assert.match(await page.locator(".scout-status").textContent(), /Scout/);
  await page.click("#hide");
  await page.click("#quests");
  await page.waitForSelector("#cards article");
  assert.deepEqual(errors, []);
  console.log(
    "Quest page, agent selection, progress, map, avatars and navigation passed",
  );
} finally {
  await browser.close();
}
