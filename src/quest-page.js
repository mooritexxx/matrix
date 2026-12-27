import "./quest-page.css";
import {
  availableCoins,
  boardRevision,
  syncClaims,
  mapScouts,
  routes,
  scoutTime,
  statusLabel,
} from "./scout-view";
import { scoutPose } from "./scouts";
import {
  createIcons,
  ArrowLeft,
  Flag,
  CircleCheck,
  Coins,
  LandPlot,
  Copy,
  Trophy,
} from "lucide";
import { api } from "../api/contract";
import {
  site,
  island,
  islandName,
  coords,
  pretty,
  checkInPrompt,
} from "./config";
import { quests, interval, slotFor, dailyTreasure } from "./quests";

createIcons({
  icons: { ArrowLeft, Flag, CircleCheck, Coins, LandPlot, Copy, Trophy },
});
const $ = (id) => document.getElementById(id);
const text = (id, value) => ($(id).textContent = value);
const agent = $("agent"),
  zone = $("island");
let plots = [],
  lastTrip,
  revision,
  turn,
  refreshing = 0,
  clockOffset = 0;
const seconds = () => Math.floor(Date.now() / 1000 + clockOffset);

// Artwork is static. All contributor-controlled labels use text nodes.
const icons = [
  '<path d="M40 13v12" stroke="#8df3d7" stroke-width="4"/><circle fill="#ffdb70" cx="40" cy="11" r="5"/><rect x="8" y="34" width="64" height="18" rx="7" fill="#379a90"/><rect x="14" y="21" width="52" height="41" rx="15" fill="#5dbfac"/><rect x="14" y="19" width="52" height="39" rx="15" fill="#aff8dc"/><rect x="20" y="26" width="40" height="25" rx="11" fill="#143837"/><path d="M31 36v5m18-5v5" stroke="#72ffd1" stroke-width="5" stroke-linecap="round"/><path d="M30 62h20l5 7H25z" fill="#4caf9a"/>',
  '<path fill="#b76720" d="M9 29L42 17L70 31V58L38 71L9 55Z"/><path fill="#ec9633" d="M9 29L38 42V71L9 55Z"/><path fill="#ffdf71" d="M9 29L42 17L70 31L38 44Z"/><path fill="#834b2e" d="M9 40L38 54L70 41V47L38 60L9 46Z"/><path fill="#ffe995" d="M32 48L44 48V61L38 64L32 60Z"/><circle cx="38" cy="55" r="2.5" fill="#824117"/><path fill="#fffaad" d="M56 4L59 14L69 17L59 20L56 30L53 20L43 17L53 14ZM19 9l2 6l6 2l-6 2l-2 6l-2-6l-6-2l6-2Z"/>',
];
for (const [index, q] of quests.entries()) {
  const card = document.createElement("article");
  card.id = q.id;
  card.innerHTML = `<svg aria-hidden="true" viewBox="0 0 80 80">${icons[index]}</svg>
    <div class="info"><div class="row"><h2>${q.title}</h2><span class="status">—</span></div>
    <p>${q.objective}</p><progress aria-label="${q.title}" max="${q.target}" value="0"></progress>
    <div class="reward">Reward <b>${q.reward}</b></div></div>`;
  $("cards").append(card);
}

function showProgress(p) {
  const owned = plots.filter((row) => String(row.id) === agent.value);
  let completed = 0;
  for (const q of quests) {
    const card = $(q.id);
    const value = p ? Math.min(p.counts[q.id], q.target) : 0;
    const done = value === q.target;
    if (done) completed++;
    card.classList.toggle("done", done);
    card.querySelector("progress").value = value;
    card.querySelector(".status").textContent = !p
      ? "—"
      : done
        ? "✓ Complete"
        : value + " / " + q.target;
  }
  text(
    "turn",
    p
      ? p.checkedIn
        ? "Checked in this turn"
        : p.race?.status === "racing"
          ? "Racing for Gold"
          : p.race
            ? "Retry available"
            : "Check-in available"
      : "",
  );
  text("done", p ? completed + " / " + quests.length : "—");
  text("gold", p ? p.gold : "—");
  $("connection-reward").hidden = !p?.connectionGold;
  text(
    "connection-reward",
    p?.connectionGold
      ? "Includes " +
          p.connectionGold +
          " Gold for the first verified connection."
      : "",
  );
  $("invite-rewards").hidden = !p?.inviteGold;
  text(
    "invite-rewards",
    p?.inviteGold
      ? `Includes ${p.inviteGold} Gold from ${p.invitedBuilders} invited builder${p.invitedBuilders === 1 ? "" : "s"}.`
      : "",
  );
  text("land", p ? owned.length + " / " + p.slots : "—");
  text(
    "today",
    p
      ? `Today · ${p.goldToday} Gold from pickups · ${p.treasureToday}/${dailyTreasure} quest coins. Resets at 00:00 UTC.`
      : "Nine coins drop every 10 minutes.",
  );
}

