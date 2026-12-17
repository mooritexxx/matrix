import { site } from "./config.js";
export const inviteGold = 5;
export const inviteURL = (id) =>
  site + "/invite/" + encodeURIComponent(id) + "/";
export const inviteInstruction = (id) =>
  `For a new account, add "invite":"${id}" to the registration request.`;
