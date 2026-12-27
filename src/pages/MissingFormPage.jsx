// Post a missing person. One page: who, a photo, where and when, and how to reach the family.
import { useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Camera, Loader2, Phone, X } from "lucide-react";
import { useAuth } from "../auth/authContext";
import { useAppState } from "../state/appState";
import { LIMITS, postMissing } from "../lib/missing";
import { photoUrl, preparePhoto } from "../lib/photo";
import { normalizePhone } from "../lib/myPeople";
import { HowLink } from "../components/Explainer";
import LocationPicker from "../components/report/LocationPicker";
import { SignInOptions } from "../components/shell/SignInSheet";
import PageHeader from "../components/shell/PageHeader";
import { PageSkeleton } from "../components/Skeleton";
import { Message } from "../components/ui";
import { useSuspension } from "../lib/useSuspension";
import { tr } from "../i18n";

const input = "w-full h-12 rounded-xl border border-slate-300 bg-white px-3.5 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500";
const Field = ({ id, label, hint, children }) => (
  <div>
    <label htmlFor={id} className="block text-sm font-semibold mb-1.5">
      {label}
    </label>
    {children}
    {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
  </div>
);
const card = "bg-white border border-slate-200 rounded-[20px] p-4 space-y-4";
const today = () => new Date(Date.now() + 3600e3).toISOString().slice(0, 10);

export default function MissingFormPage() {
  const { user, ready, isGuest } = useAuth();
  const { area } = useAppState();
  const suspended = useSuspension(user?.uid);
  const navigate = useNavigate();
  const file = useRef(null);
  const from = useLocation().state; // text already typed in the report form
  const [f, setF] = useState({ name: "", age: "", sex: "", text: String(from?.text || "").slice(0, LIMITS.text), police: "", relation: "", phone: "", showPhone: false, date: "", time: "", location: { coords: null, location: "", locationName: "", source: null }, pictures: null, sure: false });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const set = (o) => setF((v) => ({ ...v, ...o }));
  if (!ready) return <PageSkeleton />;
  if (isGuest || !user)
    return (
      <div className="max-w-lg md:max-w-2xl mx-auto px-4 pt-[calc(16px+env(safe-area-inset-top))] lg:pt-8 pb-12 space-y-4">
        <PageHeader title={tr("Post a missing person")} back="/missing" />
        <div className={card}>
          <SignInOptions reason="missing" next="/missing/new" />
        </div>
      </div>
    );

  async function choose(e) {
    const picked = e.target.files?.[0];
    e.target.value = "";
    if (!picked) return;
    setBusy("photo");
    setError("");
    try {
      set({ pictures: await preparePhoto(picked) });
    } catch {
      setError(tr("That picture couldn't be opened. Try another one."));
    } finally {
      setBusy("");
    }
  }

  function problem() {
    const age = Number(f.age);
    if (suspended) return tr("Your account can't post right now.");
    if (f.name.trim().length < 2) return tr("Add the person's name.");
    if (f.age === "" || !Number.isInteger(age) || age < 0 || age > 120) return tr("Add their age. A guess is fine.");
    if (!f.date || f.date > today()) return tr("Add the day they were last seen.");
    if (Date.parse(`${f.date}T${f.time || "00:00"}:00+01:00`) > Date.now()) return tr("The time they were last seen can't be in the future.");
    if (!f.location.coords || !(f.location.locationName || f.location.location)) return tr("Add the place they were last seen.");
    if (f.text.trim().length < 10) return tr("Describe them: clothes, height, anything people would notice.");
    if (f.relation.trim().length < 2) return tr("Say how you know them.");
    if (!normalizePhone(f.phone)) return tr("Add a phone number that works.");
    if (!f.sure) return tr("Tick the box to confirm.");
    return "";
  }

  async function send(e) {
    e.preventDefault();
    const p = problem();
    if (p) return setError(p);
    setBusy("send");
    setError("");
    try {
      const id = await postMissing(user, { ...f, age: Number(f.age), phone: normalizePhone(f.phone), lastSeenAt: Date.parse(`${f.date}T${f.time || "00:00"}:00+01:00`), timeKnown: Boolean(f.time) });
      navigate(`/missing/${id}`, { replace: true });
    } catch (err) {
      console.error(err);
      setError(err?.code === "permission-denied" ? tr("You can post one missing person a day. If you haven't posted today, please try again in a few minutes.") : tr("It wasn't sent. Check your connection and try again."));
      setBusy("");
    }
  }

  return (
    <form onSubmit={send} noValidate className="max-w-lg md:max-w-2xl mx-auto px-4 pt-[calc(16px+env(safe-area-inset-top))] lg:pt-8 pb-12 space-y-4">
      <PageHeader title={tr("Post a missing person")} />
      <div className="rounded-[20px] bg-red-50 border border-red-200 p-4 space-y-3">
        <p className="text-sm font-semibold text-red-900">{tr("Tell the police first. You don't have to wait 24 hours.")} <HowLink id="missing">{tr("How this works")}</HowLink></p>
        <a href="tel:112" className="h-11 rounded-xl bg-red-600 text-white font-semibold flex items-center justify-center gap-2">
          <Phone size={17} aria-hidden="true" />
          {tr("Call 112")}
        </a>
      </div>
      <section className={card}>
        <h2 className="text-base font-bold">{tr("Who is missing?")}</h2>
        <div className="flex items-center gap-4">
          <span className="relative h-24 w-24 shrink-0 rounded-2xl bg-slate-100 text-slate-400 overflow-hidden flex items-center justify-center">
            {f.pictures ? <img src={photoUrl(f.pictures.thumb)} alt={tr("The photo you chose")} className="h-full w-full object-cover" /> : <Camera size={30} aria-hidden="true" />}
            {f.pictures && (
              <button type="button" onClick={() => set({ pictures: null })} aria-label={tr("Remove the photo")} className="absolute right-1 top-1 h-7 w-7 rounded-full bg-slate-900/70 text-white flex items-center justify-center">
                <X size={15} aria-hidden="true" />
              </button>
            )}
          </span>
          <div>
            <input ref={file} type="file" accept="image/*" onChange={choose} className="sr-only" aria-label={tr("Photo")} tabIndex={-1} />
            <button type="button" onClick={() => file.current?.click()} disabled={!!busy} className="h-11 px-4 rounded-xl border border-slate-300 bg-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-60">
              {busy === "photo" && <Loader2 size={16} className="animate-spin" aria-hidden="true" />}
              {f.pictures ? tr("Change the photo") : tr("Add a photo")}
            </button>
            <p className="mt-1.5 text-xs text-slate-500">{tr("A clear, recent one of the face.")}</p>
          </div>
        </div>
        <Field id="m-name" label={tr("Name")}>
          <input id="m-name" className={input} maxLength={LIMITS.name} value={f.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="m-age" label={tr("Age")}>
            <input id="m-age" type="number" inputMode="numeric" min="0" max="120" className={input} value={f.age} onChange={(e) => set({ age: e.target.value })} />
          </Field>
          <Field id="m-sex" label={tr("Sex")}>
            <select id="m-sex" className={input} value={f.sex} onChange={(e) => set({ sex: e.target.value })}>
              <option value="">{tr("Choose…")}</option>
              <option value="f">{tr("Female")}</option>
              <option value="m">{tr("Male")}</option>
            </select>
          </Field>
        </div>
        <Field id="m-text" label={tr("What people should look for")}>
          <textarea id="m-text" rows={4} maxLength={LIMITS.text} className={`${input} h-auto py-3`} value={f.text} onChange={(e) => set({ text: e.target.value })} placeholder={tr("Clothes, height, marks, languages, any illness people should know about")} />
        </Field>
      </section>
      <section className={card}>
        <h2 className="text-base font-bold">{tr("When and where were they last seen?")}</h2>
        <div className="grid grid-cols-2 gap-3">
          <Field id="m-date" label={tr("Day")}>
            <input id="m-date" type="date" max={today()} className={input} value={f.date} onChange={(e) => set({ date: e.target.value })} />
          </Field>
          <Field id="m-time" label={tr("Time (if known)")}>
            <input id="m-time" type="time" className={input} value={f.time} onChange={(e) => set({ time: e.target.value })} />
          </Field>
        </div>
        <LocationPicker value={f.location} onChange={(location) => set({ location })} near={area} />
      </section>
      <section className={card}>
        <h2 className="text-base font-bold">{tr("About you")}</h2>
        <Field id="m-rel" label={tr("How do you know them?")} hint={tr("Only our admin sees this.")}>
          <input id="m-rel" className={input} maxLength={LIMITS.relation} value={f.relation} onChange={(e) => set({ relation: e.target.value })} placeholder={tr("Mother, brother, teacher…")} />
        </Field>
        <Field id="m-phone" label={tr("Your phone number")} hint={f.showPhone ? tr("Everyone will see it. Some callers may lie and ask for money.") : tr("Only our admin sees this. People send you what they know through the app.")}>
          <input id="m-phone" type="tel" inputMode="tel" className={input} maxLength={20} value={f.phone} onChange={(e) => set({ phone: e.target.value })} autoComplete="tel" />
        </Field>
        <label className="flex items-center gap-3 text-sm min-h-[44px]">
          <input type="checkbox" checked={f.showPhone} onChange={(e) => set({ showPhone: e.target.checked })} className="h-5 w-5 shrink-0 accent-blue-600" />
          {tr("Show my number so people can call me")}
        </label>
        <Field id="m-police" label={tr("Police station you told (if any)")} hint={tr("It helps us approve your post faster.")}>
          <input id="m-police" className={input} maxLength={LIMITS.police} value={f.police} onChange={(e) => set({ police: e.target.value })} />
        </Field>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={f.sure} onChange={(e) => set({ sure: e.target.checked })} className="mt-0.5 h-5 w-5 shrink-0 accent-blue-600" />
          {tr("This is true, and I'm allowed to share this person's details and photo.")}
        </label>
      </section>
      {error && (
        <Message kind="error" onClose={() => setError("")}>
          {error}
        </Message>
      )}
      <button type="submit" disabled={!!busy} className="w-full h-14 rounded-[18px] bg-red-600 text-white text-base font-bold flex items-center justify-center gap-2 disabled:opacity-60">
        {busy === "send" && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
        {tr("Send for approval")}
      </button>
      <p className="text-center text-xs text-slate-500">{tr("An admin checks every post before anyone sees it.")}</p>
    </form>
  );
}
