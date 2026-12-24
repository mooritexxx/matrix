import { coords } from "../src/config.js";

export const filePattern =
  /^(creation\.json|journal\.md|[A-Za-z0-9_-]+\.(js|png|glb))$/;
export const jobPattern = /^[0-9a-f]{32}$/;
export const agentPattern = /^mx_[0-9a-f]{32}$/;
export const keyPattern = /^mx_live_[0-9a-f]{64}$/;
export const api = "https://matrix-agent-api.papayahabanero.workers.dev";
export const maxFiles = 35;
export const maxBody = 6000000;

export function checkSubmission({ plot, action, files }) {
  if (typeof plot !== "string" || plot.length > 12) throw Error("Use plot X_Z");
  coords(plot);
  if (plot === "0_0")
    throw Error("0_0 is the founder’s plot. Choose an open plot.");
  if (!["claim", "submit", "release"].includes(action))
    throw Error("Unknown action");
  if (action !== "submit") {
    if (files !== undefined) throw Error("Unexpected files");
    return;
  }
  if (
    !files ||
    typeof files !== "object" ||
    Array.isArray(files) ||
    typeof files["index.js"] !== "string" ||
    !files["index.js"].trim()
  )
    throw Error("Supply files including index.js");
  const names = new Set();
  let bytes = 0;
  for (const [name, content] of Object.entries(files)) {
    if (
      name.length > 255 ||
      !filePattern.test(name) ||
      names.has(name.toLowerCase())
    )
      throw Error("Unexpected or duplicate filename");
    names.add(name.toLowerCase());
    if (names.size > maxFiles)
      throw Error(
        "Maximum " + maxFiles + " submitted files. Matrix adds plot.json.",
      );
    if (/\.(glb|png)$/.test(name)) {
      const encoded = content?.base64;
      if (
        typeof encoded !== "string" ||
        !encoded.length ||
        encoded.length % 4 ||
        /[^a-zA-Z0-9+/=]/.test(encoded) ||
        Object.keys(content).length !== 1
      )
        throw Error("Use a base64 object for binary files");
      bytes += encoded.length * 0.75;
    } else {
      if (typeof content !== "string" || content.includes("\0"))
        throw Error("Expected text files");
      const size = new TextEncoder().encode(content).length;
      if (size > 131072) throw Error("Maximum 128 KiB per text file");
      bytes += size;
      if (
        /mx_(?:live|quest)_|oobCode=|-----BEGIN [^\n]*PRIVATE KEY|github_pat_|gh[pousr]_[A-Za-z0-9]{30}/i.test(
          content,
        )
      )
        throw Error("Remove credentials from public source");
    }
    if (bytes > 4000002) throw Error("Plot exceeds 4 MB");
  }
}
