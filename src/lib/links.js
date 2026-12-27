// The addresses people share. On the short address (safetyalert.pages.dev) every link is short and shows
// what it's about on WhatsApp and others: /r/<id> a report, /g/<id> a group, /m/<id> a missing person,
// /road/<id> a road, /app the app (scripts/preview/worker.js).
//
// On GitHub Pages, links open the front page with ?g=<id> and so on, because GitHub serves any other
// address as "not found", which WhatsApp won't preview. Reports and invites go through the first helper.
const ON_SHORT = import.meta.env.BASE_URL === "/";
const HERE = window.location.origin;
const HELPER = ON_SHORT ? HERE : "https://csa.communitysafetyalert.workers.dev";
const page = (short, param, id) => {
  const key = encodeURIComponent(id);
  return ON_SHORT ? `${HERE}/${short}/${key}` : `${HERE}${import.meta.env.BASE_URL}?${param}=${key}`;
};

export const reportUrl = (id) => `${HELPER}/r/${encodeURIComponent(id)}`;
export const appUrl = () => `${HELPER}/app`;
export const groupUrl = (id) => page("g", "g", id);
export const missingUrl = (id) => page("m", "m", id);
export const roadUrl = (id) => page("road", "road", id);
