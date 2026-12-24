// Admin → Settings → Seasons: which festive seasons show, when, and a look at each before its time.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/authContext";
import { SEASONS, lagosDay, nextRange, rangeOn } from "../lib/seasonRule";
import { previewSeason, saveSeasonSettings, watchSeasonSettings } from "../lib/seasonSettings";
import { SeasonMini } from "./shell/SeasonArt";

const day = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const btn = "h-9 px-3 rounded-lg border border-gray-300 bg-white text-xs font-semibold hover:bg-gray-50 disabled:opacity-50";

function Dates({ value, saving, onSave, onReset, onCancel }) {
  const [from, setFrom] = useState(value?.from || "");
  const [to, setTo] = useState(value?.to || "");
  const long = from && to && Date.parse(to) - Date.parse(from) > 100 * 864e5;
  const bad = !from || !to || from > to || long;
  const input = "h-9 rounded-lg border border-gray-300 px-2 text-sm";
  return (
    <div className="mt-2 flex flex-wrap items-end gap-2">
      <label className="text-xs text-gray-600">First day<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={`block mt-0.5 ${input}`} /></label>
      <label className="text-xs text-gray-600">Last day<input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={`block mt-0.5 ${input}`} /></label>
      <button type="button" disabled={bad || saving} onClick={() => onSave({ from, to })} className={`${btn} !bg-blue-600 !border-blue-600 text-white`}>Save dates</button>
      {value?.set && <button type="button" disabled={saving} onClick={onReset} className={btn}>Use the usual dates</button>}
      <button type="button" onClick={onCancel} className="h-9 px-2 text-xs font-semibold text-gray-600">Cancel</button>
      {from && to && from > to && <p className="w-full text-xs text-rose-700">The last day is before the first day.</p>}
      {long && <p className="w-full text-xs text-rose-700">A season can be 100 days at most.</p>}
    </div>
  );
}

export default function AdminSeasons({ onNotice }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [s, setS] = useState(null);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(null);
  useEffect(() => watchSeasonSettings(setS), []);
  const today = lagosDay();

  async function save(next, details, text) {
    setSaving(true);
    try {
      await saveSeasonSettings(user, next, details);
      setEditing(null);
      onNotice({ kind: "success", text });
    } catch (err) {
      console.error(err);
      onNotice({ kind: "error", text: "Couldn't change the seasons. Publish the latest Firestore rules first." });
    } finally {
      setSaving(false);
    }
  }
  const rows = s ? SEASONS.map((x) => ({ x, r: nextRange(x, today, s), on: s.enabled && !s.off.includes(x.id) && Boolean(rangeOn(x, today, s)) })).sort((a, b) => (a.r?.from || "9").localeCompare(b.r?.from || "9")) : [];

  return (
    <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 sm:p-5">
      <h3 className="text-sm font-semibold text-gray-700">Seasons</h3>
      <p className="text-xs text-gray-600 mt-0.5 mb-2">Festive periods show by themselves when their dates come: a small look, one card on Home with safety tips, and one phone notification for the big ones. Move the dates when the moon is sighted or a festival day is announced.</p>
      {!s ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : (
        <>
          <label className="flex items-center gap-3 py-2 cursor-pointer">
            <input type="checkbox" className="h-5 w-5 accent-blue-600" checked={s.enabled} disabled={saving} onChange={(e) => save({ ...s, enabled: e.target.checked }, `Seasons ${e.target.checked ? "turned on" : "turned off"}`, `Seasons ${e.target.checked ? "turned on" : "turned off"}.`)} />
            <span className="text-sm font-semibold text-gray-800">{s.enabled ? "Seasons are on" : "All seasons are off"}</span>
          </label>
          <ul className="mt-1 divide-y divide-gray-100 max-h-[440px] overflow-y-auto pr-1">
            {rows.map(({ x, r, on }) => {
              const shown = !s.off.includes(x.id);
              return (
                <li key={x.id} className="py-2.5">
                  <div className="flex items-start gap-3">
                    <input type="checkbox" aria-label={`Show ${x.name}`} className="mt-1 h-5 w-5 accent-blue-600 shrink-0" checked={shown} disabled={saving || !s.enabled} onChange={(e) => save({ ...s, off: e.target.checked ? s.off.filter((i) => i !== x.id) : [...s.off, x.id] }, `${x.name} ${e.target.checked ? "turned on" : "turned off"}`, `${x.name} ${e.target.checked ? "will show" : "won't show"}.`)} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-gray-800 flex flex-wrap items-center gap-1.5">
                        <SeasonMini look={x.look} size={16} />
                        {x.name}
                        {on && <span className="text-[11px] font-semibold rounded-full px-2 py-0.5 bg-green-100 text-green-800">On now</span>}
                      </p>
                      <p className="text-xs text-gray-600">
                        {r ? (r.from === r.to ? day(r.from) : `${day(r.from)} to ${day(r.to)}`) : "No date set"}
                        {r?.set ? ", set by an admin" : x.moon && r ? ", forecast: depends on the moon" : ""}
                        {x.states ? `. Only in ${x.states.join(", ")}` : ""}
                      </p>
                      {x.note && <p className="text-xs text-gray-500">{x.note}</p>}
                      {editing === x.id && (
                        <Dates
                          value={r}
                          saving={saving}
                          onCancel={() => setEditing(null)}
                          onSave={(d) => save({ ...s, dates: { ...s.dates, [x.id]: d } }, `${x.name}: ${d.from} to ${d.to}`, `${x.name} dates saved.`)}
                          onReset={() => save({ ...s, dates: Object.fromEntries(Object.entries(s.dates).filter(([k]) => k !== x.id)) }, `${x.name}: usual dates`, `${x.name} is back on its usual dates.`)}
                        />
                      )}
                    </div>
                    {editing !== x.id && (
                      <div className="flex gap-1.5 shrink-0">
                        <button type="button" className={btn} onClick={() => setEditing(x.id)}>Dates</button>
                        <button
                          type="button"
                          className={btn}
                          onClick={() => {
                            previewSeason(x.id);
                            navigate("/");
                          }}
                        >
                          Preview
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-gray-500">Preview shows a season to you only. Close its card to end the preview.</p>
        </>
      )}
    </section>
  );
}
