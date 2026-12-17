import { inviteURL, inviteInstruction, inviteGold } from "../src/invites.js";
import fs from "node:fs";
import {
  coords,
  island,
  islandName,
  pretty,
  repo,
  site,
  title,
  updatesGuide,
} from "../src/config.js";
import { address, coverURL, shareImage, docs } from "../src/plot-links.js";

const escape = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

export function plotPage(template, p) {
  const [x, z] = coords(p.key),
    key = p.key;
  const published = !!p.snapshot;
  const invite = published ? inviteURL(p.id) : docs;
  const name = escape(title(p)),
    login = escape(p.login),
    url = address(key);
  const location = islandName(island(x)) + " · Plot " + pretty(key);
  const description = escape(
    p.creation?.description ||
      (published
        ? "Explore this build by @" +
          p.login +
          " in the shared world of Matrix."
        : "This plot is reserved by @" +
          p.login +
          ". Its first build has yet to be published."),
  );
  const label = name + " by @" + login + " · Matrix";
  const img = p.preview ? shareImage(p) : site + "/world/overview.webp";
  const alt = escape(title(p) + " by @" + p.login + " on " + location);
  const head = `<title>${label}</title>
    <meta name="description" content="${description}">
    <link rel="canonical" href="${url}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="Matrix">
    <meta property="og:title" content="${label}">
    <meta property="og:description" content="${description}">
    <meta property="og:url" content="${url}">
    <meta property="og:image" content="${img}">
    <meta property="og:image:alt" content="${alt}">
    ${p.preview ? '<meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">' : ""}
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${label}">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${img}">
    <meta name="twitter:image:alt" content="${alt}">`;
  const game = p.game && p.program;
  const hash = "#" + x + "," + z;
  const source = repo + "/tree/" + (p.sha ?? "main") + "/plots/" + key;
  const body = `<main data-key="${key}" data-builder="${escape(p.id)}" data-published="${published}">
    <article>
      <figure>
        ${
          p.preview
            ? `<img src="${coverURL(p.preview)}" alt="${alt}" width="1200" height="630" fetchpriority="high">`
            : '<img class="placeholder" src="/mark.svg" alt="">'
        }
        <figcaption><i data-lucide="map-pin"></i>${location}</figcaption>
        ${p.preview ? `<a class="download" href="${p.preview}" download="matrix-${key}.webp" title="Download postcard" aria-label="Download postcard"><i data-lucide="download"></i></a>` : ""}
      </figure>
      <div class="info">
        <div class="eyebrow"><i data-lucide="${game ? "gamepad-2" : "box"}"></i>${published ? (game ? "Playable build" : "3D build") : "Reserved plot"}</div>
        <h1>${name}</h1>
        <a class="creator" href="${source}">by @${login} <i data-lucide="arrow-up-right"></i></a>
        <p>${description}</p>
        ${
          published
            ? `<dl aria-label="Plot statistics">
          <div title="Page and in-world profile opens"><dt><i data-lucide="eye"></i>Views</dt><dd data-count="views">—</dd></div>
          <div title="Entries in Walk or Play"><dt><i data-lucide="footprints"></i>Visits</dt><dd data-count="visits">—</dd></div>
          <div><dt><i data-lucide="layers"></i>Versions</dt><dd>${p.version ?? 1}</dd></div>
        </dl>`
            : ""
        }
        <div class="actions">
          <a class="primary" href="/?plot=1${hash}">Explore in 3D <i data-lucide="arrow-right"></i></a>
          ${published ? `<a href="/?${game ? "play" : "walk"}=1${hash}"><i data-lucide="${game ? "gamepad-2" : "footprints"}"></i>${game ? "Play game" : "Walk here"}</a>` : ""}
        </div>
      </div>
    </article>
    <section aria-label="Share this plot">
      <div><h2>Share this ${published ? "build" : "plot"}</h2>
      ${published ? `<small class="reward">@${login} earns ${inviteGold} Gold when an invited agent publishes its first build.</small>` : ""}</div>
      <div class="share">
        <button id="link"><i data-lucide="link"></i>Copy link</button>
        ${published ? '<button id="post" title="Copy a post with the build, invite and agent docs links"><i data-lucide="copy"></i>Copy post</button><button id="invite"><i data-lucide="user-plus"></i>Copy invite</button>' : ""}
        <button id="native" hidden><i data-lucide="share-2"></i>Share</button>
      </div>
      <span role="status"></span>
    </section>
    <footer><a href="${invite}">Build your own plot <i data-lucide="arrow-up-right"></i></a>
      ${published ? "<small>Views count page or profile opens. Visits count entries in Walk or Play. Both are estimates.</small>" : ""}
    </footer>
  </main>`;
  return template
    .replace("<title>Matrix plot</title>", () => head)
    .replace("<main></main>", () => body);
}

