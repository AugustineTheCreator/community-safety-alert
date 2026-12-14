import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Eye,
  MapPin,
  Megaphone,
  Phone,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Siren,
  UserCheck,
  Users,
} from "lucide-react";
import { getCategory, getSeverity, getStatus } from "../constants/categories";
import { distanceFromArea, getSavedArea, hasBeenWelcomed, inArea, markWelcomed, saveArea } from "../lib/area";
import { confirmCount } from "../lib/community";
import { formatDistance } from "../lib/geo";
import { placeLabel, timeAgo } from "../lib/format";
import { useVisibleReports } from "../lib/useVisibleReports";
import AreaPicker from "./AreaPicker";
import InstallPrompt from "./InstallPrompt";
import { CategoryIcon, SeverityBadge } from "./ui";

const DAY_MS = 24 * 60 * 60 * 1000;
const isLagos = (area) => !!area && (area.label.includes("Lagos") || area.keys?.includes("Lagos"));

function EmergencyButtons({ area, compact = false }) {
  return (
    <div className={`flex flex-wrap gap-2 ${compact ? "" : "justify-center"}`}>
      <a
        href="tel:112"
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-600 text-white font-semibold hover:bg-red-700"
      >
        <Phone size={17} aria-hidden="true" />
        Call 112
      </a>
      {(!area || isLagos(area)) && (
        <a
          href="tel:767"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-200 bg-white text-red-700 font-semibold hover:bg-red-50"
        >
          <Phone size={17} aria-hidden="true" />
          Lagos: 767
        </a>
      )}
    </div>
  );
}

