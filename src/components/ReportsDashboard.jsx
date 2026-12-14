import { createElement, useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { db } from "../firebase";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import { Link, useLocation, useNavigate } from "react-router-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { CATEGORIES, getCategory, getSeverity, hasValidCoords } from "../constants/categories";
import { formatTime, placeLabel } from "../lib/format";
import { sortNewestFirst } from "../lib/reports";
import { DEFAULT_PERIOD, PERIODS, inPeriod, periodCutoff } from "../lib/periods";
import { useAuth } from "../auth/authContext";
import { CategoryBadge, SeverityBadge, StatusBadge } from "./ui";

const LAGOS = [6.5244, 3.3792];

// Auto-fit map to markers — only when the set of points actually changes,
// so the map doesn't jump around while someone is panning.
function FitBounds({ points }) {
  const map = useMap();
  const key = points.map((p) => p.join(",")).join("|");
  useEffect(() => {
    if (points.length === 1) {
      map.setView(points[0], 14);
    } else if (points.length > 1) {
      map.fitBounds(points, { padding: [50, 50] });
    } else {
      map.setView(LAGOS, 10); // Lagos fallback
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

// Leaflet pins need plain HTML, so each category icon is rendered to an SVG string once,
// when this file loads (outside any React render), using the React DOM already in the bundle.
const svgCache = {};
function iconSvg(category, size) {
  const key = `${category.value}-${size}`;
  if (!svgCache[key]) {
    const el = document.createElement("div");
    const root = createRoot(el);
    flushSync(() => root.render(createElement(category.icon, { size, color: "white", strokeWidth: 2.25 })));
    svgCache[key] = el.innerHTML;
    root.unmount();
  }
  return svgCache[key];
}
CATEGORIES.forEach((c) => {
  iconSvg(c, 20);
  iconSvg(c, 23);
});

// Map pin with the category's icon, created once per category + severity.
// Critical reports get a bigger pin with a red pulsing ring; High gets an orange ring.
const iconCache = {};
function markerIconFor(typeValue, severity) {
  const meta = getCategory(typeValue);
  const sev = getSeverity(severity);
  const key = `${meta.value}-${sev.value}`;
  if (!iconCache[key]) {
    const size = sev.value === "critical" ? 46 : 40;
    const ring =
      sev.value === "critical" ? "box-shadow:0 0 0 4px #dc2626,0 6px 18px rgba(0,0,0,.3);" :
      sev.value === "high" ? "box-shadow:0 0 0 3px #f97316,0 6px 18px rgba(0,0,0,.25);" :
      "box-shadow:0 6px 18px rgba(0,0,0,.25);";
    const svg = iconSvg(meta, sev.value === "critical" ? 23 : 20);
    iconCache[key] = new L.DivIcon({
      className: `custom-marker${sev.value === "critical" ? " marker-critical" : ""}`,
      html: `<div style="background:${meta.colorHex};border-radius:50%;border:3px solid white;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;${ring}">${svg}</div>`,
      iconSize: [size, size],
      iconAnchor: [size / 2, size / 2],
      popupAnchor: [0, -size / 2],
    });
  }
  return iconCache[key];
}

export default function ReportsDashboard() {
  const { user } = useAuth();
  const [incidents, setIncidents] = useState([]);
  const [status, setStatus] = useState("loading"); // "loading" | "ready" | "error"
  const [errorMsg, setErrorMsg] = useState("");
  const [activeTab, setActiveTab] = useState("list"); // "list" | "map"
  const [filterType, setFilterType] = useState("All");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("newest"); // "newest" | "urgent"
  const [period, setPeriod] = useState(DEFAULT_PERIOD);
  const navigate = useNavigate();
  const location = useLocation();
  const [showSubmitted, setShowSubmitted] = useState(
    Boolean(location.state?.submitted)
  );

  // Clear the "submitted" flag so a refresh doesn't show the banner again
  useEffect(() => {
    if (location.state?.submitted) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate]);

  // Live Firestore sync — only reports moderators haven't hidden, within the chosen period.
  // The period filter needs a composite index (hidden + createdAt). If that index is
  // missing, fall back to loading all visible reports and filtering in the browser.
  useEffect(() => {
    const cutoff = periodCutoff(period);
    const base = collection(db, "incidents");
    const toList = (snap) =>
      sortNewestFirst(
        snap.docs
          .map((d) => ({
            id: d.id,
            // "estimate" shows a time immediately for a report that was just submitted
            ...d.data({ serverTimestamps: "estimate" }),
          }))
          .filter((r) => inPeriod(r, cutoff))
      );
    let unsub = () => {};
    const listen = (q, isFallback) => {
      unsub = onSnapshot(
        q,
        (snap) => {
          setIncidents(toList(snap));
          setStatus("ready");
          setErrorMsg("");
        },
        (err) => {
          if (!isFallback && err.code === "failed-precondition") {
            console.warn("Missing Firestore index — loading without the date filter. Create it here:", err.message);
            listen(query(base, where("hidden", "==", false)), true);
            return;
          }
          onError(err);
        }
      );
    };
    const onError = (err) => {
      console.error("Firestore listener error:", err);
      setStatus("error");
      setErrorMsg(
        err.code === "permission-denied"
          ? "Reports can't be loaded right now because the database refused access. Please try again later."
          : "Reports can't be loaded right now. Check your connection and try again."
      );
    };
    setStatus("loading");
    listen(
      cutoff
        ? query(base, where("hidden", "==", false), where("createdAt", ">=", cutoff))
        : query(base, where("hidden", "==", false)),
      false
    );
    return () => unsub();
  }, [period]);

  // Filter + search
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const list = incidents.filter((inc) => {
      const byType = filterType === "All" || getCategory(inc.typeValue).value === filterType;
      const bySearch =
        term === "" ||
        inc.description?.toLowerCase().includes(term) ||
        inc.location?.toLowerCase().includes(term) ||
        inc.locationName?.toLowerCase().includes(term) ||
        getCategory(inc.typeValue).label.toLowerCase().includes(term);
      return byType && bySearch;
    });
    // "urgent": most severe first, then newest. Incidents are already newest-first.
    return sortBy === "urgent"
      ? [...list].sort((a, b) => getSeverity(b.severity).rank - getSeverity(a.severity).rank)
      : list;
  }, [incidents, filterType, search, sortBy]);

  const mapped = filtered.filter((inc) => hasValidCoords(inc.coords));
  const points = mapped.map((inc) => [inc.coords.lat, inc.coords.lng]);
  const filtersActive =
    filterType !== "All" || search.trim() !== "" || sortBy !== "newest" || period !== DEFAULT_PERIOD;

  const resetFilters = () => {
    setFilterType("All");
    setSearch("");
    setSortBy("newest");
    setPeriod(DEFAULT_PERIOD);
  };

  return (
    <div className="max-w-6xl mx-auto px-2 sm:px-0 pb-24 relative">
      {/* Submitted banner */}
      {showSubmitted && (
        <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-green-800">
          <p className="text-sm font-medium">
            ✅ Your report was submitted and is now visible to the community.
          </p>
          <button
            onClick={() => setShowSubmitted(false)}
            className="text-green-700 hover:text-green-900 text-sm"
            aria-label="Dismiss"
          >
            ✕
          </button>
        </div>
      )}

      {/* Header + Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <h2 className="text-2xl sm:text-3xl font-bold text-gray-800">
          🚨 Community Incident Reports
        </h2>

        <div className="flex gap-2 bg-gray-200 p-1 rounded-full self-start">
          {["list", "map"].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 sm:px-5 py-2 rounded-full text-sm sm:text-base font-medium transition ${
                activeTab === tab
                  ? "bg-blue-600 text-white shadow-md"
                  : "text-gray-700 hover:bg-gray-300"
              }`}
            >
              {tab === "list" ? "📋 List View" : "🗺️ Map View"}
            </button>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-3 sm:p-4 mb-6">
        <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="w-full sm:w-auto px-3 py-2.5 border border-gray-300 rounded-lg text-sm sm:text-base bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-label="Filter by category"
          >
            <option value="All">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="w-full sm:w-auto px-3 py-2.5 border border-gray-300 rounded-lg text-sm sm:text-base bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-label="Sort reports"
          >
            <option value="newest">Newest first</option>
            <option value="urgent">Most urgent first</option>
          </select>

          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="w-full sm:w-auto px-3 py-2.5 border border-gray-300 rounded-lg text-sm sm:text-base bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-label="Time period"
          >
            {PERIODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>

          <input
            type="search"
            placeholder="Search description or location…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full sm:flex-1 px-3 py-2.5 border border-gray-300 rounded-lg text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-blue-500"
            aria-label="Search reports"
          />

          <button
            onClick={resetFilters}
            disabled={!filtersActive}
            className="px-4 py-2.5 rounded-lg border border-gray-300 text-sm font-medium hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Reset
          </button>
        </div>

        <div className="mt-3 text-sm text-gray-500">
          {activeTab === "list" ? (
            <>
              Showing <b>{filtered.length}</b> of {incidents.length}
            </>
          ) : (
            <>
              <b>{mapped.length}</b> of {filtered.length} shown on the map
              {filtered.length > mapped.length && " (reports with a typed address have no GPS point)"}
            </>
          )}
        </div>
      </div>

      {/* Loading / error states */}
      {status === "loading" && (
        <div className="grid gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 animate-pulse">
              <div className="h-5 w-28 bg-gray-200 rounded-full mb-4" />
              <div className="h-4 w-full bg-gray-200 rounded mb-2" />
              <div className="h-4 w-2/3 bg-gray-200 rounded mb-4" />
              <div className="h-3 w-1/2 bg-gray-200 rounded" />
            </div>
          ))}
        </div>
      )}

      {status === "error" && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-6 text-center text-red-800">
          <div className="text-4xl mb-2">⚠️</div>
          <p className="font-semibold">Couldn't load reports</p>
          <p className="text-sm mt-1">{errorMsg}</p>
        </div>
      )}

      {/* LIST VIEW (cards only, mobile-first) */}
      {status === "ready" && activeTab === "list" && (
        <div className="grid gap-4 sm:gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((inc) => {
            const meta = getCategory(inc.typeValue);
            const isMine = Boolean(user && inc.userId && inc.userId === user.uid);
            return (
              <article
                key={inc.id}
                className="bg-white rounded-2xl shadow-sm hover:shadow-lg transition border border-gray-100 overflow-hidden flex flex-col"
              >
                <div className="h-1.5" style={{ background: meta.colorHex }} />
                <div className="p-4 sm:p-5 flex flex-col gap-3 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <CategoryBadge typeValue={inc.typeValue} />
                    <time className="text-xs text-gray-500 text-right">
                      {formatTime(inc.createdAt)}
                    </time>
                  </div>

                  {(inc.status && inc.status !== "unverified") || inc.editedAt || isMine || getSeverity(inc.severity).rank >= 3 ? (
                    <div className="flex flex-wrap items-center gap-2 -mt-1">
                      <SeverityBadge severity={inc.severity} />
                      <StatusBadge status={inc.status} />
                      {inc.editedAt && <span className="text-xs text-gray-400">edited</span>}
                      {isMine && (
                        <Link to="/account" className="text-xs font-medium text-blue-700 hover:underline">
                          Your report · Manage
                        </Link>
                      )}
                    </div>
                  ) : null}

                  <p className="text-gray-800 font-medium leading-snug break-words">
                    {inc.description || "No description"}
                  </p>

                  <div className="mt-auto pt-3 border-t border-gray-100 text-sm text-gray-600">
                    <p className="font-medium text-gray-700 break-words">📍 {placeLabel(inc)}</p>
                    {inc.locationName && inc.location && inc.location !== inc.locationName && (
                      <p className="text-xs text-gray-500 mt-0.5 break-words">{inc.location}</p>
                    )}
                  </div>
                </div>
              </article>
            );
          })}

          {filtered.length === 0 && (
            <div className="col-span-full text-center py-12 text-gray-500 bg-white rounded-2xl border border-dashed border-gray-300">
              <div className="text-5xl mb-3">{incidents.length === 0 ? "🛡️" : "🔍"}</div>
              {incidents.length === 0 ? (
                <>
                  <p className="text-lg font-medium text-gray-700">
                    {period === "all" ? "No incidents reported yet" : `No incidents in the ${PERIODS.find((p) => p.value === period).label.toLowerCase()}`}
                  </p>
                  <p className="text-sm mb-4">When someone reports an incident, it will appear here instantly.</p>
                  {period !== "all" && (
                    <button
                      onClick={() => setPeriod("all")}
                      className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-medium hover:bg-gray-50"
                    >
                      Show all time
                    </button>
                  )}
                </>
              ) : (
                <>
                  <p className="text-lg font-medium text-gray-700">No incidents found</p>
                  <p className="text-sm mb-4">Try changing filters or search terms</p>
                  <button
                    onClick={resetFilters}
                    className="px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700"
                  >
                    Reset filters
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {/* MAP VIEW */}
      {status === "ready" && activeTab === "map" && (
        <div className="h-[65vh] min-h-[360px] sm:h-[600px] w-full bg-white rounded-2xl shadow-lg overflow-hidden border border-gray-100">
          <MapContainer center={LAGOS} zoom={10} scrollWheelZoom className="h-full w-full">
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />

            <FitBounds points={points} />

            {mapped.map((inc) => (
              <Marker
                key={inc.id}
                position={[inc.coords.lat, inc.coords.lng]}
                icon={markerIconFor(inc.typeValue, inc.severity)}
                zIndexOffset={getSeverity(inc.severity).rank * 100}
              >
                <Popup>
                  <div className="text-sm max-w-[220px]">
                    <div className="flex flex-wrap gap-1">
                      <CategoryBadge typeValue={inc.typeValue} />
                      <SeverityBadge severity={inc.severity} />
                      <StatusBadge status={inc.status} />
                    </div>
                    <div className="mt-2 font-medium text-gray-800">{inc.description}</div>
                    <div className="text-xs text-gray-600 mt-1">
                      📍 {placeLabel(inc)} <br />
                      🕒 {formatTime(inc.createdAt)}
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      )}

      {/* Floating Action Button */}
      <button
        onClick={() => navigate("/")}
        className="fixed bottom-6 right-6 sm:bottom-8 sm:right-8 z-[1000] bg-red-600 text-white w-14 h-14 rounded-full shadow-lg hover:bg-red-700 transition transform hover:scale-105 focus:outline-none focus:ring-4 focus:ring-red-300 text-2xl"
        aria-label="Report incident"
        title="Report incident"
      >
        ＋
      </button>
    </div>
  );
}
