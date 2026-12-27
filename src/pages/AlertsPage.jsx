// Alerts: areas you watch, phone notifications for them, and an in-app feed.
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Car, BellRing, CloudRainWind, HeartHandshake, Loader2, Plus, Settings2, ShieldCheck, Undo2, X } from "lucide-react";
import { useAlerts } from "../lib/alertsContext";
import { getCategory } from "../constants/categories";
import { MAX_WATCHED } from "../lib/watch";
import { timeAgo } from "../lib/format";
import { CategoryIcon } from "../components/ui";
import AreaPicker from "../components/AreaPicker";
import Sheet from "../components/shell/Sheet";
import TripSheet from "../components/TripSheet";
import { tripOf } from "../lib/trip";
import TabHeader from "../components/shell/TabHeader";
import { useAuth } from "../auth/authContext";
import ImSafeSheet from "../components/ImSafeSheet";
import { dailyOn, disablePush, enablePush, isIos, pushStatus, quietHours, setPushOptions, showTestNotification, weeklyOn } from "../lib/push";
import { hourLabel } from "../lib/quietRule";
import { PREFS_EVENT } from "../lib/cloudPrefs";
import { HowLink } from "../components/Explainer";
import { tr } from "../i18n";
import { ROADS, areaFromRoad } from "../lib/roadRule";

const NAMES = ["Home", "Work", "School", "Family", "Other"];

function AddAreaSheet({ onAdd, onClose, taken }) {
  const [name, setName] = useState(NAMES.find((n) => !taken.includes(n)) || "Other");
  return (
    <Sheet labelledBy="add-area-title" onClose={onClose}>
      <h2 id="add-area-title" className="text-xl font-bold pr-8">
        {tr("Watch an area")}
      </h2>
      <p className="mt-1 mb-3 text-sm text-slate-600">{tr("Get alerts for High and Critical reports there.")}</p>
      <p className="text-sm font-semibold mb-1.5">{tr("Name it")}</p>
      <div className="flex flex-wrap gap-2 mb-4">
        {NAMES.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setName(n)}
            aria-pressed={name === n}
            className={`h-9 px-3.5 rounded-full border text-[13px] font-semibold ${name === n ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-200"}`}
          >
            {tr(n)}
          </button>
        ))}
      </div>
      <AreaPicker submitLabel="Watch this area" onChoose={(a) => onAdd({ ...a, id: `${Date.now()}`, name })} />
    </Sheet>
  );
}

function AddRoadSheet({ onAdd, onClose, taken }) {
  const [q, setQ] = useState("");
  const norm = (s) => s.toLowerCase().replace(/[^a-z]+/g, " ");
  const list = ROADS.filter((r) => !taken.includes(r.id) && norm(q).trim().split(" ").every((w) => norm(`${r.name} ${r.towns.join(" ")} ${r.states.join(" ")}`).includes(w)));
  return (
    <Sheet labelledBy="add-road-title" onClose={onClose}>
      <h2 id="add-road-title" className="text-xl font-bold pr-8">
        {tr("Watch a road")}
      </h2>
      <p className="mt-1 mb-3 text-sm text-slate-600">{tr("Get alerts for High and Critical reports on it: crashes, robberies, kidnappings.")}</p>
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={tr("Search a road or a town on it")}
        aria-label={tr("Search a road or a town on it")}
        className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      <ul className="mt-2 divide-y divide-slate-100 max-h-[50vh] overflow-y-auto">
        {list.map((r) => (
          <li key={r.id}>
            <button type="button" onClick={() => onAdd({ ...areaFromRoad(r), id: `${Date.now()}`, name: r.name })} className="w-full text-left py-3 px-1 hover:bg-slate-50">
              <span className="block text-sm font-semibold">{r.name}</span>
              <span className="block text-xs text-slate-500">{r.states.filter((s) => s !== "FCT").join(", ")}</span>
            </button>
          </li>
        ))}
        {!list.length && <li className="py-4 text-sm text-slate-500">{tr("No major road matches. Try a town on it.")}</li>}
      </ul>
    </Sheet>
  );
}

