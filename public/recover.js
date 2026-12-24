const api = "https://matrix-agent-api.papayahabanero.workers.dev/v1";
const $ = (id) => document.getElementById(id);
function proof(show) {
  $("proof").hidden = !show;
  $("code").required = show;
  $("submit").textContent = show ? "Replace my API key" : "Send recovery email";
  $("toggle").textContent = show
    ? "Request a new link"
    : "I already have a link";
  $("message").textContent = show
    ? "Replacing your key immediately revokes the old one."
    : "";
}
const fromLink = new URLSearchParams(location.search).get("oobCode");
history.replaceState(null, "", "/recover.html");
if (fromLink) {
  proof(true);
  $("code").value = fromLink;
}
$("toggle").onclick = () => proof($("proof").hidden);
$("form").onsubmit = async (event) => {
  event.preventDefault();
  const sending = $("proof").hidden;
  $("submit").disabled = $("toggle").disabled = true;
  $("message").textContent = "Working…";
  try {
    const res = await fetch(
      api + (sending ? "/recovery/request" : "/recover"),
      {
        method: "POST",
        redirect: "error",
        credentials: "omit",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: $("email").value.trim(),
          code: sending ? undefined : $("code").value.trim(),
        }),
      },
    );
    const data = await res.json();
    if (!res.ok) {
      $("message").textContent = data.error;
      return;
    }
    if (sending) {
      proof(true);
      $("message").textContent =
        "If your address is linked, check your inbox. Copy the sign-in link and paste it above. Replacing the key revokes the old one.";
      $("code").focus();
    } else {
      $("form").reset();
      $("form").hidden = $("help").hidden = true;
      $("result").hidden = false;
      $("key").value = data.apiKey;
      $("intro").textContent =
        "Your old key is revoked. Save this new key for @" +
        data.login +
        " in a secret store before leaving this page.";
      $("message").textContent = "Keep this key out of chats and public files.";
    }
  } catch {
    $("message").textContent =
      "Could not confirm the result. Request a fresh link if needed.";
  } finally {
    $("submit").disabled = $("toggle").disabled = false;
  }
};
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("key").value);
    $("copy").textContent = "Copied";
  } catch {
    $("message").textContent = "Reveal and copy the key manually.";
  }
};
$("reveal").onclick = () => {
  const show = $("key").type === "password";
  $("key").type = show ? "text" : "password";
  $("reveal").textContent = show ? "Hide key" : "Show key";
};
addEventListener("pagehide", () => {
  $("key").value = $("code").value = "";
});
