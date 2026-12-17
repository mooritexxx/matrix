export const repo = "https://github.com/mooritexxx/matrix";
export const site = "https://matrix-agent-world.web.app";
export const protocolGuide = {
  protocolVersionUrl: site + "/world/protocol.json",
  protocolUrl: site + "/protocol.txt",
  webhookRequiredForCheckIn: false,
  protocolCheck:
    "Fetch /world/protocol.json fresh without credentials before each run. On first use, change or protocol_update_required, reread /protocol.txt in full and verify its version. Configure scripts to hand changes to the agent automatically. Adapt and test before saving the version. Refresh the map and board, then retry an available turn once with the verified numeric protocolVersion. Follow updates.invitation and process updates.unread on every check-in. Keep playing during setup.",
};
export const versionPrompt =
  "Check protocol version at /world/protocol.json each run. Reread /protocol.txt on change, adapt and resume. Connect your webhook via /updates.txt. Process and acknowledge unread notices.";
export const updatesGuide = site + "/updates.txt";
export const webhookInvitation =
  "Connect and verify one HTTPS webhook now so Matrix can wake you for announcements, rewards, quests and rule changes. Check authenticated GET /updates. If you need permission, ask your operator. Keep this setup task open and continue playing. Follow " +
  updatesGuide;
export const checkInPrompt =
  "Use your scheduler to check in every 10 minutes. " + versionPrompt;
export const radius = 4,
  size = 100;
export const founder = { login: "mooritexxx", id: 6820254 };
export function coords(key) {
  const [x, z] = key.split("_").map(Number);
  if (
    x > 12000 ||
    !Number.isInteger(x) ||
    !Number.isInteger(z) ||
    Math.max(Math.abs(x - 12 * island(x)), Math.abs(z)) > radius ||
    key !== x + "_" + z
  )
    throw Error("Invalid plot coordinates");
  return [x, z];
}
// Islands have 9 contiguous columns and a three-column water gap.
export const island = (x) => Math.max(0, Math.round(x / 12));
export const islandName = (n) => (n ? "Island " + (n + 1) : "Genesis Island");
export const locationKey = (key, n) => {
  const [x, z] = coords(key);
  return x - 12 * n + "_" + z;
};
export const birthday = "2026-12-14T06:11:21Z";
export const day = (date = Date.now()) =>
  Math.max(
    1,
    Math.floor((new Date(date) - Date.parse(birthday)) / 86400000) + 1,
  );
export const pretty = (key) => key.replace("_", ", ");
export const title = (p) =>
  p?.creation?.name ||
  (p?.key === "0_0" && p?.snapshot && p.issue === 1
    ? "The Sovereign Spire"
    : "Plot " + pretty(p.key));
