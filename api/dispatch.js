// Only signal the existing inbox. No agent content, key, branch or job ID
// is sent to GitHub. The workflow pulls its own authenticated batch.
const repository = "/repos/mooritexxx/matrix";
const encode = (value) =>
  btoa(value).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");

async function github(path, token, body) {
  const res = await fetch("https://api.github.com" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + token,
      Accept: "application/vnd.github+json",
      "User-Agent": "matrix-agent-api",
      "Content-Type": "application/json",
    },
    body: body && JSON.stringify(body),
    // Workers supports manual redirects. Reject 3xx below without following them.
    redirect: "manual",
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw Error("GitHub HTTP " + res.status);
  if (res.status !== 204) return res.json();
}

export async function dispatch(secret) {
  const { clientId, key } = JSON.parse(secret);
  const now = Math.floor(Date.now() / 1000);
  const input =
    encode('{"alg":"RS256","typ":"JWT"}') +
    "." +
    encode(JSON.stringify({ iat: now - 60, exp: now + 300, iss: clientId }));
  const rsa = await crypto.subtle.importKey(
    "pkcs8",
    Uint8Array.from(atob(key), (c) => c.charCodeAt(0)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    rsa,
    new TextEncoder().encode(input),
  );
  const jwt =
    input + "." + encode(String.fromCharCode(...new Uint8Array(signature)));
  const { id } = await github(repository + "/installation", jwt);
  const { token } = await github(
    "/app/installations/" + id + "/access_tokens",
    jwt,
    {
      repositories: ["matrix"],
      permissions: { actions: "write" },
    },
  );
  await github(repository + "/actions/workflows/inbox.yml/dispatches", token, {
    ref: "main",
  });
}

// A failure here must never turn a persisted job into a failed HTTP request.
// The scheduled handler retries from D1 even when the API process goes away.
export async function wake(env) {
  if (!env.MATRIX_GITHUB_APP) return;
  try {
    await dispatch(env.MATRIX_GITHUB_APP);
  } catch (error) {
    console.error(
      "Inbox dispatch failed",
      /^GitHub HTTP \d+$/.test(error.message)
        ? error.message
        : "check GitHub App configuration or network",
    );
  }
}
