// Step "Where is it happening?". A report always needs a map point:
//   1. GPS ("Use my current location"), 2. a search suggestion, or 3. a pin dropped on the map.
// The address lookup and the search follow the admin switch (OpenStreetMap / Google / Off).
// If no address can be found for the point, the person names the place themselves.
import { useEffect, useRef, useState } from "react";
import { History, Loader2, LocateFixed, MapPin, MapPinned, Pencil, RotateCw, Search, X } from "lucide-react";
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { EXACT_M, LOCATION_ROUGH, PIN_M, distanceKm, lastFix, locate } from "../../lib/geo";
import { timeAgo } from "../../lib/format";
import { metres, reverseGeocode } from "../../lib/geocode";
import { giveName } from "../../lib/placeShared";
import { SEARCH_PAUSE_MS, searchPlaces } from "../../lib/placeSearch";
import { LAGOS, pickPinIcon } from "../../lib/mapIcons";
import { MAX_LOCATION } from "../../lib/reports";
import { isIos } from "../../lib/push";
import { Message } from "../ui";
import { tr } from "../../i18n";

// How to let the browser have the exact location: the usual reason for a rough one.
function MakeExact() {
  return (
    <p className="mt-1.5">
      <strong>{tr("To make it exact:")}</strong>{" "}
      {isIos()
        ? tr("open Settings, then Privacy & Security, Location Services, Safari Websites (or your browser), and turn on Precise Location. Then try again.")
        : tr("open your phone's Settings, then Apps, your browser, Permissions, Location, and turn on “Use precise location”. Turn on Wi-Fi too. Then try again.")}
    </p>
  );
}

