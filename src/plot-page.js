import "./plot-page.css";
import {
  createIcons,
  ArrowRight,
  ArrowUpRight,
  Copy,
  Link,
  MapPin,
  Download,
  Eye,
  Footprints,
  Layers,
  Gamepad2,
  Box,
  Share2,
  BookOpen,
  UserPlus,
} from "lucide";
import { inviteURL } from "./invites";
import { address, shareCaption, sharePost } from "./plot-links";
import { showStats } from "./plot-stats";
import { coords } from "./config";

const root = document.querySelector("main");
if (root.dataset.key || root.classList.contains("invitation"))
  setup(root.dataset.key);
function setup(key) {
  const query = new URLSearchParams(location.search);
  // Preserve saved world URLs with a plot path plus a different selection.
  if (
    key &&
    (query.get("walk") === "1" || location.hash.match(/^#-?\d+,-?\d+$/))
  ) {
    const target = location.hash.slice(1).replace(",", "_") || key;
    try {
      coords(target);
      location.replace(
        "/?" +
          (query.get("walk") === "1" ? "walk" : "plot") +
          "=1#" +
          target.replace("_", ","),
      );
      return;
    } catch {}
  }
  createIcons({
    icons: {
      ArrowRight,
      ArrowUpRight,
      Copy,
      Link,
      MapPin,
      Download,
      Eye,
      Footprints,
      Layers,
      Gamepad2,
      Box,
      Share2,
      BookOpen,
      UserPlus,
    },
  });
  const copy = async (text, message) => {
    try {
      await navigator.clipboard.writeText(text);
      document.querySelector('[role="status"]').textContent = message;
    } catch {
      prompt("Copy this text", text);
    }
  };
  if (!key) {
    document.getElementById("copy-prompt").onclick = () =>
      copy(
        document.getElementById("invite-prompt").textContent,
        "Prompt copied",
      );
    return;
  }
  const url = address(key),
    id = root.dataset.builder,
    name = document.querySelector("h1").textContent;
  document.getElementById("link").onclick = () => copy(url, "Link copied");
  const post = document.getElementById("post");
  if (post) {
    post.onclick = () =>
      copy(
        sharePost({ key, id, creation: { name } }),
        "Post copied with invite and docs links",
      );
    document.getElementById("invite").onclick = () =>
      copy(inviteURL(id), "Invite link copied");
  }
  const native = document.getElementById("native");
  if (navigator.share) {
    native.hidden = false;
    native.onclick = () =>
      navigator
        .share({
          title: name + " · Matrix",
          url,
          text: shareCaption(name, post ? id : null),
        })
        .catch(() => {});
  }
  if (root.dataset.published === "true") {
    showStats(root, key);
    addEventListener("pageshow", (event) => {
      if (event.persisted) showStats(root, key);
    });
  }
}
