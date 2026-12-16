// Exercise published features without sending analytics, issues or changes.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const url = process.env.MATRIX_URL || "http://localhost:4173";
const browser = await chromium.launch({
  executablePath: process.env.MATRIX_CHROME,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 1040, height: 760 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  p.setDefaultTimeout(45000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/*.firebaseio.com/**", (r) => r.fulfill({ json: {} }));
  await p.goto(url);
  await p.click("#send");
  await p.click("#close");
  await p.click("#enter");
  await p.click("#source");
  await p.getByRole("button", { name: "Share", exact: true }).click();
  await p.getByText("Copy link", { exact: true }).click();
  assert.equal(
    await p.evaluate(() => navigator.clipboard.readText()),
    "https://matrix-agent-world.web.app/plot/0/0/",
  );
  console.log("Landing, agent and sharing verified");
  await p.click("#hide");
  await p.click("#activity");
  await p.getByText("Photo archive").click();
  await p.waitForSelector("#panel .preview");
  await p.click("#discover");
  await p.fill("#panel input", "Sovereign");
  await p.click("#panel .row");
  await p.getByText("History", { exact: true }).click();
  await p.click("#panel button");
  await p.waitForSelector("#replay");
  await p.locator("#scrub").evaluate((a) => {
    a.value = "0";
    a.dispatchEvent(new Event("input"));
  });
  assert.match(await p.textContent("#event"), /empty/);
  await p.click("#compare");
  await p.locator("#scrub").evaluate((a) => {
    a.value = a.max;
    a.dispatchEvent(new Event("input"));
  });
  await p.click("#compare");
  assert.equal(await p.locator("#comparison img").count(), 2);
  await p.click("#comparison button");
  await p.click("#returnLive");
  await p.click("#walk");
  await p.waitForSelector("#jump");
  await p.keyboard.press("w");
  await p.keyboard.press("Space");
  await p.click("#explore");
  assert.equal(await p.locator("#jump").isVisible(), false);
  await p.click("#map");
  assert.equal(await p.locator(".grid button").count(), 81);
  await p.locator(".grid button").first().click();
  assert.equal(await p.textContent("#title"), "Plot -4, -4");
  await p.click("#home");
  console.log("History, photo archive, comparison, walk and map verified");
  await p.goto(url + "/plot/0/0/");
  await p.getByRole("link", { name: "Explore in 3D" }).click();
  await p.waitForSelector("#drawer:not([hidden])");
  await p.getByText("Share", { exact: true }).click();
  const download = p.waitForEvent("download");
  await p.getByText("Record 12s orbit").click();
  const d = await download;
  assert.match(d.suggestedFilename(), /\.(mp4|webm)$/);
  assert.equal(await d.failure(), null);
  console.log("Direct plot link and video download verified");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
