// How this visit started, read once when the app opens (for the admin stats), and the
// shared-link redirect: ?r=<id> opens that report, ?m=<id> a missing person, ?g=<id> a group, ?road=<id> a road.
//   share    opened from a shared report link (?r=)
//   invite   opened from an "Invite people" link (?s=invite)
//   app      opened from the installed app's icon (?source=app)
//   shortcut opened from the app icon's "Report" shortcut (?source=shortcut)
//   direct   anything else
const KEY = "csa.source.v1";
const IDS = /^[A-Za-z0-9_-]{1,64}$/;

export function readLaunch() {
  const params = new URLSearchParams(window.location.search);
  // A short link opened by a phone that already has the app comes straight here (/r/<id>, /app…).
  const short = window.location.pathname.slice(import.meta.env.BASE_URL.length).match(/^(?:(r|g|m|road)\/([\w-]{1,64})|app)\/?$/);
  if (short) {
    params.set(...(short[1] ? [short[1], short[2]] : ["s", "invite"]));
    window.history.replaceState(null, "", import.meta.env.BASE_URL);
  }
  const [page, r] = [["report", "r"], ["missing", "m"], ["group", "g"], ["roads", "road"]].map(([to, key]) => [to, params.get(key)]).find((x) => x[1]) || [];
  let source = "direct";
  if (r) source = page === "group" ? "invite" : "share";
  else if (params.get("s") === "invite") source = "invite";
  else if (["app", "shortcut"].includes(params.get("source"))) source = params.get("source");
  try {
    if (!sessionStorage.getItem(KEY)) sessionStorage.setItem(KEY, source);
  } catch {
    /* private mode */
  }
  // Open the shared report directly (before the app draws, so the welcome screen is skipped).
  if (r && IDS.test(r)) {
    window.history.replaceState(null, "", `${import.meta.env.BASE_URL}${page}/${r}`);
  } else if (r || params.get("s")) {
    params.delete("r");
    params.delete("m");
    params.delete("g");
    params.delete("road");
    params.delete("s");
    params.delete("stay");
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
