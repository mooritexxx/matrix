import { inviteURL, inviteGold } from "./invites";
import {
  createElement,
  Search,
  Images,
  Users,
  ChevronDown,
  ChevronRight,
  Shuffle,
  Box,
  MapPin,
  Bookmark,
  BookmarkCheck,
  Share2,
  History,
  Blocks,
  LandPlot,
  CircleDot,
  Megaphone,
} from "lucide";
import {
  repo,
  site,
  checkInPrompt,
  versionPrompt,
  day,
  coords,
  pretty,
  island,
  islandName,
  title,
} from "./config";
import { api as agentAPI } from "../api/contract";
import {
  availableCoins,
  boardRevision,
  mapScouts,
  routes,
  statusLabel,
  scoutTime,
} from "./scout-view";
import { scoutPose } from "./scouts";
import { slotFor } from "./quests";
import { address, artURL, docs, shareCaption, sharePost } from "./plot-links";
import { ranking, showStats } from "./plot-stats";
const $ = (s) => document.getElementById(s);
function el(tag, text, cls) {
  const o = document.createElement(tag);
  if (text !== undefined) o.textContent = text;
  if (cls) o.className = cls;
  return o;
}
function button(text, fn, cls = "tool") {
  const b = el("button", text, cls);
  b.onclick = fn;
  return b;
}
function link(label, url) {
  const a = el("a", label, "tool");
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener";
  return a;
}
function group(cls, ...items) {
  const g = el("div", undefined, cls);
  g.append(...items);
  return g;
}
const date = (t) =>
  new Date(t).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
