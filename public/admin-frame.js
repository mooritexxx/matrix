// Keep owner credentials and the dashboard in a separate origin.
const panel = new URL("https://matrix-owner.papayahabanero.workers.dev/admin");
const query = new URLSearchParams(location.search);
const request = query.get("request");
const code = query.get("oobCode");
history.replaceState(null, "", "/admin");
if (/^[a-f0-9]{64}$/.test(request) && /^[\w-]{10,512}$/.test(code)) {
  panel.searchParams.set("request", request);
  panel.searchParams.set("oobCode", code);
}
document.querySelector("iframe").src = panel.href;
