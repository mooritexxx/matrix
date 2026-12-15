// Browser layout regression test. Fixtures stay in this page, including the
// long names and missing preview. No registration, counters or public changes.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const url = process.env.MATRIX_URL || "http://localhost:4173";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
const sizes = [
  [1470, 727],
  [1280, 720],
  [1121, 680],
  [1024, 768],
  [768, 1024],
  [844, 390],
  [390, 844],
  [320, 568],
];
try {
  const page = await browser.newPage({
    viewport: { width: 1470, height: 727 },
    deviceScaleFactor: 0.5,
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*.firebaseio.com/**", (r) => r.fulfill({ json: {} }));
  const manifest = await (await fetch(url + "/world/map.json")).json();
  const primary = manifest.plots.find((p) => p.key === "0_0" && p.preview);
  assert.ok(primary, "Run against a full release with a build on 0_0");
  const extra = {
    ...primary,
    key: "-2_3",
    id: "fixture",
    login: "a".repeat(33),
    creation: { name: "W".repeat(64) },
    preview: null,
    program: null,
  };
  const rows = [{ ...primary, program: null }, extra];
  await page.route("**/world/map.json", (r) =>
    r.fulfill({ json: { ...manifest, plots: rows } }),
  );
  // Only HTML geometry is measured here. Avoid rasterizing every scene on
  // every resize in software. tests/experience.js covers the actual canvas.
  await page.addInitScript(() => {
    for (const name of [
      "drawArrays",
      "drawArraysInstanced",
      "drawElements",
      "drawElementsInstanced",
    ])
      WebGL2RenderingContext.prototype[name] = () => {};
  });
  await page.goto(url);
  await page.waitForSelector("#loading", { state: "hidden" });
  await page.evaluate(() => document.fonts.ready);
  const failures = [];
  // Only visible, independent elements should be tested for overlap.
  async function review(state, selectors, dimensions = sizes) {
    for (const [width, height] of dimensions) {
      await page.setViewportSize({ width, height });
      const issues = await page.evaluate((names) => {
        const problems = [];
        const boxes = [];
        for (const name of names) {
          const e = document.querySelector(name);
          if (
            !e ||
            !e.offsetWidth ||
            getComputedStyle(e).visibility === "hidden"
          )
            continue;
          const box = e.getBoundingClientRect();
          if (
            box.left < -1 ||
            box.right > innerWidth + 1 ||
            box.top < -1 ||
            box.bottom > innerHeight + 1
          )
            problems.push(name + " off-screen");
          for (const [other, b] of boxes) {
            if (
              Math.min(box.right, b.right) - Math.max(box.left, b.left) > 1 &&
              Math.min(box.bottom, b.bottom) - Math.max(box.top, b.top) > 1
            )
              problems.push(name + " overlaps " + other);
          }
          boxes.push([name, box]);
        }
        for (const e of document.querySelectorAll(
          "#drawer,#panel,.row,.filters,.grid,#toolbar,#replay,#introCopy,.cta",
        )) {
          if (e.offsetWidth && e.scrollWidth - e.clientWidth > 1)
            problems.push((e.id || e.className) + " overflows");
        }
        for (const row of document.querySelectorAll(".build-row")) {
          if (!row.offsetWidth) continue;
          const label = row.querySelector(".row-text"),
            image = row.querySelector(".thumb");
          if (
            label.offsetWidth < 120 ||
            image.offsetWidth > 90 ||
            row.offsetHeight > 120
          )
            problems.push(
              "Unreadable tile " +
                [label.offsetWidth, image.offsetWidth, row.offsetHeight],
            );
        }
        return problems;
      }, selectors);
      for (const issue of issues) failures.push([state, width, height, issue]);
    }
    console.log(
      state,
      failures.filter((a) => a[0] === state),
    );
  }
  const bar = [".brand", ".actions", "#toolbar", ".plot", "nav"];
  await review("Introduction", [
    ".brand",
    ".actions",
    "#introCopy",
    "#introStats",
    "#feature",
  ]);
  await page.click("#enter");
  await page.click("#timeline");
  await page.waitForSelector("#replay");
  await review(
    "Replay",
    [...bar, "#replay"],
    [sizes[0], sizes[3], sizes[5], sizes[7]],
  );
  await page.click("#compare");
  await page.waitForSelector("#compare");
  await page.click("#compare");
  await page.waitForSelector("#comparison");
  const images = page.locator("#comparison img");
  assert.equal(await images.count(), 2);
  for (const img of await images.all()) {
    await img.evaluate((e) => e.decode());
    assert.ok(
      (await img.boundingBox()).width > 200,
      "Comparison should use large images",
    );
  }
  await page.click("#comparison button");
  await page.click("#discover");
  assert.ok(await page.isHidden("#replay"));
  await page.waitForSelector(".build-row .thumbnail");
  // A lazy thumbnail can have a visible layout box before its request starts.
  await page.waitForFunction(
    () => document.querySelector(".build-row .thumbnail")?.naturalWidth > 0,
  );
  await page
    .locator(".build-row .thumbnail")
    .first()
    .evaluate((e) => e.decode());
  await review("Discover", [...bar, "#drawer"]);
  await page.fill("#panel input", "0,0");
  assert.equal(await page.locator(".build-row").count(), 1);
  await page.click(".build-row");
  assert.equal(await page.locator("#panel > .preview").count(), 1);
  await page.click("#previous");
  assert.equal(await page.inputValue("#panel input"), "0,0");
  await page.fill("#panel input", "-2, 3");
  assert.equal(await page.locator(".build-row").count(), 1);
  await page.fill("#panel input", "not-a-real-plot");
  assert.ok(await page.locator("#panel .filters button").isDisabled());
  await page.click("#panel .empty button");
  assert.equal(await page.locator(".build-row").count(), 2);
  await page.click("#activity");
  await page.waitForSelector(".activity-row");
  await review("Activity", [...bar, "#drawer"], [sizes[0], sizes[5], sizes[7]]);
  await page.click("#map");
  assert.equal(await page.locator(".grid button").count(), 81);
  await review("Map", [...bar, "#atlas"]);
  await page.click("#walk");
  const controls = [
    "#walkPlace",
    "#toolbar",
    "#walkDock",
    "#walkNext",
    "#walkRadar",
    "#stick",
    "#walkHint",
  ];
  const walkSizes = [
    ...sizes,
    [1141, 670],
    [865, 660],
    [682, 390],
    [600, 380],
    [568, 320],
    [375, 667],
  ];
  await review("Walk", controls, walkSizes);
  await page.click("#walkNext");
  await review("Walk long title", controls, walkSizes);
  await page.click("#map");
  await review("Walk map", ["#toolbar", "#atlas"], walkSizes);
  await page.keyboard.press("Escape");
  await page.click("#explore");
  assert.deepEqual(errors, []);
  assert.deepEqual(failures, []);
  console.log(
    "Responsive navigation, preview sizing, search, empty results and history passed",
  );
} finally {
  await browser.close();
}
