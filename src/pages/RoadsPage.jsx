// Roads: which major roads had crashes, kidnappings or attacks in the past 30 days, and one road's page.
import { useMemo, useState } from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { Car, ChevronRight, Route as RoadIcon, Share2, TriangleAlert } from "lucide-react";
import { useAlerts } from "../lib/alertsContext";
import { useAuth } from "../auth/authContext";
import { dangerOn, isDangerous, rankRoads } from "../lib/dangerRule";
import { adviceText, countText, dayText, roadUrl, spotText } from "../lib/dangerText";
import { ROADS, roadById } from "../lib/roadRule";
import { logShare, shareOrCopy } from "../lib/share";
import { tripOf } from "../lib/trip";
import { useVisibleReports } from "../lib/useVisibleReports";
import RoadDanger from "../components/RoadDanger";
import { ReportList } from "../components/ReportRow";
import TripSheet from "../components/TripSheet";
import PageHeader from "../components/shell/PageHeader";
import { ListSkeleton } from "../components/Skeleton";
import { Message } from "../components/ui";
import { tr } from "../i18n";

const shell = "max-w-lg md:max-w-2xl lg:max-w-4xl mx-auto px-4 lg:px-8 pt-[calc(16px+env(safe-area-inset-top))] lg:pt-8 pb-12 space-y-4";
const btn = "h-12 px-5 rounded-2xl text-[15px] font-semibold inline-flex items-center justify-center gap-2";
const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ");
const none = { total: 0, week: 0, kinds: [], spot: null, reports: [], serious: false };

function Row({ road, d, onOpen }) {
  const warn = isDangerous(d);
  const Icon = warn ? TriangleAlert : RoadIcon;
  return (
    <button type="button" onClick={() => onOpen(road.id)} className="w-full text-left flex items-center gap-3 px-3.5 py-3 hover:bg-slate-50">
      <span className={`h-11 w-11 shrink-0 rounded-xl flex items-center justify-center ${!warn ? "bg-slate-100 text-slate-500" : d.serious ? "bg-red-50 text-red-700" : "bg-amber-50 text-amber-700"}`}>
        <Icon size={21} aria-hidden="true" />
      </span>
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-semibold leading-snug">{road.name}</span>
        <span className={`block text-[13px] ${!warn ? "text-slate-600" : d.serious ? "text-red-700 font-semibold" : "text-amber-800 font-semibold"}`}>
          {d.total ? countText(d) : tr("Nothing serious reported")}
          {d.spot ? ` · ${spotText(d)}` : ""}
        </span>
      </span>
      <ChevronRight size={18} className="text-slate-400 shrink-0" aria-hidden="true" />
    </button>
  );
}

const RULES = [
  { text: "It happened in the past 30 days. If the news didn't give a day, we use the day it was published, and only for fresh news." },
  { text: "It names this road, or it was in a town on the road and involved traffic or travellers." },
  { text: "It's a crash, kidnapping, robbery, attack, tanker fire or flood." },
  { text: "It came from the news, or someone checked or confirmed it. Reports marked false don't count." },
  { text: "The same incident told twice counts once. Old cases, arrests and court stories don't count." },
];
function HowCounted() {
  return (
    <details className="bg-white border border-slate-200 rounded-[20px] px-4 py-3 text-[13px] text-slate-600">
      <summary className="font-semibold text-slate-800 cursor-pointer">{tr("What counts here")}</summary>
      <ul className="mt-2 space-y-1.5 list-disc pl-5 leading-relaxed">
        {RULES.map((r) => (
          <li key={r.text}>{tr(r.text)}</li>
        ))}
      </ul>
    </details>
  );
}

