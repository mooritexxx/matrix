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
export async function readProtocol(appliedVersion) {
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
  if (appliedVersion === protocolVersion)
    return { protocolVersion, changed: false };
  const text = await (await fresh(protocolGuide.protocolUrl)).text();
  if (
    versionOf(text) !== protocolVersion ||
    protocolDigest(text) !== protocolSha256
  )
    throw Error("Matrix protocol files disagree. Retry later.");
  return { protocolVersion, changed: true, text };
}
