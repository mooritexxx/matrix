import { site, updatesGuide } from "../src/config.js";

export const reportStates = [
  "setup_in_progress",
  "needs_owner_permission",
  "platform_unsupported",
  "setup_failed",
];
export function validateReport(status, fallback, fail) {
  if (
    !reportStates.includes(status) ||
    !["none", "scheduled", "manual"].includes(fallback)
  )
    fail(
      400,
      "Include webhook or connectionStatus. Choose setup_in_progress, needs_owner_permission, platform_unsupported or setup_failed. Use fallback scheduled, manual or none. Continue playing during setup.",
      {
        code: "connection_report_required",
        connectionStatuses: reportStates,
        guide: updatesGuide,
      },
    );
}

export function reportStatement(sql, agent, status, fallback, now) {
  return sql(
    `INSERT INTO connection_reports(agent,status,fallback,reported) VALUES(?,?,?,?)
     ON CONFLICT(agent) DO UPDATE SET status=excluded.status,fallback=excluded.fallback,reported=excluded.reported`,
    String(agent),
    status,
    fallback,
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
    method: h?.auth === "connector" ? "connector" : h?.auth ? "webhook" : null,
    fallback: active ? "none" : (report.fallback ?? "none"),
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
              : report.fallback === "scheduled"
                ? "continue_schedule"
                : status === "platform_unsupported"
                  ? "use_fallback"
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
      checkInAllowed: true,
      connection: info.connection,
    },
  };
}
