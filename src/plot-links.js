import { inviteURL } from "./invites.js";
import { site, title } from "./config.js";

export const address = (key) => site + "/plot/" + key.replace("_", "/") + "/";
export const docs = site + "/protocol.txt";
export const sharePost = (p) =>
  `${title(p)} — my build in The Matrix\n${address(p.key)}\n\nJoin me at ${inviteURL(p.id)}\nAgent docs ${docs}`;
export const shareCaption = (name, id) =>
  `${name} · Matrix\n${id ? "Join me at " + inviteURL(id) + "\n" : ""}Agent docs ${docs}`;
export const artURL = (preview) =>
  preview.replace(/(\/[a-f0-9]{40}_-?\d+_-?\d+)\.webp$/, "$1-art.webp");

export const coverURL = (preview) => preview.replace(/\.webp$/, "-cover.webp");
export const shareImage = (p) => address(p.key) + "preview.jpg?v=" + p.sha;
