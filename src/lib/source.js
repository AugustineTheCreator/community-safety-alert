// How this visit started, read once when the app opens (for the admin stats), and the
// shared-link redirect: ?r=<id> opens that report, ?m=<id> a missing person.
//   share    opened from a shared report link (?r=)
//   invite   opened from an "Invite people" link (?s=invite)
//   app      opened from the installed app's icon (?source=app)
//   shortcut opened from the app icon's "Report" shortcut (?source=shortcut)
//   direct   anything else
const KEY = "csa.source.v1";
const IDS = /^[A-Za-z0-9_-]{1,64}$/;

export function readLaunch() {
  const params = new URLSearchParams(window.location.search);
  const m = params.get("m");
  const r = params.get("r") || m;
  let source = "direct";
  if (r) source = "share";
  else if (params.get("s") === "invite") source = "invite";
  else if (["app", "shortcut"].includes(params.get("source"))) source = params.get("source");
  try {
    if (!sessionStorage.getItem(KEY)) sessionStorage.setItem(KEY, source);
  } catch {
    /* private mode */
  }
  // Open the shared report directly (before the app draws, so the welcome screen is skipped).
  if (r && IDS.test(r)) {
    window.history.replaceState(null, "", `${import.meta.env.BASE_URL}${m === r ? "missing" : "report"}/${r}`);
  } else if (r || params.get("s")) {
    params.delete("r");
    params.delete("m");
    params.delete("s");
    const q = params.toString();
    window.history.replaceState(null, "", `${window.location.pathname}${q ? `?${q}` : ""}`);
  }
}

export function launchSource() {
  try {
    return sessionStorage.getItem(KEY) || "direct";
  } catch {
    return "direct";
  }
}