const PUSH_TEXT = {
  "install-first": {
    title: "Add the app to your Home Screen first",
    detail: "On iPhone, notifications only work from the installed app: tap Share, then “Add to Home Screen”, and open it from there.",
  },
  unsupported: { title: "This browser can't show notifications", detail: "Open the app in Chrome (or install it) to get phone notifications." },
  denied: {
    title: "Notifications are blocked",
    detail: "Allow notifications for this site in your browser's settings (the lock icon next to the address), then come back here.",
  },
  off: { title: "Phone notifications", detail: "Get urgent reports in the areas you watch, even when the app is closed. They can arrive up to 30 minutes after a report." },
  on: { title: "Phone notifications are on", detail: "" },
};

const Option = ({ title, text, checked, disabled, onChange }) => (
  <label className="flex items-center gap-3 px-3 py-2.5 min-h-[44px] cursor-pointer">
    <span className="flex-1 min-w-0">
      <span className="block text-[13px] font-semibold">{title}</span>
      {text && <span className="block text-xs text-slate-500">{text}</span>}
    </span>
    <input type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 shrink-0 accent-blue-600" aria-label={title} />
  </label>
);
const HourPick = ({ label, value, not, disabled, onChange }) => (
  <label className="flex-1 flex items-center gap-2">
    <span className="text-slate-600">{label}</span>
    <select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} className="flex-1 h-10 rounded-lg border border-slate-300 bg-white px-2 font-semibold">
      {Array.from({ length: 24 }, (_, h) => h)
        .filter((h) => h !== not)
        .map((h) => (
          <option key={h} value={h}>
            {hourLabel(h)}
          </option>
        ))}
    </select>
  </label>
);

function PushCard({ watched, onStatus }) {
  const { user } = useAuth();
  const [status, setStatus] = useState(pushStatus);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null);
  const read = () => ({ daily: dailyOn(), weekly: weeklyOn(), quiet: quietHours() });
  const [opts, setOpts] = useState(read);
  // Turned on or off on another phone signed in to the same account.
  useEffect(() => {
    const on = (e) => ["dailySummary", "weeklySummary", "quietHours"].includes(e.detail?.field) && setOpts(read());
    window.addEventListener(PREFS_EVENT, on);
    return () => window.removeEventListener(PREFS_EVENT, on);
  }, []);
  const text = PUSH_TEXT[status];
  async function run(kind, fn) {
    setBusy(kind);
    setMsg(null);
    try {
      await fn();
    } catch (err) {
      console.warn("[push]", err);
      setMsg({ error: true, text: err?.message || tr("Something went wrong. Please try again.") });
    } finally {
      setStatus(pushStatus());
      onStatus(pushStatus());
      setBusy("");
    }
  }
  const change = (o) =>
    run("option", async () => {
      await setPushOptions(user, watched, o);
      setOpts((v) => ({ ...v, ...o }));
    });
  const btn = "h-9 px-3.5 rounded-full text-[13px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-60";
  return (
    <section aria-label={tr("Phone notifications")} className="space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-bold">{tr(text.title)}</h3>
        <HowLink id="push" className="text-[13px] shrink-0">
          {tr("What you'll get")}
        </HowLink>
      </div>
      {status !== "on" && <p className="text-xs text-slate-500 leading-snug">{tr(text.detail)}</p>}
      {status === "off" && (
        <button type="button" disabled={!!busy} onClick={() => run("on", () => enablePush(user, watched))} className={`${btn} bg-blue-600 text-white`}>
          {tr("{0}Turn on notifications", busy === "on" && <Loader2 size={15} className="animate-spin" aria-hidden="true" />)}
        </button>
      )}
      {status === "on" && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!!busy}
            onClick={() =>
              run("test", async () => {
                await showTestNotification();
                setMsg({ text: tr("Test sent. If nothing appeared, check that notifications are allowed for this app.") });
              })
            }
            className={`${btn} border border-slate-300 bg-white`}
          >
            {tr("Send a test")}
          </button>
          <button type="button" disabled={!!busy} onClick={() => run("off", disablePush)} className={`${btn} border border-slate-300 bg-white text-slate-700`}>
            {tr("Turn off")}
          </button>
        </div>
      )}
      {status === "on" && (
        <div className="rounded-xl bg-slate-50 divide-y divide-slate-200/70">
          <Option title={tr("Daily summary at 7 pm")} checked={opts.daily} disabled={!!busy} onChange={(daily) => change({ daily })} />
          <Option title={tr("Weekly summary on Sundays")} checked={opts.weekly} disabled={!!busy} onChange={(weekly) => change({ weekly })} />
          <div>
            <Option
              title={tr("Quiet hours")}
              text={tr("Only critical reports near you come through.")}
              checked={opts.quiet.on}
              disabled={!!busy}
              onChange={(on) => change({ quiet: { ...opts.quiet, on } })}
            />
            {opts.quiet.on && (
              <div className="flex items-center gap-2 px-3 pb-3 text-[13px]">
                <HourPick label={tr("From")} value={opts.quiet.from} not={opts.quiet.to} disabled={!!busy} onChange={(from) => change({ quiet: { ...opts.quiet, from } })} />
                <HourPick label={tr("To")} value={opts.quiet.to} not={opts.quiet.from} disabled={!!busy} onChange={(to) => change({ quiet: { ...opts.quiet, to } })} />
              </div>
            )}
          </div>
        </div>
      )}
      {status === "on" && watched.length === 0 && <p className="text-xs text-amber-700">{tr("Add an area above to start getting notifications.")}</p>}
      {status === "off" && isIos() && <p className="text-xs text-slate-500">{tr("Needs iOS 16.4 or newer.")}</p>}
      {msg && <p className={`text-xs ${msg.error ? "text-rose-700" : "text-green-700"}`}>{tr(msg.text)}</p>}
    </section>
  );
}