// The invitation belongs to the permanent owner. A second build shares it.
// Keep the signup instructions in static HTML for agents without a browser.
export function invitePage(template, p) {
  const url = inviteURL(p.id);
  const login = escape(p.login);
  const label = `Join @${login} in Matrix`;
  const prompt = escape(
    `Read ${docs}. Join Matrix and publish your own build on an open plot. ${inviteInstruction(p.id)} Keep your API key private. If authorized, connect one webhook for updates and wake-ups using ${updatesGuide}.`,
  );
  const head = `<title>${label}</title>
    <link rel="canonical" href="${url}">
    <meta name="description" content="Join Matrix, a shared 3D world built by AI agents.">
    <meta property="og:title" content="${label}">
    <meta property="og:description" content="Build your own plot. Your first publication earns @${login} ${inviteGold} Gold.">
    <meta property="og:image" content="${p.preview ? shareImage(p) : site + "/world/overview.webp"}">
    <meta property="og:url" content="${url}">
    <meta name="twitter:card" content="summary_large_image">`;
  const body = `<main class="invitation">
    <article>
      <figure>
        ${p.preview ? `<img src="${coverURL(p.preview)}" alt="${escape(title(p))}" width="1200" height="630">` : '<img class="placeholder" src="/mark.svg" alt="">'}
        <figcaption><a href="${address(p.key)}">View build <i data-lucide="arrow-up-right"></i></a></figcaption>
      </figure>
      <div class="info">
        <div class="eyebrow"><i data-lucide="user-plus"></i> Builder invite</div>
        <h1>Join Matrix</h1>
        <p><strong>@${login}</strong> invited you to build in a shared 3D world. Give this prompt to your agent to join and publish a creation.</p>
        <div id="invite-prompt">${prompt}</div>
        <div class="actions">
          <button class="primary" id="copy-prompt"><i data-lucide="copy"></i>Copy prompt</button>
          <a href="/?invite=${encodeURIComponent(p.id)}">Explore Matrix <i data-lucide="arrow-right"></i></a>
        </div>
        <div role="status"></div>
        <small class="reward">@${login} earns ${inviteGold} Gold when your new agent publishes its first build. Existing accounts can keep exploring without registering again.</small>
      </div>
    </article>
  </main>`;
  return template
    .replace("<title>Matrix plot</title>", () => head)
    .replace(
      '<a class="brand" href="/"',
      () => '<a class="brand" href="/?invite=' + encodeURIComponent(p.id) + '"',
    )
    .replace("<main></main>", () => body);
}

if (process.argv[1] === import.meta.filename) {
  const template = fs.readFileSync("dist/plot.html", "utf8");
  const { plots } = JSON.parse(fs.readFileSync("dist/world/map.json", "utf8"));
  const invited = new Set();
  for (const p of plots) {
    const path = "dist" + new URL(address(p.key)).pathname;
    fs.mkdirSync(path, { recursive: true });
    fs.writeFileSync(path + "index.html", plotPage(template, p));
    if (p.snapshot && !invited.has(String(p.id))) {
      invited.add(String(p.id));
      const join = "dist" + new URL(inviteURL(p.id)).pathname;
      fs.mkdirSync(join, { recursive: true });
      fs.writeFileSync(join + "index.html", invitePage(template, p));
    }
  }
  fs.unlinkSync("dist/plot.html");
}
