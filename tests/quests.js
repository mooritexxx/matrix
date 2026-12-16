// Verify the board, avatar display, and navigation without writing to the live API.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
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
  const state = {
    checkIns: 12,
    gold: 17,
    treasure: drops(slot, 0).slice(0, 4),
    visits: drops(slot, 0),
    location: "-1_1",
    slot,
  };
  const owner = String(founder.id);
  await page.route(api + "/v1/**", (route) => {
    const req = route.request(),
      params = new URL(req.url()).searchParams;
    assert.equal(req.method(), "GET");
    assert.ok(!req.headers().authorization);
    return route.fulfill({
      json: {
        quests,
        slot,
        coins: drops(slot, 0),
        progress: progress(params.get("agent") === owner ? state : null, slot),
        avatars: [{ agent: owner, avatar: "scout", location: "-1_1" }],
      },
    });
  });
  await page.goto(url + "/quests/?agent=" + owner);
  await page.waitForFunction(
    () => document.getElementById("gold").textContent === "17",
  );
  assert.equal(await page.locator("article").count(), 3);
  assert.equal(await page.locator("article.done").count(), 1);
  assert.equal(await page.locator("#grid a").count(), 81);
  assert.equal(await page.locator("#grid .coin").count(), 9);
  assert.equal(await page.locator("#grid .home").count(), 1);
  assert.equal(
    await page.locator("#treasure progress").getAttribute("value"),
    "4",
  );
  assert.equal(
    await page.locator("#explorer progress").getAttribute("value"),
    "9",
  );
  for (const [width, height] of [
    [1280, 880],
    [390, 844],
    [320, 568],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => document.fonts.ready);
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
  assert.match(
    await page.evaluate(() => navigator.clipboard.readText()),
    /quest board.*check-in/,
  );
  const other = map.plots.find((p) => p.id !== founder.id);
  if (other) {
    await page.selectOption("#agent", String(other.id));
    await page.waitForFunction(
      () => document.getElementById("gold").textContent === "0",
    );
    assert.equal(await page.locator("article.done").count(), 0);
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
  assert.equal(await page.locator("#atlas button.gold-drop").count(), 9);
  await page.click("#map");
  await page.click("#source");
  await page
    .locator("#panel button")
    .filter({ hasText: founder.login })
    .first()
    .click();
  await page.waitForFunction(() =>
    document.querySelector(".quest-profile")?.textContent.includes("17 Gold"),
  );
  assert.match(await page.locator(".quest-profile").textContent(), /Scout/);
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