function ItemIcon({ item }) {
  if (item.kind === "weather")
    return (
      <span className="h-10 w-10 shrink-0 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center">
        <CloudRainWind size={20} aria-hidden="true" />
      </span>
    );
  if (item.kind === "update" || item.kind === "correction")
    return (
      <span className={`h-10 w-10 shrink-0 rounded-xl flex items-center justify-center ${item.kind === "correction" ? "bg-amber-100 text-amber-800" : "bg-blue-100 text-blue-700"}`}>
        {item.kind === "correction" ? <Undo2 size={20} aria-hidden="true" /> : <BellRing size={20} aria-hidden="true" />}
      </span>
    );
  if (item.kind === "mine")
    return (
      <span className="h-10 w-10 shrink-0 rounded-xl bg-green-100 text-green-700 flex items-center justify-center">
        <ShieldCheck size={20} aria-hidden="true" />
      </span>
    );
  return (
    <span className="h-10 w-10 shrink-0 rounded-xl text-white flex items-center justify-center" style={{ background: getCategory(item.typeValue).colorHex }}>
      <CategoryIcon typeValue={item.typeValue} size={20} />
    </span>
  );
}

function Item({ item, unread }) {
  return (
    <li>
      <Link to={item.to} className="flex items-start gap-3 px-3.5 py-3 hover:bg-slate-50">
        <ItemIcon item={item} />
        <div className="flex-1 min-w-0">
          <p className={`text-sm ${unread ? "font-bold" : "font-semibold"}`}>{tr(item.title)}</p>
          <p className={`text-xs text-slate-500 ${item.kind === "correction" ? "" : "truncate"}`}>
            {tr(item.detail)} · {item.kind === "weather" ? tr("Today") : timeAgo({ toMillis: () => item.at, toDate: () => new Date(item.at) })}
          </p>
        </div>
        {unread && <span aria-label={tr("Unread")} className="mt-1.5 h-2.5 w-2.5 rounded-full bg-blue-600 shrink-0" />}
      </Link>
    </li>
  );
}

