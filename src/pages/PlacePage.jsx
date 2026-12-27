// "Check a place": for people deciding where to live or stay. What was reported there over the past year,
// how much we really know, and what to ask before paying for a home.
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Droplets, DoorOpen, MapPin, MessagesSquare, Moon, Phone, Receipt, Route as RoadIcon } from "lucide-react";
import AreaPicker from "../components/AreaPicker";
import { HowLink } from "../components/Explainer";
import PageHeader from "../components/shell/PageHeader";
import Sheet from "../components/shell/Sheet";
import { CardsSkeleton, LoadingNote } from "../components/Skeleton";
import { CategoryIcon, Message } from "../components/ui";
import { getCategory, reportTitle } from "../constants/categories";
import { inArea } from "../lib/area";
import { summarizePlace } from "../lib/placeRule";
import { usePlaceHistory } from "../lib/usePlaceHistory";
import { useAppState } from "../state/appState";
import { tr, trn } from "../i18n";

const card = "bg-white border border-slate-200 rounded-[20px] p-4";
const ASK = [
  { id: "night", icon: Moon, title: "Go there at night too", text: "Look at the lights, how busy the street is, and how you'd get home late." },
  { id: "people", icon: MessagesSquare, title: "Ask people who live there", text: "A shop owner, a bike rider or a guard will tell you more than the agent." },
  { id: "water", icon: Droplets, title: "Look for flood marks", text: "Check walls and fences for water lines, and ask what happens in the rainy season." },
  { id: "way", icon: DoorOpen, title: "Know the ways out", text: "Is there more than one road or gate? Can a fire engine get in?" },
  { id: "help", icon: Phone, title: "Find the nearest help", text: "Save the numbers of the nearest police station, hospital and the estate's security." },
  { id: "pay", icon: Receipt, title: "See it before you pay", text: "Never pay for a place you haven't entered. Meet the owner and get a receipt." },
];
const monthName = (key, style) => new Date(`${key}-15T12:00:00Z`).toLocaleDateString("en-GB", style);

function Months({ months }) {
  const max = Math.max(1, ...months.map((m) => m.count));
  return (
    <div className="flex items-end gap-1.5 h-28" role="img" aria-label={months.map((m) => `${monthName(m.key, { month: "long", year: "numeric" })}: ${m.count}`).join(", ")}>
      {months.map((m) => (
        <div key={m.key} className="flex-1 max-w-[56px] min-w-0 flex flex-col items-center gap-1">
          <span className="text-[11px] tabular-nums text-slate-600">{m.count}</span>
          <div className="w-full rounded-t-md bg-blue-600" style={{ height: `${Math.max(3, (m.count / max) * 72)}px` }} />
          <span className="text-[11px] text-slate-600">{monthName(m.key, { month: "short" })}</span>
        </div>
      ))}
    </div>
  );
}

