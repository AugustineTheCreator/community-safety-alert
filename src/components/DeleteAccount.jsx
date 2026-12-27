// Your account → Delete my account: what goes, what happens to the reports, and one clear yes.
import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { useAuth } from "../auth/authContext";
import { askToLeave, forgetOnThisPhone, keepAccount, leavingStatus } from "../lib/leaving";
import Sheet from "./shell/Sheet";
import { Message } from "./ui";
import { tr } from "../i18n";

const GOES = [
  { id: "you", text: "Your name, email and sign-in" },
  { id: "saved", text: "Your area, places you watch, and people for “I'm safe”" },
  { id: "posts", text: "Missing persons you posted, with their photos" },
  { id: "groups", text: "Groups you started that nobody joined" },
];
const CHOICES = [
  { id: "keep", title: "Keep my reports without my name", text: "People still get the warning. Nothing on them points to you." },
  { id: "delete", title: "Delete my reports too", text: "They disappear for everyone." },
];

function DeleteSheet({ onClose, onDone }) {
  const { user, logOut } = useAuth();
  const [reports, setReports] = useState("keep");
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function go() {
    setBusy(true);
    setError("");
    try {
      await askToLeave(user.uid, reports);
      onDone();
      forgetOnThisPhone();
      await logOut();
    } catch (err) {
      console.error(err);
      setError(tr("Couldn't send your request. Check your connection and try again."));
      setBusy(false);
    }
  }
  return (
    <Sheet title={tr("Delete my account")} onClose={onClose}>
      <div className="space-y-4 pt-1">
        <h2 className="text-lg font-bold pr-10">{tr("Delete my account")}</h2>
        <div>
          <p className="text-sm font-semibold">{tr("This goes for good:")}</p>
          <ul className="mt-1 list-disc pl-5 space-y-1 text-sm text-slate-700">
            {GOES.map((x) => (
              <li key={x.id}>{tr(x.text)}</li>
            ))}
          </ul>
          <p className="mt-2 text-[13px] text-slate-600">{tr("A group that people joined stays for them, without your name or number.")}</p>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold mb-2">{tr("What about your reports?")}</legend>
          {CHOICES.map((c) => (
            <label key={c.id} className={`flex gap-3 rounded-2xl border p-3 cursor-pointer ${reports === c.id ? "border-blue-600 bg-blue-50" : "border-slate-200"}`}>
              <input type="radio" name="reports" className="mt-0.5 h-5 w-5 shrink-0 accent-blue-600" checked={reports === c.id} onChange={() => setReports(c.id)} />
              <span>
                <span className="block text-sm font-semibold">{tr(c.title)}</span>
                <span className="block text-[13px] text-slate-600">{tr(c.text)}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <label className="flex gap-3 items-start cursor-pointer text-sm">
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-red-600" checked={sure} onChange={(e) => setSure(e.target.checked)} />
          <span>{tr("I understand this can't be undone once it starts.")}</span>
        </label>
        {error && <Message kind="error">{error}</Message>}
        <div className="flex flex-col-reverse sm:grid sm:grid-cols-2 gap-2.5">
          <button type="button" onClick={onClose} disabled={busy} className="min-h-[48px] py-2 rounded-2xl border border-slate-300 bg-white font-semibold">
            {tr("Cancel")}
          </button>
          <button type="button" onClick={go} disabled={!sure || busy} className="min-h-[48px] py-2 rounded-2xl bg-red-600 text-white font-semibold disabled:opacity-50">
            {busy ? tr("Deleting…") : tr("Delete my account")}
          </button>
        </div>
        <p className="text-xs text-slate-500">{tr("You're signed out now, and it's usually finished within an hour. Changed your mind before then? Sign in again and tap “Keep my account”.")}</p>
      </div>
    </Sheet>
  );
}

// A request that hasn't started yet: shown at the top of the account page.
export function LeavingNote({ uid }) {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let off = false;
    leavingStatus(uid).then((s) => !off && setStatus(s));
    return () => {
      off = true;
    };
  }, [uid]);
  if (status !== "waiting") return null;
  return (
    <Message kind="error">
      <p className="font-semibold">{tr("Your account is about to be deleted.")}</p>
      <button
        type="button"
        className="mt-2 h-10 px-4 rounded-xl bg-white border border-red-300 font-semibold"
        onClick={() =>
          keepAccount(uid)
            .then(() => setStatus(null))
            .catch(() => setError(true))
        }
      >
        {tr("Keep my account")}
      </button>
      {error && <p className="mt-2">{tr("It has already started, so it can't be stopped.")}</p>}
    </Message>
  );
}

export default function DeleteAccount({ onDone }) {
  const { isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  if (isAdmin) return <p className="text-center text-xs text-slate-500">{tr("Admins can't delete their account here. Their admin entry has to be removed first.")}</p>;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="w-full h-11 text-sm font-semibold text-slate-600 inline-flex items-center justify-center gap-2">
        <Trash2 size={16} aria-hidden="true" />
        {tr("Delete my account")}
      </button>
      {open && <DeleteSheet onClose={() => setOpen(false)} onDone={onDone} />}
    </>
  );
}