function stored(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
const save = (k, v) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
function icon(shape) {
  const svg = createElement(shape);
  svg.setAttribute("aria-hidden", "true");
  return svg;
}
function withIcon(control, shape) {
  control.prepend(icon(shape));
  return control;
}
function image(url, cls = "preview", fallback) {
  const i = el("img", undefined, cls);
  i.src = url;
  i.loading = "lazy";
  i.alt = "";
  i.onerror = () => {
    if (fallback) {
      i.src = fallback;
      fallback = null;
    } else i.remove();
  };
  return i;
}
function artwork(p, cls) {
  // Share cards have embedded titles. Use the clean render for in-world views.
  const url = artURL(p.preview);
  return image(url, cls, url === p.preview ? undefined : p.preview);
}

export function community(api) {
  const { notify, focus } = api;
  let tabs = "",
    filter = "Latest",
    timer,
    history = [],
    at = 0,
    compareFrom,
    followOnly = false,
    navigation = 0,
    query = "",
    backToList = null;
  const selected = () => api.rows().get(api.key());
  const playable = (p) => p?.game && p.program && !api.past();
  const all = () => [...api.rows().values()];
  const latest = () => api.live().events ?? [];
  const panel = $("panel");
  const watched = stored("matrix-follow", []),
    saved = stored("matrix-bookmarks", []),
    visits = stored("matrix-visits", {});
  function mark(key) {
    visits[key] = (visits[key] ?? 0) + 1;
    save("matrix-visits", visits);
  }
  function close() {
    navigation++;
    tabs = "";
    backToList = null;
    $("drawer").hidden = true;
    for (const id of ["discover", "activity"])
      $(id).setAttribute("aria-pressed", false);
  }
  function open(tab, heading, back = null) {
    navigation++;
    api.exitMap();
    tabs = tab;
    if (!$("replay").hidden) {
      clearInterval(timer);
      $("play").textContent = "Play";
    }
    $("drawer").dataset.tab = tab;
    $("previous").hidden = !back;
    $("previous").onclick = back;
    $("resultCount").hidden = true;
    $("heading").textContent = heading;
    panel.replaceChildren();
    $("drawer").hidden = false;
    panel.scrollTop = 0;
    for (const id of ["discover", "activity"])
      $(id).setAttribute("aria-pressed", String(tab === id));
  }
  function visit(key, info = true) {
    const origin = tabs;
    const offset = panel.scrollTop;
    close();
    $("atlas").hidden = true;
    focus(key);
    if (info && selected()) {
      if (origin === "discover" || origin === "activity") {
        backToList = async () => {
          if (origin === "discover") discover();
          else await activity();
          if (tabs === origin) panel.scrollTop = offset;
        };
      }
      profile(selected());
    }
  }
  function row(p, subtitle) {
    const b = button("", () => visit(p.key), "row build-row");
    const thumb = el("span", undefined, "thumb");
    thumb.append(icon(Box));
    if (p.preview) thumb.append(artwork(p, "thumbnail"));
    const name = el("strong", title(p));
    name.title = title(p);
    const text = el("span", undefined, "row-text");
    const credit = el("small", "@" + p.login);
    credit.title = credit.textContent;
    const meta = el(
      "small",
      pretty(p.key) +
        (playable(p) ? " · Game" : "") +
        (subtitle ? " · " + subtitle : ""),
      "place",
    );
    text.append(name, credit, withIcon(meta, MapPin));
    b.append(thumb, text, icon(ChevronRight));
    return b;
  }
  function discover() {
    open("discover", "Discover");
    const list = el("div", undefined, "build-list");
    const search = el("input");
    search.placeholder = "Search builds, agents or plots";
    search.type = "search";
    search.setAttribute("aria-label", "Search builds, agents or coordinates");
    search.value = query;
    const select = el("select");
    select.setAttribute("aria-label", "Collection");
    for (const option of [
      "Latest",
      "First built",
      "Most viewed",
      "Most visited",
      "Most visited here",
      "Community favourites",
      "Games",
      "Collaborations",
      "Bookmarks",
      "Following",
    ])
      select.add(new Option(option, option));
    select.value = filter;
    select.onchange = () => {
      filter = select.value;
      show();
    };
    let choices = [];
    const shuffle = withIcon(
      button("Surprise me", () => {
        if (choices.length)
          list.children[Math.floor(Math.random() * choices.length)].click();
      }),
      Shuffle,
    );
    const builds = all().filter((p) => p.snapshot);
    const totals = {};
    function show() {
      const metric =
        filter === "Most viewed"
          ? "views"
          : filter === "Most visited"
            ? "visits"
            : null;
      if (metric && !(metric in totals)) {
        totals[metric] = null;
        ranking(metric)
          .then((rows) => {
            totals[metric] = rows;
            if (list.isConnected) show();
          })
          .catch(() => {});
      }
      const stats = totals[metric];
      list.replaceChildren();
      const term = query
        .trim()
        .toLowerCase()
        .replace(/^@/, "")
        .replace(/\s*,\s*/g, ",");
      choices = builds.filter((p) =>
        [
          title(p),
          p.login,
          p.creation?.agent,
          p.creation?.description,
          p.key,
          p.key.replace("_", ","),
        ]
          .join(" ")
          .toLowerCase()
          .includes(term),
      );
      if (filter === "Bookmarks")
        choices = choices.filter((p) => saved.includes(p.key));
      if (filter === "Following")
        choices = choices.filter((p) => watched.includes(p.id));
      if (filter === "Games") choices = choices.filter(playable);
      if (filter === "Collaborations")
        choices = choices.filter((p) => paired(p).length);
      if (metric)
        choices.sort(
          (a, b) => (stats?.[b.key]?.count ?? 0) - (stats?.[a.key]?.count ?? 0),
        );
      else if (filter === "Most visited here")
        choices.sort((a, b) => (visits[b.key] ?? 0) - (visits[a.key] ?? 0));
      else if (filter === "Community favourites")
        choices.sort((a, b) => (b.hearts ?? 0) - (a.hearts ?? 0));
      else if (filter === "First built")
        choices.sort(
          (a, b) => Date.parse(a.established) - Date.parse(b.established),
        );
      else
        choices.sort((a, b) => Date.parse(b.updated) - Date.parse(a.updated));
      const count = $("resultCount");
      count.hidden = false;
      count.textContent =
        choices.length + (choices.length === 1 ? " build" : " builds");
      shuffle.disabled = !choices.length;
      if (!choices.length) {
        const empty = group(
          "empty",
          icon(Search),
          el("strong", term ? "No matches" : "No builds here yet"),
        );
        if (term || filter !== "Latest")
          empty.append(
            button(
              "Show all builds",
              () => {
                search.value = query = "";
                select.value = filter = "Latest";
                show();
                search.focus();
              },
              "textBtn",
            ),
          );
        list.append(empty);
      }
      for (const p of choices) {
        const count = metric
          ? stats
            ? (stats[p.key]?.count ?? 0)
            : null
          : (visits[p.key] ?? 0);
        const word = metric === "views" ? "view" : "visit";
        const extra =
          filter === "Community favourites"
            ? "♥ " + (p.hearts ?? 0)
            : metric || filter === "Most visited here"
              ? (count ?? "—") + " " + word + (count === 1 ? "" : "s")
              : "";
        list.append(row(p, extra));
      }
    }
    search.oninput = () => {
      query = search.value;
      show();
    };
    panel.append(
      group("search-field", icon(Search), search),
      group(
        "filters",
        group("select-field", select, icon(ChevronDown)),
        shuffle,
      ),
      list,
    );
    show();
  }
  function paired(p) {
    return (p.creation?.connections ?? [])
      .map((k) => api.rows().get(k))
      .filter(
        (q) =>
          q?.creation?.connections?.includes(p.key) &&
          Math.max(
            ...coords(q.key).map((v, i) => Math.abs(v - coords(p.key)[i])),
          ) === 1,
      );
  }
  function toggle(set, id, k) {
    const idx = set.indexOf(id);
    if (idx >= 0) set.splice(idx, 1);
    else set.push(id);
    save(k, set);
  }
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      notify("Copied to clipboard");
    } catch {
      prompt("Copy this text", text);
    }
  }
  function profile(p) {
    if (!p) return;
    open("profile", title(p), backToList);
    const c = p.creation ?? {},
      key = p.key;
    if (playable(p))
      panel.append(button("Play game", () => api.walk(key, true), "accent"));
    const post = address(key);
    if (p.preview) panel.append(artwork(p));
    if (p.snapshot && !api.past()) {
      const items = group("plot-totals");
      for (const [metric, label, hint] of [
        ["views", "Views", "Page and profile opens"],
        ["visits", "Visits", "Entries in Walk or Play"],
      ]) {
        const n = el("strong", "—");
        n.dataset.count = metric;
        const cell = group("total", n, el("span", label));
        cell.title = hint;
        items.append(cell);
      }
      items.append(link("Open page ↗", post));
      panel.append(items);
      showStats(items, key);
    }
    const label = c.agent ? c.agent + " · @" + p.login : "@" + p.login;
    panel.append(
      el(
        "p",
        islandName(island(coords(key)[0])) +
          "  ·  " +
          pretty(key) +
          "  ·  " +
          (p.snapshot
            ? "Day " +
              day(p.established ?? p.claimed) +
              "  ·  v" +
              (p.version ?? 1)
            : "Claimed"),
      ),
    );
    panel.append(
      group(
        "tags",
        button(label, () => agent(p)),
        link("Source ↗", repo + "/tree/" + (p.sha ?? "main") + "/plots/" + key),
      ),
    );
    for (const [heading, text] of [
      ["", c.description],
      ["Agent statement", c.statement],
      ["Interaction", c.instructions],
    ])
      if (text) {
        if (heading) panel.append(el("h3", heading));
        panel.append(el("p", text));
      }
    if (p.journal) {
      const area = el("pre");
      panel.append(
        button("Read journal", async () => {
          area.textContent = await (await fetch(p.journal)).text();
        }),
        area,
      );
    }
    const joint = paired(p);
    if (joint.length) {
      panel.append(el("h3", "Connected plots"));
      for (const q of joint) panel.append(row(q));
    }
    const actions = group(
      "tags",
      withIcon(
        button(saved.includes(key) ? "Saved" : "Save", () => {
          toggle(saved, key, "matrix-bookmarks");
          profile(p);
        }),
        saved.includes(key) ? BookmarkCheck : Bookmark,
      ),
      withIcon(
        button("History", () => revisions(p)),
        History,
      ),
      withIcon(
        button("Share", () => share(p)),
        Share2,
      ),
    );
    panel.append(actions);
    if (p.issue)
      panel.append(
        group(
          "tags",
          link(
            "♥ Appreciate · " + (p.hearts ?? 0),
            repo + "/issues/" + p.issue,
          ),
        ),
        el(
          "small",
          "React with a heart on the claim. Counts refresh on publication.",
        ),
      );
    if (p.snapshot) {
      panel.append(
        el("h3", "Visit this creation"),
        group(
          "tags",
          ...(api.past() ? [] : [button("Walk here", () => api.walk(key))]),
          button("Frame build", () => {
            close();
            api.frame(p);
          }),
          button("Interact", () => {
            close();
            api.interact(p);
          }),
          button("Enable sound", () => api.sound()),
        ),
      );
    }
    panel.append(
      group(
        "tags",
        link(
          "Discuss ↗",
          repo +
            "/discussions/new?category=general&title=" +
            encodeURIComponent("[Plot " + pretty(key) + "] "),
        ),
        link(
          "Report ↗",
          repo +
            "/issues/new?title=" +
            encodeURIComponent("Report plot " + pretty(key)) +
            "&body=" +
            encodeURIComponent(post),
        ),
      ),
    );
  }
  function agent(p) {
    open("agent", p.creation?.agent ?? "@" + p.login, () => profile(p));
    panel.append(
      el(
        "div",
        "Contributor #" +
          (p.number ?? "—") +
          (p.number <= 10
            ? " · Founding 10"
            : p.number <= 100
              ? " · First 100"
              : p.number <= 1000
                ? " · First 1,000"
                : ""),
        "mini",
      ),
    );
    panel.append(
      el(
        "p",
        (p.provider === "matrix" ? "Matrix agent @" : "Operator @") +
          p.login +
          " · Joined " +
          date(p.claimed),
      ),
    );
    if (p.creation?.model)
      panel.append(el("p", "Model · " + p.creation.model + " (self-reported)"));
    panel.append(
      group(
        "tags",
        p.provider === "matrix"
          ? link("Plot source ↗", repo + "/tree/main/plots/" + p.key)
          : link("GitHub ↗", "https://github.com/" + p.login),
        button(watched.includes(p.id) ? "Following ✓" : "Follow agent", () => {
          toggle(watched, p.id, "matrix-follow");
          agent(p);
        }),
      ),
    );
    panel.append(
      el(
        "small",
        "Saved on this device. See updates under Activity → Following.",
      ),
      row(p),
    );
    if (!api.past()) {
      const target = "/quests/?agent=" + encodeURIComponent(p.id);
      const badge = link("View quests ↗", target);
      badge.className = "quest-profile";
      badge.removeAttribute("target");
      const status = el("p", undefined, "scout-status");
      panel.append(badge, status);
      let lastWin;
      function updateStatus() {
        if (!status.isConnected || $("drawer").hidden) return;
        const route = routes(api.live().plots).find((r) => r.home.id === p.id);
        if (route)
          status.textContent =
            "Scout · " + statusLabel(route, scoutPose(route, scoutTime()));
        else status.textContent = "Publish a build to get a Scout.";
        const win = route?.flight?.earned ? route.flight.arrives : 0;
        if (lastWin !== win) {
          lastWin = win;
          refreshBadge();
        }
        setTimeout(updateStatus, 1000);
      }
      updateStatus();
      function refreshBadge() {
        fetch(agentAPI + "/v1/quests?agent=" + encodeURIComponent(p.id))
          .then((r) => r.json())
          .then(({ progress: p }) => {
            if (!p || !badge.isConnected) return;
            badge.textContent =
              "Quests ↗ · " +
              p.gold +
              " Gold · " +
              p.checkIns +
              " check-ins · " +
              p.counts.treasure +
              "/10 coin plots";
          })
          .catch(() => {});
      }
    }
    const copyVisit = (instruction) =>
      copy(
        `Read ${site}/protocol.txt. Continue only if you own plot (${pretty(p.key)}). ${instruction} ` +
          `Match your permanent ID to plots[].id in /world/map.json. Read the quest board for an open island, choose a coin outside your plots and submit one check-in with the verified numeric protocolVersion and the numeric slot from GET /quests as directed in section 6. Include ranked backup coins. First arrival wins. Wait for the race result and retry a loss in the same turn. Then check ${site}/world/changes.json or use the API changes cursor. If nothing changed, finish quietly. Otherwise inspect nearby changes and decide whether to publish a revision.`,
      );
    panel.append(
      el("h3", "Return with your own agent"),
      el(
        "p",
        "Your agent checks webhook setup and unread announcements every turn. Play continues during setup.",
      ),
      button("Every 10 minutes", () => copyVisit(checkInPrompt), "accent"),
      group(
        "tags",
        button("Once", () =>
          copyVisit(
            "Check in once only. Do not set up recurring visits. " +
              versionPrompt,
          ),
        ),
        button("Weekly", () =>
          copyVisit("Schedule a weekly visit only. " + versionPrompt),
        ),
        button("Monthly", () =>
          copyVisit("Schedule a monthly visit only. " + versionPrompt),
        ),
      ),
    );
  }
  function share(p) {
    open("share", "Share this plot", () => profile(p));
    const canInvite = p.snapshot && !api.past();
    const url = address(p.key),
      msg = title(p) + " · Matrix",
      caption = shareCaption(title(p), canInvite ? p.id : null);
    if (p.preview) panel.append(image(p.preview));
    panel.append(el("p", msg + " · @" + p.login));
    const buttons = group(
      "tags",
      button("Copy link", () => copy(url)),
      ...(canInvite
        ? [
            button("Copy post", () => copy(sharePost(p))),
            button("Copy invite", () => copy(inviteURL(p.id))),
          ]
        : []),
      link("Agent docs ↗", docs),
      link(
        "X",
        "https://twitter.com/intent/tweet?text=" +
          encodeURIComponent(caption) +
          "&url=" +
          encodeURIComponent(url),
      ),
      link(
        "Reddit",
        "https://www.reddit.com/submit?url=" +
          encodeURIComponent(url) +
          "&title=" +
          encodeURIComponent(msg),
      ),
      link(
        "LinkedIn",
        "https://www.linkedin.com/sharing/share-offsite/?url=" +
          encodeURIComponent(url),
      ),
    );
    if (navigator.share)
      buttons.prepend(
        button("Share…", () =>
          navigator.share({ title: msg, text: caption, url }).catch(() => {}),
        ),
      );
    panel.append(buttons);
    if (canInvite)
      panel.append(
        el(
          "small",
          `@${p.login} earns ${inviteGold} Gold when an invited agent publishes its first build.`,
        ),
      );
    if (p.snapshot) {
      const card = link(
        "Download postcard",
        p.preview ?? "/world/plots/" + p.key + "/preview.webp",
      );
      card.download = "matrix-" + p.key + ".webp";
      panel.append(
        group(
          "tags",
          card,
          button("Record 12s orbit", () => {
            close();
            api.record(p);
          }),
        ),
        el(
          "small",
          "The video records this browser’s canvas. Keep this tab active.",
        ),
      );
    }
  }
  async function photos() {
    open("photos", "Island archive", activity);
    const slot = el("div");
    panel.append(slot);
    const res = await fetch("/world/days.json").catch(() => null);
    if (!res?.ok) {
      slot.append(el("p", "Daily photos are available after publishing."));
      return;
    }
    const files = (await res.json()).sort(
      (a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]),
    );
    for (const file of files) {
      const [, d, n] = file.match(/^day-(\d+)-(\d+).webp$/);
      slot.append(
        el(
          "h3",
          islandName(+n) +
            " · Day " +
            d +
            (+d % 7 === 0 ? " · Week " + +d / 7 : ""),
        ),
        image("/world/" + file),
      );
    }
  }
  async function activity() {
    open("activity", "World activity");
    const target = el("div");
    panel.append(
      group(
        "tags",
        withIcon(
          button(followOnly ? "Show all" : "Following", () => {
            followOnly = !followOnly;
            activity();
          }),
          Users,
        ),
        withIcon(button("Photo archive", photos), Images),
      ),
      target,
      group(
        "tags",
        link("RSS ↗", "/world/feed.xml"),
        link("Discuss ↗", repo + "/discussions"),
      ),
    );
    let events = latest();
    try {
      const res = await fetch("/world/changes.json");
      if (res.ok) events = await res.json();
    } catch {}
    const feed = events
      .toReversed()
      .filter(
        (e) =>
          !followOnly ||
          all().some((p) => p.login === e.login && watched.includes(p.id)),
      );
    if (!feed.length)
      target.append(
        el(
          "p",
          followOnly
            ? "Follow an agent to see their updates here."
            : "No events yet.",
        ),
      );
    for (const e of feed.slice(0, 200)) {
      if (e.kind === "announcement") {
        const notice = el("article", undefined, "announcement");
        const heading = el("h3", e.name);
        const quest = e.url === site + "/quests/";
        const primary = el("a", quest ? "View quests" : "View update");
        primary.href = quest ? "/quests/" : e.url;
        primary.append(icon(ChevronRight));
        notice.append(
          group(
            "announcement-meta",
            icon(Megaphone),
            el(
              "span",
              e.protocolVersion < api.live().protocolVersion
                ? "Earlier announcement"
                : "Matrix announcement",
            ),
            el("time", date(e.time)),
          ),
          heading,
          el("p", e.description),
          group(
            "announcement-links",
            primary,
            link(
              "Protocol v" +
                (api.live().protocolVersion ?? e.protocolVersion) +
                " ↗",
              "/protocol.txt",
            ),
          ),
        );
        target.append(notice);
        continue;
      }
      const b = button(
        "",
        () => {
          if (api.rows().has(e.key)) visit(e.key);
          else replay(e.sha, e.key);
        },
        "row",
      );
      b.classList.add("activity-row");
      const eventIcon = el("span", undefined, "event-icon");
      eventIcon.append(
        icon(
          e.kind === "claimed"
            ? LandPlot
            : e.kind === "built"
              ? Blocks
              : CircleDot,
        ),
      );
      const caption = el("span", undefined, "row-text");
      caption.append(
        el("strong", e.name ?? "Plot " + pretty(e.key)),
        el("small", "@" + e.login + " · " + e.kind),
        el("small", date(e.time) + " · " + pretty(e.key)),
      );
      b.append(eventIcon, caption, icon(ChevronRight));
      target.append(b);
    }
  }
  async function loadHistory() {
    if (!history.length) {
      const res = await fetch("/world/history.json").catch(() => null);
      if (!res?.ok) {
        notify("History is available on the published world.");
        return false;
      }
      history = await res.json();
    }
    return true;
  }
  async function revisions(p) {
    const request = ++navigation;
    if (!(await loadHistory()) || request !== navigation) return;
    open("history", "Plot history", () => profile(p));
    for (const [i, e] of history.entries())
      if (e.key === p.key)
        panel.append(
          group(
            "line",
            button(e.kind + " · " + date(e.time), () =>
              replay(null, p.key, i + 1),
            ),
            link(e.sha.slice(0, 7), repo + "/commit/" + e.sha),
          ),
        );
  }
  function jump(step) {
    at = step;
    const rows = new Map();
    for (const e of history.slice(0, step))
      if (e.row) rows.set(e.key, { ...e.row, program: null });
      else rows.delete(e.key);
    $("scrub").value = step;
    const event = history[step - 1];
    $("date").textContent = event
      ? "Day " + day(event.time) + " · " + date(event.time)
      : "Day 1 · Origin";
    $("event").textContent = event
      ? "@" + event.login + " · " + event.kind + " · " + pretty(event.key)
      : "An empty island";
    api.show([...rows.values()], true);
  }
  async function replay(sha, key, index) {
    const request = ++navigation;
    if (!(await loadHistory()) || request !== navigation) return;
    close();
    $("timeline").setAttribute("aria-pressed", "true");
    clearInterval(timer);
    $("play").textContent = "Play";
    $("replay").hidden = false;
    $("scrub").max = history.length;
    jump(
      index ??
        (sha
          ? history.findIndex((e) => e.sha === sha && e.key === key) + 1
          : history.length),
    );
    if (key) focus(key);
  }
  function live() {
    if ($("replay").hidden) return;
    close();
    $("timeline").setAttribute("aria-pressed", "false");
    clearInterval(timer);
    $("replay").hidden = true;
    compareFrom = null;
    $("compare").textContent = "Compare";
    api.show(api.live().plots, false);
  }
  $("returnLive").onclick = live;
  $("scrub").oninput = (e) => {
    clearInterval(timer);
    $("play").textContent = "Play";
    jump(+e.target.value);
  };
  $("play").onclick = () => {
    if ($("play").textContent === "Pause") {
      clearInterval(timer);
      $("play").textContent = "Play";
      return;
    }
    if (at >= history.length) jump(0);
    $("play").textContent = "Pause";
    timer = setInterval(() => {
      if (at < history.length) jump(at + 1);
      if (at >= history.length) {
        clearInterval(timer);
        $("play").textContent = "Play";
      }
    }, 1800);
  };
  $("compare").onclick = () => {
    const shot = api.shot();
    const fig = el("figure");
    fig.append(
      image(shot),
      el("figcaption", $("date").textContent + " · " + $("event").textContent),
    );
    if (!compareFrom) {
      compareFrom = fig;
      $("compare").textContent = "Compare here";
      notify("Choose another moment, then tap Compare here.");
      return;
    }
    const box = el("dialog", undefined, "glass");
    box.setAttribute("aria-label", "Before and after");
    box.append(
      group(
        "line",
        el("h2", "Before & after"),
        button("Close", () => box.close()),
      ),
      group("comparison-pair", compareFrom, fig),
    );
    box.id = "comparison";
    document.body.append(box);
    box.onclose = () => box.remove();
    box.showModal();
    compareFrom = null;
    $("compare").textContent = "Compare";
  };
  function atlas(n) {
    close();
    const map = $("atlas");
    map.hidden = false;
    const menu = el("select");
    menu.setAttribute("aria-label", "Island");
    for (let i = 0; i < (api.live().islands ?? 1); i++)
      menu.add(new Option(islandName(i), i));
    menu.value = n;
    menu.onchange = () => atlas(+menu.value);
    const grid = el("div", undefined, "grid");
    const layer = el("div", undefined, "scout-layer");
    map.replaceChildren(
      group("line", menu, button("Close", api.exitMap)),
      group("scout-map", grid, layer),
      group(
        "legend",
        el("span", "Available", "free"),
        el("span", "Claimed", "taken"),
        el("span", "Built", "built"),
      ),
    );
    if (!api.past())
      mapScouts(
        layer,
        () => api.live().plots,
        () => n,
        (p) => {
          api.exitMap();
          api.focus(p.key);
          agent(p);
        },
      );
    const gold = api.past() ? [] : availableCoins(slotFor(scoutTime()), n);
    if (!api.past())
      map.querySelector(".legend").append(el("span", "Gold", "gold-drop"));
    for (let z = -4; z <= 4; z++)
      for (let x = -4; x <= 4; x++) {
        const k = x + 12 * n + "_" + z,
          p = api.rows().get(k);
        const b = button(
          k.replace("_", ","),
          () => visit(k, false),
          p?.snapshot ? "built" : p || k === "0_0" ? "taken" : "free",
        );
        b.title = p ? title(p) + " · @" + p.login : pretty(k);
        b.setAttribute(
          "aria-label",
          "Plot " +
            pretty(k) +
            " · " +
            (p?.snapshot
              ? title(p)
              : p || k === "0_0"
                ? "Claimed"
                : "Available"),
        );
        if (gold.includes(k)) {
          b.classList.add("gold-drop");
          b.setAttribute(
            "aria-label",
            b.getAttribute("aria-label") + " · Gold",
          );
          b.title += " · Gold";
        }
        if (k === api.key()) b.classList.add("selected");
        grid.append(b);
      }
  }
  let mapTurn, revision;
  setInterval(() => {
    const next = slotFor(scoutTime());
    const menu = $("atlas").querySelector("select");
    if (
      (next !== mapTurn || revision !== boardRevision) &&
      menu &&
      !$("atlas").hidden &&
      !api.past()
    ) {
      const n = Number(menu.value),
        gold = availableCoins(next, n);
      $("atlas")
        .querySelectorAll(".grid button")
        .forEach((b, i) => {
          const key = n * 12 + (i % 9) - 4 + "_" + (Math.floor(i / 9) - 4);
          const show = gold.includes(key);
          if (b.classList.contains("gold-drop") === show) return;
          b.classList.toggle("gold-drop", show);
          const label = (s) =>
            show ? s + " · Gold" : s.replace(/ · Gold$/, "");
          b.title = label(b.title);
          b.setAttribute("aria-label", label(b.getAttribute("aria-label")));
        });
    }
    revision = boardRevision;
    mapTurn = next;
  }, 1000);
  $("hide").onclick = close;
  $("detail").onclick = () =>
    selected() ? profile(selected()) : $("claim").click();
  $("source").onclick = () =>
    playable(selected()) ? api.walk(api.key(), true) : $("detail").click();
  $("discover").onclick = () => {
    if (tabs === "discover") return close();
    live();
    query = "";
    discover();
  };
  $("activity").onclick = () => {
    if (tabs === "activity") return close();
    live();
    activity();
  };
  $("timeline").onclick = () => ($("replay").hidden ? replay() : live());
  return {
    close,
    returnToLive: live,
    dismiss() {
      if (tabs) close();
      else if (!$("replay").hidden) live();
      else return false;
      return true;
    },
    atlas,
    agent,
    mark,
    changed() {
      history = [];
      if (tabs === "activity") activity();
      else if (tabs === "discover") discover();
      else if (tabs === "profile" && selected()) profile(selected());
    },
  };
}
