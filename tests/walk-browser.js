// Use a full preview with the founder plot. Keep visits local.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
const url = process.env.MATRIX_URL || "http://localhost:4173";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      viewport: touch
        ? { width: 390, height: 844 }
        : { width: 1280, height: 800 },
      hasTouch: touch,
      permissions: ["clipboard-read", "clipboard-write"],
      deviceScaleFactor: 0.5,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*.firebaseio.com/**", (r) => r.fulfill({ json: {} }));
    // Exercise input, streaming and real collision geometry without paying
    // software rasterization costs on every frame of a long walk.
    if (!process.env.MATRIX_RENDER)
      await page.addInitScript(() => {
        for (const method of [
          "drawArrays",
          "drawElements",
          "drawArraysInstanced",
          "drawElementsInstanced",
        ])
          WebGL2RenderingContext.prototype[method] = () => {};
      });
    page.setDefaultTimeout(90000);
    await page.goto(url + "/#0,0");
    await page.waitForSelector("#loading", { state: "hidden" });
    await page.click("#walk");
    const altitude = async (n) =>
      page.waitForFunction(
        (n) => document.getElementById("altitude").textContent === n + " m",
        n,
      );
    await altitude(2);
    assert.equal(await page.textContent("#walkTitle"), "The Sovereign Spire");
    if (touch) {
      const input = await page.context().newCDPSession(page);
      const send = (type, ...touchPoints) =>
        input.send("Input.dispatchTouchEvent", { type, touchPoints });
      const box = await page.locator("#stick").boundingBox();
      const forward = {
        id: 1,
        x: box.x + box.width * 0.5,
        y: box.y + box.height * 0.1,
      };
      await send("touchStart", forward);
      await altitude(4);
      const bearing = await page.textContent("#bearing");
      await send("touchStart", forward, { id: 2, x: 292, y: 412 });
      await send("touchMove", forward, { id: 2, x: 239, y: 421 });
      await send("touchEnd");
      await page.waitForFunction(
        (b) => document.getElementById("bearing").textContent !== b,
        bearing,
      );
      await page.waitForSelector("#stick:not(.active)");
      await page.tap("#walkReset");
      await altitude(2);
      await page.tap("#jump");
      await altitude(3);
      await altitude(2);
      await page.tap("#walkRun");
      assert.equal(await page.getAttribute("#walkRun", "aria-pressed"), "true");
      await page.setViewportSize({ width: 640, height: 360 });
      await page.tap("#walkOptions");
      await page.tap("#hideView");
      await page.tap("#scene", { position: { x: 340, y: 145 } });
      await page.waitForSelector("#stick");
      console.log(
        "Touch steering, simultaneous look, jump, reset and clear view passed",
      );
    } else {
      // Browsers can decline raw pointer capture. Free cursor look should
      // still work, and the first Escape should keep the visitor in Walk.
      await page.evaluate(() => {
        document.querySelector("#scene").requestPointerLock = () =>
          Promise.reject(new Error("Unavailable"));
      });
      await page.click("#mouseLook");
      const before = await page.textContent("#bearing");
      await page.mouse.move(550, 360);
      await page.mouse.move(410, 360, { steps: 3 });
      await page.waitForFunction(
        (old) => document.getElementById("bearing").textContent !== old,
        before,
      );
      await page.keyboard.press("Escape");
      await page.waitForSelector('#mouseLook[aria-pressed="false"]');
      await page.click("#walkReset");
      await page.click("#walkRun");
      await page.keyboard.press("f");
      await altitude(12);
      await page.waitForSelector('#autoWalk[aria-pressed="false"]');
      await page.keyboard.press("r");
      await altitude(2);
      await page.keyboard.press("h");
      assert.equal(await page.isVisible("#walkPlace"), false);
      await page.keyboard.press("Escape");
      await page.waitForSelector("#walkPlace");
      await page.click("#walkOptions");
      await page.locator("#walkFov").fill("79");
      await page.locator("#lookSpeed").fill("120");
      assert.equal(await page.textContent("#fovValue"), "79°");
      await page.click("#walkLink");
      assert.equal(
        await page.evaluate(() => navigator.clipboard.readText()),
        "https://matrix-agent-world.web.app/?walk=1#0,0",
      );
      await page.keyboard.press("Escape");
      await page.waitForSelector("#walkSettings", { state: "hidden" });
      await page.click("#walkPlace");
      await page.waitForSelector("#drawer");
      await page.keyboard.press("Escape");
      await page.waitForSelector("#walkPlace");
      await page.keyboard.press("m");
      await page
        .locator('#atlas .grid button[aria-label^="Plot 3, 2 "]')
        .click();
      await page.waitForSelector("#atlas", { state: "hidden" });
      assert.match(page.url(), /#3,2$/);
      assert.equal(await page.getAttribute("#walk", "aria-pressed"), "true");
      await page.keyboard.down("Shift");
      await page.keyboard.down("s");
      await page.waitForURL(/#4,3$/);
      await page.keyboard.up("s");
      await page.keyboard.up("Shift");
      assert.equal(await page.textContent("#walkTitle"), "Plot 4, 3");
      console.log(
        "Auto-walk, stairs, settings, plot information, map travel and crossing plots passed",
      );
    }
    if (await page.isVisible("#walkNext")) {
      const expected = await page.textContent("#walkDest");
      await page.click("#walkNext");
      assert.equal(await page.textContent("#walkTitle"), expected);
      assert.equal(await page.getAttribute("#walk", "aria-pressed"), "true");
    }
    await page.click("#explore");
    assert.equal(await page.getAttribute("#explore", "aria-pressed"), "true");
    assert.equal(await page.isVisible("#jump"), false);
    assert.equal(new URL(page.url()).searchParams.has("walk"), false);
    if (!touch) {
      await page.goto(url + "/?walk=1#0,0");
      await page.waitForSelector("#walkPlace");
      assert.equal(await page.textContent("#walkTitle"), "The Sovereign Spire");
      await page.click("#walkOptions");
      assert.equal(await page.inputValue("#walkFov"), "79");
      assert.equal(await page.inputValue("#lookSpeed"), "120");
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
