import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { readPlot } from "./assets.js";
import {
  coords,
  day,
  island,
  birthday,
  title,
  repo,
  site,
} from "../src/config.js";
const originalSpire = "d468ad8d6535c001b3e636cbe156c3279748459d";
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
const json = (file, value) => fs.writeFileSync(file, JSON.stringify(value));
const read = (name, defaultValue) =>
  fs.existsSync(".vault/" + name)
    ? JSON.parse(fs.readFileSync(".vault/" + name))
    : defaultValue;
const xml = (text) =>
  String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export async function publish(core, { dir, render, write }) {
  const history = read("history.json", []);
  const first = read("first.json", null);
  const state = read("state.json", {});
  const files = fs.existsSync(".vault") ? fs.readdirSync(".vault") : [];
  for (const name of files)
    if (
      /^(?:[0-9a-f]{24}\.(json|txt)|[0-9a-f]{40}_-?\d+_-?\d+(?:-art)?\.webp|day-\d+-\d+\.webp|first\.json)$/.test(
        name,
      )
    )
      fs.copyFileSync(".vault/" + name, dir + "/" + name);
  const revisions = git(
    "log",
    "--reverse",
    "--first-parent",
    "--format=%H",
    "--",
    "plots",
  )
    .split("\n")
    .filter(Boolean);
  const seen = new Set(
    history.filter((e) => e.kind !== "simulation").map((e) => e.sha),
  );
  const rows = new Map();
  function apply(event) {
    if (event.row) rows.set(event.key, event.row);
    else rows.delete(event.key);
  }
  history.forEach(apply);
  for (const sha of revisions) {
    if (seen.has(sha)) continue;
    const time = git("show", "-s", "--format=%cI", sha);

    // Compare against the first parent only, including merge commits.
    const paths =
      git("rev-list", "--parents", "-1", sha).split(" ").length > 1
        ? git(
            "diff",
            "--no-renames",
            "--name-only",
            sha + "^1",
            sha,
            "--",
            "plots",
          )
        : git("ls-tree", "-r", "--name-only", sha, "--", "plots");
    const keys = new Set(
      paths
        .split("\n")
        .map((p) => p.split("/")[1])
        .filter((k) => /^-?\d+_-?\d+$/.test(k)),
    );
    for (const key of keys) {
      coords(key);
      const prev = rows.get(key);
      const files = readPlot(key, sha);
      let row = null;
      if (files["plot.json"]) {
        if (sha === originalSpire && key === "0_0" && first) {
          row = {
            ...first.plots[0],
            creation: {
              name: "The Sovereign Spire",
              instructions: "Click the tower to activate the crown.",
            },
          };
        } else
          row = await render(key, files, {
            day: day(time),
            state: state[key]?.value ?? null,
            neighbours: {},
          });
        row.claimSha = prev?.claimSha ?? sha;
        row.established = prev?.established ?? (row.snapshot ? time : null);
        row.number =
          prev?.number ??
          new Set(history.filter((e) => e.row).map((e) => e.row.id)).size + 1;
        row.version = (prev?.version ?? 0) + (row.snapshot ? 1 : 0);
        row.sha = sha;
        row.updated = time;
        if (row.snapshot) row.preview = "/world/" + sha + "_" + key + ".webp";
      } else delete state[key];
      const kind = !row
        ? "released"
        : !row.snapshot
          ? "claimed"
          : !prev?.snapshot
            ? "built"
            : "updated";
      const event = {
        sha,
        key,
        time,
        kind,
        login: (row ?? prev).login,
        row,
        runtime: sha === originalSpire ? "v1" : "v2",
        core,
        engine: sha === originalSpire ? sha : git("rev-parse", "HEAD"),
      };
      history.push(event);
      apply(event);
    }
  }
  // One synchronized step per published day. Every simulation reads the prior state.
  const today = day(),
    before = structuredClone(state);
  for (const [key, p] of rows) {
    if (!p.persistent || state[key]?.day === today) continue;
    const neighbours = Object.fromEntries(
      Object.entries(before)
        .filter(([k]) => near(key, k))
        .map(([k, v]) => [k, v.value]),
    );
    const world = { day: today, state: before[key]?.value ?? null, neighbours };
    const files = readPlot(key, p.sha);
    let value;
    try {
      await render(key, files, world, (v) => (value = v));
      const updated = await render(key, files, { ...world, state: value });
      const row = { ...p, ...updated };
      history.push({
        kind: "simulation",
        row,
        key,
        sha: p.sha,
        time: new Date().toISOString(),
        login: p.login,
        core,
        runtime: "v2",
      });
      state[key] = { day: today, value };
      rows.set(key, row);
    } catch {
      console.warn("Skipped simulation on", key);
    }
  }
  const hearts = new Map(
    fs.existsSync(".vault/hearts.tsv")
      ? fs
          .readFileSync(".vault/hearts.tsv", "utf8")
          .trim()
          .split("\n")
          .map((line) => line.split("\t").map(Number))
      : [],
  );
  const plots = [...rows.values()].map((p) => ({
    ...p,
    hearts: hearts.get(p.issue) ?? 0,
  }));
  const count = 1 + Math.max(0, ...plots.map((p) => island(coords(p.key)[0])));
  const islands =
    count +
    Number(
      plots.filter((p) => island(coords(p.key)[0]) === count - 1).length >= 73,
    );
  const events = history.map(({ row, ...e }) => ({
    ...e,
    name: row ? title(row) : null,
  }));
  const info = { plots, islands, core, birthday, events: events.slice(-50) };
  json(dir + "/state.json", state);
  json(dir + "/history.json", history);
  json(dir + "/changes.json", events);
  json(dir + "/map.json", info);
  for (const p of plots) {
    const path = dir + "/plots/" + p.key;
    fs.mkdirSync(path, { recursive: true });
    json(path + "/info.json", {
      ...p,
      state: state[p.key],
      bounds: [-50, 0, -50, 50, 256, 50],
    });
    json(
      path + "/neighbours.json",
      plots.filter((q) => near(q.key, p.key)),
    );
    json(
      path + "/history.json",
      history.filter((e) => e.key === p.key),
    );
  }
  fs.writeFileSync(
    dir + "/feed.xml",
    '<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Matrix · World changes</title><link>' +
      site +
      "</link><description>Genesis Island and beyond</description>" +
      events
        .slice(-100)
        .reverse()
        .map(
          (e) =>
            "<item><title>" +
            xml("@" + e.login + " · " + e.kind + " · " + (e.name ?? e.key)) +
            "</title><link>" +
            site +
            "/#" +
            e.key.replace("_", ",") +
            "</link><pubDate>" +
            new Date(e.time).toUTCString() +
            '</pubDate><guid isPermaLink="false">' +
            e.sha +
            e.key +
            e.time +
            "</guid></item>",
        )
        .join("") +
      "</channel></rss>",
  );
}
function near(a, b) {
  const [x, z] = coords(a),
    [u, v] = coords(b);
  return a !== b && Math.abs(x - u) <= 1 && Math.abs(z - v) <= 1;
}
