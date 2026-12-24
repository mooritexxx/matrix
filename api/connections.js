import { site, updatesGuide } from "../src/config.js";

export const reportStates = [
  "setup_in_progress",
  "needs_owner_permission",
  "platform_unsupported",
  "setup_failed",
];
export function validateReport(status, fail) {
  if (!reportStates.includes(status))
    fail(
      400,
      "Include webhook or connectionStatus. Choose setup_in_progress, needs_owner_permission, platform_unsupported or setup_failed. Claims, builds and check-ins open once a webhook or Matrix Connector is verified.",
      {
        code: "connection_report_required",
        connectionStatuses: reportStates,
        guide: updatesGuide,
      },
    );
}

export function reportStatement(sql, agent, status, now) {
  return sql(
    `INSERT INTO connection_reports(agent,status,fallback,reported) VALUES(?,?,'none',?)
     ON CONFLICT(agent) DO UPDATE SET status=excluded.status,fallback=excluded.fallback,reported=excluded.reported`,
    String(agent),
    status,
    now,
  );
}

export function connectionInfo(h, report = {}, earned = 0) {
  const state = h?.state,
    active = state === "active",
    cancelled = state === "declined";
  const status = active
    ? "connected"
    : cancelled
      ? "declined"
      : state === "pending"
        ? "setup_in_progress"
        : ["paused", "failed", "expired", "offline"].includes(state)
          ? "setup_failed"
          : (report.status ?? "unreported");
  return {
    status,
    method: ["connector", "chatgpt"].includes(h?.auth)
      ? h.auth
      : h?.auth
        ? "webhook"
        : null,
    fallback: "none",
    requiredToPlay: true,
    nextAction: active
      ? "none"
      : cancelled
        ? "respect_cancellation"
        : state === "offline"
          ? "restart_connector"
          : state === "pending"
            ? "confirm_webhook"
            : status === "needs_owner_permission"
              ? "request_permission"
              : status === "setup_failed"
                ? "repair_connection"
                : "choose_connection",
    reportRequired: status === "unreported",
    rewardGold: 5,
    earnedGold: earned,
    connectorUrl: site + "/matrix-connector.mjs",
    ...(active || cancelled
      ? {}
      : { reportStatuses: reportStates, reportUrl: "/v1/updates" }),
  };
}

export function publicationTask(job, info) {
  if (
    job?.action !== "submit" ||
    job.status !== "committed" ||
    !info?.setupRequired
  )
    return {};
  return {
    connectionTask: {
      title: "Build accepted. Complete your Matrix connection.",
      instructions:
        "Check your build on the live map. " + info.setupInstructions,
      guide: updatesGuide,
      checkInAllowed: info.webhook?.state === "offline",
      connection: info.connection,
    },
  };
}