function OneRoad({ road, reports, status, now }) {
  const { user } = useAuth();
  const { watched } = useAlerts();
  const [travel, setTravel] = useState(false);
  const [note, setNote] = useState("");
  const d = useMemo(() => dangerOn(reports, road, now), [reports, road, now]);
  const onIt = tripOf(watched)?.road === road.id;
  async function share() {
    const text = [`🛣️ ${road.name}`, d.total ? tr("Past 30 days: {0}.", countText(d)) : "", d.spot ? `${spotText(d)}.` : "", isDangerous(d) ? adviceText(d) : tr("Check a road before you travel, free:")].filter(Boolean).join("\n");
    const r = await shareOrCopy(text, roadUrl(road.id));
    if (r === "shared" || r === "copied") logShare(user, r === "shared" ? "phone" : "copy");
    setNote(r === "copied" ? tr("Copied. Paste it anywhere.") : r === "failed" ? tr("Couldn't share. Please try again.") : "");
  }
  return (
    <div className={shell}>
      <PageHeader title={tr("Road")} back="/roads" />
      <div>
        <h2 className="text-xl font-bold leading-tight">{road.name}</h2>
        <p className="text-[13px] text-slate-600">{road.states.filter((s) => s !== "FCT").join(", ")}</p>
      </div>
      {status === "loading" ? <ListSkeleton rows={3} text={tr("Loading…")} /> : status === "ready" && <RoadDanger road={road} d={d} />}
      {status === "error" && <Message kind="error">{tr("Couldn't load reports. Check your connection.")}</Message>}
      <div className="grid grid-cols-2 gap-2.5 sm:flex">
        <button type="button" disabled={onIt} onClick={() => setTravel(true)} className={`${btn} bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60`}>
          <Car size={18} aria-hidden="true" />
          {onIt ? tr("You're on it") : tr("I'm travelling")}
        </button>
        <button type="button" disabled={status !== "ready"} onClick={share} className={`${btn} border border-slate-300 bg-white`}>
          <Share2 size={17} aria-hidden="true" />
          {tr("Share")}
        </button>
      </div>
      {note && (
        <Message kind="success" onClose={() => setNote("")}>
          {note}
        </Message>
      )}
      {d.reports.length > 0 && (
        <section aria-labelledby="road-list" className="space-y-2">
          <h3 id="road-list" className="text-base font-bold">
            {tr("What happened")}
          </h3>
          <ReportList reports={d.reports.slice(0, 20)} area={null} when={dayText} />
        </section>
      )}
      <HowCounted />
      {travel && <TripSheet start={road} onClose={() => setTravel(false)} />}
    </div>
  );
}

export default function RoadsPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { reports, status } = useVisibleReports(30);
  const [now] = useState(() => Date.now());
  const [q, setQ] = useState("");
  const ranked = useMemo(() => (id ? [] : rankRoads(reports, now)), [id, reports, now]);
  if (id) {
    const road = roadById(id);
    return road ? <OneRoad key={id} road={road} reports={reports} status={status} now={now} /> : <Navigate to="/roads" replace />;
  }
  const words = norm(q).trim().split(" ");
  const found = (r) => words.every((w) => norm(`${r.name} ${r.pairs.join(" ")} ${r.towns.join(" ")} ${r.states.join(" ")}`).includes(w));
  const care = ranked.filter((x) => isDangerous(x.d) && found(x.road));
  const have = new Set(care.map((x) => x.road.id));
  const byId = new Map(ranked.map((x) => [x.road.id, x.d]));
  const rest = ROADS.filter((r) => !have.has(r.id) && found(r))
    .map((road) => ({ road, d: byId.get(road.id) || none }))
    .sort((a, b) => b.d.total - a.d.total);
  const open = (r) => navigate(`/roads/${r}`);
  const box = "bg-white border border-slate-200 rounded-[20px] overflow-hidden divide-y divide-slate-100";
  return (
    <div className={shell}>
      <PageHeader title={tr("Roads")} subtitle={tr("What happened in the past 30 days")} />
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder={tr("Search a road or a town on it")}
        aria-label={tr("Search a road or a town on it")}
        className="w-full h-12 rounded-2xl border border-slate-300 bg-white px-3.5 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
      {status === "loading" && <ListSkeleton rows={5} text={tr("Loading…")} />}
      {status === "error" && <Message kind="error">{tr("Couldn't load reports. Check your connection.")}</Message>}
      {status === "ready" && (
        <>
          {[[care, "Take care on these", "care"], [rest, "Other major roads", "rest"]].map(([list, title, key]) =>
            list.length ? (
              <section key={key} aria-label={tr(title)} className="space-y-2">
                <h2 className="text-base font-bold">{tr(title)}</h2>
                <div className={box}>
                  {list.map((x) => (
                    <Row key={x.road.id} {...x} onOpen={open} />
                  ))}
                </div>
              </section>
            ) : null
          )}
          {!care.length && !rest.length && <p className="py-4 text-sm text-slate-600">{tr("No major road matches. Try a town on it.")}</p>}
          <HowCounted />
          <p className="text-xs text-slate-500">{tr("Reports don't show everything, so stay careful on every road.")}</p>
        </>
      )}
    </div>
  );
}
