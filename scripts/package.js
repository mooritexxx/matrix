import { checkSubmission, maxBody } from "../api/contract.js";

// /submit expects a complete replacement. Ownership stays in the registry.
export function submissionBody(plot, source) {
  const files = {};
  for (const [name, bytes] of Object.entries(source)) {
    if (name === "plot.json") continue;
    files[name] = /\.(png|glb)$/.test(name)
      ? { base64: bytes.toString("base64") }
      : new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
          bytes,
        );
  }
  checkSubmission({ plot, files, action: "submit" });
  const body = JSON.stringify({ plot, files });
  if (Buffer.byteLength(body) > maxBody) throw Error("Submission exceeds 6 MB");
  return body;
}
