// Full report: 1. what happened → 2. where → 3. describe and send. Members only.
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Loader2, ShieldAlert } from "lucide-react";
import WhenPicker from "../../components/report/WhenPicker";
import { timeProblem } from "../../lib/happened";
import { useAuth } from "../../auth/authContext";
import { useAppState } from "../../state/appState";
import { getCategory, getSeverity } from "../../constants/categories";
import { MAX_DESCRIPTION } from "../../lib/reports";
import { MissingLocationError, RateLimitError, submitReport, waitText } from "../../lib/submitReport";
import { clearDraft, getDraft, locationReady, setDraft } from "../../lib/reportDraft";
import CategoryGrid, { CategoryHelp, MISSING, MissingNext } from "../../components/report/CategoryGrid";
import SeverityChips from "../../components/report/SeverityChips";
import LocationPicker from "../../components/report/LocationPicker";
import StepHeader from "../../components/report/StepHeader";
import { SignInOptions } from "../../components/shell/SignInSheet";
import { Message } from "../../components/ui";
import { useSuspension } from "../../lib/useSuspension";
import { HowLink } from "../../components/Explainer";
import { tr } from "../../i18n";
import { firstProblem } from "../../lib/moderationRules";
import { PageSkeleton } from "../../components/Skeleton";

// "My son hasn't come home since morning": that belongs in the missing person form.
const looksMissing = (s) => /\bmissing\b|\blost (child|boy|girl)\b|\b(not|n[o']t|never|hasn'?t|haven'?t)\b.{0,20}\b(come|came|return\w*|been)\b.{0,12}\b(home|back|seen)\b/i.test(s);
const STEPS = ["what", "where", "details"];

function BottomAction({ children }) {
  return (
    <div className="fixed-layer fixed inset-x-0 lg:left-[264px] bottom-0 z-[800] glass border-x-0 border-b-0 px-4 pt-3 pb-[calc(14px+env(safe-area-inset-bottom))]">
      <div className="max-w-lg md:max-w-2xl mx-auto">{children}</div>
    </div>
  );
}

const primary = "w-full h-14 rounded-[18px] text-white text-base font-bold flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed";

function Toggle({ checked, onChange, label, hint }) {
  return (
    <label className="flex items-start gap-3 bg-white border border-slate-200 rounded-2xl px-3.5 py-3 cursor-pointer">
      <span className="flex-1">
        <span className="block text-sm font-semibold">{tr(label)}</span>
        {hint && <span className="block text-xs text-slate-500 mt-0.5">{tr(hint)}</span>}
      </span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="sr-only peer" />
      <span
        aria-hidden="true"
        className="mt-0.5 h-7 w-12 shrink-0 rounded-full bg-slate-300 peer-checked:bg-blue-600 relative transition after:absolute after:top-0.5 after:left-0.5 after:h-6 after:w-6 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500"
      />
    </label>
  );
}

export default function ReportFlow() {
  const { user, isGuest, ready } = useAuth();
  const { area } = useAppState();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [draft, setLocal] = useState(getDraft);
  const [missing, setMissing] = useState(false); // "Missing person" tapped: it has its own form
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const suspension = useSuspension(user?.uid);

  const update = (next) => setLocal(setDraft(next));
  let step = STEPS.includes(params.get("step")) ? params.get("step") : "what";
  // Opened a later step directly (e.g. after a refresh): start where the draft allows.
  if (step !== "what" && !draft.typeValue) step = "what";
  if (step === "details" && !locationReady(draft.location)) step = draft.typeValue ? "where" : "what";

  const go = (s) => setParams(s === "what" ? {} : { step: s });
  // Opened directly (nothing to go back to in this app): go Home instead of leaving.
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate("/"));
  const cancel = () => {
    clearDraft();
    navigate("/", { replace: true });
  };

  if (!ready) return <PageSkeleton />;

  if (isGuest || !user) {
    return (
      <div className="max-w-lg md:max-w-2xl mx-auto px-4 pt-[calc(20px+env(safe-area-inset-top))] pb-10 space-y-5">
        <StepHeader title={tr("Report an incident")} onBack={() => navigate("/")} />
        <div className="bg-white border border-slate-200 rounded-[24px] p-5">
          <SignInOptions reason="report" next="/new" as="h2" />
        </div>
      </div>
    );
  }

  if (suspension) {
    return (
      <div className="max-w-lg md:max-w-2xl mx-auto px-4 pt-[calc(20px+env(safe-area-inset-top))] pb-10 space-y-4">
        <StepHeader title={tr("Report an incident")} onBack={() => navigate("/")} />
        <Message kind="error">
          {tr("Your account is suspended, so you can't send reports right now.{0} If someone is in danger, call 112.", suspension.reason ? tr(" Reason: {0}", suspension.reason) : "")}
        </Message>
        <a href="tel:112" className="w-full h-14 rounded-[18px] bg-red-600 text-white text-base font-bold flex items-center justify-center">
          {tr("Call 112")}
        </a>
      </div>
    );
  }

  async function send() {
    // The same checks the auto-moderation job uses: phone numbers, links, insults, naming suspects…
    const problem = firstProblem(draft.description);
    if (problem) return setError(tr(problem));
    const earlier = draft.when?.mode === "earlier";
    const wrongTime = earlier && timeProblem(draft.when.at);
    if (wrongTime) return setError(tr(wrongTime));
    setSending(true);
    setError("");
    try {
      const id = await submitReport(
        user,
        {
          typeValue: draft.typeValue,
          severity: draft.severity,
          description: draft.description,
          location: draft.location.location,
          locationName: draft.location.locationName,
          area: draft.location.area,
          coords: draft.location.coords,
          happenedAt: earlier ? draft.when.at : null,
        },
        { hideName: draft.hideName },
      );
      clearDraft();
      navigate(`/sent/${id}`, { replace: true, state: { guest: false, place: draft.location.locationName || draft.location.location } });
    } catch (err) {
      console.error("Report failed:", err);
      if (err instanceof RateLimitError) setError(tr("To prevent spam, members can post one report per minute. You can send this {0}. Your details are still here.", waitText(err.secondsLeft)));
      else if (err instanceof MissingLocationError) setError(tr("This report needs a location. Go back to step 2 and set the place."));
      else if (err.code === "permission-denied") setError(tr("The report was rejected by the server. Check the details and try again."));
      else setError(tr("Couldn't send the report. Check your connection and try again. Your details are still here."));
      setSending(false);
    }
  }

  const cat = draft.typeValue ? getCategory(draft.typeValue) : null;
  const descLen = draft.description.trim().length;

  return (
    <div className="max-w-lg md:max-w-2xl mx-auto px-4 pt-[calc(20px+env(safe-area-inset-top))] pb-[calc(110px+env(safe-area-inset-bottom))] space-y-4">
      {step === "what" && (
        <>
          <StepHeader step={1} title={tr("What happened?")} onBack={back} onClose={cancel} />
          <CategoryGrid
            value={missing ? MISSING : draft.typeValue}
            onChange={(v) => {
              setMissing(v === MISSING);
              if (v !== MISSING) update({ typeValue: v, severity: draft.typeValue === v ? draft.severity : getCategory(v).defaultSeverity });
            }}
          />
          {missing ? <MissingNext text={draft.description} /> : <CategoryHelp value={draft.typeValue} />}
          {!missing && draft.typeValue && <SeverityChips value={draft.severity} onChange={(v) => update({ severity: v })} />}
          {!missing && draft.typeValue && getSeverity(draft.severity).value === "critical" && (
            <Message kind="error">
              {tr(
                "Life in danger? {0} first, then report.",
                <a href="tel:112" className="font-bold underline">
                  {tr("Call 112")}
                </a>,
              )}
            </Message>
          )}
          {!missing && (
            <BottomAction>
              <button type="button" disabled={!draft.typeValue} onClick={() => go("where")} className={`${primary} bg-blue-600 hover:bg-blue-700`}>
                {tr("Next: where is it?")}
              </button>
            </BottomAction>
          )}
        </>
      )}
      {step === "where" && (
        <>
          <StepHeader step={2} title={tr("Where is it happening?")} onBack={back} onClose={cancel} />
          <LocationPicker value={draft.location} onChange={(v) => update({ location: v })} near={area} />
          <BottomAction>
            <button type="button" disabled={!locationReady(draft.location)} onClick={() => go("details")} className={`${primary} bg-blue-600 hover:bg-blue-700`}>
              {tr("Continue")}
            </button>
            {!draft.location.coords && <p className="mt-1.5 text-center text-xs text-slate-500">{tr("A report needs its place on the map.")}</p>}
          </BottomAction>
        </>
      )}
      {step === "details" && cat && (
        <>
          <StepHeader step={3} title={tr("Describe it and send")} onBack={back} onClose={cancel} />
          <div className="bg-white border border-slate-200 rounded-[20px] divide-y divide-slate-100">
            <div className="flex items-center gap-3 px-3.5 py-3">
              <div className="flex-1 min-w-0">
                <p className="text-xs text-slate-500">{tr("What")}</p>
                <p className="text-sm font-semibold">
                  {tr(cat.short)} · {tr(getSeverity(draft.severity).label)}
                </p>
              </div>
              <button type="button" onClick={() => setParams({})} className="text-[13px] font-semibold text-blue-700">
                {tr("Edit")}
              </button>
            </div>
            <div className="flex items-center gap-3 px-3.5 py-3">
              <div className="flex-1 min-w-0">
                <p className="text-xs text-slate-500">{tr("Where")}</p>
                <p className="text-sm font-semibold truncate">{draft.location.locationName || draft.location.location}</p>
                {draft.location.locationName && <p className="text-xs text-slate-500 truncate">{draft.location.location}</p>}
              </div>
              <button type="button" onClick={() => setParams({ step: "where" })} className="text-[13px] font-semibold text-blue-700">
                {tr("Edit")}
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="desc" className="block text-sm font-semibold mb-1.5">
              {tr("What's happening?")}
            </label>
            <textarea
              id="desc"
              rows={5}
              maxLength={MAX_DESCRIPTION}
              value={draft.description}
              onChange={(e) => update({ description: e.target.value })}
              placeholder={`e.g. ${tr(cat.help)}`}
              className="w-full rounded-2xl border border-slate-300 bg-white p-3.5 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {firstProblem(draft.description) && (
              <p role="alert" className="mt-1.5 text-[13px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                {tr(firstProblem(draft.description))}
              </p>
            )}
            <div className="flex justify-between gap-2 mt-1 text-xs text-slate-500">
              <span>{tr("Say what you saw. Who, what, how many.")}</span>
              <span className="shrink-0">
                {draft.description.length}/{MAX_DESCRIPTION}
              </span>
            </div>
          </div>
          {draft.typeValue === "kidnapping" && looksMissing(draft.description) && <MissingNext text={draft.description} />}
          <WhenPicker value={draft.when} onChange={(v) => update({ when: v })} />
          <Toggle
            checked={draft.hideName}
            onChange={(v) => update({ hideName: v })}
            label={tr("Hide my name on this report")}
            hint={tr('The public sees "Verified member". Moderators can still see it\'s you.')}
          />
          <p className="-mt-1 text-xs text-slate-500 px-1">
            <HowLink id="hideName">{tr("Who can see my name?")}</HowLink>
          </p>
          <div className="flex gap-2.5 rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-3 text-[13px] text-amber-900">
            <ShieldAlert size={18} className="shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              {tr(
                "Only report what you saw or know is true. Reports the community flags as false are hidden, and repeated false reports can get an account suspended. {0}",
                <Link to="/safety?tab=reporting" className="font-semibold underline">
                  {tr("How reporting works")}
                </Link>,
              )}
            </p>
          </div>
          {error && (
            <Message kind="error" onClose={() => setError("")}>
              {error}
            </Message>
          )}
          <BottomAction>
            <button type="button" disabled={sending || descLen < 3} onClick={send} className={`${primary} bg-red-600 hover:bg-red-700`}>
              {sending && <Loader2 size={20} className="animate-spin" aria-hidden="true" />}
              {sending ? tr("Sending…") : tr("Send report")}
            </button>
            {descLen < 3 && <p className="mt-1.5 text-center text-xs text-slate-500">{tr("Add a short description to send.")}</p>}
          </BottomAction>
        </>
      )}
    </div>
  );
}
