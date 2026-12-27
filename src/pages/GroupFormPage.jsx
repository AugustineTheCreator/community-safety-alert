import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "../auth/authContext";
import { useAppState } from "../state/appState";
import { GROUP_LIMITS, KINDS, RADII, createGroup } from "../lib/groups";
import { groupIcon } from "../lib/groupIcons";
import { normalizePhone } from "../lib/myPeople";
import { useSuspension } from "../lib/useSuspension";
import LocationPicker from "../components/report/LocationPicker";
import { SignInOptions } from "../components/shell/SignInSheet";
import PageHeader from "../components/shell/PageHeader";
import { PageSkeleton } from "../components/Skeleton";
import { Message } from "../components/ui";
import { tr } from "../i18n";

const input = "w-full h-12 rounded-xl border border-slate-300 bg-white px-3.5 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500";
const card = "bg-white border border-slate-200 rounded-[20px] p-4 space-y-4";
const chip = (on) => `h-11 px-3.5 rounded-xl border text-sm font-semibold inline-flex items-center gap-2 ${on ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-300"}`;

export default function GroupFormPage() {
  const { user, ready, isGuest } = useAuth();
  const { area } = useAppState();
  const suspended = useSuspension(user?.uid);
  const navigate = useNavigate();
  const [f, setF] = useState({ name: "", kind: "", role: "", phone: "", radiusKm: 2, location: { coords: null, location: "", locationName: "", source: null } });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (o) => setF((v) => ({ ...v, ...o }));
  if (!ready) return <PageSkeleton />;
  const shell = "max-w-lg md:max-w-2xl mx-auto px-4 pt-[calc(16px+env(safe-area-inset-top))] lg:pt-8 pb-12 space-y-4";
  if (isGuest || !user)
    return (
      <div className={shell}>
        <PageHeader title={tr("Start a group")} back="/groups" />
        <div className={card}>
          <SignInOptions reason="group" next="/groups/new" />
        </div>
      </div>
    );

  function problem() {
    if (suspended) return tr("Your account can't post right now.");
    if (!f.kind) return tr("Choose what kind of place it is.");
    if (f.name.trim().length < 3) return tr("Add the group's name.");
    if (!f.location.coords || !(f.location.locationName || f.location.location)) return tr("Add where it is.");
    if (f.role.trim().length < 2) return tr("Say what you do there.");
    if (!normalizePhone(f.phone)) return tr("Add a phone number that works.");
    return "";
  }
  async function send(e) {
    e.preventDefault();
    const p = problem();
    if (p) return setError(p);
    setBusy(true);
    setError("");
    try {
      const id = await createGroup(user, { ...f, phone: normalizePhone(f.phone) });
      navigate(`/group/${id}`, { replace: true });
    } catch (err) {
      console.error(err);
      setError(err?.code === "permission-denied" ? tr("You can start one group a day. If you haven't started one today, please try again in a few minutes.") : tr("It wasn't sent. Check your connection and try again."));
      setBusy(false);
    }
  }
  return (
    <form onSubmit={send} noValidate className={shell}>
      <PageHeader title={tr("Start a group")} back="/groups" />
      <section className={card}>
        <fieldset>
          <legend className="text-sm font-semibold mb-2">{tr("What kind of place is it?")}</legend>
          <div className="flex flex-wrap gap-2">
            {KINDS.map((k) => {
              const Icon = groupIcon(k.id);
              return (
                <button key={k.id} type="button" aria-pressed={f.kind === k.id} onClick={() => set({ kind: k.id })} className={chip(f.kind === k.id)}>
                  <Icon size={17} aria-hidden="true" />
                  {tr(k.label)}
                </button>
              );
            })}
          </div>
        </fieldset>
        <div>
          <label htmlFor="g-name" className="block text-sm font-semibold mb-1.5">
            {tr("Name")}
          </label>
          <input id="g-name" className={input} maxLength={GROUP_LIMITS.name} value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder={tr("For example, Harmony Estate")} autoComplete="off" />
        </div>
      </section>
      <section className={card}>
        <h2 className="text-base font-bold">{tr("Where is it?")}</h2>
        <LocationPicker value={f.location} onChange={(location) => set({ location })} near={area} />
        <fieldset>
          <legend className="text-sm font-semibold mb-2">{tr("Alert people about what happens within")}</legend>
          <div className="flex flex-wrap gap-2">
            {RADII.map((r) => (
              <button key={r} type="button" aria-pressed={f.radiusKm === r} onClick={() => set({ radiusKm: r })} className={chip(f.radiusKm === r)}>
                {r} km
              </button>
            ))}
          </div>
        </fieldset>
      </section>
      <section className={card}>
        <h2 className="text-base font-bold">{tr("About you")}</h2>
        <p className="text-[13px] text-slate-600">{tr("Only our admin sees this, to check the group is real.")}</p>
        <div>
          <label htmlFor="g-role" className="block text-sm font-semibold mb-1.5">
            {tr("What do you do there?")}
          </label>
          <input id="g-role" className={input} maxLength={GROUP_LIMITS.role} value={f.role} onChange={(e) => set({ role: e.target.value })} placeholder={tr("Chairman, head teacher, youth leader…")} />
        </div>
        <div>
          <label htmlFor="g-phone" className="block text-sm font-semibold mb-1.5">
            {tr("Your phone number")}
          </label>
          <input id="g-phone" type="tel" inputMode="tel" className={input} maxLength={20} value={f.phone} onChange={(e) => set({ phone: e.target.value })} autoComplete="tel" />
        </div>
      </section>
      {error && (
        <Message kind="error" onClose={() => setError("")}>
          {error}
        </Message>
      )}
      <button type="submit" disabled={busy} className="w-full h-14 rounded-[18px] bg-blue-600 text-white text-base font-bold flex items-center justify-center gap-2 disabled:opacity-60">
        {busy && <Loader2 size={18} className="animate-spin" aria-hidden="true" />}
        {tr("Send for approval")}
      </button>
    </form>
  );
}
