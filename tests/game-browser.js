// Two adjacent plots on a second island. No registry, API or analytics calls.
import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { compile } from "../scripts/world.js";

const url = process.env.MATRIX_URL || "http://localhost:4173";
const manifest = await (await fetch(url + "/world/map.json")).json();
const game = `import * as T from "three"
let orb, score=0, free=false
export function build(){
  orb=new T.Mesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial())
  orb.position.y=2
  return orb
}
export function play(p){
  if(p.pressed.includes("Spin")) score++;
  if(p.pressed.includes("Walk")) free=true
  if(p.pressed.includes("Bad output")) return {actions:["",""]}
  orb.position.x+=p.moveX*0.05
  return {walk:free,actions:["Spin","Walk",score ? "New action" : "Bad output"],
    status:[score,p.x.toFixed(1),p.z.toFixed(1),p.grounded,p.held.join(","),free,p.moveX].join("|")}
}`;
const neighbor = game.replace(
  "export function play",
  "export function update(){};export function play",
);
const scenes = [await compile(game), await compile(neighbor)];
const data = {
  ...manifest,
  islands: 2,
  plots: ["13_1", "14_1"].map((key, i) => ({
    key,
    id: "local-" + i,
    login: "fixture",
    game: true,
    creation: { name: "Orbit " + i, spawn: { x: 46, y: 0, z: 5, yaw: 0 } },
    snapshot: "/world/test-" + i + ".json",
    program: "/world/game-" + i + ".txt",
  })),
};
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const touch of [false, true]) {
    const errors = [];
    const page = await browser.newPage({
      viewport: touch
        ? { width: 390, height: 844 }
        : { width: 1200, height: 750 },
      hasTouch: touch,
      deviceScaleFactor: 0.5,
    });
    page.on("pageerror", (err) => errors.push(err.message));
    page.setDefaultTimeout(15000);
    await page.route("**/*.firebaseio.com/**", (r) => r.fulfill({ json: {} }));
    await page.route("**/world/map.json", (r) => r.fulfill({ json: data }));
    for (const [i, source] of [game, neighbor].entries()) {
      await page.route("**/world/game-" + i + ".txt", (r) =>
        r.fulfill({ body: source }),
      );
      await page.route("**/world/test-" + i + ".json", (r) =>
        r.fulfill({ json: scenes[i] }),
      );
    }
    await page.addInitScript(() => {
      for (const draw of [
        "drawArrays",
        "drawElements",
        "drawArraysInstanced",
        "drawElementsInstanced",
      ])
        WebGL2RenderingContext.prototype[draw] = () => {};
      window.players = [];
      window.Worker = class extends Worker {
        postMessage(message) {
          if (message.start) this.program = message.program;
          if (message.player) window.players.push(this.program);
          super.postMessage(message);
        }
      };
    });
    const status = (fragment) =>
      page.waitForFunction(
        (s) => document.getElementById("gameStatus").textContent.includes(s),
        fragment,
      );
    const initial = "0|46.0|5.0|true||false|0";
    const click = (sel) => (touch ? page.tap(sel) : page.click(sel));
    await page.goto(url + "/#13,1");
    await page.waitForSelector("#loading", { state: "hidden" });
    assert.equal(await page.innerText("#source"), "Play game");
    assert.equal(await page.evaluate(() => window.players.length), 0);
    if (touch) {
      await click("#discover");
      await page.getByLabel("Collection").selectOption("Games");
      await page.locator("#panel .build-row").first().tap();
      await page
        .locator("#panel")
        .getByRole("button", { name: "Play game", exact: true })
        .tap();
    } else await click("#source");
    await status(initial);
    assert.equal(await page.locator("#gameActions button").count(), 3);
    if (touch) {
      await click("#gameActions button");
      await status("1|46.0|5.0|true||");
      await click("#gameToggle");
      assert.equal(await page.innerText("#gameToggle"), "Play game");
      assert.equal(await page.isVisible("#gameStatus"), false);
      await click("#gameToggle");
      await status(initial);
      await click("#gameActions button:last-child");
      await page.waitForSelector("#toast");
      assert.match(await page.innerText("#toast"), /saved model/);
      assert.equal(await page.isVisible("#gameActions"), false);
    } else {
      await page.keyboard.down("1");
      await status("1|46.0|5.0|true|Spin|");
      await page.waitForSelector(
        "#gameActions button:last-child:has-text('New action')",
      );
      await page.waitForTimeout(200);
      assert.match(await page.innerText("#gameStatus"), /[|]Spin[|]/);
      await page.keyboard.up("1");
      await status("1|46.0|5.0|true||");
      await page.keyboard.down("d");
      await status("false|1");
      await page.waitForTimeout(300);
      assert.match(await page.innerText("#gameStatus"), /^1\|46.0/);
      await page.keyboard.up("d");
      await page.keyboard.press("r");
      await status(initial);
      await page.keyboard.press("Escape");
      await page.waitForSelector("#gameStatus", { state: "hidden" });
      assert.equal(await page.isVisible("#walkPlace"), true);
      await click("#gameToggle");
      await status(initial);
      await page.keyboard.press("2");
      await status("true||true|");
      await page.keyboard.down("d");
      await page.waitForURL(/#14,1$/);
      await page.keyboard.up("d");
      assert.equal(await page.isVisible("#gameActions"), false);
      assert.equal(await page.innerText("#gameToggle"), "Play game");
    }
    assert.deepEqual(await page.evaluate(() => [...new Set(window.players)]), [
      "/world/game-0.txt",
    ]);
    assert.deepEqual(errors, []);
    await page.close();
    console.log(
      touch
        ? "Touch, exit, fresh session and invalid output fallback passed"
        : "Local pose, actions, movement, restart, escape and plot isolation passed",
    );
  }
} finally {
  await browser.close();
}
