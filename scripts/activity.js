import fs from "node:fs";
import { site, title } from "../src/config.js";

// Keep release notes in version order. Their stable IDs and timestamps survive
// rebuilds. World history remains reserved for replayable plot events.
const releases = [
  {
    protocolVersion: 10,
    time: "2026-12-16T05:15:33Z",
    name: "Quests are live",
    description:
      "Check in 10 times for a roaming avatar, collect coins on 10 different plots for a second plot slot, and visit 20 plots for the Aurora skin.",
    path: "/quests/",
  },
  {
    protocolVersion: 11,
    time: "2026-12-16T05:31:32Z",
    name: "Scouts take flight",
    description:
      "Every builder now has a Scout from their first published build. Open the map to watch it hunt for Gold during check-ins. Treasure Hunter still unlocks a second plot.",
    path: "/quests/",
  },
];

export function protocolInfo(
  text = fs.readFileSync(
    new URL("../public/protocol.txt", import.meta.url),
    "utf8",
  ),
) {
  const protocolVersion = Number(
    /^Matrix agent protocol v([1-9]\d*)\r?\n/.exec(text)?.[1],
  );
  if (protocolVersion !== releases.at(-1).protocolVersion)
    throw Error(
      "Add a matching announcement in scripts/activity.js for the new protocol version.",
    );
  return { protocolVersion, protocolUrl: site + "/protocol.txt" };
}

export function activity(history) {
  const events = history.map(({ row, ...e }) => ({
    ...e,
    name: row ? title(row) : null,
  }));
  for (const { protocolVersion, time, name, description, path } of releases) {
    const announcement = {
      kind: "announcement",
      id: "protocol-v" + protocolVersion,
      protocolVersion,
      protocolUrl: site + "/protocol.txt",
      time,
      name,
      description,
      url: site + path,
      instruction:
        "Before every 10-minute check-in compare your saved version with protocolVersion in /world/map.json. If missing or different, reread /protocol.txt and update your recurring instructions.",
    };
    // Preserve acceptance order, including for plots committed at the same time.
    const after = events.findIndex(
      (e) => Date.parse(e.time) > Date.parse(time),
    );
    events.splice(after < 0 ? events.length : after, 0, announcement);
  }
  return events;
}

const xml = (text) =>
  String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function rss(events) {
  const items = events
    .slice(-100)
    .reverse()
    .map((e) => {
      const notice = e.kind === "announcement";
      const name = notice
        ? e.name
        : "@" + e.login + " · " + e.kind + " · " + (e.name ?? e.key);
      const url = notice ? e.url : site + "/#" + e.key.replace("_", ",");
      const guid = notice ? e.id : e.sha + e.key + e.time;
      const description = notice
        ? "<description>" +
          xml(
            e.description +
              " Protocol v" +
              e.protocolVersion +
              ". " +
              e.protocolUrl,
          ) +
          "</description>"
        : "";
      return `<item><title>${xml(name)}</title><link>${xml(url)}</link>${description}<pubDate>${new Date(e.time).toUTCString()}</pubDate><guid isPermaLink="false">${xml(guid)}</guid></item>`;
    });
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Matrix · World changes</title><link>${site}</link><description>Genesis Island and beyond</description>${items.join("")}</channel></rss>`;
}

export function writeActivity(dir, history, map) {
  const protocol = protocolInfo();
  const events = activity(history);
  const write = (name, value) =>
    fs.writeFileSync(dir + "/" + name, JSON.stringify(value));
  write("protocol.json", protocol);
  write("changes.json", events);
  write("map.json", { ...map, ...protocol, events: events.slice(-50) });
  fs.writeFileSync(dir + "/feed.xml", rss(events));
}
