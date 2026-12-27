import { useState } from "react";
import { Mail, Phone, Zap } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { authErrorMessage, useAuth } from "../../auth/authContext";
import { Message } from "../ui";
import GoogleButton from "./GoogleButton";
import Sheet from "./Sheet";
import { tr } from "../../i18n";

const COPY = {
  report: { title: "Sign in to report", text: "So the community can trust what you share. You'll come straight back to your report." },
  confirm: { title: "Sign in to confirm", text: "Confirmations from real accounts are what make reports trustworthy." },
  update: { title: "Sign in to add an update", text: "Updates come from members, so people can trust them." },
  missing: { title: "Sign in to post", text: "So the family can be reached, and false posts can be stopped." },
  group: { title: "Sign in to start a group", text: "So people know a real person is behind it." },
  account: { title: "Sign in / Sign up", text: "Report incidents, confirm what others share, and keep your reports on any phone." },
};

// The sign-in choices, used in the panel and on the full "Sign in to report" page.
export function SignInOptions({ reason = "account", next, onClose = () => {}, headingId = "signin-title", as: Heading = "h2" }) {
  const { signInWithGoogle } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const copy = COPY[reason] || COPY.account;

  async function google() {
    setBusy(true);
    setError("");
    try {
      await signInWithGoogle();
      onClose();
      if (next) navigate(next);
    } catch (err) {
      console.error(err);
      setError(authErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const emailTo = `/signin?mode=signup${next ? `&next=${encodeURIComponent(next)}` : ""}`;

  return (
    <div className="space-y-3.5">
      <div className="pr-8">
        <Heading id={headingId} className="text-xl font-bold">
          {tr(copy.title)}
        </Heading>
        <p className="mt-1 text-sm text-slate-600 leading-relaxed">{tr(copy.text)}</p>
      </div>
      {error && (
        <Message kind="error" onClose={() => setError("")}>
          {error}
        </Message>
      )}
      <GoogleButton onClick={google} disabled={busy} />
      <Link to={emailTo} onClick={onClose} className="w-full h-[54px] rounded-2xl bg-ink text-white text-base font-semibold flex items-center justify-center gap-2.5 hover:bg-slate-800">
        <Mail size={20} aria-hidden="true" />
        {tr("Continue with email")}
      </Link>
      <p className="text-center text-sm">
        {tr(
          "Have an account? {0}",
          <Link to={`/signin${next ? `?next=${encodeURIComponent(next)}` : ""}`} onClick={onClose} className="font-semibold text-blue-700">
            {tr("Sign in")}
          </Link>,
        )}
      </p>
      {reason === "report" && (
        <div className="border-t border-slate-100 pt-3.5 space-y-2">
          <p className="text-center text-sm text-slate-600">{tr("Is someone in danger right now?")}</p>
          <div className="grid grid-cols-2 gap-2.5">
            <a href="tel:112" className="h-12 rounded-[14px] bg-red-600 text-white font-semibold flex items-center justify-center gap-2">
              <Phone size={18} aria-hidden="true" />
              {tr("Call 112")}
            </a>
            <Link to="/quick" onClick={onClose} className="h-12 rounded-[14px] border border-red-300 bg-red-50 text-red-700 font-semibold flex items-center justify-center gap-2">
              <Zap size={18} aria-hidden="true" />
              {tr("Quick report")}
            </Link>
          </div>
          <p className="text-center text-xs text-slate-500">{tr("A guest quick report is sent as unverified.")}</p>
        </div>
      )}
    </div>
  );
}

// Shown when a guest tries something that needs an account.
export default function SignInSheet({ reason = "account", next, onClose }) {
  return (
    <Sheet labelledBy="signin-title" onClose={onClose}>
      <SignInOptions reason={reason} next={next} onClose={onClose} />
    </Sheet>
  );
}
