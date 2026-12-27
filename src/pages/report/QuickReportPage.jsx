// Quick report for emergencies: tap what's happening, the GPS point is attached, send.
// Open to guests too (1 per day, shown as "Unverified guest"), then they're asked to sign in.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, MapPin, Phone } from "lucide-react";
import { useAuth } from "../../auth/authContext";
import { useAppState } from "../../state/appState";
import { getCategory } from "../../constants/categories";
import { EXACT_M, getMyPosition } from "../../lib/geo";
import { metres, reverseGeocode } from "../../lib/geocode";
import { locationReady } from "../../lib/reportDraft";
import { MissingLocationError, RateLimitError, submitReport, waitText } from "../../lib/submitReport";
import CategoryGrid, { MISSING, MissingNext } from "../../components/report/CategoryGrid";
import SeverityChips from "../../components/report/SeverityChips";
import LocationPicker from "../../components/report/LocationPicker";
import StepHeader from "../../components/report/StepHeader";
import { Message } from "../../components/ui";
import { useSuspension } from "../../lib/useSuspension";
import { tr } from "../../i18n";
import { firstProblem } from "../../lib/moderationRules";

export default function QuickReportPage() {
  const { user, isGuest } = useAuth();
  const { area, openSignIn } = useAppState();
  const navigate = useNavigate();
  const [typeValue, setTypeValue] = useState("");
  const [severity, setSeverity] = useState("high");
  const [loc, setLoc] = useState({ coords: null, location: "", locationName: "", source: null });
  const [locState, setLocState] = useState("finding"); // finding | found | failed | editing
  const [detail, setDetail] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const suspension = useSuspension(user?.uid);

  // Find the person straight away; address lookup follows the admin switch.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const pos = await getMyPosition({ precise: true });
        if (cancelled) return;
        setLoc({ coords: { lat: pos.lat, lng: pos.lng }, location: "", locationName: "", source: "gps", accuracy: pos.accuracy, last: Boolean(pos.last) });
        setLocState("found");
        try {
          const r = await reverseGeocode(pos.lat, pos.lng, { accuracy: pos.accuracy });
          if (!cancelled)
            setLoc({
              coords: { lat: pos.lat, lng: pos.lng },
              location: r.address.slice(0, 300),
              locationName: r.locationName,
              area: r.area || null,
              source: "gps",
              accuracy: pos.accuracy,
              addressSource: r.provider,
              last: Boolean(pos.last),
            });
        } catch {
          if (!cancelled) setLocState("editing"); // needs a place name
        }
      } catch {
        if (!cancelled) setLocState("failed");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const choose = (v) => {
    setTypeValue(v);
    if (v !== MISSING) setSeverity(getCategory(v).defaultSeverity);
  };

  async function send() {
    if (!user) return;
    const problem = firstProblem(detail);
    if (problem) return setError(tr(problem));
    setSending(true);
    setError("");
    try {
      const id = await submitReport(user, { typeValue, severity, description: detail, location: loc.location, locationName: loc.locationName, area: loc.area, coords: loc.coords }, { quick: true });
      navigate(`/sent/${id}`, { replace: true, state: { guest: isGuest, place: loc.locationName || loc.location } });
    } catch (err) {
      console.error("Quick report failed:", err);
      if (err instanceof RateLimitError && err.guest) setError(tr("Guests can send one quick report a day. Sign in to report again now, or try {0}.", waitText(err.secondsLeft)));
      else if (err instanceof RateLimitError) setError(tr("Please wait a moment: one report per minute. Try {0}.", waitText(err.secondsLeft)));
      else if (err instanceof MissingLocationError) setError(tr("We need the place on the map to send this."));
      else setError(tr("Couldn't send the report. Check your connection and try again."));
      setSending(false);
    }
  }

  const missing = typeValue === MISSING; // it has its own form
  const ready = typeValue && locationReady(loc) && !sending;

  if (suspension) {
    return (
      <div className="max-w-lg md:max-w-2xl mx-auto px-4 pt-[calc(20px+env(safe-area-inset-top))] pb-10 space-y-4">
        <StepHeader title={tr("Quick report")} onBack={() => navigate("/")} />
        <Message kind="error">
          {tr("Your account is suspended, so you can't send reports right now.{0} If someone is in danger, call 112.", suspension.reason ? tr(" Reason: {0}", suspension.reason) : "")}
        </Message>
        <a href="tel:112" className="w-full h-14 rounded-[18px] bg-red-600 text-white text-base font-bold flex items-center justify-center">
          {tr("Call 112")}
        </a>
      </div>
    );
  }

  return (
    <div className="max-w-lg md:max-w-2xl mx-auto px-4 pt-[calc(20px+env(safe-area-inset-top))] pb-[calc(150px+env(safe-area-inset-bottom))] space-y-4">
      <StepHeader title={tr("Quick report")} onBack={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/"))} />
      <p className="-mt-2 text-sm text-slate-600">{tr("Tap what's happening. Your location is attached.")}</p>
      <CategoryGrid value={typeValue} onChange={choose} columns={3} disabled={sending} />
      {missing && <MissingNext text={detail} />}
      {typeValue && !missing && <SeverityChips value={severity} onChange={setSeverity} disabled={sending} />}
      {locState === "finding" && (
        <div className="bg-white border border-slate-200 rounded-2xl px-3.5 py-3 text-sm text-slate-600 inline-flex items-center gap-2 w-full">
          <Loader2 size={16} className="animate-spin" aria-hidden="true" />
          {tr("Finding your location… this can take a few seconds indoors.")}
        </div>
      )}
      {locState === "found" && (
        <div className="bg-white border border-green-200 rounded-2xl px-3.5 py-3 flex items-center gap-3">
          <span className="h-9 w-9 rounded-xl bg-green-50 text-green-700 flex items-center justify-center shrink-0">
            <MapPin size={18} aria-hidden="true" />
          </span>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold">{loc.last ? tr("Your last known location") : loc.accuracy > EXACT_M ? tr("Only roughly here, within about {0}", metres(loc.accuracy)) : tr("Location found")}</p>
            <p className="text-xs text-slate-500">{loc.accuracy > EXACT_M ? tr("Tap Change and put the pin on the exact spot, if you can.") : loc.locationName ? tr("{0} · GPS", loc.locationName) : tr("Looking up the address…")}</p>
          </div>
          <button type="button" onClick={() => setLocState("editing")} className="text-[13px] font-semibold text-blue-700">
            {tr("Change")}
          </button>
        </div>
      )}
      {(locState === "failed" || locState === "editing") && (
        <div className="space-y-2">
          {locState === "failed" && <Message kind="info">{tr("We couldn't get your GPS position. Search for the place or pick it on the map: a report needs its location.")}</Message>}
          <LocationPicker value={loc} onChange={setLoc} near={area} />
        </div>
      )}
      <div>
        <label htmlFor="quick-detail" className="block text-sm font-semibold mb-1.5">
          {tr("Add a detail {0}", <span className="font-normal text-slate-500">{tr("(optional)")}</span>)}
        </label>
        <input
          id="quick-detail"
          value={detail}
          maxLength={300}
          onChange={(e) => setDetail(e.target.value)}
          placeholder={tr("e.g. two people hurt, road blocked")}
          className="w-full h-12 rounded-2xl border border-slate-300 bg-white px-3.5 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>
      {isGuest && (
        <p className="text-xs text-slate-500">
          {tr("You're not signed in, so this is sent as an {0} report (one a day).", <b>{tr("unverified guest")}</b>)}{" "}
          <button type="button" onClick={() => openSignIn("report", "/new")} className="font-semibold text-blue-700">
            {tr("Sign in instead")}
          </button>
        </p>
      )}
      {error && (
        <Message kind="error" onClose={() => setError("")}>
          {tr(error)}
        </Message>
      )}
      <div className="fixed-layer fixed inset-x-0 lg:left-[264px] bottom-0 z-[800] glass border-x-0 border-b-0 px-4 pt-3 pb-[calc(14px+env(safe-area-inset-bottom))]">
        <div className="max-w-lg md:max-w-2xl mx-auto space-y-2">
          {!missing && (
            <button
              type="button"
              disabled={!ready}
              onClick={send}
              className="w-full h-14 rounded-[18px] bg-red-600 text-white text-base font-bold flex items-center justify-center gap-2 hover:bg-red-700 disabled:opacity-50"
            >
              {sending && <Loader2 size={20} className="animate-spin" aria-hidden="true" />}
              {sending ? tr("Sending…") : tr("Send report now")}
            </button>
          )}
          <a href="tel:112" className="flex items-center justify-center gap-1.5 text-[13px] font-semibold text-red-700">
            <Phone size={14} aria-hidden="true" />
            {tr("Life in danger? Call 112 first.")}
          </a>
        </div>
      </div>
    </div>
  );
}