function Result({ place, s, since }) {
  const from = new Date(Math.max(since, Date.now() - 365 * 864e5)).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  const top = Math.max(1, ...s.kinds.map((k) => k.count));
  return (
    <>
      <section aria-labelledby="place-sum" className={`${card} space-y-3`}>
        <h2 id="place-sum" className="text-base font-bold">
          {s.total ? trn(s.total, "{0} report since {1}", "{0} reports since {1}", from) : tr("Nothing reported since {0}", from)}
        </h2>
        {s.total > 0 && (
          <dl className="grid grid-cols-3 gap-2">
            {s.groups.map((g) => (
              <div key={g.id} className="rounded-xl bg-slate-50 p-2.5 flex flex-col-reverse justify-end">
                <dt className="text-xs text-slate-600 leading-tight">{tr(g.title)}</dt>
                <dd className="text-2xl font-bold tabular-nums">{g.count}</dd>
              </div>
            ))}
          </dl>
        )}
        {(s.early || s.few) && (
          <p className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-[13px] text-amber-950 leading-snug">
            <strong>{tr("This is a small picture.")}</strong> {s.early ? tr("The app has only kept records since {0}.", new Date(since).toLocaleDateString("en-GB", { month: "long", year: "numeric" })) : tr("There are very few reports here.")}{" "}
            {tr("Fewer reports can mean fewer people reporting, not a safer place.")}
          </p>
        )}
        <p className="text-[13px] text-slate-600">
          {tr("From the news and from people using the app, within about {0} km.", place.radiusKm)} <HowLink id="place">{tr("How this works")}</HowLink>
        </p>
      </section>
      {s.total > 0 && (
        <section aria-labelledby="place-kinds" className={card}>
          <h2 id="place-kinds" className="text-base font-bold mb-3">
            {tr("What was reported")}
          </h2>
          <ul className="space-y-2.5">
            {s.kinds.map((k) => {
              const cat = getCategory(k.value);
              return (
                <li key={k.value} className="flex items-center gap-2.5">
                  <span className="h-8 w-8 shrink-0 rounded-lg flex items-center justify-center text-white" style={{ background: cat.colorHex }}>
                    <CategoryIcon typeValue={cat.value} size={16} />
                  </span>
                  <span className="w-32 sm:w-44 shrink-0 text-[13px] font-semibold leading-tight">{tr(cat.short)}</span>
                  <span className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden" aria-hidden="true">
                    <span className="block h-full rounded-full" style={{ width: `${(k.count / top) * 100}%`, background: cat.colorHex }} />
                  </span>
                  <span className="w-7 text-right text-[13px] tabular-nums">{k.count}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
      {s.total > 0 && s.months.length > 1 && (
        <section aria-labelledby="place-months" className={card}>
          <h2 id="place-months" className="text-base font-bold mb-3">
            {tr("Month by month")}
          </h2>
          <Months months={s.months} />
        </section>
      )}
      {s.latest.length > 0 && (
        <section aria-labelledby="place-latest" className={`${card} !p-0 overflow-hidden`}>
          <h2 id="place-latest" className="text-base font-bold px-4 pt-4 pb-2">
            {tr("The latest serious ones")}
          </h2>
          <ul className="divide-y divide-slate-100">
            {s.latest.map((r) => (
              <li key={r.id}>
                <Link to={`/report/${r.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-semibold">{tr(reportTitle(r))}</span>
                    <span className="block text-[13px] text-slate-600 truncate">
                      {new Date(r.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" })} · {r.locationName || r.location}
                    </span>
                  </span>
                  <ChevronRight size={18} className="text-slate-400 shrink-0" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

export default function PlacePage() {
  const { area } = useAppState();
  const [place, setPlace] = useState(() => (area && area.kind !== "road" ? area : null));
  const [picking, setPicking] = useState(false);
  const { reports, since, status } = usePlaceHistory();
  const [now] = useState(() => Date.now());
  const s = useMemo(() => (place && status === "ready" ? summarizePlace(reports.filter((r) => inArea(r, place)), { now, since }) : null), [place, reports, since, status, now]);
  const choose = (a) => {
    setPlace(a);
    setPicking(false);
  };
  return (
    <div className="max-w-lg md:max-w-2xl lg:max-w-page mx-auto px-4 lg:px-8 pt-[calc(16px+env(safe-area-inset-top))] lg:pt-8 pb-12 space-y-4">
      <PageHeader title={tr("Check a place")} subtitle={tr("Before you move, rent or send someone there")} />
      <div className="space-y-4 xl:space-y-0 xl:grid xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-6 xl:items-start">
        <div className="space-y-4 min-w-0">
          {place ? (
            <button type="button" onClick={() => setPicking(true)} className={`${card} w-full flex items-center gap-3 text-left hover:bg-slate-50`}>
              <MapPin size={22} className="text-blue-600 shrink-0" aria-hidden="true" />
              <span className="flex-1 min-w-0 text-lg font-bold leading-tight">{tr(place.label)}</span>
              <span className="text-sm font-semibold text-blue-700 shrink-0">{tr("Change")}</span>
            </button>
          ) : (
            <section className={card}>
              <h2 className="text-base font-bold mb-3">{tr("Which place?")}</h2>
              <AreaPicker onChoose={choose} submitLabel={tr("Check this place")} />
            </section>
          )}
          {place && status === "loading" && (
            <>
              <LoadingNote />
              <CardsSkeleton cards={3} />
            </>
          )}
          {place && status === "error" && <Message kind="error">{tr("Couldn't load reports. Check your connection.")}</Message>}
          {s && <Result place={place} s={s} since={since} />}
        </div>
        <div className="space-y-4">
          <section aria-labelledby="ask-title" className={card}>
            <h2 id="ask-title" className="text-base font-bold">
              {tr("Before you pay for a home")}
            </h2>
            <ul className="mt-3 space-y-3.5">
              {ASK.map((x) => (
                <li key={x.id} className="flex gap-3">
                  <x.icon size={20} className="mt-px shrink-0 text-blue-700" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-semibold">{tr(x.title)}</span>
                    <span className="block text-[13px] text-slate-600 leading-snug">{tr(x.text)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <Link to="/roads" className={`${card} flex items-center gap-3 hover:bg-slate-50`}>
            <RoadIcon size={20} className="text-amber-700 shrink-0" aria-hidden="true" />
            <span className="flex-1 text-sm font-semibold">{tr("Check the roads you'd travel on")}</span>
            <ChevronRight size={18} className="text-slate-400" aria-hidden="true" />
          </Link>
        </div>
      </div>
      {picking && (
        <Sheet title={tr("Which place?")} onClose={() => setPicking(false)}>
          <h2 className="text-lg font-bold mb-4 pr-10">{tr("Which place?")}</h2>
          <AreaPicker onChoose={choose} submitLabel={tr("Check this place")} />
        </Sheet>
      )}
    </div>
  );
}
