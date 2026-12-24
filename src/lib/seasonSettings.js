// Seasons (settings/seasons): admins switch a festive season off, or move its dates, in
// Admin → Settings. Everyone reads it; it's kept on the phone too, so the first screen is right
// before the network answers.
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { doc, onSnapshot, serverTimestamp, writeBatch } from "firebase/firestore";
import { db } from "../firebase";
import { addLogEntry } from "./adminLog";
import { readJson, writeJson } from "./storage";
import { PREFS_EVENT, savePref } from "./cloudPrefs";
import { STATES } from "../constants/places";
import { distanceKm } from "./distance";
import { DEFAULT_SEASON_SETTINGS, cleanSeasonSettings, lagosDay, seasonById, seasonsOn } from "./seasonRule";
import { useAppState } from "../state/appState";
import { useAlerts } from "./alertsContext";

const ref = () => doc(db, "settings", "seasons");
const CACHE = "csa.seasons.v1";
const OFF = "csa.seasonsOff.v1"; // this person's own switch (Account)
const HIDDEN = "csa.seasonHidden.v1"; // { id: day the card was closed }
const PREVIEW = "csa.seasonPreview"; // an admin looking at a season before its time (this tab only)

let state = { settings: cleanSeasonSettings(readJson(CACHE, DEFAULT_SEASON_SETTINGS)), off: readJson(OFF, false) === true, day: lagosDay(), hidden: readJson(HIDDEN, {}), preview: readPreview() };
const listeners = new Set();
function readPreview() {
  try {
    return seasonById(sessionStorage.getItem(PREVIEW))?.id || null;
  } catch {
    return null;
  }
}
const set = (patch) => {
  state = { ...state, ...patch };
  for (const l of listeners) l();
};
const subscribe = (l) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const seasonsOffForMe = () => state.off;
export function setSeasonsForMe(on) {
  savePref("seasonsOff", on ? null : true);
  set({ off: !on });
}
export function hideSeasonCard(id) {
  const hidden = { [id]: state.day };
  writeJson(HIDDEN, hidden);
  set({ hidden });
}
export function previewSeason(id) {
  try {
    if (id) sessionStorage.setItem(PREVIEW, id);
    else sessionStorage.removeItem(PREVIEW);
  } catch {
    /* private mode */
  }
  set({ preview: id || null });
}

// Follows the admins' settings, the person's own switch and the day. Called once, from App.
export function useFollowSeasons() {
  useEffect(() => {
    const stop = onSnapshot(
      ref(),
      (snap) => {
        const settings = cleanSeasonSettings(snap.exists() ? snap.data() : DEFAULT_SEASON_SETTINGS);
        writeJson(CACHE, settings);
        set({ settings });
      },
      () => {
        /* offline: keep the saved copy */
      },
    );
    const day = () => lagosDay() !== state.day && set({ day: lagosDay() });
    const pref = (e) => e.detail?.field === "seasonsOff" && set({ off: readJson(OFF, false) === true });
    const timer = setInterval(day, 10 * 60e3);
    document.addEventListener("visibilitychange", day);
    window.addEventListener(PREFS_EVENT, pref);
    return () => {
      stop();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", day);
      window.removeEventListener(PREFS_EVENT, pref);
    };
  }, []);
}

// The state someone's area is in, for local festivals: by its name, else the nearest state.
export function stateOfArea(area) {
  if (!area || area.kind === "road") return "";
  const text = `${area.label || ""}, ${(area.keys || []).join(", ")}`;
  const named = STATES.filter((s) => new RegExp(`\\b${s.name.replace(/[()]/g, ".")}\\b`).test(text)).sort((a, b) => b.name.length - a.name.length)[0];
  if (named) return named.name;
  if (!Number.isFinite(area.lat)) return "";
  return STATES.map((s) => ({ name: s.name, km: distanceKm(area, s) })).sort((a, b) => a.km - b.km)[0]?.name || "";
}

const SERIOUS_MS = 6 * 3600e3;
// What to show now: { main, local, season (the one to draw), day, preview, cardHidden }, all empty
// when it's switched off, or when something critical was just reported nearby: the alert comes first.
export function useSeason() {
  const s = useSyncExternalStore(subscribe, () => state);
  const { area } = useAppState();
  const { items } = useAlerts();
  const serious = items.some((i) => i.kind === "report" && i.severity === "critical" && Date.now() - i.at < SERIOUS_MS);
  return useMemo(() => {
    if (s.preview) {
      const p = seasonById(s.preview);
      return { main: p.local ? null : p, local: p.local ? p : null, season: p, day: s.day, preview: true, cardHidden: false, serious: false };
    }
    const none = { main: null, local: null, season: null, day: s.day, preview: false, cardHidden: true, serious };
    if (s.off || serious) return none;
    const { main, local } = seasonsOn(s.day, s.settings, stateOfArea(area));
    const season = main && !(local && main.rank < 20) ? main : local || main;
    return { main, local, season, day: s.day, preview: false, serious: false, cardHidden: !season || s.hidden[season.id] === s.day };
  }, [s, area, serious]);
}
// For the tip banners (lib/tips.js), outside React.
export const currentSeason = () => (state.off ? null : state.preview ? seasonById(state.preview) : seasonsOn(state.day, state.settings).main);

// ---- Admin ----
export const watchSeasonSettings = (cb) => onSnapshot(ref(), (snap) => cb(cleanSeasonSettings(snap.exists() ? snap.data() : DEFAULT_SEASON_SETTINGS)), () => cb(DEFAULT_SEASON_SETTINGS));
export async function saveSeasonSettings(user, next, details) {
  const s = cleanSeasonSettings(next);
  const batch = writeBatch(db);
  batch.set(ref(), { enabled: s.enabled, off: s.off, dates: s.dates, updatedAt: serverTimestamp() });
  addLogEntry(batch, user, { action: "seasons", details });
  await batch.commit();
}
