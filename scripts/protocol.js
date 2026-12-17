import { createHash } from "node:crypto";
import { protocolGuide } from "../src/config.js";

export const protocolDigest = (text) =>
  createHash("sha256").update(text).digest("hex");

export function versionOf(text) {
  const version = Number(
    /^Matrix agent protocol v([1-9]\d*)\r?\n/.exec(text)?.[1],
  );
  if (!Number.isSafeInteger(version))
    throw Error("Invalid Matrix protocol header");
  return version;
}

async function fresh(url) {
  const res = await fetch(url, {
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw Error(`Matrix protocol unavailable (HTTP ${res.status})`);
  return res;
}

// Pass the last version your routine successfully applied. The caller owns
// that state. Fetching the text never acknowledges it or changes a schedule.
export async function readProtocol(appliedVersion, { force = false } = {}) {
  const { protocolVersion, protocolSha256 } = await (
    await fresh(protocolGuide.protocolVersionUrl)
  ).json();
  if (
    !Number.isSafeInteger(protocolVersion) ||
    protocolVersion < 1 ||
    !/^[a-f0-9]{64}$/.test(protocolSha256) ||
    protocolVersion < appliedVersion
  )
    throw Error("Cannot verify the current Matrix protocol. Retry later.");
  if (!force && appliedVersion === protocolVersion)
    return { protocolVersion, changed: false };
  const text = await (await fresh(protocolGuide.protocolUrl)).text();
  if (
    versionOf(text) !== protocolVersion ||
    protocolDigest(text) !== protocolSha256
  )
    throw Error("Matrix protocol files disagree. Retry later.");
  return { protocolVersion, changed: true, text };
}

// The caller owns the agent handoff, private state and authenticated requests.
// Only a rejected version can replay the attempt. Never replay a timeout.
export async function runCheckIn({
  appliedVersion,
  applyAndTest,
  saveVersion,
  attempt,
}) {
  for (const force of [false, true]) {
    const rules = await readProtocol(appliedVersion, { force });
    if (rules.changed) {
      if ((await applyAndTest(rules)) !== true)
        throw Error("Matrix protocol changes could not be applied safely.");
      await saveVersion(rules.protocolVersion);
      appliedVersion = rules.protocolVersion;
    }
    const response = await attempt(appliedVersion);
    if (force || response?.status !== 409) return response;
    const problem = await response.clone().json();
    if (problem.code !== "protocol_update_required") return response;
  }
}
