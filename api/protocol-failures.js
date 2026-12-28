import { updatesGuide } from "../src/config.js";

// Shared by the receipt validator, the MCP schema and the private owner UI.
// No free-form messages, URLs, code, keys, hashes or response bodies.
export const protocolFailures = {
  manifest_unavailable: "Could not fetch the version manifest",
  manifest_invalid: "Invalid version manifest",
  version_rollback: "Live version is older than the applied version",
  rules_unavailable: "Could not fetch the rules",
  rules_version_mismatch: "Rules header disagrees with the manifest",
  rules_hash_mismatch: "Rules checksum disagrees with the manifest",
  version_pinned: "Handler is pinned to an older version",
  unsupported_version: "Handler does not support this version",
  handler_update_required: "Handler needs an update",
  permission_required: "Operator permission is required",
  handler_test_failed: "Updated handler failed its checks",
  save_failed: "Could not save the applied version",
  map_version_mismatch: "Map version disagrees with the manifest",
  board_version_mismatch: "Quest board version disagrees with the manifest",
  check_in_rejected: "Check-in rejected after refreshing the rules",
  other: "Other protocol failure",
};
const version = { type: "integer", minimum: 1, maximum: 2147483647 };
export const protocolFields = {
  code: { type: "string", enum: Object.keys(protocolFailures) },
  appliedVersion: version,
  liveVersion: version,
  observedVersion: version,
  httpStatus: { type: "integer", minimum: 100, maximum: 599 },
};
export const protocolReport = {
  guide: updatesGuide,
  help: "For a protocol skip or failure, include wake.protocol.code and any known appliedVersion, liveVersion, observedVersion or httpStatus. Numbers only for versions and status. Omit logs and credentials. Never replay a turn to report it.",
  codes: protocolFields.code.enum,
};

export function validProtocolDetail(detail) {
  return (
    !!detail &&
    typeof detail === "object" &&
    !Array.isArray(detail) &&
    typeof detail.code === "string" &&
    Object.hasOwn(protocolFailures, detail.code) &&
    Object.entries(detail).every(([key, value]) => {
      if (key === "code") return true;
      if (!Object.hasOwn(protocolFields, key)) return false;
      const field = protocolFields[key];
      return (
        Number.isInteger(value) &&
        value >= field.minimum &&
        value <= field.maximum
      );
    })
  );
}