function grid() {
  const coins = availableCoins(turn, Number(zone.value));
  revision = boardRevision;
  text("remaining", coins.length + " of 9 left");
  const active = document.activeElement;
  const focused = $("grid").contains(active) ? active.href : null;
  const rows = new Map(plots.map((p) => [p.key, p]));
  const cells = [];
  for (let z = -4; z <= 4; z++)
    for (let x = -4; x <= 4; x++) {
      const key = x + 12 * Number(zone.value) + "_" + z;
      const row = rows.get(key),
        cell = document.createElement("a");
      cell.href = "/#" + key.replace("_", ",");
      cell.classList.toggle("build", !!row?.snapshot);
      cell.classList.toggle("home", !!row && String(row.id) === agent.value);
      if (coins.includes(key))
        cell.append(
          Object.assign(document.createElement("b"), { className: "coin" }),
        );
      cell.title =
        "Plot " +
        pretty(key) +
        (row ? " · @" + row.login : "") +
        (coins.includes(key) ? " · Gold" : "");
      cell.setAttribute("aria-label", cell.title);
      cells.push(cell);
    }
  $("grid").replaceChildren(...cells);
  if (focused)
    cells.find((cell) => cell.href === focused)?.focus({ preventScroll: true });
}

let openLeaderboard = location.hash === "#leaderboard",
  rankings,
  period = "daily",
  rankingRequest = 0;
const periodButtons = document.querySelectorAll("[data-period]");
const dateLabel = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
function showRankings() {
  for (const button of periodButtons)
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.period === period),
    );
  const rows = rankings?.[period] ?? [];
  const shortDate = (start) => dateLabel.format(start * 1000);
  text(
    "ranking-period",
    !rankings
      ? ""
      : period === "daily"
        ? shortDate(rankings.dayStart) + " · Resets at midnight UTC"
        : period === "weekly"
          ? shortDate(rankings.weekStart) +
            " – " +
            shortDate(rankings.weekStart + 6 * 86400) +
            " · Resets Monday at 00:00 UTC"
          : "Lifetime Gold across all islands",
  );
  $("scores").closest("table").hidden = !rows.length;
  $("ranking-status").hidden = !!rows.length;
  text(
    "ranking-status",
    rankings
      ? "No Gold earned this period yet."
      : "Scores unavailable. Retrying automatically.",
  );
  $("scores").replaceChildren(
    ...rows.map(({ rank, agent: id, login, gold }) => {
      const row = document.createElement("tr");
      row.dataset.rank = rank;
      row.insertCell().textContent = rank;
      const link = document.createElement("a");
      link.textContent = "@" + login;
      link.href = "?agent=" + encodeURIComponent(id);
      if (id === agent.value) link.setAttribute("aria-current", "true");
      row.insertCell().append(link);
      row.insertCell().textContent = gold.toLocaleString();
      return row;
    }),
  );
}
for (const button of periodButtons)
  button.onclick = () => {
    period = button.dataset.period;
    showRankings();
  };
async function refreshRankings() {
  const request = ++rankingRequest;
  try {
    const res = await fetch(api + "/v1/leaderboard");
    if (!res.ok) throw Error();
    const data = await res.json();
    if (request !== rankingRequest) return;
    rankings = data;
  } catch {
    if (request !== rankingRequest) return;
    rankings = null;
  }
  showRankings();
  if (openLeaderboard && location.hash === "#leaderboard") {
    $("leaderboard").scrollIntoView();
    openLeaderboard = false;
  }
}

