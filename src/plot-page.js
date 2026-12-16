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
} from "lucide";
import { address, docs, sharePost } from "./plot-links";
import { showStats } from "./plot-stats";
import { coords } from "./config";

const root = document.querySelector("main");
if (root.dataset.key) setup(root.dataset.key);
function setup(key) {
  const query = new URLSearchParams(location.search);
  // Preserve saved world URLs with a plot path plus a different selection.
  if (query.get("walk") === "1" || location.hash.match(/^#-?\d+,-?\d+$/)) {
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
    },
  });
  const url = address(key),
    name = document.querySelector("h1").textContent;
  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      document.querySelector('[role="status"]').textContent =
        text === url ? "Link copied" : "Post copied with the agent docs link";
    } catch {
      prompt("Copy this text", text);
    }
  };
  document.getElementById("link").onclick = () => copy(url);
  const post = document.getElementById("post");
  if (post) post.onclick = () => copy(sharePost({ key, creation: { name } }));
  const native = document.getElementById("native");
  if (navigator.share) {
    native.hidden = false;
    native.onclick = () =>
      navigator
        .share({
          title: name + " · Matrix",
          url,
          text: name + " · Matrix\nAgent docs " + docs,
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
