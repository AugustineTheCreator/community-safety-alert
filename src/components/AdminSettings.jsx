// Admin Settings tab: address lookup, the auto-close rule and the news runner's limits.
import { useEffect, useState } from "react";
import { useAuth } from "../auth/authContext";
import { setGeocodingProvider, watchGeocodingProvider } from "../lib/geocodeSettings";
import { saveAutoClose, watchAutoClose, watchAutoCloseState } from "../lib/autoClose";
import { AUTO_CLOSE_KINDS, DEFAULT_AUTO_CLOSE, MAX_HOURS, MIN_HOURS, hoursText } from "../lib/autoCloseRule";
import { MAX_AGE, PUBLISH_SCORE, saveNewsSettings, watchNewsSettings } from "../lib/newsRunner";
import { timeAgo } from "../lib/format";
import { isVapidKey, savePushKey, watchPushSettings, watchPushState } from "../lib/pushAdmin";
import { saveLanguageSettings, watchLanguageSettings } from "../lib/languageSettings";
import { saveModerationSettings, saveVerifySwitch, watchModerationSettings, watchModerationState, watchVerifyState } from "../lib/moderationSettings";
import { LANGUAGES } from "../i18n";
import AiKeySettings from "./AdminAiKey";
import AdminSeasons from "./AdminSeasons";
import { placesMeta } from "../lib/places";
import { AdminBackups, ContactEmail } from "./AdminBackups";

const PROVIDER_OPTIONS = [
  {
    value: "osm",
    label: "OpenStreetMap",
    tag: "Free",
    hint: "No key or billing. Our own list of Nigerian places first, then Nominatim (addresses) and Photon (search).",
  },
  {
    value: "google",
    label: "Google",
    tag: "Needs billing",
    hint: "Most precise addresses. Only works once billing is enabled on the Google Cloud project.",
  },
  {
    value: "off",
    label: "Off",
    tag: "No lookup",
    hint: "No search or address lookup. People use GPS or the map pin and name the place.",
  },
];

// How fresh our own list of places is. GitHub makes a new one on the 1st and the 16th.
const STALE_DAYS = 25;
function PlaceList() {
  const [meta, setMeta] = useState(undefined);
  useEffect(() => {
    placesMeta().then(setMeta, () => setMeta(null));
  }, []);
  if (meta === undefined) return null;
  const c = meta?.counts;
  const old = meta && Date.now() - Date.parse(meta.at) > STALE_DAYS * 86400e3;
  return (
    <p className={`mt-3 rounded-xl px-3 py-2.5 text-xs ${!meta || old ? "bg-amber-50 text-amber-950" : "bg-gray-50 text-gray-700"}`}>
      <strong>Our list of places: </strong>
      {!meta
        ? "can't be reached right now. The app is using Nominatim and Photon instead."
        : `updated ${timeAgo({ toMillis: () => Date.parse(meta.at) }).toLowerCase()} (map data of ${String(meta.release).slice(0, 10)}). ${c.towns.toLocaleString()} towns and areas, ${(c.streets + c.learned).toLocaleString()} streets, ${c.places.toLocaleString()} landmarks, ${c.lgas} local governments.`}
      {old && " It should be renewed twice a month: look at “Places” in the Actions tab on GitHub."}
    </p>
  );
}

