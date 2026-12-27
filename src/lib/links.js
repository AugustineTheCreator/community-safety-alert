// The addresses people share: always the short one, and each shows what it's about on WhatsApp and others.
// /r/<id> a report, /g/<id> a group, /m/<id> a missing person, /road/<id> a road, /app the app
// (scripts/preview/worker.js). The same from the older GitHub address, so there is only one link to know.
const HOME = import.meta.env.BASE_URL === "/" ? window.location.origin : "https://safetyalert.pages.dev";
const link = (kind) => (id) => `${HOME}/${kind}/${encodeURIComponent(id)}`;

export const appUrl = () => `${HOME}/app`;
export const reportUrl = link("r");
export const groupUrl = link("g");
export const missingUrl = link("m");
export const roadUrl = link("road");
// On the older address: people who already use the app there (components/home/MovedNote.jsx).
export const onOldAddress = () => window.location.hostname === "augustinethecreator.github.io";