// roughM: how unsure the point is. The map zooms out so the whole circle shows.
function FollowPoint({ point, roughM = 0 }) {
  const map = useMap();
  const key = point ? `${point.lat.toFixed(5)},${point.lng.toFixed(5)},${roughM > EXACT_M ? roughM : 0}` : "";
  useEffect(() => {
    if (point) map.setView([point.lat, point.lng], roughM > 500 ? 14 : roughM > EXACT_M ? 15 : Math.max(map.getZoom(), 16), { animate: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return null;
}

function TapToMove({ onMove }) {
  useMapEvents({ click: (e) => onMove({ lat: e.latlng.lat, lng: e.latlng.lng }) });
  return null;
}

// value: { coords, location, locationName, source } ; onChange(next)
export default function LocationPicker({ value, onChange, near }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [provider, setProvider] = useState(null);
  const [searching, setSearching] = useState(false);
  const [noAnswer, setNoAnswer] = useState(false); // the search service didn't answer
  const [again, setAgain] = useState(0);
  const [middleOf, setMiddleOf] = useState(""); // a whole town was picked: the pin is only its middle
  const [aboutIt, setAboutIt] = useState(""); // a street we only know roughly was picked
  const [naming, setNaming] = useState(null); // the person is correcting the place's name
  const [locating, setLocating] = useState(false);
  const [looking, setLooking] = useState(false);
  const [showMap, setShowMap] = useState(Boolean(value.coords));
  const [error, setError] = useState("");
  const [slow, setSlow] = useState(false); // GPS is taking a while (not an error yet)
  const [accuracy, setAccuracy] = useState(null); // metres, for the GPS fix shown
  const [improving, setImproving] = useState(false); // still watching for a better fix
  const [rough, setRough] = useState(false); // only a rough guess (not used) so far
  const lookupId = useRef(0);
  const stopGps = useRef(null);
  const valueRef = useRef(value);
  valueRef.current = value;
  useEffect(() => () => stopGps.current?.(), []);

  // Search as you type, after a short pause.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setResults([]);
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    setNoAnswer(false);
    const timer = setTimeout(async () => {
      try {
        const { provider: p, results: r, failed } = await searchPlaces(q, value.coords || near);
        if (cancelled) return;
        setProvider(p);
        setResults(r);
        setNoAnswer(failed);
      } catch (err) {
        console.warn("Place search failed:", err);
        if (cancelled) return;
        setResults([]);
        setNoAnswer(true);
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, SEARCH_PAUSE_MS[provider] || SEARCH_PAUSE_MS.osm);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, again]);

  // Look up an address for a point (GPS or dragged pin). Keeps the point either way.
  // off: how far off a GPS point can be, in metres.
  async function setPoint(coords, source, off = 0) {
    const id = ++lookupId.current;
    setNaming(null);
    setMiddleOf("");
    setAboutIt("");
    onChange({ coords, location: "", locationName: "", area: null, source, accuracy: off, addressSource: null });
    setShowMap(true);
    setLooking(true);
    try {
      const r = await reverseGeocode(coords.lat, coords.lng, { accuracy: off });
      if (id !== lookupId.current) return;
      onChange({ coords, location: r.address.slice(0, MAX_LOCATION), locationName: r.locationName, area: r.area || null, source, accuracy: off, addressSource: r.provider, broad: r.broad || null });
    } catch {
      // Off, or no address found: the person names the place.
    } finally {
      if (id === lookupId.current) setLooking(false);
    }
  }

  // Stop following GPS once the person places the pin themselves.
  function stopFollowing() {
    stopGps.current?.();
    stopGps.current = null;
    setImproving(false);
    setLocating(false);
    setSlow(false);
    setRough(false);
  }

  // GPS: the first fix goes on the map straight away; better fixes move the pin while it's
  // still following (and look the address up again only if the pin moved more than 80 m).
  function startGps() {
    stopFollowing();
    setError("");
    setLocating(true);
    setAccuracy(null);
    let shown = null;
    const slowTimer = setTimeout(() => setSlow(true), 7000);
    setImproving(true);
    stopGps.current = locate({
      maxMs: 45000,
      goodM: 25,
      maxAgeMs: 20 * 1000,
      onFix: (fix) => {
        clearTimeout(slowTimer);
        setSlow(false);
        setLocating(false);
        // Too rough to be a place: say so, and keep trying for a real fix.
        if (fix.accuracy > PIN_M) {
          if (!shown) setRough(true);
          return;
        }
        setRough(false);
        setAccuracy(fix.accuracy);
        const pt = { lat: fix.lat, lng: fix.lng };
        if (!shown) {
          setQuery("");
          setResults([]);
          setPoint(pt, "gps", fix.accuracy);
        } else if (distanceKm(shown, pt) > 0.08 || (shown.off > EXACT_M && fix.accuracy <= EXACT_M)) setPoint(pt, "gps", fix.accuracy);
        else onChange({ ...valueRef.current, coords: pt, accuracy: fix.accuracy });
        shown = { ...pt, off: fix.accuracy };
        if (fix.accuracy <= 25) setImproving(false);
      },
      onFail: (message) => {
        clearTimeout(slowTimer);
        setSlow(false);
        setLocating(false);
        setImproving(false);
        setRough(false);
        if (!shown) setError(tr("{0} You can search for the place or pick it on the map instead.", message));
      },
    });
    // locate() stops itself after 45 s; show that we're done improving then.
    setTimeout(() => {
      setImproving(false);
      setRough(false);
    }, 45000);
  }

  function takeLast(fix) {
    stopFollowing();
    setError("");
    setAccuracy(fix.accuracy || null);
    setPoint({ lat: fix.lat, lng: fix.lng }, "gps", fix.accuracy || 0);
  }

  const recent = slow || error || rough ? lastFix(undefined, PIN_M) : null;
  const unsure = value.source === "gps" && value.coords && value.accuracy > EXACT_M ? value.accuracy : 0;

  function choose(r) {
    stopFollowing();
    lookupId.current++;
    setLooking(false);
    setNaming(null);
    setMiddleOf(r.wide ? r.title : "");
    setAboutIt(r.about ? r.title : "");
    setQuery("");
    setResults([]);
    setShowMap(true);
    onChange({ coords: { lat: r.lat, lng: r.lng }, location: r.address.slice(0, MAX_LOCATION), locationName: r.locationName, area: r.area || null, source: "search", addressSource: provider });
  }

  function pickOnMap() {
    stopFollowing();
    setQuery("");
    setResults([]);
    setShowMap(true);
    if (!value.coords) {
      const start = near ? { lat: near.lat, lng: near.lng } : { lat: LAGOS[0], lng: LAGOS[1] };
      setPoint(start, "map");
    }
  }

  // The map had the wrong street, or none: what the person says goes on the report, and the pin stays.
  function saveName() {
    const name = naming.trim().replace(/\s+/g, " ");
    if (name.length < 3) return;
    const rest = value.broad?.address || value.location.split(",").slice(1).map((x) => x.trim()).filter(Boolean).join(", ");
    const town = value.broad?.name || rest.split(",")[0] || "";
    const has = (x) => x && name.toLowerCase().includes(x.toLowerCase());
    onChange({ ...value, location: [name, has(rest) ? "" : rest].filter(Boolean).join(", ").slice(0, MAX_LOCATION), locationName: [name, has(town.split(",")[0]) ? "" : town].filter(Boolean).join(", "), addressSource: "person" });
    setNaming(null);
    // A rough point would put the name on the wrong street.
    const a = value.area || {};
    if (value.coords && !(accuracy > EXACT_M)) giveName(name, value.coords, [a.hood, a.lga, a.state].filter(Boolean).join(", "));
  }

  const sourceLabel =
    {
      gps: accuracy ? `GPS · about ${accuracy < 1000 ? `${accuracy} m` : `${(accuracy / 1000).toFixed(1)} km`}${improving ? " · getting more exact…" : ""}` : "GPS",
      search: "from search",
      map: "pin set",
    }[value.source] || "";
  const center = value.coords ? [value.coords.lat, value.coords.lng] : near ? [near.lat, near.lng] : LAGOS;

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={startGps}
        disabled={locating}
        className="w-full h-[52px] rounded-2xl bg-blue-600 text-white font-semibold flex items-center justify-center gap-2 hover:bg-blue-700 disabled:opacity-60"
      >
        {locating ? <Loader2 size={19} className="animate-spin" aria-hidden="true" /> : <LocateFixed size={19} aria-hidden="true" />}
        {locating ? tr("Finding you…") : tr("Use my current location")}
      </button>
      {slow && !error && (
        <div className="rounded-2xl border border-blue-200 bg-blue-50 px-3.5 py-3 text-[13px] text-blue-900" role="status">
          <p className="font-semibold">{tr("Still looking for you…")}</p>
          <p className="mt-0.5">{tr("This can take a while indoors. Keep this open, or search or pick the place below while we keep trying.")}</p>
        </div>
      )}
      {rough && !error && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[13px] text-amber-900" role="status">
          <p className="font-semibold">{tr("We couldn't pinpoint you")}</p>
          <p className="mt-0.5">
            {tr(LOCATION_ROUGH)} {tr("Search for the place or pick it on the map instead. We'll keep trying in the background.")}
          </p>
          <MakeExact />
        </div>
      )}
      {error && (
        <Message kind="error" onClose={() => setError("")}>
          {tr(error)}
        </Message>
      )}
      {recent && (
        <button type="button" onClick={() => takeLast(recent)} className="w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-3 flex items-center gap-3 text-left hover:bg-slate-50">
          <History size={18} className="text-blue-600 shrink-0" aria-hidden="true" />
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{tr("Use where you were {0}", timeAgo({ toMillis: () => recent.at }).toLowerCase())}</span>
            <span className="block text-xs text-slate-500">{tr("Your phone's last known location. Adjust the pin if you've moved.")}</span>
          </span>
        </button>
      )}
      <div>
        <label htmlFor="place-search" className="block text-sm font-semibold mb-1.5">
          {tr("Or search for a place")}
        </label>
        <div className="relative">
          <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
          <input
            id="place-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr("Street, landmark, bus stop…")}
            autoComplete="off"
            role="combobox"
            aria-expanded={query.trim().length >= 3}
            aria-controls="place-results"
            className="w-full h-[50px] rounded-2xl border border-slate-300 bg-white pl-10 pr-10 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label={tr("Clear search")}
              className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 flex items-center justify-center text-slate-400"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        {query.trim().length >= 3 && (
          <ul id="place-results" role="listbox" className="mt-1.5 bg-white border border-slate-200 rounded-2xl overflow-hidden divide-y divide-slate-100 shadow-sm">
            {searching && results.length === 0 && <li className="px-3.5 py-3 text-sm text-slate-500">{tr("Searching…")}</li>}
            {provider === "off" && <li className="px-3.5 py-3 text-sm text-slate-600">{tr("Place search is switched off right now. Use your location or pick on the map.")}</li>}
            {!searching && noAnswer && (
              <li>
                <button type="button" onClick={() => setAgain((n) => n + 1)} className="w-full text-left px-3.5 py-3 flex gap-2.5 hover:bg-slate-50">
                  <RotateCw size={18} className="text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    <span className="block text-sm font-semibold">{tr("The place search isn't answering")}</span>
                    <span className="block text-xs text-slate-500">{tr("Tap to try again, or pick the spot on the map.")}</span>
                  </span>
                </button>
              </li>
            )}
            {!searching && !noAnswer && provider !== "off" && results.length === 0 && <li className="px-3.5 py-3 text-sm text-slate-500">{tr("No places found. Try a nearby landmark, or pick on the map.")}</li>}
            {results.map((r) => (
              <li key={r.id} role="option" aria-selected="false">
                <button type="button" onClick={() => choose(r)} className="w-full text-left px-3.5 py-2.5 flex gap-2.5 hover:bg-slate-50">
                  <MapPin size={18} className="text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold truncate">{tr(r.title)}</span>
                    {r.detail && <span className="block text-xs text-slate-500 truncate">{tr(r.detail)}</span>}
                    {r.about && <span className="block text-xs text-amber-800">{tr("Only roughly here")}</span>}
                  </span>
                </button>
              </li>
            ))}
            <li>
              <button type="button" onClick={pickOnMap} className="w-full text-left px-3.5 py-2.5 flex gap-2.5 hover:bg-slate-50">
                <MapPinned size={18} className="text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  <span className="block text-sm font-semibold text-blue-700">{tr("Can't find it? Pick on the map")}</span>
                  <span className="block text-xs text-slate-500">{tr("Drag the pin to the exact spot")}</span>
                </span>
              </button>
            </li>
          </ul>
        )}
        {!showMap && query.trim().length < 3 && (
          <button type="button" onClick={pickOnMap} className="mt-2 text-sm font-semibold text-blue-700 inline-flex items-center gap-1.5">
            <MapPinned size={16} aria-hidden="true" />
            {tr("Pick on the map instead")}
          </button>
        )}
      </div>
      {showMap && (
        <div className="space-y-2">
          <div className="relative h-[220px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
            <MapContainer center={center} zoom={16} scrollWheelZoom={false} className="h-full w-full" attributionControl>
              <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
              <FollowPoint point={value.coords} roughM={unsure} />
              {unsure > 0 && <Circle center={center} radius={unsure} pathOptions={{ color: "#b45309", weight: 2, dashArray: "6 6", fillOpacity: 0.12 }} />}
              <TapToMove
                onMove={(c) => {
                  stopFollowing();
                  setPoint(c, "map");
                }}
              />
              {value.coords && (
                <Marker
                  position={[value.coords.lat, value.coords.lng]}
                  icon={pickPinIcon}
                  draggable
                  eventHandlers={{
                    dragend: (e) => {
                      stopFollowing();
                      setPoint({ lat: e.target.getLatLng().lat, lng: e.target.getLatLng().lng }, "map");
                    },
                  }}
                />
              )}
            </MapContainer>
            <span className="absolute left-1/2 -translate-x-1/2 top-2 z-[500] glass rounded-full px-3 py-1 text-xs font-semibold pointer-events-none">
              {tr("Drag the pin or tap the map to adjust")}
            </span>
          </div>
          {middleOf && (
            <p role="status" className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[13px] text-amber-950">
              {tr("This is only the middle of {0}. Drag the pin to the exact spot.", tr(middleOf))}
            </p>
          )}
          {aboutIt && (
            <p role="status" className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[13px] text-amber-950">
              {tr("We only know roughly where {0} is. Drag the pin to the exact spot.", aboutIt)}
            </p>
          )}
          {unsure > 0 && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[13px] text-amber-950" role="status">
              <p className="font-semibold">{tr("Your phone only knows roughly where you are, within about {0}.", metres(unsure))}</p>
              <p className="mt-0.5">{tr("You're somewhere inside the circle. Drag the pin to the exact spot.")}</p>
              <MakeExact />
            </div>
          )}
          {value.coords && (
            <div className="bg-white border border-slate-200 rounded-2xl px-3.5 py-3">
              {looking ? (
                <p className="text-sm text-slate-500 inline-flex items-center gap-2">
                  <Loader2 size={15} className="animate-spin" aria-hidden="true" /> {tr("Finding the address…")}
                </p>
              ) : naming !== null ? (
                <div>
                  <label htmlFor="place-rename" className="block text-sm font-semibold mb-1">
                    {tr("What do people call this place?")}
                  </label>
                  <input
                    id="place-rename"
                    value={naming}
                    maxLength={100}
                    autoFocus
                    autoComplete="off"
                    onChange={(e) => setNaming(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter") return;
                      e.preventDefault(); // the picker can sit inside a page's own form
                      saveName();
                    }}
                    placeholder={tr("Street, landmark, bus stop…")}
                    className="w-full h-11 rounded-xl border border-slate-300 px-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <p className="mt-1.5 text-xs text-slate-500">{tr("If other people give this spot the same name, everyone will see it, without the house number.")}</p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button type="button" onClick={() => setNaming(null)} className="h-11 rounded-xl border border-slate-300 text-sm font-semibold">
                      {tr("Cancel")}
                    </button>
                    <button type="button" onClick={saveName} disabled={naming.trim().length < 3} className="h-11 rounded-xl bg-blue-600 text-white text-sm font-semibold disabled:opacity-60">
                      {tr("Save")}
                    </button>
                  </div>
                </div>
              ) : value.location && value.locationName ? (
                <>
                  <p className="text-sm font-semibold">{value.locationName}</p>
                  <p className="text-xs text-slate-500">
                    {value.location} · {sourceLabel}
                  </p>
                  <button type="button" onClick={() => setNaming("")} className="mt-1 min-h-9 text-[13px] font-semibold text-blue-700 inline-flex items-center gap-1.5">
                    <Pencil size={14} aria-hidden="true" />
                    {tr("Wrong street or name? Correct it")}
                  </button>
                </>
              ) : (
                <>
                  <label htmlFor="place-name" className="block text-sm font-semibold mb-1">
                    {tr("Name the place {0}", <span className="text-red-600">*</span>)}
                  </label>
                  <p className="text-xs text-slate-500 mb-1.5">{tr("We couldn't find an address for this pin. Add a street, landmark or bus stop.")}</p>
                  <input
                    id="place-name"
                    value={value.location}
                    maxLength={MAX_LOCATION}
                    onChange={(e) => onChange({ ...value, location: e.target.value, locationName: "" })}
                    placeholder={tr("e.g. Ikeja Along bus stop")}
                    className="w-full h-11 rounded-xl border border-slate-300 px-3 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </>
              )}
              {(provider === "osm" || value.addressSource === "osm") && (
                <p className="mt-1 text-[11px] text-slate-400">
                  {tr(
                    "Place data © {0}",
                    <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">
                      {tr("OpenStreetMap contributors")}
                    </a>,
                  )}
                  , Overture Maps
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