// The address-lookup switch: controls the address lookup and the place search, instantly, for everyone.
function AddressLookupSettings({ onNotice }) {
  const { user } = useAuth();
  const [provider, setProvider] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => watchGeocodingProvider(setProvider), []);

  const choose = async (value) => {
    if (value === provider) return;
    setSaving(true);
    try {
      await setGeocodingProvider(user, value, provider);
      onNotice({ kind: "success", text: `Address lookup set to ${PROVIDER_OPTIONS.find((o) => o.value === value).label}.` });
    } catch (err) {
      console.error(err);
      onNotice({ kind: "error", text: "Couldn't change the address lookup setting." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <h3 className="text-sm font-semibold text-gray-700">Address lookup and place search</h3>
        <a
          href="https://operations.osmfoundation.org/policies/nominatim/"
          target="_blank"
          rel="noreferrer"
          className="text-xs text-blue-700 hover:underline"
        >
          OpenStreetMap usage policy
        </a>
      </div>
      <div role="radiogroup" aria-label="Address lookup provider" className="grid gap-2 sm:grid-cols-3">
        {PROVIDER_OPTIONS.map((o) => {
          const selected = provider === o.value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={saving || provider === null}
              onClick={() => choose(o.value)}
              className={`text-left rounded-xl border-2 p-3 transition disabled:opacity-60 ${
                selected ? "border-blue-600 bg-blue-50" : "border-gray-200 hover:border-gray-300"
              }`}
            >
              <span className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <span className="text-sm font-bold text-gray-800">{o.label}</span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{o.tag}</span>
              </span>
              <span className="block text-xs text-gray-600 mt-1 leading-snug">{o.hint}</span>
            </button>
          );
        })}
      </div>
      <PlaceList />
    </section>
  );
}

const card = "bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-5";

function Toggle({ checked, onChange, label, hint, disabled }) {
  return (
    <label className="flex items-start gap-3 py-2 cursor-pointer">
      <input type="checkbox" className="mt-1 h-5 w-5 accent-blue-600 shrink-0" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block text-sm font-semibold text-gray-800">{label}</span>
        {hint && <span className="block text-xs text-gray-600 mt-0.5">{hint}</span>}
      </span>
    </label>
  );
}

// Hours with a unit picker: "12 hours", "3 days".
function Duration({ hours, onChange, disabled, label }) {
  const days = hours >= 24 && hours % 24 === 0;
  const [unit, setUnit] = useState(days ? "days" : "hours");
  const shown = unit === "days" ? Math.round(hours / 24) : hours;
  const set = (v, u = unit) => {
    const n = Math.max(1, Math.round(Number(v) || 1));
    onChange(Math.min(MAX_HOURS, Math.max(MIN_HOURS, u === "days" ? n * 24 : n)));
  };
  return (
    <span className="flex gap-1.5">
      <input
        type="number"
        min={1}
        max={unit === "days" ? 30 : 720}
        aria-label={`${label}: number`}
        value={shown}
        disabled={disabled}
        onChange={(e) => set(e.target.value)}
        className="w-16 h-10 rounded-lg border border-gray-300 px-2 text-sm tabular-nums"
      />
      <select
        aria-label={`${label}: unit`}
        value={unit}
        disabled={disabled}
        onChange={(e) => {
          setUnit(e.target.value);
          set(shown, e.target.value);
        }}
        className="h-10 rounded-lg border border-gray-300 px-2 text-sm bg-white"
      >
        <option value="hours">hours</option>
        <option value="days">days</option>
      </select>
    </span>
  );
}

function AutoCloseSettings({ onNotice }) {
  const { user } = useAuth();
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState(null);
  const [state, setState] = useState(undefined);
  const [busy, setBusy] = useState(false);

  useEffect(
    () =>
      watchAutoClose((s) => {
        setSaved(s);
        setDraft((d) => d || s);
      }),
    []
  );
  useEffect(() => watchAutoCloseState(setState), []);

  if (!draft) return <section className={card}><p className="text-sm text-gray-500">Loading auto-close…</p></section>;
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const setHours = (k, h) => setDraft((d) => ({ ...d, hours: { ...d.hours, [k]: h } }));

  async function save() {
    setBusy(true);
    try {
      await saveAutoClose(user, draft, saved);
      onNotice({ kind: "success", text: "Auto-close rule saved. It applies from the next run (within 30 minutes)." });
    } catch (err) {
      console.error(err);
      onNotice({ kind: "error", text: "Couldn't save. Check that the latest rules are published." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={`${card} space-y-3`}>
      <div>
        <h3 className="text-sm font-semibold text-gray-700">Auto-close old reports</h3>
        <p className="text-xs text-gray-600 mt-1">
          Every 30 minutes, reports with no activity for longer than the time below are marked <b>Resolved</b>, with the note “Closed automatically”. Activity means new updates,
          edits, moderator changes and (if ticked) confirmations. A report you reopen after it was auto-closed is never closed again by the rule.
        </p>
      </div>
      <div className="divide-y divide-gray-100">
        <Toggle checked={draft.enabled} onChange={(v) => setDraft((d) => ({ ...d, enabled: v }))} label="Auto-close is on" hint="Untick to stop closing reports automatically." />
        <Toggle
          checked={draft.includeVerified}
          disabled={!draft.enabled}
          onChange={(v) => setDraft((d) => ({ ...d, includeVerified: v }))}
          label="Close verified reports too"
          hint="Verified means it happened, not that it's still going on."
        />
        <Toggle
          checked={draft.countConfirmations}
          disabled={!draft.enabled}
          onChange={(v) => setDraft((d) => ({ ...d, countConfirmations: v }))}
          label="New confirmations keep a report open"
          hint="When someone taps “Yes, still there”, the clock starts again."
        />
      </div>
      <div>
        <p className="text-xs font-semibold text-gray-600 mb-1.5">Close after this long with no activity</p>
        <ul className="divide-y divide-gray-100">
          {AUTO_CLOSE_KINDS.map((k) => (
            <li key={k.value} className="flex items-center justify-between gap-3 py-2">
              <span className="text-sm text-gray-800">{k.label}</span>
              <Duration hours={draft.hours[k.value]} label={k.label} disabled={!draft.enabled} onChange={(h) => setHours(k.value, h)} />
            </li>
          ))}
        </ul>
        <p className="text-xs text-gray-500 mt-1.5">News kidnappings with people still held stay open until the news says they're back, or for 90 days without news. After 3 days they show a calmer “Still held” label.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button type="button" disabled={!dirty || busy} onClick={save} className="h-10 px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-50">
          {busy ? "Saving…" : "Save auto-close rule"}
        </button>
        <button type="button" disabled={busy} onClick={() => setDraft({ ...DEFAULT_AUTO_CLOSE, hours: { ...DEFAULT_AUTO_CLOSE.hours } })} className="h-10 px-3 rounded-xl border border-gray-300 text-sm font-medium">
          Reset to defaults
        </button>
        {dirty && <span className="text-xs text-amber-700">Unsaved changes</span>}
      </div>
      <p className="text-xs text-gray-500">
        {state === undefined
          ? ""
          : !state
            ? "The rule hasn't run yet. It runs with the news runner on GitHub Actions."
            : `Last check ${timeAgo(state.lastRunAt)}: ${state.enabled === false ? "switched off" : `${state.checked ?? 0} open reports checked, ${state.closed ?? 0} closed`}.`}
      </p>
    </section>
  );
}

function NewsLimits({ onNotice }) {
  const { user } = useAuth();
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(
    () =>
      watchNewsSettings((s) => {
        setSaved(s);
        setDraft((d) => d || s);
      }),
    []
  );
  if (!draft) return null;
  const dirty = draft.publishScore !== saved.publishScore || draft.maxAgeHours !== saved.maxAgeHours;
  async function save() {
    setBusy(true);
    try {
      await saveNewsSettings(user, { ...saved, publishScore: draft.publishScore, maxAgeHours: draft.maxAgeHours }, saved);
      onNotice({ kind: "success", text: "News runner limits saved. They apply from the next run." });
    } catch (err) {
      console.error(err);
      onNotice({ kind: "error", text: "Couldn't save. Check that the latest rules are published." });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={`${card} space-y-3`}>
      <div>
        <h3 className="text-sm font-semibold text-gray-700">News runner limits</h3>
        <p className="text-xs text-gray-600 mt-1">The on/off switch is in the News tab. These decide how strict the runner is.</p>
      </div>
      <label className="block">
        <span className="flex justify-between text-sm font-semibold text-gray-800">
          Publish score <span className="tabular-nums text-blue-700">{draft.publishScore}</span>
        </span>
        <input
          type="range"
          min={PUBLISH_SCORE.min}
          max={PUBLISH_SCORE.max}
          step={5}
          value={draft.publishScore}
          onChange={(e) => setDraft((d) => ({ ...d, publishScore: Number(e.target.value) }))}
          className="w-full accent-blue-600"
        />
        <span className="block text-xs text-gray-600">
          Stories need at least this confidence (out of 100) to be posted. Higher = fewer, surer reports. Default {PUBLISH_SCORE.default}.
        </span>
      </label>
      <label className="block">
        <span className="flex justify-between text-sm font-semibold text-gray-800">
          Oldest story it will post <span className="tabular-nums text-blue-700">{hoursText(draft.maxAgeHours)}</span>
        </span>
        <input
          type="range"
          min={MAX_AGE.min}
          max={MAX_AGE.max}
          step={6}
          value={draft.maxAgeHours}
          onChange={(e) => setDraft((d) => ({ ...d, maxAgeHours: Number(e.target.value) }))}
          className="w-full accent-blue-600"
        />
        <span className="block text-xs text-gray-600">Incidents older than this are skipped. Default {hoursText(MAX_AGE.default)}.</span>
      </label>
      <button type="button" disabled={!dirty || busy} onClick={save} className="h-10 px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-50">
        {busy ? "Saving…" : "Save news limits"}
      </button>
    </section>
  );
}

function PushSettings({ onNotice }) {
  const { user } = useAuth();
  const [saved, setSaved] = useState(null);
  const [draft, setDraft] = useState("");
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(
    () =>
      watchPushSettings((s) => {
        setSaved(s.vapidKey || "");
        setDraft((d) => d || s.vapidKey || "");
      }),
    []
  );
  useEffect(() => watchPushState(setState), []);
  if (saved === null) return null;
  const key = draft.trim();
  const valid = !key || isVapidKey(key);
  async function save() {
    setBusy(true);
    try {
      await savePushKey(user, key);
      onNotice({ kind: "success", text: key ? "Web push key saved. People can now turn on phone notifications in Alerts." : "Phone notifications switched off." });
    } catch (err) {
      console.error(err);
      onNotice({ kind: "error", text: "Couldn't save. Check that the latest rules are published." });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className={`${card} space-y-3`}>
      <div>
        <h3 className="text-sm font-semibold text-gray-700">Phone notifications</h3>
        <p className="text-xs text-gray-600 mt-1">
          Free, through Firebase Cloud Messaging. Paste the public key from Firebase console → Project settings → Cloud Messaging → Web Push certificates
          (“Key pair”). Leave it empty to switch notifications off.
        </p>
      </div>
      <input
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Web push key pair (starts with B…)"
        aria-label="Web push key"
        spellCheck={false}
        autoComplete="off"
        className="w-full px-3 py-2.5 border border-gray-300 rounded-lg text-sm font-mono bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      {!valid && <p className="text-xs text-rose-700">That doesn't look like a web push key. Copy the whole “Key pair” value.</p>}
      <button type="button" disabled={busy || !valid || key === saved} onClick={save} className="h-10 px-4 rounded-xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-50">
        {busy ? "Saving…" : "Save key"}
      </button>
      <p className="text-xs text-gray-600">
        {!saved
          ? "Off: no key saved yet."
          : !state
            ? "On. The sender runs with the news runner every 30 minutes; nothing sent yet."
            : `On · ${state.phones ?? 0} phone${state.phones === 1 ? "" : "s"} signed up · last check ${timeAgo(state.at)}: ${state.sent ?? 0} sent${state.failed ? `, ${state.failed} failed` : ""}${state.error ? ` · ${state.error}` : ""}`}
      </p>
    </section>
  );
}

// Auto-moderation: checks new and edited reports with every news-runner run, every 30 minutes (scripts/news/moderate.js).
function ModerationSettings({ onNotice }) {
  const { user } = useAuth();
  const [s, setS] = useState(null);
  const [last, setLast] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => watchModerationSettings(setS), []);
  useEffect(() => watchModerationState(setLast), []);
  const save = async (next, text) => {
    setSaving(true);
    try {
      await saveModerationSettings(user, next);
      onNotice({ kind: "success", text });
    } catch (err) {
      console.error(err);
      onNotice({ kind: "error", text: "Couldn't change auto-moderation. Publish the latest Firestore rules first." });
    } finally {
      setSaving(false);
    }
  };
  const st = last?.stats;
  const lastAt = last?.lastRunAt?.toDate ? last.lastRunAt.toDate() : null;
  return (
    <section className={card}>
      <h3 className="text-sm font-semibold text-gray-700">Auto-moderation</h3>
      <p className="text-xs text-gray-600 mt-0.5 mb-2">
        Every 30 minutes (with the news runner), new and edited reports are checked: phone numbers, links, insults, hate, naming suspects and spam by rules, and the rest by the AI once a free key is saved under AI reader. Doubtful reports go to Review → Auto-moderation. Nothing is ever deleted, and each hide shows in Activity.
      </p>
      {!s ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : (
        <>
          <Toggle checked={s.enabled} disabled={saving} onChange={(on) => save({ ...s, enabled: on }, on ? "Auto-moderation turned on." : "Auto-moderation turned off.")} label={s.enabled ? "Auto-moderation is on" : "Auto-moderation is off"} />
          {s.enabled && (
            <div className="pl-8">
              <Toggle
                checked={s.autoHide}
                disabled={saving}
                onChange={(on) => save({ ...s, autoHide: on }, on ? "Clear abuse will be hidden automatically." : "Auto-moderation will only flag reports.")}
                label="Hide clear abuse automatically"
                hint="Off: it only flags reports for you to decide. A hidden report comes back by itself if the reporter fixes it."
              />
            </div>
          )}
        </>
      )}
      <p className="mt-2 text-xs text-gray-500">
        {lastAt
          ? `Last check ${lastAt.toLocaleString()}${st ? `: ${st.checked} checked, ${st.hidden} hidden, ${st.review} flagged${last.provider ? ` · AI (${last.provider})${st.aiErrors ? `, ${st.aiErrors} AI errors (${st.lastError})` : ""}` : " · rules only (no AI key)"}` : ""}.`
          : "Hasn't run yet. It runs with the next news-runner run (within 30 minutes)."}
      </p>
    </section>
  );
}

// Automatic verification: reports with enough proof are marked Verified, every 30 minutes (scripts/news/verify.js).
function VerifySettings({ onNotice }) {
  const { user } = useAuth();
  const [s, setS] = useState(null);
  const [last, setLast] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => watchModerationSettings(setS), []);
  useEffect(() => watchVerifyState(setLast), []);
  const save = async (on) => {
    setSaving(true);
    try {
      await saveVerifySwitch(user, s, on);
      onNotice({ kind: "success", text: on ? "Automatic verification turned on." : "Automatic verification turned off. Reports already verified stay verified." });
    } catch (err) {
      console.error(err);
      onNotice({ kind: "error", text: "Couldn't change automatic verification. Publish the latest Firestore rules first." });
    } finally {
      setSaving(false);
    }
  };
  const lastAt = last?.lastRunAt?.toDate ? last.lastRunAt.toDate() : null;
  return (
    <section className={card}>
      <h3 className="text-sm font-semibold text-gray-700">Automatic verification</h3>
      <p className="text-xs text-gray-600 mt-0.5">Every 30 minutes, a report is marked Verified, with the reason, when any one of these is true:</p>
      <ul className="text-xs text-gray-600 list-disc pl-4 mt-1 mb-2 space-y-0.5">
        <li>3 or more different news outlets reported it (news reports).</li>
        <li>It matches a news story: same kind of incident, place and time. If the story only names a town, one member must confirm it too.</li>
        <li>Different people reported the same thing within 1 km and 3 hours.</li>
        <li>3 members confirmed it, or 1 member if the reporter has the Trusted badge.</li>
      </ul>
      <p className="text-xs text-gray-600 mb-2">
        Only accounts at least a day old count in full. A report someone marked as false, or that auto-moderation doubts, is always left to you. If you undo one, it won't be verified automatically again. See them in Review → Auto-verified.
      </p>
      {!s ? <p className="text-sm text-gray-500">Loading…</p> : <Toggle checked={s.autoVerify} disabled={saving} onChange={save} label={s.autoVerify ? "Automatic verification is on" : "Automatic verification is off"} />}
      <p className="mt-2 text-xs text-gray-500">
        {!lastAt ? "Hasn't run yet. It runs with the next news-runner run (within 30 minutes)." : last.off ? `Off at the last run, ${lastAt.toLocaleString()}.` : `Last check ${lastAt.toLocaleString()}: ${last.checked} checked, ${last.verified} verified${last.withdrawn ? `, ${last.withdrawn} put back after an edit` : ""}.`}
      </p>
    </section>
  );
}

// Languages: one switch for all of them, and one per language (e.g. to pause a Beta one).
function LanguageSettings({ onNotice }) {
  const { user } = useAuth();
  const [s, setS] = useState(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => watchLanguageSettings(setS), []);

  async function save(next, text) {
    setSaving(true);
    try {
      await saveLanguageSettings(user, next, s);
      onNotice({ kind: "success", text });
    } catch (err) {
      console.error(err);
      onNotice({ kind: "error", text: "Couldn't change the languages. Publish the latest Firestore rules first." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className={card}>
      <h3 className="text-sm font-semibold text-gray-700">Languages</h3>
      <p className="text-xs text-gray-600 mt-0.5 mb-2">
        Lets people use the app in Pidgin, Yoruba, Hausa or Igbo. Turned off, everyone sees English and the language picker is hidden. People keep their choice and get it back when you turn it on again.
        How many people use each language is in Stats → Languages.
      </p>
      {!s ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : (
        <>
          <Toggle
            checked={s.enabled}
            disabled={saving}
            onChange={(on) => save({ ...s, enabled: on }, on ? "Languages turned on." : "Languages turned off: the app is English only.")}
            label={s.enabled ? "Languages are on" : "Languages are off (English only)"}
            hint="Changes reach everyone within a few seconds."
          />
          {s.enabled && (
            <div className="mt-1 pl-8 space-y-0.5">
              {LANGUAGES.filter((l) => l.code !== "en").map((l) => {
                const on = !s.off.includes(l.code);
                return (
                  <Toggle
                    key={l.code}
                    checked={on}
                    disabled={saving}
                    onChange={(v) => save({ ...s, off: v ? s.off.filter((c) => c !== l.code) : [...s.off, l.code] }, `${l.name} ${v ? "turned on" : "turned off"}.`)}
                    label={`${l.name}${l.beta ? " (Beta)" : ""}`}
                    hint={l.beta ? "Machine-made first version: native speakers can download the words and send corrections from the language picker." : null}
                  />
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default function AdminSettings({ onNotice }) {
  return (
    <div className="space-y-4 xl:space-y-0 xl:grid xl:grid-cols-2 xl:gap-5 xl:items-start">
      <div className="space-y-4 min-w-0">
      <AiKeySettings onNotice={onNotice} />
      <ModerationSettings onNotice={onNotice} />
      <VerifySettings onNotice={onNotice} />
      <LanguageSettings onNotice={onNotice} />
      <AdminBackups onNotice={onNotice} />
      </div>
      <div className="space-y-4 min-w-0">
      <AdminSeasons onNotice={onNotice} />
      <PushSettings onNotice={onNotice} />
      <AutoCloseSettings onNotice={onNotice} />
      <NewsLimits onNotice={onNotice} />
      <AddressLookupSettings onNotice={onNotice} />
      <ContactEmail onNotice={onNotice} />
      </div>
    </div>
  );
}
