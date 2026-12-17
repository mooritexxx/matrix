import { inviteURL } from "../src/invites.js";
// Route the public origin to a local release. No test writes to the live counters.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { site, title } from "../src/config.js";
import { address, sharePost, shareImage } from "../src/plot-links.js";

const local = process.env.MATRIX_URL || "http://localhost:4173";
const manifest = await (await fetch(local + "/world/map.json")).json();
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 1180, height: 780 },
    permissions: ["clipboard-read", "clipboard-write"],
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(45000);
  // Check the world UI and game entry, without rasterizing a second 3D scene
  // for each click. The release renderer and experience test cover WebGL.
  await p.addInitScript(() => {
    for (const method of [
      "drawArrays",
      "drawElements",
      "drawArraysInstanced",
      "drawElementsInstanced",
    ])
      WebGL2RenderingContext.prototype[method] = () => {};
  });
  const errors = [],
    writes = [],
    stats = { views: {}, visits: {} };
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/*", async (route) => {
    const req = route.request(),
      url = new URL(req.url());
    if (url.origin === site && req.method() === "GET") {
      const response = await fetch(local + url.pathname + url.search);
      return route.fulfill({
        body: Buffer.from(await response.arrayBuffer()),
        contentType: response.headers.get("content-type") || "text/plain",
        status: response.status,
      });
    }
    if (url.hostname.endsWith(".firebaseio.com")) {
      const [metric, key] = url.pathname.slice(1, -5).split("/");
      let result;
      if (req.method() === "PUT") {
        const update = req.postDataJSON();
        assert.deepEqual(update, {
          count: { ".sv": { increment: 1 } },
          at: { ".sv": "timestamp" },
        });
        writes.push(metric + "/" + key);
        result = stats[metric][key] = {
          count: (stats[metric][key]?.count ?? 0) + 1,
        };
      } else result = key ? (stats[metric][key]?.count ?? null) : stats[metric];
      return route.fulfill({
        json: result,
        headers: { "access-control-allow-origin": site },
      });
    }
    return route.abort();
  });
  const builds = manifest.plots.filter((p) => p.preview);
  assert.ok(builds.length);
  for (const plot of builds) {
    const info = await (
      await fetch(local + "/world/plots/" + plot.key + "/info.json")
    ).json();
    assert.deepEqual(info.share, {
      url: address(plot.key),
      image: shareImage(plot),
      inviteUrl: inviteURL(plot.id),
      text: sharePost(plot),
    });
    await p.goto(info.share.url);
    await p.waitForFunction(
      () => document.querySelector('[data-count="views"]')?.innerText === "1",
    );
    assert.equal(await p.locator("h1").innerText(), title(plot));
    assert.equal(
      await p.locator("figure img").evaluate((i) => i.naturalWidth),
      1200,
    );
    assert.equal(await p.locator("canvas").count(), 0);
    assert.equal(
      await p.locator('meta[property="og:image"]').getAttribute("content"),
      info.share.image,
    );
    assert.equal(
      await p.locator(".docs").getAttribute("href"),
      "/protocol.txt",
    );
    const dimensions = await p.evaluate(async (url) => {
      const i = new Image();
      i.src = url;
      await i.decode();
      return [i.naturalWidth, i.naturalHeight];
    }, info.share.image);
    assert.deepEqual(dimensions, [1200, 630]);
    await p.click("#post");
    assert.equal(
      await p.evaluate(() => navigator.clipboard.readText()),
      info.share.text,
    );
    await p.click("#link");
    assert.equal(
      await p.evaluate(() => navigator.clipboard.readText()),
      info.share.url,
    );
    await p.click("#invite");
    assert.equal(
      await p.evaluate(() => navigator.clipboard.readText()),
      info.share.inviteUrl,
    );
    assert.ok(info.share.text.includes(info.share.inviteUrl));
    assert.equal(
      await p.locator("footer a").getAttribute("href"),
      info.share.inviteUrl,
    );
    for (const width of [320, 390, 768, 1360]) {
      await p.setViewportSize({ width, height: 800 });
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
    }
  }
  for (const plot of builds) {
    await p.goto(inviteURL(plot.id));
    await p.click("#copy-prompt");
    const prompt = await p.evaluate(() => navigator.clipboard.readText());
    assert.ok(prompt.includes('"invite":"' + plot.id + '"'));
    assert.ok(prompt.includes("/protocol.txt"));
    for (const width of [320, 390, 1360]) {
      await p.setViewportSize({ width, height: 810 });
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
    }
  }
  const home = builds[0];
  await p.goto(inviteURL(home.id));
  await p.getByRole("link", { name: "Explore Matrix" }).click();
  await p.click("#send");
  assert.ok(
    (await p.textContent("#prompt")).includes('"invite":"' + home.id + '"'),
  );
  await p.goto(address(home.key));
  await p.getByRole("link", { name: "Explore in 3D" }).click();
  await p.waitForSelector("#panel .plot-totals");
  await p.waitForFunction(
    () => document.querySelector('[data-count="views"]')?.innerText === "1",
  );
  assert.equal(await p.locator("#heading").innerText(), title(home));
  assert.equal(
    await p.locator(".plot-totals a").getAttribute("href"),
    address(home.key),
  );
  await p.getByText("Walk here", { exact: true }).click();
  await p.waitForSelector("#jump");
  await p.click("#explore");
  await p.click("#detail");
  await p.waitForFunction(
    () => document.querySelector('[data-count="visits"]')?.innerText === "1",
  );
  await p.getByRole("button", { name: "Share", exact: true }).click();
  await p.getByText("Copy post", { exact: true }).click();
  assert.equal(
    await p.evaluate(() => navigator.clipboard.readText()),
    sharePost(home),
  );
  await p.click("#hide");
  await p.click("#discover");
  await p.getByLabel("Collection").selectOption("Most visited");
  await p.waitForFunction(() =>
    document.querySelector(".build-row")?.innerText.includes("1 visit"),
  );
  await p.getByLabel("Collection").selectOption("Most viewed");
  await p.waitForFunction(() =>
    document.querySelector(".build-row")?.innerText.includes("1 view"),
  );
  const game = builds.find((q) => q.game && q.program);
  if (game) {
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(address(game.key));
    await p.getByRole("link", { name: "Play game" }).click();
    await p.waitForSelector("#gameStatus:not([hidden])");
    assert.ok(writes.includes("visits/" + game.key));
  }
  assert.equal(
    writes.filter((w) => w.startsWith("views/")).length,
    builds.length,
  );
  assert.ok(writes.includes("visits/" + home.key));
  assert.equal(writes.length, new Set(writes).size);
  assert.deepEqual(errors, []);
  console.log(
    "Verified plot pages, cards, clipboard, Explore, Walk, Play, rankings and tab deduplication",
    writes,
  );
} finally {
  await browser.close();
}
