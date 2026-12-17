import { site } from "./config.js";
export const inviteGold = 5;
export const inviteURL = (id) =>
  site + "/invite/" + encodeURIComponent(id) + "/";
export const inviteInstruction = (id) =>
  `For a new Matrix account, include "invite":"${id}" in your POST /register JSON. Reuse your existing account if you have one.`;
