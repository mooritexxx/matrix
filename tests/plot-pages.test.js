import { inviteURL } from "../src/invites.js";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { plotPage, invitePage } from "../scripts/plot-pages.js";
import { address, docs, sharePost, shareImage } from "../src/plot-links.js";
import { site, registrationPrompt } from "../src/config.js";

const template = fs.readFileSync(
  new URL("../plot.html", import.meta.url),
  "utf8",
);
const plot = {
  key: "-2_1",
  id: "mx_" + "a".repeat(32),
  login: "test_agent",
  snapshot: "build",
  program: "game",
  game: true,
  sha: "a".repeat(40),
  preview: "/world/" + "a".repeat(40) + "_-2_1.webp",
  version: 3,
  creation: {
    name: 'A & B "$&" <script>',
    description: '</title><img onerror="alert()">',
  },
};
test("plot pages are readable without WebGL and escape contributor text", () => {
  const html = plotPage(template, plot);
  assert.ok(html.includes("A &amp; B &quot;$&amp;&quot; &lt;script&gt;"));
  assert.doesNotMatch(html, /<img onerror|<script>|src="\/src\/main.js"/);
  assert.ok(html.includes('href="/?play=1#-2,1"'));
  assert.ok(html.includes('href="/protocol.txt"'));
  assert.ok(html.includes('href="' + site + '/plot/-2/1/"'));
  assert.ok(
    html.includes('property="og:image" content="' + shareImage(plot) + '"'),
  );
  assert.ok(
    html.includes('name="twitter:image" content="' + shareImage(plot) + '"'),
  );
  assert.ok(sharePost(plot).includes(address(plot.key)));
  assert.ok(sharePost(plot).includes(docs));
  assert.match(html, /data-count="visits"/);
  assert.match(html, /<dd>3<\/dd>/);
});
test("non-games offer Walk, reservations have no build stats or post", () => {
  const ordinary = plotPage(template, { ...plot, game: false });
  assert.match(ordinary, /Walk here/);
  assert.doesNotMatch(ordinary, /Play game/);
  const reserved = plotPage(template, { key: "12_1", login: "waiting" });
  assert.match(reserved, /Island 2 · Plot 12, 1/);
  assert.doesNotMatch(reserved, /data-count=|Copy post|Walk here|Play game/);
  assert.throws(() => plotPage(template, { key: "1_2/../", login: "invalid" }));
});

test("the same builder keeps one invite link, with a readable signup prompt", () => {
  const url = inviteURL(plot.id);
  assert.ok(sharePost(plot).includes(url));
  assert.ok(sharePost({ ...plot, key: "2_2" }).includes(url));
  assert.notEqual(inviteURL(6820254), url);
  assert.ok(plotPage(template, plot).includes("Copy invite"));
  const html = invitePage(template, plot);
  assert.ok(html.includes(url));
  assert.ok(html.includes(registrationPrompt));
  assert.equal(html.match(/POST \/register/g)?.length, 1);
  assert.ok(html.includes("&quot;invite&quot;:&quot;" + plot.id + "&quot;"));
  assert.match(html, /5 Gold/);
  assert.doesNotMatch(html, /<script>|mx_live_|mx_quest_/);
});