// First visit: what the app is, emergency numbers, and choosing an area.
function Welcome({ onDone }) {
  const points = [
    { icon: Eye, title: "See what's happening near you", text: "Live reports from people in your community." },
    { icon: Megaphone, title: "Report in under a minute", text: "No sign-up needed. Add a location so others can find it." },
    { icon: UserCheck, title: "Confirm what others report", text: "Help the community know which reports are real." },
  ];
  return (
    <div className="max-w-md mx-auto px-2 py-4 space-y-6">
      <div className="text-center space-y-3">
        <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg">
          <ShieldAlert size={34} strokeWidth={2} aria-hidden="true" />
        </span>
        <h2 className="text-2xl sm:text-3xl font-bold text-gray-900">Stay informed. Stay safe.</h2>
        <p className="text-gray-600">Community Safety Alert shows safety incidents around you, reported by people nearby.</p>
      </div>

      <ul className="space-y-3">
        {points.map((p) => (
          <li key={p.title} className="flex gap-3 items-start bg-white rounded-xl border border-gray-100 p-3 shadow-sm">
            <span className="shrink-0 h-10 w-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center">
              <p.icon size={20} aria-hidden="true" />
            </span>
            <div>
              <p className="font-semibold text-gray-800">{p.title}</p>
              <p className="text-sm text-gray-600">{p.text}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className="rounded-xl border border-red-100 bg-red-50 p-4 text-center space-y-3">
        <p className="text-sm font-medium text-red-900">Life in danger? Call emergency services first.</p>
        <EmergencyButtons />
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 space-y-4">
        <div>
          <h3 className="text-lg font-bold text-gray-900">Choose your area</h3>
          <p className="text-sm text-gray-600">We'll show you what's happening there first. You can change it any time.</p>
        </div>
        <AreaPicker onChoose={onDone} submitLabel="Continue" />
      </div>

      <button type="button" onClick={() => onDone(null)} className="block mx-auto text-sm text-gray-500 underline hover:text-gray-700">
        Skip for now
      </button>
    </div>
  );
}

function ReportRow({ report, area }) {
  const meta = getCategory(report.typeValue);
  const dist = distanceFromArea(report, area);
  const n = confirmCount(report);
  return (
    <li>
      <Link to={`/report/${report.id}`} className="flex gap-3 p-3 sm:p-4 hover:bg-gray-50 transition">
        <span
          className="shrink-0 h-10 w-10 rounded-full flex items-center justify-center text-white"
          style={{ background: meta.colorHex }}
        >
          <CategoryIcon typeValue={meta.value} size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <p className="text-sm font-semibold text-gray-800 truncate">{meta.label}</p>
            <SeverityBadge severity={report.severity} />
          </div>
          <p className="text-sm text-gray-700 line-clamp-2 break-words">{report.description}</p>
          <p className="text-xs text-gray-500 mt-1 flex flex-wrap gap-x-2 gap-y-0.5">
            <span className="inline-flex items-center gap-1 min-w-0">
              <MapPin size={12} aria-hidden="true" className="shrink-0" />
              <span className="truncate max-w-[14rem]">{placeLabel(report)}</span>
            </span>
            <span>{timeAgo(report.createdAt)}</span>
            {dist !== null && <span>{formatDistance(dist)}</span>}
            {n > 0 && (
              <span className="inline-flex items-center gap-1 text-green-700 font-medium">
                <Users size={12} aria-hidden="true" />
                {n} confirmed
              </span>
            )}
          </p>
        </div>
      </Link>
    </li>
  );
}

function Home({ area, onChangeArea }) {
  const { reports, status } = useVisibleReports(7);
  const [picking, setPicking] = useState(false);

  const local = useMemo(() => reports.filter((r) => inArea(r, area)), [reports, area]);
  const urgent = useMemo(
    () =>
      local.filter(
        (r) =>
          getSeverity(r.severity).rank >= 3 &&
          !["resolved", "false"].includes(getStatus(r.status).value) &&
          (r.createdAt?.toMillis ? r.createdAt.toMillis() : Date.now()) >= Date.now() - DAY_MS
      ),
    [local]
  );
  const latest = local.slice(0, 6);

  const choose = (a) => {
    onChangeArea(a);
    setPicking(false);
  };

  return (
    <div className="max-w-2xl mx-auto px-1 sm:px-0 space-y-4 pb-24">
      {/* Area */}
      <section className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
        {area ? (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-gray-500">Your area</p>
              <p className="text-lg font-bold text-gray-900 truncate inline-flex items-center gap-1.5">
                <MapPin size={18} className="text-blue-600 shrink-0" aria-hidden="true" />
                {area.label}
              </p>
              <p className="text-xs text-gray-500">Within {area.radiusKm} km</p>
            </div>
            <button
              type="button"
              onClick={() => setPicking((p) => !p)}
              className="shrink-0 px-3 py-2 rounded-lg border border-gray-300 text-sm font-medium hover:bg-gray-50"
            >
              {picking ? "Cancel" : "Change"}
            </button>
          </div>
        ) : (
          !picking && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm text-gray-700">Choose your area to see what's happening near you.</p>
              <button
                type="button"
                onClick={() => setPicking(true)}
                className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
              >
                Choose area
              </button>
            </div>
          )
        )}
        {picking && (
          <div className={area ? "mt-4 pt-4 border-t border-gray-100" : ""}>
            <AreaPicker onChoose={choose} />
            {!area && (
              <button type="button" onClick={() => setPicking(false)} className="mt-3 text-sm text-gray-500 underline">
                Cancel
              </button>
            )}
          </div>
        )}
      </section>

      {/* Status banner */}
      {status === "ready" &&
        (urgent.length > 0 ? (
          <section className="rounded-2xl bg-red-600 text-white p-4 flex items-start gap-3 shadow-sm" role="status">
            <Siren size={26} className="shrink-0" aria-hidden="true" />
            <div>
              <p className="font-bold">
                {urgent.length} urgent report{urgent.length === 1 ? "" : "s"} {area ? "near you" : "reported"} in the last 24 hours
              </p>
              <p className="text-sm text-white/90">Take care, and check the details before you travel.</p>
            </div>
          </section>
        ) : (
          <section className="rounded-2xl bg-green-50 border border-green-200 text-green-900 p-4 flex items-center gap-3" role="status">
            <ShieldCheck size={24} className="shrink-0 text-green-600" aria-hidden="true" />
            <p className="font-semibold">No urgent reports {area ? "near you" : ""} in the last 24 hours</p>
          </section>
        ))}

      {/* Actions */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Link
          to="/new"
          className="inline-flex items-center justify-center gap-2 px-4 py-4 rounded-2xl bg-blue-600 text-white text-lg font-bold shadow-sm hover:bg-blue-700"
        >
          <Plus size={22} strokeWidth={2.5} aria-hidden="true" />
          Report an incident
        </Link>
        <div className="flex items-center justify-center rounded-2xl bg-white border border-gray-100 shadow-sm p-3">
          <EmergencyButtons area={area} compact />
        </div>
      </section>

      <InstallPrompt />

      {/* Latest */}
      <section className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-4 pt-4 pb-2">
          <h2 className="font-bold text-gray-900">{area ? "Latest near you" : "Latest reports"}</h2>
          <span className="text-xs text-gray-500">Past 7 days</span>
        </div>
        {status === "loading" && <p className="px-4 pb-4 text-sm text-gray-500">Loading reports…</p>}
        {status === "error" && <p className="px-4 pb-4 text-sm text-red-700">Reports can't be loaded right now. Check your connection.</p>}
        {status === "ready" && latest.length === 0 && (
          <div className="px-4 pb-6 pt-2 text-center text-gray-500">
            <ShieldCheck size={40} strokeWidth={1.75} className="mx-auto mb-2 text-gray-300" aria-hidden="true" />
            <p className="text-sm">Nothing reported {area ? "in your area" : ""} in the past week.</p>
          </div>
        )}
        {latest.length > 0 && (
          <ul className="divide-y divide-gray-100">
            {latest.map((r) => (
              <ReportRow key={r.id} report={r} area={area} />
            ))}
          </ul>
        )}
        <Link
          to="/dashboard"
          className="flex items-center justify-center gap-1.5 px-4 py-3 border-t border-gray-100 text-sm font-semibold text-blue-700 hover:bg-blue-50"
        >
          See all reports on the map
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </section>
    </div>
  );
}

// "/" — welcome screen on the first visit, then the "near you" home screen.
export default function HomePage() {
  const [welcomed, setWelcomed] = useState(hasBeenWelcomed);
  const [area, setArea] = useState(getSavedArea);

  const changeArea = (a) => {
    saveArea(a);
    setArea(a);
  };

  if (!welcomed) {
    return (
      <Welcome
        onDone={(a) => {
          if (a) changeArea(a);
          markWelcomed();
          setWelcomed(true);
        }}
      />
    );
  }
  return <Home area={area} onChangeArea={changeArea} />;
}