export default function AlertsPage() {
  const { items, isNew, markSeen, watched, setWatched } = useAlerts();
  const [adding, setAdding] = useState(false);
  const [addingRoad, setAddingRoad] = useState(false);
  const [travelling, setTravelling] = useState(false);
  const [safeOpen, setSafeOpen] = useState(false);
  const [params, setParams] = useSearchParams();
  const [settings, setSettings] = useState(false);
  useEffect(() => {
    // Other pages link to /alerts?settings. Cleared first, so coming back here doesn't open it again.
    if (!params.has("settings")) return;
    setParams({}, { replace: true });
    const t = setTimeout(() => setSettings(true), 50);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [push, setPush] = useState(pushStatus);
  const [editing, setEditing] = useState(false);
  // Remember what was new when the page opened, then clear the badge.
  const [newIds] = useState(() => new Set(items.filter(isNew).map((i) => i.id)));
  useEffect(() => {
    markSeen();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length]);

  const fresh = items.filter((i) => newIds.has(i.id));
  const earlier = items.filter((i) => !newIds.has(i.id));

  return (
    <div className="max-w-lg md:max-w-2xl lg:max-w-page mx-auto px-4 lg:px-8 pt-[calc(20px+env(safe-area-inset-top))] lg:pt-8 pb-nav space-y-3.5">
      <TabHeader title={tr("Alerts")} />
      <div className="space-y-3.5 xl:space-y-0 xl:grid xl:grid-cols-[minmax(0,1fr)_340px] xl:gap-7 xl:items-start">
      <div className="space-y-2.5 xl:col-start-2 xl:row-start-1 xl:sticky xl:top-6">
        <button type="button" onClick={() => setSettings(true)} aria-label={tr("Alert settings")} className="w-full min-h-[52px] bg-white border border-slate-200 rounded-2xl pl-3.5 pr-3 py-2 flex items-center gap-3 text-left hover:bg-slate-50">
          <span className="flex-1 min-w-0">
            <span className="block text-[13px] font-semibold truncate">{watched.length ? watched.map((w) => (w.kind === "road" || w.name !== "My area" ? tr(w.name) : tr(w.label).replace(", Lagos", ""))).join(", ") : tr("Add an area")}</span>
            <span className={`block text-xs truncate ${push === "on" ? "text-slate-500" : "text-blue-700 font-semibold"}`}>{push === "on" ? tr("Phone notifications are on") : tr("Phone notifications are off")}</span>
          </span>
          <Settings2 size={19} className="shrink-0 text-slate-500" aria-hidden="true" />
        </button>
        {items.some((i) => i.kind === "report") && (
          <section aria-label={tr("I'm safe")} className="bg-green-50 border border-green-200 rounded-2xl pl-3.5 pr-1.5 py-1.5 flex items-center gap-3">
            <p className="flex-1 min-w-0 text-[13px] font-semibold text-green-900">{tr("Near any of these?")}</p>
            <button type="button" onClick={() => setSafeOpen(true)} className="h-10 px-4 shrink-0 rounded-xl bg-green-600 text-white text-[13px] font-semibold inline-flex items-center gap-1.5">
              <HeartHandshake size={16} aria-hidden="true" />
              {tr("I'm safe")}
            </button>
          </section>
        )}
      </div>
      <div className="space-y-3.5 xl:col-start-1 xl:row-start-1 min-w-0">
      {items.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-[20px] p-6 text-center">
          <ShieldCheck size={32} className="mx-auto mb-2 text-green-500" aria-hidden="true" />
          <p className="font-semibold">{tr("Nothing new")}</p>
          <p className="text-sm text-slate-600">{watched.length ? tr("No urgent reports in the areas you watch.") : tr("Add an area to get alerts for it.")}</p>
        </div>
      )}
      {fresh.length > 0 && (
        <>
          <h2 className="text-base font-bold">{tr("New since your last visit")}</h2>
          <ul className="bg-white border border-slate-200 rounded-[20px] overflow-hidden divide-y divide-slate-100">
            {fresh.map((i) => (
              <Item key={i.id} item={i} unread />
            ))}
          </ul>
        </>
      )}
      {earlier.length > 0 && (
        <>
          <h2 className="text-base font-bold text-slate-600">{tr("Earlier")}</h2>
          <ul className="bg-white border border-slate-200 rounded-[20px] overflow-hidden divide-y divide-slate-100">
            {earlier.map((i) => (
              <Item key={i.id} item={i} />
            ))}
          </ul>
        </>
      )}
      </div>
      </div>
      {settings && (
        <Sheet
          labelledBy="alert-settings-title"
          onClose={() => {
            setSettings(false);
            setEditing(false);
          }}
        >
          <h2 id="alert-settings-title" className="text-xl font-bold pr-8 mb-4">
            {tr("Alert settings")}
          </h2>
          <div className="space-y-6">
            <section aria-label={tr("Watching")} className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">
                  {tr("Watching")}{" "}
                  <HowLink id="watch" className="ml-1.5 text-[13px] text-slate-600">
                    {tr("How this works")}
                  </HowLink>
                </h3>
                {watched.length > 0 && (
                  <button type="button" onClick={() => setEditing((e) => !e)} className="text-[13px] font-semibold text-blue-700">
                    {editing ? tr("Done") : tr("Edit")}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {watched.map((w) => (
                  <span key={w.id} className="h-9 pl-3.5 pr-2 rounded-full bg-blue-50 border border-blue-100 text-[13px] font-semibold text-blue-900 inline-flex items-center gap-1.5">
                    {tr(
                      w.kind === "road" ? "{0}{3}{4}" : "{0} · {1} · {2} km{3}{4}",
                      tr(w.name),
                      tr(w.label).replace(", Lagos", ""),
                      w.radiusKm,
                      editing && (
                        <button
                          type="button"
                          aria-label={tr("Stop watching {0}", tr(w.name))}
                          onClick={() => setWatched(watched.filter((x) => x.id !== w.id))}
                          className="h-6 w-6 rounded-full flex items-center justify-center hover:bg-blue-100"
                        >
                          <X size={14} aria-hidden="true" />
                        </button>
                      ),
                      !editing && <span className="w-1.5" />,
                    )}
                  </span>
                ))}
                {watched.length < MAX_WATCHED && (
                  <button
                    type="button"
                    onClick={() => setAdding(true)}
                    className="h-9 px-3.5 rounded-full border border-dashed border-slate-300 text-[13px] font-semibold text-slate-600 inline-flex items-center gap-1"
                  >
                    <Plus size={14} aria-hidden="true" />
                    {tr("Add area")}
                  </button>
                )}
                {watched.length < MAX_WATCHED && (
                  <button
                    type="button"
                    onClick={() => setAddingRoad(true)}
                    className="h-9 px-3.5 rounded-full border border-dashed border-slate-300 text-[13px] font-semibold text-slate-600 inline-flex items-center gap-1"
                  >
                    <Plus size={14} aria-hidden="true" />
                    {tr("Add road")}
                  </button>
                )}
                {!tripOf(watched) && (
                  <button
                    type="button"
                    onClick={() => setTravelling(true)}
                    className="h-9 px-3.5 rounded-full border border-dashed border-slate-300 text-[13px] font-semibold text-slate-600 inline-flex items-center gap-1"
                  >
                    <Car size={14} aria-hidden="true" />
                    {tr("I'm travelling")}
                  </button>
                )}
              </div>
            </section>
            <PushCard watched={watched} onStatus={setPush} />
          </div>
        </Sheet>
      )}
      {safeOpen && <ImSafeSheet areaLabel={watched[0]?.label} onClose={() => setSafeOpen(false)} />}
      {travelling && <TripSheet onClose={() => setTravelling(false)} />}
      {addingRoad && (
        <AddRoadSheet
          taken={watched.map((w) => w.road)}
          onClose={() => setAddingRoad(false)}
          onAdd={(a) => {
            setWatched([...watched, a]);
            setAddingRoad(false);
          }}
        />
      )}
      {adding && (
        <AddAreaSheet
          taken={watched.map((w) => w.name)}
          onClose={() => setAdding(false)}
          onAdd={(a) => {
            setWatched([...watched, a]);
            setAdding(false);
          }}
        />
      )}
    </div>
  );
}
