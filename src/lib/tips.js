// Tip banners: at most one per visit, can be turned off from the account page.
import { TIP_BANNERS } from "../constants/safety";
import { readJson, writeJson } from "./storage";
import { savePref } from "./cloudPrefs";

const OFF_KEY = "csa.tipsOff.v1";
const SEEN_KEY = "csa.tipSeen.v1"; // { id: timestamp }
let shownThisVisit = false;

export const tipsEnabled = () => readJson(OFF_KEY, false) !== true;
export const setTipsEnabled = (on) => savePref("tipsOff", on ? null : true);

// Picks the tip seen longest ago. Returns null if tips are off or one was already shown.
export function nextTip({ isGuest }) {
  if (shownThisVisit || !tipsEnabled()) return null;
  const seen = readJson(SEEN_KEY, {});
  const pool = TIP_BANNERS.filter((t) => !t.guestOnly || isGuest);
  pool.sort((a, b) => (seen[a.id] || 0) - (seen[b.id] || 0));
  return pool[0] || null;
}

export function markTipShown(id) {
  shownThisVisit = true;
  writeJson(SEEN_KEY, { ...readJson(SEEN_KEY, {}), [id]: Date.now() });
}

// Tip of the day for the Safety tab / Home: changes daily.
export function tipOfTheDay(list) {
  const day = Math.floor(Date.now() / 86400000);
  return list[day % list.length];
}
