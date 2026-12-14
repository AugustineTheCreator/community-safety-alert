import { useEffect, useMemo, useState } from "react";
import { ArrowRight, CircleCheckBig, Clock, List, Loader2, LocateFixed, Map as MapIcon, MapPin, Plus, SearchX, ShieldCheck, Siren, TriangleAlert, Users, X } from "lucide-react";
import { db } from "../firebase";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import { Circle, MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-cluster";
import "react-leaflet-cluster/dist/assets/MarkerCluster.css";
import "react-leaflet-cluster/dist/assets/MarkerCluster.Default.css";
import { Link, useLocation, useNavigate } from "react-router-dom";
import "leaflet/dist/leaflet.css";
import { CATEGORIES, getCategory, getSeverity, hasValidCoords } from "../constants/categories";
import { formatTime, placeLabel } from "../lib/format";
import { sortNewestFirst } from "../lib/reports";
import { confirmCount } from "../lib/community";
import { DEFAULT_PERIOD, PERIODS, inPeriod, periodCutoff } from "../lib/periods";
import { RADII, distanceKm, formatDistance, getMyPosition } from "../lib/geo";
import { LAGOS, clusterIcon, markerIconFor, myLocationIcon } from "../lib/mapIcons";
import { useAuth } from "../auth/authContext";
import { CategoryBadge, IconText, Message, SeverityBadge, StatusBadge } from "./ui";

// Auto-fit map to markers (and the user's position) — only when the set of points
// actually changes, so the map doesn't jump around while someone is panning.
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

const selectClass =
  "w-full sm:w-auto px-3 py-2.5 border border-gray-300 rounded-lg text-sm sm:text-base bg-white focus:outline-none focus:ring-2 focus:ring-blue-500";

export default function ReportsDashboard() {
  const { user } = useAuth();
  const [incidents, setIncidents] = useState([]);
  const [status, setStatus] = useState("loading"); // "loading" | "ready" | "error"
  const [errorMsg, setErrorMsg] = useState("");
  const [activeTab, setActiveTab] = useState("list"); // "list" | "map"
  const [filterType, setFilterType] = useState("All");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("newest"); // "newest" | "urgent" | "nearest"
  const [period, setPeriod] = useState(DEFAULT_PERIOD);
  const [myPos, setMyPos] = useState(null); // { lat, lng } once "Near me" is used
  const [radius, setRadius] = useState("any");
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState("");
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

  const findNearMe = async () => {
    setLocating(true);
    setLocError("");
    try {
      const pos = await getMyPosition();
      setMyPos(pos);
      setSortBy("nearest");
    } catch (err) {
      setLocError(err.message);
    } finally {
      setLocating(false);
    }
  };

  const clearNearMe = () => {
    setMyPos(null);
    setRadius("any");
    if (sortBy === "nearest") setSortBy("newest");
  };

  // Filter + search + distance
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    const maxKm = RADII.find((r) => r.value === radius)?.km ?? null;
    const list = incidents
      .map((inc) => ({
        ...inc,
        distance: myPos && hasValidCoords(inc.coords) ? distanceKm(myPos, inc.coords) : null,
      }))
      .filter((inc) => {
        const byType = filterType === "All" || getCategory(inc.typeValue).value === filterType;
        const bySearch =
          term === "" ||
          inc.description?.toLowerCase().includes(term) ||
          inc.location?.toLowerCase().includes(term) ||
          inc.locationName?.toLowerCase().includes(term) ||
          getCategory(inc.typeValue).label.toLowerCase().includes(term);
        const byDistance = !myPos || maxKm === null || (inc.distance !== null && inc.distance <= maxKm);
        return byType && bySearch && byDistance;
      });
    if (sortBy === "urgent") {
      // Most severe first, then newest (incidents are already newest-first).
      return [...list].sort(
        (a, b) =>
          getSeverity(b.severity).rank - getSeverity(a.severity).rank || confirmCount(b) - confirmCount(a)
      );
    }
    if (sortBy === "nearest" && myPos) {
      // Nearest first; reports without a GPS point go last.
      return [...list].sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
    }
    return list;
  }, [incidents, filterType, search, sortBy, myPos, radius]);

  const mapped = filtered.filter((inc) => hasValidCoords(inc.coords));
  const points = [
    ...mapped.map((inc) => [inc.coords.lat, inc.coords.lng]),
    ...(myPos ? [[myPos.lat, myPos.lng]] : []),
  ];
  const radiusKm = RADII.find((r) => r.value === radius)?.km ?? null;
  const filtersActive =
    filterType !== "All" ||
    search.trim() !== "" ||
    sortBy !== "newest" ||
    period !== DEFAULT_PERIOD ||
    radius !== "any";

  const resetFilters = () => {
    setFilterType("All");
    setSearch("");
    setSortBy("newest");
    setPeriod(DEFAULT_PERIOD);
    setRadius("any");
  };

  return (
    <div className="max-w-6xl mx-auto px-2 sm:px-0 pb-24 relative">
      {/* Submitted banner */}
      {showSubmitted && (
        <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-green-800">
          <p className="text-sm font-medium inline-flex items-start gap-2">
            <CircleCheckBig size={18} className="shrink-0" aria-hidden="true" />
            Your report was submitted and is now visible to the community.
          </p>
          <button
            onClick={() => setShowSubmitted(false)}
            className="text-green-700 hover:text-green-900 text-sm"
            aria-label="Dismiss"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Header + Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <h2 className="text-2xl sm:text-3xl font-bold text-gray-800 inline-flex items-center gap-2">
          <Siren size={28} strokeWidth={2.25} className="text-red-600" aria-hidden="true" />
          Community Incident Reports
        </h2>

        <div className="flex gap-2 bg-gray-200 p-1 rounded-full self-start">
          {["list", "map"].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-4 sm:px-5 py-2 rounded-full text-sm sm:text-base font-medium transition inline-flex items-center gap-2 ${
                activeTab === tab
                  ? "bg-blue-600 text-white shadow-md"
                  : "text-gray-700 hover:bg-gray-300"
              }`}
            >
              {tab === "list" ? <List size={18} aria-hidden="true" /> : <MapIcon size={18} aria-hidden="true" />}
              {tab === "list" ? "List View" : "Map View"}
            </button>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-3 sm:p-4 mb-6 space-y-3">
        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 sm:items-center">
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className={selectClass}
            aria-label="Filter by category"
          >
            <option value="All">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className={selectClass} aria-label="Sort reports">
            <option value="newest">Newest first</option>
            <option value="urgent">Most urgent first</option>
            {myPos && <option value="nearest">Nearest first</option>}
          </select>

          <select value={period} onChange={(e) => setPeriod(e.target.value)} className={selectClass} aria-label="Time period">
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
            className="w-full sm:flex-1 sm:min-w-[200px] px-3 py-2.5 border border-gray-300 rounded-lg text-sm sm:text-base focus:outline-none focus:ring-2 focus:ring-blue-500"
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

        {/* Near me */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 pt-3 border-t border-gray-100">
          {!myPos ? (
            <button
              onClick={findNearMe}
              disabled={locating}
              className="px-4 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-60 self-start inline-flex items-center gap-2"
            >
              {locating ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <LocateFixed size={16} aria-hidden="true" />}
              {locating ? "Finding you…" : "Show reports near me"}
            </button>
          ) : (
            <>
              <span className="text-sm text-gray-700 inline-flex items-center gap-1.5"><LocateFixed size={15} className="text-blue-600" aria-hidden="true" />Distances from your location</span>
              <select value={radius} onChange={(e) => setRadius(e.target.value)} className={selectClass} aria-label="Distance">
                {RADII.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
              <button onClick={clearNearMe} className="text-sm text-blue-700 hover:underline self-start sm:self-auto">
                Stop using my location
              </button>
            </>
          )}
          <span className="text-xs text-gray-400 sm:ml-auto">Your location stays on your device.</span>
        </div>
        {locError && <Message kind="error" onClose={() => setLocError("")}>{locError}</Message>}

        <div className="text-sm text-gray-500">
          {activeTab === "list" ? (
            <>
              Showing <b>{filtered.length}</b> of {incidents.length}
              {myPos && radiusKm !== null && " (reports without a GPS point are hidden by the distance filter)"}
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
          <TriangleAlert size={40} strokeWidth={1.75} className="mx-auto mb-2" aria-hidden="true" />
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
                    <p className="font-medium text-gray-700 break-words"><IconText icon={MapPin}>{placeLabel(inc)}</IconText></p>
                    {inc.locationName && inc.location && inc.location !== inc.locationName && (
                      <p className="text-xs text-gray-500 mt-0.5 break-words">{inc.location}</p>
                    )}
                    <div className="flex items-center justify-between gap-2 mt-2">
                      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold">
                        {confirmCount(inc) > 0 && (
                          <span className="inline-flex items-center gap-1 text-green-700">
                            <Users size={14} aria-hidden="true" />
                            {confirmCount(inc)} confirmed
                          </span>
                        )}
                        {inc.distance !== null && <span className="text-blue-700">{formatDistance(inc.distance)}</span>}
                      </span>
                      <Link to={`/report/${inc.id}`} className="text-sm font-medium text-blue-700 hover:underline inline-flex items-center gap-1">
                        Details & share
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}

          {filtered.length === 0 && (
            <div className="col-span-full text-center py-12 text-gray-500 bg-white rounded-2xl border border-dashed border-gray-300">
              {incidents.length === 0 ? (
                <ShieldCheck size={48} strokeWidth={1.75} className="mx-auto mb-3 text-gray-400" aria-hidden="true" />
              ) : (
                <SearchX size={48} strokeWidth={1.75} className="mx-auto mb-3 text-gray-400" aria-hidden="true" />
              )}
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
                  <p className="text-sm mb-4">
                    {myPos && radiusKm !== null ? `Nothing within ${radiusKm} km of you. Try a wider distance.` : "Try changing filters or search terms"}
                  </p>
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

            {myPos && (
              <>
                <Marker position={[myPos.lat, myPos.lng]} icon={myLocationIcon} zIndexOffset={1000}>
                  <Popup>You are here</Popup>
                </Marker>
                {radiusKm !== null && (
                  <Circle
                    center={[myPos.lat, myPos.lng]}
                    radius={radiusKm * 1000}
                    pathOptions={{ color: "#2563eb", weight: 1, fillOpacity: 0.06 }}
                  />
                )}
              </>
            )}

            {/* Nearby pins group into numbered bubbles when zoomed out; red if any is critical */}
            <MarkerClusterGroup chunkedLoading iconCreateFunction={clusterIcon} showCoverageOnHover={false} maxClusterRadius={50}>
              {mapped.map((inc) => (
                <Marker
                  key={inc.id}
                  position={[inc.coords.lat, inc.coords.lng]}
                  icon={markerIconFor(inc.typeValue, inc.severity)}
                  zIndexOffset={getSeverity(inc.severity).rank * 100}
                  severity={getSeverity(inc.severity).value}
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
                        <IconText icon={MapPin} size={13}>
                          {placeLabel(inc)}
                          {inc.distance !== null && <> · {formatDistance(inc.distance)}</>}
                        </IconText>
                        <br />
                        <IconText icon={Clock} size={13}>{formatTime(inc.createdAt)}</IconText>
                        {confirmCount(inc) > 0 && (
                          <>
                            <br />
                            <IconText icon={Users} size={13}>{confirmCount(inc)} confirmed</IconText>
                          </>
                        )}
                      </div>
                      <Link to={`/report/${inc.id}`} className="mt-2 text-xs font-semibold text-blue-700 inline-flex items-center gap-1">
                        Details & share
                        <ArrowRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </Popup>
                </Marker>
              ))}
            </MarkerClusterGroup>
          </MapContainer>
        </div>
      )}

      {/* Floating Action Button */}
      <button
        onClick={() => navigate("/new")}
        className="fixed bottom-6 right-6 sm:bottom-8 sm:right-8 z-[1000] bg-red-600 text-white w-14 h-14 rounded-full shadow-lg hover:bg-red-700 transition transform hover:scale-105 focus:outline-none focus:ring-4 focus:ring-red-300 inline-flex items-center justify-center"
        aria-label="Report incident"
        title="Report incident"
      >
        <Plus size={28} strokeWidth={2.5} aria-hidden="true" />
      </button>
    </div>
  );
}