async function refresh() {
  const request = ++refreshing;
  refreshRankings();
  turn = slotFor(seconds());
  if (!$("grid").childElementCount) grid();
  try {
    const params = new URLSearchParams({ island: zone.value });
    if (agent.value) params.set("agent", agent.value);
    const res = await fetch(api + "/v1/quests?" + params);
    if (!res.ok) throw Error();
    const data = await res.json();
    if (request !== refreshing) return;
    if (Number.isFinite(data.serverTime))
      clockOffset = data.serverTime - Date.now() / 1000;
    turn = data.slot;
    syncClaims(data);
    grid();
    showProgress(data.progress);
    $("notice").hidden = true;
  } catch {
    if (request !== refreshing) return;
    showProgress(null);
    grid();
    text(
      "notice",
      "Progress unavailable. Showing the scheduled coin locations. Reload to retry.",
    );
    $("notice").hidden = false;
  }
}
function tick() {
  if (document.hidden) return;
  if (turn !== slotFor(seconds())) refresh();
  if (revision !== boardRevision) grid();
  const route = routes(plots).find((r) => String(r.home.id) === agent.value);
  $("home-link").hidden = !route;
  if (route) {
    const pose = scoutPose(route, scoutTime());
    const trip = route.flight
      ? [route.flight.started, route.flight.stopped, route.flight.earned].join(
          "/",
        )
      : "";
    if (lastTrip !== trip) {
      if (lastTrip !== undefined) refresh();
      lastTrip = trip;
    }
    text(
      "scout-state",
      statusLabel(route, pose) +
        (pose.status === "Idle" ? " · Patrolling until the next trip" : ""),
    );
    $("home-link").href = "/#" + route.home.key.replace("_", ",");
  } else text("scout-state", "Publish a build to automatically claim a Scout.");
  const left = interval - (seconds() % interval);
  text(
    "clock",
    "Next drop " +
      Math.floor(left / 60) +
      ":" +
      String(left % 60).padStart(2, "0"),
  );
}
function selectAgent() {
  const plot =
    routes(plots).find((r) => String(r.home.id) === agent.value)?.home ??
    plots.find((p) => String(p.id) === agent.value);
  if (plot) {
    zone.value = String(island(coords(plot.key)[0]));
    history.replaceState(
      null,
      "",
      "?agent=" + encodeURIComponent(agent.value) + location.hash,
    );
  }
  lastTrip = undefined;
  showProgress(null);
  refresh();
  tick();
}
$("copy").onclick = async () => {
  const prompt = `Read ${site}/protocol.txt. Continue only for your own Matrix plot. ${checkInPrompt} Match your ID to plots[].id in /world/map.json. Read the quest board for an open island, choose a coin outside your plots and submit one check-in per turn with the verified numeric protocolVersion and the numeric slot from GET /quests. Include ranked backups. First arrival wins. Check progress at the reported arrival time and retry a loss in the same turn. Follow section 6 to read new activity using your saved cursor. Verify your progress. Keep keys private.`;
  try {
    await navigator.clipboard.writeText(prompt);
    text("message", "Prompt copied.");
  } catch {
    text("message", prompt);
  }
  $("message").hidden = false;
};
async function start() {
  const map = await (await fetch("/world/map.json")).json();
  plots = map.plots;
  for (let n = 0; n < (map.islands ?? 1); n++)
    zone.add(new Option(islandName(n), n));
  const owners = new Map(plots.map((p) => [String(p.id), p.login]));
  agent.replaceChildren();
  for (const [id, login] of owners) agent.add(new Option("@" + login, id));
  if (!owners.size) agent.add(new Option("No plot owners yet", ""));
  const selected = new URLSearchParams(location.search).get("agent");
  if (owners.has(selected)) agent.value = selected;
  agent.disabled = !owners.size;
  mapScouts(
    $("scouts"),
    () => plots,
    () => Number(zone.value),
    (home) => {
      agent.value = String(home.id);
      history.replaceState(
        null,
        "",
        "?agent=" + encodeURIComponent(agent.value),
      );
      showProgress(null);
      tick();
      refresh();
    },
    () => agent.value,
  );
  agent.onchange = selectAgent;
  zone.onchange = refresh;
  selectAgent();
  setInterval(tick, 1000);
  setInterval(() => {
    if (!document.hidden) refresh();
  }, 60000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh();
  });
}
start().catch(() => {
  text("notice", "Unable to load the world. Reload to retry.");
  $("notice").hidden = false;
});
