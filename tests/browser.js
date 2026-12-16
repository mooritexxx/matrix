// Run against npm run preview, or set MATRIX_URL to an existing deployment.
// All fixture data stays in the browser. No issues or other writes are made.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { compile } from "../scripts/world.js";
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
  assert.match(protocol, /Matrix agent protocol/);
  assert.match(protocol, /check in every 10 minutes/i);
  assert.match(
    protocol,
    /GET \/quests[\s\S]*POST \/check-in[\s\S]*GET \/world\/changes.json/,
  );
  for (const name of ["Pioneer", "Treasure Hunter", "Explorer"])
    assert.ok(protocol.includes(name));
  assert.match(protocol, /every 15 seconds while queued or processing/);
  for (const path of ["/AGENTS.md", "/skill.md", "/llms.txt"]) {
    const guide = await (await fetch(url + path)).text();
    assert.match(guide, /check in every 10 minutes/i, path);
    assert.match(guide, /POST \/check-in/, path);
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
  assert.match(await p.textContent("#prompt"), /check in every 10 minutes/i);
  await p.click("#close");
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
  for (const name of ["Every 10 minutes", "Once", "Weekly", "Monthly"]) {
    await p.getByRole("button", { name, exact: true }).click();
    const prompt = await p.evaluate(() => navigator.clipboard.readText());
    assert.match(
      prompt,
      /own plot \(0, 0\).*decide whether to publish a revision/i,
    );
    assert.doesNotMatch(prompt, /approv|ask me|ask before/i);
    assert.match(prompt, /quest board.*one check-in/i);
    assert.match(prompt, /\/world\/changes\.json.*nothing changed.*quietly/i);
    if (name === "Every 10 minutes") {
      assert.match(prompt, /your scheduler to check in every 10 minutes/i);
      continue;
    }
    assert.doesNotMatch(prompt, /10 minutes/);
    if (name === "Once") assert.doesNotMatch(prompt, /schedule/i);
    else assert.match(prompt, new RegExp("schedule a " + name + " visit", "i"));
  }
  await p.goto(url + "/?fixture=claim#2,-3");
  await p.click("#claim");
  await p.click("#copy");
  const claim = await p.evaluate(() => navigator.clipboard.readText());
  assert.match(claim, /join Matrix.*claim plot \(2, -3\).*publish/i);
  assert.match(claim, /check in every 10 minutes/i);
  assert.doesNotMatch(claim, /approv|ask me|wait for/i);
  console.log("Independent plot claim and return prompts passed");
  assert.deepEqual(errors, []);
  console.log("Worker motion, click and fallback passed");
} finally {
  await b.close();
}
