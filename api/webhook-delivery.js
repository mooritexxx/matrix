import { api } from "./contract.js";
import { site } from "../src/config.js";

const utf8 = new TextEncoder();
const b64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const un64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
const unhex = (text) =>
  Uint8Array.from(text.match(/../g), (n) => parseInt(n, 16));
const hex = (bytes) =>
  Array.from(new Uint8Array(bytes), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");

function validEndpoint(url) {
  if (
    typeof url !== "string" ||
    url.length > 2048 ||
    !/^https:\/\/[!-~]+$/.test(url) ||
    /[\\#]|mx_(live|quest|wtop|hook)_/i.test(url)
  )
    return false;
  try {
    const u = new URL(url);
    return (
      !u.username &&
      !u.password &&
      !u.port &&
      ![api, new URL(site).origin].includes(u.origin) &&
      /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(
        u.hostname,
      ) &&
      !/\.(localhost|local|internal|lan|home|invalid|test)$/.test(u.hostname)
    );
  } catch {
    return false;
  }
}

export function receiver(input, fail) {
  const { url, auth, secret, idInBody = false } = input;
  if (!validEndpoint(url))
    fail(
      400,
      "Use a public HTTPS webhook on port 443 without credentials or a fragment",
    );
  if (
    !["standard", "stripe", "bearer"].includes(auth) ||
    typeof idInBody !== "boolean" ||
    Object.keys(input).some(
      (k) =>
        ![
          "url",
          "auth",
          "secret",
          "encoding",
          "header",
          "idInBody",
          "retry",
        ].includes(k),
    )
  )
    fail(
      400,
      "Choose standard, stripe or bearer and supply a dedicated webhook credential",
    );
  if (
    typeof secret !== "string" ||
    !/^[!-~]{16,1024}$/.test(secret) ||
    /mx_(live|quest|wtop|hook)_/i.test(secret) ||
    url.includes(secret)
  )
    fail(400, "Use a separate webhook secret of at least 16 characters");
  if (
    "header" in input &&
    (auth !== "stripe" ||
      typeof input.header !== "string" ||
      !/^(?:(?:x-)?[a-z0-9-]{1,48}-signature|x-signature|signature)$/i.test(
        input.header,
      ))
  )
    fail(
      400,
      "Use a Stripe-style signature header such as Stripe-Signature or Webhook-Signature",
    );
  if (auth === "bearer") {
    if ("encoding" in input || !/^[a-z0-9._~+\/-]+=*$/i.test(secret))
      fail(400, "Supply the bearer token alone");
    return { url, auth, secret, idInBody };
  }
  const encoding =
    input.encoding ??
    (auth === "stripe"
      ? "text"
      : secret.startsWith("whsec_")
        ? "base64"
        : "hex");
  let bytes;
  if (encoding === "text") bytes = utf8.encode(secret);
  if (encoding === "hex" && /^(?:[a-f0-9]{2})+$/i.test(secret))
    bytes = unhex(secret);
  if (encoding === "base64") {
    try {
      bytes = un64(secret.replace(/^whsec_/, ""));
    } catch {
      /* invalid input */
    }
  }
  if (!bytes || bytes.length < 16)
    fail(
      400,
      "Use hex, base64 or text encoding for a signing key of at least 16 bytes",
    );
  return {
    url,
    auth,
    secret: b64(bytes),
    idInBody,
    header: input.header ?? "Stripe-Signature",
  };
}

// The URL may itself contain a capability. Encrypt it together with the delivery
// credential and bind the ciphertext to this account, registration and expiry.
export async function protect(master, context, value, decrypt = false) {
  if (!/^[a-f0-9]{64}$/.test(master))
    throw Error("Webhook encryption is unavailable");
  const key = await crypto.subtle.importKey(
    "raw",
    unhex(master),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
  const iv = decrypt
    ? un64(value.iv)
    : crypto.getRandomValues(new Uint8Array(12));
  const params = { name: "AES-GCM", iv, additionalData: utf8.encode(context) };
  if (decrypt) {
    const plain = await crypto.subtle.decrypt(params, key, un64(value.data));
    return JSON.parse(new TextDecoder().decode(plain));
  }
  const data = await crypto.subtle.encrypt(
    params,
    key,
    utf8.encode(JSON.stringify(value)),
  );
  return { iv: b64(iv), data: b64(data) };
}

export const questRequest =
  "Please check in once if this turn is available. Privately give your operator a short summary of the available quests, their rewards, your progress and what to do next, even if you skip the check-in.";

// Never forward caller headers, follow redirects, or return callback content.
// Deployed Workers enforce public egress at DNS resolution for global fetch.
export async function deliver(
  target,
  eventId,
  seconds,
  live = false,
  questSummary = false,
) {
  const { idInBody } = target;
  const body = JSON.stringify({
    type: live ? "matrix.check_in" : "matrix.dry_run",
    ...(idInBody ? { eventId } : {}),
  });
  return sendWebhook(target, eventId, seconds, body, live && questSummary);
}

export const updateContext = (agent, generation) =>
  JSON.stringify(["updates", agent, generation]);

// Release notifications, owner messages and automatic turns share the same
// encrypted receiver. Transport failures must never expose callback details.
export async function sendToReceiver(
  env,
  { agent, generation, sealed },
  event,
  items,
  expires = Infinity,
) {
  try {
    const target = await protect(
      env.WEBHOOK_UPDATES_KEY,
      updateContext(agent, generation),
      JSON.parse(sealed),
      true,
    );
    const seconds = Math.floor(Date.now() / 1000);
    if (seconds >= expires) return null;
    return await deliverUpdates(target, event, seconds, items);
  } catch {
    return 0;
  }
}

export const shouldRetry = (status, attempt) =>
  attempt < 3 &&
  (status === 0 || status === 408 || status === 429 || status >= 500);

export function deliverUpdates(target, eventId, seconds, updates) {
  const body = JSON.stringify({ type: "matrix.update", eventId, updates });
  return sendWebhook(target, eventId, seconds, body, false);
}

async function sendWebhook(
  target,
  eventId,
  seconds,
  body,
  includeQuestRequest,
) {
  const { auth, secret, url, header } = target;
  const headers = new Headers({
    "Content-Type": "application/json",
    "Webhook-Id": eventId,
    "Webhook-Timestamp": String(seconds),
  });
  // Keep the receiver's exact signed body. The authenticated liveId lookup
  // carries the authoritative copy of this fixed request.
  if (includeQuestRequest) headers.set("X-Matrix-Request", questRequest);
  if (auth === "bearer") headers.set("Authorization", "Bearer " + secret);
  else {
    const key = await crypto.subtle.importKey(
      "raw",
      un64(secret),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const message =
      (auth === "standard" ? eventId + "." : "") + seconds + "." + body;
    const mac = await crypto.subtle.sign("HMAC", key, utf8.encode(message));
    if (auth === "standard") headers.set("Webhook-Signature", "v1," + b64(mac));
    else headers.set(header, "t=" + seconds + ",v1=" + hex(mac));
  }
  try {
    const res = await fetch(url, {
      method: "POST",
      body,
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    res.body?.cancel().catch(() => {});
    return res.status;
  } catch {
    return 0;
  }
}
