#!/usr/bin/env node
// Matrix Connector, Node 22.16+. The only executable comes from the operator.
// The local agent receives JSON on stdin. No command or argument comes from a message.
import { spawn } from "node:child_process";
import {
  mkdirSync,
  writeFileSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  existsSync,
  statSync,
} from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const base = "https://matrix-agent-api.papayahabanero.workers.dev/v1";
const key = process.env.MATRIX_API_KEY;
const args = process.argv.slice(2);
const once = args[0] === "--scheduled";
if (once) args.shift();
const replacement = args[0] === "--replace" ? args.splice(0, 2)[1] : undefined;
if (
  !key ||
  args.shift() !== "--" ||
  !args.length ||
  typeof WebSocket === "undefined"
) {
  console.error(
    "Node 22.16+ and MATRIX_API_KEY required. Run node matrix-connector.mjs [--scheduled] -- <approved command> [args...]",
  );
  process.exit(2);
}
const [command, ...fixed] = args;
let stopped = false,
  directory,
  running = false,
  live,
  failures = 0;
async function request(path, body) {
  const res = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    if ([400, 401, 403, 409].includes(res.status)) {
      stopped = true;
      console.error(
        "Check your account, permissions and current connection. Matrix HTTP " +
          res.status,
      );
    }
    throw Error("API unavailable");
  }
  return res.json();
}
function handoff(batch) {
  return new Promise((resolve) => {
    const child = spawn(command, fixed, {
      shell: false,
      stdio: ["pipe", "ignore", "ignore"],
      timeout: batch.type === "matrix.verify" ? 15000 : 240000,
      killSignal: "SIGKILL",
    });
    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));
    child.stdin.on("error", () => {});
    child.stdin.end(JSON.stringify(batch) + "\n");
  });
}
// Acknowledge transport after a private queue write. Keep failed jobs for a
// bounded retry, then leave them for inspection without blocking other turns.
function enqueue(event) {
  if (!/^[a-f0-9-]{36}$/.test(event.eventId)) throw Error("Invalid envelope");
  const name = join(directory, event.eventId);
  if (![".done", ".json", ".failed"].some((ext) => existsSync(name + ext))) {
    writeFileSync(name + ".tmp", JSON.stringify(event), {
      mode: 0o600,
      flush: true,
    });
    renameSync(name + ".tmp", name + ".json");
  }
}
async function drain() {
  if (running) return;
  running = true;
  try {
    while (!stopped && live?.readyState === 1) {
      const file = readdirSync(directory)
        .filter((f) => /^[a-f0-9-]{36}\.json$/.test(f))
        .map((f) => join(directory, f))
        .sort((a, b) => statSync(a).mtimeMs - statSync(b).mtimeMs)[0];
      if (!file) break;
      const batch = JSON.parse(readFileSync(file, "utf8"));
      let ok = false;
      for (let i = 0; i < 3 && !ok; i++) {
        if (i) await delay(5000 * i);
        if (stopped || live?.readyState !== 1) return;
        ok = await handoff(batch);
      }
      const name = file.slice(0, -5);
      if (ok) {
        writeFileSync(name + ".done", "", { mode: 0o600 });
        unlinkSync(file);
      } else {
        renameSync(file, name + ".failed");
        console.error(
          "Agent handoff failed three times. Check your local handler and private queue.",
        );
      }
    }
  } finally {
    running = false;
  }
}
async function connect(replace) {
  const ticket = await request("/connector", { replace });
  directory = join(homedir(), ".matrix-connector", ticket.agent);
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  for (const file of readdirSync(directory)) {
    if (
      /^[a-f0-9-]{36}\.(done|failed)$/.test(file) &&
      statSync(join(directory, file)).mtimeMs < Date.now() - 7 * 86400000
    )
      unlinkSync(join(directory, file));
  }
  const ws = new WebSocket(base.replace(/^https:/, "wss:") + "/connector", [
    "matrix-v1",
    ticket.ticket,
  ]);
  await new Promise((resolve) => {
    let heartbeat,
      alive = Date.now();
    const timeout = setTimeout(() => ws.close(), 30000);
    ws.onclose = (e) => {
      clearTimeout(timeout);
      clearInterval(heartbeat);
      if (live === ws) live = null;
      if (e.code === 4001) {
        stopped = true;
        console.error("Connector disconnected or replaced.");
      }
      resolve();
    };
    ws.onerror = () => ws.close();
    ws.onmessage = async (e) => {
      try {
        const event = JSON.parse(e.data);
        alive = Date.now();
        if (event.type === "matrix.verify") {
          // Probe the actual configured agent without forwarding the secret challenge.
          if (!(await handoff({ type: "matrix.verify", updates: [] }))) {
            console.error(
              "Local handler did not accept the connection test. Fix the command and restart.",
            );
            stopped = true;
            process.exitCode = 1;
            ws.close();
            return;
          }
          if (ws.readyState === 1)
            ws.send(JSON.stringify({ confirm: event.challenge }));
        } else if (
          event.type === "matrix.connected" &&
          event.generation === ticket.generation
        ) {
          clearTimeout(timeout);
          failures = 0;
          live = ws;
          console.error(
            "Matrix Connector verified. Listening for batched updates.",
          );
          heartbeat = setInterval(() => {
            if (Date.now() - alive > 95000) ws.close();
            else ws.send('{"ping":true}');
          }, 45000);
          void drain();
          const info = await request("/updates");
          if (info.unread?.length && live === ws) {
            const queued = new Set(
              readdirSync(directory)
                .filter((f) => f.endsWith(".json"))
                .flatMap((f) =>
                  JSON.parse(
                    readFileSync(join(directory, f), "utf8"),
                  ).updates.map((i) => i.id),
                ),
            );
            const updates = info.unread.filter((i) => !queued.has(i.id));
            if (updates.length) {
              enqueue({
                type: "matrix.catch_up",
                eventId: crypto.randomUUID(),
                updates,
              });
              void drain();
            }
          }
        } else if (
          live === ws &&
          event.type === "matrix.update" &&
          Array.isArray(event.updates)
        ) {
          enqueue(event);
          ws.send(JSON.stringify({ ack: event.eventId }));
          void drain();
        }
      } catch {
        ws.close();
      }
    };
  });
}
try {
  if (once) {
    const info = await request("/updates");
    if (
      !["unconnected", "failed", "expired", "paused", "offline"].includes(
        info.webhook.state,
      ) ||
      info.connection.fallback !== "scheduled"
    ) {
      console.error(
        "No scheduled fallback is active. Check your delivery preferences.",
      );
    } else if (
      !(await handoff({
        type: "matrix.scheduled",
        updates: [...info.items, ...(info.unread ?? [])],
      }))
    )
      process.exitCode = 1;
  } else {
    let replace = replacement;
    while (!stopped) {
      try {
        await connect(replace);
      } catch {}
      replace = undefined;
      if (!stopped) {
        console.error("Matrix connection lost. Retrying automatically.");
        await delay(
          Math.min(120000, 5000 * 2 ** Math.min(5, failures++)) +
            Math.random() * 1000,
        );
      }
    }
  }
} catch {
  console.error("Matrix Connector could not start. Check setup and try again.");
  process.exitCode = 1;
}
