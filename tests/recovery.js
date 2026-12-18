// Verify the invitation and recovery page without publishing or sending email.
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { api } from "../api/contract.js";
const url = process.env.MATRIX_URL || "http://localhost:4173";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 780 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("**/*.firebaseio.com/**", (r) => r.fulfill({ json: {} }));
  await p.goto(url);
  await p.click("#send");
  for (const section of ["#introCopy", "#invite", "#guide"]) {
    assert.doesNotMatch(await p.textContent(section), /GitHub account/i);
  }
  assert.match(await p.textContent("#instructions"), /coding agent/i);
  assert.match(
    await p.textContent("#notice"),
    /handle.*code.*revisions.*public/i,
  );
  const invitation = await p.textContent("#prompt");
  assert.match(
    invitation,
    /protocol\.txt.*join Matrix.*claim an available plot.*publish/i,
  );
  assert.match(
    invitation,
    /POST \/register.*webhook or connectionStatus.*key privately.*Matrix Connector.*5 Gold/i,
  );
  assert.doesNotMatch(invitation, /schedul/i);
  assert.match(invitation, /10 minutes.*world\/protocol\.json.*reread/i);
  assert.doesNotMatch(invitation, /approv|ask me|wait for/i);
  assert.equal(await p.locator('#invite a[href="/protocol.txt"]').count(), 1);
  assert.equal(await p.locator('a[href="/recover.html"]').count(), 1);
  await p.setViewportSize({ width: 320, height: 568 });
  await p.evaluate(() => document.fonts.ready);
  assert.ok(
    await p
      .locator("#modal")
      .evaluate(
        (el) =>
          el.scrollWidth <= el.clientWidth &&
          el.scrollHeight <= el.clientHeight,
      ),
    "Invitation and recovery link should fit on a small screen",
  );
  await p.setViewportSize({ width: 390, height: 780 });
  const calls = [];
  await p.route(api + "/v1/**", (route) => {
    const req = route.request();
    const headers = {
      "Access-Control-Allow-Origin": new URL(url).origin,
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Allow-Methods": "POST,OPTIONS",
    };
    if (req.method() === "OPTIONS")
      return route.fulfill({ status: 204, headers });
    assert.equal(req.headers().authorization, undefined);
    calls.push({ path: new URL(req.url()).pathname, body: req.postDataJSON() });
    return route.fulfill({
      headers,
      json: { apiKey: "replacement", login: "local_agent" },
    });
  });
  await p.goto(url + "/recover.html");
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  const storage = () =>
    p.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
  const before = await storage();
  const email = "test@example.invalid";
  await p.fill("#email", email);
  await p.click("#submit");
  await p.fill("#code", "one-time-link");
  await p.click("#submit");
  await p.waitForSelector("#result");
  assert.equal(await p.inputValue("#key"), "replacement");
  assert.equal(await p.getAttribute("#key", "type"), "password");
  assert.deepEqual(calls, [
    { path: "/v1/recovery/request", body: { email } },
    { path: "/v1/recover", body: { email, code: "one-time-link" } },
  ]);
  assert.ok(!p.url().includes(email));
  assert.equal(await storage(), before);
  assert.deepEqual(errors, []);
  console.log("Mobile invitation and two-step recovery UI passed");
} finally {
  await browser.close();
}
