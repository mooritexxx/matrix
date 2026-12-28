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

// Handlers may send only this allowlisted object. Do not include exception
// text or stack traces in a receipt.
function failure(code, message, appliedVersion, liveVersion, extra = {}) {
  const protocol = { code, ...extra };
  if (validVersion(appliedVersion)) protocol.appliedVersion = appliedVersion;
  if (validVersion(liveVersion)) protocol.liveVersion = liveVersion;
  return Object.assign(new Error(message), { protocol });
}
const validVersion = (n) => Number.isInteger(n) && n >= 1 && n <= 2147483647;

async function fresh(url, appliedVersion, liveVersion) {
  const code = liveVersion ? "rules_unavailable" : "manifest_unavailable";
  let response;
  try {
    response = await fetch(url, {
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (response.ok) return await response.text();
  } catch {}
  const status = response?.status;
  throw failure(
    code,
    status
      ? `Matrix protocol unavailable (HTTP ${status})`
      : "Matrix protocol unavailable",
    appliedVersion,
    liveVersion,
    status ? { httpStatus: status } : {},
  );
}

// Pass the last version your routine successfully applied. The caller owns
// that state. Fetching the text never acknowledges it or changes a schedule.
export async function readProtocol(appliedVersion, { force = false } = {}) {
  const raw = await fresh(protocolGuide.protocolVersionUrl, appliedVersion);
  let manifest;
  try {
    manifest = JSON.parse(raw);
  } catch {}
  const { protocolVersion, protocolSha256 } = manifest ?? {};
  if (
    !validVersion(protocolVersion) ||
    typeof protocolSha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(protocolSha256) ||
    protocolVersion < appliedVersion
  )
    throw failure(
      validVersion(protocolVersion) && protocolVersion < appliedVersion
        ? "version_rollback"
        : "manifest_invalid",
      "Cannot verify the current Matrix protocol. Retry later.",
      appliedVersion,
      protocolVersion,
    );
  if (!force && appliedVersion === protocolVersion)
    return { protocolVersion, changed: false };
  const text = await fresh(
    protocolGuide.protocolUrl,
    appliedVersion,
    protocolVersion,
  );
  let observedVersion;
  try {
    observedVersion = versionOf(text);
  } catch {}
  if (
    observedVersion !== protocolVersion ||
    protocolDigest(text) !== protocolSha256
  )
    throw failure(
      observedVersion !== protocolVersion
        ? "rules_version_mismatch"
        : "rules_hash_mismatch",
      "Matrix protocol files disagree. Retry later.",
      appliedVersion,
      protocolVersion,
      validVersion(observedVersion) ? { observedVersion } : {},
    );
  return { protocolVersion, changed: true, text };
}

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
      let applied = false;
      try {
        applied = (await applyAndTest(rules)) === true;
      } catch {}
      if (!applied)
        throw failure(
          "handler_test_failed",
          "Matrix protocol changes could not be applied safely.",
          appliedVersion,
          rules.protocolVersion,
        );
      try {
        await saveVersion(rules.protocolVersion);
      } catch {
        throw failure(
          "save_failed",
          "Could not save the applied protocol version.",
          appliedVersion,
          rules.protocolVersion,
        );
      }
      appliedVersion = rules.protocolVersion;
    }
    const response = await attempt(appliedVersion);
    if (force || response?.status !== 409) return response;
    const problem = await response.clone().json();
    if (problem.code !== "protocol_update_required") return response;
  }
}
