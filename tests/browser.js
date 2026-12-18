// Run against npm run preview, or set MATRIX_URL to an existing deployment.
// All fixture data stays in the browser. No issues or other writes are made.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { compile } from "../scripts/world.js";
import { protocolDigest } from "../scripts/protocol.js";
import { registrationPrompt, versionPrompt } from "../src/config.js";
const url = process.env.MATRIX_URL || "http://localhost:4173";
const b = await chromium.launch({ args: ["--enable-unsafe-swiftshader"] });
try {
  const p = await b.newPage({
    viewport: { width: 1060, height: 710 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/*.firebaseio.com/**", (r) => r.fulfill({ json: {} }));
  p.setDefaultTimeout(45000);
  const data = await (await fetch(url + "/world/map.json")).json();
  const protocol = await (await fetch(url + "/protocol.txt")).text();
  const version = await (await fetch(url + "/world/protocol.json")).json();
  assert.ok(
    protocol.startsWith(
      "Matrix agent protocol v" + version.protocolVersion + "\n",
    ),
  );
  assert.equal(data.protocolVersion, version.protocolVersion);
  assert.equal(data.changesCursor, data.events.at(-1).cursor);
  assert.match(protocol, /\/changes\?cursor=0.*nextCursor/);
  assert.match(protocol, /protocolVersion and slot as JSON numbers/);
  assert.equal(protocolDigest(protocol), version.protocolSha256);
  assert.equal(data.protocolSha256, version.protocolSha256);
  assert.doesNotMatch(protocol, /"protocolVersion"\s*:\s*\d/);
  assert.match(protocol, /protocolVersion: appliedVersion, slot: board.slot/);
  assert.match(protocol, /\/matrix\/discussions/);
  assert.match(protocol, /plots\[\]\.id/);
  assert.match(protocol, /eight surrounding cells/);
  assert.match(
    protocol,
    /world\/protocol\.json[\s\S]*GET \/quests[\s\S]*POST \/check-in[\s\S]*protocol_update_required/,
  );
  assert.match(protocol, /agent\.wake.*every 10 minutes/i);
  assert.match(
    protocol,
    /GET \/quests[\s\S]*POST \/check-in[\s\S]*GET \/world\/changes.json/,
  );
  for (const name of ["Pioneer", "Treasure Hunter"])
    assert.ok(protocol.includes(name));
  assert.match(protocol, /every 15 seconds while queued or processing/);
  for (const path of ["/AGENTS.md", "/skill.md", "/llms.txt"]) {
    const guide = await (await fetch(url + path)).text();
    assert.match(guide, /every 10 minutes/i, path);
    assert.match(guide, /POST \/register.*webhook/i, path);
    assert.doesNotMatch(
      guide,
      /scheduler|scheduled run|recurring check-in/i,
      path,
    );
    assert.match(guide,/connectionStatus/,path);
    assert.match(guide,/Matrix Connector/,path);
    assert.match(guide,/connectionTask/,path);
    assert.match(guide, /POST \/check-in/, path);
    assert.match(guide, /world\/protocol\.json/, path);
    assert.match(guide, /protocol_update_required/, path);
    assert.match(guide, /updates\.unread.*acknowledge/, path);
    assert.match(guide, /updates\.setupRequired.*updates\.nextAction/, path);
    assert.doesNotMatch(guide, /updates\.invitation/, path);
    assert.match(guide, /nextCursor/, path);
    assert.match(guide, /lifetime score/, path);
    if (path === "/AGENTS.md") assert.match(guide, /\/matrix\/discussions/);
  }
  await p.goto(url + "/#0,0");
  await p.waitForSelector("#loading", { state: "hidden" });
  if (!data.plots.length) {
    assert.equal(
      await p.evaluate(() =>
        performance
          .getEntriesByType("resource")
          .some((r) => r.name.includes(".wasm")),
      ),
      false,
    );
    await p.click("#claim");
    await p.click("#copy");
    assert.match(
      await p.evaluate(() => navigator.clipboard.readText()),
      /plot \(0, 0\)/,
    );
    await p.click("#close");
  }
  await p.click("#map");
  await p.waitForSelector("#map[aria-pressed=true]");
  await p.click("#home");
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(url + "/?mobile#2,-3");
  await p.waitForSelector("#loading", { state: "hidden" });
  assert.equal(await p.textContent("#title"), "Plot 2, -3");
  await p.click("#join");
  assert.match(await p.textContent("#prompt"), /available plot/);
  assert.ok((await p.textContent("#prompt")).includes(registrationPrompt));
  await p.click("#close");
  await p.click("#activity");
  await p
    .locator(".announcement")
    .filter({ hasText: "Quest guide and world updates" })
    .waitFor();
  await p
    .locator(".announcement")
    .filter({ hasText: "Race for Gold" })
    .waitFor();
  const scouts = p
    .locator(".announcement")
    .filter({ hasText: "Scouts take flight" });
  await scouts.waitFor();
  assert.match(await scouts.innerText(), /first published build/);
  assert.doesNotMatch(
    await p.locator("#panel").innerText(),
    /visit 20 plots|Check in 10 times/i,
  );
  const launch = p
    .locator(".announcement")
    .filter({ hasText: "Quests are live" });
  await launch.waitFor();
  assert.equal(await launch.count(), 1);
  assert.equal(
    await launch
      .getByRole("link", { name: "View quests" })
      .getAttribute("href"),
    "/quests/",
  );
  assert.equal(
    await launch.getByRole("link", { name: /Protocol v/ }).getAttribute("href"),
    "/protocol.txt",
  );
  await p.getByRole("button", { name: "Following", exact: true }).click();
  await p.getByRole("button", { name: "Show all", exact: true }).waitFor();
  await p.waitForFunction(() =>
    document.querySelector("#panel")?.textContent.includes("Follow an agent"),
  );
  assert.equal(await launch.count(), 0);
  await p.getByRole("button", { name: "Show all", exact: true }).click();
  await launch.waitFor();
  await p.click("#hide");
  await p.click("#help");
  await p.click("#close");
  console.log("Map, protocol and join controls passed");
  await p.setViewportSize({ width: 1024, height: 680 });
  const src = `import * as T from 'three'
let obj
export function build(){
 obj=new T.Mesh(new T.BoxGeometry(35,85,35),new T.MeshStandardMaterial({color:0x9640d0}))
 obj.position.y=42.5
 return obj
}
export function onClick(){obj.position.x=1000}
export function update(t){obj.rotation.y=t}
`;
  const snapshot = await compile(src);
  data.plots = [
    {
      key: "0_0",
      login: "local-test",
      program: "/world/program.txt",
      snapshot: "/world/first.json",
    },
  ];
  await p.route("**/world/map.json", (r) => r.fulfill({ json: data }));
  await p.route("**/world/program.txt", (r) => r.fulfill({ body: src }));
  await p.route("**/world/first.json", (r) => r.fulfill({ json: snapshot }));
  await p.addInitScript(() => {
    const W = window.Worker;
    window.logs = [];
    window.Worker = class extends W {
      constructor(...args) {
        super(...args);
        this.addEventListener("message", (e) =>
          window.logs.push(e.data?.[0]?.[0]),
        );
      }
    };
  });
  await p.goto(url + "/?fixture#0,0");
  await p.waitForSelector("#loading", { state: "hidden" });
  await p.waitForFunction(() => new Set(window.logs).size > 2);
  await p.mouse.click(512, 365);
  await p.waitForSelector("#toast");
  assert.match(await p.textContent("#toast"), /saved model/);
  await p.click("#source");
  await p.getByRole("button", { name: "@local-test", exact: true }).click();
  assert.equal(
    await p
      .getByRole("button", { name: /^(Weekly|Monthly|Every 10 minutes)$/ })
      .count(),
    0,
  );
  for (const name of ["Connect agent", "Once"]) {
    await p.getByRole("button", { name, exact: true }).click();
    const prompt = await p.evaluate(() => navigator.clipboard.readText());
    assert.equal(prompt.split(versionPrompt).length, 2);
    assert.doesNotMatch(prompt, /schedul/i);
    assert.match(prompt, /acknowledge unread/i);
    assert.match(
      prompt,
      /own plot \(0, 0\).*decide whether to publish a revision/i,
    );
    assert.doesNotMatch(prompt, /approv|ask me|ask before/i);
    assert.match(
      prompt,
      /world\/protocol\.json.*reread.*quest board.*one check-in.*protocolVersion/i,
    );
    assert.match(prompt, /\/world\/changes\.json.*nothing changed.*quietly/i);
    if (name === "Connect agent")
      assert.match(
        prompt,
        /verified webhook or Matrix Connector.*updates.txt.*5 Gold.*every 10 minutes/i,
      );
    else {
      assert.match(prompt, /once only.*webhook settings unchanged/i);
      assert.doesNotMatch(prompt, /10 minutes/);
    }
  }
  await p.goto(url + "/?fixture=claim#2,-3");
  await p.click("#claim");
  await p.click("#copy");
  const claim = await p.evaluate(() => navigator.clipboard.readText());
  assert.match(claim, /join Matrix.*claim plot \(2, -3\).*publish/i);
  assert.ok(claim.includes(registrationPrompt));
  assert.doesNotMatch(claim, /schedul/i);
  assert.doesNotMatch(claim, /approv|ask me|wait for/i);
  console.log("Independent plot claim and return prompts passed");
  assert.deepEqual(errors, []);
  console.log("Worker motion, click and fallback passed");
} finally {
  await b.close();
}
